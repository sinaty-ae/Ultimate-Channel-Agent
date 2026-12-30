"""Descriptive comparison of two uploads at one age, with a shared peer baseline."""
from statistics import median
from . import archive_search,performance,sources


def intro(doc,cid,video=None):
    if not cid or doc.get("cid")!=cid or not doc.get("caption"):return None
    lines=archive_search.index_lines(doc["caption"])
    if not lines or any(x[0] is None for x in lines) or lines[0][0]>5:return None
    cues=[x for x in lines if x[0]<15]
    q=next((x for x in cues if "?" in x[1] or "؟" in x[1]),None)
    text=" ".join(x[1] for x in cues)
    snippet=dict(text=text[:420],clipped=len(text)>420,at=cues[0][0],question=q[0] if q else None)
    if video and doc["caption"].get("mode") and len(cues)<=80:
        snippet.update(proof=archive_search.proof(video,doc["caption"]["mode"],lines),end=len(cues))
    return snippet


def baseline(entries,omit,kind,age,source,reading):
    """Use one upload ID once. Keep the two choices outside the shared median."""
    excluded=dict(format=0,age=0,source=0)
    rows=[]
    for vid,v in entries.items():
        if vid in omit:continue
        point=reading(v)
        if v["format"]!=kind:
            excluded["format"]+=1
        elif v["milestones"][str(age)]["state"]!="exact" or not point or point["approx"]:
            excluded["age"]+=1
        elif point["source"]!=source:
            excluded["source"]+=1
        else:
            rows.append(dict(id=vid,title=v["title"],format=kind,views=point["views"]))
    rows.sort(key=lambda r:(r["views"],r["id"]))
    size=len(rows)
    mid=median(r["views"] for r in rows) if size>=performance.MIN_PEERS else None
    # When one sorted item is omitted, the middle index shifts by at most one.
    a,b=(size-2)//2,(size-1)//2
    for i,r in enumerate(rows):
        r["center"]=mid is not None and (size-1)//2<=i<=size//2
        if size>performance.MIN_PEERS:
            lo=rows[a+(i<=a)]["views"]
            hi=rows[b+(i<=b)]["views"]
            r["without"]=(lo+hi)/2
        else:
            r["without"]=None
    values=[v["without"] for v in rows if v["without"] is not None]
    return dict(rows=rows,excluded=excluded,median=mid,
                low=min(values,default=None),high=max(values,default=None))


def inspect(p,videos,d):
    excerpt=d.get("excerpt") is True
    if excerpt and (not p.get("channel_id") or d.get("channel_id")!=p["channel_id"]):
        raise ValueError("کانال تغییر کرده است. / Channel changed.")
    age=d.get("hours",24)
    if type(age) is not int or age not in performance.TARGETS:raise ValueError("Invalid checkpoint")
    a,b=d.get("left"),d.get("right")
    entries={v["id"]:v for v in videos}
    if not isinstance(a,str) or not isinstance(b,str) or a==b or a not in entries or b not in entries:
        raise ValueError("دو ویدیوی متفاوت از همین کانال را انتخاب کن. / Select two different uploads from this channel.")
    docs=sources.book(p)["items"] if p.get("channel_id") else {}
    def reading(v):
        return next((m for m in v["measures"] if m["hours"]==age),None)
    pair=[]
    for vid in (a,b):
        v=entries[vid]
        mark=reading(v)
        point={key:mark[key] for key in ("views","source","approx","seconds")} if mark else None
        pair.append(dict(id=vid,title=v["title"],format=v["format"],published=v.get("published"),
            status=v["milestones"][str(age)]["state"],sample=point,
            intro=intro(docs.get(vid,{}),p.get("channel_id"),v if excerpt else None)))
    x,y=pair
    kind=x["format"]
    matched=kind in ("short","long") and kind==y["format"]
    exact=all(v["status"]=="exact" and v["sample"] and not v["sample"]["approx"] for v in pair)
    reason=("format" if not matched else "age" if not exact else
            "source" if x["sample"]["source"]!=y["sample"]["source"] else "ok")
    proof=None
    diff=None
    if reason=="ok":
        diff=x["sample"]["views"]-y["sample"]["views"]
        proof=baseline(entries,{a,b},kind,age,x["sample"]["source"],reading)
    mid=proof["median"] if proof else None
    for v in pair:
        v["ratio"]=round(v["sample"]["views"]/mid,2) if mid and mid>0 else None
    # Keep period measures separate, even when both uploads have the same age checkpoint.
    one,two=entries[a].get("period"),entries[b].get("period")
    period=None
    if (matched and one and two and all(one.get(k) and one[k]==two.get(k) for k in ("source","start","end"))):
        period={k:one[k] for k in ("source","start","end")}
        period["rows"]=[dict(views=row.get("views"),gains=row.get("gains"),
                             per1k=row.get("per1k") if (row.get("views") or 0)>=100 else None)
                        for row in (one,two)]
    return dict(hours=age,pair=pair,reason=reason,delta=diff,peers=len(proof["rows"]) if proof else 0,
                median=mid,period=period,baseline=proof)
