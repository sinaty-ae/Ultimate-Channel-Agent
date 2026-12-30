"""Local editorial research. No network, label changes or saved recommendations."""
from collections import defaultdict
import math
import re
from statistics import median
import time

from . import (base, catalog, metrics, partners, peer_intel, peer_review as review,
               radar, rival_analysis as ra, rivals, thumbnails)

DAY = review.DAY
SCOPES = ("direct", "watch", "reference")
FORMATS = ("short", "long")
# Extra evidence phrases and original exercises. Shared multilingual aliases use the
# same canonical keys as the radar. Avoid treating a general hashtag as coverage.
DETAILS = [
    ("حداقل دفاع", "Minimum defence", "mdf|minimum defense frequency|حداقل دفاع|حداقل فرکانس دفاع",
     "با تغییر اندازهٔ شرط، سهم دفاع از کل رنج را روی یک نمودار نشان بده."),
    ("تاپ‌پر", "Top pair", "top pair|تاپ پر|تاپ پیر",
     "فقط کیکر را عوض کن. با همان جفت روی ریور، باز هم کال می‌کنی؟"),
    ("شناخت سبک حریف", "Opponent profiles", "vpip|pfr|tag lag|سبک بازی حریف|سبک بازی حریفت|سبک حریف",
     "دو حریف با تعداد دست‌های یکسان نشان بده. کدام‌یک بیشتر وارد پات می‌شود و کدام‌یک بیشتر رِیز می‌کند؟"),
    ("آموزش یک‌دقیقه‌ای", "One minute lesson", "یک دقیقه|یه دقیقه|یک دقیقه ای|۶۰ ثانیه|60 seconds|one minute",
     "با مسیر حرکت یک ژتون، از بلایند تا ریور را در یک دست فرضی روایت کن."),
    ("اصطلاحات پوکر", "Poker terms", "اصطلاحات|poker terms|poker glossary",
     "صدا را روی یک دست فرضی قطع کن. برای سه حرکت روی میز چه اسمی می‌گذاری؟"),
    ("تصمیم روی باتن", "On the button", "باتن|button position|on the button|from the button",
     "همان دست را یک بار روی باتن و بار دیگر از صندلی اول نشان بده. چه چیزی عوض شد؟"),
    ("احتمال در پوکر", "Poker probability", "احتمال|احتمالات|شانس برد|ریاضیات پوکر|probability|poker math",
     "با یک کارت باقی‌مانده، چند کارت واقعاً به نفع توست؟ قبل از شمارش، از مخاطب تخمین بخواه."),
    ("هدزآپ", "Heads up", "هدز آپ|هدزاپ|heads up",
     "یک دست دو نفره بساز. چرا نفر اول قبل و بعد از فلاپ عوض می‌شود؟"),
    ("تورنمنت بانتی", "Bounty events", "بانتی|bounty|pko|پی کی او",
     "ساختار حذف بازیکن در دو تورنمنت فرضی معمولی و بانتی را کنار هم نشان بده."),
    ("چارت شروع", "Starting chart", "چارت پوکر|چارت دست|چارت شروع|starting hand chart|preflop chart",
     "روی چارت خالی فقط یک صندلی را تغییر بده. کدام خانه‌ها باید عوض شوند؟"),
    ("دراو رنگ", "Flush decisions", "فلاش دراو|دراو رنگ|flush draw",
     "یک کارت دل دیگر روی میز بگذار. این کارت برای هر دو بازیکن خوب است؟"),
    ("جفت آس", "Pocket aces", "پاکت ایس|دو آس|دو اس|pocket aces|aces",
     "دو آس را روی دو فلاپ مختلف نشان بده. روی کدام میز باید محتاط‌تر بود؟"),
    ("جفت شاه", "Pocket kings", "پاکت شاه|دو شاه|پاکت کینگ|pocket kings",
     "روی فلاپ آس می‌آید. چه شواهدی برای تصمیم با جفت شاه لازم است؟"),
    ("آل‌این", "All-in", "آل این|ال این|آلین|all in|allin",
     "دو استک متفاوت را جلوی یک آل‌این یکسان بگذار. کدام اطلاعات قبل از تصمیم مهم است؟"),
]
PROMPTS = {radar.normalized(en): exercise for _, en, _, exercise in ra.POKER + DETAILS}


def visible(text):
    return re.sub(r"(?<!\w)#[\w\u200c]+", " ", str(text or "")).strip()


def number(x):
    return type(x) in (float, int) and math.isfinite(x) and x >= 0


def vocabulary(poker, videos, profile, lang):
    known, shared = radar.vocabulary(poker, videos, lang)
    aliases = {k:k for k,(_,source) in known.items() if source == "phrase"}
    if poker:
        for fa, en, phrases, _ in DETAILS:
            key = radar.normalized(en)
            known.setdefault(key, (fa if lang == "fa" else en, "dictionary"))
            for part in [fa, en, *phrases.split("|")]:
                aliases[radar.normalized(part)] = key
    else:
        # Also recognize niche terms supplied by this profile on small samples.
        for term in profile["topics"]:
            key = radar.normalized(term)
            if 1 <= len(key.split()) <= 4 and len(key) >= 3 and key not in radar.NOISE:
                known[key] = (term, "profile")
                aliases[key] = key

    # Shared topic labels prefer the longest phrase. Profile labels may overlap.
    index=radar.PhraseIndex(aliases,4)
    def tags(t):
        tokens=radar.normalized(visible(t)).split()
        keys={k for k,_ in shared.scan(tokens)}
        keys.update(k for k,_ in index.scan(tokens,overlap=True) if k)
        return sorted(keys)
    return known, tags


def peer_rows(state, report, peers, scope, now, own_ids):
    """Match the radar's approved uploads, or the separately labelled watch list."""
    found = {}
    def add(cid, name, video, at):
        vid, pub = video.get("id"), video.get("published")
        if (not catalog.VID.fullmatch(vid or "") or vid in own_ids or
                not number(at) or not number(pub) or not 0 <= now-at < review.FRESH or
                not now-review.WINDOW <= pub <= at or not video.get("title") or
                video.get("promotion") or video.get("music") or
                review.CTA.search(radar.normalized(video["title"]))):
            return
        if vid in found and found[vid]["at"] >= at:
            return
        fmt = video.get("format")
        if fmt == "post":
            return
        found[vid] = dict(id=vid, title=video["title"], cid=cid, channel=name, at=at,
                          published=pub, age=(at-pub)//DAY, ageNow=(now-pub)//DAY, own=False,
                          format=fmt if fmt in FORMATS else "unknown",
                          duration=video.get("duration"),live=bool(video.get("live") or fmt=="live"),
                          hint=bool(video.get("short_hint") or video.get("origin")=="hint"),
                          origin=video.get("origin"),
                          views=video.get("views") if number(video.get("views")) else None)

    if scope == "watch":
        watch = {c["id"]: c for c in report["channels"] if c.get("kind") == "direct"
                 and not c.get("error") and not c.get("operator") and
                 c.get("review", {}).get("status") in ("eligible", "quiet")}
        for v in report["videos"]:
            c = watch.get(v["cid"])
            if c:
                add(v["cid"], c["name"], v, c["at"])
    else:
        for c in peers:
            if c["group"] != scope:
                continue
            ids = set(c["matchIds"])
            for _, proof in peer_intel.records(state, c["id"]):
                for v in proof.get("rows", []):
                    if v.get("id") in ids:
                        add(c["id"], c["name"], v, proof["at"])
    return list(found.values())


def own_rows(profile, win):
    found = {}
    for v in win.get("items", []):
        if v.get("format") not in FORMATS or not v.get("title"):
            continue
        vid = v.get("id") or radar.identifier(v["title"], v["format"])
        found.setdefault(vid, dict(id=vid, title=v["title"], cid=profile.get("channel_id"),
            channel=profile["name"], format=v["format"], own=True,
            **{k:v.get(k) if number(v.get(k)) else None for k in ("views", "first24", "ctr", "per1k")}))
    return list(found.values())


def benchmark(rows):
    """Leave-one-out medians. Never pool channels, formats, report windows or ages."""
    groups = defaultdict(list)
    for v in rows:
        day = v.get("age", 0)
        band = "own" if v["own"] else ("0-7" if day <= 7 else "8-30" if day <= 30 else "31-90")
        # Newly published videos have incomparable exposure even within week one.
        if not v["own"] and day < 1:
            band = "early"
        # A tentative short is not a verified Short. Keep it out of the remaining unknown pool.
        signal=v.get("signal",{}).get("label")
        bucket="shortHint" if v["format"]=="unknown" and signal in ("likelyShort","possibleShort") else v["format"]
        groups[v["cid"],bucket,band].append(v)
    for (_, fmt, band), group in groups.items():
        first = sum(number(v.get("first24")) for v in group)
        metric = "first24" if band == "own" and first >= max(4, .75*len(group)) else "views"
        for v in group:
            values = [o[metric] for o in group if o is not v and number(o.get(metric))]
            val = v.get(metric)
            typical = median(values) if len(values) >= 3 else None
            ratio, flag = None, "thin"
            if number(val) and typical and band != "early":
                ratio = val / typical
                mad = median(abs(x-typical) for x in values)
                if len(values) >= 4 and ratio >= 2 and val-typical >= max(3*mad, 10):
                    flag = "outlier"
                else:
                    flag = "above" if ratio >= 1.25 else "usual"
            v.update(metric=metric, value=val, band=band, n=len(values), baseline=typical,
                     ratio=round(ratio, 3) if ratio is not None else None, flag=flag,
                     tentative=fmt in ("unknown","shortHint"))
    rows.sort(key=lambda v:(v["ratio"] is None, -(v["ratio"] or 0), -v.get("at",0), v["id"]))


def med(rows):
    values = [v["ratio"] for v in rows if v["ratio"] is not None]
    return round(median(values), 2) if values else None


def title_patterns(rows):
    tests = {
        "question": lambda t: "?" in t or "؟" in t,
        "number": lambda t: any(c.isdigit() for c in t),
        "compact": lambda t: len(t) <= 45,
        "contrast": lambda t: bool(re.search(r"\b(یا|در برابر|مقابل|or|vs|versus)\b", radar.normalized(t))),
        "lesson": lambda t: bool(review.TEACH.search(radar.normalized(t))),
    }
    out = []
    eligible = [v for v in rows if v["ratio"] is not None]
    for key, test in tests.items():
        yes = [v for v in eligible if test(visible(v["title"]))]
        positive = {v["id"] for v in yes}
        no = [v for v in eligible if v["id"] not in positive]
        out.append(dict(key=key, count=len(yes), other=len(no), withIndex=med(yes),
                        withoutIndex=med(no), ready=min(len(yes),len(no)) >= 3,
                        examples=[v["id"] for v in yes[:3]]))
    return out



def proposal(key, name, lang, poker, followup, related):
    """Offer original prompts, never a competitor title as the script."""
    fa = lang == "fa"
    if poker and fa:
        title = {
            "all in":"با همین دست، کِی باید جلوی آل‌این فولد کنم؟",
            "flush decisions":"یه کارت تا فلاش مونده، چرا همیشه نباید کال کرد؟",
            "top pair":"تاپ‌پر روی ریور دارم، کیکر چقدر مهمه؟",
            "one minute lesson":"در یک دقیقه، از پخش کارت تا آخرین تصمیم پوکر",
            "opponent profiles":"دو حریف، دو عدد، کدوم بیشتر رِیز می‌کنه؟",
            "poker terms":"این سه کلمه پشت میز پوکر یعنی چی؟",
            "minimum defence":"جلوی این شرط چند درصد از رنجم رو حفظ کنم؟",
            "position":"همین دو کارت روی باتن، باز هم فولد می‌کنی؟",
            "pocket aces":"جفت آس روی دو فلاپ، کجا باید نگران باشم؟",
            "river decisions":"فقط کارت آخر عوض شد، هنوز کال می‌کنی؟",
            "counting outs":"کدوم آوتِ من به حریف هم کمک می‌کنه؟",
            "poker probability":"فقط یک کارت مونده، شانسم رو چطور حساب کنم؟",
        }.get(key, f"{name} در عمل، توی این دست چه تصمیمی می‌گیری؟")
        hook = PROMPTS.get(key, f"یک دست فرضی برای «{name}» بچین. قبل از نشان دادن نتیجه، دو انتخاب را به رأی بگذار.")
        outline = ["پیش از حرکت بازیکن، صحنه را متوقف کن.", "یک عامل را عوض کن و اثرش را بر هر دو گزینه توضیح بده.",
                   "برای تمرین، دست دیگری بچین و به بیننده فرصت فکر کردن بده."]
        cover = [name, "تو چی کار می‌کنی؟"]
    elif poker:
        title = f"How does {name.lower()} change your decision in this hand?"
        hook = f"Freeze a hand at the {name.lower()} decision and ask viewers to choose before the reveal."
        outline = ["Set the scene on the table.", "Compare two choices by changing one variable.", "Pause on a second example before revealing the reasoning."]
        cover = [name, "Your move?"]
    elif fa:
        title = f"{name} در عمل، اگر فقط یک چیز را عوض کنیم چه می‌شود؟"
        hook = f"برای «{name}» دو مثال واقعی انتخاب کن و از بیننده بخواه تفاوت را پیش‌بینی کند."
        outline = ["پرسش را با تصویر نشان بده.", "مثال‌ها را کنار هم مقایسه کن.", "با یک تمرین تازه تمام کن."]
        cover = [name, "فرقش کجاست؟"]
    else:
        title = f"What happens to {name} if we adjust one thing?"
        hook = f"Open with two examples of {name} and ask viewers to predict the difference."
        outline = ["Show the question.", "Compare the examples.", "Finish with a new exercise."]
        cover = [name, "Spot the difference"]
    if followup:
        outline[0] = ("با یک مثال تازه از درس قبلی شروع کن." if fa else "Revisit the previous lesson with a fresh example.")
    if related:
        outline.append(("پیوند با برنامهٔ کانال — " if fa else "Tie in the channel plan — ")+related)
    if poker and key=="flush decisions" and fa:
        hook = "روی تِرن چهار دل داری. اگه ریور هم دل باشه، حتماً دست تو برنده‌ست؟"
        outline = ["با دو کارت دل در دست و دو دل روی میز، قبل از ریور مکث کن.",
                   "یک بار با آس دل و یک بار با دل کوچک همان میز را نشان بده.",
                   "آوت‌های ظاهری را از کارت‌هایی که واقعاً برنده‌ات می‌کنند جدا کن.",
                   "مبلغ لازم برای کال را عوض کن و یک بار دیگر از مخاطب تصمیم بخواه."]
        cover = ["۹ آوت واقعی؟", "فلاش هم می‌بازه؟"]
    return dict(title=title, hook=hook, outline=outline, cover=cover)


def ideas_for(profile, library, own, peers, poker, lang):
    known, tags = vocabulary(poker, peers, profile, lang)
    covered, sources, schedule = defaultdict(list), defaultdict(list), {}
    for item in library:
        for key in {k for a in [item["title"], *item.get("aliases", [])] for k in tags(a)} | set(item.get("deep", [])):
            covered[key].append(dict(id=item.get("id"), title=item["title"]))
    for text in profile["topics"]:
        for k in tags(text):
            schedule.setdefault(k,text)
    for v in own + peers:
        v["topics"] = sorted(set(tags(v["title"])) | set(v.get("deep", [])))
        if not v["own"]:
            for key in v["topics"]:
                sources[key].append(v)
    ideas = []
    for key, proof in sources.items():
        if key not in known:continue  # A phrase may have lost its second eligible peer.
        name, origin = known[key]
        if key == "flush decisions" and lang == "fa":
            name = "فلاش و دراو رنگ"
        channels = {v["cid"] for v in proof}
        own_sample = [v for v in own if key in v["topics"]]
        gap = not covered[key] if library else None
        # A channel can contribute at most one median to the strength component.
        channel_scores = [med([v for v in proof if v["cid"] == cid]) for cid in sorted(channels)]
        channel_scores = [a for a in channel_scores if a is not None]
        measured = [v for v in proof if v["ratio"] is not None]
        # Cap each channel before aggregating. A single viral hit cannot cancel
        # several ordinary results or support every subject listed in a title.
        strength = median(min(2, x) for x in channel_scores) if channel_scores else 0
        lift_cap = 20 if len(channel_scores) >= 2 else 10
        if not any(len(v["topics"]) == 1 for v in measured):
            lift_cap //= 2
        recent = min(v.get("ageNow",v["age"]) for v in proof)
        parts = dict(breadth=min(30, 5*(len(channels)+len(channel_scores))),
                     depth=min(15, 2*len(proof)+3*len(measured)),
                     lift=min(lift_cap,round(10*strength)),
                     fresh=15 if recent <= 14 else 10 if recent <= 30 else 5,
                     gap=10 if gap else 0, fit=10 if key in schedule else 0)
        # Repeated description sentences support an idea but contribute at most
        # half as much as a title or a verified passage to peer evidence.
        focus=sum(key in v.get("direct",v.get("topics",[])) for v in proof)/len(proof)
        for part in ("lift","breadth","depth"):
            parts[part]=round(parts[part]*(.5+.5*focus))
        conflict = bool(channel_scores and min(channel_scores)<1 and max(channel_scores)>=1.25)
        confidence = ("limited" if len(channel_scores)<2 else "mixed" if conflict else
                      "explore" if any(v["tentative"] for v in measured) else "corroborated")
        idea = proposal(key,name,lang,poker,gap is False,schedule.get(key))
        # Bridge to a specific earlier lesson if the topic itself is new.
        bridge = None
        if poker and gap:
            adjacent = {
                "river decisions": ["counting outs", "hand ranges", "flop decisions"],
                "top pair": ["kicker", "pocket aces"], "flush decisions": ["counting outs"],
                "poker probability": ["counting outs"], "opponent profiles": ["hand ranges"],
                "on the button": ["position"], "minimum defence": ["hand ranges"],
                "three betting": ["starting hands","position"], "check raise":["bluffing"],
            }
            bridge = next((covered[a][0] for a in adjacent.get(key, []) if covered[a]),None)
        ideas.append(dict(key=key,name=name,origin=origin,gap=gap,confidence=confidence,
                          channels=len(channels),measuredChannels=len(channel_scores),parts=parts,
                          score=sum(parts.values()),recent=recent,
                          videos=[v["id"] for v in proof],covered=covered[key],measured=len(measured),
                          bridge=bridge,ownVideos=[v["id"] for v in own_sample],peerIndex=med(proof),ownIndex=med(own_sample),
                          ownMeasured=sum(v["ratio"] is not None for v in own_sample), **idea))
    return sorted(ideas, key=lambda x:(-x["score"],-x["channels"],x["recent"],x["key"]))


def poker_domain(profile,state,library):
    return review.choose_domain(profile,review.context(profile,state)["poker"] or sum(
        "poker" in v["title"].casefold() or "پوکر" in v["title"]
        for v in library)>=max(2,len(library)/4))


@base.text_analysis
def report(p, d, context=None):
    scope = d.get("scope","direct")
    if scope not in SCOPES or d.get("online"):
        raise ValueError("Select a local source")
    now = int(time.time())
    profile = base.get_profile(p["slug"])
    connected = profile["slug"] != "demo" and bool(profile.get("channel_id"))
    state = rivals.state(profile) if connected else {}
    records = metrics.history(profile)
    windows = {metrics.window_key(r): r for r in records}
    selected = d.get("window") or next(iter(windows), "")
    if selected and selected not in windows:
        raise ValueError("Unknown interval")
    win = windows.get(selected, {})
    library = catalog.build(profile, records, state)["items"]
    own = own_rows(profile, win)
    peers, poker = [], False
    if connected:
        poker = poker_domain(profile,state,library)
        summary = ra.summary(profile, state, records, now)
        summary["partners"] = partners.summary(profile, state, summary, now)
        # Watch scope consumes only explicitly followed channels, never discovery candidates.
        board = {"peers":[]} if scope=="watch" else radar.analyze(profile, state, summary, records, now)
        peers = peer_rows(state,summary,board["peers"],scope,now,{v["id"] for v in library+own})
    from . import decisions
    info = decisions.prepare(profile,records,state,library,own,peers,poker,p["lang"],context)
    from . import evidence
    cached=evidence.book(profile)["items"]
    peers = [v for v in peers if v["format"] != "live" and not cached.get(v["id"],{}).get("unavailable")]
    if context is not None:
        context.update(info)
    for group in (peers, own):
        benchmark(group)
        for v in group:
            try:
                v["image"] = bool(thumbnails.read(profile,v["id"]))
            except (ValueError, OSError):
                v["image"] = False
    ideas = ideas_for(profile, library, own, peers, poker, p["lang"])
    slices = {fmt:[v for v in own if v["format"]==fmt] for fmt in FORMATS}
    for v in peers:
        slices.setdefault(v["cid"],[]).append(v)
    return dict(scope=scope,window=selected,windows=[dict(key=k,start=w["start"],end=w["end"],
                source=w["source"]) for k,w in windows.items()],library=len(library),own=own,
                peers=peers,ideas=ideas,channels=len({v["cid"] for v in peers}),
                observed=max((v["at"] for v in peers), default=None),
                gaps=sum(x["gap"] is True for x in ideas),
                patterns=dict(own=title_patterns(own),peers=title_patterns(peers),
                              slices={k:title_patterns(rows) for k,rows in slices.items()}))
