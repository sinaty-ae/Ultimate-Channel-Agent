"""Temporary, same-period comparisons. No assignment or title leaves this request."""
from collections import defaultdict
from statistics import median
import re
import time
from . import base,evidence,milestones,growth,metrics,performance,report_sources,revisions,duration_peers

MIN=performance.MIN_PEERS
VIEWS=performance.MIN_VIEWS


def first_day(eligible,history,fmt,published=None,now=None):
    # No approximate milestones, foreign profiles, duplicated IDs or conflicting samples.
    found=defaultdict(lambda:defaultdict(set))
    now=time.time() if now is None else now
    published=published or {}
    for w in history:
        if w["source"] not in ("api","studio","csv"):continue
        items,_=report_sources.index(w["items"])
        for vid,v in items.items():
            n=report_sources.number(v,"first24")
            if vid in eligible and v["format"]==fmt and n is not None:
                point=dict(source=w["source"],views=n,seconds=86400,approximate=False)
                if milestones.exact(point,published.get(vid),24,now):
                    found[w["source"]][vid].add(n)
    pools={source:{k:next(iter(v)) for k,v in rows.items() if len(v)==1} for source,rows in found.items()}
    source=max(("studio","api","csv"),key=lambda k:len(pools.get(k,{})))
    pool=pools.get(source,{})
    return source if pool else None,pool


def attributed_net(item):
    gained=report_sources.number(item,"gained")
    lost=report_sources.number(item,"lost")
    net=report_sources.number(item,"net")
    if item.get("net") is not None and net is None:return None
    if gained is not None and lost is not None:
        return gained-lost if net is None or net==gained-lost else None
    # Keep an explicit net when the export lacks a breakdown. Never infer gains.
    if net is None or (gained is not None and net>gained) or (lost is not None and net<-lost):return None
    return net


def group(items,metric):
    n=len(items)
    views=sum(v["views"] for v in items)
    def full_total(field):
        values=[x[field] for x in items if x[field] is not None]
        return sum(values) if n and len(values)==n else None
    earned,lost=full_total("gained"),full_total("lost")
    day=sorted(x["first24"] for x in items if x["first24"] is not None)
    durations=[x["seconds"] for x in items if x["seconds"]]
    net=[attributed_net(x) for x in items]
    result=dict(n=n,views=views,gained=earned,lost=lost,net=sum(net) if n and None not in net else None,
                known=sum(x["gained"] is not None for x in items),measured=len(day),
                seconds=median(durations) if len(durations)==n and n else None,
                largest=round(max(x["views"] for x in items)*100/views,1) if views else None)
    # Sensitivity is descriptive. Keep at least three eligible readings in each remaining group.
    if metric=="rate":
        if n<MIN or earned is None or views<VIEWS:return dict(value=None,range=None,**result)
        ratio=1000*earned/views
        if n<=MIN or any(views-v["views"]<VIEWS for v in items):return dict(value=ratio,range=None,**result)
        rest=[1000*(earned-v["gained"])/(views-v["views"]) for v in items]
        return dict(value=ratio,range=[min(rest),max(rest)],**result)
    if len(day)<MIN:return dict(value=None,range=None,**result)
    span=[median(day[:-1]),median(day[1:])] if len(day)>MIN else None
    return dict(value=median(day),range=span,**result)


def compare(a,b,metric):
    left=group(a,metric)
    right=group(b,metric)
    x,y=left["value"],right["value"]
    state="small"
    if x is not None and y is not None:
        if round(x,2)==round(y,2):state="tie"
        elif not left["range"] or not right["range"]:state="limited"
        else:
            lead,other=(left,right) if x>y else (right,left)
            # Omit one observation once, never both sides at the same time.
            still=(round(lead["range"][0],2)>round(other["value"],2) and
                   round(lead["value"],2)>round(other["range"][1],2))
            state="same" if still else "sensitive"
    return dict(a=left,b=right,state=state)


def by_duration(a,b):
    """Match from the shortest eligible videos. Never choose by views or subscribers.

    With a fixed maximum length ratio, the shortest available pair can be used
    in a maximum-cardinality matching. If either video is too short it cannot
    match any remaining video from the other side. Break ties by ID.
    """
    def ordered(seq):
        return sorted((v for v in seq if v["seconds"]),key=lambda v:(v["seconds"],v["id"]))
    left,right=ordered(a),ordered(b)
    pairs=[]
    i=j=0
    while i<len(left) and j<len(right):
        x,y=left[i],right[j]
        if x["seconds"]*1.25<y["seconds"]:i+=1
        elif y["seconds"]*1.25<x["seconds"]:j+=1
        else:
            pairs.append((x,y))
            i+=1
            j+=1
    return pairs


def closest(a,b,ordered):
    """Maximize the number of pairs, then minimize total seconds apart.

    Sorted pairs can be uncrossed without increasing distance or breaking a
    length ratio constraint. Keep only the previous row of DP scores and a
    single byte per decision. On large catalogs show the linear matching.
    """
    if not ordered or len(a)*len(b)>250000:return None
    def seq(items):
        return sorted((v for v in items if v["seconds"]),key=lambda v:(v["seconds"],v["id"]))
    left,right=seq(a),seq(b)
    prev=[(0,0)]*(len(right)+1)
    trace=[]
    for x in left:
        row=[(0,0)]
        moves=bytearray(len(right))
        for j,y in enumerate(right):
            best=prev[j+1]
            if row[-1]>best:best=row[-1];moves[j]=1
            u,v=x["seconds"],y["seconds"]
            if max(u,v)<=1.25*min(u,v):
                n,cost=prev[j]
                match=(n+1,cost-abs(u-v))
                if match>best:best=match;moves[j]=2
            row.append(best)
        trace.append(moves)
        prev=row
    result=[]
    i,j=len(left),len(right)
    while i and j:
        move=trace[i-1][j-1]
        if move==2:result.append((left[i-1],right[j-1]))
        if move!=0:j-=1
        if move!=1:i-=1
    return list(reversed(result))


def paired_score(pairs):
    sides=([a for a,_ in pairs],[b for _,b in pairs])
    return [group(side,"rate")["value"] for side in sides]


def review(p,d):
    cid=p.get("channel_id")
    if not cid or p["slug"]=="demo" or d.get("channel_id")!=cid or d.get("online"):
        raise ValueError("فقط آرشیو همین کانال. / Local channel only.")
    history=[w for w in metrics.history(p) if w.get("channel_id")==cid and w["source"] in ("api","studio","csv")]
    selected=next((w for w in history if revisions.key(w)==d.get("window")),None)
    if not selected or d.get("expected")!=revisions.fingerprint(selected):
        raise ValueError("گزارش تغییر کرده است. نمای کلی را دوباره باز کن. / Reload this saved report.")
    valid,counts=report_sources.index(selected["items"])
    formats=[k for k in ("short","long","live") if any(v["format"]==k for v in valid.values())]
    fmt=d.get("format") or (formats[0] if formats else "short")
    if fmt not in ("short","long","live"):raise ValueError("Unknown format")
    choose=d.get("preset") or "auto"
    floor=d.get("floor",0)
    matched=d.get("matched",False)
    if type(matched) is not bool:raise ValueError("Invalid pairing option")
    if choose not in ("auto","story","question","manual") or type(floor) is not int or floor not in (0,VIEWS):
        raise ValueError("Invalid group settings")
    available={k:v for k,v in valid.items() if v["format"]==fmt}
    published={}
    for k,item in available.items():
        local=base.local_time(item.get("published"),p["zone"])
        if local:
            try:published[k]=local.timestamp()
            except (OSError,ValueError,OverflowError):pass
    for k,v in evidence.book(p)["items"].items():
        if k in available and v.get("own") and v.get("cid")==cid and milestones.timestamp(v.get("published")):
            published[k]=v["published"]
    source,day=first_day(available,history,fmt,published)
    basis=revisions.fingerprint([fmt,source,day])
    if d.get("basis") and d["basis"]!=basis:
        raise ValueError("آمار روز اول تغییر کرده است. مقایسه را دوباره باز کن. / First-day data changed. Reopen this comparison.")
    styles={k:growth.style(v["title"]) for k,v in available.items()}
    tags={k:style in ("story","psych") for k,style in styles.items()}
    if choose=="auto":
        n=sum(tags.values())
        choose="story" if MIN<=n<=len(tags)-MIN else "question"
    edits=d.get("assign",{})
    if not isinstance(edits,dict) or any(k not in available or v not in ("a","b","out") for k,v in edits.items()):
        raise ValueError("گروه‌های این قالب را دوباره بررسی کن. / Recheck the video groups.")
    rows=[]
    for k,item in available.items():
        match=tags[k] if choose=="story" else bool(re.search(r"[?؟]",item["title"].split("#",1)[0]))
        suggested="out" if choose=="manual" else "a" if match else "b"
        views=report_sources.number(item,"views")
        rows.append(dict(id=k,title=item["title"],views=views,first24=day.get(k),style=styles[k],net=item.get("net"),
                         gained=report_sources.number(item,"gained"),lost=report_sources.number(item,"lost"),
                         seconds=duration_peers.seconds(item,"duration"),group=edits.get(k,suggested),
                         suggested=suggested,eligible=views is not None and views>=max(1,floor)))
    rows.sort(key=lambda v:(-(v["views"] or 0),v["id"]))
    a,b=([r for r in rows if r["eligible"] and r["group"]==g] for g in ("a","b"))
    pairs=by_duration(a,b)
    nearest=closest(a,b,pairs) if matched else None
    alternate=paired_score(pairs) if nearest and nearest!=pairs else None
    if nearest:pairs=nearest
    daily_a,daily_b=a,b
    unmatched=len(a)+len(b)-2*len(pairs)
    if matched:
        a,b=[v for v,_ in pairs],[v for _,v in pairs]
        # Day-one reach is only compared on pairs where both readings exist.
        complete=[(x,y) for x,y in pairs if x["first24"] is not None and y["first24"] is not None]
        daily_a,daily_b=[x for x,_ in complete],[y for _,y in complete]
    day=compare(daily_a,daily_b,"day")
    for key,all_rows in (("a",a),("b",b)):day[key]["n"]=len(all_rows)
    return dict(rows=rows,basis=basis,matched=matched,closest=bool(nearest),alternative=alternate,unmatched=unmatched,pairs=[(x["id"],y["id"]) for x,y in pairs],minimum=MIN,threshold=VIEWS,formats=formats,format=fmt,preset=choose,floor=floor,
                start=selected["start"],end=selected["end"],source=selected["source"],firstSource=source,
                discarded=counts["duplicate"]+counts["unkeyed"],omitted=len(rows)-len(a)-len(b),
                day=day,rate=compare(a,b,"rate"))
