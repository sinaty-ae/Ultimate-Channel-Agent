"""Local production decisions, optional source notes and outcome calibration."""
from collections import Counter, defaultdict
from datetime import datetime, date, timedelta
from statistics import median
import re
import time
from uuid import uuid4

from . import forecast, relevance, sources
from . import base, catalog, metrics, performance, peer_review, radar, revisions, strategy as st

GOALS = ("subscribers","views","watch","course","balanced")
STEPS = ("24","168","672")
ALLOWED = ("auto","short","long","live")
WEIGHTS = {
    # competitor opportunity, own performance, course fit, audience requests
    "subscribers": (35,35,20,10), "views": (55,25,5,15), "watch": (30,45,15,10),
    "course": (20,10,55,15), "balanced": (35,30,20,15)
}


def location(p):
    return base.profile_dir(p["slug"])/"decisions.json"


def book(p):
    obj = base.read(location(p), None)
    if obj is None:
        return dict(channel=p["channel_id"],revision=0,goal="subscribers",media={},projects=[])
    if obj.get("channel") != p["channel_id"]:
        raise ValueError("پروندهٔ تصمیم‌ها متعلق به این کانال نیست. / Channel mismatch.")
    return obj


def classify(v, note, formats):
    """Hints never join a confirmed Shorts cohort. Keep provenance visible."""
    size = note.get("duration") or v.get("duration")
    manual = note.get("format","auto")
    if manual != "auto":
        return manual,"manual",size
    if v.get("live"):
        return "live","stream",size
    if formats.get(v["id"]) in st.FORMATS:
        return formats[v["id"]],"manual",size
    if v.get("tabFormat") in st.FORMATS and not (v["tabFormat"]=="short" and size and size>180):
        return v["tabFormat"],"channelTab",size
    if st.number(size) and size > 180:
        return "long","duration",size
    if v["format"] in st.FORMATS and v.get("origin")!="hint":
        return v["format"],"record",size
    if v.get("hint") or peer_review.SHORT.search(base.norm(v["title"])):
        return "unknown","likelyShort",size
    return "unknown","missing",size


def clean_lines(text):
    """Skip timestamps, VTT framing, markup and consecutive repeated subtitles."""
    last = ""
    for line in text.splitlines():
        if "-->" in line or line.strip().isdigit() or line.startswith("WEBVTT"):
            continue
        line = re.sub(r"<[^>]*>", "", line).strip()
        if line and line != last:
            yield line
            last = line


def depth(item,note,tags):
    title = set(k for text in [item["title"],*item.get("aliases",[])] for k in tags(text))
    desc = note.get("description","")
    speech = list(clean_lines(note.get("transcript","")))
    counts=Counter()
    first={}
    for i,line in enumerate(speech):
        for k in tags(line):
            counts[k]+=1
            first.setdefault(k,i)
    extra = set(tags(desc)) | set(counts)
    # A long lesson needs more than a few passing mentions.
    minimum=max(3,min(12,(len(speech)+39)//40))
    explained={k for k in extra if counts[k]>=minimum or (counts[k]>=1 and k in title)}
    prominent=explained|relevance.central(desc,tags)
    # A short, manually supplied subject label is evidence of topic, not depth.
    if len(speech)==1 and len(speech[0].split())<=4:
        prominent.update(counts)
    sample = radar.normalized(" ".join([item["title"],desc,*speech[:20]]))
    level = ("advanced" if re.search(r"\b(?:پیشرفته|advanced|expert|solver|gto|mdf)\b",sample)
             else "basic" if re.search(r"\b(?:مقدماتی|مبتدی\w*|از صفر|beginner\w*|basics|introduct\w*)\b",sample)
             else "intermediate" if re.search(r"\b(?:متوسط|میانی|intermediate)\b",sample) else "unknown")
    return dict(primary=sorted(title|set(prominent)),secondary=sorted(extra-title-prominent),
                title=sorted(title),deep=sorted(extra),explained=sorted(explained),level=level,
                speech=bool(speech),description=bool(desc),matches=dict(counts),first=first,lines=len(speech))


def classify_comment(line):
    normalized = radar.normalized(line)
    if (len(normalized)<3 or re.search(r"https?://|t\.me/|www\.|واتساپ|سود تضمینی|free money|telegram",line,re.I)
            or peer_review.CTA.search(normalized)):
        return None
    if re.search(r"نفهم|نمی ?فهم|گیج|مشکل|سخته|متوجه نشد|confus|struggl|don't understand|don t understand|difficult",normalized):
        return "difficulty"
    if re.search(r"نساز|نذار|نمیخوام|نمی خوام|don t make|do not make",normalized):return "other"
    if re.search(r"بساز|بذار|بگذار|درخواست|توضیح بد|آموزش بد|ویدیو بگیر|please make|could you make|make a|would love|tutorial on|لطفا.+(?:ویدیو|آموزش|قسمت)|منتظر ادامه (?:اموزش|آموزش|دوره)",normalized):
        return "request"
    if re.search(r"[?؟]",line) or re.search(r"\b(?:چرا|چطور|چگونه|چقدر|چیه|میشه|چند|how|why|which|what|when)\b",normalized):
        return "question"
    if re.search(r"دوست دار|علاقه|بیشتر|عالی|love|great|more|interesting",normalized):
        return "interest"
    return "other"


def audience(items, media, known, tags):
    grouped, seen, kinds = {}, set(), Counter()
    mine=Counter()
    skipped=0
    for v in items:
        for line in media.get(v["id"],{}).get("comments","").splitlines():
            line = line.strip()
            kind = classify_comment(line)
            identity = (v["id"],base.key(line))
            if not kind or identity in seen:
                skipped+=1
                continue
            seen.add(identity)
            kinds[kind]+=1
            if kind=="other":
                continue
            keys=tags(line)
            if v["own"] and kind in ("request","question","difficulty"):
                mine[kind]+=1
                if not any(k in known for k in keys):
                    continued=kind=="request" and re.search(
                        r"ادامه (?:اموزش|آموزش|دوره|درس)|قسمت بعد|next (?:lesson|episode)|continue (?:the |this )?(?:course|series)",
                        radar.normalized(line))
                    mine["continuation" if continued else "unmapped"]+=1
                elif len(set(keys)&known.keys())>1:mine["multiple"]+=1
            if not keys:
                # A standalone question stays a separate lead, never copied into a draft.
                keys=["query-"+radar.identifier(radar.normalized(line))]
            for k in keys:
                entry=grouped.setdefault(k,dict(key=k,name=known.get(k,(line[:80],))[0],topic=k in known,
                    own=0,peer=0,examples=[],kinds=Counter(),videos=set(),
                    direct=dict(own=0,peer=0,examples=[],kinds=Counter(),ownKinds=Counter(),videos=set())))
                targets=[entry]
                if kind in ("request","question","difficulty"):targets.append(entry["direct"])
                for group in targets:
                    group["own" if v["own"] else "peer"]+=1
                    group["kinds"][kind]+=1
                    group["videos"].add(v["id"])
                    if v["own"] and "ownKinds" in group:group["ownKinds"][kind]+=1
                    examples=group["examples"]
                    if len(examples)<3 or (v["own"] and not any(e["own"] for e in examples)):
                        if len(examples)==3:examples.pop()
                        examples.append(dict(id=v["id"],own=v["own"],kind=kind,text=line[:220]))
    for x in grouped.values():
        for group in (x,x["direct"]):
            group["videos"]=len(group["videos"])
            group["count"]=group["own"]+group["peer"]
    return dict(total=sum(kinds.values()),excluded=skipped,types=dict(kinds),ownDirect=dict(mine),
                topics=sorted(grouped.values(),key=lambda x:(-x["count"],-x["videos"],x["key"])))


def prepare(profile,records,state,library,own,peers,poker,lang,context):
    store = context["book"] if context is not None else book(profile)
    from . import evidence
    cache=context["source"]["cached"] if context and context.get("source") else evidence.book(profile)["items"]
    imports=context["source"]["imports"] if context and context.get("source") else sources.book(profile)
    seen={v["id"] for v in library}
    for k,item in cache.items():
        if (item.get("own") and item.get("cid")==profile["channel_id"] and item.get("title") and
                not item.get("unavailable") and k not in seen and catalog.VID.fullmatch(k)):
            library.append(dict(id=k,title=item["title"],format="unknown",aliases=[],published=""))
    media=dict(store["media"])
    known,tags=st.vocabulary(poker,peers,profile,lang)
    # Only share text analysis inside this request when the topic dictionary
    # survived the omission. Rebuild audience counts for the remaining IDs.
    original=context.get("source") if context else None
    prepared=original["detail"] if original and original["vocab"]==known else {}
    videos,info=[],{}
    own_by_id={v["id"]:v for v in own}
    for mine,group in ((True,library),(False,peers)):
        for v in group:
            vid=v.get("id")
            if not vid or not catalog.VID.fullmatch(vid):
                continue
            cid=profile["channel_id"] if mine else v["cid"]
            note=evidence.attach(v,cid,mine,cache,media.get(vid,{}))
            note=sources.combine(v,cid,note,imports["items"].get(vid))
            if mine and cache.get(vid,{}).get("cid")==cid and cache[vid].get("published"):
                v["published"]=datetime.fromtimestamp(cache[vid]["published"],base.tz("UTC")).isoformat()
            media[vid]=note
            if mine and v["format"]=="unknown" and (v.get("duration") or v.get("live") or v.get("tabFormat")):
                v["format"],v["formatReason"],_=classify(v,note,{})
            if not mine:
                fmt,reason,size=classify(v,note,state.get("formats",{}))
                v.update(format=fmt,formatReason=reason,duration=size)
            data=prepared.get(vid) or depth(v,note,tags)
            info[vid]=data
            v["deep"]=data["primary"]
            v["direct"]=sorted(set(data["title"])|set(data["explained"]))
            v["signal"]=relevance.format_signal(v)
            if mine and vid in own_by_id:
                own_by_id[vid]["deep"]=data["primary"]
            videos.append(dict(id=vid,cid=cid,title=v["title"],own=mine,format=v["format"],
                channel=profile["name"] if mine else v["channel"],signal=v["signal"],formatReason=v.get("formatReason","record"),
                duration=v.get("duration"),level=data["level"],speech=data["speech"],description=data["description"],
                comments=len(note.get("comments","").splitlines()),published=v.get("published"),
                primary=[known[k][0] for k in data["primary"]],secondary=[known[k][0] for k in data["secondary"]]))
    return dict(videos=videos,detail=info,vocab=known,poker=poker,records=records,library=library,profile=profile,imports=imports,cached=cache,
                needs=audience(videos,media,known,tags) if context is not None else None)


def source_note(p,d,store):
    vid=d.get("video","")
    if not catalog.VID.fullmatch(vid):
        raise ValueError("Invalid video")
    # Restrict the editor to current library / approved public video IDs.
    ctx={"book":store}
    st.report(p,d,ctx)
    v=next((x for x in ctx["videos"] if x["id"]==vid),None)
    if v is None:
        raise ValueError("Unknown source")
    return v,store["media"].get(vid,{})


def change_note(v,old,d):
    note=dict(old)
    for k,limit in (("transcript",350000),("description",12000),("comments",100000)):
        if k not in d:
            continue
        text=d[k]
        if not isinstance(text,str) or len(text)>limit:
            raise ValueError("حداکثر طول متن / Maximum length "+str(limit))
        if text.strip():
            if k=="comments" and len(text.splitlines())>1000:
                raise ValueError("حداکثر هزار نظر برای هر ویدیو / Up to 1,000 comments per video")
            note[k]=text.strip()
        else:
            note.pop(k,None)
    if not v["own"]:
        fmt=d.get("format",note.get("format","auto"))
        size=d.get("duration",note.get("duration"))
        if fmt not in ALLOWED or (size is not None and (type(size)!=int or not 1<=size<=86400)):
            raise ValueError("Invalid format or duration")
        for key,value in (("duration",size),("format",None if fmt=="auto" else fmt)):
            if value is not None:
                note[key]=value
            else:
                note.pop(key,None)
    return note


def package(idea,fa,*,poker=False):
    n=idea["name"]
    if fa:
        lines=[idea["title"],f"{n} در یک مثال کوتاه",f"اشتباهی که در {n} باید حواست بهش باشه",
               f"آزمون سریع {n}، کدوم گزینه درسته؟",f"در مورد {n} کدوم بخش رو دوباره توضیح بدیم؟"]
        if poker and idea["key"]=="top pair":
            lines=[idea["title"],"هر دو تاپ‌پر داریم، کیکر کِی برنده رو عوض می‌کنه؟",
                   "کیکر خوب دارم، چرا هنوز ممکنه عقب باشم؟","توی این دست، کارت پنجم رو از میز بردارم یا از دستم؟",
                   "با آس و هفت روی فلاپ آس، ده و دو، اولین سؤالت از حریف چیه؟"]
        elif poker and idea["key"]=="river decisions":
            lines=[idea["title"],"فقط یک کارت مونده، کدوم ریور تصمیمت رو عوض می‌کنه؟",
                   "روی ریور رنگ کامل شد، یعنی حتماً حریف فلاش داره؟","نصف پات یا اندازهٔ کل پات، هنوز کال می‌کنی؟",
                   "توی ریور بیشتر برات چی سخته؟ تشخیص بلوف، اندازهٔ شرط یا فولد کردن؟"]
        elif poker and idea["key"]=="position":
            lines=[idea["title"],"از روی باتن آخرین نفرم، همیشه؟","چرا نوبت بازی بعد از فلاپ عوض می‌شه؟",
                   "شاه و ده هم‌خال، صندلی اول یا آخر؟","انتخاب دست شروع توی کدوم پوزیشن سخت‌تره؟"]
        elif poker and idea["key"]=="flush decisions":
            lines=[idea["title"],"۹ آوت داری، ولی چندتاش واقعاً به نفعت هست؟",
                   "فلاش ساختم و باختم! نقش آس دل چی بود؟","قیمت کال دو برابر شد، تصمیمت عوض می‌شه؟",
                   "روی تِرن با دراو رنگ چیکار می‌کنی؟ کال، فولد یا بستگی به مبلغ داره؟"]
    else:
        lines=[idea["title"],f"{n} in one example",f"One common mistake with {n}",
               f"Quick quiz on {n} — what would you choose?",f"Which part of {n} needs a second example?"]
    return [dict(format=fmt,title=text,offset=i) for i,(fmt,text) in enumerate(zip(("long","short","short","short","post"),lines))]

def coverage(key,ctx):
    own=[ctx["detail"][v["id"]] for v in ctx["videos"] if v["own"]]
    if not own:
        return "unknown"
    if any(key in r["explained"] for r in own):
        return "substantial"
    if any(key in r["title"] for r in own):
        return "title"
    if any(key in r["deep"] for r in own):
        return "partial"
    return "missing"


def own_signals(win):
    # Ratios against other items of the same format, respecting zero and missing fields.
    groups=defaultdict(list)
    for v in win.get("items",[]):
        if v.get("format") in st.FORMATS and v.get("id"):
            groups[v["format"]].append(v)
    out={}
    for group in groups.values():
        for key in ("per1k","views","hours","avg_pct"):
            valid={v["id"]:performance.value(v,key) for v in group if
                   key!="per1k" or (v.get("views") or 0)>=performance.MIN_VIEWS}
            valid={k:x for k,x in valid.items() if st.number(x)}
            if len(valid)<4:
                continue
            values=sorted(valid.values())
            total=sum(values)
            for vid,x in valid.items():
                ref=performance.benchmark(values,x,total)
                if ref["ratio"] is not None:
                    out.setdefault(vid,{})[key]=ref["ratio"]
    return out


def baseline(library,launch):
    result={}
    for fmt in st.FORMATS:
        for step in STEPS:
            for approx in (True,False):
                group=[launch.get(v["id"],{}).get(step) for v in library if v["format"]==fmt]
                values=[s["views"] for s in group if s and s["approximate"]==approx and st.number(s["views"])]
                if len(values)>=3 and median(values)>0:
                    result[f"{fmt}-{step}-{int(approx)}"]=dict(value=median(values),n=len(values))
    return result


def outcomes(projects,library,launch):
    by_id={v["id"]:v for v in library}
    rows=[]
    for project in projects:
        vid=project.get("video")
        video=by_id.get(vid,{})
        fmt=video.get("format")
        follow=[]
        for step in STEPS:
            sample=launch.get(vid,{}).get(step)
            ref=project["baseline"].get(f"{fmt}-{step}-{int(bool(sample and sample['approximate']))}")
            actual=sample["views"] if sample else None
            ratio=round(actual/ref["value"],3) if ref and st.number(actual) else None
            follow.append(dict(hours=int(step),views=actual,reference=ref,ratio=ratio,
                        approximate=bool(sample and sample["approximate"]),seconds=sample.get("seconds") if sample else None,
                        source=sample.get("source") if sample else None))
        fields={k:v for k,v in project.items() if k not in ("baseline","known")}
        if vid in project.get("known",[]):
            for obs in follow:
                obs.update(reference=None,ratio=None)
        rows.append(dict(**fields,checkpoints=follow,videoTitle=video.get("title"),format=fmt))
    return rows


def learn(projects,goal):
    # At most one observation per confirmed, prospective upload. Only launch reach
    # affects the peer-view weight. Subscriber and watch goals keep their own weight.
    cohorts=defaultdict(dict)
    for item in projects:
        if item["goal"]!=goal or not item.get("prospective") or not item.get("video"):
            continue
        for obs in item["checkpoints"]:
            if obs["ratio"] is not None and not obs["approximate"]:
                cohorts[(item["format"],obs["hours"])][item["video"]]=(item["peerHigh"],obs["ratio"])
    # No comparison of a Short's first day with a lesson's fourth week.
    candidates=[]
    for (fmt,hours),evidence in cohorts.items():
        high=[min(2,r) for flag,r in evidence.values() if flag]
        low=[min(2,r) for flag,r in evidence.values() if not flag]
        candidates.append((min(len(high),len(low))>=3,len(evidence),hours,fmt,high,low))
    ready,_,hours,fmt,positive,control=max(candidates,default=(False,0,None,None,[],[]))
    delta=0
    if ready:
        difference=median(positive)-median(control)
        delta=max(-5,min(5,round(difference*5)))
    weights=list(WEIGHTS[goal])
    weights[0]+=delta
    weights[2]-=delta
    return dict(positive=len(positive),control=len(control),adjustment=delta,weights=weights,
                hours=hours,format=fmt,ready=ready)


def audience_ideas(report,ctx,fa):
    existing={x["key"] for x in report["ideas"]}
    for ask in ctx["needs"]["topics"]:
        k=ask["key"]
        if not ask["topic"] or k in existing or not any(a in ask["kinds"] for a in ("request","difficulty","question")):
            continue
        own=[v for v in ctx["videos"] if v["own"] and k in ctx["detail"][v["id"]]["primary"]]
        if any(k in ctx["detail"][v["id"]]["explained"] for v in own):continue
        x=st.proposal(k,ask["name"],"fa" if fa else "en",ctx["poker"],bool(own),None)
        report["ideas"].append(dict(x,key=k,name=ask["name"],confidence="limited",videos=[],covered=own,
              channels=0,score=0,measured=0,measuredChannels=0,origin="audience",parts={"fit":0},bridge=None,
              ownVideos=[v["id"] for v in own]))


def score(x,ctx,goal,model,peer,signals,ask):
    key=x["key"]
    status=coverage(key,ctx)
    proof=[peer[k] for k in x["videos"]]
    penalty=relevance.review(x,ctx,proof)
    fitted=[v for v in proof if v["format"] in st.FORMATS]
    measured=[v for v in proof if v["ratio"] is not None]
    confirmed=[v for v in fitted if v["ratio"] is not None]
    target={"subscribers":["per1k"],"watch":["hours","avg_pct"],"course":["avg_pct"],
            "balanced":["views","per1k","hours","avg_pct"],"views":["views"]}[goal]
    ids=x["ownVideos"]
    related=False
    def results(ids):
        return [r for vid in ids for k,r in signals.get(vid,{}).items() if k in target]
    indices=results(ids)
    if not indices and x.get("bridge"):
        indices=results([x["bridge"]["id"]])
        related=bool(indices)
    own_index=round(median(indices),2) if indices else None
    own=min(100,50*own_index) if indices else 50
    if related:
        own=(own+50)/2
    core_status="missing" if x["repeat"]=="mention" else status
    course=({"substantial":15,"partial":74,"title":45,"missing":66,"unknown":40}[core_status]
            + (25 if x["parts"].get("fit") else 0)+(9 if x.get("bridge") else 0))
    demand=min(100,30+12*ask["own"]+6*ask["peer"]+6*ask["videos"]) if ask and status!="substantial" else 0
    inputs=[x["score"],own,min(100,course),demand]
    weights=list(model["weights"])
    if not proof:
        weights[0]=0
    # Absence of a request in a tiny sample is not evidence against a topic.
    if not ask or status=="substantial" or not any(k in ask["kinds"] for k in ("request","question","difficulty")):
        weights[3]=0
    else:
        weights[3]=round(weights[3]*min(1,ask["videos"]/3),2)
    if not indices:
        weights[1]=0
    if not sum(weights):
        weights[2]=1
    contribution=[round(val*w/sum(weights),1) for val,w in zip(inputs,weights)]
    confidence=dict(channels=min(25,10*x["channels"]),measured=min(20,5*len(measured)),
        format=min(25,10*len(confirmed)),local=5 if related else 15 if indices else 0,
        audience=min(10,ask["videos"]*5) if ask else 0,depth=5 if core_status in ("substantial","partial") else 0)
    if x["confidence"]=="mixed":
        confidence["conflict"]=-10
    level=max(0,min(100,sum(confidence.values())))
    if proof:
        direct=sum(key in v.get("direct",v.get("topics",[])) for v in proof)
        confidence["focus"]=-round(10*(1-direct/len(proof)))
        level=max(0,min(100,sum(confidence.values())))
    raw=max(0,round(sum(contribution))-penalty)
    x.update(opportunity=max(0,min(100,raw+model.get("bias",0))),rawOpportunity=raw,penalty=penalty,certainty=level,certaintyParts=confidence,
             facts=contribution,weights=weights,coverage=status,ownIndex=own_index,related=related,
             audience=ask["count"] if ask else 0,verified=len(confirmed),
             peerHigh=bool(confirmed and median(v["ratio"] for v in confirmed)>=1.25))


def calendar(store):
    return [dict(id=x["id"],title=x["title"],start=x["start"],slots=[
        dict(**item,date=(date.fromisoformat(x["start"])+timedelta(days=item["offset"])).isoformat())
        for item in x["pack"]]) for x in store["projects"] if x.get("start")]


def analyze(p,d,store):
    ctx={"book":store}
    report=st.report(p,d,ctx)
    win=next((x for x in ctx["records"] if metrics.window_key(x)==report["window"]),{})
    launch=performance.checkpoints(p,win,ctx["records"]) if win else {}
    projects=outcomes(store["projects"],ctx["library"],launch)
    goal=d.get("goal") or store["goal"]
    if goal not in GOALS:
        raise ValueError("Invalid goal")
    model=learn(projects,goal)
    from . import pulse
    model["bias"]=pulse.calibration(pulse.book(p),goal,report["scope"])["delta"]
    peer={v["id"]:v for v in report["peers"]}
    signals=own_signals(win)
    asks={a["key"]:a["direct"] for a in ctx["needs"]["topics"] if a["direct"]["count"]}
    fa=p["lang"]=="fa"
    audience_ideas(report,ctx,fa)
    for x in report["ideas"]:
        score(x,ctx,goal,model,peer,signals,asks.get(x["key"]))
        x["pack"]=package(x,fa,poker=ctx["poker"])
    ideas=sorted(report["ideas"],key=lambda x:(-x["opportunity"],-x["certainty"],x["key"]))
    videos=ctx["videos"]
    return dict(goal=goal,preferred=store["goal"],model=model,revision=store["revision"],ideas=ideas,
        scope=report["scope"],windows=report["windows"],window=report["window"],observed=report["observed"],
        channels=report["channels"],videos=videos,peers=report["peers"],needs=ctx["needs"],
        projects=projects,calendar=calendar(store),
        formats=dict(Counter(v["format"] for v in videos if not v["own"])),
        notes=sum(v["speech"] or v["description"] for v in videos),
        today=str(datetime.now(base.tz(p["zone"])).date())),ctx,launch


def schedule(project,start):
    if start:
        when=date.fromisoformat(start)
        if when.year<2000 or when.year>2100:
            raise ValueError("Invalid date")
    project["start"]=start or None


def update(p,d,store):
    if d.get("expected")!=store["revision"] or d.get("channel_id")!=p["channel_id"]:
        raise ValueError("داده تغییر کرده، صفحه را تازه کن. / Reload to review the latest local data.")
    op=d.get("op")
    if op=="goal":
        if d.get("goal") not in GOALS:
            raise ValueError("Invalid goal")
        store["goal"]=d["goal"]
    elif op=="note":
        v,old=source_note(p,d,store)
        note=change_note(v,old,d)
        if note:
            store["media"][v["id"]]=note
        else:
            store["media"].pop(v["id"],None)
    elif op=="save":
        result,ctx,launch=analyze(p,d,store)
        idea=next((x for x in result["ideas"] if x["key"]==d.get("key")),None)
        if not idea or any(x["key"]==idea["key"] and x["goal"]==result["goal"] and
                           x.get("scope")==result["scope"] and x.get("forecast") and not x.get("video")
                           for x in store["projects"]):
            raise ValueError("ایده موجود نیست یا قبلاً ثبت شده. / Unavailable or already saved.")
        plan=forecast.freeze(idea,result)
        if "preview" in d and d["preview"]!={"rank":plan["rank"],"opportunity":idea["opportunity"],
                                            "title":idea["title"],"support":idea["support"]}:
            raise ValueError("پیشنهاد تغییر کرده، صفحه را تازه کن. / Recommendation changed. Reload first.")
        if len(store["projects"])>=300:
            raise ValueError("Project limit reached")
        fields={k:idea[k] for k in ("key","title","name","hook","cover","outline","pack","opportunity","certainty",
                                   "peerHigh","facts","videos","confidence","coverage")}
        project=dict(fields,id=uuid4().hex,created=int(time.time()),goal=result["goal"],window=result["window"],
            scope=result["scope"],forecast=plan,baseline=baseline(ctx["library"],launch),known=[v["id"] for v in ctx["library"]])
        schedule(project,d.get("start"))
        store["projects"].insert(0,project)
    else:
        project=next((x for x in store["projects"] if x["id"]==d.get("project")),None)
        if project is None:
            raise ValueError("Unknown project")
        if op=="schedule":
            schedule(project,d.get("start"))
        elif op=="link":
            vid=d.get("video")
            if vid:
                from . import evidence
                library=catalog.build(p,metrics.history(p))["items"]
                cache=evidence.book(p)["items"]
                if not any(x["id"]==vid for x in library) and cache.get(vid,{}).get("own") and cache[vid].get("cid")==p["channel_id"]:
                    library.append(dict(id=vid))
                v=next((v for v in library if v["id"]==vid),None)
                if not v or not catalog.VID.fullmatch(vid) or any(x.get("video")==vid and x is not project for x in store["projects"]):
                    raise ValueError("ویدیو نامعتبر یا قبلاً متصل شده. / Invalid or already linked video.")
                published=forecast.timestamp(p,v,cache)
                project["prospective"]=bool(vid not in project["known"] and published and
                                             project["created"]<published<=time.time())
            else:
                project["prospective"]=False
            project["video"]=vid or None
        elif op=="remove":
            store["projects"].remove(project)
        else:
            raise ValueError("Unknown action")
    store["revision"]+=1


def run(p,action,d):
    if d.get("online"):
        raise ValueError("Local analysis only")
    store=book(p)
    if action=="decision_agenda":
        return dict(calendar=calendar(store),revision=store["revision"])
    if action=="decision_input":
        v,note=source_note(p,d,store)
        return dict(video=v,fields=note,revision=store["revision"])
    if action=="decision_update":
        update(p,d,store)
        result=analyze(p,d,store)[0]
        base.save(location(p),store)
        return result
    return analyze(p,d,store)[0]
