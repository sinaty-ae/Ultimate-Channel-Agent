"""Read the local monitor ledger. Never use partial samples as a complete interval."""
import time
from . import pulse, growth_log, evidence, monitor_trend, receipt_review


def difference(end,start):
    return end-start if type(end) is int and type(start) is int else None


def readings(runs,now):
    # A timestamp must unambiguously identify one successful counter set.
    valid = {}
    for x in runs:
        at = x.get("at")
        if type(at) is not int or not 0 < at <= now or not x.get("points") or x.get("errors",{}).get("releases"):
            continue
        if at not in valid:
            valid[at] = x
        elif valid[at] != x:
            valid[at] = None
    return {k:valid[k] for k in sorted(valid) if valid[k] is not None}


def observed(row):
    """Do not pair a later analytics refresh with an earlier release capture."""
    current=row.get("current")
    if not isinstance(current,dict) or current.get("at",row["at"])!=row["at"]:return {}
    return {k:v for k,v in current.items() if k in ("at","subscribers","views","videos")
            and type(v) is int and v>=0}


def counter_moves(series,key):
    """Net counter differences only. A gap ends both a decline and any recovery."""
    peak=before=drop=rise=fall=None
    active=False
    up=down=pairs=0
    for row in series:
        value=row.get(key)
        if value is None or row.get("breakBefore"):
            peak=before=None
            active=False
            if value is None:continue
        if before is not None:
            pairs+=1
            delta=value-before[key]
            event=dict(start=before["at"],end=row["at"],delta=delta)
            if delta>0:
                up+=delta
                if rise is None or delta>=rise["delta"]:rise=event
            if delta<0:
                down+=delta
                if fall is None or delta<=fall["delta"]:fall=event
        if active and value>=drop["high"]:
            drop["recovered"]=row["at"]
            active=False
        if active:drop["through"]=row["at"]
        if peak is None or value>=peak[key]:
            peak=row
        elif drop is None or value-peak[key]<=drop["delta"]:
            drop=dict(start=peak["at"],end=row["at"],high=peak[key],low=value,
                      delta=value-peak[key],through=row["at"],recovered=None)
            active=True
        before=row
    return dict(increases=up,decreases=down,net=up+down,pairs=pairs,
                rise=rise,fall=fall,decline=drop) if pairs else None


def counter_summary(series,key):
    """Count changes only on genuine adjacent samples within the current selection."""
    available=[v for v in series if v.get(key) is not None]
    if not available:return None
    peak=max(available,key=lambda row:(row[key],row["at"]))
    low=min(available,key=lambda row:(row[key],-row["at"]))
    up=down=flat=missing=0
    last=None
    for a,b in zip(series,series[1:]):
        if b.get("breakBefore") or a.get(key) is None or b.get(key) is None:
            missing+=1
            continue
        change=b[key]-a[key]
        if change==0:
            flat+=1
            continue
        if change>0:up+=1
        else:down+=1
        last=dict(start=a["at"],end=b["at"],before=a[key],after=b[key],delta=change)
    # This is the observed extent of a run of equal samples, never a service delay.
    same=0
    if series[-1].get(key) is not None:
        same=1
        for i in range(len(series)-1,0,-1):
            if series[i]["breakBefore"] or series[i-1].get(key)!=series[-1][key]:break
            same+=1
    return dict(moves=counter_moves(series,key),observed=len(available),up=up,down=down,flat=flat,unmeasured=missing,last=last,
                low=low[key],lowAt=low["at"],peak=peak[key],peakAt=peak["at"],
                same=same,sameFrom=series[-same]["at"] if same else None)


def counter_path(runs,records,stable,common):
    """Align three separate counters on actual run timestamps. Never infer missing data."""
    valid={x["at"] for x in records}
    interrupted={x["at"] for x in runs if records[0]["at"]<=x["at"]<=records[-1]["at"]
                 and (x.get("errors",{}).get("releases") or
                      x["at"] not in valid and ("releases" in x.get("stages",[]) or x.get("points")))}
    marks=iter(sorted(interrupted))
    missing=next(marks,None)
    out=[]
    for row in records:
        at=row["at"]
        before=out[-1]["at"] if out else None
        problem=False
        while missing is not None and missing<=at:
            problem=True
            missing=next(marks,None)
        current=observed(row)
        def read(k):
            value=current.get(k)
            return value if type(value) is int and value>=0 else None
        gap="failed" if problem else "long" if before and at-before>21600 else None
        out.append(dict(at=at,breakBefore=gap,views=read("views"),subscribers=read("subscribers"),
                        continuous=sum(row["points"][vid] for vid in common) if common else None,
                        stable=sum(row["points"][vid] for vid in stable) if stable else None))
    return out


def reconcile(records,common,series):
    """Distinguish changes in matched IDs, membership, and the independent channel count."""
    def endpoint(row):
        sample=sum(row["points"].values())
        current=observed(row)
        total=current.get("views")
        return dict(sample=sample,channel=total,residual=difference(total,sample),
                    ids=len(row["points"]),videos=current.get("videos"))
    first,last=records[0],records[-1]
    a,b=first["points"],last["points"]
    before,after=endpoint(first),endpoint(last)
    incoming=sum(b[vid] for vid in b.keys()-a.keys())
    outgoing=sum(a[vid] for vid in a.keys()-b.keys())
    matched=sum(b[vid]-a[vid] for vid in a.keys()&b.keys()) if a.keys()&b.keys() else None
    moves=None
    if common and not any(row["breakBefore"] for row in series[1:]):
        up=down=0
        for x,y in zip(records,records[1:]):
            for vid in common:
                change=y["points"][vid]-x["points"][vid]
                if change>0:up+=change
                else:down+=change
        moves=dict(uploads=len(common),up=up,down=down,net=up+down)
    return dict(before=before,after=after,incoming=incoming,outgoing=outgoing,
                sample=after["sample"]-before["sample"],membership=incoming-outgoing,
                matched=matched,channel=difference(after["channel"],before["channel"]),
                residual=difference(after["residual"],before["residual"]),moves=moves)


def interval(runs,span,now,cache,cid,start_at=None,end_at=None):
    valid=readings(runs,now)
    custom=start_at is not None or end_at is not None
    if custom:
        if (span or type(start_at) is not int or type(end_at) is not int or
                start_at >= end_at or start_at not in valid or end_at not in valid):
            raise ValueError("دو نوبت معتبر با ترتیب زمانی درست انتخاب کن. / Select two valid readings in chronological order.")
        valid={at:sample for at,sample in valid.items() if at<=end_at}
    points=list(valid.values())
    if not points:return dict(state="waiting",count=0,items=[],samples=[])
    last=points[-1]
    near=valid[start_at] if custom else points[-2] if len(points)>1 else None
    if span and near:
        target=last["at"]-span*3600
        # A partial history is shown as a shorter observation with its real dates.
        near=min(points[:-1], key=lambda x:abs(x["at"]-target))
        if abs(near["at"]-target)>min(3600,span*900) and points[0]["at"]<=target:near=None
    records=[x for x in points if x["at"]>=(near or last)["at"]]
    result=dict(state="waiting" if not near else "partial" if span and last["at"]-near["at"]<span*3600-min(120,span*60) else "ok",
                custom=custom,count=len(points),start=near["at"] if near else None,end=last["at"],span=span,
                duration=last["at"]-near["at"] if near else 0,current=observed(last),
                items=[],samples=[],n=len(last["points"]),failures=0)
    if not near:return result
    delta=growth_log.delta(last,near)
    result["matched"]=delta["n"]
    result["views"]=delta["views"]
    result["added"]=len(last["points"].keys()-near["points"].keys())
    result["absent"]=len(near["points"].keys()-last["points"].keys())
    for k in ("views","videos","subscribers"):
        result[k+"Delta"]=difference(observed(last).get(k),observed(near).get(k))
    result["failures"]=sum(near["at"]<x["at"]<=last["at"] and bool(x.get("errors",{}).get("releases")) for x in runs)
    result["longestGap"]=max(y["at"]-x["at"] for x,y in zip(records,records[1:]))
    for vid,dv in delta["values"].items():
        v=cache.get(vid,{})
        title=v["title"] if v.get("own") and v.get("cid")==cid else vid
        result["items"].append(dict(id=vid,title=title,delta=dv,views=last["points"][vid],before=near["points"][vid]))
    result["items"].sort(key=lambda x:(-x["delta"],-x["views"],x["id"]))
    common=set(delta["values"])
    for row in records[1:-1]:
        common.intersection_update(row["points"])
    corrected={vid for x,y in zip(records,records[1:]) for vid in common
               if y["points"][vid] < x["points"][vid]}
    clean=common-corrected
    result["continuity"]=dict(readings=len(records),continuous=len(common),
        missing=delta["n"]-len(common),revised=len(corrected),stable=len(clean),
        views=sum(delta["values"][vid] for vid in clean) if clean else None)
    # Partition matched IDs once. Missing rows take precedence and are never imputed.
    parts={"stable":clean,"revised":corrected,"missing":delta["values"].keys()-common}
    result["cohorts"]={key:dict(n=len(ids),net=sum(delta["values"][vid] for vid in ids) if ids else None)
                       for key,ids in parts.items()}
    for item in result["items"]:
        vid=item["id"]
        item["cohort"]=next(key for key,ids in parts.items() if vid in ids)
        if vid in corrected:
            drops=[(y["at"],x["points"][vid]-y["points"][vid]) for x,y in zip(records,records[1:])
                   if y["points"][vid]<x["points"][vid]]
            item["drops"]=dict(count=len(drops),amount=sum(v for _,v in drops),last=drops[-1][0])
    result["series"]=counter_path(runs,records,clean,common)
    result["reconcile"]=reconcile(records,common,result["series"])
    result["counters"]={k:counter_summary(result["series"],k) for k in ("subscribers","views","continuous","stable")}
    result["trend"]=monitor_trend.change_readings(runs,points,result)
    # Keep only adjacent deltas. A missing video is never counted as a zero or a new view.
    for index,(x,y) in enumerate(zip(records,records[1:]),start=1):
        gap=result["series"][index]["breakBefore"]
        z=growth_log.delta(y,x)
        result["samples"].append(dict(at=y["at"],start=x["at"],matched=z["n"],gap=gap,
            views=None if gap else z["views"],subscribers=None if gap else difference(
                observed(y).get("subscribers"),observed(x).get("subscribers"))))
    return result


def movement_grid(runs,now,comparison,offset=0):
    """Newest page first. Keep each page chronological and never bridge a break."""
    series=comparison.get("series",[])
    count=len(series)-1
    page=8
    if type(offset) is not int or not 0<=offset<count or offset%page:
        raise ValueError("بازهٔ نقشه معتبر نیست. / Invalid grid page.")
    stop=count-offset
    start=max(0,stop-page)
    valid=readings(runs,now)
    rows=[dict(id=v["id"],values=[]) for v in comparison["items"]]
    columns=[]
    failed={x["at"] for x in runs if x.get("errors",{}).get("releases")}
    for i in range(start,stop):
        a,b=series[i:i+2]
        left,right=valid[a["at"]]["points"],valid[b["at"]]["points"]
        blocked="failed" if a["at"] in failed else b["breakBefore"]
        changes=[]
        for row in rows:
            key=row["id"]
            value=None if blocked else difference(right.get(key),left.get(key))
            row["values"].append(value)
            if value is not None:changes.append(value)
        columns.append(dict(start=a["at"],end=b["at"],gap=blocked,matched=len(changes),
                            net=sum(changes) if changes else None,declines=sum(x<0 for x in changes)))
    return dict(columns=columns,rows=rows,offset=offset,total=count,
                older=offset+page if start else None,newer=offset-page if offset else None)


def video_trace(runs,now,comparison,vid):
    """Show direct observations. Never bridge an absent counter or failed release read."""
    item = next((v for v in comparison["items"] if v["id"]==vid),None)
    if not item:
        raise ValueError("ویدیو در دو سر این بازه ثبت نشده. / Video missing from one or both readings.")
    start,end=comparison["start"],comparison["end"]
    valid=readings(runs,now)
    stamps={x["at"] for x in runs if start<=x["at"]<=end and
            (x.get("points") or "releases" in x.get("stages",[]) or x.get("errors",{}).get("releases"))}
    failures={x["at"] for x in runs if x.get("errors",{}).get("releases")}
    points=[]
    for at in sorted(stamps):
        v=valid.get(at,{}).get("points",{}).get(vid)
        prev=points[-1] if points else {}
        seconds=at-prev["at"] if prev else None
        gain=difference(v,prev.get("views"))
        if at in failures or prev.get("state")=="failed":gain=None
        state=("failed" if at in failures else "missing" if v is None else
               "first" if not prev else "resumed" if gain is None else
               "revised" if gain<0 else "flat" if gain==0 else "gain")
        rate=round(3600*gain/seconds,2) if gain is not None and gain>=0 and 600<=seconds<=21600 else None
        points.append(dict(at=at,views=v,state=state,delta=gain,seconds=seconds,rate=rate))
    fastest=max((i for i,x in enumerate(points) if x["rate"] and x["rate"]>0),
                key=lambda i:points[i]["delta"]/points[i]["seconds"],default=None)
    return dict(id=vid,title=item["title"],before=item["before"],after=item["views"],delta=item["delta"],
                points=points,fastest=fastest,
                revisions=sum(x["state"]=="revised" for x in points),
                gaps=sum(x["state"] in ("missing","failed") for x in points))


def report(p,d):
    if d.get("online"):raise ValueError("Offline only")
    span=d.get("span",0)
    if type(span) is not int or span not in (0,1,6,24,168):raise ValueError("Invalid span")
    if p["slug"]=="demo" or not p.get("channel_id"):return dict(empty=True)
    data=pulse.book(p)
    rt=data["runtime"]
    now=int(time.time())
    runs,quality=receipt_review.project(p,growth_log.path(p),now)
    m=growth_log.summary(p,data,now,(runs,quality))
    comparison=interval(runs,span,now,evidence.book(p)["items"],p["channel_id"],
                        d.get("start_at"),d.get("end_at"))
    if d.get("grid") is True:
        comparison["grid"]=movement_grid(runs,now,comparison,d.get("offset",0))
    if d.get("video") is not None:
        comparison["trace"]=video_trace(runs,now,comparison,d["video"])
    available=readings(runs,now)
    stages=sorted((x for x in runs if rt.get("started",0)<=x["at"]<=now),key=lambda x:x["at"])
    return dict(quality=quality,zone=m["zone"],status=m["status"],version=m["version"],beat=m["beat"],at=now,
                next=m["next"],last=m["last"],analytics=m["analytics"],interval=data["schedule"]["minutes"],
                quota=m["quota"],today=m["today"],total=m["total"],errors=m["errors"],
                since=rt.get("started"),recent=m["runs"][:20],sessionRuns=len(stages),
                readings=list(available),comparison=comparison,
                first=stages[0]["at"] if stages else None,
                lastSuccess=max((x["at"] for x in stages if x["at"] in available),default=None))
