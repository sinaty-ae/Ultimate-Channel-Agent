"""Recover a profile's unbound drafts after its first channel ID is set."""
import json
from hashlib import sha256
from uuid import uuid4
from . import base,board_recovery,rehearsal,revisions


class Unassigned(ValueError):
    pass


def pending(p,x):
    return bool(p.get("channel_id") and p["slug"]!="demo" and isinstance(x,dict)
                and x.get("schema")==1 and x.get("channel")=="" and x.get("slug")==p["slug"])


def local_board(p,data):
    if not pending(p,data):raise ValueError("Check local channel and profile")
    board_recovery.validate(dict(p,channel_id=""),data)
    cards=data["cards"]+[q["card"] for group in data["history"].values() for q in group]
    if any(c.get("video") or c.get("trial") for c in cards):
        raise ValueError("فقط پروژه‌های بدون اتصال مجازند. / Existing video or trial found.")
    return dict(data,channel=p["channel_id"])


def transfer(p,kind,now=None,d=None):
    """Review one file at a time. Never modify a non-empty source channel ID."""
    from . import production,scratchpad
    if rehearsal.ACTIVE.get() is not None or kind not in ("board","scratch"):
        raise ValueError("Unavailable")
    file=production.path(p) if kind=="board" else scratchpad.path(p)
    if not file.is_file() or file.resolve()!=file:raise ValueError("Cannot read local drafts")
    raw=file.read_bytes()
    obj=json.loads(raw.decode("utf-8-sig"))
    if not pending(p,obj):raise ValueError("Local-only drafts for this profile required")
    if kind=="board":
        result=local_board(p,obj)
        meta=board_recovery.describe(result)
    else:
        scratchpad.validate(dict(p,channel_id=""),obj)
        result=dict(obj,channel=p["channel_id"])
        items=list(result["items"].values())
        meta=dict(count=len(items),titles=[(v["fields"]["title"] or v["fields"]["topic"])[:150] for v in items[:10]])
    proof=revisions.fingerprint([kind,p["slug"],p["channel_id"],p["name"],sha256(raw).hexdigest()])
    if d is None:
        return dict(meta,kind=kind,slug=p["slug"],channel=p["channel_id"],name=p["name"],proof=proof)
    if d.get("confirmed") is not True or d.get("channel_id")!=p["channel_id"] or d.get("proof")!=proof:
        raise ValueError("پیش‌نمایش را دوباره بررسی کن. / Review the preview again.")
    if kind=="board":
        result["revision"]+=1
        result["log"]=(result["log"]+[dict(op="bind",at=now,id=None,title="")])[-120:]
        board_recovery.validate(p,result)
        production.desk(p,result,now)
    else:
        scratchpad.validate(p,result)
    folder=production.snapshot_dir(p)
    folder.mkdir(exist_ok=True)
    preserved=folder/("before-binding-"+kind+"-"+str(now)+"-"+uuid4().hex+".bin")
    base.create_bytes(preserved,raw)
    actual=base.get_profile(p["slug"])
    if (preserved.read_bytes()!=raw or file.read_bytes()!=raw or actual["channel_id"]!=p["channel_id"]
            or actual["name"]!=p["name"]):
        raise ValueError("فایل یا مقصد تغییر کرده. / Drafts or target changed. Reload first.")
    base.save(file,result)
    return dict(preserved=str(preserved),count=meta["count"])
