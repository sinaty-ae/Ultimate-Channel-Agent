"""Subscriber movements, kept separate by date, format and scope."""
from bisect import bisect_left
from datetime import date
from collections import Counter
from . import metrics,report_sources as sources

KEYS=("gained","lost","net")


def subscribers(row):
    counts={k:sources.number(row,k) for k in KEYS}
    if counts["gained"] is not None and counts["lost"] is not None:
        net=counts["gained"]-counts["lost"]
        if counts["net"] is not None and counts["net"]!=net:return None
        counts["net"]=net
    return counts


def total(rows):
    return {k:sum(r[k] for r in rows) if rows and all(r and r[k] is not None for r in rows)
            else None for k in KEYS}


def other_median(ordered,value):
    """Median with one occurrence removed. Only compare with 3+ other days."""
    n=len(ordered)-1
    if n<3:return None
    skip=bisect_left(ordered,value)
    def at(i):
        return ordered[i+(i>=skip)]
    return (at((n-1)//2)+at(n//2))/2


def annotate(rows,totals):
    gross=sum(r["movements"] for r in rows)
    activity=sorted(r["movements"] for r in rows)
    for r in rows:
        r["context"]=dict(
            share=round(100*r["movements"]/gross,2) if gross else None,
            typical=other_median(activity,r["movements"]),others=len(rows)-1,
            without_net=totals["net"]-r["net"] if len(rows)>1 else None)


def timeline(w,overall):
    start,end=metrics.period(w["start"],w["end"])
    n=(end-start).days+1
    data=w.get("daily") or []
    days=[]
    invalid=0
    if not isinstance(data,list):
        data=[]
        invalid=1
    for v in data:
        try:
            t=date.fromisoformat(v["day"])
            if not start<=t<=end:raise ValueError()
        except (ValueError,TypeError,KeyError):
            invalid+=1
            continue
        days.append((t.isoformat(),v))
    occurrences=Counter(d for d,_ in days)
    filled=[]
    for d,v in days:
        if occurrences[d]!=1:
            invalid+=1
            continue
        row=subscribers(dict(gained=v.get("subscribersGained"),lost=v.get("subscribersLost")))
        if row["net"] is None:
            invalid+=1
            continue
        filled.append(dict(row,day=d,views=sources.number(v,"views"),movements=row["gained"]+row["lost"]))
    filled.sort(key=lambda r:r["day"])
    totals=total(filled)
    annotate(filled,totals)
    largest=max((r["movements"] for r in filled),default=0)
    peaks=[r["day"] for r in filled if r["movements"]==largest and largest]
    delta={k:sources.difference(overall[k],totals[k]) for k in KEYS}
    return dict(days=n,rows=filled,missing=n-len(filled),invalid=invalid,totals=totals,
                peaks=peaks,difference=delta)


def details(w):
    overall=subscribers(w.get("channel_stats") or {})
    conflict=overall is None
    if conflict:overall={k:None for k in KEYS}
    items,info=sources.index(w["items"])
    groups={};invalid=0
    for v in items.values():
        fmt=v.get("format")
        if fmt not in ("long","short","live","post"):fmt="unknown"
        counts=subscribers(v)
        if counts is None:invalid+=1
        groups.setdefault(fmt,[]).append(counts)
    complete=not (info["duplicate"] or info["unkeyed"] or invalid)
    content=total([r for rows in groups.values() for r in rows]) if complete else {k:None for k in KEYS}
    residual={k:sources.difference(overall[k],content[k]) for k in KEYS}
    return dict(overall=overall,disagree=conflict,content=content,invalid=invalid,info=info,
        remaining=residual,groups={k:dict(total(v),n=len(v)) for k,v in sorted(groups.items())},
        daily=timeline(w,overall))


def review(p,d):
    cid=p.get("channel_id")
    if not cid or p["slug"]=="demo" or d.get("channel_id")!=cid or d.get("online"):
        raise ValueError("کانال را بررسی کن. / Check current channel.")
    candidates={}
    for w in metrics.history(p):
        if (w.get("channel_id")!=cid or w.get("source") not in ("api","studio","csv") or
                not isinstance(w.get("items"),list) or not isinstance(w.get("channel_stats"),dict)):continue
        try:
            metrics.period(w["start"],w["end"])
            key=metrics.window_key(w)
        except (ValueError,TypeError,KeyError):continue
        candidates[key]=None if key in candidates else w
    choices=[dict(key=k,start=w["start"],end=w["end"],source=w["source"]) for k,w in candidates.items() if w]
    key=d.get("window") or (choices[0]["key"] if choices else "")
    target=candidates.get(key)
    return dict(choices=choices,key=key if target else "",ambiguous=sum(w is None for w in candidates.values()),
                flow=details(target) if target else None)
