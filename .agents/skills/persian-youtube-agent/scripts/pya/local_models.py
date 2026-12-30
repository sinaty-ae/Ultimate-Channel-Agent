"""Opt-in inference through a fixed, loopback-only Ollama endpoint. No model downloads."""
from . import offline_engines as engines,semantic,loopback_text
import http.client
import json
import math
import re
import threading
from contextlib import contextmanager

_BUSY = threading.BoundedSemaphore(1)
_LIMIT = 4 * 1024 * 1024
_UNAVAILABLE = "مدل محلی آماده نیست. ابزارهای آفلاین همچنان کار می‌کنند. / Local model unavailable. Offline tools still work."


@contextmanager
def _slot():
    if not _BUSY.acquire(blocking=False):
        raise ValueError("مدل در حال پردازش است. / Local model busy")
    try:
        yield
    finally:
        _BUSY.release()


def _api(route, payload=None, *, timeout=None):
    if route not in ("tags", "show", "chat", "embed"):
        raise ValueError("Unknown local operation")
    # HTTPConnection does not consult the user's proxy or follow a redirect.
    # A cold 27B model can take more than two minutes on a CPU, including
    # unstructured replies. Keep metadata probes short.
    long_chat = route=="chat" and isinstance(payload,dict) and (
        bool(payload.get("format")) or payload.get("model")=="qwen3.6-local:27b")
    if timeout is None:
        timeout = 2 if route=="tags" else 240 if long_chat else 120
    client = http.client.HTTPConnection("127.0.0.1", 11434, timeout=timeout)
    try:
        data = json.dumps(payload, ensure_ascii=False).encode() if payload is not None else None
        client.request("GET" if data is None else "POST", "/api/"+route, data, {"Content-Type":"application/json"})
        response = client.getresponse()
        if response.status != 200:
            raise ValueError(_UNAVAILABLE)
        raw = response.read(_LIMIT+1)
        if len(raw) > _LIMIT:
            raise ValueError(_UNAVAILABLE)
        body = json.loads(raw)
        if not isinstance(body,dict) or body.get("error"):
            raise ValueError(_UNAVAILABLE)
        return body
    except (OSError,ValueError,http.client.HTTPException):
        raise ValueError(_UNAVAILABLE) from None
    finally:
        client.close()


def _local(meta):
    return isinstance(meta,dict) and not any(meta.get(k) for k in ("remote_host","remote_model","remote"))


def models():
    try:
        data = _api("tags").get("models")
        if not isinstance(data,list):
            raise ValueError(_UNAVAILABLE)
        names = []
        for obj in data:
            if not _local(obj):
                continue
            name = obj.get("name")
            if (isinstance(name,str) and re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9_.:/-]{0,127}",name)
                    and not any(x in name.lower() for x in ("..","//","cloud","remote","@"))
                    and isinstance(obj.get("size"),int) and obj["size"] > 1024*1024):
                names.append(name)
        return dict(running=True,names=sorted(set(names)))
    except ValueError:
        return dict(running=False,names=[])


def available():
    result=models()
    names=list(result["names"])
    if engines.bge_folder():names.append(engines.BGE)
    if loopback_text.paths():names.append(engines.QWEN)
    return dict(result,names=names,embeddingOnly=[engines.BGE],textOnly=[engines.QWEN])


def aligned(name,texts):
    """Return a sparse mapping. A missing vector never counts as a semantic match."""
    prepared=[semantic.project(s) for s in texts] if name==engines.BGE else texts
    keys=[i for i,t in enumerate(prepared) if t]
    return dict(zip(keys,vectors(name,[texts[i] for i in keys]),strict=True)) if keys else {}


def _supports(meta, capability):
    info = meta.get("model_info")
    caps = meta.get("capabilities")
    return (_local(meta) and isinstance(info, dict) and bool(info.get("general.architecture"))
            and isinstance(caps, list) and capability in caps)


def writing_models():
    """Inspect installed metadata only. Never load a model or submit a brief here."""
    names = []
    for name in models()["names"]:
        try:
            if _supports(_api("show", dict(model=name), timeout=5), "completion"):
                names.append(name)
        except ValueError:
            continue
    if loopback_text.paths():
        names.append(engines.QWEN)
    return sorted(names, key=lambda name: ("qwen" not in name.lower(), name != "qwen3.6-local:27b"))


def _require(name,capability):
    if not name or name not in models()["names"]:
        raise ValueError(_UNAVAILABLE)
    if not _supports(_api("show", dict(model=name)), capability):
        raise ValueError("مدل محلی سازگار انتخاب کن. / Select a compatible local model.")


def chat(name, instructions, context, *, limit=850, structured=False):
    with _slot():
        if name!=engines.QWEN:_require(name,"completion")
        payload=dict(model=name,stream=False,think=False,keep_alive=0,
            messages=[dict(role="system",content=instructions),dict(role="user",content=json.dumps(context,ensure_ascii=False))],
            options=dict(temperature=.25,num_predict=limit))
        if name==engines.QWEN:return loopback_text.complete(payload['messages'],limit)
        if structured:
            from .ai_providers import short_script_schema
            payload["format"]=short_script_schema() if name=="qwen3.6-local:27b" else "json"
        body=_api("chat",payload)
        text=body.get("message",{}).get("content")
        if not isinstance(text,str) or not text.strip() or body.get("done") is not True:
            raise ValueError(_UNAVAILABLE)
        return text.strip()[:16000]


def vectors(name, texts):
    if not texts:
        return []
    cap=384 if name==engines.BGE else 128
    if len(texts)>cap:
        raise ValueError(f"Choose no more than {cap} examples")
    with _slot():
        if name==engines.BGE:
            prepared=[semantic.project(s) for s in texts]
            if not all(prepared):raise ValueError("Text outside BGE vocabulary")
            result=engines.encode(prepared)
        else:
            _require(name,"embedding")
            result=_api("embed",dict(model=name,input=[s[:500] for s in texts],keep_alive=0)).get("embeddings")
    if not isinstance(result,list) or len(result)!=len(texts):
        raise ValueError(_UNAVAILABLE)
    output=[]
    for row in result:
        if (not isinstance(row,list) or not 1<=len(row)<=8192 or output and len(row)!=len(output[0])
                or any(type(n) not in (int,float) or not math.isfinite(n) for n in row)):
            raise ValueError(_UNAVAILABLE)
        norm=math.hypot(*row)
        if not norm or not math.isfinite(norm):
            raise ValueError(_UNAVAILABLE)
        output.append([x/norm for x in row])
    return output
