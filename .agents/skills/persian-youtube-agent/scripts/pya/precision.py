"""Local title gates, query feedback and cohort reports. No network or state writes."""
from collections import Counter, defaultdict
from datetime import datetime
import re
from . import peer_review as review, intent, base

DAY=86400
# An Arabic-script character alone is not evidence that a title is Persian.
FA=re.compile(r"[پچژگ]|\b(?:آموزش\w*|اموزش\w*|برای|این|اون|چطور\w*|چرا|رو|یه|تو|با|به|داری|چی|میخوای|فارسی|دست|شمارش|بازی|ترفند\w*|آیا|اگه|کدوم|یا|ها|های|که|از|در|بود|کرد|شد|زد|برنده|میشه|چند|کارت|خودت|هست|میکنی|راه|درس|اول|قسمت|مبتدی|اشتباه|میز|سیستم|تمرین\w*|بلوف|آوت|هولدم|کیکر|آل این|ایس کینگ|پاکت|پوزیشن|شرط)\b")
OTHER=re.compile(r"\b(?:كيفية|تعلم|لعبة|أفضل|افضل|شرح|البوكر|تعليم|كيف|هذه|التي|مع|على|هذا|میں|کے|کیسے|کیا|ہے|کے لیے|کھیل|اور)\b")
FINGLISH=re.compile(r"\b(?:amoozeshe|amuzeshe|amozeshe|tahlile dast|baziye poker|amoozesh|amozesh|amuzesh|tahlil|tamrin|mobtadi|yad begir|be zabane farsi|chetor|bazi poker|poker farsi|farsi poker|poker be farsi|poker be zabane|poker baraye)\b")
POKER=re.compile(r"\b(?:پوکر\w*|پوکرباز\w*|پکر|هولد ?(?:ام|م)|پری ?فلاپ|پات (?:اودز|ادز|آدز)|ساید پات|پوزیشن|بلایند\w*|پات|بلوف|کیکر|فول هاوس|اوماها|پاکت (?:آس|ایس|شاه|کوئین)|پات جانبی|تورنمنت پوکر|بازی در ریور|آل ?این|تگزاس هولدم|poker\w*|pooker|hold ?em|omaha|pre ?flop|pot odds|wsop|bluffing|gto poker|pocket (?:aces|kings|queens|jacks)|all in poker)\b")
OFF=re.compile(r"\b(?:poker face|pokerface|gta\d*|rdr2|red dead redemption|جی تی ای|باینری آپشن|تریدینگ|ترید|صرافی|نوبیتکس|متاتریدر|valorant|minecraft|فورتنایت|ماینکرفت|وایسیتی|رد دد|رددد|آموزش ویندوز|خرید تتر|چین دراما|music video|official audio|آهنگ|ریمیکس)\b")
URL=re.compile(r"(?:https?://|www\.)\S+",re.I)
GENERIC=review.STOP|{"آموزشی","راهنمای","نکات","درس","تمرین","مبتدی","مبتدیان","پیشرفته","مقدماتی","زبان","بهترین","ساده","جدید","صفر","قسمت","یادگیری","ترفند","the","easy","a","basics","intro","introduction","course","training","tips","beginners","farsi","persian"}


def clean(title):
    return intent.clean(intent.HASHTAG.sub(" ",URL.sub(" ",title)))


def persian(title):
    text=clean(title)
    if not text or OTHER.search(text):
        return False
    if FINGLISH.search(text) or intent.FINGLISH.search(text):
        return True
    words=re.findall(r"[^\W\d_]+",text)
    native=sum(bool(review.SCRIPT.search(w)) for w in words)
    return bool(native and FA.search(text) and (native*2>=len(words) or native>=4))


def sample_language(proof,now):
    valid=[v for v in proof.get("rows",[]) if 0<v.get("published",0)<=now]
    recent=[v for v in valid if now-v["published"]<=review.WINDOW]
    titles=[v["title"] for v in (recent or valid) if clean(v.get("title",""))]
    votes=sum(persian(v) for v in titles)
    return dict(total=len(titles),votes=votes,passed=bool(titles and 2*votes>=len(titles)))


def gate(titles,name,queries,poker,block):
    """Decide before channels.list, on public search snippets only. No counters needed."""
    if block and review.operator(name):
        return "promotion"
    strict=set(queries)=={"fa"}
    brand=clean(name)
    words=set(base.words(" ".join(queries.values())))-GENERIC
    words={w for w in words if len(w)>=2}
    relevant=False
    for raw in titles:
        text=clean(raw)
        if not text or intent.ADS.search(text) or review.CTA.search(text):
            continue
        if poker:
            if OFF.search(text) or review.OTHER_GAME.search(text) or review.MUSIC.search(text):
                continue
            if not (POKER.search(text) or intent.hand(raw) or intent.TERMS.search(text) or
                    intent.exercise(raw,True) or
                    (POKER.search(brand) and (review.GAME.search(text) or review.POKER.search(text)
                       or intent.CARDS.search(text) or intent.ACTION.search(text) or intent.LESSON.search(text)))):
                continue
        elif words and not words.intersection((text+" "+brand).split()):
            continue
        relevant=True
        if not strict or persian(raw) or (persian(name) and review.SCRIPT.search(text) and not OTHER.search(text)):
            return None
    return "language" if relevant else "topic"


def created(sn,now):
    try:
        dt=datetime.fromisoformat(sn["publishedAt"].replace("Z","+00:00"))
        if dt.tzinfo is not None and 0<dt.timestamp()<=now:
            return int(dt.timestamp())
    except (KeyError,ValueError,TypeError,AttributeError,OverflowError,OSError):
        pass
    return None


def pulse(candidate,proof,matched,now):
    """Emergence uses channel age. Momentum uses two complete upload windows."""
    born=candidate.get("created")
    age=(now-born)//DAY if born and 0<born<=now else None
    rows={v["id"]:v for v in proof.get("rows",[]) if 0<v.get("published",0)<=now}
    count=candidate.get("videos")
    at=proof.get("at",0)
    covered=bool(rows and 0<=now-at<review.FRESH and (min(v["published"] for v in rows.values())<=now-60*DAY
                   or (isinstance(count,int) and 0<count<=len(rows))))
    ages={v["id"]:now-v["published"] for v in matched if v["id"] in rows}
    recent=sum(0<=a<30*DAY for a in ages.values())
    prior=sum(30*DAY<=a<60*DAY for a in ages.values())
    new=bool(age is not None and age<90 and recent>=2)
    rising=bool(covered and recent>=3 and recent-prior>=2 and recent>=1.5*prior)
    return dict(age=age,new=new,rising=rising,current=recent,previous=prior,covered=covered,
                change=round(100*(recent-prior)/prior,1) if covered and prior else None,
                small=isinstance(candidate.get("subs"),int) and 0<=candidate["subs"]<1000 and recent>=2)


def weight(group,fa,language):
    if fa and language!="fa":return 0
    return {"direct":100,"practice":60,"reference":50,"quiet":25,"inspect":10}.get(group,0)


def grades(h,rerated=None):
    """Unique channels per step. Denominator includes new candidates screened out early."""
    ids=set(h.get("new",[]))
    rows={x["id"]:x for x in h.get("outcomes",[]) if x["id"] in ids}
    results=[]
    for step in h.get("steps",[]):
        matches=[x for x in rows.values() if any(r["step"]==step["id"] for r in x.get("routes",[]))]
        scores=[]
        for x in matches:
            current=rerated.get(x["id"],x) if rerated is not None else x
            scores.append(weight(current.get("autoGroup","filtered"),set(h["queries"])=={"fa"},current.get("lang")))
        fresh=step["unseen"]
        score=round(sum(scores)/max(fresh,1),1) if not h.get("pending") else None
        results.append(dict(id=step["id"],term=step["term"],lang=step["lang"],mode=step["mode"],
            source=step["source"],page=step.get("page",1),found=step["found"],fresh=fresh,reviewed=len(matches),early=step.get("early",0),
            direct=scores.count(100),useful=sum(x>=50 for x in scores),score=score))
    return results


def family(step):
    return (step["lang"],step["source"],step["mode"])


def learning(logs,now,q,comparisons=None):
    """Use only completed, comparable runs. Fall back to new branches when few are known."""
    exact={}
    buckets=defaultdict(list)
    for h in sorted(logs,key=lambda x:-x["at"]):
        if not h.get("steps") or h.get("pending") or not 0<=now-h["at"]<7*DAY:continue
        if set(h["queries"])!=set(q) or any(intent.clean(h["queries"][k])!=intent.clean(v) for k,v in q.items()):continue
        if h["checked"] and not h["saved"]:continue
        coverage=(comparisons or {}).get(h["run"])
        current=None
        if coverage and coverage["covered"]==len(h["new"]):
            current={x["id"]:x for x in coverage["rows"]}
        for g in grades(h,current):
            exact.setdefault(g["id"],g)
            if g["fresh"]>=3:
                buckets[family(g)].append(g)
    return exact,{k:round(sum(g["score"] for g in rows)/len(rows),1) for k,rows in buckets.items() if len(rows)>=2}


def followups(exact,steps,build_id):
    """Extend public terms only when a previous run actually uncovered direct peers."""
    seen={x["id"] for x in steps}
    for g in sorted(exact.values(),key=lambda x:-x["score"]):
        if not g["direct"] or g["source"]=="successful":continue
        text=g["term"]
        fa=g["lang"]=="fa"
        stem=re.sub(r"^(?:آموزش|یادگیری|tutorial|learn) ","",text)
        alternatives=(["تمرین "+stem+" به زبان فارسی",stem+" با مثال"] if fa else
                      [stem+" worked examples",stem+" drills"])
        if fa and not review.SCRIPT.search(text):
            alternatives=[stem+" ba mesal",stem+" baraye mobtadi"]
        for term in alternatives:
            uid=build_id(g["lang"],term,"relevance")
            if uid in seen or len(term)>90:continue
            seen.add(uid)
            steps.append(dict(id=uid,lang=g["lang"],term=term,mode="relevance",source="successful",
                              topic=text,proof=[],support=g["direct"]))
            if sum(s["source"]=="successful" for s in steps)>=6:return

def replay(s,board,h,ctx,now):
    """A what-if simulation on retained reviews. Never reconstruct missing search rows."""
    current={x["id"]:x for x in board["comparisons"][h["run"]]["rows"]}
    by_id={x["id"]:x for x in h.get("outcomes",[])}
    verdicts=[]
    strict=set(h.get("queries",{}))=={"fa"}
    for cid in h.get("new",[]):
        if cid not in current:continue
        item=s["explore"][cid]
        c=item["candidate"]
        row=by_id.get(cid,{})
        titles=[c.get("example",""),*(r.get("title") or "" for r in row.get("routes",[]))]
        reason=gate(titles,c["name"],h["queries"],ctx["poker"],ctx["block"])
        vote=sample_language(item["proof"],now)
        if h.get("precision"):
            # Smart runs retain actual decisions. A replay may lack a second matching snippet.
            reason="sample" if item.get("languageRejected") else None
        elif not reason and strict and not vote["passed"]:reason="sample"
        group=current[cid].get("autoGroup","filtered")
        verdicts.append(dict(id=cid,name=c["name"],reason=reason,group=group,
                             before=row.get("autoGroup","filtered"),language=vote,at=h["at"]))
    return verdicts


def subscribers(s,now):
    """Use two actual public counters separated by >= 1 day, up to 7 days apart."""
    result=[]
    for cid,ch in s.get("watched",{}).items():
        if ch.get("operator") or review.operator(ch.get("name","")):continue
        samples=sorted((r[0],r[2]) for r in ch.get("history",[]) if len(r)>2 and type(r[2])==int and r[0]<=now)
        if len(samples)<2 or now-samples[-1][0]>2*DAY:continue
        end,latest=samples[-1]
        baseline=next(((at,v) for at,v in samples if DAY<=end-at<=7*DAY),None)
        if baseline and latest>baseline[1]:
            result.append(dict(id=cid,name=ch["name"],start=baseline[0],end=end,delta=latest-baseline[1]))
    return sorted(result,key=lambda x:-x["delta"])


def summary(board,p,s,now):
    board["subscriberGrowth"]=subscribers(s,now)
    ctx=review.context(p,s)
    logs=board["history"]
    peers={c["id"]:c for c in board["peers"]}
    chains={}
    versions={}
    for h in logs:
        entry=versions.setdefault(h["version"],dict(version=h["version"],runs=0,calls=0,
                      fresh=set(),searchFresh=set(),direct=set(),pending=0,reviewed=0,complete=True,scopes=set(),early=0))
        entry["runs"]+=1
        entry["scopes"].add("+".join(sorted(h.get("queries",{}))))
        entry["calls"]+=h.get("calls",0)
        entry["reviewed"]+=h.get("saved",0)
        entry["early"]+=h.get("early",0)
        entry["pending"]+=h.get("pending",0)
        entry["fresh"].update(h.get("new",[]))
        links_only={x["id"] for x in h.get("outcomes",[]) if x.get("linked") and not x.get("routes")}
        entry["searchFresh"].update(set(h.get("new",[]))-links_only)
        if "outcomes" not in h or "new" not in h or not h.get("calls"):
            entry["complete"]=False
        entry["direct"].update(x["id"] for x in h.get("outcomes",[]) if x.get("autoGroup")=="direct" and x["id"] in h.get("new",[]))
        if not h.get("steps"):continue
        chains.setdefault(h["chain"],[]).append(h)
    board["versions"]=[]
    for row in versions.values():
        for k in ("fresh","searchFresh","direct"):
            row[k]=len(row[k]) if row["complete"] else None
        row["scopes"]=sorted(row["scopes"])
        row["linksOnly"]=row["fresh"]-row["searchFresh"] if row["complete"] else None
        row["perCall"]=round(row["searchFresh"]/row["calls"],2) if row["complete"] and row["calls"] else None
        board["versions"].append(row)
    results=[]
    for key,logs in chains.items():
        logs.sort(key=lambda h:h["phase"])
        walk={}
        original=set()
        seen=set()
        grades_by_step=[]
        checks=[]
        stages=[]
        for h in logs:
            recorded=[x for x in h.get("outcomes",[]) if x["id"] in h.get("new",[])]
            original.update(x["id"] for x in recorded if x.get("autoGroup")=="direct")
            seen.update(h["new"])
            rerated=board["comparisons"][h["run"]]
            all_fresh=rerated["covered"]==len(h["new"])
            snapshot={x["id"]:x for x in rerated["rows"]} if all_fresh else None
            checks+=replay(s,board,h,ctx,now)
            observed=grades(h)
            updated=grades(h,snapshot) if all_fresh else None
            for i,g in enumerate(observed):
                grades_by_step.append(dict(g,phase=h["phase"],
                    adjusted=updated[i]["score"] if updated else None))
            for x in recorded:
                cid=x["id"]
                actual=peers.get(cid,{})
                walk[cid]=dict(id=cid,name=x["name"],phase=h["phase"],group=x["group"],
                    current=actual.get("group") if snapshot is not None and cid in snapshot else None,
                    pulse=actual.get("pulse") if snapshot is not None else None,
                    origin=x.get("linked"),stepIds=[r["step"] for r in x.get("routes",[])],
                    terms=[z["term"] for z in h["steps"] if any(r["step"]==z["id"] for r in x.get("routes",[]))])
            stages.append(dict(phase=h["phase"],at=h["at"],calls=h["calls"],unique=h["unique"],early=h.get("early"),
                    known=h.get("known",h["excluded"]),late=h.get("late",0),saved=h["saved"],new=len(h["new"]),
                    pending=h["pending"],run=h["run"],version=h["version"],reasons=h.get("earlyReasons",{})))
        current={x["id"]:x for x in checks}
        fresh=len(seen)
        calls=sum(x["calls"] for x in stages)
        full=bool(stages[0]["phase"]==1 and calls==logs[-1]["spent"] and len(current)==fresh and not any(x["pending"] for x in stages))
        pre=sum(1 for x in current.values() if x["reason"] and x["reason"]!="sample")
        post=sum(x["reason"]=="sample" for x in current.values())
        eligible=[x for x in current.values() if x["group"]=="direct"]
        results.append(dict(chain=key,at=stages[-1]["at"],queries=logs[0]["queries"],calls=calls,fresh=fresh,
                      pending=sum(x["pending"] for x in stages),recorded=len(original),stages=stages,grades=grades_by_step,
                      strict=set(logs[0]["queries"])=={"fa"},pre=pre,post=post,covered=len(current),full=full,
                      active=len(eligible) if full else None,kept=sum(not x["reason"] for x in eligible) if full else None,
                      screened=[dict(walk[cid],reason=current.get(cid,{}).get("reason"),
                                     verified=cid in current) for cid in walk]))
    board["chains"]=sorted(results,key=lambda x:-x["at"])
    return board
