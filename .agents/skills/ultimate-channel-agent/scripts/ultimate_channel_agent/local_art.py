"""Optional, strictly offline cover background adapter. The dashboard never installs or pulls weights."""
from pathlib import Path
import base64
import importlib.util
import json
import os
import subprocess
import sys
import threading

_lock=threading.BoundedSemaphore(1)
_MISSING="مدل تصویر محلی آماده نیست. / Local cover pipeline unavailable."


def capabilities():
    from . import base
    root=base.HOME/"models"/"cover"
    ready=root.resolve()==root and (root/"model_index.json").is_file()
    return dict(model=ready,installed=all(importlib.util.find_spec(x) is not None for x in ("diffusers","torch","transformers","safetensors")))


def background(d):
    from . import base
    prompt=d.get("prompt")
    if not isinstance(prompt,str) or not 1<=len(prompt.strip())<=500:raise ValueError("Check prompt length")
    if d.get("engine")=="comfy":
        from . import offline_engines,local_models
        with local_models._slot():
            data=offline_engines.background(prompt,d.get("tall") is True)
        size=(448,768) if d.get("tall") is True else (768,448)
        if (not data.startswith(b"\x89PNG\r\n\x1a\n") or len(data)>4_000_000 or
                tuple(int.from_bytes(data[i:i+4],"big") for i in [16,20])!=size):
            raise ValueError(_MISSING)
        return dict(png=base64.b64encode(data).decode())
    if not all(capabilities().values()):raise ValueError(_MISSING)
    root=base.HOME/"models"/"cover"
    if any(x.is_symlink() or x.resolve()!=x or x.suffix in (".py",".bin",".pkl",".ckpt",".pt",".pth") for x in root.rglob("*")):
        raise ValueError("Standalone local safetensors directory required.")
    if not _lock.acquire(blocking=False):raise ValueError("Local image model is busy")
    try:
        # Keep child settings independent of browser parameters. No channel data, file paths or URLs in prompts.
        env={k:v for k,v in os.environ.items() if k.upper() in ("PATH","SYSTEMROOT","WINDIR","TEMP","TMP","USERPROFILE","HOME","APPDATA","LOCALAPPDATA","PROGRAMFILES","PROGRAMFILES(X86)","SYSTEMDRIVE","COMSPEC")}
        env.update(HF_HUB_OFFLINE="1",TRANSFORMERS_OFFLINE="1",HF_HUB_DISABLE_TELEMETRY="1",DO_NOT_TRACK="1")
        proc=subprocess.run([sys.executable,"-I","-B",str(Path(__file__).resolve()),"render"],
              input=json.dumps({"prompt":prompt,"tall":d.get("tall") is True}).encode(),
              env=env,cwd=root,capture_output=True,timeout=420,creationflags=getattr(subprocess,"CREATE_NO_WINDOW",0))
        data=proc.stdout
        if proc.returncode or not data.startswith(b"\x89PNG\r\n\x1a\n") or len(data)>4_000_000:raise ValueError(_MISSING)
        return dict(png=base64.b64encode(data).decode())
    except subprocess.TimeoutExpired:raise ValueError("Local image generation timed out") from None
    finally:_lock.release()


def render():
    import socket
    def offline(*args,**kw):raise OSError("Offline only")
    socket.socket.connect=offline
    socket.socket.connect_ex=offline
    socket.create_connection=offline
    from diffusers import StableDiffusionPipeline
    import torch
    data=json.load(sys.stdin.buffer)
    gpu=torch.cuda.is_available()
    model=StableDiffusionPipeline.from_pretrained(".",use_safetensors=True,local_files_only=True,
                torch_dtype=torch.float16 if gpu else torch.float32)
    model=model.to("cuda" if gpu else "cpu")
    w,h=(448,768) if data["tall"] else (768,448)
    out=model(data["prompt"],height=h,width=w,num_inference_steps=18)
    if any(out.nsfw_content_detected or []):raise ValueError("Filtered")
    out.images[0].save(sys.stdout.buffer,format="PNG")


if __name__=="__main__" and sys.argv[1:]==["render"]:render()
