"""Diversified public discovery. No credentials, web crawling or private profile content."""
from collections import defaultdict
from datetime import datetime, timezone
from urllib.parse import urlsplit, parse_qs, unquote
import re
from . import base, precision, peer_review, revisions

DAY=86400
MAX_SOURCES=4
MAX_LINKS=12
MAX_HANDLES=4
MOTIFS=[
    (r"\bmdf\b","حداقل دفاع MDF","minimum defence frequency"),
    (r"\b(?:کال یا فولد|call or fold|کال کنم یا فولد)\b","کال یا فولد","call or fold"),
    (r"\b(?:تری بت|3bet|3 bet)\b","تری بت","3 bet"),
    (r"\b(?:پوزیشن|position)\w*\b","بازی در پوزیشن","position play"),
    (r"\b(?:آل این|all in)\b","تصمیم آل این","all in decisions"),
    (r"\b(?:پات آدز|پات اودز|pot odds)\b","محاسبه پات آدز","pot odds"),
    (r"\b(?:چارت|chart)\b","چارت دست شروع","starting hand charts"),
    (r"\b(?:اصطلاحات|terms)\b","اصطلاحات پوکر","poker terms")]


def extend(steps,peers,q,poker,learned):
    from . import pathways as pw
    ids={x["id"] for x in steps}
    seeds=[]
    context=set(base.words(" ".join(q.values())))-precision.GENERIC
    motifs=defaultdict(list)
    for c in peers:
        if c["group"]!="direct" or not c["matching30"] or c["lang"] not in q:continue
        samples={v["id"]:pw.safe_title(v["title"]) for v in c["examples"]+c["practiceExamples"]
                 if not v.get("extra") and v.get("id")}
        samples={k:v for k,v in samples.items() if v}
        if not samples or not (poker or context.intersection(" ".join(samples.values()).split())):continue
        if len(seeds)<MAX_SOURCES:
            seeds.append(dict(id=c["id"],name=c["name"],videos=list(samples)[:3]))
        if poker:
            for pattern,fa,en in MOTIFS:
                if any(re.search(pattern,t) for t in samples.values()):
                    motifs[fa,en].append(c["name"])
    def add(lang,term,mode,source,topic,names=()):
        term=" ".join(term.split())
        uid=revisions.fingerprint(pw.key(lang,term,mode))[:16]
        if uid not in ids and 2<=len(term)<=90:
            ids.add(uid)
            steps.append(dict(id=uid,lang=lang,term=term,mode=mode,source=source,topic=topic,
                              proof=sorted(set(names))[:4],support=len(set(names))))
    for lang,raw in q.items():
        fa=lang=="fa"
        core=("پوکر" if fa else "poker") if poker else raw
        channel_terms=([core+" فارسی",raw,core+" آکادمی"] if fa else [core+" coach",raw,core+" academy"])
        if fa and poker:channel_terms+=["Persian Poker","Poker Farsi"]
        for term in channel_terms:add(lang,term,"channel","channel",core)
        if poker:
            for term in (['"پوکر" دست شروع -ترید -فارکس -کریپتو','"پوکر" شمارش آوت -ترید -فوتبال',
                          '"پوکر" تصمیم روی ریور -گیم -ماینکرفت'] if fa else
                         ['"poker" opening ranges -crypto -trading','"poker" river call -gaming']):
                add(lang,term,"relevance","focused",core)
        for term in ([raw,core+" درس اول",core+" قسمت اول",core+" مبتدی"] if fa else
                     [raw,core+" lesson one",core+" beginner series"]):
            add(lang,term,"rising","rising",core)
        for (f,e),names in sorted(motifs.items(),key=lambda x:-len(set(x[1]))):
            label=f if fa else e
            term=(label if core in label else label+(" "+core if " در " in label else " در "+core)) if fa else core+" "+label
            add(lang,term,"relevance","pattern",label,names)
        for item in learned:
            if not item["proof"] or not item[lang]:continue
            label=item[lang]
            term=(label+" با مثال" if fa else label+" examples")
            if core not in label:term=core+" "+term
            add(lang,term,"relevance","pattern",label,item["proof"])
    return seeds


def repetition(step,exact):
    """Use only the planner's completed, matching language/seed cohorts."""
    from .pathways import norm
    match=[x for x in exact.values() if x["lang"]==step["lang"] and x["mode"]==step["mode"]
           and (x["id"]==step["id"] or x["source"]==step["source"])]
    if not match:return None
    own=[x for x in match if norm(x["term"])==norm(step["term"])]
    if not own and len(match)<2:return None
    totals=own or match
    found=sum(x["found"] for x in totals)
    if found<4:return None
    return round(100*(found-sum(x["fresh"] for x in totals))/found)


def reserves(steps,chosen):
    """Only listed public alternatives can be substituted. No extra slots or attempts."""
    by_lang=defaultdict(list)
    used={x["term"] for x in steps if x["id"] in chosen}
    for st in steps:
        if (st["id"] in chosen or st["term"] in used or st.get("low") or st.get("coldTerm")
            or st.get("repeat",0)>=70 or st["mode"]!="relevance" or len(by_lang[st["lang"]])>=2):continue
        by_lang[st["lang"]].append(st["id"])
        used.add(st["term"])
    return [k for v in by_lang.values() for k in v]


def repair(steps,index,options):
    """Move one remaining slot, preserving specialist channels, small creators and language."""
    lang=steps[index]["lang"]
    used={s["id"] for s in steps}
    spare=next((x for x in options if x["lang"]==lang and x["id"] not in used
                and all(x["term"]!=s["term"] for s in steps)),None)
    if not spare:return
    for j in range(len(steps)-1,index,-1):
        old=steps[j]
        if old["lang"]!=lang or old["mode"] in ("channel","rising") or old.get("replaced"):continue
        steps[j]=dict(spare,replaced=old["term"],trigger=steps[index]["term"])
        return j


def params(step,now):
    mode=step["mode"]
    options=dict(part="snippet",type="channel" if mode=="channel" else "video",q=step["term"],
        relevanceLanguage=step["lang"],maxResults=20,
        order={"archive":"viewCount","rising":"date","channel":"relevance"}.get(mode,mode))
    if mode=="archive":options["publishedBefore"]=step["before"]
    if mode=="rising":
        options["publishedAfter"]=datetime.fromtimestamp(now-90*DAY,timezone.utc).strftime("%Y-%m-%dT00:00:00Z")
    return options


# Never open descriptions' URLs. Extract only identifiers from explicit YouTube references.
LINK=re.compile(r"(?<![\w./@-])(?:https?://)?(?:(?:www|m)\.)?(?:youtube\.com|youtu\.be)/[^\s<>\"'،؛]+",re.I)


def references(text):
    from .rivals import VID,CID
    for raw in LINK.findall(text[:5000]):
        raw=raw.rstrip(".,!؟)‌]")
        url=urlsplit(raw if "://" in raw[:9] else "https://"+raw)
        path=unquote(url.path).strip("/").split("/")
        first=path[0]
        if url.hostname=="youtu.be":
            if VID.fullmatch(first):yield "video",first
        elif first=="channel" and len(path)>1 and CID.fullmatch(path[1]):yield "channel",path[1]
        elif re.fullmatch(r"@[\w.\-·\u200c]{2,40}",first):yield "handle",first
        elif first=="user" and len(path)>1 and re.fullmatch(r"[a-zA-Z0-9_-]{2,40}",path[1]):
            yield "user",path[1]
        elif first in ("shorts","live","embed") and len(path)>1 and VID.fullmatch(path[1]):yield "video",path[1]
        elif first=="watch":
            vid=parse_qs(url.query).get("v",[""])[0]
            if VID.fullmatch(vid):yield "video",vid


def linked(get,seeds,mine,excluded,*,extend=False,context=None,queries=None,stats=None):
    """One bounded optional hop beyond verified peer sources. Never follow arbitrary URLs."""
    from .rivals import VID,CID
    from .google import GoogleError
    from . import discovery_health as health
    seeds={x["id"]:x for x in seeds[:MAX_SOURCES] if CID.fullmatch(x["id"]) and x["id"]!=mine}
    if not seeds:return [],0
    owners={v:k for k,x in seeds.items() for v in x["videos"][:3] if VID.fullmatch(v)}
    if extend:
        owners.update({v:k for k,x in seeds.items() for v in x.get("more",[])[:5] if VID.fullmatch(v)})
    links={}
    def collect(src,sn,vid=None):
        for kind,key in references(sn.get("description","")):
            links.setdefault((kind,key),dict(source=src,name=seeds[src]["name"],video=vid,depth=1))
    for ch in get("channels",part="snippet",id=",".join(seeds),maxResults=50):
        if ch.get("id") in seeds:collect(ch["id"],ch.get("snippet",{}))
    if owners:
        for v in get("videos",part="snippet,status",id=",".join(owners)):
            sn=v.get("snippet",{})
            if (v.get("id") in owners and sn.get("channelId")==owners[v["id"]]
                and v.get("status",{}).get("privacyStatus")=="public"):
                collect(sn["channelId"],sn,v["id"])
    found={}
    resolved=[]
    seen=set()
    handles_left=MAX_HANDLES+(2 if extend else 0)
    videos_left=20
    def resolve(edges):
        nonlocal handles_left,videos_left
        def put(cid,source):
            if CID.fullmatch(cid) and cid!=mine and cid not in seeds and cid not in excluded:
                found.setdefault(cid,source)
        for (kind,key),source in edges.items():
            if kind=="channel":put(key,source)
        videos={v:src for (kind,v),src in edges.items() if kind=="video"}
        asked=list(videos)[:videos_left]
        if asked:
            videos_left-=len(asked)
            for v in get("videos",part="snippet,status",id=",".join(asked)):
                if v.get("id") in asked and v.get("status",{}).get("privacyStatus")=="public":
                    put(v.get("snippet",{}).get("channelId",""),videos[v["id"]])
        for (kind,key),source in edges.items():
            if kind not in ("handle","user"):continue
            if len(found)>=MAX_LINKS or handles_left<=0:break
            handles_left-=1
            query={"forHandle" if kind=="handle" else "forUsername":key}
            try:
                rows=get("channels",part="id",maxResults=1,**query)
            except GoogleError as err:
                if err.status in (400,404):continue
                raise
            for row in rows:put(row.get("id",""),source)
        ids=[cid for cid in found if cid not in seen][:MAX_LINKS-len(seen)]
        seen.update(ids)
        if ids:
            for x in get("channels",part="snippet",id=",".join(ids),maxResults=50):
                if x.get("id") in ids:
                    resolved.append((x,found[x["id"]]))
    resolve(links)
    secondary={}
    bridges=0
    if extend and context and queries and len(seen)<MAX_LINKS:
        for ch,origin in resolved:
            if bridges>=3:break
            sn=ch.get("snippet",{})
            name=sn.get("title","")[:150]
            profile=name+" "+sn.get("description","")[:500]
            if context["block"] and health.blocked(name):continue
            if context["poker"] and health.drift(profile):continue
            if peer_review.CTA.search(precision.clean(profile)):continue
            if precision.gate([profile],name,dict(queries,en=queries.get("en","")),context["poker"],context["block"]):continue
            bridges+=1
            for pair in references(sn.get("description","")):
                if pair not in links:
                    secondary.setdefault(pair,dict(source=ch["id"],name=name,video=None,depth=2,
                                                   root=origin["source"],rootName=origin["name"]))
        if secondary:resolve(secondary)
    if stats is not None:
        stats.update(extended=extend,videoSources=len(owners),bridges=bridges,secondRefs=len(secondary),
                     second=sum(x["depth"]==2 for _,x in resolved))
    return resolved,len(links)+len(secondary)
