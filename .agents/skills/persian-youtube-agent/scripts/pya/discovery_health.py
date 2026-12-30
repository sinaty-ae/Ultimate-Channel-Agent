"""Local discovery diagnostics and an explicit, read-only review of flagged IDs."""
from collections import Counter
import re
import unicodedata
from . import precision, revisions, peer_review, intent

DAY=86400
# Use specific conflicts rather than generic words such as "chart", "position" or "game".
DRIFT=re.compile(r"\b(?:فارکس|رمزارز\w*|ارز دیجیتال|ارزهای دیجیتال|بیت ?کوین|کریپتو\w*|تحلیل تکنیکال|ترید(?:رها|ر|ینگ)?|سیگنال خرید|بازار بورس|چارت قیمت|کندل استیک|فیبوناچی|صرافی|پامپ و دامپ|forex|trading|stock charts?|crypto\w*|bitcoin|btc|tradingview|metatrader\w*|stock market|real estate|املاک|بازی انفجار|کالاف\w*|پابجی|فری فایر|موبایل لجند|کلش رویال|کلش آف کلنز|گیم پلی|گیمینگ|gaming|gameplay|pubg|fortnite|cod mobile|call of duty|fifa\d*|roblox|clash royale|free fire|ماین ?کرافت|pes\d+)\b")
BRAND=re.compile(r"(?:p[o0]{1,2}ker|پوکر|هولدم|holdem)",re.I)
NOISE=re.compile(r"p[o0]{1,2}kerface|stripper|pokermon|pokemon|پوکر(?:فیس|فیست)|پوکمون",re.I)


def compact(name):
    value=unicodedata.normalize("NFKC",name).casefold().replace("ك","ک").replace("ي","ی")
    return re.sub(r"[\W_\u0640\u064b-\u065f]+","",value)


def brand(name):
    text=compact(name)
    return bool(BRAND.search(text) and not NOISE.search(text))


def drift(text):
    return bool(DRIFT.search(precision.clean(text)))


def blocked(name):
    return peer_review.operator(name) or bool(re.search(r"casino|کازینو|شرطبندی|sportsbook|pokerbet|betpoker",compact(name)))


def gate(cid,evidence,labels,profiles,linked,q,ctx):
    """Same gate for live routing and the final pass. A brand only earns a sample."""
    name=labels.get(cid,"")
    poker=ctx["poker"]
    block=ctx["block"]
    if block and blocked(name):return "promotion"
    titles=[text for vid,(_,text) in evidence[cid].items() if vid]
    usable=[t for t in titles if not (poker and drift(t))]
    reason=precision.gate(usable,name,q,poker,block)
    if not reason:return None
    if cid in profiles and reason!="promotion":
        profile=profiles[cid]
        if poker and drift(profile):return "drift"
        if poker and (precision.OFF.search(precision.clean(profile)) or NOISE.search(compact(name))):
            return "topic"
        if intent.ADS.search(precision.clean(profile)) or peer_review.CTA.search(precision.clean(profile)):
            return "promotion"
        # Channel names and references do not establish upload language.
        if poker and brand(name):return None
        reason=precision.gate([profile],name,dict(q,en=q.get("en","")),poker,block)
        if reason and (cid in linked or not profile[len(name):].strip()):return None
    if reason and titles and not usable:return "drift"
    return reason


def opportunity(fresh,passed):
    if fresh==0:return "repeat"
    if not passed:return "filtered"
    if fresh>=5 and passed*5<=fresh:return "weak"
    return None


def schedule(rows,limit):
    times=sorted(x["at"]+DAY for x in rows)
    free=max(0,limit-len(rows))
    milestones=[dict(size=n,at=0 if free>=n else times[n-free-1]) for n in (1,3,6)]
    return dict(free=free,next=times[0] if times else None,windows=milestones,
                releases=[dict(at=k,amount=v) for k,v in sorted(Counter(times).items())])


def inspectable(s,logs,ctx):
    from .rivals import CID
    exclude=set(s.get("hidden",[]))|set(s["watched"])|set(s.get("explore",{}))|{s["channel_id"]}
    exclude.update(c["id"] for c in s["candidates"])
    exclude.update(s.get("reviews",{}))
    exclude.update(x["id"] for x in s.get("rescue_log",[]))
    exclude.update(x["id"] for h in logs for x in h.get("outcomes",[]))
    exclude.update(x["candidate"]["id"] for q in s.get("radar_queues",{}).values() for x in q)
    out={}
    for h in logs:
        for x in h.get("rejected",[]):
            cid=x["id"]
            if (cid in exclude or not CID.fullmatch(cid) or x.get("late") or
                    x["reason"]!="topic" or cid in out):continue
            name=x.get("name","")
            if (ctx["block"] or ctx["poker"]) and blocked(name):continue
            if ctx["poker"] and (drift(name) or precision.OFF.search(precision.clean(name))):continue
            steps=[st for st in h.get("steps",[]) if st["id"] in x["steps"]]
            if not steps:continue
            if ctx["poker"]:
                if not brand(name):continue
            else:
                words=set(" ".join(h["queries"].values()).lower().split())-precision.GENERIC
                if not any(len(w)>=4 and compact(w) in compact(name) for w in words):continue
            out[cid]=dict(id=cid,name=name,run=h["run"],at=h["at"],term=steps[0]["term"],strict=h.get("strict",False))
    return list(out.values())


def diagnose(h):
    rows=[]
    for x in h.get("steps",[]):
        fresh=x.get("freshAtSearch",x["unseen"])
        passed=x.get("passed",fresh-x.get("early",0))
        why=x.get("cause") if "cause" in x else opportunity(fresh,passed)
        rows.append(dict(id=x["id"],term=x["term"],mode=x["mode"],found=x["found"],fresh=fresh,
                         passed=passed,reviewed=x.get("reviewed",0),direct=x.get("direct",0),cause=why,
                         page=x.get("page",1),replaced=x.get("replaced"),trigger=x.get("trigger"),
                         action=x.get("action"),legacy="cause" not in x))
    known=h.get("known",h.get("excluded",0))
    initial=h.get("unique",0)
    return dict(run=h["run"],at=h["at"],version=h["version"],calls=h.get("calls",0),
                pending=h.get("pending",0),known=known,total=initial,fresh=initial-known,
                duplicate=round(100*known/initial,1) if initial else None,
                early=h.get("early"),reviewed=h.get("saved",0),direct=h.get("newGroups",{}).get("direct",0),
                reads=h.get("reads"),network=h.get("network"),strict=h.get("strict",False),
                routes=rows,drift=sum(x["reason"]=="drift" for x in h.get("rejected",[])),
                failed=sum(bool(x["cause"]) for x in rows),swaps=sum(bool(x["replaced"]) for x in rows),
                pages=sum(x["page"]>1 for x in rows))


def summary(board,p,s):
    logs=board["history"]
    board["health"]=dict(runs=[diagnose(h) for h in logs if h.get("steps")],
                         leads=inspectable(s,logs,peer_review.context(p,s)),
                         rechecks=s.get("rescue_log",[])[:20])
    return board


def next_slot(steps,index,options,continuations,deep):
    """Redirect a remaining slot without spending a seventh search or crossing languages."""
    from . import horizons
    current=steps[index]
    why=current["cause"]
    if why and options:
        replacement=horizons.repair(steps,index,options)
        if replacement is not None:
            current["action"]="backup"
            return
    if not deep or any(v.get("page",1)>1 for v in steps):return
    # Prefer the highest-yield prior page. Wait until the last regular slot so that
    # post-screen quality fixes take precedence over pagination.
    choices=[i for i in range(index+1,len(steps)) if steps[i]["mode"] not in ("channel","rising")
             and not steps[i].get("replaced") and steps[i]["lang"]==current["lang"]]
    if len(choices)!=1:return
    eligible=[x for x in steps[:index+1] if x["lang"]==current["lang"] and x["id"] in continuations
              and not x.get("cause") and x.get("passed",0)>=2]
    if not eligible:return
    best=max(eligible,key=lambda x:x["passed"])
    j=choices[0]
    follow={k:best[k] for k in ("lang","term","mode","source","topic","proof","support","before") if k in best}
    steps[j]=dict(follow,id=revisions.fingerprint([best["id"],2])[:16],page=2,
                  firstPage=best["id"],trigger=best["term"],replaced=steps[j]["term"])
    best["action"]="page"

def recheck(p,s,d,now):
    """Only a currently flagged, saved early exclusion can be reviewed by ID."""
    from . import rivals, discovery
    if d.get("online") is not True:raise ValueError("Read-only online review required")
    ctx=peer_review.context(p,s)
    leads=inspectable(s,discovery.history(s),ctx)
    row=next((x for x in leads if x["id"]==d.get("peer") and x["run"]==d.get("cursor")),None)
    if not row:raise ValueError("این مورد در فهرست بازبینی نیست. / Refresh the flagged list.")
    cid=row["id"]
    saved=s.setdefault("explore",{})
    if len(saved)>=discovery.CACHE:
        expired=[k for k,v in saved.items() if now-v["proof"]["at"]>=peer_review.FRESH]
        if not expired:raise ValueError("فضای بررسی تکمیل است. / No expired review slot.")
    progress=d.get("_progress") if callable(d.get("_progress")) else lambda *args:None
    progress("connect",0,1)
    read,_=rivals.get_reader(p)
    counts=Counter()
    def get(endpoint,**params):
        if endpoint not in ("channels","playlistItems","videos"):raise ValueError("Unexpected review request")
        counts[endpoint]+=1
        return read(endpoint,**params)
    candidate=dict(id=cid,name=row["name"],query=row["term"],kind="indirect",example="",hits=1)
    scratch=dict(watched={},hidden=[],candidates=[candidate],queries=s["queries"],
                 uploads=s.get("uploads",{}),channel_id=p["channel_id"])
    ratings=rivals.review_candidates(p,scratch,get,now,progress=progress)
    proof=scratch["reviews"][cid]
    if proof.get("error"):raise ValueError("اطلاعات عمومی کانال در دسترس نبود. / Public uploads unavailable.")
    data=dict(candidate=candidate,proof=proof,strict=row["strict"],rescuedFrom=row["run"],
              blocked=ratings[cid]["status"]=="blocked" or ((ctx["block"] or ctx["poker"]) and
                       (blocked(candidate["name"]) or discovery.operator_name(candidate["name"]))))
    if row["strict"] and not precision.sample_language(proof,now)["passed"]:data["languageRejected"]=True
    if len(saved)>=discovery.CACHE:
        saved.pop(min(expired,key=lambda k:saved[k]["proof"]["at"]))
    saved[cid]=data
    return dict(id=cid,name=candidate["name"],at=now,run=row["run"],reads=dict(counts))
