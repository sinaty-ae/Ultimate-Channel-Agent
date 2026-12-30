"""Private, bounded monitor receipts. No keys, URLs, titles, session IDs or raw responses."""
from datetime import datetime, timedelta
from . import base, evidence, connection, pulse, receipt_review

DAY=86400


def path(p):
    return base.profile_dir(p["slug"])/"growth-runs.json"


def book(p):
    d=base.read(path(p),{"channel":p["channel_id"],"runs":[]})
    if d["channel"]!=p["channel_id"]:raise ValueError("Monitor channel mismatch")
    return d


def public(items,p,at):
    return {k:x["views"] for k,x in items.items() if x.get("own") and x.get("cid")==p["channel_id"]
            and not x.get("unavailable") and not x.get("live") and x.get("at")==at
            and x.get("published") and x["published"]<=at and type(x.get("views")) is int}


def record(p,data,cache,now,requests,mine,stages,manual):
    log=book(p)
    rt=data["runtime"]
    receipt=dict(at=now,manual=manual,requests=dict(requests),stages=stages,
                 errors={k:rt[k+"Error"] for k in stages+["local"] if rt.get(k+"Error")})
    if "releases" in stages and "releases" not in receipt["errors"]:
        receipt["points"]=public(cache["items"],p,now)
        receipt["new"]=rt.get("discovered",0)
        if mine and type(mine.get("views")) is int and type(mine.get("videos")) is int:
            receipt["current"]=dict(views=mine["views"],subscribers=mine.get("subs"),videos=mine["videos"],at=now)
    if "analytics" in stages and "analytics" not in receipt["errors"]:
        receipt["asOf"]=rt.get("asOf")
        c=connection.latest(p,include_worker=False)
        if c and not receipt.get("current"):
            t=int(datetime.fromisoformat(c["at"].replace("Z","+00:00")).timestamp())
            if now<=t<=now+600:receipt["current"]=dict(c,at=t)
    log["runs"]=[r for r in log["runs"] if r["at"]>=now-35*DAY][-3999:]+[receipt]
    base.save(path(p),log)


def delta(a,b):
    if not a or not b or a["at"]<=b["at"]:return None
    ids=a["points"].keys() & b["points"].keys()
    diffs={k:a["points"][k]-b["points"][k] for k in ids}
    return dict(start=b["at"],end=a["at"],n=len(ids),views=sum(diffs.values()) if ids else None,values=diffs)


def summary(p,data,now,review=None):
    rt=data["runtime"]
    zone=base.tz(data["schedule"]["zone"])
    day=lambda t:datetime.fromtimestamp(t,zone).date()
    runs,quality=review if review is not None else receipt_review.project(p,path(p),now)
    rows=[x for x in runs if x.get("points")]
    last=rt.get("releasesAt")
    cache=evidence.book(p)["items"]
    fallback=False
    if quality["state"]=="ok" and last and last<=now and (not rows or last>rows[-1]["at"]):
        # A legacy worker only retained hourly points. Never call them consecutive runs.
        ids=public(cache,p,last)
        if ids:
            fallback=True
            rows.append(dict(at=last,points=ids))
    a=rows[-1] if rows else None
    b=rows[-2] if len(rows)>1 else None
    if quality["state"]=="ok" and a and not b:
        samples=[(t,k,v) for k in a["points"] for t,v in cache.get(k,{}).get("samples",[])
                 if a["at"]-DAY<=t<a["at"]-5 and type(v) is int]
        if samples:
            t=max(s[0] for s in samples)
            b=dict(at=t,points={k:v for ts,k,v in sorted(samples) if ts>=t-5})
            fallback=True
    def interrupted(start,end):
        return quality["invalid"] or any(start<x["at"]<=end and x.get("errors",{}).get("releases") for x in runs)
    change=delta(a,b) if a and b and not interrupted(b["at"],a["at"]) else None
    movers=[]
    if change:
        for vid,n in change.pop("values").items():
            v=cache.get(vid,{})
            if v.get("unavailable") or not v.get("own") or v.get("cid")!=p["channel_id"]:continue
            movers.append(dict(id=vid,title=v.get("title",vid),gain=n,views=a["points"][vid],
                               perHour=round(n*3600/(a["at"]-b["at"]),2) if 600<=a["at"]-b["at"]<=21600 and n>0 else None))
        movers.sort(key=lambda x:(-x["gain"],-x["views"],x["id"]))
    samples=[r["current"] for r in runs if r.get("current")]
    c=connection.latest(p,include_worker=False)
    if c:
        latest=receipt_review.counter(dict(c,at=int(datetime.fromisoformat(c["at"].replace("Z","+00:00")).timestamp())),now)
        if latest:samples.append(latest)
    samples.sort(key=lambda x:x["at"])
    current=samples[-1] if samples else {}
    def difference(y):
        if not y:return None
        return dict(start=y["at"],end=current["at"],**{k:current[k]-y[k] if type(current.get(k)) is int
                    and type(y.get(k)) is int else None for k in ("views","subscribers")})
    prev=next((x for x in reversed(samples) if x["at"]<current["at"]-10),None)
    prior=[x for x in samples if day(x["at"])==day(now)-timedelta(days=1)]
    yesterday=min(prior,key=lambda x:abs(current["at"]-x["at"]-DAY),default=None) if current and day(current["at"])==day(now) else None
    if yesterday and abs(current["at"]-yesterday["at"]-DAY)>3600:yesterday=None
    today=[x for x in runs if day(x["at"])==day(now)]
    log=[]
    lastPoints=lastCounter=None
    for x in runs:
        if x.get("errors",{}).get("releases"):lastPoints=lastCounter=None
        shift=delta(x,lastPoints) if x.get("points") and not quality["invalid"] else None
        if x.get("points"):lastPoints=x
        count=x.get("current")
        prior=lastCounter
        if count:lastCounter=count
        def shift_count(k):
            if count and prior and count["at"]>prior["at"] and type(count.get(k)) is int and type(prior.get(k)) is int:
                return count[k]-prior[k]
        log.append({k:v for k,v in x.items() if k!="points"} | dict(n=len(x.get("points",{})),
            subscriberDelta=shift_count("subscribers"),viewDelta=shift_count("views"),delta=shift["views"] if shift else None,matched=shift["n"] if shift else 0))
    def total(k):
        calls=[r["requests"][k] for r in today]
        if quality["state"] not in ("ok","review") or quality["invalid"] or None in calls:return None
        return sum(calls)
    return dict(quality=quality,status=pulse.status(data,now),beat=rt.get("beat"),next=rt.get("releasesNext"),
        last=last,analytics=rt.get("analyticsNext") if data["schedule"]["analytics"] else None,
        version=rt.get("workerVersion"),zone=data["schedule"]["zone"],current=current,
        previous=difference(prev),yesterday=difference(yesterday),change=change,legacy=fallback,
        movers=movers,errors={k:rt[k+"Error"] for k in ("releases","analytics","local","log","brief") if rt.get(k+"Error")},
        runs=log[-100:][::-1],total=len(log),today=len(today),
        quota={k:total(k) for k in ("data","analytics")})
