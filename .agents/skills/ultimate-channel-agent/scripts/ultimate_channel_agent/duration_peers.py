"""Watch-time benchmarks within a single saved source and reporting period."""
from statistics import median
from . import metrics,performance,report_sources


def seconds(row,key):
    if key=="duration":
        value=row.get("duration_iso") or row.get("duration")
    else:
        value=row.get("avd_seconds")
        if value is None:value=row.get("avd")
    return metrics.watch_seconds(value,duration=key=="duration")


def sample(items):
    unique,info=report_sources.index(items)
    choices=[]
    for k,item in unique.items():
        fmt=item.get("format")
        dur=seconds(item,"duration")
        views=report_sources.number(item,"views")
        pct=report_sources.number(item,"avg_pct")
        if fmt not in ("long","short") or dur is None or views is None or pct is None:continue
        choices.append(dict(id=k,title=item["title"],format=fmt,seconds=dur,views=views,
                            pct=round(pct,4),avd=seconds(item,"avd")))
    choices.sort(key=lambda i:(-i["views"],i["id"]))
    return choices,info["total"]-len(choices)


def baseline(rows,focus,key):
    values=[v[key] for v in rows if v[key] is not None]
    ref=median(values) if len(values)>=performance.MIN_PEERS else None
    diff=round(focus[key]-ref,4) if ref is not None and focus[key] is not None else None
    return dict(n=len(values),median=ref,delta=diff)


def compare(items,focus,band):
    eligible=focus["views"]>=performance.MIN_VIEWS
    others=[x for x in items if x["format"]==focus["format"] and x["id"]!=focus["id"]]
    enough=[x for x in others if x["views"]>=performance.MIN_VIEWS]
    nearby=[x for x in enough if abs(x["seconds"]-focus["seconds"])*100<=band*focus["seconds"]+1e-8]
    nearby.sort(key=lambda x:(abs(x["seconds"]-focus["seconds"]),-x["views"],x["id"]))
    stats={}
    for name,subset in (("matching",nearby),("all",enough),("under", [x for x in nearby if x["pct"]<=100])):
        stats[name]={k:baseline(subset,focus,k) for k in ("pct","avd")}
        if not eligible:
            for v in stats[name].values():v["delta"]=None
    return dict(eligible=eligible,format_count=len(others),eligible_count=len(enough),
                over=sum(x["pct"]>100 for x in nearby),stats=stats,
                low=round(focus["seconds"]*(100-band)/100,4),
                high=round(focus["seconds"]*(100+band)/100,4),peers=nearby)


def review(p,d):
    cid=p.get("channel_id")
    if not cid or p["slug"]=="demo" or d.get("channel_id")!=cid or d.get("online"):
        raise ValueError("فقط آرشیو همین کانال. / Local channel only.")
    band=d.get("band",25)
    if type(band) is not int or band not in (10,25,50):raise ValueError("Invalid duration range.")
    windows=[]
    for w in metrics.history(p):
        if w.get("channel_id")!=cid or w["source"] not in ("api","studio","csv"):continue
        windows.append(dict(key=metrics.window_key(w),start=w["start"],end=w["end"],source=w["source"],record=w))
    key=d.get("window") or (windows[0]["key"] if windows else "")
    target=next((x["record"] for x in windows if x["key"]==key),None)
    period=[{k:v for k,v in x.items() if k!="record"} for x in windows]
    items,missing=sample(target["items"]) if target else ([],0)
    vid=d.get("video") or (items[0]["id"] if items else "")
    focus=next((v for v in items if v["id"]==vid),None)
    return dict(choices=period,key=key if target else "",band=band,missing=missing,
                videos=items,minimum=performance.MIN_VIEWS,required=performance.MIN_PEERS,
                focus=focus,comparison=compare(items,focus,band) if focus else None)
