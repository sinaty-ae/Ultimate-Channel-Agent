"""Evidence-based candidate review. Only public metadata leaves the API reader."""
import re
from collections import Counter
from math import log10
from statistics import median
from . import base, intent

DAY = 86400
WINDOW = 90 * DAY
FRESH = 8 * DAY
LIMIT = 24
SCRIPT = re.compile(r"[\u0600-\u06ff]{2,}")
TEACH = re.compile(r"\b(?:آموزش\w*|اموزش\w*|یادگیری|ترفند\w*|مبتدی\w*|توضیح|چطور|چگونه|چرا|تمرین\w*|راهنما\w*|درس|نکته\w*|استراتژی|اشتباه\w*|بررسی|تحلیل|یاد بگیر|tips?|strateg\w*|teach\w*|beginner\w*|coaching|master\w*|lessons?|tutorial\w*|learn\w*|guide|how to|mistakes?|why|explained|advice|analysis|training|rules|should|fundamentals?)\b")
POKER = re.compile(r"\b(?:پوکر\w*|هولدم|تگزاس|پری فلاپ|فلاپ|ریور|بلوف|آوت|پوزیشن|بلایند\w*|اکوییتی|رنج|تورنمنت\w*|poker\w*|pooker|hold ?em|hold em|wsop|bluff\w*|preflop|flop|river|gto|pot odds|equity|pocket (?:aces|kings|queens|jacks)|low stakes|cash games?|tournament\w*|3 bet|aces|pokerstars|ranges?|hands?)\b")
# Look at the operator identity or explicit calls to sign up. "3-bet", pot odds,
# tournament coverage and incidental sponsor mentions alone are not operator identities.
OPERATOR = re.compile(r"\b(?:[a-z]{2,}bet(?:ting)?\d*|bet(?:forward|land|irani|365|fair|way|online|[0-9]+)|sportsbook|bookmaker|pokerstars|ggpoker|888poker|1xbet|سایت شرط بندی|شرطبندی|سایت بت|گرگ بت|هزار بت)\b")
CTA = re.compile(r"\b(?:sign up (?:at|on)|casino bonus|deposit bonus|betting site|free bets|ثبت نام در سایت|بونوس واریز|کد انفجار|سایت های شرط بندی|لینک سایت شرط بندی|ورود به سایت بت)\b")
SHORT = re.compile(r"(?:^|[\s,])#(?:shorts?|youtubeshorts|شورت|شورتز)(?:\W|$)")
STOP = set("how to and for the guide best learn tutorial beginner your with from in آموزش اموزش کامل فارسی برای چطور این در و به از یا".split())


def norm(value):
    return " ".join(base.words(value))


def operator(name):
    label = norm(name)
    return bool(OPERATOR.search(label) or re.search(r"(?:^|\s)(?:bet|بت)$", label)
                or re.match(r"^bet[a-z]{3,}(?:\s|$)", label) and not label.startswith(("better","between","beth")))


def public_flags(sn):
    # Store only boolean evidence, never bulk descriptions or raw tags.
    head = str(sn.get("title",""))
    body = str(sn.get("description",""))[:800]
    tags = {norm(x) for x in (sn.get("tags") or []) if isinstance(x,str)}
    return dict(music=str(sn.get("categoryId",""))=="10",short_hint=bool(SHORT.search(base.norm(head+" "+body)) or tags & {"shorts","youtubeshorts","شورت"}),
                teaching=bool(TEACH.search(norm(head+" "+body[:200]))),
                promotion=bool(CTA.search(norm(head))))


def topic_mode(p):
    file=base.profile_dir(p["slug"])/"topic-mode.json"
    if not file.exists():return "auto"
    if file.resolve()!=file or file.stat().st_size>2048:raise ValueError("Check local topic mode")
    cfg=base.read(file)
    if not isinstance(cfg,dict) or cfg.get("channel")!=p.get("channel_id") or cfg.get("mode") not in ("general","poker","auto"):
        raise ValueError("Check local topic mode")
    return cfg["mode"]


def choose_domain(p,detected):
    mode=topic_mode(p)
    return bool(detected) if mode=="auto" else mode=="poker"


def context(p, s):
    # Display locale is independent of the actual channel language.
    profile = base.get_profile(p["slug"])
    domain = norm(profile["name"]+" "+" ".join(profile["topics"])+" "+" ".join(s["queries"].values()))
    poker = choose_domain(profile,"poker" in domain or "پوکر" in domain)
    block = any(
        x in norm(profile["avoid"]) for x in ("شرط بندی", "شرطبندی", "betting sites", "sportsbooks"))
    terms = set(base.words(" ".join(s["queries"].values()))) - STOP - ({"strategy","هولدم"} if poker else set())
    topic_words = [set(base.words(x))-STOP for x in profile["topics"]+list(s.get("uploads",{}).values())]
    common = Counter(w for words in topic_words for w in words if len(w)>=3)
    vocabulary = {x for x,n in common.most_common(24) if n>=2}
    return dict(lang=profile["lang"], poker=poker, block=block, terms=terms, vocabulary=vocabulary,
                labels=set(base.words(" ".join(profile["topics"]))) - STOP)


MUSIC = re.compile(r"\b(?:music video|official audio|official lyric\w*|song|remix|poker face|آهنگ\w*|موزیک\w*|ترانه\w*|ریمیکس)\b")
OTHER_GAME = re.compile(r"\b(?:cs2|csgo|counter strike|valorant|minecraft|fortnite)\b")
GAME = re.compile(r"\b(?:آل این|پات|استک|اکویتی|اکوییتی|بت سایز|استریت|جفت آس|جفت شاه|فولد|کیکر|تورنومنت\w*|تیلت|اوت|کال|رنچ|تری بت|سی بت|دست برنده|شرط ادامه|هولد ام|بلایند|کش گیم|جایگاه بازیکن|اوماها|پاکت|بانکرول|tilt|position|bankroll|solver|gto|all in|allin|stack|betting|3bet|cbet|3betting|omaha|texas hold|check raise|big blind|small blind|fold|mtt|plo\w*|bb|exploitative|pot|gutshot|flush|spr|tourney|multiway|limper\w*|villain|raise|4bet|card dead|straight|overpair|kicker)\b")

def topic_evidence(ctx,v):
    """Match only the public title and its public metadata before computing a baseline."""
    t=intent.clean(v.get("title",""))
    if v.get("promotion") or CTA.search(t) or intent.ADS.search(t):return "promotion",""
    if ctx["poker"]:
        if v.get("music") or MUSIC.search(t):return "music",""
        if OTHER_GAME.search(t):return "other",""
        found=POKER.search(t) or GAME.search(t)
        if found:return "match",found.group()
        if intent.hand(v.get("title","")) or intent.TERMS.search(t):return "match","hand"
        if v.get("practice") or intent.evidence(v,True).get("practice"):return "match","practice"
    else:
        keywords=ctx["terms"]|ctx["vocabulary"]|ctx.get("labels",set())
        hit=next((x for x in t.split() if x in keywords),None)
        if hit:return "match",hit
    return "uncertain",""


def video_topic(ctx,v):
    return topic_evidence(ctx,v)[0]


def review_sample(ch, items, now):
    return dict(at=now, name=ch["name"], operator=ch.get("operator", False),
                rows=[{k:v[k] for k in ("id","title","published","views","teaching","promotion","music","duration","live","short_hint") if k in v}
                      for v in items[:LIMIT]])


ACTIVE = 30 * DAY


def priority(similarity, matches, now):
    """Measure recent public evidence separately from semantic fit. Zero views are valid."""
    unique = {v["id"]:v for v in matches if v.get("id") and 0 < v.get("published",0) <= now
              and now-v["published"] <= WINDOW}
    uploads = list(unique.values())
    newest = max((v["published"] for v in uploads), default=None)
    views = [v["views"] for v in uploads if type(v.get("views")) is int and v["views"] >= 0]
    typical = median(views) if views else None
    weeks = len({(now-v["published"])//(7*DAY) for v in uploads})
    rated = similarity is not None and newest is not None
    parts = None
    if rated:
        # Saturate at 10k views. One isolated hit provides little evidence of sustained reach.
        age = (now-newest)/DAY
        parts = dict(fit=round(.45*similarity),
                     reach=round(25*min(1,log10(1+(typical or 0))/4)*min(1,len(views)/3)),
                     freshness=round(20*max(0,1-age/45)),
                     consistency=round(10*min(1,weeks/4)))
    return dict(priority=sum(parts.values()) if parts else None, priorityParts=parts,
                latestMatch=newest, matching90=len(uploads), matching30=sum(now-v["published"]<=ACTIVE for v in uploads),
                weeks=weeks, typical=typical, viewSamples=len(views))


def persian_title(value):
    """Vote on lexical words. A hashtag, a number or one mixed-script keyword is insufficient."""
    value = re.sub(r"(?:https?://|www\.)\S+", " ", value, flags=re.I)
    words = re.findall(r"[^\W\d_]+",value.split("#",1)[0])
    if not words:
        words = re.findall(r"[^\W\d_]+",value)
    fa = sum(bool(SCRIPT.search(w)) for w in words)
    return bool((fa and fa*2>=len(words)) or
                (not fa and intent.FINGLISH.search(norm(value.split("#",1)[0]))))


def evaluate(ctx, candidate, proof, now, *, verified_language=None):
    proof = proof or {}
    rows = proof.get("rows", [])
    checked = proof.get("at")
    ready = bool(checked and 0 <= now-checked < FRESH and not proof.get("error"))
    newest = max((x["published"] for x in rows), default=None)
    recent = [x for x in rows if 0 <= now-x["published"] <= WINDOW]
    sample = recent or rows
    example = candidate.get("example","")
    name = proof.get("name") or candidate["name"]
    # Fallback text is a clue only. It never counts as evidence of recent activity.
    if not sample and example:
        sample = [{"title":example}]
    names = [norm(x["title"]) for x in sample]
    words = [set(t.split()) for t in names]
    n = len(sample) or 1
    labels = [intent.evidence(x,ctx["poker"]) for x in sample]
    teaching = sum(label["kind"]=="lesson" for label in labels)
    domain_titles = re.compile(r"\b(?:پوکر\w*|هولدم|تگزاس|poker\w*|pooker|wsop|hold em|holdem|preflop|pot odds|bluff\w*|pocket (?:aces|kings|queens|jacks)|flop|ریور|بلوف|پری فلاپ)\b")
    domain = ctx["poker"] and ("poker" in norm(name) or "پوکر" in norm(name)
                               or any(domain_titles.search(t) for t in names))
    related = sum(bool(ctx["terms"] & w or (ctx["poker"] and label.get("practice")) or
                       (domain and (POKER.search(t) or intent.hand(t) or intent.TERMS.search(t))))
                  for w,t,label in zip(words,names,labels))
    shared = ctx["vocabulary"] & set().union(*words)
    matched = ctx["terms"] & set().union(*words)
    fa = sum(persian_title(x["title"]) for x in sample)
    lang = verified_language or (("fa" if fa/n >= .5 else "en") if sample else candidate.get("lang"))
    # Keep a bilingual brand's suggested watchlist lane separate from the sample language.
    local_brand = persian_title(name) and persian_title(example) and candidate.get("lang")=="fa"
    identity = bool(operator(name) or proof.get("operator"))
    promos = sum(label["kind"]=="ad" or bool(CTA.search(t)) for label,t in zip(labels,names))
    blocked = ctx["block"] and (identity or (promos>=2 and promos/n>=.4))
    # Profile alignment, independent of channel size. Activity determines eligibility separately.
    parts = dict(topic=round(40*related/n), teaching=round(25*teaching/n),
                 language=20 if lang==ctx["lang"] else 0,
                 overlap=min(15, 3*len(shared | matched)))
    score = sum(parts.values())
    if blocked:
        status = "blocked"
    elif proof.get("error"):
        status = "unavailable"
    elif not ready:
        status = "pending"
    elif not rows:
        status = "empty"
    elif not recent:
        status = "inactive"
    elif related/n < .25 or score < 30:
        status = "offtopic"
    elif sum(label["kind"] in ("fun","story","event","ad","quiz") for label in labels)>n/2:
        status = "review"
    elif (any(label.get("practice") for label in labels)
          and (teaching<2 or not any(label["kind"]=="lesson" and not label.get("indirect") for label in labels))):
        status = "review"
    elif not teaching and not (domain and related>=3 and any(re.search(r"pot odds|how to|position|preflop|پوزیشن|پری فلاپ",t) for t in names)):
        status = "review"
    elif len(recent)<2 or related<2:
        status = "thin"
    else:
        status = "eligible"
    similarity = score if ready and sample and rows and not blocked else None
    stats = priority(similarity, [x for x in recent if video_topic(ctx,x)=="match"] if similarity is not None else [], now)
    if status=="eligible" and not stats["matching30"]:
        status = "quiet" if stats["matching90"] else "review"
    return dict(status=status, similarity=similarity, **stats, parts=parts, checked=checked, language=lang,
                suggested="direct" if lang==ctx["lang"] or (ctx["lang"]=="fa" and local_brand) else "indirect",
                mix=dict(Counter(x["kind"] for x in labels)), sample=len(rows), active=len(recent) if ready else None,
                newest=newest, teaching=teaching, related=related, evidence=len(sample),
                shared=sorted(shared | matched)[:8],
                median_views=median(counts) if (counts:=[x["views"] for x in recent if type(x.get("views")) is int]) else None,
                examples=[dict(id=x["id"],title=x["title"],published=x["published"]) for x in sample[:3] if x.get("id")])


def assessments(p, s, now):
    ctx = context(p,s)
    found = {c["id"]:c for c in s["candidates"]}
    for cid,w in s["watched"].items():
        found[cid] = {**found.get(cid,{}), **w}
    result = {}
    for cid,c in found.items():
        proof = s.get("reviews",{}).get(cid)
        if c.get("at") and c["at"] >= (proof or {}).get("at",0) and not c.get("error"):
            proof = review_sample(c, c["items"], c["at"])
        result[cid] = evaluate(ctx,c,proof,now)
    return result


def adjusted_priority(value, choice):
    delta={"direct":8,"reference":4,"inspect":-8,"ignored":-100}.get(choice,0)
    return None if value is None else min(100,max(0,value+delta))


def rank(c):
    a = c["review"]
    order = ("eligible","quiet","thin","review","pending","offtopic","inactive","empty","unavailable","blocked")
    return (a.get("feedback")=="ignored", order.index(a["status"]), -(a.get("priority") or 0), -(a["similarity"] or 0), -min(10,a["active"] or 0),
            c.get("kind")!="direct", -c.get("hits",0), c["name"].casefold())


def shortlist(s, ratings):
    result = []
    for c in s["candidates"]:
        if c["id"] in s["watched"]:
            continue
        a = ratings[c["id"]]
        kind=a["suggested"] if a["checked"] else c["kind"]
        choice=s.get("peer_feedback",{}).get(c["id"],{}).get("choice","auto")
        if choice=="ignored" or (choice!="auto" and a.get("matching30")):
            kind={"direct":"direct","reference":"indirect","practice":"indirect"}.get(choice,kind)
            a=dict(a,feedback=choice,originalPriority=a["priority"],priority=adjusted_priority(a["priority"],choice))
        result.append(dict(c, review=a, kind=kind))
    return sorted(result,key=rank)
