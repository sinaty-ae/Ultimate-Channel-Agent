"""Read active period files independently. Never guess between duplicate keys."""
from collections import defaultdict
from datetime import date
import math
from . import base,revisions


COUNTS=("views","gained","lost","net","likes","comments","shares","impressions",
        "first1","first6","first24","first48","first168","first336","first672")
RATES=("avg_pct","per1k","hours","ctr")
SOURCES=("csv","studio","demo","api")


def numeric(row):
    for k in COUNTS+RATES:
        n=row.get(k)
        if n is None:continue
        if type(n) not in (int,float) or not -1e15<=n<=1e15 or not math.isfinite(n):return False
        if (n<0 and k!="net") or (k in COUNTS and n!=int(n)):return False
    return True


def check(p,rec):
    if not isinstance(rec,dict):return "shape"
    if rec.get("channel_id","") not in ("",p.get("channel_id","")):return "channel"
    if rec.get("source") not in SOURCES:return "source"
    try:
        start,end=date.fromisoformat(rec["start"]),date.fromisoformat(rec["end"])
        if start>end or str(start)!=rec["start"] or str(end)!=rec["end"]:return "dates"
        revisions.key(rec)
    except (ValueError,TypeError,KeyError):return "dates"
    if any(not isinstance(rec.get(k,""),str) for k in ("observed","recorded")):return "dates"
    stats=rec.get("channel_stats",{})
    if not isinstance(stats,dict) or not numeric(stats):return "totals"
    if rec.get("api_version") and not stats:return "totals"
    for k in ("calendar_days","days_with_data"):
        if k in rec and (type(rec[k]) is not int or rec[k]<0):return "dates"
    items=rec.get("items")
    if not isinstance(items,list) or (not items and not stats):return "rows"
    for v in items:
        if not isinstance(v,dict) or not all(isinstance(v.get(k),str) for k in ("id","title","format")):return "rows"
        if not isinstance(v.get("published",""),str) or v.get("views") is None or not numeric(v):return "rows"
    daily=rec.get("daily",[])
    if not isinstance(daily,list):return "daily"
    last=""
    for row in daily:
        if not isinstance(row,dict):return "daily"
        day=row.get("day")
        try:
            if date.fromisoformat(day).isoformat()!=day:return "daily"
        except (ValueError,TypeError):return "daily"
        if not rec["start"]<=day<=rec["end"] or day<=last:return "daily"
        last=day
        for field in ("views","likes","comments","shares","subscribersGained","subscribersLost",
                      "estimatedMinutesWatched","averageViewDuration","averageViewPercentage"):
            value=row.get(field)
            if value is None:continue
            if type(value) not in (int,float) or not 0<=value<=1e15:return "daily"
            if field not in ("estimatedMinutesWatched","averageViewDuration","averageViewPercentage") and value!=int(value):
                return "daily"
    if not isinstance(rec.get("unavailable",[]),list) or not all(isinstance(k,str) for k in rec.get("unavailable",[])):return "shape"
    parts=rec.get("breakdowns",{})
    if not isinstance(parts,dict) or not all(isinstance(v,list) and all(isinstance(x,dict) for x in v) for v in parts.values()):return "shape"
    return ""


def inventory(p):
    root=base.profile_dir(p["slug"])/"windows"
    issues=[]
    by_key=defaultdict(list)
    try:
        if root.resolve()!=root:raise ValueError()
        paths=sorted(x for x in root.iterdir() if x.suffix.lower()==".json") if root.exists() else []
    except (OSError,ValueError,RuntimeError):
        return [],dict(available=0,unavailable=[dict(file="windows",reason="folder")])
    for path in paths:
        try:
            if path.resolve()!=path or not path.is_file():
                issues.append(dict(file=path.name,reason="path"))
                continue
            rec=base.read(path)
            reason=check(p,rec)
            if reason:
                issues.append(dict(file=path.name,reason=reason))
                continue
            # Include nested extensions in the JSON validity check (NaN, lone surrogates).
            revisions.fingerprint(rec)
            by_key[revisions.key(rec)].append((path.name,rec))
        except (ValueError,OSError,TypeError,RuntimeError,OverflowError,KeyError):
            issues.append(dict(file=path.name,reason="unreadable"))
    valid=[]
    for group in by_key.values():
        if len(group)>1:
            issues.extend(dict(file=name,reason="duplicate") for name,_ in group)
        else:valid.append(group[0][1])
    valid.sort(key=lambda r:(r["end"],r.get("observed",""),r["start"]),reverse=True)
    return valid,dict(available=len(valid),unavailable=issues)
