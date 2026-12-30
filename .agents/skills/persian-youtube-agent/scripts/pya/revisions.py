"""Local version history. Keep older measurements separate from the active windows."""
from datetime import datetime, timezone, date
import hashlib
import json
import re
from . import base

def fingerprint(value):
    raw=json.dumps(value,ensure_ascii=False,sort_keys=True,separators=(",",":"),allow_nan=False)
    return hashlib.sha256(raw.encode()).hexdigest()

def key(rec):
    suffix="_api" if rec.get("api_version") else rec.get("suffix","")
    if suffix not in ("","_api","_csv","_studio","_legacy","_demo"):
        raise ValueError("Invalid source label")
    return "_".join(date.fromisoformat(rec[k]).isoformat() for k in ("start","end"))+suffix

def folder(p):
    return base.profile_dir(p["slug"])/"windows"

def target(p,rec):
    root=folder(p)
    path=root/(key(rec)+".json")
    if path.resolve()!=path:
        raise ValueError("Invalid snapshot path")
    return path

def assign(p,rec):
    """Reuse a matching pre-1.2 name. Never let a different source take its place."""
    if rec.get("api_version"):return target(p,rec)
    bare=target(p,rec)
    tag={"studio":"_studio","csv":"_csv","api":"_legacy","demo":"_demo"}[rec["source"]]
    other=target(p,dict(rec,suffix=tag))
    if other.exists() or (bare.exists() and base.read(bare).get("source")!=rec["source"]) or (not bare.exists() and tag in ("_csv","_legacy")):
        rec["suffix"]=tag
    return target(p,rec)

def regression(old,new):
    missing=set(new.get("unavailable",[]))-set(old.get("unavailable",[]))
    old_days={v["day"] for v in old.get("daily",[])}
    new_days={v["day"] for v in new.get("daily",[])}
    if missing or old_days-new_days:return True
    if not new.get("api_version"):return False
    if old.get("items") and not new.get("items") and new["channel_stats"]["views"]:return True
    if any(values and not new.get("breakdowns",{}).get(k)
           for k,values in old.get("breakdowns",{}).items()):return True
    previous={v["id"]:v for v in old["items"]}
    for v in new["items"]:
        prior=previous.get(v["id"],{})
        if prior.get("format","unknown")!="unknown" and v["format"]=="unknown":return True
        if prior.get("title") and prior["title"]!=v["id"] and v["title"]==v["id"]:return True
    return False

def compatible(p,old,rec):
    return (old.get("channel_id","") in ("",p["channel_id"]) and
            rec.get("channel_id","") in ("",p["channel_id"]) and
            old["source"]==rec["source"] and key(old)==key(rec) and
            old.get("api_version")==rec.get("api_version"))

def versions_dir(p,rec):
    root=base.profile_dir(p["slug"])/"versions"/key(rec)
    if root.resolve()!=root:raise ValueError("Invalid version path")
    return root

def backup(p,rec):
    stamp=datetime.now(timezone.utc).isoformat(timespec="microseconds")
    rid=fingerprint(rec)
    root=versions_dir(p,rec)
    meta=root/(rid+".json")
    if meta.exists():
        _archived(p,rec,meta)
        return
    base.save(meta,dict(channel=p["channel_id"],saved=stamp,data=rec))

def commit(p,pairs,restore=False):
    """Validate all writes before replacing any active record. Save recoverable copies first."""
    from .window_health import check
    prior=[]
    for path,rec in pairs:
        if check(p,rec):raise ValueError("Invalid incoming period")
        if path!=target(p,rec) or rec.get("channel_id","") not in ("",p["channel_id"]):
            raise ValueError("Unexpected report destination")
        old=base.read(path)
        if path.exists():
            if check(p,old):
                raise ValueError("گزارش ذخیره‌شده قابل بررسی نیست. / Cannot verify the saved period.")
        if old is not None:
            if not compatible(p,old,rec):raise ValueError("Unexpected report source")
            if not restore and regression(old,rec):
                raise ValueError("پوشش دریافت تازه کمتر است. گزارش قبلی حفظ شد. / Kept the more complete report.")
            if old!=rec:backup(p,old)
        prior.append((path,old))
    written=[]
    try:
        for (path,new),(_,old) in zip(pairs,prior):
            if new==old:continue
            base.save(path,new)
            written.append((path,old))
    except Exception:
        for path,old in reversed(written):
            if old is None:path.unlink(missing_ok=True)
            else:base.save(path,old)
        raise

def store(p,rec,replace=False):
    path=assign(p,rec)
    if path.exists() and not replace:
        raise ValueError("این بازه قبلاً ذخیره شده / Interval exists. Confirm replacement explicitly.")
    rec.setdefault("recorded",datetime.now(timezone.utc).isoformat(timespec="microseconds"))
    commit(p,[(path,rec)])
    return path

def _archived(p,current,path):
    """Use exactly the same identity and content checks for read, compare and restore."""
    from .window_health import check
    if not re.fullmatch(r"[a-f0-9]{64}",path.stem) or path.resolve()!=path or not path.is_file():
        raise ValueError("Invalid archive")
    row=base.read(path)
    if not isinstance(row,dict) or row.get("channel")!=p["channel_id"] or not isinstance(row.get("saved"),str):
        raise ValueError("Invalid snapshot")
    old=row.get("data")
    when=datetime.fromisoformat(row["saved"].replace("Z","+00:00"))
    if not when.tzinfo or check(p,old) or not compatible(p,current,old) or fingerprint(old)!=path.stem:
        raise ValueError("Incompatible snapshot")
    return old,when.astimezone(timezone.utc).isoformat()


def inventory(p,rec):
    versions=[]
    current=fingerprint(rec)
    ignored=0
    try:
        paths=sorted(versions_dir(p,rec).glob("*.json"))
    except (ValueError,OSError,RuntimeError):
        return [],1
    for path in paths:
        try:
            old,saved=_archived(p,rec,path)
            if path.stem==current:continue
            stats=old.get("channel_stats",{})
            views=stats.get("views")
            if views is None and old["items"]:views=sum(v["views"] for v in old["items"])
            versions.append(dict(id=path.stem,saved=saved,at=old.get("observed") or old.get("recorded"),
                                 days=old.get("days_with_data"),views=views,items=len(old["items"])))
        except (ValueError,OSError,RuntimeError,OverflowError,KeyError,TypeError):
            ignored+=1
    return sorted(versions,key=lambda r:r["saved"],reverse=True),ignored


def listing(p,rec):
    return inventory(p,rec)[0]


def pair(p,selected,version,expected):
    from . import metrics
    current=next((v for v in metrics.history(p) if key(v)==selected),None)
    if current is None or fingerprint(current)!=expected:
        raise ValueError("اطلاعات تغییر کرده، صفحه را تازه کن. / Reload before restoring.")
    if not isinstance(version,str) or not re.fullmatch(r"[a-f0-9]{64}",version) or version==expected:
        raise ValueError("Invalid version")
    try:
        rec,saved=_archived(p,current,versions_dir(p,current)/(version+".json"))
    except (ValueError,OSError,RuntimeError,OverflowError,KeyError,TypeError):
        raise ValueError("نسخهٔ انتخاب‌شده قابل تأیید نیست. / Cannot verify this version.") from None
    return rec,current,saved


def recover(p,selected,version,expected):
    rec,current,_=pair(p,selected,version,expected)
    commit(p,[(target(p,current),rec)],restore=True)
    return dict(window=selected,revision=version)

def write_report(p,path,body):
    """Preserve prior human-readable reports, including unversioned ones."""
    if path.is_file():
        old=path.read_text(encoding="utf-8-sig")
        if old==body:return
        archive=path.parent/"archive"/path.stem
        if archive.resolve()!=archive:raise ValueError("Invalid archive")
        dest=archive/(fingerprint(old)+".md")
        if not dest.exists():base.save(dest,old)
    base.save(path,body)

def report_state(p,snapshot):
    name="Analysis-"+snapshot["key"]+"-"+p["lang"]+".md"
    path=base.profile_dir(p["slug"])/"reports"/name
    if not path.is_file():return "none"
    try:meta=base.read(path.with_suffix(".meta.json"),{})
    except (ValueError,OSError):return "stale"
    if not isinstance(meta,dict):return "stale"
    valid=(meta.get("channel")==p["channel_id"] and meta.get("basis")==snapshot["basis"]
           and fingerprint(path.read_text(encoding="utf-8-sig"))==meta.get("content"))
    return "current" if valid else "stale"

def past(p,selected,version=None):
    if not re.fullmatch(r"\d{4}-\d\d-\d\d_\d{4}-\d\d-\d\d(?:_(?:api|legacy|studio|csv|demo))?",selected):
        raise ValueError("Invalid period")
    root=base.profile_dir(p["slug"])/"reports"/"archive"/("Analysis-"+selected+"-"+p["lang"])
    result=[]
    for file in root.glob("*.md"):
        if file.resolve()!=file or not re.fullmatch(r"[a-f0-9]{64}",file.stem):continue
        if version and file.stem==version:
            body=file.read_text(encoding="utf-8-sig")
            if fingerprint(body)!=version:raise ValueError("Check saved analysis")
            return body
        result.append(dict(id=file.stem,at=datetime.fromtimestamp(file.stat().st_mtime,timezone.utc).isoformat()))
    if version:raise ValueError("Unknown analysis")
    return sorted(result,key=lambda r:r["at"],reverse=True)
