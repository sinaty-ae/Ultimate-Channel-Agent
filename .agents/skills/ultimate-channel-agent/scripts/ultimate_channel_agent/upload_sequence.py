"""Two consecutive equal-size batches of exact checkpoints from one source."""
from collections import defaultdict
from statistics import median
from . import milestones,performance

SIZES=(3,5,10)


def block(rows):
    values=[v["views"] for v in rows]
    return dict(ids=[x["id"] for x in rows],start=rows[0]["published"],end=rows[-1]["published"],
                median=median(values),low=min(values),high=max(values))


def compare(rows,size,all_times):
    selected=rows[-2*size:]
    # Do not silently break a publication-time tie between or across batches.
    if (selected[size-1]["published"]==selected[size]["published"]
        or len(rows)>2*size and rows[-2*size-1]["published"]==selected[0]["published"]):
        return None
    prior=block(selected[:size])
    recent=block(selected[size:])
    before=prior["median"]
    after=recent["median"]
    return dict(size=size,prior=prior,recent=recent,delta=after-before,
                ratio=round(after/before,3) if before else None,
                above=sum(v["views"]>before for v in selected[size:]),
                newer=sum(t>recent["end"] for t in all_times),
                between=sum(prior["start"]<=t<=recent["end"] for t in all_times)-2*size)


def report(videos):
    groups=defaultdict(list)
    dates=defaultdict(list)
    seen=set()
    for v in videos:
        kind=v["format"]
        when=v.get("published")
        if kind not in ("long","short") or v["id"] in seen or not milestones.timestamp(when):continue
        dates[kind].append(when)
        seen.add(v["id"])
        ages=set()
        for mark in v["measures"]:
            age=mark["hours"]
            if (age not in performance.TARGETS or age in ages or mark["approx"] or
                  v["milestones"][str(age)]["state"]!="exact"):continue
            ages.add(age)
            groups[kind,age,mark["source"]].append(dict(id=v["id"],published=when,views=mark["views"]))
    out=[]
    for (kind,hours,source),rows in sorted(groups.items()):
        rows.sort(key=lambda t:(t["published"],t["id"]))
        pairs=[pair for n in SIZES if len(rows)>=2*n and (pair:=compare(rows,n,dates[kind]))]
        if pairs:
            out.append(dict(format=kind,hours=hours,source=source,total=len(rows),pairs=pairs))
    return out


def brief(rows):
    return [dict(format=r["format"],hours=r["hours"],source=r["source"],total=r["total"],
                 comparisons=[dict(n=p["size"],previous=p["prior"]["median"],
                    recent=p["recent"]["median"],above=p["above"],newer=p["newer"],between=p["between"])
                    for p in r["pairs"]]) for r in rows]
