"""Explicit one-video YouTube consent. No refresh token, automatic retry or scheduled worker."""
import datetime as dt
import hashlib
import http.client
import json
import re
import secrets
import threading
import time
from . import base, google, vault

_tickets = {}
_lock = threading.Lock()
_PREFIX = "/upload/youtube/v3/"


def linked(p):
    return p["slug"]!="demo" and bool(re.fullmatch(r"UC[A-Za-z0-9_-]{22}",p["channel_id"]))


def schedule(value):
    try:
        when = dt.datetime.fromisoformat(value)
        if when.tzinfo and when > dt.datetime.now(dt.timezone.utc)+dt.timedelta(seconds=60):
            return when.astimezone(dt.timezone.utc).isoformat(timespec="seconds").replace("+00:00","Z")
    except (TypeError, ValueError):
        pass
    raise ValueError("زمان انتشار باید در آینده باشد. / Choose a future publish time.")


def asset(path,name):
    f = path/name
    if f.resolve()!=f or not f.is_file() or not 0<f.stat().st_size<=100*1024*1024:
        raise ValueError("Check exported files (100 MB limit)")
    return f.read_bytes()


def fingerprint(path,cover):
    files=["video.mp4","storyboard.json"]+(["cover.jpg"] if cover else [])
    return [hashlib.sha256(asset(path,name)).hexdigest() for name in files]


def review(p,path,info,d):
    if not linked(p) or (path/"upload.json").exists():
        raise ValueError("کانال را وصل کن یا سابقۀ آپلود را بررسی کن. / Check channel or existing upload.")
    mode=d.get("visibility")
    if mode not in ("private","unlisted","public","schedule"):
        raise ValueError("Select visibility")
    if any(type(d.get(k)) is not bool for k in ("kids","synthetic","thumbnail")):
        raise ValueError("Confirm audience and synthetic media choices")
    spec=json.loads(asset(path,"storyboard.json"))
    tags=list(dict.fromkeys(t.strip() for t in re.split("[,،]",spec["tags"]) if t.strip()))
    if (not 0<len(spec["title"])<=100 or len(spec["description"].encode())>5000 or
            re.search("[<>]",spec["title"]+spec["description"]) or
            sum(len(t)+1+2*(" " in t) for t in tags)>500):
        raise ValueError("عنوان، توضیحات و برچسب‌ها را کوتاه کن و علامت‌های زاویه‌دار را بردار. / Check metadata.")
    snippet=dict(title=spec["title"],description=spec["description"],tags=tags,categoryId="22",
                 defaultLanguage=spec["language"])
    status=dict(privacyStatus="private" if mode=="schedule" else mode,selfDeclaredMadeForKids=d["kids"],
                containsSyntheticMedia=d["synthetic"])
    if mode=="schedule":
        status["publishAt"]=schedule(d.get("publishAt"))
    ticket=secrets.token_urlsafe(24)
    summary=dict(channel=p["channel_id"],name=p["name"],id=info["id"],visibility=mode,
                 thumbnail=d["thumbnail"],snippet=snippet,status=status)
    hashes=fingerprint(path,d["thumbnail"])
    with _lock:
        now=time.monotonic()
        for key in list(_tickets):
            expiry,owner,old,_=_tickets[key]
            if now>=expiry or (owner==p["slug"] and old["id"]==info["id"]):
                _tickets.pop(key)
        _tickets[ticket]=(now+600,p["slug"],summary,hashes)
    return dict(ticket=ticket,**summary)


def post(resource,token,mime,body):
    conn=http.client.HTTPSConnection("www.googleapis.com",timeout=180)
    try:
        conn.request("POST",_PREFIX+resource,body=body,
                     headers={"Authorization":"Bearer "+token,"Content-Type":mime,"Content-Length":str(len(body))})
        reply=conn.getresponse()
        data=reply.read(1024*1024)
        if not 200<=reply.status<300:
            raise ValueError("YouTube declined the request")
        return json.loads(data)
    finally:
        conn.close()


def insert(token,summary,video):
    boundary=secrets.token_hex(24)
    part=("--"+boundary).encode("ascii")
    payload=json.dumps(dict(snippet=summary["snippet"],status=summary["status"]),ensure_ascii=False).encode()
    body=(part+b"\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n"+payload+
          b"\r\n"+part+b"\r\nContent-Type: video/mp4\r\n\r\n"+video+b"\r\n"+part+b"--\r\n")
    return post("videos?part=snippet,status&uploadType=multipart&notifySubscribers=false",token,
                "multipart/related; boundary="+boundary,body)


def send(p,path,info,d):
    if d.get("confirm") is not True or not linked(p):
        raise ValueError("Explicit confirmation required")
    with _lock:
        item=_tickets.pop(d.get("ticket"),None)
    if not item or item[0]<=time.monotonic():
        raise ValueError("Review expired")
    _,owner,summary,hashes=item
    if (owner!=p["slug"] or summary["channel"]!=p["channel_id"] or summary["id"]!=info["id"]
            or (path/"upload.json").exists() or fingerprint(path,summary["thumbnail"])!=hashes):
        raise ValueError("Upload review changed")
    try:
        token=google.consent(vault.unprotect(),upload=True)["access_token"]
        channels=google.request(google.DATA+"channels",dict(mine="true",part="id",maxResults=50),token)
    except Exception:
        raise ValueError("ورود گوگل تأیید نشد. هیچ ویدیویی ارسال نشد. / Google sign-in failed. No upload.") from None
    if ([x.get("id") for x in channels.get("items",[])]!=[p["channel_id"]] or
            base.get_profile(owner)["channel_id"]!=summary["channel"]):
        raise ValueError("کانال انتخابی با این پروژه یکسان نیست. / Select the matching channel.")
    if "publishAt" in summary["status"]:
        schedule(summary["status"]["publishAt"])
    video=asset(path,"video.mp4")
    cover=asset(path,"cover.jpg") if summary["thumbnail"] else None
    if hashlib.sha256(video).hexdigest()!=hashes[0] or (cover and hashlib.sha256(cover).hexdigest()!=hashes[-1]):
        raise ValueError("Files changed. Review again.")
    receipt=dict(state="uncertain",at=dt.datetime.now(dt.timezone.utc).isoformat(),requested=summary["visibility"])
    dest=path/"upload.json"
    # Exclusive durable marker before transmitting media, including across dashboard processes.
    base.create_bytes(dest,json.dumps(receipt).encode())
    try:
        result=insert(token,summary,video)
        vid=result["id"]
        if not re.fullmatch(r"[-a-zA-Z0-9_]{11}",vid):
            raise ValueError()
    except Exception:
        return receipt
    actual=result.get("status",{})
    receipt.update(state="uploaded",video=vid,privacy=actual.get("privacyStatus","unknown"),
                   scheduled=actual.get("publishAt"),cover="pending" if cover else "skipped")
    base.save(dest,receipt)
    if cover:
        try:
            post("thumbnails/set?uploadType=media&videoId="+vid,token,"image/jpeg",cover)
            receipt["cover"]="uploaded"
        except Exception:
            receipt["cover"]="failed"
        base.save(dest,receipt)
    return receipt
