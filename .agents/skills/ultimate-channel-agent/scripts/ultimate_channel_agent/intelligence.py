"""Directional signals and counterfactual checks on local, comparable observations."""
from collections import defaultdict
from copy import deepcopy
from datetime import date
from statistics import median
from . import decisions, metrics, strategy as st
from .evidence import DAY


def pace(samples,now):
    points=sorted({int(t):n for t,n in samples if isinstance(t,(int,float)) and
                   type(n) is int and n>=0 and 0<=now-t<=14*DAY}.items(),reverse=True)
    if not points or now-points[0][0]>2*DAY:return {}
    chosen=[points[0]]
    for t,n in points[1:]:
        gap=chosen[-1][0]-t
        if gap<3600:continue
        if gap>7*DAY or n>chosen[-1][1]:break
        chosen.append((t,n))
        if len(chosen)==3:break
    rates=[(b-d)*DAY/(a-c) for (a,b),(c,d) in zip(chosen,chosen[1:])]
    if not rates:return {}
    out=dict(speed=round(rates[0],2),at=chosen[0][0],span=chosen[0][0]-chosen[1][0])
    if len(rates)==2:
        out.update(previous=round(rates[1],2),change=round(rates[0]-rates[1],2))
    return out


def trends(peers,items,state,now,vocab):
    watched={v["id"]:v.get("samples",[]) for c in state.get("watched",{}).values() for v in c["items"]}
    groups=defaultdict(list)
    for v in peers:
        k=v["id"]
        samples=watched.get(k,[])+items.get(k,{}).get("samples",[])+[[v["at"],v["views"]]]
        speed=pace([x for x in samples if x[0]>=v["published"]],now)
        for key in v["topics"]:
            groups[key].append((v,speed))
    results=[]
    for key,rows in groups.items():
        by_channel=defaultdict(list)
        recent=older=0
        for v,r in rows:
            age=now-v["published"]
            if age<7*DAY:recent+=1
            elif age<14*DAY:older+=1
            if r:by_channel[v["cid"]].append(r)
        # One vote per channel, including when a channel uploads frequently.
        speeds=[median(r["speed"] for r in rs) for rs in by_channel.values()]
        changes=[median(r["change"] for r in rs if "change" in r) for rs in by_channel.values()
                 if any("change" in r for r in rs)]
        direction="thin"
        if len(changes)>=2:
            up=sum(d>1 for d in changes)
            down=sum(d< -1 for d in changes)
            direction=("emerging" if up>=2 and up>len(changes)/2 else
                       "fading" if down>=2 and down>len(changes)/2 else "steady")
            if recent>=4 and recent>older and direction!="emerging":direction="crowded"
        elif len(speeds)>=2:direction="observing"
        results.append(dict(key=key,name=vocab.get(key,(key,))[0],state=direction,videos=len(rows),recent=recent,
                            previous=older,channels=len({v["cid"] for v,_ in rows}),measured=len(speeds),
                            accelerating=len(changes),speed=round(median(speeds),1) if speeds else None,
                            change=round(median(changes),1) if changes else None,
                            proof=[dict(id=v["id"],title=v["title"],channel=v["channel"],**r) for v,r in rows]))
    return sorted(results,key=lambda x:(x["state"]!="emerging",-x["accelerating"],-x["measured"],-x["recent"],-x["channels"],x["key"]))


def scenario(p,report,ctx,*,removed=None,channel=None,window=None):
    peers=deepcopy([v for v in report["peers"] if v["id"]!=removed and v["cid"]!=channel])
    win=window or next((x for x in ctx["records"] if metrics.window_key(x)==report["window"]),{})
    own=st.own_rows(p,win)
    model=report["model"]
    if removed or channel:
        sub=decisions.prepare(p,ctx["records"],{},deepcopy(ctx["library"]),own,peers,
                              ctx["poker"],p["lang"],{"book":ctx["book"],"source":ctx})
        sub["titleMatches"]=ctx.setdefault("titleMatches",{})
        original={x["id"]:x for x in report["peers"]}
        for v in peers:
            v["format"]=original[v["id"]]["format"]
            v["signal"]=original[v["id"]]["signal"]
        st.benchmark(peers)
    else:
        # Only the owner's window changes. Reuse this exact peer snapshot.
        sub=ctx
        for v in own:v["deep"]=ctx["detail"].get(v["id"],{}).get("primary",[])
        if ctx["book"]["projects"]:
            launch=decisions.performance.checkpoints(p,win,ctx["records"])
            model=decisions.learn(decisions.outcomes(ctx["book"]["projects"],ctx["library"],launch),report["goal"])
            model["bias"]=report["model"].get("bias",0)
    st.benchmark(own)
    smaller=dict(ideas=st.ideas_for(p,sub["library"],own,peers,ctx["poker"],p["lang"]))
    decisions.audience_ideas(smaller,sub,p["lang"]=="fa")
    peers_by_id={v["id"]:v for v in peers}
    asks={a["key"]:a["direct"] for a in sub["needs"]["topics"] if a["direct"]["count"]}
    signals=decisions.own_signals(win)
    for x in smaller["ideas"]:
        decisions.score(x,sub,report["goal"],model,peers_by_id,signals,asks.get(x["key"]))
    return sorted(smaller["ideas"],key=lambda x:(-x["opportunity"],-x["certainty"],x["key"]))


def validate(p,r,ctx,now):
    peers={v["id"]:v for v in r["peers"]}
    windows=r["windows"]
    others=[]
    current=next((w for w in windows if w["key"]==r["window"]),None)
    def span(w):
        return date.fromisoformat(w["start"]),date.fromisoformat(w["end"])
    if current:
        start,end=span(current)
        for w in windows:
            if len(others)>=3:break
            a,b=span(w)
            if (start,end)==(a,b):continue
            overlap=max(0,(min(end,b)-max(start,a)).days+1)
            record=next(x for x in ctx["records"] if metrics.window_key(x)==w["key"])
            others.append((w["key"],overlap,scenario(p,r,ctx,window=record)))
    def rank(ideas,key):
        return next((i for i,x in enumerate(ideas,1) if x["key"]==key),None)
    results=[]
    cache={}
    channels={v["cid"]:v["channel"] for v in r["peers"]}
    omissions=[]
    if len(channels)>=2:
        for cid in sorted(channels):
            board=scenario(p,r,ctx,channel=cid)
            omissions.append((cid,channels[cid],{x["key"]:i for i,x in enumerate(board,1)}))
    for i,x in enumerate(r["ideas"][:5],1):
        proof=[peers[vid] for vid in x["videos"]]
        strongest=max(proof,key=lambda v:(v["ratio"] or 0,v["views"] or 0,v["id"]),default=None)
        test=None
        if strongest:
            vid=strongest["id"]
            if vid not in cache:cache[vid]=scenario(p,r,ctx,removed=vid)
            test=rank(cache[vid],x["key"])
        fresh=len({v["cid"] for v in proof if 0<=now-v["at"]<=7*DAY})
        verified=len({v["cid"] for v in proof if v["ratio"] is not None and not v["tentative"]})
        checks=[dict(window=key,overlap=overlap,rank=rank(ideas,x["key"])) for key,overlap,ideas in others]
        issues=[]
        if x["channels"]<2:issues.append("single")
        if fresh<2:issues.append("fresh")
        if verified<2:issues.append("format")
        if strongest and (not test or test-i>2):issues.append("fragile")
        if not any(w["overlap"]==0 for w in checks):issues.append("window")
        if any(not w["rank"] or abs(w["rank"]-i)>2 for w in checks):issues.append("shift")
        drops=[dict(id=cid,name=name,rank=ranks.get(x["key"])) for cid,name,ranks in omissions]
        retained=sum(1 for entry in drops if entry["rank"] and entry["rank"]<=5)
        if drops and retained<len(drops):issues.append("channel")
        results.append(dict(name=x["name"],key=x["key"],rank=i,after=test,removed=strongest and strongest["title"],
                            drops=drops,retained=retained,penalty=x["penalty"],repeat=x["repeat"],prior=x["prior"],
                            title=x["title"],opportunity=x["opportunity"],certainty=x["certainty"],support=x["support"],
                            channels=x["channels"],verified=verified,fresh=fresh,windows=checks,issues=issues))
    return results


def compare_visual(own,peers,items):
    results=[]
    for source,group in (("own",own),("peer",peers)):
        for fmt in st.FORMATS:
            rows=[(v,items.get(v["id"],{}).get("visual")) for v in group if v["format"]==fmt and v["ratio"] is not None]
            rows=[(v,z) for v,z in rows if z]
            for metric in ("contrast","clutter","faces","words"):
                # Cohorts are paired on channel, format, age band and metric.
                matched=defaultdict(lambda:[[],[]])
                for v,z in rows:
                    val=z.get(metric)
                    if val is None or v["ratio"]<.75:continue
                    k=(v["cid"],v["band"],v["metric"],tuple(z["languages"]) if metric=="words" else ())
                    matched[k][int(v["ratio"]>=1.25)].append(int(val>0)*100 if metric=="faces" else val)
                pairs=[pair for pair in matched.values() if all(pair)]
                typical,high=([n for pair in pairs for n in pair[j]] for j in (0,1))
                if min(len(typical),len(high))<3:continue
                center=lambda seq:round(sum(seq)/len(seq) if metric=="faces" else median(seq),1)
                results.append(dict(source=source,format=fmt,metric=metric,typical=center(typical),high=center(high),
                                    nTypical=len(typical),nHigh=len(high)))
    return results
