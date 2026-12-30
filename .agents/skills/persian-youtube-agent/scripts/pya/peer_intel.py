"""Private per-profile channel history and evidence. No network or background writes."""
from collections import Counter
from statistics import median
from math import log10
from . import peer_review as review, intent, discovery, peer_lab, VERSION

DAY=86400
WEIGHTS=dict(topic=25,language=20,regularity=15,views=15,growth=15,education=10)


def pct(a,b):
    return round(100*a/b) if b else None


def records(s, cid):
    """Use dated public samples only. Keep metadata from the same observation."""
    rows=[]
    item=s.get("explore",{}).get(cid,{})
    if item:rows.append((item["candidate"],item["proof"]))
    if cid in s.get("reviews",{}):
        candidate=next((x for x in s["candidates"] if x["id"]==cid),{})
        rows.append((candidate,s["reviews"][cid]))
    w=s["watched"].get(cid)
    if w and w.get("at"):rows.append((w,dict(at=w["at"],rows=w.get("items",[]))))
    return [(c,z) for c,z in rows if z.get("at") and not z.get("error")]


def changes(s,ids):
    """Historical observations are immutable. Never back-date a current interpretation."""
    out={cid:list(s.get("peer_journal",{}).get(cid,{}).get("events",[])) for cid in ids}
    def add(cid,event):
        if cid in out and event not in out[cid]:out[cid].append(event)
    for h in discovery.history(s):
        steps={v["id"]:v["term"] for v in h.get("steps",[])}
        for x in h.get("outcomes",[])+h.get("rejected",[]):
            cid=x["id"]
            if cid not in out:continue
            keys=x.get("steps") or [r["step"] for r in x.get("routes",[])]
            terms=[steps[k] for k in keys if k in steps]
            if not terms and not steps:terms=list(h.get("queries",{}).values())
            add(cid,dict(at=h["at"],type="search",version=h["version"],run=h["run"],
                         group=x.get("group","filtered"),terms=terms,reasons=x.get("reasons",[x["reason"]] if x.get("reason") else [])))
        for cid in h.get("reviewed",[]):
            if cid in out and not any(ev.get("run")==h["run"] for ev in out[cid]):
                add(cid,dict(at=h["at"],type="seen",version=h["version"],run=h["run"],terms=list(h.get("queries",{}).values())))
    for r in s.get("rescue_log",[]):
        add(r["id"],dict(at=r["at"],type="recheck",run=r["run"],group=r["group"],reasons=r["reasons"]))
    for cid in out:
        for c,z in records(s,cid):
            if not any(t["at"]==z["at"] for t in out[cid]):
                add(cid,dict(at=z["at"],type="sample",terms=[c["query"]] if c.get("query") else []))
        out[cid].sort(key=lambda x:x["at"])
    return out


def series(s,cid):
    book=s.get("peer_journal",{}).get(cid,{})
    points={x[0]:x for x in book.get("points",[])}
    for c,z in records(s,cid):
        for row in c.get("history",[]):
            if len(row)>=3:points[row[0]]=row[:3]
        if c.get("views") is not None or c.get("subs") is not None:
            points[z["at"]]=[z["at"],c.get("views"),c.get("subs")]
    return [points[t] for t in sorted(points)]


def remember(s,now,board=None,decision=None):
    """Called only as part of an existing local save, never by viewing the radar."""
    log=s.setdefault("peer_journal",{})
    peers={c["id"]:c for c in (board or {}).get("peers",[])}
    ids=set(s.get("explore",{}))|set(s["watched"])|set(s.get("reviews",{}))|set(peers)
    for h in discovery.history(s):
        for item in h.get("rejected",[]):
            ids.add(item["id"])
            if item.get("name"):log.setdefault(item["id"],{})["name"]=item["name"]
    ids-=set(s.get("hidden",[]))
    events=changes(s,ids)
    for cid in ids:
        row=log.setdefault(cid,{})
        points=series(s,cid)
        c=peers.get(cid)
        if c:
            row["name"]=c["name"]
            state=dict(type="analysis",version=VERSION,group=c["autoGroup"],reasons=c["reasons"])
            if row.get("last")!=state:
                events[cid].append(dict(state,at=now))
                row["last"]=state
        if decision and decision.get("peer")==cid:
            events[cid].append(dict(at=now,type="manual",group=decision["choice"]))
        if events[cid]:
            row["first"]=min(row.get("first",now),events[cid][0]["at"])
        row.update(events=events[cid][-48:],points=[point for point in points if now-point[0]<30*86400][-721:])
    # Keep historical entries through ordinary pruning but never restore hidden profiles.
    for cid in s["hidden"]:log.pop(cid,None)
    if len(log)>800:
        for k in sorted(log,key=lambda k:(k in ids,log[k].get("first",0)))[:len(log)-800]:
            log.pop(k)


def movement(points,now):
    def delta(index):
        clean=[(r[0],r[index]) for r in points if type(r[index])==int and r[index]>=0 and r[0]<=now]
        if not clean or now-clean[-1][0]>review.FRESH:return None
        end,last=clean[-1]
        earlier=next(((t,n) for t,n in clean if DAY<=end-t<=30*DAY),None)
        if not earlier:return None
        t,n=earlier
        return dict(start=t,end=end,delta=last-n,base=n,rate=round((last-n)*100/n,2) if n else None)
    return dict(subs=delta(2),views=delta(1))


def activity(rows,ids,now,total,at):
    # Publication windows refer to the sample time. Missing intervals stay unknown.
    videos={v["id"]:v for v in rows if v.get("id") and 0<v.get("published",0)<=at}
    youngest=sorted(videos.values(),key=lambda x:-x["published"])
    full=bool(videos and type(total)==int and total==len(videos))
    age=max((at-v["published"] for v in youngest),default=0)
    fresh=bool(at and 0<=now-at<review.FRESH)
    def window(i):
        group=[v for v in youngest if i*30*DAY<=at-v["published"]<(i+1)*30*DAY]
        subset=[v for v in group if v["id"] in ids]
        views=[v["views"] for v in subset if type(v.get("views"))==int and v["views"]>=0]
        return dict(total=len(group),matched=len(subset),share=pct(len(subset),len(group)),
                    typical=median(views) if views else None,views=len(views),
                    complete=bool(fresh and (full or age>=(i+1)*30*DAY)))
    months=[window(i) for i in range(3)]
    a,b,c=months
    shift="insufficient"
    signals=[]
    if a["complete"] and b["complete"]:
        if a["matched"]>=3 and a["matched"]>=max(b["matched"]+2,b["matched"]*1.5):
            signals.append("pace")
        if min(a["total"],b["total"])>=3:
            delta=a["share"]-b["share"]
            if b["share"]>=50 and a["share"]<=15:shift="away"
            elif delta>=25 and a["matched"]>=2:shift="toward"
            elif delta<=-25:shift="decline"
            elif min(a["share"],b["share"])>=35:shift="steady"
            else:shift="mixed"
        if b["matched"]==0 and a["matched"]>=2 and c["complete"] and c["matched"]>=2:
            shift="return"
        if shift in ("toward","return"):signals.append("focus")
        # A newer group already ahead of older videos. Never infer view velocity from it.
        if min(a["views"],b["views"])>=3 and b["typical"]>0 and a["typical"]>=1.5*b["typical"]:
            signals.append("reach")
    return dict(periods=months,shift=shift,signals=signals,fresh=fresh)


def strength(c,growth):
    """Available-weight mean. Missing metrics reduce confidence, never count as zero."""
    n=c["matches"]
    sub=growth.get("subs")
    rate=None
    if sub and sub["rate"] is not None:
        days=(sub["end"]-sub["start"])/DAY
        rate=round(min(100,max(0,sub["rate"]/days*100)))
    factors=dict(topic=c.get("share") if c["active"] else None,
                 language=(100 if c["same"] else 0) if c.get("lang") in ("fa","en") else None,
                 regularity=round(min(1,c["weeks"]/8)*100) if n else None,
                 views=round(min(1,log10(1+c["typical"])/4)*100) if c.get("typical") is not None and c["viewSamples"]>=3 else None,
                 growth=rate,education=pct(c["teaching"],n))
    available=sum(WEIGHTS[k] for k,v in factors.items() if v is not None)
    value=round(sum(WEIGHTS[k]*v for k,v in factors.items() if v is not None)/available) if available>=55 and n>=2 else None
    certainty="low" if n<5 or available<70 else "high" if n>=10 and available>=95 else "medium"
    return dict(value=value,coverage=available,confidence=certainty,factors=factors)

def watched_profile(c,w,ctx,now):
    from . import radar
    rows=w.get("items",[])
    active=[dict(v,**intent.evidence(v,ctx["poker"])) for v in rows
            if v.get("id") and 0<=now-v["published"]<review.WINDOW and not v.get("live")]
    related=[v for v in active if radar.matches_topic(ctx,v)]
    lang=("fa" if sum(review.persian_title(v["title"]) for v in active)*2>=len(active) else "en") if active else None
    stats=review.priority(None,related,now)
    c.update(stats,lang=lang,same=lang==ctx["lang"],matches=len(related),active=len(active),
             teaching=sum(x["kind"]=="lesson"for x in related),share=pct(len(related),len(active)),
             reasons=["watch"],matchIds=[x["id"] for x in related],mix=dict(Counter(x["kind"]for x in active)))


def build(p,s,board,now):
    ctx=review.context(p,s)
    peers={c["id"]:c for c in board["peers"]}
    info={cid:dict(x) for cid,x in peers.items()}
    for cid,w in s["watched"].items():
        if not w.get("at") or w.get("error") or (ctx["block"] and (w.get("operator") or discovery.operator_name(w["name"]))):continue
        row=dict(id=cid,name=w["name"],group="watch",autoGroup="watch",checked=w["at"])
        watched_profile(row,w,ctx,now)
        info[cid]=row
    for res in s.get("rescue_log",[]):
        cid=res["id"]
        if cid not in info and cid in s.get("explore",{}):
            info[cid]=dict(id=cid,name=res["name"],group=res["group"],reasons=res["reasons"])
    for cid,entry in s.get("explore",{}).items():
        if cid not in info:
            outcome=discovery.audit(s,[],[cid])[0]
            info[cid]=dict(outcome)
    # Keep a lightweight file for named early exclusions too. No fabricated upload data.
    for h in discovery.history(s):
        for x in h.get("outcomes",[])+h.get("rejected",[]):
            cid=x["id"]
            if cid in info or not x.get("name"):continue
            rejected=x.get("reason") or x.get("group")=="filtered"
            info[cid]=dict(id=cid,name=x["name"],group="filtered" if rejected else "past",
                           reasons=[x["reason"]] if x.get("reason") else x.get("reasons",["expired"]) if rejected else ["expired"])
    for c in s["candidates"]:
        cid=c["id"]
        if cid not in info and cid not in s["watched"]:
            proof=s.get("reviews",{}).get(cid,{})
            reason="blocked" if ctx["block"] and (proof.get("operator") or discovery.operator_name(c["name"])) else (
                "unavailable" if not proof or proof.get("error") else "noMatch")
            info[cid]=dict(id=cid,name=c["name"],group="filtered",reasons=[reason])
    for cid,h in s.get("peer_journal",{}).items():
        if h.get("name") and cid not in info:
            info[cid]=dict(id=cid,name=h["name"],group="past",reasons=["expired"])
    for cid in set(s["hidden"])|{p["channel_id"]}:info.pop(cid,None)
    logs=changes(s,info)
    cards=[]
    for cid,c in info.items():
        events=logs[cid]
        samples=records(s,cid)
        meta,z=max(samples,key=lambda r:r[1]["at"],default=({},{}))
        at=z.get("at",0)
        data={v["id"]:v for v in z.get("rows",[]) if v.get("id") and 0<v.get("published",0)<=at and not v.get("live")}
        points=series(s,cid)
        growth=movement(points,now)
        ids=set(c.get("matchIds",[]))
        if not c.get("checked") and data:
            from .radar import matches_topic
            ids={v["id"] for v in data.values() if matches_topic(ctx,dict(v,**intent.evidence(v,ctx["poker"])))}
        act=activity(list(data.values()),ids,now,meta.get("videos"),at)
        score=strength(c,growth) if c.get("matches") and act["fresh"] else None
        if growth["subs"] and growth["subs"]["delta"]>0:act["signals"].append("subs")
        emerging=bool(act["fresh"] and c.get("matching30",0)>=2 and c.get("teaching",0) and
                      c.get("same") and c["group"] not in ("ignored","filtered") and len(act["signals"])>=2
                      and ("subs" in act["signals"] or "reach" in act["signals"]))
        clips=sorted(data.values(),key=lambda v:(v["id"] not in ids,-(v.get("views") or 0),-v["published"]))[:3]
        if not clips:clips=c.get("examples",[])[:3]
        first=s.get("peer_journal",{}).get(cid,{}).get("first")
        terms=list(dict.fromkeys(t for x in events for t in x.get("terms",[])))
        old=[x["group"] for x in events if x.get("group") and x["type"]!="manual"]
        cards.append(dict(id=cid,name=c["name"],group=c["group"],auto=c.get("autoGroup",c["group"]),
             reasons=c["reasons"],lang=c.get("lang"),first=min(([first] if first else [])+[x["at"]for x in events],default=None),
             checked=at,subs=meta.get("subs"),views=meta.get("views"),videos=meta.get("videos"),
             score=score,growth=growth,activity=act,emerging=emerging,events=events,terms=terms,points=points,
             changed=bool(old and c["group"] not in ("past","watch") and len(set(old+[c.get("autoGroup",c["group"])]))>1),
             mix=c.get("mix",{}),matches=c.get("matches"),teaching=c.get("teaching"),recent=c.get("matching30"),
             feedback=c.get("feedback","auto"),editable=cid in peers,learned=c.get("learned"),
             refreshable=cid not in s["watched"] and cid in s.get("explore",{}) and not s["explore"][cid].get("blocked") and s["explore"][cid]["proof"]["at"]==at,
             clips=[dict(id=v["id"],title=v["title"],published=v.get("published"),views=v.get("views"),related=v["id"] in ids) for v in clips]))
    own=s.get("own",{})
    return dict(cards=cards,weights=WEIGHTS,lab=peer_lab.report(p),
                own=dict(name=p["name"],at=own.get("at"),subs=own.get("subs"),views=own.get("views"),videos=own.get("videos"),
                         growth=movement(own.get("history",[]),now)))


def refresh_sample(p,s,d,now,previous):
    """Update an existing discovery by ID only. No search, watch or auto-scheduling."""
    from . import rivals, precision, discovery_health
    cid=d.get("peer")
    if (d.get("online") is not True or not isinstance(cid,str) or not rivals.CID.fullmatch(cid)
        or cid==s["channel_id"] or cid not in s.get("explore",{}) or cid in s["watched"]
        or cid in s["hidden"] or s["explore"][cid].get("blocked")):
        raise ValueError("این پرونده قابل بازخوانی نیست. / Profile cannot be refreshed.")
    current=s["explore"][cid]
    if current["proof"]["at"]!=d.get("observed"):raise ValueError("Reload the saved profile first.")
    remember(s,now,previous)
    candidate=dict(current["candidate"])
    scratch=dict(watched={},hidden=[],candidates=[candidate],queries=s["queries"],
                 uploads=s.get("uploads",{}),channel_id=p["channel_id"])
    read,_=rivals.get_reader(p)
    def get(endpoint,**params):
        if endpoint not in ("channels","playlistItems","videos"):raise ValueError("Invalid public read")
        return read(endpoint,**params)
    rating=rivals.review_candidates(p,scratch,get,now)[cid]
    proof=scratch["reviews"][cid]
    if proof.get("error"):raise ValueError("نمونهٔ قبلی حفظ شد. / No new public sample. Previous data kept.")
    strict=current.get("strict",False)
    blocked=rating["status"]=="blocked" or (review.context(p,s)["block"] and discovery_health.blocked(candidate["name"]))
    # The refreshed evidence is not the sample used by the original discovery receipt.
    s["explore"][cid]=dict(candidate=candidate,proof=proof,strict=strict,blocked=blocked,
        languageRejected=bool(strict and not precision.sample_language(proof,now)["passed"]),
        refreshed=True,originalRun=current.get("originalRun") or current.get("run"))


def personalize(peers,s,ctx):
    """Learn title cues from separate reviewed channels, without changing eligibility."""
    from . import base,precision
    feedback=s.get("peer_feedback",{})
    if len(feedback)<2:return peers
    stop=precision.GENERIC|ctx["terms"]|{"پوکر","poker","پوکرباز","تگزاس","holdem","آموزش","فارسی","pokerstars"}
    def features(cid):
        item=max(records(s,cid),key=lambda p:p[1]["at"],default=({},{}))[1]
        cues=Counter(w for r in item.get("rows",[]) for w in set(base.words(precision.clean(r["title"])))-stop
                     if len(w)>=3 and not w.isnumeric())
        return {k for k,v in cues.items() if v>=2}
    votes={}
    for cid,d in feedback.items():
        if cid in s.get("hidden",[]) or d["choice"] not in ("ignored","direct"):continue
        for word in features(cid):
            votes.setdefault(word,{})[cid]=1 if d["choice"]=="direct" else -1
    common={k:v for k,v in votes.items() if abs(sum(v.values()))>=2}
    if not common:return peers
    for c in peers:
        if c["feedback"]!="auto":continue
        match=sorted(set(common)&features(c["id"]))
        unique={k:v for word in match for k,v in common[word].items()}
        net=sum(unique.values())
        if abs(net)>=2:
            c["learned"]=dict(words=match[:4],sources=len(unique),delta=max(-8,min(8,3*net)))
    # Keep the existing order between categories. Scores and benchmark labels stay independent.
    order=list(dict.fromkeys(c["group"] for c in peers))
    return sorted(peers,key=lambda c:(order.index(c["group"]),-((c["score"] or 0)+c.get("learned",{}).get("delta",0))))
