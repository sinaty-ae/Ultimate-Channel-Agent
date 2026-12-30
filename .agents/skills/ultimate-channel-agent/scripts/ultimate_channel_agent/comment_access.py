"""Locally configured public-data key. The UI can replace/forget it but never read it."""
import base64
import os
import re
from . import base, vault

PREFIX = "ultimate-channel-agent-public-comments:"


def environment_key():
    return os.environ.get("UCA_YOUTUBE_PUBLIC_KEY") or os.environ.get("PYA_YOUTUBE_PUBLIC_KEY", "")


def path():
    target=base.HOME/"public-comments.dpapi"
    if target.resolve()!=target:raise ValueError("Invalid local key location")
    return target


def status():
    return "environment" if environment_key() else "local" if path().is_file() else "missing"


def configure(p,d):
    if (p["slug"]=="demo" or not p.get("channel_id") or p["channel_id"]!=d.get("channel_id")
            or d.get("online")):
        raise ValueError("Check channel and local settings")
    if d.get("forget") is True:
        path().unlink(missing_ok=True)
    else:
        key=d.get("value")
        if not isinstance(key,str) or not re.fullmatch(r"[a-zA-Z0-9_-]{24,128}",key.strip()):
            raise ValueError("کلید معتبر Google API لازم است. / Invalid API key format.")
        raw=(PREFIX+key.strip()).encode("ascii")
        sealed=vault.transform(raw)
        if vault.transform(sealed,True)!=raw:raise ValueError("Could not verify local storage")
        base.save(path(),base64.b64encode(sealed).decode("ascii"))
    return {"access":status()}


def load():
    key=environment_key()
    if not key and path().is_file():
        try:
            raw=vault.transform(base64.b64decode(path().read_bytes(),validate=True),True).decode("ascii")
            if raw.startswith((PREFIX, "pya-public-comments:")):key=raw.split(":",1)[1]
        except (ValueError,OSError):
            key=""
    return key if re.fullmatch(r"[a-zA-Z0-9_-]{24,128}",key) else None
