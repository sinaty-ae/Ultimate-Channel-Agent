"""Small, private, per-channel cache. Only an online refresh queues downloads."""
import os
import re
import tempfile
import threading
import time
from http.client import HTTPSConnection, HTTPException
from pathlib import Path
from . import base

LIMIT = 384 * 1024
MAX_AGE = 7 * 86400
VIDEO = re.compile(r"[A-Za-z0-9_-]{11}")
_pending = {}
_lock = threading.Lock()
_worker = None


def location(profile, vid):
    cid = profile.get("channel_id", "")
    if not VIDEO.fullmatch(vid) or not re.fullmatch(r"UC[A-Za-z0-9_-]{22}", cid):
        raise ValueError("Invalid thumbnail")
    # Keep case-sensitive video and channel IDs distinct on Windows too.
    path = (base.profile_dir(profile["slug"]) / "thumbnails" /
            cid.encode("ascii").hex() / (vid.encode("ascii").hex() + ".img"))
    if path.resolve() != path:
        raise ValueError("Invalid thumbnail path")
    return path


def media_type(raw):
    if not 16 <= len(raw) <= LIMIT:
        return None
    if raw.startswith(b"\xff\xd8\xff") and raw.endswith(b"\xff\xd9"):
        return "image/jpeg"
    if raw.startswith(b"RIFF") and raw[8:12] == b"WEBP":
        return "image/webp"
    if raw[4:12] == b"ftypavif":
        return "image/avif"
    return None


def put(profile, vid, raw, *, portrait=False):
    if not media_type(raw):
        raise ValueError("Invalid image")
    path = avatar_path(profile,vid) if portrait else location(profile, vid)
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as f:
        tmp = Path(f.name)
    try:
        tmp.write_bytes(raw)
        os.replace(tmp, path)
    finally:
        tmp.unlink(missing_ok=True)


def read(profile, vid, *, portrait=False):
    path = avatar_path(profile,vid) if portrait else location(profile, vid)
    if path.is_file():
        with path.open("rb") as f:
            raw = f.read(LIMIT + 1)
        mime = media_type(raw)
        if mime:
            return raw, mime
    return None


def download(vid):
    # No account headers, cookies, analytics, redirects or user-provided URLs.
    if not VIDEO.fullmatch(vid):
        raise ValueError("Invalid video")
    c = HTTPSConnection("i.ytimg.com", timeout=5)
    try:
        c.request("GET", f"/vi/{vid}/mqdefault.jpg", headers={"Accept": "image/jpeg"})
        r = c.getresponse()
        if r.status == 200 and r.headers.get_content_type() in ("image/jpeg", "image/avif", "image/webp"):
            raw = r.read(LIMIT + 1)
            if media_type(raw):
                return raw
    finally:
        c.close()


def _run():
    global _worker
    while True:
        with _lock:
            if not _pending:
                _worker = None
                return
            (_, cid, vid), profile = _pending.popitem()
        try:
            path = location(profile, vid)
            if path.is_file() and time.time() - path.stat().st_mtime < MAX_AGE:
                continue
            current = base.get_profile(profile["slug"])
            if current["channel_id"] != cid:
                continue
            from .connection import status
            if not status(current)["connected"]:
                continue
            raw = download(vid)
            if raw:
                put(profile, vid, raw)
        except (HTTPException, OSError, ValueError, KeyError):
            # A missing thumbnail must never fail analytics or erase a good image.
            continue


def enqueue(profile, ids):
    global _worker
    with _lock:
        for vid in reversed(list(dict.fromkeys(ids))):
            if VIDEO.fullmatch(vid):
                _pending[(profile["slug"], profile["channel_id"], vid)] = profile
        if _pending and not (_worker and _worker.is_alive()):
            _worker = threading.Thread(target=_run, name="YouTube thumbnails", daemon=True)
            _worker.start()


def avatar_path(p,cid):
    if not re.fullmatch(r"UC[0-9A-Za-z_-]{22}",cid):
        raise ValueError("Invalid channel")
    target=location(p,"_"*11).with_name("peer-"+cid.encode("ascii").hex()+".img")
    if target.resolve()!=target:raise ValueError("Invalid profile image path")
    return target


def avatar(url):
    from urllib.parse import urlsplit
    parts=urlsplit(url)
    if (parts.scheme!="https" or parts.netloc not in ("yt3.ggpht.com","yt3.googleusercontent.com")
        or not parts.path.startswith("/") or len(url)>1800):return
    conn=HTTPSConnection(parts.netloc,timeout=4)
    try:
        conn.request("GET",parts.path+("?"+parts.query if parts.query else ""),headers={"Accept":"image/jpeg,image/webp"})
        r=conn.getresponse()
        if r.status==200:
            raw=r.read(LIMIT+1)
            if media_type(raw):return raw
    finally:
        conn.close()


def peer_images(p,d):
    """Explicit read for one currently displayed peer. IDs never come from the client list."""
    from . import rivals
    if d.get("online") is not True:raise ValueError("Read-only online action required")
    cid=d.get("peer")
    if not isinstance(cid,str) or not rivals.CID.fullmatch(cid):raise ValueError("Invalid peer")
    cards=rivals.run(p,"radar",{})["insight"]["cards"]
    row=next((x for x in cards if x["id"]==cid),None)
    if not row:raise ValueError("No current peer")
    read,_=rivals.get_reader(p)
    channels=read("channels",part="snippet",id=cid,maxResults=1)
    ch=next((x for x in channels if x.get("id")==cid),None)
    if not ch:raise ValueError("Public profile unavailable")
    sources=ch.get("snippet",{}).get("thumbnails",{})
    uri=(sources.get("medium") or sources.get("default") or {}).get("url","")
    count=0
    tasks=[(cid,True)]+[(v["id"],False) for v in row["clips"][:3] if VIDEO.fullmatch(v["id"])]
    for key,portrait in tasks:
        try:
            raw=avatar(uri) if portrait else download(key)
            if raw:
                put(p,key,raw,portrait=portrait)
                count+=1
        except (OSError,ValueError,HTTPException):
            continue
    return dict(saved=count,requested=len(tasks))
