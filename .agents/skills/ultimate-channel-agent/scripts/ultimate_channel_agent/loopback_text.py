"""Run one private, transient, offline text inference with a locally supplied llama.cpp."""
from contextlib import contextmanager
import http.client
import json
import os
import secrets
import socket
import subprocess
import tempfile
import time
from . import offline_engines as runtime


def paths():
    exe=runtime.configured("LLAMA_SERVER")
    model=runtime.configured("QWEN")
    if (exe and exe.is_file() and exe.name in ("llama-server","llama-server.exe") and
        model and model.is_file() and model.name=="Qwen3.6-27B-Q4_K_M.gguf"):
        return exe,model


def _request(port,route,token,payload=None):
    if route not in ("models","chat/completions"):raise ValueError("Invalid local operation")
    c=http.client.HTTPConnection("127.0.0.1",port,timeout=2 if payload is None else 180)
    try:
        c.request("GET" if payload is None else "POST","/v1/"+route,
                  None if payload is None else json.dumps(payload,ensure_ascii=False).encode(),
                  {"Authorization":"Bearer "+token,"Content-Type":"application/json"})
        r=c.getresponse()
        if r.status==503 and payload is None:return None
        if r.status!=200:raise ValueError("Local model rejected request")
        data=r.read(1024*1024+1)
        if len(data)>1024*1024:raise ValueError("Model response too large")
        return json.loads(data)
    finally:c.close()


@contextmanager
def _instance():
    pair=paths()
    if not pair:raise ValueError("Local llama.cpp or Qwen weights unavailable")
    exe,model=pair
    alias="uca-"+secrets.token_hex(16)
    env=runtime.environment()
    token=secrets.token_urlsafe(32)
    env["LLAMA_API_KEY"]=token
    vendor=runtime.configured("LLAMA_VENDOR")
    if vendor and vendor.is_dir():env["PATH"]=str(vendor)+os.pathsep+env.get("PATH","")
    with socket.socket(socket.AF_INET,socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1",0))
        port=s.getsockname()[1]
    command=[str(exe),"--offline","--no-webui","--no-agent","--no-slots","--no-mmproj","--no-warmup",
             "--no-cache-prompt","--no-cache-idle-slots","--host","127.0.0.1","--port",str(port),
             "--alias",alias,"--model",str(model),"--ctx-size","8192","--parallel","1",
             "--reasoning","off","--gpu-layers","auto","--log-disable"]
    with tempfile.TemporaryDirectory(prefix="uca-llm-") as work:
        env.update(TEMP=work,TMP=work,TMPDIR=work,HF_HOME=work)
        child=subprocess.Popen(command,env=env,cwd=work,stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,creationflags=getattr(subprocess,"CREATE_NO_WINDOW",0))
        try:
            stop=time.monotonic()+180
            while child.poll() is None and time.monotonic()<stop:
                try:state=_request(port,"models",token)
                except (ConnectionError,TimeoutError,http.client.RemoteDisconnected):state=None
                if state is not None:
                    if not any(x.get("id")==alias for x in state.get("data",[])):break
                    if child.poll() is None:
                        yield port,alias,token
                        return
                time.sleep(.25)
            raise ValueError("Local model did not start")
        finally:
            if child.poll() is None:
                child.terminate()
                try:child.wait(timeout=8)
                except subprocess.TimeoutExpired:
                    child.kill()
                    child.wait()


def complete(messages,limit):
    try:
        with _instance() as (port,alias,token):
            body=_request(port,"chat/completions",token,dict(model=alias,messages=messages,
                          temperature=0,max_tokens=min(limit,1500),stream=False))
            row=body["choices"][0]
            text=row["message"]["content"]
            if row["finish_reason"]=="stop" and isinstance(text,str) and text.strip():return text.strip()[:16000]
    except (OSError,ValueError,KeyError,IndexError,TypeError,AttributeError,http.client.HTTPException):pass
    raise ValueError("مدل متن آماده نیست یا ورودی طولانی است. / Check local model, memory and context length.")
