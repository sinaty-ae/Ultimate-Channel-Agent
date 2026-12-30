"""Local title matching and time-aligned public counter analysis. No network calls."""
from datetime import datetime, timezone
from collections import defaultdict, Counter
from statistics import median
from . import base, peer_review, connection, catalog

DAY = 86400
# Aliases match complete words. Specific prompts are original exercises, not copied titles.
from .poker_topics import POKER
STOP = set(base.words("و به در یا با که برای از را یک این چرا چطور های می کنیم تو شما بهت آموزش قسمت هم چه فارسی پوکر تگزاس هولدم "
                      "a the with and of your you best is for how what why on to are in play it vs poker shorts short texas holdem "
                      "explained strategy tips tutorial beginners video episode part watch full آموزش اموزش شورت"))


def clean(text):
    return " ".join(base.words(text))


def contains(text, phrase):
    return (" "+clean(phrase)+" ") in (" "+text+" ")


def growth(record, days):
    points = record.get("history", [])
    if len(points) < 2:
        return None
    t, views, subs = points[-1]
    ref = min(points[:-1], key=lambda x: abs(t-x[0]-days*DAY))
    span = t - ref[0]
    if abs(span-days*DAY) > (3 if days == 1 else 12)*3600:
        return None
    def delta(a,b):
        return a-b if a is not None and b is not None else None
    change = delta(views, ref[1])
    series = [[ts, n] for ts,n,_ in points if ts>=ref[0] and n is not None]
    return dict(hours=round(span/3600, 1), views=change, subs=delta(subs, ref[2]), series=series,
                perDay=round(change*DAY/span, 1) if change is not None else None,
                percent=round(change*100/ref[1], 3) if ref[1] and change is not None else None)


def band(hours):
    # No claim about aspect ratio or Shorts membership from runtime.
    return next((h for h in (1, 3, 6, 12, 24, 48, 96, 168, 336, 720, 1440, 2160) if hours <= h), None)


def classify(v, formats):
    """Public duration can rule out a Short. Neither a hashtag nor short runtime proves one."""
    if v["live"]:
        return "live", "live", "live"
    label = formats.get(v["id"])
    if label in ("short","long"):
        return label, "manual", label
    size = v.get("duration")
    if not size:
        return "unknown", "unknown", None
    if size>180:
        return "long", "duration", "long"
    if v.get("short_hint") or peer_review.SHORT.search(base.norm(v["title"])):
        return "short", "hint", "hintShort"
    return "unknown", "unknown", "u60" if size<=60 else "u180"


def analyze(w, formats, now):
    if not w.get("at") or w.get("error"):
        return []
    groups = defaultdict(lambda: defaultdict(list))
    out = []
    for v in w["items"]:
        vid = v["id"]
        fmt, origin, cohort = classify(v, formats)
        size = v["duration"]
        age = (w["at"] - v["published"])/3600
        row = dict(id=vid, title=v["title"], channel=w["name"], cid=w["id"], views=v["views"],
                   published=v["published"], age=round(age, 2), duration=size, format=fmt,
                   early=0 <= now-v["published"] <= 48*3600, cohort=cohort, rate=None,
                   multiple=None, n=0, signal=False, recent=None, baseline=None, band=band(age),
                   topic_cue=v.get("topic_cue",""), origin=origin, confirmed=False, manual=origin=="manual", observed=w["at"],
                   confidence="insufficient", reason="sample", threshold=None)
        if age >= .5:
            row["rate"] = round(v["views"]/age, 2)
        if len(v["samples"]) >= 2:
            t, n = v["samples"][-2]
            diff = w["at"] - t
            if 1800 <= diff <= 27*3600 and v["views"] >= n:
                row["recent"] = round((v["views"]-n)*3600/diff, 2)
        out.append(row)
        if not cohort or fmt == "live":
            continue
        for t, n in v["samples"]:
            h = (t-v["published"])/3600
            b = band(h)
            if h >= .5 and b and 0 <= now-t < 30*DAY:
                groups[cohort, b][vid].append((h, n/h, origin=="manual"))
    for row in out:
        if row["rate"] is None or not row["band"] or row["format"]=="live" or not row["cohort"]:
            row["reason"]="age" if row["format"]!="live" and row["cohort"] else "format"
            continue
        if not 0 <= now-w["at"] < 36*3600:
            row["reason"]="stale"
            continue
        peers = groups[row["cohort"], row["band"]]
        # One nearest historical observation per OTHER video, not one vote per poll.
        age = (w["at"]-row["published"])/3600
        nearest = [min(values, key=lambda x: abs(x[0]-age))
                   for vid,values in peers.items() if vid != row["id"]]
        aligned = [x for x in nearest if age/1.5 <= x[0] <= age*1.5]
        refs = [x[1] for x in aligned]
        row["n"] = len(refs)
        if len(refs)<4:
            continue
        baseline = median(refs)
        if baseline<=0:
            row["reason"]="zero"
            continue
        pace = row["views"]/age
        ratio = pace/baseline
        mad = median(abs(x-baseline) for x in refs)
        provisional = row["origin"] in ("unknown","hint")
        # A small or unverified group requires a larger effect. Reject noisy baselines.
        threshold = max(3 if provisional else 2.5 if len(refs)<6 else 2, 1 + 3*mad/baseline)
        reason = "normal"
        if row["views"]<100:
            reason="small"
        elif ratio >= threshold:
            reason="high"
        if row["recent"] is not None and row["recent"]==0 and row["early"]:
            reason="flat"
        signal = reason=="high"
        confirmed = row["manual"] and all(x[2] for x in aligned)
        confidence = "provisional" if provisional else "limited" if len(refs)<6 else "supported"
        row.update(baseline=round(baseline, 4), multiple=round(ratio, 2),
                   signal=signal, confirmed=confirmed, confidence=confidence,
                   reason=reason, threshold=round(threshold,2))
    return out


def opportunities(rows, own, poker, lang, topics):
    fa = lang == "fa"
    own_titles = [clean(t) for t in own]
    glossary = POKER if poker else []
    # User's own topic labels work in any niche. Keep their wording local.
    grouped = defaultdict(list)
    prompts = {}
    recurring = Counter()
    for row in rows:
        t = clean(row["title"])
        if t in own_titles:
            continue
        found = False
        for label, en, aliases, exercise in glossary:
            keys = aliases.split("|")
            if not any(contains(t, x) for x in keys):
                continue
            found = True
            if any(contains(o, x) for x in keys for o in own_titles):
                continue
            key = label if fa else en
            prompts[key] = exercise if fa else ""
            grouped[key].append(row)
        if found:
            continue
        for topic in topics:
            tokens = {x for x in base.words(topic) if x not in STOP and len(x)>1}
            if len(tokens) >= 2 and len(tokens & set(t.split())) >= max(2, len(tokens)*.6):
                if not any(len(tokens & set(o.split())) >= max(2, len(tokens)*.6) for o in own_titles):
                    grouped[topic].append(row)
                found = True
                break
        if found or poker:
            continue
        tokens = t.split()
        phrases = {a+" "+b for a,b in zip(tokens, tokens[1:]) if all(
            len(x)>1 and not x.isdigit() and x not in STOP for x in (a,b))}
        for phrase in sorted(phrases):
            if not any(contains(o, phrase) for o in own_titles):
                recurring[phrase] += 1
                grouped[phrase].append(row)
    result = []
    for key, items in grouped.items():
        if key in recurring and recurring[key] < 2:
            continue
        best = max(items, key=lambda x: (x["signal"], x["multiple"] or 0, x["published"]))
        channels = len({v["cid"] for v in items})
        signals = sum(v["signal"] for v in items)
        proven = sum(v["signal"] and v.get("confirmed",False) for v in items)
        prompt = prompts.get(key) or (
            f"«{key}» را با دو مثال متفاوت توضیح بده و قبل از پاسخ از مخاطب بخواه یکی را انتخاب کند."
            if fa else f"Test {key} with two contrasting examples. Let viewers choose before revealing why.")
        result.append(dict(topic=key, idea=prompt, count=len(items), channels=channels,
                           signals=signals, confirmed=proven, source=best, score=proven*5+signals*2+channels*3+min(5,len(items))))
    result.sort(key=lambda i: (-i["score"], -i["source"]["published"], i["topic"]))
    chosen = []
    for item in result:
        if not any(x["source"]["id"] == item["source"]["id"] and
                   set(base.words(item["topic"])) & set(base.words(x["topic"])) for x in chosen):
            chosen.append(item)
    return chosen[:12]


def summary(p, s, records, now):
    catalog_items=catalog.build(p,records,s)["items"]
    own = {v["id"] or v["title"]:v["title"] for v in catalog_items}
    def mentions_poker(x):
        return "پوکر" in x or "poker" in x.casefold()
    poker = peer_review.choose_domain(p,mentions_poker(p["name"]) or sum(map(mentions_poker,own.values())) >= max(2, len(own)/4))
    default = {"fa":"آموزش پوکر تگزاس هولدم", "en":"Texas Holdem poker strategy"} if poker else {}
    ratings = peer_review.assessments(p,s,now)
    candidates = peer_review.shortlist(s,ratings)
    channels, rows, excluded = [], [], []
    ctx=peer_review.context(p,s)
    ctx["poker"]=ctx["poker"] or poker
    mine=dict(s["own"])
    latest=connection.latest(p,mine)
    if latest:
        at=int(datetime.fromisoformat(latest["at"]).timestamp())
        if latest["source"] in ("analytics","worker"):
            hist=[v for v in mine.get("history",[]) if v[0]<at]
            hist.append([at,latest["views"],latest["subscribers"]])
            mine.update(name=p["name"],id=p["channel_id"],at=at,subs=latest["subscribers"],
                        views=latest["views"],videos=latest["videos"],history=hist,error=None)
        mine["source"]=latest["source"]
    elif mine:
        mine={}
    for w in [mine, *s["watched"].values()]:
        if not w:
            continue
        channels.append({**{k:v for k,v in w.items() if k not in ("items","history")},
                         "day":growth(w, 1), "week":growth(w, 7), "observations":len(w.get("history", []))})
        if w is not mine:
            review = ratings[w["id"]]
            channels[-1]["review"] = review
            if review["status"] not in ("inactive","blocked","empty","unavailable","offtopic"):
                relevant=[]
                for v in w["items"]:
                    reason,cue=peer_review.topic_evidence(ctx,v)
                    if reason=="match":relevant.append(dict(v,topic_cue=cue))
                    else:excluded.append(dict(id=v["id"],cid=w["id"],title=v["title"],channel=w["name"],reason=reason))
                rows.extend(analyze(dict(w,items=relevant), s["formats"], now))
    fresh = [x for x in rows if 0 <= now-x["published"] <= 90*DAY and 0 <= now-x["observed"] < 36*3600]
    alerts = [x for x in rows if x["early"] and x["signal"]]
    # Manual references are a fallback for peers without a successful API scan.
    references = []
    for item in s.get("references", {}).values():
        w = s["watched"].get(item["cid"])
        if not w or w.get("at") or ratings[w["id"]]["status"]=="blocked":
            continue
        published = int(datetime.fromisoformat(item["published"]).replace(tzinfo=timezone.utc).timestamp())
        if 0 <= now-published <= 90*DAY and peer_review.video_topic(ctx,item)=="match":
            references.append(dict(id=item["id"], title=item["title"], cid=item["cid"], channel=w["name"],
                                   published=published, signal=False, multiple=None, format="unknown", reference=True))
    ideas = opportunities(fresh+references, [t for row in catalog_items for t in row["aliases"]], poker, p["lang"], p["topics"])
    reviewed = list(s.get("reviews",{}).values())
    return dict(channels=channels, videos=rows, excludedVideos=excluded, ideas=ideas, ownTitles=len(own), references=len(references),
                candidates=candidates,
                review=dict(at=s.get("reviewed"), checked=sum(bool(c["review"]["checked"]) for c in candidates),
                            batch=len(reviewed), unavailable=sum(bool(x.get("error")) for x in reviewed),
                            sampled=sum(len(x.get("rows",[])) for x in reviewed),
                            total=len(candidates), states=dict(Counter(c["review"]["status"] for c in candidates)),
                            tracked=dict(Counter(ratings[k]["status"] for k in s["watched"]))),
                formats=dict(Counter(x["origin"] for x in rows)),
                queries=s["queries"] or default, searched=s.get("searched"), scanned=s.get("scanned"),
                interval=s["interval"], next=s["next"], weekly=s.get("weekly",False), error=s.get("error"),
                total=len(s["watched"]), early=sum(x["early"] for x in rows),
                earlySignals=len(alerts), signals=sum(x["signal"] for x in rows), verified=sum(x["signal"] and x["confirmed"] for x in rows))
