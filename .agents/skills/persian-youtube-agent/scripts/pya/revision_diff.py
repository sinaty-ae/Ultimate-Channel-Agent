"""Explain the effect of restoring a saved revision without writing either copy."""
from collections import Counter
from . import revisions,metrics

PERIOD=("views","hours","gained","lost","net","likes","comments","shares","impressions","ctr")
VIDEO=PERIOD+("avg_pct",)
LIFETIME=("viewCount","likeCount","commentCount")


def metric(row,k):
    n=row.get(k) if isinstance(row,dict) else None
    if type(n) not in (int,float) or not -1e15<=n<=1e15:return None
    if k in LIFETIME and (n<0 or int(n)!=n):return None
    return n


def differences(old,new,keys,keep=False):
    result=[]
    for k in keys:
        left,right=metric(old,k),metric(new,k)
        if left is None and right is None:continue
        if not keep and left==right:continue
        delta=round(right-left,6) if left is not None and right is not None else None
        result.append(dict(key=k,older=left,current=right,delta=delta))
    return result


def compare(p,d):
    if d.get("channel_id")!=p["channel_id"]:raise ValueError("Reload the channel")
    old,now,saved=revisions.pair(p,d.get("window"),d.get("version"),d.get("expected"))
    channel=bool(old.get("channel_stats") and now.get("channel_stats"))
    def totals(w):
        if channel:return w["channel_stats"]
        # Never sum rates, and never compare a channel total against the listed sum.
        return {k:metrics.total(w["items"],k) for k in PERIOD if k!="ctr"}
    summary=differences(totals(old),totals(now),PERIOD,True)
    a,b=old["items"],now["items"]
    ca,cb=(Counter(v["id"] for v in rows) for rows in (a,b))
    ambiguous={k for k in ca.keys()|cb.keys() if not k.strip() or max(ca[k],cb[k])>1}
    left,right=({v["id"]:v for v in rows if v["id"] not in ambiguous} for rows in (a,b))
    matched=left.keys()&right.keys()
    rows=[]
    lifetime=[]
    for k in sorted(matched):
        x,y=left[k],right[k]
        stats=differences(x,y,VIDEO)
        public=differences(x.get("lifetime"),y.get("lifetime"),LIFETIME)
        fields=[f for f in ("title","format","published") if x.get(f)!=y.get(f)]
        if stats or public or fields:
            rows.append(dict(id=k,title=y.get("title") or x["title"] or k,period=stats,lifetime=public,metadata=fields))
        v1,v2=(metric(v.get("lifetime"),"viewCount") for v in (x,y))
        if v1 is not None and v2 is not None:lifetime.append(v2-v1)
    def unique(items,other):
        return [dict(id=k,title=v["title"] or k) for k,v in items.items() if k not in other]
    def side(w,hist):
        return dict(at=w.get("observed") or w.get("recorded") or (saved if hist else None),
                    count=len(w["items"]),days=len(w["daily"]) if "daily" in w else None,
                    excluded=w.get("unavailable",[]))
    def rank(row):
        return max((abs(z["delta"] or 0) for z in row["lifetime"]+row["period"] if z["key"] in ("views","viewCount")),default=0)
    return dict(start=now["start"],end=now["end"],source=now["source"],channel=channel,summary=summary,
                older=side(old,True),current=side(now,False),matched=len(matched),
                periodChanged=sum(bool(v["period"]) for v in rows),lifetimeChanged=sum(bool(v["lifetime"]) for v in rows),
                viewCoverage=len(lifetime),lifetimeDelta=sum(lifetime) if lifetime else None,
                ignored=sum(ca[k]+cb[k] for k in ambiguous),
                onlyCurrent=unique(right,left),onlyOlder=unique(left,right),changes=sorted(rows,key=rank,reverse=True),
                other=[k for k in ("launch_samples","breakdowns","daily") if old.get(k)!=now.get(k)])
