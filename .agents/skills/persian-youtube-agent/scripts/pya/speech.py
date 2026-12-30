"""Local Whisper. Only canonical mono PCM crosses the short-lived worker's stdin."""
import atexit
import base64
import hashlib
import json
import math
from pathlib import Path
import subprocess
import sys
import tempfile
import threading

MODEL="whisper-large-v3-turbo"
WEIGHTS="542566a422ae4f3fd23f1ba11add198fca01bbf82e66e6a2857b3f608b1eb9d1"
FILES=("config.json","generation_config.json","tokenizer.json","tokenizer_config.json",
       "preprocessor_config.json","model.safetensors")
_busy=threading.RLock()
_worker=None
_idle=None
_label="Whisper large-v3-turbo"


def folder():
    from . import base,offline_engines
    root=offline_engines.configured("WHISPER_DIR") or base.HOME/"models"/MODEL
    try:
        if root.resolve()!=root:return None
        for name in FILES:
            path=root/name
            if path.resolve()!=path or not path.is_file() or path.stat().st_size<=0:return None
        if (root/"model.safetensors").stat().st_size<1_500_000_000:return None
        return root
    except (OSError,RuntimeError):return None


def available():
    from . import offline_engines
    py=offline_engines.configured("MODEL_PYTHON")
    return bool(py and py.is_file() and folder())


def _stop(expected=None):
    global _worker,_idle
    with _busy:
        if expected is not None and _idle is not expected:return
        if _idle:_idle.cancel()
        _idle=None
        if _worker:
            child,work,_,_=_worker
            _worker=None
            try:
                try:child.stdin.close()
                except OSError:pass
                try:child.wait(timeout=2)
                except subprocess.TimeoutExpired:child.kill();child.wait(timeout=5)
            finally:
                child.stdout.close()
                work.cleanup()


def _start(root,interpreter):
    global _worker
    from .offline_engines import environment
    if _worker and (_worker[0].poll() is not None or _worker[2:]!=(root,interpreter)):_stop()
    if not _worker:
        work=tempfile.TemporaryDirectory(prefix="uca-voice-",ignore_cleanup_errors=True)
        env=environment()
        env.update(HF_HOME=work.name,TORCH_HOME=work.name,TMP=work.name,TEMP=work.name,USERNAME="offline",
                   TMPDIR=work.name,TORCHINDUCTOR_CACHE_DIR=work.name,HF_HUB_DISABLE_IMPLICIT_TOKEN="1")
        try:
            child=subprocess.Popen([str(interpreter),"-I","-B",str(Path(__file__).resolve()),str(root)],
                stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,
                env=env,cwd=work.name,creationflags=getattr(subprocess,"CREATE_NO_WINDOW",0))
        except OSError:
            work.cleanup()
            raise
        _worker=child,work,root,interpreter
    return _worker[0]


def validate(raw,duration):
    if not isinstance(raw,dict) or raw.get("device") not in ("CUDA","CPU"):raise ValueError("device")
    entries=raw.get("segments")
    if not isinstance(entries,list) or len(entries)>600:raise ValueError("segments")
    rows=[]
    for item in entries:
        if not isinstance(item,list) or len(item)!=3:raise ValueError("segment")
        start,end,text=item
        if not all(type(v) in (float,int) and math.isfinite(v) for v in (start,end)):raise ValueError("time")
        if not isinstance(text,str) or len(text)>4000:raise ValueError("text")
        text=" ".join(text.replace("-->","→").split())
        start=round(max(0,start,rows[-1][1] if rows else 0),3)
        end=round(min(duration,end),3)
        if text and start<end:rows.append([start,end,text])
    return dict(segments=rows,device=raw["device"],engine=_label)


def recognize(pcm,lang,more=False,poker=False):
    global _idle
    from .offline_engines import configured
    if lang not in ("fa","en") or not 3200<=len(pcm)<=3840000 or len(pcm)%2:raise ValueError("PCM")
    root,py=folder(),configured("MODEL_PYTHON")
    if not root or not py:raise ValueError("مدل Whisper یا مفسر محلی آماده نیست. / Whisper model or runtime missing.")
    with _busy:
        if _idle:_idle.cancel()
        _idle=None
        try:
            child=_start(root,py)
            request=json.dumps(dict(lang=lang,poker=poker,audio=base64.b64encode(pcm).decode("ascii"))).encode()+b"\n"
            timer=threading.Timer(360,child.kill)
            timer.daemon=True
            timer.start()
            try:
                child.stdin.write(request)
                child.stdin.flush()
                for _ in range(80):
                    line=child.stdout.readline(2_000_000)
                    if not line or line.startswith(b"UCA1 "):break
            finally:timer.cancel()
            if not line.startswith(b"UCA1 ") or not line.endswith(b"\n"):raise ValueError("worker unavailable")
            raw=json.loads(line[5:])
            if raw.get("error")=="identity":
                raise ValueError("checkpoint")
            result=validate(raw,len(pcm)/32000)
        except (ValueError,OSError,AttributeError,subprocess.SubprocessError) as err:
            _stop()
            if str(err)=="checkpoint":
                raise ValueError("فایل مدل با نسخهٔ رسمی Turbo هم‌خوان نیست. / Wrong Whisper checkpoint.") from None
            raise ValueError("اجرای محلی Whisper کامل نشد. مدل، مفسر و حافظه را بررسی کن. / Check local Whisper weights, runtime and memory.") from None
        if more:
            timer=threading.Timer(60,lambda:_stop(timer))
            timer.daemon=True
            _idle=timer
            timer.start()
        else:_stop()
        return result


def _infer(net,processor,device,request):
    import numpy as np
    import torch
    data=np.frombuffer(base64.b64decode(request["audio"],validate=True),dtype="<i2").astype(np.float32)/32768
    result=dict(device="CUDA" if device=="cuda" else "CPU",segments=[])
    if not len(data) or np.max(np.abs(data))<.001:return result
    features=processor(data,sampling_rate=16000,return_tensors="pt",truncation=False,
        padding="longest",return_attention_mask=True)
    prompt=None
    if request.get("poker")=="poker" and request["lang"]=="fa":
        prompt=processor.get_prompt_ids("آموزش پوکر تگزاس هولدم. بازیکن، کارت، پات، بای‌این، پوزیشن، فلاپ، ترن، ریور، کال، رِیز، فولد، کیکر، آوت و بلوف.",return_tensors="pt").to(device)
    with torch.inference_mode():
        out=net.generate(input_features=features.input_features.to(device,dtype=net.dtype),
            attention_mask=features.attention_mask.to(device),language=request["lang"],task="transcribe",
            return_timestamps=True,return_segments=True,do_sample=False,condition_on_prev_tokens=False,prompt_ids=prompt,
            temperature=0.0,num_beams=1,compression_ratio_threshold=1.35,
            logprob_threshold=-1.0,no_speech_threshold=0.6)
    for segment in out["segments"][0]:
        text=processor.tokenizer.decode(segment["tokens"],skip_special_tokens=True).strip()
        if text:result["segments"].append([float(segment["start"]),float(segment["end"]),text])
    return result


def main():
    import contextlib
    import socket
    def offline(*a,**kw):raise OSError("Offline only")
    socket.socket.connect=socket.socket.connect_ex=socket.create_connection=socket.getaddrinfo=offline
    root=Path(sys.argv[1])
    output=sys.stdout.buffer
    with contextlib.redirect_stdout(sys.stderr):
        with (root/"model.safetensors").open("rb") as f:
            if hashlib.file_digest(f,"sha256").hexdigest()!=WEIGHTS:
                output.write(b'UCA1 {"error":"identity"}\n')
                output.flush()
                return
        import torch
        from transformers import WhisperProcessor,WhisperForConditionalGeneration
        processor=WhisperProcessor.from_pretrained(root,local_files_only=True,trust_remote_code=False)
        device="cuda" if torch.cuda.is_available() else "cpu"
        dtype=torch.float16 if device=="cuda" else torch.float32
        net=WhisperForConditionalGeneration.from_pretrained(root,local_files_only=True,trust_remote_code=False,
            use_safetensors=True,dtype=dtype).eval().to(device)
        while True:
            line=sys.stdin.buffer.readline(5_200_000)
            if not line or not line.endswith(b"\n"):return
            result=_infer(net,processor,device,json.loads(line))
            output.write(b"UCA1 "+json.dumps(result,allow_nan=False).encode()+b"\n")
            output.flush()
            del line,result


if __name__=="__main__":main()
else:atexit.register(_stop)
