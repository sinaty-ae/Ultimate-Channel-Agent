"""Opt-in local recovery copies. Separate from production cards and backups."""
from uuid import uuid4
from . import base,revisions

LIMIT=12


def path(p):
    return base.profile_dir(p["slug"])/"production-scratch.json"


def fields(d):
    from .production import FIELDS,TYPES
    if not isinstance(d,dict) or d.get("format") not in TYPES:raise ValueError("Invalid working copy")
    out=dict(format=d["format"])
    for k,n in FIELDS.items():
        v=d.get(k,"")
        if not isinstance(v,str) or len(v)>n or "\0" in v:raise ValueError("Invalid field "+k)
        v.encode("utf-8")
        out[k]=v
    return out


def read(p):
    try:
        data=base.read(path(p),dict(schema=1,channel=p["channel_id"],slug=p["slug"],items={}))
    except (ValueError,RecursionError) as exc:
        raise ValueError("نسخه‌های موقت خوانده نشدند. / Cannot read working copies.") from exc
    return validate(p,data)


def validate(p,data):
    from .production import ID
    if (not isinstance(data,dict) or type(data.get("schema")) is not int or data.get("schema")!=1 or data.get("channel")!=p["channel_id"]
            or data.get("slug")!=p["slug"] or not isinstance(data.get("items"),dict)):
        raise ValueError("Invalid working copies")
    for k,x in data["items"].items():
        if (not isinstance(k,str) or not ID.fullmatch(k) or not isinstance(x,dict) or x.get("key")!=k
            or type(x.get("at")) is not int or not 0<x["at"]<32503680000
            or type(x.get("revision")) is not int or x["revision"]<1 or type(x.get("expected")) is not int
            or x["expected"]<0 or "id" not in x
            or x["id"] is not None and (not isinstance(x["id"],str) or not ID.fullmatch(x["id"]))
            or fields(x.get("fields"))!=x["fields"]):
            raise ValueError("Invalid working copy")
    return data


def summary(x,db):
    f=x["fields"]
    card=next((c for c in db["cards"] if c["id"]==x["id"]),None)
    can=bool(card and card["stage"] not in ("linked","archived") and
        x.get("match")==revisions.fingerprint(card))
    mode=("edit" if can else "fork") if x["id"] else "new"
    return dict(key=x["key"],revision=x["revision"],at=x["at"],mode=mode,format=f["format"],
                title=f["title"].strip() or f["topic"].strip()[:100],characters=len(f["script"]))


def listing(p,db):
    try:
        items=read(p)["items"].values()
        return dict(items=[summary(x,db) for x in sorted(items,key=lambda q:-q["at"])],limit=LIMIT)
    except (OSError,ValueError,TypeError,KeyError,RecursionError):
        from . import local_binding
        try:
            return dict(items=[],limit=LIMIT,binding=local_binding.transfer(p,"scratch"))
        except (OSError,ValueError,TypeError,KeyError,AttributeError,RecursionError):
            try:
                return dict(items=[],limit=LIMIT,error=True,preview=recover(p))
            except (OSError,ValueError,TypeError,KeyError,AttributeError,RecursionError):
                return dict(items=[],limit=LIMIT,error=True)


def recover(p,d=None,now=None):
    """Only restore individually valid entries with a matching file envelope."""
    import json
    from hashlib import sha256
    from . import production,rehearsal
    if rehearsal.ACTIVE.get() is not None:raise ValueError("Unavailable")
    file=path(p)
    if not file.is_file() or file.resolve()!=file:raise ValueError("Invalid working copy path")
    raw=file.read_bytes()
    def unique(pairs):
        obj=dict(pairs)
        if len(obj)!=len(pairs):raise ValueError("Duplicate key in working copies")
        return obj
    data=json.loads(raw.decode("utf-8-sig"),object_pairs_hook=unique)
    if not isinstance(data,dict) or not isinstance(data.get("items"),dict):raise ValueError("Invalid working copies")
    items={}
    result=validate(p,dict(data,items=items))
    invalid=0
    for key,x in data["items"].items():
        try:
            validate(p,dict(data,items={key:x}))
        except (ValueError,TypeError,KeyError,AttributeError,RecursionError):
            invalid+=1
        else:items[key]=x
    if not invalid or not items:raise ValueError("No verifiable partial recovery")
    proof=revisions.fingerprint([p["slug"],p["channel_id"],sha256(raw).hexdigest(),sorted(items)])
    if d is None:
        return dict(proof=proof,kept=len(items),skipped=invalid,
                    titles=[(x["fields"]["title"] or x["fields"]["topic"])[:100] for x in items.values()][:12])
    if (d.get("confirmed") is not True or d.get("channel_id")!=p["channel_id"] or d.get("proof")!=proof):
        raise ValueError("فایل تغییر کرده. پیش‌نمایش را دوباره بررسی کن. / Please review a fresh preview.")
    folder=production.snapshot_dir(p)
    folder.mkdir(exist_ok=True)
    preserved=folder/("before-scratch-repair-"+str(now)+"-"+uuid4().hex+".bin")
    base.create_bytes(preserved,raw)
    if (preserved.read_bytes()!=raw or file.read_bytes()!=raw or
            base.get_profile(p["slug"])["channel_id"]!=p["channel_id"]):
        raise ValueError("فایل محلی تغییر کرده. / Local file changed.")
    base.save(file,validate(p,result))
    return dict(preserved=str(preserved),kept=len(items))


def run(p,db,d,now):
    from .production import ID
    if d.get("channel_id")!=p["channel_id"]:raise ValueError("Profile changed")
    if d.get("op")=="recover":return recover(p,d,now)
    data=read(p)
    items=data["items"]
    op=d.get("op")
    key=d.get("key")
    current=items.get(key)
    revision=d.get("revision")
    if type(revision) is not int or (key is not None and not current) or revision!=(current or {}).get("revision",0):
        raise ValueError("نسخهٔ موقت تغییر کرده. نوشته را در یک نسخهٔ جدا نگه دار. / Working copy changed. Save separately.")
    if op=="load" and current:
        meta=summary(current,db)
        return dict(meta=meta,expected=db["revision"],id=current["id"] if meta["mode"]=="edit" else None,
                    fields=dict(current["fields"],reviewed=False,captions=False))
    if op=="remove" and current and d.get("confirmed") is True:
        del items[key]
    elif op=="save":
        uid=d.get("id")
        expected=d.get("expected")
        if type(expected) is not int or expected<0 or uid is not None and (not isinstance(uid,str) or not ID.fullmatch(uid)):
            raise ValueError("Check project")
        if not current and len(items)>=LIMIT:
            raise ValueError("۱۲ نسخه نگه داشته‌ای. یک نسخهٔ قدیمی را از میز تولید بردار. / Remove an older working copy first.")
        draft=fields(d.get("fields"))
        if not any(v.strip() for k,v in draft.items() if k!="format"):raise ValueError("متن خالی است. / Empty working copy.")
        card=next((c for c in db["cards"] if c["id"]==uid),None)
        match=revisions.fingerprint(card) if card and expected==db["revision"] else None
        if current and current["id"]!=uid:raise ValueError("Save this as a separate working copy.")
        if current and uid and current["expected"]==expected:match=current.get("match")
        key=key or uuid4().hex
        items[key]=dict(key=key,id=uid,match=match,revision=revision+1,expected=expected,at=now,fields=draft)
    else:raise ValueError("Invalid working copy request")
    base.save(path(p),data)
    return dict(current=summary(items[key],db) if key in items else None,listing=listing(p,db))
