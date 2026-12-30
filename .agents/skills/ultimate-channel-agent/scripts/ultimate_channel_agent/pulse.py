"""Local daily forecasts, release matching and evidence-backed evaluation (1.18)."""
from collections import Counter
from datetime import datetime
from difflib import SequenceMatcher
from statistics import median
import time
from uuid import uuid4

from . import base, decisions, evidence, forecast, metrics, performance, revisions

DAY=86400
INTERVALS=(15,30,60,180,360)
SCOPES=("direct","watch","reference")


def path(p):
    return base.profile_dir(p["slug"])/"pulse.json"


def book(p):
    d=base.read(path(p))
    if d is None:
        return dict(channel=p["channel_id"],revision=0,days=[],links={},audit=[],read=[],
                    schedule=dict(minutes=30,analytics=24,hour=7,goal="subscribers",scope="direct",
                                  daily=False,zone=p["zone"]),runtime={})
    if not p["channel_id"] or d.get("channel")!=p["channel_id"]:
        raise ValueError("پروندهٔ پایش با کانال همخوان نیست. / Wrong monitoring profile.")
    return d


def save(p,data):
    if data["channel"]!=p["channel_id"] or book(p)["revision"]!=data["revision"]:
        raise ValueError("اطلاعات تازه شده. صفحه را بازخوانی کن. / Reload to review changes.")
    data["revision"]+=1
    base.save(path(p),data)


def local_day(data,now):
    return datetime.fromtimestamp(now,base.tz(data["schedule"]["zone"])).date().isoformat()


def group(row,goal,scope):
    return row["goal"]==goal and row["scope"]==scope


def calibration(data,goal,scope):
    # Conservative update only on independent reviewed releases. No training on
    # unconfirmed machine matches, or on first-day estimates instead of exact data.
    scored={vid:x for vid,x in data["links"].items() if group(x,goal,scope)
            and x.get("result",{}).get("state")=="graded"}
    rows=sorted(scored.values(),key=lambda x:x["result"]["at"])[-60:]
    above=sum(x["above"] for x in rows)
    n=len(rows)
    ready=min(above,n-above)>=3
    gap=sum(int(x["result"]["ratio"]>1)-int(x["above"]) for x in rows)
    adjustment=round(10*gap/n) if ready else 0
    return dict(n=n,high=above,low=n-above,ready=ready,delta=max(-5,min(5,adjustment)))


def baselines(library,launch):
    result={}
    for fmt in ("long","short"):
        for h in performance.TARGETS:
            samples=[launch.get(v["id"],{}).get(str(h)) for v in library if v["format"]==fmt]
            for approx in (True,False):
                values=[s["views"] for s in samples if s and s["approximate"]==approx and type(s["views"]) is int]
                if len(values)>=3 and median(values)>0:
                    result[f"{fmt}-{h}-{int(approx)}"]=dict(n=len(values),value=median(values))
    return result


def freeze(p,data,r,ctx,launch,now,origin):
    day=local_day(data,now)
    if any(x["date"]==day and group(x,r["goal"],r["scope"]) for x in data["days"]):
        return False
    if not r["ideas"] or not r["window"]:return False
    choices=[]
    for idea in r["ideas"][:5]:
        keep={k:idea[k] for k in ("key","title","name","opportunity","certainty","videos","peerHigh","facts")}
        choices.append(dict(keep,id=uuid4().hex,forecast=forecast.freeze(idea,r)))
    row=dict(date=day,at=now,zone=data["schedule"]["zone"],goal=r["goal"],scope=r["scope"],
             window=r["window"],origin=origin,picks=choices,offset=r["model"].get("bias",0),
             known=sorted({x["id"] for x in ctx["library"]}|{k for k,v in ctx["cached"].items()
                           if v.get("own") and v.get("cid")==p["channel_id"]}),
             baseline=baselines(ctx["library"],launch))
    data["days"].append(row)
    return True


def released(p,ctx,now):
    library={v["id"]:v for v in ctx["library"]}
    out={}
    for vid,row in ctx["cached"].items():
        if (not row.get("own") or row.get("cid")!=p["channel_id"] or row.get("unavailable")
                or row.get("live") or not row.get("published") or row["published"]>now
                or vid not in library or not decisions.catalog.VID.fullmatch(vid)):continue
        v=library[vid]
        if v.get("format") in ("post","live"):continue
        out[vid]=dict(id=vid,title=row.get("title") or v["title"],format=v.get("format","unknown"),
                      published=row["published"],views=row.get("views"),at=row.get("at"))
    return out


def allowed(day,v):
    return v["id"] not in day["known"] and 0<v["published"]-day["at"]<=28*DAY


def similarity(pick,v,info):
    # Title evidence is stronger than an incidental mention in a transcript.
    a,b=base.key(pick["title"]),base.key(v["title"])
    ratio=SequenceMatcher(None,a,b,autojunk=False).ratio() if min(len(a),len(b))>=8 else 0
    subject=base.key(pick["name"])
    explicit=pick["key"] in info.get("title",[])
    phrase=len(subject)>=4 and subject in b
    taught=pick["key"] in info.get("explained",[])
    score=max(round(ratio*100),90 if explicit else 79 if phrase else 66 if taught else 0)
    return score,("title" if ratio>=.90 else "topic" if explicit or phrase else "lesson" if taught else "similar")


def matches(data,goal,scope,video,details):
    result=[]
    for day in reversed(data["days"]):
        if not group(day,goal,scope) or not allowed(day,video):continue
        for item in day["picks"]:
            score,reason=similarity(item,video,details)
            result.append(dict(id=item["id"],date=day["date"],name=item["name"],score=score,
                               reason=reason,rank=item["forecast"]["rank"],key=item["key"]))
    # Preserve access to older snapshots for manual correction. Suggest the latest
    # pre-release snapshot when a topic occurs on several days.
    return sorted(result,key=lambda x:-x["score"])


def index(data):
    return {pick["id"]:(day,pick) for day in data["days"] for pick in day["picks"]}


def review(data,uploads,d,now):
    vid=d.get("video")
    v=uploads.get(vid)
    old=data["links"].get(vid)
    action=d["op"]
    if not v and action!="unlink":
        raise ValueError("ویدیوی عمومی پیدا نشد. / No verified public upload.")
    if action=="unlink":
        if not old:raise ValueError("No previous link")
        del data["links"][vid]
    elif action=="skip":
        if not any(group(row,d["goal"],d["scope"]) and allowed(row,v) for row in data["days"]):
            raise ValueError("No matching journal entry.")
        data["links"][vid]=dict(skip=True,at=now,goal=d["goal"],scope=d["scope"],published=v["published"])
    else:
        day,pick=index(data).get(d.get("pick"),(None,None))
        if (not day or not group(day,d["goal"],d["scope"]) or not allowed(day,v)
                or any(k!=vid and x.get("pick")==pick["id"] for k,x in data["links"].items())):
            raise ValueError("این پیش‌بینی به ویدیو نمی‌خورد یا قبلاً استفاده شده. / Ineligible forecast.")
        if old and old.get("pick")==pick["id"]:return
        data["links"][vid]=dict(at=now,pick=pick["id"],goal=day["goal"],scope=day["scope"],
                                above=pick["forecast"]["above"],published=v["published"])
    data["audit"]=(data["audit"]+[dict(at=now,video=vid,action=action,prior=old,
                                          pick=data["links"].get(vid,{}).get("pick"))])[-200:]


def grade(p,data,uploads,ctx,launch,now):
    lookup=index(data)
    for vid,x in data["links"].items():
        if x.get("skip") or x.get("result",{}).get("state")=="graded":continue
        v=uploads.get(vid)
        day,pick=lookup.get(x["pick"],(None,None))
        if not v or not day or not allowed(day,v) or x["published"]!=v["published"]:
            x["result"]=dict(state="unavailable")
            continue
        slot=launch.get(vid,{}).get("24")
        ref=day["baseline"].get(v["format"]+"-24-0")
        cells=[]
        if slot and ref and not slot["approximate"]:
            cells=[dict(hours=24,views=slot["views"],approximate=False,reference=ref,
                        ratio=slot["views"]/ref["value"])]
        project=dict(video=vid,goal=day["goal"],format=v["format"],created=day["at"],
                     forecast=pick["forecast"],prospective=True,checkpoints=cells)
        result=forecast.evaluate(p,project,ctx["records"],uploads,ctx["cached"],now)
        if result["state"]=="graded":
            result.update(at=now,format=v["format"])
        elif result["state"]=="awaiting" and day["goal"]=="views":
            if not ref:result["state"]="baseline"
            elif not slot or slot["approximate"]:result["state"]="exact"
        x["result"]=result


def signal(kind,vid,stamp,**extra):
    return dict(id=revisions.fingerprint([kind,vid,stamp])[:18],kind=kind,video=vid,at=stamp,**extra)


def insights(uploads,launch,now):
    alerts=[]
    counts=Counter()
    next_due=[]
    for vid,v in sorted(uploads.items(),key=lambda x:-x[1]["published"]):
        if now-v["published"]>29*DAY:continue
        missed=[]
        for h,minutes in performance.TARGETS.items():
            due=v["published"]+h*3600
            slot=launch.get(vid,{}).get(str(h))
            if not slot:
                if now>due+minutes*60:
                    missed.append(h)
                    counts["missing"]+=1
                else:
                    counts["pending"]+=1
                    next_due.append((due,vid,h))
                continue
            counts["near" if slot["approximate"] else "exact"]+=1
            if (v["format"] not in ("short","long") or due>now or now-due>7*DAY):continue
            values=[]
            for other,x in uploads.items():
                sample=launch.get(other,{}).get(str(h))
                if (x["format"]==v["format"] and x["published"]<v["published"] and sample
                        and sample["approximate"]==slot["approximate"]):
                    values.append(sample["views"])
            if len(values)<3 or median(values)<=0:continue
            ratio=slot["views"]/median(values)
            if ratio>=2 or ratio<=.5:
                alerts.append(signal("surge" if ratio>=2 else "drop",vid,due,hours=h,n=len(values),
                    ratio=round(ratio,2),near=slot["approximate"],title=v["title"],views=slot["views"]))
        if missed:
            alerts.append(signal("missing",vid,v["published"]+missed[-1]*3600,
                                 title=v["title"],hours=missed))
    due=min(next_due,default=None)
    return alerts,dict(counts),dict(at=due[0],video=due[1],hours=due[2],title=uploads[due[1]]["title"]) if due else None

def status(data,now):
    rt=data["runtime"]
    if not rt.get("session"):return "off"
    return "running" if 0<=now-rt.get("beat",0)<=240 else "stale"


def summary(p,r,ctx,launch,now):
    data=book(p)
    scope,goal=r["scope"],r["goal"]
    days=[x for x in data["days"] if group(x,goal,scope)]
    uploads=released(p,ctx,now)
    alerts,counts,due=insights(uploads,launch,now)
    rt=data["runtime"]
    for phase in ("releases","analytics","local"):
        if rt.get(phase+"Error"):
            alerts.append(signal("error","",rt.get(phase+"Attempt",0),stage=phase,reason=rt[phase+"Error"]))
    if status(data,now)=="stale":
        alerts.append(signal("stale","",rt.get("beat",0)))
    lookup=index(data)
    linked=[]
    pending=[]
    for vid,v in sorted(uploads.items(),key=lambda x:-x[1]["published"]):
        old=data["links"].get(vid)
        if old:
            if not group(old,goal,scope):continue
            day,pick=lookup.get(old.get("pick"),(None,None))
            linked.append(dict(video=v,name=pick["name"] if pick else None,date=day["date"] if day else None,
                above=old.get("above"),result=old.get("result",dict(state="skipped" if old.get("skip") else "awaiting")),
                matches=matches(data,goal,scope,v,ctx["detail"].get(vid,{}))))
            continue
        choices=matches(data,goal,scope,v,ctx["detail"].get(vid,{}))
        if choices:
            used={x.get("pick") for x in data["links"].values()}
            choices=[x for x in choices if x["id"] not in used]
            if choices:
                pending.append(dict(video=v,matches=choices))
    for vid,x in data["links"].items():
        if vid not in uploads and group(x,goal,scope):
            day,pick=lookup.get(x.get("pick"),(None,None))
            linked.append(dict(video=dict(id=vid,title=vid,published=x.get("published")),name=pick["name"] if pick else None,
                date=day["date"] if day else None,above=x.get("above"),matches=[],
                result=x.get("result",dict(state="skipped" if x.get("skip") else "unavailable"))))
    graded=[x for x in linked if x["result"]["state"]=="graded"]
    trials=[dict(date=x["date"],at=x["at"],origin=x["origin"],window=x["window"],offset=x["offset"],
                picks=[{k:v[k] for k in ("name","key","title","opportunity","certainty","id")} for v in x["picks"]])
            for x in days[::-1]]
    for a in alerts:a["read"]=a["id"] in data["read"]
    alerts.sort(key=lambda a:(a["read"],a["kind"]=="missing",-a["at"]))
    return dict(revision=data["revision"],history=trials,schedule=data["schedule"],
        runtime={k:v for k,v in rt.items() if k!="session"},status=status(data,now),
        uploads=len(uploads),releaseIds=[k for k,v in uploads.items() if now-v["published"]<=29*DAY],pending=pending,linked=linked,counts=counts,due=due,alerts=alerts,
        today=local_day(data,now),goals=len(days),graded=len(graded),
        hits=sum(x["result"]["hit"] for x in graded),calibration=calibration(data,goal,scope),
        publicAt=max((x["at"] or 0 for x in uploads.values()),default=None),
        hasIdeas=bool(r["ideas"] and r["window"]),new=sum(v["published"]>data["days"][0]["at"]
               for v in uploads.values()) if data["days"] else 0)


def analyze(p,data,goal,scope,window="",capture=None,now=None):
    now=int(time.time()) if now is None else now
    r,ctx,launch=decisions.analyze(p,dict(scope=scope,goal=goal,window=window),decisions.book(p))
    before=calibration(data,goal,scope)["delta"]
    grade(p,data,released(p,ctx,now),ctx,launch,now)
    if calibration(data,goal,scope)["delta"]!=before:
        # Apply the newly earned offset to future picks; earlier scores never change.
        for item in r["ideas"]:
            item["opportunity"]=max(0,min(100,item["rawOpportunity"]+calibration(data,goal,scope)["delta"]))
        r["model"]["bias"]=calibration(data,goal,scope)["delta"]
        r["ideas"].sort(key=lambda x:(-x["opportunity"],-x["certainty"],x["key"]))
    if capture:
        return freeze(p,data,r,ctx,launch,now,capture)
    return r,ctx,launch


def local_tick(p,now):
    if not path(p).exists():return
    data=book(p)
    cfg=data["schedule"]
    if not cfg["daily"]:return
    day=local_day(data,now)
    if datetime.fromtimestamp(now,base.tz(cfg["zone"])).hour<cfg["hour"]:return
    if any(x["date"]==day and group(x,cfg["goal"],cfg["scope"]) for x in data["days"]):return
    if now<data["runtime"].get("retryLocal",0):return
    data["runtime"].update(retryLocal=now+1800,localAttempt=now)
    try:
        ok=analyze(p,data,cfg["goal"],cfg["scope"],capture="daily",now=now)
        data["runtime"]["localError"]=None if ok else "insufficient"
    except (OSError,ValueError,TypeError,KeyError):
        data["runtime"]["localError"]="local"
    save(p,data)


def settings(p,d):
    fields={k:d.get(k) for k in ("goal","scope","minutes","analytics","hour","daily","zone")}
    if (fields["goal"] not in decisions.GOALS or fields["scope"] not in SCOPES or
            type(fields["daily"]) is not bool or type(fields["minutes"]) is not int or
            fields["minutes"] not in INTERVALS or type(fields["analytics"]) is not int or
            fields["analytics"] not in (0,6,12,24) or type(fields["hour"]) is not int or
            not 0<=fields["hour"]<=23 or fields["zone"] not in (p["zone"],"Europe/Stockholm","UTC")):
        raise ValueError("Invalid schedule")
    base.tz(fields["zone"])
    return fields


def run(p,d):
    from . import hub, monitor
    if (p["slug"]=="demo" or not p.get("channel_id") or p["channel_id"]!=d.get("channel_id")
            or d.get("goal") not in decisions.GOALS or d.get("scope") not in SCOPES):
        raise ValueError("Check channel or goal")
    data=book(p)
    now=int(time.time())
    op=d["op"]
    if d.get("expected")!=data["revision"] and op!="stop":
        raise ValueError("داده‌ها تغییر کرده‌اند. بازخوانی کن. / Reload to review changes.")
    if (op in ("start","refresh"))!=(d.get("online") is True) or (op not in ("start","refresh") and d.get("online")):
        raise ValueError("Check read mode")
    args={k:d.get(k,"") for k in ("goal","scope","window")}
    if op in ("capture","regrade"):
        ok=analyze(p,data,**args,capture="manual" if op=="capture" else None,now=now)
        if op=="capture" and not ok:
            raise ValueError("قبلاً ثبت شده یا پیشنهاد کافی نیست. / Already saved or no eligible picks.")
    elif op in ("link","skip","unlink","ack"):
        r,ctx,launch=decisions.analyze(p,args,decisions.book(p))
        if op=="ack":
            ids={a["id"] for a in summary(p,r,ctx,launch,now)["alerts"]}
            if d.get("alert") not in ids:raise ValueError("Unknown alert")
            data["read"]=list(dict.fromkeys(data["read"]+[d["alert"]]))[-600:]
        else:
            uploads=released(p,ctx,now)
            if d.get("video") in data["links"] and not group(data["links"][d["video"]],args["goal"],args["scope"]):
                raise ValueError("Different scope or goal")
            review(data,uploads,d,now)
            grade(p,data,uploads,ctx,launch,now)
    elif op in ("settings","start"):
        cfg=settings(p,d)
        if status(data,now)=="running":
            raise ValueError("اول پایش را متوقف کن. / Stop the current worker first.")
        data["schedule"]=cfg
        data["runtime"].pop("retryLocal",None)
        if op=="start":monitor.start(p,data,now)
    elif op=="stop":
        data["runtime"].pop("session",None)
        data["runtime"]["stopped"]=now
    elif op=="refresh":
        monitor.refresh(p,data,now,force=True)
        args["window"]=""
    else:raise ValueError("Unknown monitoring action")
    save(p,data)
    result=hub.run(p,"hub",args)
    result["pulse"]["savedAction"]=op
    return result
