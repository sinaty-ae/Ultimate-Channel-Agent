"""Prospective forecasts. Never grade an old link, proxy or missing observation."""
from collections import Counter
from datetime import datetime, date
from statistics import median
import time
from . import base, metrics, performance

VERSION="1.18"
MEASURES={"subscribers":["per1k"],"watch":["hours"],"views":["first24"],
          "balanced":["views","per1k","hours","avg_pct"],"course":["avg_pct"]}


def freeze(idea,report):
    window=next((x for x in report["windows"] if x["key"]==report["window"]),None)
    days=(date.fromisoformat(window["end"])-date.fromisoformat(window["start"])).days+1 if window else 0
    return dict(version=VERSION,above=idea["opportunity"]>=60,cutoff=60,measure=MEASURES[report["goal"]],
                rank=next(i for i,row in enumerate(report["ideas"],1) if row["key"]==idea["key"]),
                source=window["source"] if window else None,days=days,
                repeat=idea["repeat"],penalty=idea["penalty"],support=idea["support"])


def timestamp(p,v,items):
    item=items.get(v.get("id"),{})
    if item.get("cid")==p["channel_id"] and item.get("own") and item.get("published"):
        return item["published"]
    instant=base.local_time(v.get("published"),p["zone"])
    return instant.timestamp() if instant else None


def eligible(record,fmt,measure):
    if record.get("format")!=fmt or not record.get("id"):return None
    if measure=="per1k" and (record.get("views") or 0)<performance.MIN_VIEWS:return None
    value=performance.value(record,measure)
    return value if type(value) in (int,float) and value>=0 else None


def measure_window(p,project,records,items,published,fmt,now):
    """First completed same-source period containing this release for at least 7 days."""
    plan=project["forecast"]
    zone=base.tz(p["zone"])
    day=datetime.fromtimestamp(published,zone).date()
    today=datetime.fromtimestamp(now,zone).date()
    if not plan["source"] or plan["days"]<7:return dict(state="period")
    for w in sorted(records,key=lambda w:(w["end"],metrics.window_key(w))):
        start,end=metrics.period(w["start"],w["end"])
        age=(end-day).days+1
        if (w.get("channel_id")!=p["channel_id"] or w.get("source")!=plan["source"]
                or (end-start).days+1!=plan["days"] or end>=today
                or day<start or not 7<=age<=28):continue
        samples={v["id"]:v for v in w["items"] if v.get("id") and v.get("format")==fmt}
        subject=samples.pop(project["video"],None)
        if not subject:continue
        controls=[]
        for v in samples.values():
            stamp=timestamp(p,v,items)
            if not stamp:continue
            other=datetime.fromtimestamp(stamp,zone).date()
            other_age=(end-other).days+1
            if start<=other and 7<=other_age<=28 and (other_age<=14)==(age<=14):
                controls.append(v)
        parts=[]
        for key in plan["measure"]:
            value=eligible(subject,fmt,key)
            others=[n for v in controls if (n:=eligible(v,fmt,key)) is not None]
            if value is None or len(others)<3 or median(others)<=0:continue
            parts.append(dict(key=key,value=round(value,3),median=round(median(others),3),
                              n=len(others),ratio=value/median(others)))
        if len(parts)<(3 if len(plan["measure"])>1 else 1):
            continue
        return dict(state="graded",ratio=median(x["ratio"] for x in parts),parts=parts,
                    window=metrics.window_key(w),days=age)
    return dict(state="awaiting")


def evaluate(p,project,records,library,items,now):
    plan=project.get("forecast")
    vid=project.get("video")
    if not plan:return dict(state="legacy")
    if not vid:return dict(state="unlinked")
    v=library.get(vid,{})
    published=timestamp(p,v,items)
    if not project.get("prospective") or not published or not project["created"]<published<=now:
        return dict(state="historical")
    fmt=project.get("format")
    if fmt not in ("long","short"):return dict(state="format")
    if project["goal"]=="views":
        point=next((s for s in project["checkpoints"] if s["hours"]==24),None)
        if (now-published<86400 or not point or point["approximate"] or point["ratio"] is None
                or not point.get("reference") or point["reference"]["n"]<3):return dict(state="awaiting")
        ref=point["reference"]
        result=dict(state="graded",ratio=point["views"]/ref["value"],window="24h",days=1,
                    parts=[dict(key="first24",value=point["views"],median=ref["value"],n=ref["n"])])
    else:
        result=measure_window(p,project,records,items,published,fmt,now)
    if result["state"]=="graded":
        result.update(hit=(result["ratio"]>1)==plan["above"],ratio=round(result["ratio"],4))
    return result


def summarize(p,report,ctx,items):
    now=int(time.time())
    library={v["id"]:v for v in ctx["library"]}
    rows=[]
    for project in report["projects"]:
        if project["goal"]!=report["goal"] or project.get("scope")!=report["scope"]:continue
        result=evaluate(p,project,ctx["records"],library,items,now)
        rows.append(dict(id=project["id"],key=project["key"],name=project["name"],score=project["opportunity"],title=project["title"],
                         video=project.get("video"),format=project.get("format"),created=project["created"],
                         plan=project.get("forecast"),**result))
    def totals(group):
        finished=[x for x in group if x["state"]=="graded"]
        hits=sum(x["hit"] for x in finished)
        return dict(total=len(group),graded=len(finished),hits=hits,
                    rate=round(100*hits/len(finished),1) if finished else None)
    versions=sorted({x["plan"]["version"] for x in rows if x["plan"]})
    return dict(rows=rows,**totals(rows),states=dict(Counter(x["state"] for x in rows)),
                versions=[dict(version=version,**totals([x for x in rows if x["plan"] and
                                       x["plan"]["version"]==version])) for version in versions])
