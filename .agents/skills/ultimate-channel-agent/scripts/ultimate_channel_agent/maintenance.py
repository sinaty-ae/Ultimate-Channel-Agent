"""Local maintenance. Opt-in only. Data backups contain reports and workspace notes, never credentials."""
import base64
import io
import json
import os
from datetime import datetime,date,timedelta
from pathlib import Path
import re
import shutil
import tempfile
import time
import zipfile
from . import base,metrics,channel_lab,pulse,connection,vault

FILES={"profile.json","assistant-v2.json","topics-v1.json","topic-mode.json","draft.json","ideas.json","learning.json"}
LIMIT=64*1024*1024


def allowed(name):
    return name in FILES or bool(re.fullmatch(r"windows/\d{4}-\d\d-\d\d_\d{4}-\d\d-\d\d(?:_(?:api|csv|studio|legacy|demo))?\.json",name))


def serialize(p):
    root=base.profile_dir(p["slug"])
    data=io.BytesIO()
    total=0
    with zipfile.ZipFile(data,"w",compression=zipfile.ZIP_DEFLATED) as z:
        for path in [root/x for x in sorted(FILES)]+sorted((root/"windows").glob("*.json")):
            name=path.relative_to(root).as_posix()
            if not allowed(name) or not path.is_file():continue
            if path.resolve()!=path or path.is_symlink():raise ValueError("Check file path")
            total+=path.stat().st_size
            if total>LIMIT:raise ValueError("Backup scope over 64 MiB")
            content=base.get_profile(p["slug"]) if name=="profile.json" else base.read(path)
            if name.startswith("windows/") and content.get("channel_id")!=p["channel_id"]:raise ValueError("Mismatched report")
            z.writestr(name,json.dumps(content,ensure_ascii=False,allow_nan=False))
    return data.getvalue()


def import_copy(binary,slug):
    """Import only into a new profile. No path extraction, scheduled jobs or authorisations."""
    if len(binary)>LIMIT:raise ValueError("Archive too large")
    root=base.profile_dir(slug)
    if root.exists() or slug=="demo":raise ValueError("Choose an unused profile name")
    docs={}
    try:
        with zipfile.ZipFile(io.BytesIO(binary)) as z:
            if len(z.infolist())>2500 or sum(x.file_size for x in z.infolist())>LIMIT:raise ValueError("Archive too large")
            for x in z.infolist():
                name=x.filename
                if not allowed(name) or name in docs or x.flag_bits&1:raise ValueError("Unexpected archive member")
                docs[name]=json.loads(z.read(x))
    except (zipfile.BadZipFile,RuntimeError,EOFError) as err:raise ValueError("Invalid archive") from err
    profile=docs.pop("profile.json",{})
    cid=profile.get("channel_id","")
    if not profile.get("name") or not cid:raise ValueError("Missing channel identity")
    for name,data in docs.items():
        if name.startswith("windows/"):
            from . import window_health
            if window_health.check(profile,data) or data.get("channel_id")!=cid or "windows/"+metrics.window_key(data)+".json"!=name:
                raise ValueError("Invalid channel report")
        if name=="topic-mode.json" and (data.get("channel")!=cid or data.get("mode") not in ("auto","general","poker")):raise ValueError("Check topic mode")
        if name in ("assistant-v2.json","topics-v1.json") and (data.get("channel")!=cid or data.get("version")!=1):
            raise ValueError("Check channel scope")
    # Keep incomplete content outside channels until validated and fully written.
    home=base.HOME
    home.mkdir(exist_ok=True,parents=True)
    root.parent.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=home,prefix="restore-") as stage:
        folder=Path(stage)/slug
        # The profile validation function has no reliance on a temporary HOME.
        validated=base.validate_copy(slug,profile)
        base.save(folder/"profile.json",validated)
        for name,value in docs.items():base.save(folder/name,value)
        if root.exists():raise ValueError("Destination exists")
        folder.rename(root)
    return dict(slug=slug,documents=len(docs)+1)


def path(p):
    return base.profile_dir(p["slug"])/"maintenance-v1.json"


def record(p):
    file=path(p)
    if file.resolve()!=file:raise ValueError("Unexpected maintenance path")
    r=base.read(file,dict(channel=p["channel_id"],enabled=False,last=0))
    if r["channel"]!=p["channel_id"]:raise ValueError("Channel mismatch")
    return r


def snapshot(p,now):
    if not p["channel_id"] or p["slug"]=="demo":raise ValueError("A channel ID is required")
    blob=serialize(p)
    secret=vault.transform(blob)
    if vault.transform(secret,True)!=blob:raise ValueError("Backup verification failed")
    folder=base.profile_dir(p["slug"])/"protected"
    if folder.resolve()!=folder:raise ValueError("Unexpected backup folder")
    name=datetime.fromtimestamp(now,base.tz(p["zone"])).strftime("%Y%m%d-%H%M%S")+".uca"
    file=folder/name
    if file.exists():raise ValueError("Backup already exists")
    base.save(file,base64.b64encode(secret).decode("ascii"))
    state=record(p)
    state.update(last=now,lastName=name,failure=None)
    base.save(path(p),state)
    return dict(file=name,bytes=len(secret))


def tick(p,now):
    if not path(p).exists():return
    try:
        state=record(p)
        if not state["enabled"] or now-state.get("attempt",0)<3600 or now-state.get("last",0)<86400:return
        state.update(attempt=now,failure=True)
        base.save(path(p),state)
        folder=base.profile_dir(p["slug"])/"protected"
        if len(list(folder.glob("*.uca")))>=30:raise ValueError("Review previous backups")
        snapshot(p,now)
    except (OSError,ValueError,TypeError,KeyError,AttributeError):return


def budget_path():
    file=base.HOME/"request-budget.json"
    if file.resolve()!=file:raise ValueError("Check budget file")
    return file


def get_budget():
    today=str(datetime.now(base.tz("America/Los_Angeles")).date()) if budget_path().exists() else ""
    r=base.read(budget_path(),dict(day=today,maxCalls=0,maxSearch=0,calls=0,search=0))
    if r["day"]!=today:r.update(day=today,calls=0,search=0)
    return r


def set_budget(d):
    from . import monitor
    with monitor.lock(filename="budget.lock"):
        r=get_budget()
        r.update(day=str(datetime.now(base.tz("America/Los_Angeles")).date()))
        for k in ("maxCalls","maxSearch"):r[k]=channel_lab.number(d.get(k),0,cap=1000000,integer=True)
        base.save(budget_path(),r)
        return r


def reserve(search):
    if not budget_path().exists():return
    from . import monitor
    with monitor.lock(filename="budget.lock"):
        r=get_budget()
        if (r["maxCalls"] and r["calls"]>=r["maxCalls"]) or (search and r["maxSearch"] and r["search"]>=r["maxSearch"]):
            raise ValueError("بودجهٔ محلی درخواست‌ها تمام شد. / Local request budget exhausted.")
        r["calls"]+=1
        if search:r["search"]+=1
        base.save(budget_path(),r)


def timeline(w):
    parts=[]
    if not w:return parts
    per={row["day"]:row for row in w.get("daily",[])}
    end=date.fromisoformat(w["end"])
    for days in (1,7,30):
        rows=[per[str(end-timedelta(days=i))] for i in range(days) if str(end-timedelta(days=i)) in per]
        def measured(key):
            return sum(r[key] for r in rows) if len(rows)==days and all(r.get(key) is not None for r in rows) else None
        a,b=measured("subscribersGained"),measured("subscribersLost")
        parts.append(dict(days=days,observed=len(rows),views=measured("views"),net=a-b if a is not None and b is not None else None))
    return parts


def storage(p):
    root=base.profile_dir(p["slug"])
    size=temp=files=backups=0
    for parent,dirs,names in os.walk(root,followlinks=False):
        current=Path(parent)
        dirs[:]=[d for d in dirs if (current/d).resolve()==current/d]
        for name in names:
            file=current/name
            if file.is_symlink() or not file.is_file():continue
            volume=file.stat().st_size
            files+=1;size+=volume
            if name.endswith((".part",".tmp")):temp+=volume
            if current.name=="protected" and name.endswith(".uca"):backups+=1
    return dict(bytes=size,temporary=temp,files=files,backups=backups,free=shutil.disk_usage(root).free)


def status(p,w):
    state=record(p)
    data=pulse.book(p) if p["channel_id"] else {"runtime":{},"schedule":{}}
    worker=data["runtime"]
    now=int(time.time())
    budget=get_budget()
    report=channel_lab.analyze(w,None)
    alerts=[]
    if not w:alerts.append("empty")
    if report and report["observed"]<report["days"]:alerts.append("partial")
    if pulse.status(data,now)=="stale":alerts.append("stale")
    if state.get("failure"):alerts.append("backup")
    saved=connection.read_state(p)
    if saved.get("error"):alerts.append("connection")
    retry=saved.get("pending") or {}
    pending=retry.get("ticket") if re.fullmatch(r"[a-f0-9]{32}",str(retry.get("ticket",""))) else None
    if any(budget[k] and budget[v]>=budget[k]*.8 for k,v in (("maxCalls","calls"),("maxSearch","search"))):alerts.append("budget")
    if any(worker.get(k+"Error") for k in ("releases","analytics","local")):alerts.append("monitor")
    return dict(maintenance=state,storage=storage(p),alerts=alerts,periods=timeline(w),budget=budget,
        pending=pending,retryDays=retry.get("interval",{}).get("days"),
        windows=os.name=="nt",worker=pulse.status(data,now),version=worker.get("workerVersion"),
        beat=worker.get("beat"),next=worker.get("releasesNext"),daily=data["schedule"].get("daily",False))


def run(p,d,w):
    op=d.get("op")
    if op=="retry":
        from . import sync_service
        entry=connection.read_state(p).get("pending")
        if not entry or not entry.get("ticket") or entry["ticket"]!=d.get("ticket") or d.get("online") is not True:
            raise ValueError("Check channel and pending refresh")
        interval=entry["interval"]
        sync_service.refresh(p,**{k:interval[k] for k in ("days","start","end","compare")})
    elif op=="budget":set_budget(d)
    elif op=="snapshot":snapshot(p,int(time.time()))
    elif op=="auto":
        if os.name!="nt" or not p["channel_id"] or p["slug"]=="demo":raise ValueError("Requires Windows and a channel ID")
        r=record(p);r["enabled"]=d.get("enable") is True
        base.save(path(p),r)
    elif op!="status":raise ValueError("Invalid maintenance action")
    return status(p,w)
