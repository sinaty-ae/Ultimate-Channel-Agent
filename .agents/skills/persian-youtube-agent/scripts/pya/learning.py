"""Local data quality, curriculum coverage and action-specific evidence."""
from collections import Counter
import re
from . import base, catalog, decisions, evidence, radar, revisions, sources, strategy as st

# Suggested checks for teaching poker. Never infer enrollment or a publication promise.
CHECKS={
    1:["kicker","counting outs","position","side pots","bluffing"],
    2:["hand ranges","starting hands","on the button","bet sizing","pot odds","equity","three betting","top pair","continuation bets"]
}


def refs_for(p,r,ctx,items):
    refs={}
    for v in r["videos"]:
        if v["format"]=="post" or not catalog.VID.fullmatch(v["id"]):continue
        row=items.get(v["id"],{})
        ok=row.get("cid")==v["cid"]
        refs[v["id"]]=dict(v,unavailable=bool(ok and row.get("unavailable")),
            public=bool(ok and row.get("published") and not row.get("unavailable")))
    return refs


def coverage(refs,ctx,items):
    own=[v for v in refs.values() if v["own"]]
    peers=[v for v in refs.values() if not v["own"]]
    def checked(v):
        vid=v["id"]
        return bool(v["comments"] or items.get(vid,{}).get("commentsAt") or
                    ctx["imports"]["items"].get(vid,{}).get("commentsAt"))
    eligible=[v for v in own if v["public"] and (items[v["id"]].get("commentCount") or checked(v))]
    def metric(group,pred):
        return dict(done=sum(bool(pred(v)) for v in group),total=len(group))
    return dict(cohort=revisions.fingerprint(sorted((k,v["cid"]) for k,v in refs.items())),
        formats=metric(peers,lambda v:v["format"] in st.FORMATS),
        text=metric(own,lambda v:v["speech"]),
        comments=metric(eligible,checked),
        metadata=metric(list(refs.values()),lambda v:v["public"]))


def edit(p,action,d):
    if not p.get("channel_id") or p["slug"]=="demo" or d.get("channel_id")!=p["channel_id"]:
        raise ValueError("Check channel")
    live=action=="learn_save" and d.get("kind")=="api"
    if live!=(d.get("online") is True) or (not live and d.get("online")):
        raise ValueError("تأیید خواندن لازم است. / Check read mode.")
    options={k:d[k] for k in ("window","goal","scope") if k in d}
    r,ctx,_=decisions.analyze(p,options,decisions.book(p))
    items=evidence.book(p)["items"]
    refs=refs_for(p,r,ctx,items)
    data=ctx["imports"]
    patch,ticket=sources.preview(p,refs,data,d)
    if action=="learn_preview":return ticket
    if d.get("key")!=ticket["key"]:raise ValueError("پیش‌نمایش تغییر کرده. / Preview changed.")
    result={}
    if live:
        vid=next(iter(patch))
        patch[vid]=sources.read_public(vid)
        result=dict(received=patch[vid]["received"],kept=len(patch[vid]["publicComments"]))
    sources.commit(p,refs,data,patch,d["kind"],r["scope"],coverage(refs,ctx,items))
    return dict(saved=len(patch),revision=data["revision"],**result)


def lesson_number(title,record):
    if record.get("season") and record.get("episode"):return record["season"],record["episode"]
    label=base.norm(title)
    s=re.search(r"(?:فصل|season|\bs)\s*(\d{1,3})",label)
    e=re.search(r"(?:قسمت|درس|episode|ep|e)\s*(\d{1,3})\b",label)
    return (int(s[1]) if s else None,int(e[1]) if e else None)


def proof(v,info,record,labels,manual):
    cap={} if manual else record.get("caption",{})
    lines=cap.get("lines",[])
    results=[]
    for key in sorted(set(info["primary"]+info["secondary"])):
        count=info["matches"].get(key,0)
        first=info["first"].get(key)
        point=lines[first] if first is not None and first<len(lines) else (None,None)
        level=("explained" if key in info["explained"] else "title" if key in info["title"]
               else "discussed" if key in info["primary"] else "mention")
        results.append(dict(key=key,name=labels[key][0],count=count,level=level,inTitle=key in info["title"],at=point[0],
                            quote=point[1][:155] if point[1] else None))
    order=["explained","title","discussed","mention"]
    results.sort(key=lambda x:(order.index(x["level"]),not x["inTitle"],-x["count"],x["key"]))
    season,episode=lesson_number(v["title"],record)
    return dict(id=v["id"],title=v["title"],format=v["format"],season=season,episode=episode,
        mode=cap.get("mode") or ("manual" if manual else None),words=cap.get("words"),
        lines=info["lines"],level=info["level"],topics=results)


def find_gaps(p,lessons,ctx):
    labels=ctx["vocab"]
    groups=sorted({x["season"] for x in lessons if x["season"]}) or [0]
    _,tags=st.vocabulary(ctx["poker"],[],p,p["lang"])
    profile={k for t in p.get("topics",[]) for k in tags(t)}
    result=[]
    for season in groups:
        rows=[x for x in lessons if x["season"]==season] if season else lessons
        counts=Counter(x["episode"] for x in rows if x["episode"])
        missing=[x for x in range(1,max(counts,default=0)) if x not in counts]
        keys=list(CHECKS.get(season,[])) if ctx["poker"] else []
        if not keys or season==groups[-1]:keys+=sorted(profile)
        if not keys:
            keys=[t["key"] for t in ctx["needs"]["topics"] if t["direct"]["own"] and t["topic"]][:10]
        checks=[]
        for key in dict.fromkeys(keys):
            if key not in labels:continue
            local=[(x,t) for x in rows for t in x["topics"] if t["key"]==key]
            best=next((x for x,t in local if t["level"]=="explained"),None)
            any_other=next((x for x in lessons if x not in rows and
                any(t["key"]==key and t["level"]=="explained" for t in x["topics"])),None)
            stage="explained" if best else "mentioned" if local else "unseen"
            checks.append(dict(key=key,name=labels[key][0],status=stage,fromProfile=key in profile,
                evidence=best["id"] if best else local[0][0]["id"] if local else None,
                elsewhere=any_other["id"] if any_other else None))
        result.append(dict(number=season,ids=[x["id"] for x in rows],missing=missing,
             duplicates=sorted(k for k,n in counts.items() if n>1),checks=checks,
             texts=sum(bool(x["lines"]) for x in rows)))
    return result


def demand(ctx,lessons):
    roll=[]
    for t in ctx["needs"]["topics"]:
        direct=t["direct"]
        types=direct["kinds"]
        if not sum(types.get(k,0) for k in ("request","question","difficulty")):continue
        candidates=[(v,z) for v in lessons for z in v["topics"] if z["key"]==t["key"] and z["level"]=="explained"]
        answered=max(candidates,key=lambda item:(item[1]["inTitle"],item[1]["count"]),default=(None,None))[0]
        roll.append(dict(key=t["key"],name=t["name"],own=direct["own"],peer=direct["peer"],types=types,ownTypes=direct.get("ownKinds",{}),
                         examples=direct["examples"],known=t["topic"],related=answered["id"] if answered else None))
    return sorted(roll,key=lambda t:(not t["own"],-t["ownTypes"].get("request",0),-t["own"],-t["peer"]))


def report(p,r,ctx,rows):
    data=ctx["imports"]
    meta={v["id"]:v for v in rows if v["active"]}
    refs=refs_for(p,r,ctx,ctx["cached"])
    previous=[h for h in data["history"] if h["scope"]==r["scope"]]
    current=coverage(refs,ctx,meta)
    initial=next((x["before"] for x in previous if x["before"]["cohort"]==current["cohort"]),None)
    progress={}
    for k in ("formats","text","comments","metadata"):
        row=current[k]
        then=initial[k] if initial and initial[k]["total"]==row["total"] else None
        progress[k]=dict(row,before=then["done"] if then else None)
    own=[v for v in refs.values() if v["own"]]
    lessons=[]
    for v in own:
        vid=v["id"]
        source=data["items"].get(vid,{})
        if source.get("cid")!=v["cid"]:source={}
        lessons.append(proof(v,ctx["detail"][vid],source,ctx["vocab"],
                             ctx["book"]["media"].get(vid,{}).get("transcript")))
    lessons.sort(key=lambda v:(v["season"] or 10000,v["episode"] or 10000,v["title"]))
    def needs_comments(vid):
        row=meta.get(vid,{})
        return (refs[vid]["public"] and row.get("commentCount") and not row.get("blockedAt")
                and not row.get("commentsAt") and not refs[vid]["comments"]
                and not data["items"].get(vid,{}).get("commentsAt"))
    def first(pred):
        return next((v["id"] for v in sorted(own,key=lambda x:x["format"]!="long") if pred(v)),None)
    unknown=next((vid for vid,v in refs.items() if not v["own"] and v["format"]=="unknown"),None)
    pending=first(lambda v:needs_comments(v["id"]))
    blank=first(lambda v:not v["speech"] and v["public"])
    missing=first(lambda v:not v["public"])
    suggestions=[]
    for x in r["ideas"][:5]:
        actions=[]
        def action(kind,vid=None):actions.append(dict(kind=kind,video=vid))
        ids=[vid for vid in x["videos"] if vid in refs]
        uncertain=next((vid for vid in ids if refs[vid]["format"]=="unknown"),None)
        if uncertain:action("format",uncertain)
        if x["channels"]<2:action("peer")
        if not x["verified"]:action("cohort",ids[0] if ids else None)
        prior=next((v["id"] for v in x["prior"] if v["id"] in refs and not refs[v["id"]]["speech"]),None)
        if prior:action("caption",prior)
        if not x["audience"] and pending:action("comments",pending)
        if not x["support"]["title"] and ids:action("inspect",ids[0])
        if not x["ownVideos"] or not actions:action("forecast")
        suggestions.append(dict(key=x["key"],name=x["name"],certainty=x["certainty"],opportunity=x["opportunity"],
                                verified=x["verified"],channels=x["channels"],actions=actions))
    return dict(revision=data["revision"],progress=progress,lessons=lessons,requests=demand(ctx,lessons),
        seasons=find_gaps(p,lessons,ctx),suggestions=suggestions,
        recent=[{k:h[k] for k in ("kind","at","count")} for h in previous[-5:][::-1]],
        priority=dict(format=unknown,caption=blank,comments=pending,metadata=missing),
        files=[k for k in data["items"] if k in refs],
        tabs=[vid for vid,rec in data["items"].items() if vid in refs and rec.get("format")],
        public=[k for k,v in refs.items() if v["public"]])
