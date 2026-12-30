"""Join observed audience-watch samples and cue starts without claiming causality."""
from bisect import bisect_left
import math
from statistics import median
from . import archive_search,base,catalog,media,metrics,performance,release_kit,sources,workspace


def landmarks(points,question=None):
    times=[x for x,_ in points]
    stops=[]
    for label,t in [(str(t),t) for t in (5,15,30,60)]+[("question",question)]:
        if t is None or t<times[0] or t>times[-1]:continue
        pos=bisect_left(times,t)
        if pos and t-times[pos-1]<=times[pos]-t:pos-=1
        if abs(times[pos]-t)<=max(1,t*.04):
            stops.append(dict(key=label,at=t,index=pos))
    return stops


def evaluate(curve,lines):
    if (type(curve.get("duration")) not in (int,float) or not 0<curve["duration"]<=86400 or
            not isinstance(curve.get("curve"),list) or not 2<=len(curve["curve"])<=5000):
        raise ValueError("Invalid curve")
    points=media.retention(curve)["points"]
    stamps=[t for t,_ in points]
    gaps=[b-a for a,b in zip(stamps,stamps[1:])]
    if min(gaps)<=0 or any(not math.isfinite(y) for _,y in points):raise ValueError("Invalid samples")
    step=median(gaps)
    breaks=[i+1 for i,g in enumerate(gaps) if g>step*2.5]
    drops=[]
    for a,b in zip([0]+breaks,breaks+[len(points)]):
        drop=performance.sustained_drop(points[a:b])
        if drop:drops.append(drop)
    trough=min(drops,key=lambda r:r["pp"],default=None)
    if trough:
        trough.update(left=stamps.index(trough["first"]),right=stamps.index(trough["last"]))
    if not all(t is not None and 0<=t<=curve["duration"] for t,_,_ in lines):
        lines=[]
    cues=[dict(id=i,at=t,text=body[:420]) for i,(t,body,_) in enumerate(lines,1)]
    question=next((x["at"] for x in cues if "؟" in x["text"] or "?" in x["text"]),None)
    return dict(points=points,drop=trough,breaks=breaks,
                stops=landmarks(points,question),cues=cues,question=question,
                duration=curve["duration"],over=any(y>100 for _,y in points))


def review(p,d):
    cid=p.get("channel_id")
    if not cid or p["slug"]=="demo" or d.get("channel_id")!=cid or d.get("online"):
        raise ValueError("فقط آرشیو همین کانال. / Local channel only.")
    records=metrics.history(p)
    index=catalog.build(p,records)
    library=release_kit.library(p)[1]
    matches={(row["id"],w["start"],w["end"]) for w in records if w.get("channel_id")==cid for row in w["items"]}
    choices=[]
    rejected=0
    for c in workspace.curves(p,index):
        try:
            vid=c["video"]
            metrics.period(c["start"],c["end"])
            if vid not in library or not isinstance(c["id"],str):raise ValueError()
            choices.append(dict(key=c["id"],id=vid,title=library[vid]["title"],format=library[vid]["format"],start=c["start"],end=c["end"]))
        except (ValueError,TypeError,KeyError):
            rejected+=1
    choices.sort(key=lambda c:(c["end"],c["start"],c["key"]),reverse=True)
    key=d.get("curve_id") or (choices[0]["key"] if choices else "")
    target=next((c for c in choices if c["key"]==key),None)
    result=dict(choices=choices,excluded=rejected,selected=None,view=None)
    if not target:
        if key:raise ValueError("نمودار در این کانال نیست. / Curve unavailable for this channel.")
        return result
    vid=target["id"]
    try:
        path=base.profile_dir(p["slug"])/"imports"/key
        if path.resolve()!=path:raise ValueError()
        raw=base.read(path)
        if (not isinstance(raw,dict) or raw.get("video")!=vid or
                any(target[k]!=raw.get(k) for k in ("start","end"))):raise ValueError()
        legacy="channel_id" not in raw
        if legacy:
            if (vid,target["start"],target["end"]) not in matches:raise ValueError()
        elif raw["channel_id"]!=cid:raise ValueError()
        doc=sources.book(p)["items"].get(vid,{})
        cap=doc.get("caption") if doc.get("cid")==cid else None
        lines=archive_search.index_lines(cap) if cap else []
        view=evaluate(raw,lines)
        if view["cues"]:
            view["proof"]=archive_search.proof(library[vid],cap["mode"],lines)
        same=[metrics.window_key(w) for w in records if w.get("channel_id")==cid and
              w["start"]==target["start"] and w["end"]==target["end"] and
              sum(1 for v in w["items"] if v["id"]==vid)==1]
        result.update(view=view,legacy=legacy,selected=target,windows=same)
    except (ValueError,TypeError,OSError,OverflowError,KeyError,AttributeError,RuntimeError):
        result.update(selected=target,unavailable=True)
    return result
