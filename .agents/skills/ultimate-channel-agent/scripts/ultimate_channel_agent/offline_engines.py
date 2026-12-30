"""Opt-in local model runners. Paths come only from the launch environment."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

BGE="BGE small EN · offline"
QWEN="Qwen 3.6 27B · offline"


def configured(key):
    value=os.environ.get("UCA_"+key,"")
    if not value or value.startswith(("//","\\\\")):return None
    p=Path(value)
    return p if p.is_absolute() and p.exists() else None


def bge_folder():
    from . import base
    directory=base.HOME/"models"/"bge-small-en-v1.5"
    needed=("model.safetensors","config.json","vocab.txt")
    def valid(p,root):
        return all((p/x).is_file() and (p/x).resolve().is_relative_to(root.resolve()) for x in needed)
    if valid(directory,directory):return directory
    if not configured("MODEL_PYTHON"):return None
    try:hub=Path.home()/".cache/huggingface/hub"
    except RuntimeError:return None
    for org in ("unsloth","BAAI"):
        repo=hub/("models--"+org+"--bge-small-en-v1.5")
        for model in sorted((repo/"snapshots").glob("*/model.safetensors")):
            if valid(model.parent,repo):return model.parent
    return None


def environment():
    safe={"PATH","SYSTEMROOT","WINDIR","TEMP","TMP","USERPROFILE","HOME","APPDATA","LOCALAPPDATA",
          "PROGRAMFILES","PROGRAMFILES(X86)","SYSTEMDRIVE","COMSPEC","NUMBER_OF_PROCESSORS"}
    env={k:v for k,v in os.environ.items() if k.upper() in safe}
    env.update(HF_HUB_OFFLINE="1",TRANSFORMERS_OFFLINE="1",DO_NOT_TRACK="1",CUDA_CACHE_DISABLE="1",
               HF_HUB_DISABLE_TELEMETRY="1",HF_HUB_DISABLE_PROGRESS_BARS="1",TOKENIZERS_PARALLELISM="false")
    return env


def run(op,data,timeout):
    interpreter=configured("MODEL_PYTHON") or Path(sys.executable)
    if not interpreter.is_file():raise ValueError("Check local model runtime")
    env=environment()
    try:
        with tempfile.TemporaryDirectory(prefix="uca-inference-") as work:
            env.update(TEMP=work,TMP=work,TMPDIR=work,HF_HOME=work,TORCH_HOME=work,TORCHINDUCTOR_CACHE_DIR=work,USERNAME="offline")
            proc=subprocess.run([str(interpreter),"-I","-B",str(Path(__file__).resolve()),op],
                    cwd=work,env=env,input=json.dumps(data).encode(),capture_output=True,timeout=timeout,
                    creationflags=getattr(subprocess,"CREATE_NO_WINDOW",0))
        if not proc.returncode and 0<len(proc.stdout)<4_000_000:return proc.stdout
    except (OSError,subprocess.TimeoutExpired):pass
    raise ValueError("اجرای مدل محلی ناموفق بود. / Check local model, runtime and free memory.")


def encode(texts):
    root=bge_folder()
    if not root:raise ValueError("Local BGE weights unavailable")
    return json.loads(run("encode",dict(root=str(root),texts=texts),120))


def _encode(data):
    import torch
    from transformers import BertModel,BertConfig,BertTokenizer
    from safetensors.torch import load_file
    root=Path(data["root"])
    torch.set_num_threads(min(4,os.cpu_count() or 1))
    conf=BertConfig.from_json_file(str(root/"config.json"))
    if (conf.hidden_size,conf.num_hidden_layers,conf.vocab_size)!=(384,12,30522):
        raise ValueError("Expected BGE small EN v1.5")
    model=BertModel(conf)
    result=model.load_state_dict(load_file(str(root/"model.safetensors")),strict=False)
    if result.missing_keys or set(result.unexpected_keys)-{"embeddings.position_ids"}:raise ValueError("Weights")
    model.eval()
    # Read vocabulary only. Never load a tokenizer plugin or Python code from a model directory.
    import inspect
    param="vocab" if "vocab" in inspect.signature(BertTokenizer).parameters else "vocab_file"
    tok=BertTokenizer(**{param:str(root/"vocab.txt")},do_lower_case=True)
    if tok("hello")["input_ids"]!=[101,7592,102]:raise ValueError("Vocabulary")
    output=[]
    with torch.inference_mode():
        for i in range(0,len(data["texts"]),16):
            tokens=tok(data["texts"][i:i+16],truncation=True,max_length=128,padding=True,return_tensors="pt")
            vec=model(**tokens).last_hidden_state[:,0]
            output.extend(torch.nn.functional.normalize(vec,dim=1).tolist())
    return json.dumps(output,allow_nan=False).encode()


def image_paths():
    core=configured("COMFY_ROOT")
    checkpoint=configured("CHECKPOINT")
    if (core and (core/"comfy"/"sd.py").is_file() and checkpoint and checkpoint.is_file()
            and checkpoint.suffix.lower()==".safetensors" and checkpoint.resolve()==checkpoint):
        return core,checkpoint


def background(prompt,tall):
    paths=image_paths()
    if not paths:raise ValueError("Check local ComfyUI core and SD 1.5 safetensors")
    return run("cover",dict(core=str(paths[0]),model=str(paths[1]),prompt=prompt,tall=tall),420)


def _cover(data):
    import io
    import secrets
    from PIL import Image
    import torch
    if not torch.cuda.is_available() or torch.cuda.mem_get_info()[0]<5*1024**3:
        raise ValueError("SD 1.5 requires 5 GiB free GPU memory")
    # Only import core operators. No application server, external nodes, manager or workflow files.
    sys.argv=["uca","--base-directory",os.getcwd(),"--disable-all-custom-nodes","--disable-metadata"]
    sys.path.insert(0,data["core"])
    import comfy.options
    comfy.options.enable_args_parsing()
    import comfy.sd
    import comfy.sample
    w,h=(448,768) if data["tall"] else (768,448)
    with torch.inference_mode():
        model,encoder,vae,_=comfy.sd.load_checkpoint_guess_config(data["model"],embedding_directory=None)
        encode=lambda prompt:encoder.encode_from_tokens_scheduled(encoder.tokenize(prompt),show_pbar=False)
        positive=encode(data["prompt"])
        negative=encode("letters, text, signature, caption, watermark, people, low detail")
        seed=secrets.randbits(32)
        blank=torch.zeros([1,4,h//8,w//8])
        noise=comfy.sample.prepare_noise(blank,seed)
        samples=comfy.sample.sample(model,noise,18,6.5,"euler","normal",positive,negative,blank,
                                    disable_pbar=True,seed=seed)
        rgb=vae.decode(samples)[0].float().cpu().clamp(0,1)
        if tuple(rgb.shape)!=(h,w,3) or not torch.isfinite(rgb).all() or rgb.std()<.01:
            raise ValueError("Invalid image")
        out=io.BytesIO()
        Image.fromarray((rgb*255).round().to(torch.uint8).numpy()).save(out,format="PNG")
        return out.getvalue()


if __name__=="__main__":
    import contextlib
    import socket
    def offline(*a,**kw):raise OSError("Offline only")
    socket.socket.connect=socket.socket.connect_ex=socket.create_connection=offline
    op=sys.argv[1]
    with contextlib.redirect_stdout(sys.stderr):
        obj=json.load(sys.stdin.buffer)
        if op=="encode":raw=_encode(obj)
        elif op=="cover":raw=_cover(obj)
        else:raise ValueError("Unsupported local operation")
    sys.stdout.buffer.write(raw)
