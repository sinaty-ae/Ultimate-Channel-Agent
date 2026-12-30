"""Descriptive topic history, with pre-registered production trials kept separate."""
from collections import defaultdict
from statistics import median
from . import pilot,performance,milestones


def exact(point,published,now):
    return milestones.exact(point,published,24,now)


def reference(views,values):
    n=len(values)
    middle=median(values) if n>=performance.MIN_PEERS else None
    return dict(n=n,median=middle,ratio=round(views/middle,3) if middle else None)


def by_release(mark,group,published):
    # A retrospective time filter. This does not claim the data was imported at launch.
    ready=[v for v in group if milestones.timestamp(published) and v["due"] is not None
           and v["due"]<=published]
    speech=[v for v in group if v["speech"]]
    past=reference(mark["views"],[v["views"] for v in ready])
    spoken=reference(mark["views"],[v["views"] for v in speech])
    def side(mid):
        if not mid:return None
        return (mark["views"]>mid)-(mark["views"]<mid)
    sides={side(v["median"]) for v in (mark,past,spoken)}-{None}
    return dict(dated=milestones.timestamp(published),past=past,speech=spoken,
                sensitive=len(sides)>1,other=len(group)-len(ready))


def evidence(key,items,points,details,now):
    # Exclude every matching video, including passing mentions, from the reference.
    # A missing transcript means the other clips are not verified topic-free controls.
    others=defaultdict(list)
    matched=[]
    for vid,v in items.items():
        d=details.get(vid)
        if not d:continue
        point=points.get(vid,{}).get("24")
        fmt=v["format"]
        ok=fmt in ("short","long") and exact(point,v.get("published"),now)
        title=key in d["title"]
        deep=key in d["explained"]
        if not (title or deep or key in d["deep"]):
            if ok:
                published=v.get("published")
                due=published+86400 if milestones.timestamp(published) else None
                if due is not None and "published" in point and abs(point["published"]-published)>=1:due=None
                others[fmt,point["source"]].append(dict(views=point["views"],due=due,speech=bool(d.get("speech"))))
            continue
        direct=title or deep
        row=dict(id=vid,title=v["title"],format=fmt,inTitle=title,explained=deep,direct=direct,
                 lines=d["matches"].get(key,0),mark=None)
        if direct and ok:
            row["mark"]=dict(views=point["views"],source=point["source"])
        matched.append(row)
    for row in matched:
        mark=row["mark"]
        if not mark:continue
        group=others[row["format"],mark["source"]]
        mark.update(reference(mark["views"],[v["views"] for v in group]))
        published=items[row["id"]].get("published")
        raw=points[row["id"]]["24"]
        if milestones.timestamp(published) and "published" in raw and abs(raw["published"]-published)>=1:
            published=None
        row["reference"]=by_release(mark,group,published)
    matched.sort(key=lambda x:(not x["direct"],not x["explained"],not x["inTitle"],x["format"],x["id"]))
    return dict(videos=matched,direct=sum(x["direct"] for x in matched),
                measured=sum(1 for x in matched if x["mark"] and x["mark"]["ratio"] is not None))


def report(p,ideas,ctx,cards,now):
    if not ideas or not p.get("channel_id"):return {}
    context=pilot.context(p)
    _,items,points=context
    details={v["id"]:ctx["detail"][v["id"]] for v in ctx["videos"]
             if v["own"] and v.get("cid")==p["channel_id"] and v["id"] in ctx["detail"]}
    by_key={x["key"]:dict(evidence(x["key"],items,points,details,now),trials=[]) for x in ideas}
    # One upload can be a direct example of several ideas. Count its evidence only once.
    linked=defaultdict(list)
    for x in ideas:
        for v in by_key[x["key"]]["videos"]:
            if v["direct"]:linked[v["id"]].append((x["key"],x.get("topic",x["key"])))
    for k,data in by_key.items():
        for v in data["videos"]:
            if v["direct"]:v["also"]=[label for key,label in linked[v["id"]] if key!=k]
    for c in cards:
        origin=c.get("origin") or {}
        key=origin.get("key")
        if not isinstance(key,str) or key not in by_key or not c.get("trial"):continue
        t=pilot.result(p,c,now,context)
        by_key[key]["trials"].append(t)
    return by_key


def coverage(history):
    marks=[v for h in history.values() for v in h["videos"]
           if v.get("mark") and v["mark"]["ratio"] is not None]
    ids={v["id"] for v in marks}
    earlier={v["id"] for v in marks if v["reference"]["past"]["ratio"] is not None}
    return dict(topics=sum(h["measured"]>0 for h in history.values()),uploads=len(ids),matches=len(marks),
                shared=len({v["id"] for v in marks if v["also"]}),earlier=len(earlier),
                sensitive=len({v["id"] for v in marks if v["reference"]["sensitive"]}))
