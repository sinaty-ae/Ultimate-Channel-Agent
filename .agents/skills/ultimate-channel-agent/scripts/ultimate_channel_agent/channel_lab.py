"""Independent, window-bound calculations. Never overwrite source reports or invent daily rows."""
from collections import defaultdict
from datetime import date,timedelta
from statistics import median
import math
import random

from . import base,metrics


def windows(p,key=""):
    # Older, unlinked demo windows predate the channel_id field. Never attach
    # an unbound report to a linked channel, even when the dates match.
    history=[w for w in metrics.history(p) if w.get("channel_id","")==p["channel_id"]]
    if not history and not key:return None,None
    current=next((w for w in history if not key or metrics.window_key(w)==key),None)
    if current is None:raise ValueError("بازه پیدا نشد. / Interval unavailable")
    first,last=metrics.period(current["start"],current["end"])
    prior=next((w for w in history if w["source"]==current["source"]
                and w.get("api_version")==current.get("api_version")
                and w["end"]==str(first-timedelta(days=1)) and w["start"]==str(first-(last-first)-timedelta(days=1))),None)
    return current,prior


def number(value,default=None,*,cap=1000000000,integer=False):
    if value is None or value=="":return default
    if isinstance(value,bool):raise ValueError("Invalid number")
    x=base.number(value,integer=integer)
    if x is None or not math.isfinite(x) or not 0<=x<=cap:raise ValueError("عدد خارج از محدوده / Out of range")
    return x


def ratio(a,b,multiplier=1):
    return round(a*multiplier/b,3) if a is not None and b else None


def outlook(rows,stop,days=30):
    """Moving seven-day block bootstrap. Empirical scenarios, not a probability guarantee."""
    keyed={r["day"]:r for r in rows}
    seq=[]
    if len(keyed)!=len(rows):return dict(n=0,issue="duplicate")
    for i in range(90):
        row=keyed.get(str(date.fromisoformat(stop)-timedelta(days=i)))
        if not row or any(row.get(k) is None for k in ("subscribersGained","subscribersLost")):break
        seq.append(int(row["subscribersGained"])-int(row["subscribersLost"]))
    n=len(seq)
    if n<14:return dict(n=n,issue="coverage")
    seq.reverse()
    ran=random.Random(23)
    samples=[]
    for _ in range(600):
        total=0
        for offset in range(0,days,7):
            start=ran.randrange(n-6)
            total+=sum(seq[start:start+min(7,days-offset)])
        samples.append(total)
    samples.sort()
    return dict(n=n,days=days,p10=samples[59],p50=median(samples),p90=samples[539])


def format_totals(items):
    groups=defaultdict(list)
    for row in items:
        if row.get("format") in ("long","short","live"):
            groups[row["format"]].append(row)
    result=[]
    for fmt,rows in sorted(groups.items()):
        known=[r for r in rows if r.get("gained") is not None and r["views"]>0]
        comparable=[r for r in known if r["views"]>=100]
        viewed=sum(r["views"] for r in known)
        gained=sum(r["gained"] for r in known) if known else None
        result.append(dict(format=fmt,n=len(rows),known=len(known),views=sum(r["views"] for r in rows),
                measuredViews=viewed,gained=gained,per1k=ratio(gained,viewed,1000),eligible=len(comparable),
                typical=round(median(r["gained"]*1000/r["views"] for r in comparable),2) if comparable else None))
    return result


def opportunities(w):
    # Compare like formats within one report only. Age is measured at its end.
    rows=w["items"]
    end=date.fromisoformat(w["end"])
    out=[]
    for fmt in ("long","short"):
        cohort=[r for r in rows if r["format"]==fmt and r["views"]>=100]
        ctr=[r["ctr"] for r in cohort if r.get("ctr") is not None and (r.get("impressions") or 0)>=500]
        ratios=[r["avg_pct"] for r in cohort if r.get("avg_pct") is not None]
        yields=[r["per1k"] for r in cohort if r.get("per1k") is not None]
        ctr_center,watch_center,yield_center=(median(g) if len(g)>=5 else None for g in (ctr,ratios,yields))
        for r in cohort:
            try:age=(end-date.fromisoformat(r["published"][:10])).days
            except (TypeError,KeyError,ValueError):continue
            if age<30:continue
            change=None
            if (fmt=="long" and len(ctr)>=5 and (r.get("impressions") or 0)>=500 and r.get("ctr") is not None
                    and r["ctr"]<ctr_center and len(ratios)>=5 and r.get("avg_pct") is not None
                    and r["avg_pct"]>=watch_center):
                change=("cover",r["ctr"],ctr_center,len(ctr))
            elif len(yields)>=5 and r.get("per1k") is not None and r["per1k"]>yield_center:
                change=("follow",r["per1k"],yield_center,len(yields))
            if change:
                action,value,baseline,n=change
                out.append(dict(id=r.get("id"),title=r["title"],format=fmt,action=action,value=value,baseline=baseline,sample=n,age=age,views=r["views"]))
    return sorted(out,key=lambda a:-a["views"])[:15]


def totals(w):
    if w.get("channel_stats") and w["channel_stats"].get("views") is not None:
        return w["channel_stats"]["views"],"channel"
    return sum(row["views"] for row in w["items"]),"items"


def movement(w,previous):
    if not previous:return dict(issue="prior")
    for period in (w,previous):
        if period.get("api_version") and period.get("calendar_days")!=len(period.get("daily",[])):
            return dict(issue="coverage")
    now,scope=totals(w)
    then,old=totals(previous)
    if scope!=old:return dict(issue="scope")
    def index(r):
        return {(x["id"],x["format"]):x for x in r["items"] if x.get("id")}
    a,b=index(w),index(previous)
    movers=[]
    for k,item in a.items():
        if k not in b:continue
        prior=b[k]
        change=item["views"]-prior["views"]
        hints=[]
        if change<0:
            for field in ("impressions","ctr","avg_pct"):
                x,y=item.get(field),prior.get(field)
                if x is not None and y is not None and x<y:
                    hints.append(dict(metric=field,before=y,after=x))
        movers.append(dict(title=item["title"],id=item["id"],delta=change,hints=hints))
    delta=now-then
    return dict(scope=scope,current=now,prior=then,delta=delta,changePct=ratio(delta,then,100),common=len(movers),
                unmatched=delta-sum(x["delta"] for x in movers),
                declines=sorted((x for x in movers if x["delta"]<0),key=lambda x:x["delta"])[:8])


def analyze(w,prior):
    if not w:return None
    a,b=metrics.period(w["start"],w["end"])
    views,scope=totals(w)
    stats=w.get("channel_stats") or {}
    return dict(key=metrics.window_key(w),prior=metrics.window_key(prior) if prior else None,
                scope=scope,views=views,gained=stats.get("gained"),lost=stats.get("lost"),net=stats.get("net"),
                start=str(a),end=str(b),source=w["source"],days=(b-a).days+1,
                observed=len(w.get("daily",[])),formats=format_totals(w["items"]),daily=[
                    dict(date=r["day"],views=r.get("views"),gain=r.get("subscribersGained"),loss=r.get("subscribersLost"))
                    for r in sorted(w.get("daily",[]),key=lambda r:r["day"])],
                forecast=outlook(w.get("daily",[]),w["end"]),movement=movement(w,prior),revive=opportunities(w))


def capacity(w,fields):
    # One short and one long are reserved when both formats fit. Keep exploration possible.
    minutes=number(fields.get("minutes"),480,cap=10080,integer=True)
    costs={k:number(fields.get(k),v,cap=10080,integer=True) for k,v in [("short",60),("long",240)]}
    if not min(costs.values()):raise ValueError("Production time must be positive")
    goal=number(fields.get("goal"),100,integer=True)
    start=date.fromisoformat(fields["start"])
    stats={s["format"]:s for s in format_totals(w["items"] if w else [])}
    rates={}
    for fmt in costs:
        obs=[r["gained"] for r in w["items"] if r["format"]==fmt and r.get("gained") is not None and r["views"]>=100] if w else []
        if len(obs)>=5:rates[fmt]=median(obs)/costs[fmt]
    preferred=max(rates,key=rates.get) if len(rates)==2 and len(set(rates.values()))==2 else None
    schedule=[]
    for week in range(13):
        remaining=minutes
        slots=[]
        choices=["long","short"] if week%2==0 else ["short","long"]
        while len(slots)<7:
            if len(slots)>=2 and preferred:
                choices=[preferred,"short" if preferred=="long" else "long"]
            fmt=next((k for k in choices if remaining>=costs[k]),None)
            if not fmt:break
            slots.append(fmt)
            remaining-=costs[fmt]
            choices=choices[::-1]
        for i,k in enumerate(slots):
            offset=week*7+i*7//len(slots)
            if offset<90:schedule.append(dict(date=str(start+timedelta(days=offset)),day=offset+1,format=k,minutes=costs[k]))
    horizons=[]
    for days in (30,60,90):
        tasks=[t for t in schedule if t["day"]<=days]
        horizons.append(dict(days=days,slots=len(tasks),minutes=sum(t["minutes"] for t in tasks),
                             short=sum(t["format"]=="short" for t in tasks),long=sum(t["format"]=="long" for t in tasks),
                             target=math.ceil(goal*days/90),perDay=round(goal/90,2)))
    return dict(horizons=horizons,schedule=schedule,preferred=preferred,baseline=stats,minutes=minutes)


def unit_cost(fields):
    hours=number(fields.get("hours"))
    cost=number(fields.get("cost"))
    revenue=number(fields.get("revenue"))
    gained=number(fields.get("gained"),integer=True)
    total=number(fields.get("views"),integer=True)
    return dict(perHour=ratio(gained,hours),perSub=ratio(cost,gained),
                viewsHour=ratio(total,hours),returnPct=ratio(revenue-cost,cost,100) if revenue is not None and cost is not None else None)


def fill_days(w,history):
    """Fill omitted calendar dates from matching local reports, never blend disagreeing days."""
    if not w:return w,{}
    fields=("views","subscribersGained","subscribersLost")
    present={r["day"]:r for r in w.get("daily",[])}
    choices=defaultdict(list)
    for older in history:
        if (older.get("channel_id"),older.get("source"),older.get("api_version"))!=(w.get("channel_id"),w.get("source"),w.get("api_version")):continue
        for row in older.get("daily",[]):
            day=row["day"]
            if day not in present and w["start"]<=day<=w["end"] and all(row.get(k) is not None for k in fields):
                choices[day].append(row)
    filled=[];conflict=[]
    for day,rows in sorted(choices.items()):
        if len({tuple(row[k] for k in fields) for row in rows})!=1:
            conflict.append(day)
            continue
        present[day]=dict(day=day,**{k:rows[0][k] for k in fields})
        filled.append(day)
    return dict(w,daily=[present[k] for k in sorted(present)]),dict(filled=filled,conflicts=conflict)
