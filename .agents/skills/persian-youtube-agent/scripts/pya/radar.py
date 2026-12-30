"""Channel-local discovery, comparable publication windows and evidence-linked alerts."""
from collections import Counter, defaultdict
from .rivals import MAX_TRACKED
import re
from . import base, catalog, partners, discovery_health, peer_review as review, rival_analysis as ra, revisions, intent, discovery, pathways, precision

DAY = 86400
FRESH = 36*3600
PERIODS = (7, 14, 30)
FORMATS = ("all", "long", "short", "unknown")
MARKETS = ("all", "fa", "global")
from .poker_topics import EXTRA
NOISE = ra.STOP | review.STOP | set(base.words(
    "that this these those most must should can don't did not and win playing shorts hands hand players "
    "player every never always make get what here when want there one way games game new part vs lesson pro "
    "کلیپ بهترین بازیکن ویدیو بازیکنان اگه نکات یوتیوب قسمت جدید برای وقتی فقط اینجا باید بازی پخش "
    "چیه چی چگونه اشتباه چرا بیشتر شما قسمت های آموزشهای لایک سابسکرایب"))
SIDE_GAMES = re.compile(r"\b(?:three card poker|3 card poker|pai gow|video poker|caribbean stud|ultimate texas hold ?em|blackjack|roulette|baccarat|بلک جک|رولت)\b")


def normalized(text):
    return review.norm(str(text).replace("\u200c", " "))


def identifier(*fields):
    return revisions.fingerprint(fields)[:20]


def valid_age(v, at):
    return 0 < v.get("published", 0) <= at


def matches_topic(context,v):
    if review.video_topic(context,v)!="match":return False
    t=normalized(v["title"].split("#",1)[0])
    return bool(not context["poker"] or (not SIDE_GAMES.search(t) and
                (review.POKER.search(t) or review.GAME.search(t) or intent.TERMS.search(t)
                 or intent.hand(t) or v.get("practice"))))


def pool(p, s, report, ctx, now):
    """Deduplicate by UC ID. Evidence is dated per upload and never inferred from views."""
    book = report["partners"]
    denied = {p["channel_id"], *s["watched"], *s.get("hidden", [])}
    denied.update(x["id"] for x in report["candidates"] if x["review"]["status"] == "blocked")
    entries = {}
    def add(c, origin, proof=None, rating=None):
        cid = c.get("id")
        if not cid or cid in denied:
            return
        proof = proof or {}
        if ctx["block"] and (proof.get("operator") or discovery.operator_name(c["name"])):
            denied.add(cid)
            return
        row = entries.setdefault(cid, dict(name=c["name"], id=cid, sources=[], videos={}, checked=0,
                                           similarity=None, lang=None))
        if origin not in row["sources"]:
            row["sources"].append(origin)
        at = proof.get("at") or 0
        if at and 0 <= now-at < review.FRESH and not proof.get("error"):
            if at >= row["checked"] and rating:
                row.update(checked=at, similarity=rating["similarity"], lang=rating["language"])
            for v in proof.get("rows", []):
                if not v.get("id") or not valid_age(v, at):
                    continue
                prev = row["videos"].get(v["id"])
                if not prev or prev["at"] < at:
                    row["videos"][v["id"]] = dict(v, at=at, **intent.evidence(v,ctx["poker"]))

    for c in report["candidates"]:
        add(c, "discovery", s.get("reviews", {}).get(c["id"]), c["review"])
    for cid, item in s.get("explore", {}).items():
        c, proof = item["candidate"], item["proof"]
        if item.get("blocked"):
            denied.add(cid)
            continue
        if item.get("languageRejected"):
            continue
        # Re-evaluate the exact public search phrase even on an empty profile.
        extra = set(base.words(c.get("query",""))) - review.STOP
        rating = review.evaluate(dict(ctx,terms=ctx["terms"]|extra),c,proof,now,
                                 verified_language="fa" if item.get("strict") else None)
        if rating["status"] == "blocked":
            denied.add(cid)
            continue
        add(c, "expanded", proof, rating)
        if cid in entries:
            entries[cid]["query"] = c.get("query","")
            if c.get("routes"):
                entries[cid]["originRun"]=item.get("run")
            if 0 <= now-proof["at"] < review.FRESH:
                entries[cid]["highlights"] = proof.get("highlights",[])
    # Older educational titles are context only. They cannot establish active competition.
    for c in book.get("leads", []) + book.get("more", []):
        cid = c.get("id")
        if not cid or c.get("issue") or not c.get("best"):
            continue
        add(c, "archive")
        if cid in entries:
            v = c["best"]
            if valid_age(v, now) and partners.suitable(ctx, v):
                entries[cid]["archive"] = v

    result = []
    for cid, c in entries.items():
        if cid in denied:
            continue
        sample = list(c.pop("videos").values())
        active = [v for v in sample if 0 <= now-v["published"] <= review.WINDOW]
        matched = []
        related = []
        words = set(base.words(c.get("query","")))-review.STOP
        local = dict(ctx,terms=ctx["terms"]|words)
        def fits(v):
            return matches_topic(local,v)
        highlights = [dict(v, extra=True) for v in c.pop("highlights",[])
                      if valid_age(v,now) and fits(v) and partners.lesson(v)]
        for v in sample:
            if not fits(v):
                continue
            related.append(v)
            if now-v["published"] <= review.WINDOW:
                matched.append(v)
        source=s.get("explore",{}).get(cid)
        if source and c.get("checked")==source["proof"].get("at"):
            c["pulse"]=precision.pulse(source["candidate"],source["proof"],matched,now)
        mix = dict(Counter(v["kind"] for v in active))
        teaches = sum(v["kind"]=="lesson" for v in matched)
        explicit = sum(v["kind"]=="lesson" and not v.get("indirect") for v in matched)
        if c.get("pulse") is not None:
            n=source["candidate"].get("subs")
            c["pulse"]["instructor"]=bool(type(n)==int and 0<=n<1000 and explicit and c["pulse"]["current"])
            c["pulse"]["subscribers"]=n
        share = len(matched)/max(1, len(active))
        same = c["lang"] == ctx["lang"]
        stats = review.priority(c["similarity"], matched, now)
        drills = sorted((v for v in matched if v.get("practice")),key=lambda v:-v["published"])
        recent_drills = sum(now-v["published"] <= 30*DAY for v in drills)
        practice_types = dict(Counter(v["practice"] for v in drills))
        representatives = [next(v for v in drills if v["practice"]==kind) for kind in practice_types]
        decision = discovery.decide(s,c,same,matched,share,teaches,explicit,stats,mix,len(active),drills,recent_drills)
        archive = c.pop("archive", None)
        if not matched and not (related or archive or highlights):
            continue
        examples = sorted(matched or related, key=lambda x:(-int(x["kind"]=="lesson" and not x.get("indirect")), -x["published"]))
        dominant = decision["dominant"]
        representative = next((v for v in sorted(active,key=lambda v:-v["published"]) if v["kind"]==dominant),None)
        if representative and dominant not in ("lesson","other") and representative not in examples[:2]:
            examples = [representative]+[v for v in examples if v["id"]!=representative["id"]]
        for extra in [*highlights, archive]:
            if extra and all(x["id"] != extra["id"] for x in examples):
                examples.insert(min(2,len(examples)), dict(extra,extra=True,**intent.evidence(extra,ctx["poker"])))
        # Repeat uploads count as separate observations. Show distinct evidence titles first.
        unique_examples={}
        for example in examples:
            unique_examples.setdefault(normalized(example["title"]),example)
        examples=list(unique_examples.values())
        result.append(dict(c, **stats, **decision, matchIds=[v["id"] for v in matched], mix=mix, explicit=explicit, active=len(active) if c["checked"] else None, matches=len(matched),
                           practiceCount=len(drills), practice30=recent_drills, practiceTypes=practice_types,
                           practiceExamples=[{k:v.get(k) for k in ("id","title","published","views","practice","practiceCue","guided")}
                                             for v in representatives],
                           teaching=teaches, share=round(100*share), same=same,
                           newest=max((v["published"] for v in matched), default=None),
                           examples=[{k:v.get(k) for k in ("id","title","published","at","extra","kind","cue","indirect","views","practice","practiceCue","guided")} for v in examples[:3]]))
    return sorted(result, key=lambda x:(("direct","reference","practice","inspect","quiet","archive","ignored").index(x["group"]),
                                        -(x["score"] or 0), -(x["newest"] or 0), x["name"]))


class PhraseIndex:
    """Match normalized token sequences once. Greedy radar and overlapping tags differ."""
    def __init__(self,terms,limit):
        self.root={}
        for phrase,key in terms.items():
            tokens=phrase.split()
            if not 0<len(tokens)<=limit:continue
            node=self.root
            for token in tokens:node=node.setdefault(token,{})
            node[None]=(key,phrase)

    def scan(self,tokens,overlap=False):
        i=0
        while i<len(tokens):
            node=self.root.get(tokens[i])
            i+=1
            if node is None:continue
            j=i
            hit=None
            while node is not None:
                if None in node:
                    if overlap:yield node[None]
                    else:hit=node[None];i=j
                if j>=len(tokens):break
                node=node.get(tokens[j])
                j+=1
            if hit is not None:yield hit

    def __call__(self,text):
        return self.scan(normalized(text).split())


def vocabulary(poker, rows, lang, aliases=None):
    """Merge multilingual phrases, then learn repeated bigrams from public titles only."""
    known, by_term = {}, {}
    if poker:
        definitions = [(a,b,c) for a,b,c,_ in ra.POKER]+EXTRA
        for fa, en, terms in definitions:
            key = normalized(en)
            known[key] = (fa if lang=="fa" else en, "dictionary")
            for part in [fa, en, *terms.split("|")]:
                by_term[normalized(part)] = key
                if "\u200c" in part:
                    by_term[normalized(part.replace("\u200c",""))] = key
    hits = PhraseIndex(by_term,5)
    phrases = defaultdict(set)
    for v in rows:
        words = normalized(v["title"].split("#")[0]).split()
        for a,b in zip(words,words[1:]):
            if any(w in NOISE or len(w)<3 or not w.isalpha() for w in (a,b)):
                continue
            phrase = a+" "+b
            if a!=b and not any(hits(phrase)):
                phrases[phrase].add(v["cid"])
    for name in sorted(phrases):
        if len(phrases[name]) >= 2:
            by_term[name] = name
            known[name] = (name, "phrase")
    if aliases is not None:
        aliases.update(by_term)
    return known, PhraseIndex(by_term,5)


def acceleration(raw):
    """Rates use three independent, chronological samples. Ignore corrections and tiny counts."""
    pts = raw.get("samples", [])
    if len(pts)<3:
        return None
    (a,x),(b,y),(c,z)=pts[-3:]
    if (not 1800 <= b-a <= 27*3600 or not 1800 <= c-b <= 27*3600 or
            not .67 <= (c-b)/(b-a) <= 1.5 or not 0 <= x < y <= z or y-x < 20):
        return None
    before, after = (y-x)*3600/(b-a), (z-y)*3600/(c-b)
    return dict(previous=round(before,2), current=round(after,2), multiple=round(after/before,2),
                gain=z-y, at=c, hours=round((c-b)/3600,2), alert=z-y>=100 and after>=2*before)


def growth_floor(previous):
    return max(3, previous+2, (3*previous+1)//2)


def topic_spread(group, markets, complete):
    """Compare publication sources using the same two windows and inclusion rules."""
    rows = {}
    for clip in group:
        cid = clip["cid"]
        channel = rows.setdefault(cid, dict(id=cid, name=clip["channel"], market=markets[cid],
            current=0, previous=0, covered=clip["covered"], uncertain=0))
        channel["current" if clip["current"] else "previous"] += 1
        if clip["current"] and clip["origin"] in ("hint", "unknown"):
            channel["uncertain"] += 1
    ordered = sorted(rows.values(), key=lambda c: (-c["current"], -c["previous"], c["id"]))
    n = sum(c["current"] for c in ordered)
    m = sum(c["previous"] for c in ordered)
    active = sum(c["current"] > 0 for c in ordered)
    # Remove *both* windows of a source. Ties in current volume can hide a
    # very different baseline, so test all sources, not an arbitrary winner.
    for c in ordered:
        current = n - c["current"]
        previous = m - c["previous"]
        others = active - int(c["current"] > 0)
        c["without"] = (dict(current=current, previous=previous, channels=others,
            grows=current >= growth_floor(previous) and others >= 2) if complete else None)
    if not complete:
        verdict = "incomplete"
    elif active < 2:
        verdict = "single"
    elif n < growth_floor(m):
        verdict = "watch"
    elif all(c["without"]["grows"] for c in ordered):
        verdict = "broad"
    else:
        verdict = "sensitive"
    return dict(rows=ordered, verdict=verdict,
                leaderShare=round(100*ordered[0]["current"]/n),
                persian=sum(c["current"] for c in ordered if c["market"] == "fa"),
                uncertain=sum(c["uncertain"] for c in ordered),
                missing=max(0, growth_floor(m)-n) if complete else None)


def window_coverage(w, at, days):
    """Time span of the public sample, irrespective of matching title or format."""
    stamps = [v["published"] for v in w["items"] if 0 < v["published"] <= at]
    oldest = min(stamps, default=None)
    count = len({v["id"] for v in w["items"]})
    whole = bool(count and w.get("videos") == count and len(stamps) == len(w["items"]))
    available = [length for length in PERIODS if whole or
                 (oldest is not None and oldest <= at-2*length*DAY)]
    return dict(oldest=oldest, sample=count, whole=whole, periods=available, covered=days in available)


def coverage_audit(report, s, market, markets, at, fresh, days, rows):
    current = Counter(v["cid"] for v in rows if v["published"] > at-days*DAY)
    previous = Counter(v["cid"] for v in rows if v["published"] <= at-days*DAY)
    outside = Counter()
    sources = []
    for c in report["channels"]:
        if not c.get("kind"):
            continue
        data = c["review"]
        cid = c["id"]
        scope = "fa" if data["language"] == "fa" else "global"
        if market not in ("all", scope):
            continue
        if cid not in markets:
            outside["unavailable" if c.get("error") else data["status"]] += 1
            continue
        w = s["watched"][cid]
        aligned = fresh and w.get("at") == at
        span = window_coverage(w, at, days) if aligned else dict(
            covered=False, periods=[], oldest=None, sample=0, whole=False)
        sources.append(dict(id=cid, name=w["name"], market=scope, aligned=aligned,
            status=data["status"], current=current[cid] if aligned else None,
            previous=previous[cid] if aligned else None, **span))
    sources.sort(key=lambda c:(c["covered"], -(c["current"] or 0), c["id"]))
    alternatives = [length for length in PERIODS if length < days and sources and
                    all(length in c["periods"] for c in sources)]
    return dict(rows=sources, excluded=dict(outside), shorter=max(alternatives, default=None))


def analyze(p, s, report, records, now, days=7, fmt="all", market="all"):
    if days not in PERIODS or fmt not in FORMATS or market not in MARKETS:
        raise ValueError("Select 7, 14 or 30 days and a valid format")
    ctx = review.context(p,s)
    library = catalog.build(p,records,s)["items"]
    own = [a for item in library for a in item["aliases"]]
    ctx["poker"] = review.choose_domain(p,ctx["poker"] or sum("poker" in a.casefold() or "پوکر" in a for a in own) >= max(2,len(own)/4))
    from . import peer_intel
    peers = peer_intel.personalize(pool(p,s,report,ctx,now),s,ctx)
    # Retain paused sources in historical comparisons, but never count them as active.
    comparable = {x["id"]:x["review"] for x in report["channels"] if x.get("kind")
                  and x["review"]["status"] in ("eligible","quiet") and not x.get("error")}
    markets = {cid:("fa" if a["language"]=="fa" else "global") for cid,a in comparable.items()}
    segments = {k:dict(sources=0,active=0,covered=0,current=0,previous=0) for k in MARKETS}
    eligible = {cid for cid,scope in markets.items() if market in ("all",scope)}
    # Use the snapshot clock for stable windows. Never revive stale evidence.
    at = s.get("scanned") or 0
    fresh = bool(at and not s.get("error") and 0 <= now-at < FRESH)
    start, prior = at-days*DAY, at-2*days*DAY
    covered = set()
    raw = {}
    for cid,scope in markets.items():
        w = s["watched"][cid]
        for k in ("all",scope):
            segments[k]["sources"] += 1
            segments[k]["active"] += int(comparable[cid]["status"]=="eligible")
        if w.get("at") != at or not fresh:
            continue
        if window_coverage(w, at, days)["covered"]:
            covered.add(cid)
            for k in ("all",scope):
                segments[k]["covered"] += 1
        raw.update({(cid,v["id"]):v for v in w["items"]})
    rows, seen = [], set()
    for v in report["videos"]:
        if (v["id"] in seen or (v["cid"],v["id"]) not in raw or v["format"]=="live"
                or v["observed"]!=at or not prior < v["published"] <= at):
            continue
        if fmt == "short" and v["origin"] != "manual":
            continue
        if fmt == "unknown":
            if v["origin"] not in ("hint","unknown"):
                continue
        elif fmt != "all" and fmt != v["format"]:
            continue
        seen.add(v["id"])
        for k in ("all",markets[v["cid"]]):
            segments[k]["current" if v["published"]>start else "previous"] += 1
        if v["cid"] in eligible:
            rows.append(v)
    covered.intersection_update(eligible)
    aliases = {}
    known,hits = vocabulary(ctx["poker"], rows, p["lang"], aliases)
    owned = defaultdict(set)
    for title in own:
        for key,_ in hits(title):
            owned[key].add(title)
    buckets = defaultdict(list)
    alerts = []
    marks = s.get("radar_marks", {})
    def alert(kind, key, label, channel="", **info):
        uid = identifier(kind,key) if market=="all" else identifier(kind,key,market)
        alerts.append(dict(id=uid, kind=kind, title=label, channel=channel,
                           read=uid in marks.get("read",[]), **info))
    for v in rows:
        recent = v["published"] > start
        moving = acceleration(raw[v["cid"],v["id"]])
        if moving and moving["at"] != at:
            moving = None
        if recent and moving and moving["alert"]:
            alert("velocity", [v["id"],at], v["title"],v["channel"],video=v["id"],speed=moving,
                  origin=v["origin"],format=v["format"],published=v["published"])
        if recent and v["early"] and v["signal"] and v["confirmed"]:
            alert("breakout",v["id"],v["title"],v["channel"],video=v["id"],multiple=v["multiple"],
                  peers=v["n"],threshold=v["threshold"],published=v["published"],format=v["format"])
        for key,phrase in dict(hits(v["title"])).items():
            buckets[key].append(dict(id=v["id"],title=v["title"],cid=v["cid"],channel=v["channel"],
                published=v["published"],views=v["views"],current=recent,phrase=phrase,format=v["format"],
                origin=v["origin"],signal=v["signal"],confirmed=v["confirmed"],multiple=v["multiple"],
                speed=moving,covered=v["cid"] in covered))
    topics = []
    bins = {7:7,14:7,30:10}[days]
    for key, group in buckets.items():
        current = [v for v in group if v["current"]]
        previous = [v for v in group if not v["current"]]
        if not current:
            continue
        name, origin = known[key]
        n, m = len(current),len(previous)
        channels = len({v["cid"] for v in current})
        # A channel missing from a truncated baseline could have older matching clips.
        complete = covered == eligible
        # Compare publication counts, never view totals of differently aged videos.
        required = growth_floor(m)
        increasing = n>=required and channels>=2
        if not complete:
            status = "partial"
        elif increasing:
            status = "rising" if m else "new"
        elif channels>=2:
            status = "fading" if m>=n*1.5 and m-n>=2 else "recurring"
        else:
            status = "single"
        series = [0]*(2*bins)
        for v in group:
            slot = int((at-v["published"])*bins//(days*DAY))
            series[-1-slot]+=1
        topic_id = identifier("topic",key)
        variants = next(((a,b) for a,b,*_ in [*ra.POKER,*EXTRA] if normalized(b)==key), None) if ctx["poker"] else None
        queries = (dict(fa="آموزش پوکر "+variants[0],en="poker "+variants[1])
                   if variants else {"fa" if review.SCRIPT.search(name) else "en":name[:90]})
        idea = next((prompt for fa,en,alias,prompt in ra.POKER if ctx["poker"] and p["lang"]=="fa"
                     and normalized(en)==key),None)
        if not idea:
            idea = (f"دو مثال متفاوت از «{name}» نشان بده. اول از مخاطب بخواه تفاوت را حدس بزند و بعد دلیلش را توضیح بده."
                    if p["lang"]=="fa" else f"Show two contrasting examples of {name}. Ask viewers to predict the difference, then explain it.")
        if status in ("rising","new"):
            alert("topic", [topic_id,days,fmt,sorted(x["id"] for x in current)], name,
                  topic=topic_id, current=n, previous=m, channels=channels)
        group.sort(key=lambda x:(-x["published"],x["id"]))
        topics.append(dict(id=topic_id, name=name, origin=origin, status=status, queries=queries, idea=idea,
            spread=topic_spread(group, markets, complete),
            current=n, previous=m, channels=channels, gap=bool(own) and not owned[key], own=sorted(owned[key])[:3],
            required=required if complete else None, delta=n-m if complete else None, series=series, evidence=group, latest=group[0]["published"],
            pinned=topic_id in marks.get("pins",[]), verified=sum(v["signal"] and v["confirmed"] for v in current),
            provisional=sum(v["signal"] and not v["confirmed"] for v in current)))
    keys = {key:identifier("topic",key) for key,clips in buckets.items() if any(x["current"] for x in clips)}
    priority = ("rising","new","recurring","partial","single","fading")
    topics.sort(key=lambda t:(not t["pinned"],priority.index(t["status"]),-t["channels"],-t["current"],-t["latest"],t["id"]))
    alerts.sort(key=lambda a:(a["read"],a["kind"],a["id"]))
    return dict(days=days,format=fmt,market=market,segments=segments,activeSources=segments[market]["active"],
                at=at, fresh=fresh, start=start if at else None,
                topicTerms={a:keys[k] for a,k in aliases.items() if k in keys},
                coverage=coverage_audit(report, s, market, markets, at, fresh, days, rows),
                prior=prior if at else None, peers=peers, topics=topics, alerts=alerts,
                sources=len(eligible), covered=len(covered), videos=len(rows), current=sum(v["published"]>start for v in rows),
                tentative=sum(v["origin"] in ("hint","unknown") for v in rows), own=len(library),
                gaps=sum(t["gap"] and t["channels"]>=2 for t in topics), bins=bins,
                unreviewed=sum(not x["read"] for x in alerts), expanded=s.get("expanded"), poker=ctx["poker"],
                preferredLanguage=ctx["lang"], available=max(0,MAX_TRACKED-len(s["watched"])),
                suggestions=intent.suggestions(s.get("uploads",{}),ctx["poker"],ra.POKER+EXTRA),
                growth=sum(t["status"] in ("new","rising") for t in topics))


def mark(s, board, d):
    key, mode, enabled = d.get("item"), d.get("mark"), d.get("enabled")
    sets = {"pins":"topics", "read":"alerts"}
    if mode not in sets or type(enabled) is not bool or not any(x["id"]==key for x in board[sets[mode]]):
        raise ValueError("Stale selection. Reload the local report.")
    state = s.setdefault("radar_marks",{})
    items = [uid for uid in state.get(mode,[]) if uid != key]
    if enabled:
        items.append(key)
    state[mode] = items[-400:]


def brief(board):
    out = {k:v for k,v in board.items() if k not in ("peers","topics","alerts","topicTerms")}
    out["peers"] = [{k:v[k] for k in ("id","name","group","autoGroup","feedback","reasons","mix","dominant","matches","active","teaching","practiceCount","practice30","practiceTypes","lang","score","matching30","typical","weeks")} for v in board["peers"]]
    out["topics"] = [{k:v[k] for k in ("id","name","status","channels","current","previous","gap","pinned")} |
                     {k:v["spread"][k] for k in ("verdict","leaderShare","persian","uncertain")}
                     for v in board["topics"]]
    out["chains"]=[{k:v for k,v in c.items() if k not in ("grades","screened")} for c in board["chains"]]
    out["alerts"] = board["alerts"]
    return out


def search_terms(q, d):
    """Extras must be public, visible, explicitly submitted terms in an enabled language."""
    variants = []
    for lang in ("fa","en"):
        extra = d.get("variant_"+lang, [])
        if not isinstance(extra,list) or len(extra)>2 or (extra and lang not in q):
            raise ValueError("حداکثر دو عبارت تکمیلی برای هر زبان فعال / Up to two extra terms per enabled language")
        seen = {normalized(q[lang])} if lang in q else set()
        for raw in extra:
            if not isinstance(raw,str) or not normalized(raw) or len(raw)>90:
                raise ValueError("عبارت تکمیلی نامعتبر / Invalid additional search phrase")
            key = normalized(raw)
            if key not in seen:
                variants.append((lang," ".join(raw.split())))
                seen.add(key)
    return variants


@base.text_analysis
def run(p,s,action,d,now):
    from . import rivals, metrics
    days, fmt = d.get("days",7),d.get("format","all")
    market = d.get("market","all")
    if days not in PERIODS or fmt not in FORMATS or market not in MARKETS:
        raise ValueError("Invalid trend filters")
    batch=None
    rescue=None
    if action=="radar_recheck":
        rescue=discovery_health.recheck(p,s,d,now)
    if action=="radar_expand":
        q=rivals.queries(d)
        batch=discovery.run_batch(p,s,d,now,action,q,search_terms(q,d))
    elif action in ("radar_next","radar_recover"):
        batch=discovery.run_batch(p,s,d,now,action)
    records = metrics.history(p)
    def build():
        result = ra.summary(p,s,records,now)
        result["partners"] = partners.summary(p,s,result,now)
        board = analyze(p,s,result,records,now,days,fmt,market)
        if action=="radar" and d.get("stability") is True:
            from . import peer_stability
            board["stability"] = peer_stability.report(p,s,result,board,now)
        if action=="radar" and d.get("activity") is True:
            from . import peer_activity
            board["activity"] = peer_activity.report(p,s,board,records,now,p["lang"])
        return board
    from . import peer_intel
    if action=="radar_observe":peer_intel.refresh_sample(p,s,d,now,build())
    if action in ("radar_plan","radar_scout"):
        original=discovery.decorate(s,build(),now)
        preview=pathways.plan(p,s,d,original,now,ra.POKER+EXTRA)
        if action=="radar_plan":
            return preview
        steps=pathways.validate(preview,d)
        batch=discovery.run_batch(p,s,d,now,action,preview["queries"],preview=preview,steps=steps)
    board = build()
    if batch:
        discovery.finish(s,board,*batch)
    if rescue:
        outcome=discovery.audit(s,board["peers"],[rescue["id"]])[0]
        rescue.update(group=outcome["group"],reasons=outcome["reasons"])
        s["rescue_log"]=[rescue]+s.get("rescue_log",[])[:19]
    if action=="radar_feedback":
        discovery.correct(s,board,d,now)
        board=build()
    if action=="radar_mark":
        mark(s,board,d)
        board=build()
    elif action=="radar_follow":
        cid=d.get("peer")
        c=next((x for x in board["peers"] if x["id"]==cid and x["group"] in ("direct","reference","practice")),None)
        if not c:
            raise ValueError("Only currently qualified peers can be followed here.")
        rivals.follow(s,c,"direct" if c["group"]=="direct" else "indirect")
        board=build()
    if action!="radar":
        peer_intel.remember(s,now,board,d if action=="radar_feedback" else None)
        rivals.save(p,s)
    from . import benchmark
    board["benchmark"]=benchmark.report(p)
    result=precision.summary(pathways.public_summary(discovery.decorate(s,board,now),p,now),p,s,now)
    result["insight"]=peer_intel.build(p,s,result,now)
    terms = result.pop("topicTerms", {})
    if d.get("transcripts") is True and terms:
        from . import archive_search
        result["mentions"] = archive_search.topic_mentions(p, terms)
    return discovery_health.summary(result,p,s)
