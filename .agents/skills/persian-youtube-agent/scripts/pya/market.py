"""Explore only the saved, channel-bound public catalogue. No crawl and no enrolment."""
import re
import time
from collections import Counter,defaultdict
from statistics import median
from . import audience_lab as words, base, peer_intel, peer_review, rivals,local_models
from .assistant_lab import clean

DAY=86400
NOISE=words.concepts("آموزش آموزشها more shorts short video videos learn next روش مثال بهترین از تا این چیست چرا همه بازی من قسمت جدید ساده راه آسان my first a part episode how new top best learn guide")


def signature(title):
    return dict(words=len(base.words(title)),question="?" in title or "؟" in title,
        number=bool(re.search(r"\d",title)),lead=" ".join(title.split()[:5]))


def extensions(p):
    # Per-channel, local data only. No imports or executable hooks.
    root=base.profile_dir(p["slug"])
    file=root/"topics-v1.json"
    if file.resolve()!=file or file.exists() and file.stat().st_size>64000:raise ValueError("Check topic dictionary")
    x=base.read(file,{})
    if not isinstance(x,dict) or x and (x.get("channel")!=p["channel_id"] or x.get("version")!=1):
        raise ValueError("Topic dictionary belongs to another channel")
    return dictionary(x.get("groups",[]))


def dictionary(groups):
    if not isinstance(groups,list) or len(groups)>100:raise ValueError("≤ 100 groups")
    out={}
    for group in groups:
        if not isinstance(group,list) or not 1<=len(group)<=16:raise ValueError("Use arrays of words")
        items=[]
        for word in group:
            toks=words.concepts(clean(word,48))
            if len(toks)!=1:raise ValueError("One concept per alias")
            items.append(next(iter(toks)))
        for key in items:
            if key in out and out[key]!=items[0]:raise ValueError("Duplicate alias")
            out[key]=items[0]
    return out


def demo(now):
    s=dict(watched={},hidden=[],candidates=[],queries={})
    for i,name in enumerate(("Demo · Lens","Demo · Frame","Demo · Focus","Demo · Color")):
        cid="UC"+("DEMO"+str(i)).ljust(22,"0")
        rows=[dict(id=str(n+i*10).zfill(11),title=title,published=now-(n+1)*DAY-i*600,views=200+i*50,
                teaching=True,duration=44,live=False,short_hint=True,music=False,promotion=False)
              for n,title in enumerate(["نور پنجره و سایه · Window light","نور پنجره و چهره · Light","عکاسی در باران"])]
        s["watched"][cid]=dict(id=cid,name=name,kind="direct",items=rows,history=[[now-2*DAY,400,40],[now,650,55]],
                              subs=55,views=650,at=now)
    return s


def report(p,w,rec,d,now=None):
    now=now or int(time.time())
    s=demo(now) if p["slug"]=="demo" else rivals.state(p)
    cutoff=int(d.get("ceiling") or 10000)
    if not 1<=cutoff<=100000000:raise ValueError("Check size threshold")
    dictionary=extensions(p)
    tags=lambda text:{dictionary.get(x,x) for x in words.concepts(text)}-NOISE
    topic=clean(d.get("topic",""),180)
    own={r["id"]:r["title"] for r in (w or {}).get("items",[])}
    own.update(s.get("uploads",{}))
    coverage=Counter(t for title in own.values() for t in tags(title))
    query=topic or " ".join(p["topics"][:15]) or " ".join(t for t,_ in coverage.most_common(12))
    focus=tags(query)
    if not focus:raise ValueError("موضوع مشخص‌تری بنویس. / Enter a more specific topic.")
    excluded=set(s["hidden"])|{p["channel_id"]}|rivals.blocked_ids(p,s,now)
    ids=(set(s.get("explore",{}))|set(s["watched"])|set(s.get("reviews",{})))-excluded
    ctx=peer_review.context(p,s)
    recent=defaultdict(set);volumes=defaultdict(Counter)
    examples={}
    summaries=[];decisions=rec.get("peerVotes",{})
    ignored=0
    for cid in sorted(ids):
        observations=peer_intel.records(s,cid)
        if not observations:continue
        c,proof=max(observations,key=lambda item:item[1]["at"])
        name=c.get("name") or proof.get("name") or cid
        if proof["at"]>now+300 or now-proof["at"]>30*DAY or c.get("error"):continue
        if ctx["block"] and (proof.get("operator") or c.get("operator") or peer_review.operator(name)):continue
        videos={v["id"]:v for v in proof.get("rows",[]) if v.get("title") and not v.get("promotion")
            and not v.get("live") and 0<v.get("published",0)<=now}
        videos=sorted(videos.values(),key=lambda v:-v["published"])[:50]
        if not videos:continue
        labels=[tags(v["title"]) for v in videos]
        features=Counter(t for row in labels for t in row)
        hits=[i for i,row in enumerate(labels) if focus&row]
        spans=peer_intel.series(s,cid)
        subs=c.get("subs")
        valid=[x for x in spans if len(x)>2 and x[2] is not None and 0<=now-x[0]<=14*DAY]
        gain=None;rate=None
        if len(valid)>=2 and valid[-1][0]-valid[0][0]>=DAY and now-valid[-1][0]<3*DAY:
            gain=valid[-1][2]-valid[0][2]
            rate=round(gain*DAY/(valid[-1][0]-valid[0][0]),2)
            subs=valid[-1][2]
        terms=[x for x,_ in sorted(features.items(),key=lambda x:(-x[1],x[0]))[:16]]
        vote=decisions.get(cid,{}).get("choice","")
        if vote=="skip":ignored+=1
        score=round(100*(.6*len(hits)/len(videos)+.4*len(focus&set(features))/len(focus)))
        best=videos[hits[0] if hits else 0]
        examples[cid]=list(dict.fromkeys([best["title"]]+[v["title"] for v in videos[:3]]))[:3]
        summaries.append(dict(id=cid,name=name,score=score,at=proof["at"],hits=len(hits),n=len(videos),
            title=best["title"],lead=signature(best["title"]),terms=terms,vote=vote,subs=subs,rate=rate,
            rising=bool(subs is not None and subs<cutoff and rate is not None and rate>0),
            watched=cid in s["watched"],points=len(spans),gain=gain))
        if vote=="skip" or not hits:continue
        for i in hits:
            age=now-videos[i]["published"]
            if age>=14*DAY:continue
            for term in sorted(labels[i]-focus)[:16]:
                volumes[term][int(age>=7*DAY)]+=1
                if age<7*DAY:recent[term].add(cid)
    # Search even channels with zero literal matches. Trends remain based on title counts.
    ordered=sorted(summaries,key=lambda r:(-r["score"],-r["at"],r["id"]))
    semantic_count=0
    if ordered and d.get("embed"):
        name=d["embed"]
        bge=name==local_models.engines.BGE
        parts=[r for r in ordered if r["vote"]!="skip"][:300 if bge else 127]
        # Cover the first title of every sampled channel before adding alternate titles.
        slots=[(r,titles[k]) for k in range(3 if bge else 1) for r in parts
               if len(titles:=examples[r["id"]])>k][:383 if bge else 127]
        vecs=local_models.aligned(name,[query]+[s for _,s in slots]) if slots else {}
        q=vecs.get(0)
        if q:
            for i,(r,title) in enumerate(slots,1):
                if i not in vecs:continue
                score=round(100*sum(x*y for x,y in zip(q,vecs[i])))
                if score>r.get("semantic",-101):
                    r.update(semantic=score,semanticTitle=title)
            for r in parts:
                if "semantic" not in r:continue
                semantic_count+=1
                r["semanticMatch"]=r["semantic"]>=74
                if r["semanticMatch"]:
                    r["score"]=max(r["score"],round(.6*r["score"]+.4*r["semantic"]))
                    if not r["hits"]:
                        r.update(title=r["semanticTitle"],lead=signature(r["semanticTitle"]))
    learning=Counter()
    for r in ordered:
        if r["vote"] in ("keep","skip"):
            for term in set(r["terms"])-focus:learning[term]+=1 if r["vote"]=="keep" else -1
    for r in ordered:
        r["adjust"]=max(-12,min(12,3*sum(learning[t] for t in r["terms"])))
        r["rank"]=min(100,max(0,r["score"]+r["adjust"]))
    ordered.sort(key=lambda r:(r["vote"]=="skip",r["vote"]!="keep",-r["rank"],-r["hits"],r["name"]))
    topics=[]
    for term,channels in recent.items():
        n,before=volumes[term][0],volumes[term][1]
        if n<2 or len(channels)<2:continue
        topics.append(dict(term=term,now=n,prior=before,channels=len(channels),own=coverage[term] if own else None,
            emerging=n>=3 and n>=max(1,before)*2,gap=bool(own and not coverage[term]),
            crowded=len(channels)>=4 and n>=8))
    topics.sort(key=lambda t:(not t["emerging"],-t["channels"],-t["now"],t["term"]))
    return dict(synthetic=p["slug"]=="demo",query=query,topics=topics[:36],peers=ordered[:300],total=len(ordered),ignored=ignored,
        embedded=semantic_count,semanticOnly=sum(not r["hits"] and r.get("semanticMatch",False) for r in ordered),
        custom=len(dictionary),eligible=sum(r["hits"]>0 and r["vote"]!="skip" for r in ordered),
        limit=rivals.MAX_TRACKED,asOf=now,own=len(own))


def vote(rec,d):
    cid=d.get("peer","")
    choice=d.get("choice")
    if not isinstance(cid,str) or not rivals.CID.fullmatch(cid) or cid==rec["channel"] or choice not in ("keep","skip","reset"):
        raise ValueError("Check channel or decision")
    votes=rec.setdefault("peerVotes",{})
    votes.pop(cid,None)
    if choice!="reset":votes[cid]=dict(choice=choice,at=int(time.time()))
    if len(votes)>1000:raise ValueError("Review old decisions first")


def opening(d):
    from . import editor
    title=clean(d.get("title",""),180)
    speech=clean(d.get("opening",""),600)
    if not base.words(title) or not base.words(speech):raise ValueError("عنوان و اولین جملهٔ واقعی لازم است. / Supply a title and a spoken opening.")
    a,b=words.concepts(title),words.concepts(speech)
    return dict(title=signature(title),spoken=signature(speech),shared=sorted(a&b)[:12],
                uncovered=sorted(a-b)[:12],cues=editor.hook(speech)["parts"])
