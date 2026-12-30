"""Profile-local collaboration leads, separate from active competitors and their schedule."""
import re
from . import base, google, peer_review as review

MAX_LEADS = 20
SUBJECT = re.compile(r"\b(?:پوکر\w*|هولدم|پری فلاپ|بلوف|poker\w*|hold ?em|preflop|pot odds|bluff\w*)\b")
LESSON = re.compile(r"\b(?:صفر تا صد|چطوری|یاد بگیر\w*|how to|tutorials?)\b")


def path(p):
    return base.profile_dir(p["slug"]) / "partners.json"


def book(p):
    data = base.read(path(p), dict(channel_id=p["channel_id"], leads=[]))
    if data.get("channel_id") != p["channel_id"]:
        raise ValueError("فهرست همکاری متعلق به کانال دیگری است. / Collaboration profile mismatch.")
    if not isinstance(data.get("leads"), list):
        raise ValueError("Invalid collaboration list.")
    return data


def compact(v, at):
    return dict(id=v["id"], title=v["title"], views=v["views"], published=v["published"],
                teaching=v.get("teaching", False), promotion=v.get("promotion", False), at=at)


def suitable(ctx, v):
    # Strong same-language title evidence only. A matching channel name isn't enough.
    title = review.norm(v["title"].split("#", 1)[0])
    if not title or v.get("promotion") or review.CTA.search(title):
        return False
    if bool(review.SCRIPT.search(title)) != (ctx["lang"] == "fa"):
        return False
    if ctx["poker"]:
        if ctx["block"] and re.search(r"\b(?:تقلب|cheat\w*|شرطبندی|سایت بت)\b", title):
            return False
        return bool(SUBJECT.search(title))
    return bool(ctx["terms"] & set(title.split()))


def lesson(v):
    from . import intent
    return intent.classify(v)["kind"]=="lesson"


def collect(p, s, result, data, now):
    ctx = review.context(p, s)
    if data.get("query") and not ctx["poker"]:
        ctx["terms"] |= set(base.words(data["query"])) - review.STOP
    pool = {}
    denied = {p["channel_id"], *s.get("hidden", [])}
    for c in result["channels"] + result["candidates"]:
        if (c.get("review") or {}).get("status") == "blocked":
            denied.add(c["id"])

    def add(info, videos, at, uploads=False):
        cid = info["id"]
        if ctx["block"] and (info.get("operator") or review.operator(info["name"]) or
                             re.search(r"\b(?:کازینو\w*|casino|slots)\b", review.norm(info["name"]))):
            denied.add(cid)
        entry = pool.setdefault(cid, dict(id=cid, name=info["name"], at=0, items={}, active=None))
        if at >= entry["at"]:
            entry.update(name=info["name"], subs=info.get("subs"), at=at)
        if uploads and at >= entry.get("uploadsAt", 0):
            active = sum(0 <= now-v["published"] <= review.WINDOW for v in videos)
            entry.update(uploadsAt=at, active=active if videos and 0 <= now-at < review.FRESH else None)
        for v in videos:
            if at >= entry["items"].get(v["id"], {}).get("at", 0):
                entry["items"][v["id"]] = compact(v, at)
        if info.get("video") and info.get("example"):
            entry["hit"] = dict(id=info["video"], title=info["example"])

    for c in s["candidates"]:
        proof = s.get("reviews", {}).get(c["id"], {})
        add(c, proof.get("rows", []), proof.get("at") or s.get("searched", 0), bool(proof.get("rows")))
    for w in s["watched"].values():
        if w.get("at"):
            add(w, w["items"], w["at"], True)
    for c in data.get("popular", []):
        add(c, c["items"], data["searched"])
    for lead in data["leads"]:
        if lead.get("issue") == "blocked" and lead.get("id"):
            denied.add(lead["id"])
        if lead.get("snapshot"):
            c = lead["snapshot"]
            add(c, c["items"], c["at"], True)
    for cid, entry in pool.items():
        videos = list(entry.pop("items").values())
        if ctx["block"] and sum(bool(v.get("promotion")) for v in videos) >= max(2, len(videos)*.4):
            denied.add(cid)
        matches = [v for v in videos if suitable(ctx, v)]
        matches.sort(key=lambda v: (-v["views"], -v["published"]))
        entry.update(count=len(matches), best=matches[0] if matches else None,
                     educational=any(lesson(v) for v in matches), tracked=cid in s["watched"])
        hit = entry.get("hit")
        if hit:
            # Search results may lie outside the uploads sample. Never infer a counter.
            entry["hit"] = next((v for v in matches if v["id"] == hit["id"]), hit)
            if not suitable(ctx, hit):
                entry.pop("hit")
    return pool, denied


def summary(p, s, result, now):
    try:
        data = book(p)
    except (ValueError, AttributeError):
        return dict(leads=[], more=[], error=True)
    pool, denied = collect(p, s, result, data, now)
    pinned, leads = set(), []
    for lead in data["leads"]:
        cid = lead.get("id")
        pinned.add(cid)
        if cid in denied:
            continue
        row = dict(name=lead.get("name") or lead["handle"], handle=lead["handle"],
                   issue=lead.get("issue"), verified=lead.get("verified"))
        if lead.get("issue") != "blocked":
            row.update(pool.get(cid, {}))
        leads.append(row)
    more = [e for cid, e in pool.items() if cid not in pinned | denied and
            (e["educational"] or e.get("hit") and lesson(e["hit"]))]
    more.sort(key=lambda e: (not bool(e["active"]), -(e["best"] or {}).get("views", -1), e["name"]))
    return dict(leads=leads, more=more, searched=data.get("searched"), checked=data.get("checked"),
                query=data.get("query") or s["queries"].get(base.get_profile(p["slug"])["lang"], ""))


def search(p, data, topic, get, now):
    from . import rivals
    lang = base.get_profile(p["slug"])["lang"]
    term = rivals.queries({lang:topic})[lang]
    rows = get("search", part="snippet", type="video", q=term, order="viewCount",
               relevanceLanguage=lang, maxResults=40)
    owners = {}
    for row in rows:
        sn = row.get("snippet", {})
        cid, vid = sn.get("channelId", ""), row.get("id", {}).get("videoId", "")
        if (rivals.CID.fullmatch(cid) and rivals.VID.fullmatch(vid) and cid != p["channel_id"]
                and sn.get("liveBroadcastContent", "none") == "none"):
            owners[vid] = cid
    grouped = {}
    for v in rivals.video_details(get, owners, now):
        if not v["live"]:
            grouped.setdefault(owners[v["id"]], []).append(compact(v, now))
    found = []
    if grouped:
        for ch in get("channels", part="snippet,statistics", id=",".join(grouped), maxResults=50):
            if ch["id"] in grouped:
                found.append(dict(**rivals.pack(ch), items=grouped[ch["id"]],
                                  operator=review.operator(ch.get("snippet", {}).get("customUrl", ""))))
    data.update(query=term, searched=now, popular=found)


def check(p, s, leads, get, now):
    from . import rivals
    ctx = review.context(p, s)
    for lead in leads:
        key = rivals.channel_key(lead["handle"])
        rows = get("channels", part="snippet,statistics,contentDetails", **key)
        if len(rows) != 1 or not rivals.CID.fullmatch(rows[0].get("id", "")):
            lead["issue"] = "missing"
            continue
        ch = rows[0]
        cid = ch["id"]
        if lead.get("id") and cid != lead["id"]:
            lead["issue"] = "changed"
            continue
        if cid == p["channel_id"]:
            raise ValueError("این کانال خودت است. / This is your own channel.")
        info = rivals.pack(ch)
        if ctx["block"] and any(review.operator(t) for t in (info["name"], ch["snippet"].get("customUrl", ""))):
            lead["issue"] = "blocked"
            continue
        if not ch.get("contentDetails", {}).get("relatedPlaylists", {}).get("uploads"):
            lead["issue"] = "missing"
            continue
        hits = [c.get("video", "") for c in s["candidates"] if c["id"] == cid]
        hits += [lead.get("video", "")]
        try:
            videos = rivals.public_videos(get, ch, [], now, limit=48, extra_ids=hits)
        except google.GoogleError as error:
            if error.status not in (400, 404):
                raise
            lead["issue"] = "missing"
            continue
        public = [compact(v, now) for v in videos if not v["live"]]
        if ctx["block"] and sum(v["promotion"] for v in public) >= max(2, len(public)*.4):
            lead["issue"] = "blocked"
            continue
        snapshot = dict(**info, items=public, at=now)
        hit = next((v for v in public if v["id"] in hits), None)
        if hit:
            snapshot.update(video=hit["id"], example=hit["title"])
        lead.update(id=cid, name=info["name"], verified=now, snapshot=snapshot, issue=None)


def refresh(p, s, action, d, now):
    from . import rivals
    data = book(p)
    if action == "rival_partner_search":
        topic = d.get("topic", "")
        rivals.queries({"fa": topic})
        search(p, data, topic, rivals.get_reader(p)[0], now)
    else:
        handle = d.get("peer", "").strip()
        leads = data["leads"]
        if handle:
            key = rivals.channel_key(handle)
            if "forHandle" not in key:
                raise ValueError("نام کاربری با @ لازم است. / Use a channel @handle.")
            handle = key["forHandle"]
            selected = [x for x in leads if x["handle"].casefold() == handle.casefold()]
            if not selected:
                if len(leads) >= MAX_LEADS:
                    raise ValueError("فهرست همکاری پر است. / Collaboration list is full.")
                leads.append(dict(handle=handle))
                selected = leads[-1:]
        else:
            selected = leads
        if not selected:
            raise ValueError("نام کاربری وارد کن. / Enter a channel handle.")
        check(p, s, selected, rivals.get_reader(p)[0], now)
        if not handle:
            data["checked"] = now
        ids = [x["id"] for x in leads if x.get("id")]
        if len(ids) != len(set(ids)):
            raise ValueError("کانال تکراری است. / Duplicate channel.")
    base.save(path(p), data)
