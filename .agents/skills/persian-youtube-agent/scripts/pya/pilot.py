"""Optional pre-release checkpoints on the local board, separate from model training."""
from datetime import datetime
from statistics import median
from . import base, forecast, metrics, milestones, performance, release_kit, revisions

TARGETS={"day":24,"week":168,"month":672}
PERIODS={"gain":"per1k","watch":"hours","retention":"avg_pct"}
MEASURES=tuple(TARGETS)+tuple(PERIODS)


def identity(c):
    return revisions.fingerprint({k:c.get(k) for k in ("format","title","thumb","hook","script","cta","description","tags","chapters")})


def context(p):
    rows,items=release_kit.library(p)
    points=performance.checkpoints(p,rows[0] if rows else dict(items=[]),rows) if p.get("channel_id") else {}
    return rows,items,points


def options(p,c,now,ctx):
    rows,items,points=ctx
    out=[]
    for key,h in TARGETS.items():
        groups={}
        for vid,v in items.items():
            row=points.get(vid,{}).get(str(h))
            if v.get("format")!=c["format"] or not milestones.exact(row,v.get("published"),h,now):continue
            groups.setdefault(row["source"],[]).append(row["views"])
        # Pick by sample size alone, never by the views or target outcome.
        source=min(groups,key=lambda k:(-len(groups[k]),k!="studio",k),default=None)
        samples=groups.get(source,[])
        ref=median(samples) if len(samples)>=performance.MIN_PEERS else None
        out.append(dict(key=key,hours=h,n=len(samples),source=source,
                        reference=ref,eligible=bool(ref and ref>0)))
    # Register a source and duration, never choose whichever source performs best after publication.
    window=(c.get("origin") or {}).get("window")
    today=datetime.fromtimestamp(now,base.tz(p["zone"])).date()
    record=None
    for w in rows:
        if window and metrics.window_key(w)!=window:continue
        start,end=metrics.period(w["start"],w["end"])
        days=(end-start).days+1
        if w.get("channel_id")==p["channel_id"] and w["source"] in ("studio","api") and end<today and days>=7:
            record=dict(window=metrics.window_key(w),days=days,source=w["source"])
            break
    for key in PERIODS:
        out.append(dict(key=key,eligible=bool(record),**(record or {})))
    return out


def preview(p,c,now,ctx=None):
    if (p["slug"]=="demo" or not p.get("channel_id") or c["format"] not in ("long","short")
            or c["stage"]!="ready" or c.get("video") or c.get("trial")):
        raise ValueError("ویدیوی آماده و بدون اتصال را انتخاب کن. / Select a ready, unlinked video.")
    ctx=ctx or context(p)
    choices=options(p,c,now,ctx)
    return dict(choices=choices,proof=revisions.fingerprint([p["channel_id"],c["id"],identity(c),choices,sorted(ctx[1])]))


def register(p,c,d,now):
    if d["op"]=="withdraw_trial":
        if c["stage"]=="archived" or not c.get("trial") or c.get("video") or d.get("confirmed") is not True:
            raise ValueError("ابتدا اتصال را بردار. / Unlink first.")
        c.pop("trial")
        return
    ctx=context(p)
    plans=preview(p,c,now,ctx)
    choice=next((x for x in plans["choices"] if x["key"]==d.get("measure")),None)
    if not choice or not choice["eligible"] or d.get("proof")!=plans["proof"] or d.get("confirmed") is not True:
        raise ValueError("مبنای سنجش را دوباره بررسی کن. / Review the current baseline.")
    c["trial"]=dict(plan=choice,at=now,known=sorted(set(ctx[1])|set(c.get("known",[]))),identity=identity(c),
                    format=c["format"],title=c["title"],zone=p["zone"])


def result(p,c,now,ctx):
    trial=c["trial"]
    plan=trial["plan"]
    vid=c.get("video")
    def reply(state,**kw):
        return dict(id=c["id"],title=c["title"],format=c["format"],at=trial["at"],plan=plan,
                    state=state,video=vid,**kw)
    if c["stage"]=="archived":return reply("archived")
    if identity(c)!=trial["identity"] or c["format"]!=trial["format"]:return reply("changed")
    if not vid:return reply("unlinked")
    rows,items,points=ctx
    v=items.get(vid)
    if not v or v["format"]!=trial["format"]:return reply("format")
    published=v.get("published") or 0
    if not published:return reply("date")
    if vid in trial["known"] or not trial["at"]<published<=now:return reply("historical")
    if base.key(v["title"])!=base.key(trial["title"]):return reply("title")
    key=plan["key"]
    if key in TARGETS:
        due=published+TARGETS[key]*3600
        if now<due:return reply("waiting",due=due)
        obs=points.get(vid,{}).get(str(TARGETS[key]))
        if not milestones.exact(obs,published,TARGETS[key],now):
            return reply("exact",due=due)
        # Earlier registered plans did not lock a source. Keep their original rules.
        if "source" in plan and plan["source"]!=obs["source"]:return reply("source",due=due)
        observed=obs["views"]
        ratio=observed/plan["reference"]
        return reply("graded",ratio=round(ratio,4),above=ratio>1,value=observed,
                     median=plan["reference"],n=plan["n"],source=obs["source"])
    spec=dict(forecast=dict(source=plan["source"],days=plan["days"],measure=[PERIODS[key]]),video=vid)
    metadata={k:dict(cid=p["channel_id"],own=True,published=r["published"]) for k,r in items.items() if r.get("published")}
    sample=forecast.measure_window(dict(p,zone=trial["zone"]),spec,rows,metadata,published,trial["format"],now)
    if sample["state"]!="graded":return reply("period")
    part=sample["parts"][0]
    return reply("graded",ratio=round(sample["ratio"],4),above=sample["ratio"]>1,value=part["value"],
                 median=part["median"],n=part["n"],source=sample["window"])


def report(p,cards,now):
    trials=[c for c in cards if c.get("trial")]
    if not trials:return []
    ctx=context(p)
    return [result(p,c,now,ctx) for c in trials]
