"""Per-user Windows credential storage. No plaintext fallback or browser storage."""
import base64
import ctypes as ct
from ctypes import wintypes as wt
import json
import os
import re
from . import base

class Blob(ct.Structure):
    _fields_=[("size",wt.DWORD),("data",ct.c_void_p)]

def transform(data,decrypt=False):
    if os.name!="nt":
        raise ValueError("Persistent Google access requires Windows DPAPI on this build.")
    raw=ct.create_string_buffer(data)
    source=Blob(len(data),ct.addressof(raw))
    out=Blob()
    crypt=ct.WinDLL("crypt32",use_last_error=True)
    fn=crypt.CryptUnprotectData if decrypt else crypt.CryptProtectData
    fn.argtypes=[ct.POINTER(Blob),ct.c_void_p,ct.c_void_p,ct.c_void_p,ct.c_void_p,wt.DWORD,ct.POINTER(Blob)]
    fn.restype=wt.BOOL
    try:
        # CRYPTPROTECT_UI_FORBIDDEN. No machine-wide flag.
        if not fn(ct.byref(source),None,None,None,None,1,ct.byref(out)):
            raise ValueError("Windows could not open this local credential. Reconnect under the same Windows account.")
        return ct.string_at(out.data,out.size)
    finally:
        ct.memset(raw,0,len(data))
        if out.data:
            ct.memset(out.data,0,out.size)
            free=ct.WinDLL("kernel32").LocalFree
            free.argtypes=[ct.c_void_p]
            free.restype=ct.c_void_p
            free(out.data)

def path(p=None):
    target=(base.profile_dir(p["slug"])/"youtube.dpapi" if p else base.HOME/"desktop.dpapi")
    if target.resolve()!=target: raise ValueError("Invalid local vault path")
    return target

def protect(obj,p=None):
    value=dict(purpose="channel" if p else "client",channel_id=p["channel_id"] if p else "",data=obj)
    blob=transform(json.dumps(value).encode("utf-8"))
    base.save(path(p),base64.b64encode(blob).decode("ascii"))

def unprotect(p=None):
    t=path(p)
    if not t.is_file(): raise ValueError("اتصال گوگل تنظیم نشده است. / Google connection not configured.")
    try:
        obj=json.loads(transform(base64.b64decode(t.read_bytes(),validate=True),True))
        if obj["purpose"]!=("channel" if p else "client") or obj["channel_id"]!=(p["channel_id"] if p else ""):
            raise ValueError()
        return obj["data"]
    except (ValueError,TypeError,KeyError,OSError):
        raise ValueError("مجوز این حساب ویندوز قابل خواندن نیست. اتصال را دوباره تنظیم کن. / Check Windows user and reconnect.") from None

def client_config(config):
    client=config.get("installed",{}) if isinstance(config,dict) else {}
    if not isinstance(client,dict) or not re.fullmatch(r"[\w.-]+\.apps\.googleusercontent\.com",str(client.get("client_id","")),re.ASCII):
        raise ValueError("فایل Desktop app گوگل لازم است. / Expected a Google Desktop app JSON.")
    # Never follow an endpoint supplied by an imported file.
    return {k:str(client[k]) for k in ("client_id","client_secret") if client.get(k)}

def install(file,project=None):
    if file.resolve().is_relative_to(base.ROOT) or file.stat().st_size>32768:
        raise ValueError("Keep the small desktop client file outside the project.")
    try:
        raw=base.read(file)
        client=client_config(raw)
        if project and raw["installed"].get("project_id")!=project:raise ValueError()
    except (ValueError,KeyError,TypeError,AttributeError):
        raise ValueError("Invalid desktop client file or project") from None
    if path().exists() and unprotect()!=client: raise ValueError("Another local desktop client is already configured.")
    protect(client)
    if unprotect()!=client:raise ValueError("Credential verification failed")
    return {"configured":True,"storage":"Windows CurrentUser DPAPI"}
