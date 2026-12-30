"""Validate and preview local board recovery, retaining the original bytes on explicit restore."""
from hashlib import sha256
from uuid import uuid4
import json
from . import agenda,base,catalog,pilot,revisions


class Damaged(ValueError):
    pass


def check(ok):
    if not ok:raise Damaged("ساختار میز تولید ناقص است. / Invalid board structure.")


def count(n):
    return type(n) is int and n>=0


def stamp(n):
    return count(n) and 0<n<32503680000


def validate_card(c):
    from . import production as prod
    check(isinstance(c,dict) and prod.ID.fullmatch(c["id"]) and c["stage"] in prod.STAGES)
    normal=prod.clean(c)
    check(all(c[k]==v for k,v in normal.items()))
    check(stamp(c["created"]) and stamp(c["updated"]) and isinstance(c["known"],list))
    check(all(isinstance(vid,str) and catalog.VID.fullmatch(vid) for vid in c["known"]))
    check((c["stage"]=="linked")==(c["video"] is not None))
    check(c["video"] is None or c["format"]!="post" and catalog.VID.fullmatch(c["video"]))
    if c["slot"] is not None:
        x=c["slot"]
        check(stamp(x["at"]) and x==agenda.slot(x["day"],x["clock"],x["zone"],x["fold"]))
    if c.get("origin") is not None:
        o=c["origin"]
        check(isinstance(o,dict) and count(o["index"]) and count(o["offset"]))
        if "signal" in o:
            f=o["signal"]
            check(isinstance(f["factors"],list) and all(isinstance(z,dict) for z in f["factors"]))
    if "track" in c:
        t=c["track"]
        check(c["format"]!="post" and t["mode"] in ("srt","vtt") and stamp(t["at"]))
        check(type(t["offset"]) is int and abs(t["offset"])<=60000 and isinstance(t["script"],str))
        check(isinstance(t["cues"],list) and 1<=len(t["cues"])<=4000 and "plain" in t)
        end=0
        for line in t["cues"]:
            a,b,text=line["start"],line["end"],line["text"]
            check(count(a) and count(b) and end<=a<b<=86400000 and isinstance(text,str) and 0<len(text)<=4000)
            end=b
    if "trial" in c:
        s=c["trial"]
        check(stamp(s["at"]) and isinstance(s["identity"],str) and isinstance(s["title"],str))
        check(s["format"] in ("short","long") and isinstance(s["known"],list))
        base.tz(s["zone"])
        q=s["plan"]
        key=q["key"]
        check(key in pilot.MEASURES and q["eligible"] is True)
        if key in pilot.TARGETS:
            if "source" in q:check(isinstance(q["source"],str) and q["source"].strip())
            check(q["hours"]==pilot.TARGETS[key] and count(q["n"]) and q["n"]>=3)
            check(type(q["reference"]) in (int,float) and 0<q["reference"]<float("inf"))
        else:check(q["source"] in ("api","studio") and count(q["days"]) and q["days"]>=7)


def validate(p,db):
    from . import production as prod
    if isinstance(db,dict) and (("schema" in db and db["schema"]!=1) or
        ("channel" in db and db["channel"]!=p["channel_id"]) or ("slug" in db and db["slug"]!=p["slug"])):
        raise ValueError("Production profile or version mismatch")
    try:
        check(isinstance(db,dict) and db["schema"]==1 and db["channel"]==p["channel_id"] and db["slug"]==p["slug"])
        check(count(db["revision"]) and isinstance(db["cards"],list) and len(db["cards"])<=prod.MAX_CARDS)
        check(isinstance(db["history"],dict) and isinstance(db["log"],list))
        ids=set()
        linked=set()
        for c in db["cards"]:
            validate_card(c)
            check(c["id"] not in ids)
            ids.add(c["id"])
            if c["video"]:
                check(c["video"] not in linked)
                linked.add(c["video"])
        for uid,versions in db["history"].items():
            check(uid in ids and isinstance(versions,list) and len(versions)<=12)
            for x in versions:
                check(prod.ID.fullmatch(x["key"]) and stamp(x["at"]) and isinstance(x["op"],str) and x["card"]["id"]==uid)
                validate_card(x["card"])
        for action in db["log"]:
            check(isinstance(action,dict) and stamp(action["at"]) and isinstance(action["op"],str))
        return db
    except (TypeError,KeyError,AttributeError,ValueError,OverflowError,OSError) as exc:
        raise Damaged("میز تولید نیاز به بازیابی دارد. / Check production backups.") from exc


def describe(db):
    cards=db["cards"]
    return dict(count=len(cards),linked=sum(bool(c["video"]) for c in cards),
        slots=sum(bool(c["slot"]) for c in cards),trials=sum("trial" in c for c in cards),
        tracks=sum("track" in c for c in cards),titles=[c["title"] for c in cards[:10]])


def archive(p,key):
    from . import production as prod
    if key not in prod.copies(p):raise ValueError("Unknown copy")
    try:
        payload=base.read(prod.snapshot_dir(p)/(key+".json"))
        from . import local_binding
        board=payload["board"]
        unassigned=local_binding.pending(p,board)
        if not unassigned:validate(p,board)
        check(payload["digest"]==revisions.fingerprint(board) and len(board["cards"])==payload["count"])
        check(stamp(payload["at"]) and payload["reason"] in ("manual","before_restore"))
        check(len(json.dumps(board,ensure_ascii=False).encode())<=30000000)
        if unassigned:
            board=local_binding.local_board(p,board)
            return dict(payload,board=board,digest=revisions.fingerprint(board),unassigned=True)
        return dict(payload,unassigned=False)
    except (KeyError,TypeError,ValueError,AttributeError,RecursionError) as exc:
        raise ValueError("پشتیبان ناسازگار است. نسخهٔ دیگری را انتخاب کن. / Invalid backup. Select another copy.") from exc


def rescue(p,action,d,now):
    from . import production as prod
    file=prod.path(p)
    if not file.is_file() or file.resolve()!=file:raise ValueError("Cannot read board")
    raw=file.read_bytes()
    signature=sha256(raw).hexdigest()
    if action=="production":
        return dict(rescue=True,zone=p["zone"],keys=prod.copies(p),folder=str(prod.snapshot_dir(p)),size=len(raw))
    if action!="production_rescue" or d.get("channel_id")!=p["channel_id"]:
        raise Damaged("ابتدا پشتیبان را بررسی کن. / Check backups first.")
    copy=archive(p,d.get("copy"))
    proof=revisions.fingerprint([signature,copy["digest"],d["copy"],p["slug"],p["channel_id"]])
    if d.get("op")=="preview":return dict(describe(copy["board"]),unassigned=copy["unassigned"],proof=proof,at=copy["at"])
    if d.get("op")!="restore" or d.get("proof")!=proof or d.get("confirmed") is not True:
        raise ValueError("پیش‌نمایش را دوباره بررسی کن. / Review the preview again.")
    board=copy["board"]
    board["revision"]=max(now,board["revision"]+1)
    board["log"]=(board["log"]+[dict(op="rescue",at=now,id=None,title="")])[-120:]
    prod.desk(p,board,now)
    preserved=prod.snapshot_dir(p)/("original-"+str(now)+"-"+uuid4().hex+".bin")
    base.create_bytes(preserved,raw)
    if preserved.read_bytes()!=raw or file.read_bytes()!=raw:
        raise ValueError("File changed during recovery. Reload the page.")
    base.save(file,board)
    return dict(preserved=str(preserved))
