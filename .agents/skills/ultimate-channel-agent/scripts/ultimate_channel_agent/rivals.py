"""Per-profile competitor watchlist. All network traffic uses the existing verified reader."""
import html
import json
import re
import time
from datetime import datetime, date, timezone
from urllib.parse import unquote
from . import base, connection, google, metrics, rival_analysis, peer_review, partners

CID = re.compile(r"UC[a-zA-Z0-9_-]{22}")
VID = re.compile(r"[a-zA-Z0-9_-]{11}")
MAX_TRACKED = 24
DAY = 86400
ONLINE = {"rival_discover", "rival_add", "rival_scan", "rival_start", "rival_review", "rival_partner_check", "rival_partner_search"}
KINDS = ("direct", "indirect")
INTERVALS = (0, 60, 360, 1440)


def path(p):
    return base.profile_dir(p["slug"]) / "rivals.json"


def state(p):
    connection.check_profile(p)
    s = base.read(path(p))
    if s is None:
        return dict(version=1, channel_id=p["channel_id"], watched={}, candidates=[],
                    interval=0, next=None, own={}, queries={}, hidden=[], formats={})
    if s.get("channel_id") != p["channel_id"] or s.get("version") != 1:
        raise ValueError("فهرست رقبا متعلق به این کانال نیست. / Watchlist mismatch.")
    return s


def save(p, s):
    base.save(path(p), json.dumps(s, ensure_ascii=False, separators=(",", ":"), allow_nan=False))


def channel_key(value):
    value = unquote(value.strip()).rstrip("/")
    value = re.sub(r"^https://(?:www\.|m\.)?youtube\.com/(?:channel/)?", "", value)
    if CID.fullmatch(value):
        return {"id": value}
    if re.fullmatch(r"@[\w.\-·\u200c]{1,60}", value):
        return {"forHandle": value}
    raise ValueError("شناسهٔ UC یا ‎@handle کانال را وارد کن. / Enter a UC ID or @handle.")


class SearchPage(list):
    """Keep a single continuation in memory. Never include it in a receipt."""
    def __init__(self,result):
        super().__init__(result.get("items",[]))
        self.next_page=result.get("nextPageToken")


def get_reader(p):
    token, mine = connection.session(p)
    def read(endpoint, **params):
        response=google.request(google.DATA + endpoint, params, token)
        return SearchPage(response) if endpoint=="search" else response.get("items",[])
    return read, mine


def title(v):
    return html.unescape(v.get("snippet", {}).get("title", "")).strip()[:150]


def counts(ch):
    stats = ch.get("statistics", {})
    def n(key):
        return base.number(stats.get(key), integer=True)
    return dict(subs=None if stats.get("hiddenSubscriberCount") else n("subscriberCount"),
                views=n("viewCount"), videos=n("videoCount"))


def pack(ch):
    return dict(id=ch["id"], name=title(ch) or ch["id"], **counts(ch))


def queries(d):
    result = {}
    for lang in ("fa", "en"):
        value = " ".join(d.get(lang, "").split())
        if len(value) > 90:
            raise ValueError("عبارت جست‌وجو حداکثر ۹۰ نویسه / Search up to 90 characters")
        if value:
            result[lang] = value
    if not result:
        raise ValueError("یک موضوع عمومی وارد کن. / Enter a public search topic.")
    return result


def discover(p, s, q, get, now, orders=("relevance",), variants=(), progress=None, steps=None, skip_ids=(), screening=None, sources=(), reserves=(), deep=False, extend=False):
    # Only the visible public search terms leave this machine. Never upload notes or analytics.
    language = base.get_profile(p["slug"])["lang"]
    evidence, highlights, terms_by_video = {}, {}, {}
    from . import horizons, precision, discovery_health
    continuations={}
    passed=set()
    encountered=set(skip_ids)
    def screen(cid):
        return discovery_health.gate(cid,evidence,labels,profiles,linked,q,screening) if screening else None
    routes,labels,profiles,linked = {},{},{},{}
    def profile_hit(cid,sn,route,lang,term):
        if not CID.fullmatch(cid) or cid==p["channel_id"]:return
        name=html.unescape(sn.get("title","")).strip()[:150]
        labels[cid]=name
        profiles[cid]=name+" "+sn.get("description","")[:500]
        evidence.setdefault(cid,{}).setdefault(None,(lang,name or cid))
        terms_by_video.setdefault((cid,None),term)
        routes.setdefault(cid,{})[route]=None
    jobs = steps or ([dict(lang=lang,term=term,mode=order) for lang,term in q.items() for order in orders]
                     + [dict(lang=lang,term=term,mode="relevance") for lang,term in variants])
    if progress:
        progress("search",0,len(jobs))
    for index,step in enumerate(jobs,1):
        lang,term,order=step["lang"],step["term"],step["mode"]
        params=dict(part="snippet",type="video",q=term,relevanceLanguage=lang,
                    order="viewCount" if order=="archive" else order,maxResults=40 if len(orders)==1 else 20)
        if steps:
            from . import pathways
            params=horizons.params(step,now)
            if step.get("firstPage"):params["pageToken"]=continuations.pop(step["firstPage"])
            pathways.debit(p,step,now)
        rows=get("search",**params)
        if progress:
            progress("search",index,len(jobs))
        touched=set()
        for row in rows:
            sn = row.get("snippet", {})
            cid = sn.get("channelId", "")
            if steps and order=="channel":
                target=row.get("id",{}).get("channelId","")
                if not cid or target==cid:
                    profile_hit(target,sn,step["id"],lang,term)
                    if target in evidence:touched.add(target)
                continue
            vid = row.get("id", {}).get("videoId", "")
            if (not CID.fullmatch(cid) or not VID.fullmatch(vid) or cid == p["channel_id"]
                    or sn.get("liveBroadcastContent") == "upcoming"):
                continue
            touched.add(cid)
            evidence.setdefault(cid, {}).setdefault(vid,(lang,title(row)))
            terms_by_video.setdefault((cid,vid),term)
            if steps:
                routes.setdefault(cid,{}).setdefault(step["id"],vid)
                if sn.get("channelTitle"):labels[cid]=sn["channelTitle"][:150]
            if len(orders)>1:
                highlights.setdefault(cid, {}).setdefault(order, vid)
        if steps:
            # Repeats only regain eligibility if new evidence clears a previous rejection.
            admitted={cid for cid in touched-set(skip_ids)-passed if not screen(cid)}
            new=(touched-encountered)|admitted
            encountered.update(touched)
            passed.update(admitted)
            step.update(freshAtSearch=len(new),passed=len(admitted),
                        cause=discovery_health.opportunity(len(new),len(admitted)))
            next_page=getattr(rows,"next_page",None)
            if deep and isinstance(next_page,str) and next_page and not step.get("firstPage"):
                continuations[step["id"]]=next_page
            discovery_health.next_slot(steps,index-1,reserves,continuations,deep)
    if steps and sources:
        expansion={}
        refs,link_count=horizons.linked(get,sources,p["channel_id"],skip_ids,
                                       extend=extend,context=screening,queries=q,stats=expansion)
        for ch,src in refs:
            cid=ch["id"]
            profile_hit(cid,ch.get("snippet",{}),"network",next(iter(q)),next(iter(q.values())))
            linked[cid]=src
        s["network"]=dict(**expansion,seeds=len(sources),references=link_count,resolved=len(linked),
                          links=[dict(id=k,name=labels[k],origin=v) for k,v in linked.items()])
    hits = []
    ids = [cid for cid in evidence if cid not in skip_ids]
    if steps:
        # Keep counts and term attribution without requesting metadata for known IDs.
        s["seen_routes"]={cid:routes[cid] for cid in evidence if cid in skip_ids}
        s["cut"]={}
        if screening:
            for cid in ids:
                reason=screen(cid)
                if reason:
                    # Only save the public snippet name and, for topic drift, a short video title.
                    example=next((t for v,(_,t) in evidence[cid].items() if v and t),None)
                    s["cut"][cid]=dict(reason=reason,routes=routes[cid],name=labels.get(cid,""),
                                       source=linked.get(cid),sample=example if reason=="drift" else None)
            ids=[cid for cid in ids if cid not in s["cut"]]
    returned=set()
    if progress:
        progress("channels",0,len(ids))
    for i in range(0, len(ids), 50):
        batch = ids[i:i+50]
        for ch in get("channels", part="snippet,statistics", id=",".join(batch), maxResults=50):
            cid = ch["id"]
            if cid not in batch:
                continue
            returned.add(cid)
            examples = [(v,r) for v,r in evidence[cid].items() if v] or list(evidence[cid].items())
            lang = max(q, key=lambda x: sum(l == x for _, (l, _) in examples))
            sample = " ".join(v for _, (_, v) in examples)
            fa_titles = sum(peer_review.persian_title(t) for _, (_, t) in examples)
            script = "fa" if 2*fa_titles >= len(examples) else "en"
            matched_terms = [terms_by_video[cid,v] for v,(l,_) in examples if l==lang]
            term = max(dict.fromkeys(matched_terms),key=matched_terms.count)
            terms = set(base.words(term)) - {"آموزش","فارسی","برای","the","for","how","to","in"}
            overlap = terms & set(base.words(sample + " " + title(ch)))
            same = script == language
            direct = same and bool(overlap)
            score = 3*min(5, len(examples)) + len(overlap)*2 + int(direct)*2 + int(script == lang)
            hits.append(dict(**pack(ch), score=score, hits=len(examples), matched=sorted(overlap),
                             lang=script, query=term, kind="direct" if direct else "indirect",
                             example=examples[0][1][1], video=examples[0][0]))
            if steps:
                hits[-1]["routes"]=routes[cid]
                if cid in linked:hits[-1]["linked"]=linked[cid]
                if any(step["mode"]=="rising" and step["id"] in routes[cid] for step in steps):
                    hits[-1]["recentSearch"]=True
                if screening:hits[-1]["created"]=precision.created(ch.get("snippet",{}),now)
        if progress:
            progress("channels",i+len(batch),len(ids))
    if steps:
        for cid in ids:
            if cid not in returned:
                s["cut"][cid]=dict(name=labels.get(cid),routes=routes[cid],reason="unavailable",source=linked.get(cid))
    hits.sort(key=lambda c: (-c["score"], c["name"]))
    s.update(candidates=hits, queries=q, searched=now)
    return highlights


def follow(s, info, kind):
    if kind not in KINDS or not CID.fullmatch(info["id"]) or info["id"] == s["channel_id"]:
        raise ValueError("کانال یا دسته نامعتبر است. / Invalid competitor.")
    cid = info["id"]
    if cid not in s["watched"] and len(s["watched"]) >= MAX_TRACKED:
        raise ValueError("حداکثر ۲۴ کانال در فهرست. / Watchlist limit is 24.")
    s["watched"].setdefault(cid, dict(id=cid, name=info["name"], history=[], items=[]))["kind"] = kind
    if cid in s["hidden"]:
        s["hidden"].remove(cid)


def review_candidates(p, s, get, now, progress=None):
    """Review every saved discovery result without replacing the search or monitor baseline."""
    ids = list(dict.fromkeys(c["id"] for c in s["candidates"]
                             if CID.fullmatch(c["id"]) and c["id"] != s["channel_id"]
                             and c["id"] not in s["watched"]))
    reviews = {}
    for i in range(0,len(ids),50):
        batch = ids[i:i+50]
        channels = get("channels", part="snippet,statistics,contentDetails", id=",".join(batch), maxResults=50)
        by_id = {c["id"]:c for c in channels if c["id"] in batch}
        for cid in batch:
            if progress:
                progress("reviews",len(reviews),len(ids))
            ch = by_id.get(cid)
            if not ch or not ch.get("contentDetails",{}).get("relatedPlaylists",{}).get("uploads"):
                reviews[cid] = dict(at=now, error="missing")
                continue
            try:
                items = public_videos(get, ch, [], now, peer_review.LIMIT)
            except google.GoogleError as error:
                if error.status not in (400,404):
                    raise
                reviews[cid] = dict(at=now, error="playlist")
                continue
            info = pack(ch)
            info["operator"] = peer_review.operator(ch.get("snippet",{}).get("customUrl",""))
            reviews[cid] = peer_review.review_sample(info, items, now)
            for c in s["candidates"]:
                if c["id"] == cid:
                    c.update(pack(ch))
    if progress:
        progress("reviews",len(reviews),len(ids))
    s.update(reviews=reviews,reviewed=now)
    return peer_review.assessments(p,s,now)


def select_top(s, ratings):
    # Balance domestic peers and international references. Keep manual choices.
    for kind in KINDS:
        count = sum(x["kind"]==kind and ratings[x["id"]]["status"]=="eligible" for x in s["watched"].values())
        for ch in peer_review.shortlist(s,ratings):
            if count >= 3 or len(s["watched"]) >= MAX_TRACKED:
                break
            if (ch["kind"] == kind and ch["review"]["status"]=="eligible" and ch["id"] not in s["watched"]
                    and ch["review"].get("feedback") not in ("ignored","inspect","practice")
                    and ch["id"] not in s["hidden"]):
                follow(s, ch, kind)
                count += 1


def observe(history, point):
    # Keep one observation per UTC hour plus the first baseline.
    stamp = point[0]
    if history and history[-1][0] > stamp:
        raise ValueError("ساعت سیستم را بررسی کن. / Check system clock.")
    if history and history[-1][0] // 3600 == stamp // 3600:
        # Keep the initial baseline when a real follow-up occurs in the same hour.
        if len(history)>1 or history[-1][0]==stamp:
            history.pop()
    history.append(point)
    return [h for h in history if stamp - h[0] < 30*DAY]


def public_videos(get, ch, old, now, limit=50, extra_ids=()):
    cid = ch["id"]
    playlist = ch.get("contentDetails", {}).get("relatedPlaylists", {}).get("uploads")
    if not playlist:
        raise ValueError("Missing uploads playlist")
    rows = get("playlistItems", part="contentDetails", playlistId=playlist, maxResults=limit)
    ids = {x.get("contentDetails", {}).get("videoId", "") for x in rows}
    ids = sorted(x for x in ids if VID.fullmatch(x))[:limit]
    ids = list(dict.fromkeys([*ids, *(x for x in extra_ids if VID.fullmatch(x))]))[:50]
    return video_details(get, {vid:cid for vid in ids}, now, old)


def video_details(get, owners, now, old=()):
    """Validate public visibility and channel ownership, including older discovery hits."""
    ids = list(owners)
    if not ids:
        return []
    videos = get("videos", part="snippet,statistics,status,contentDetails,liveStreamingDetails", id=",".join(ids))
    prev = {v["id"]: v for v in old}
    fresh = {}
    for item in videos:
        vid = item["id"]
        sn = item.get("snippet", {})
        views = base.number(item.get("statistics", {}).get("viewCount"), integer=True)
        if (vid not in owners or sn.get("channelId") != owners[vid] or views is None
                or item.get("status", {}).get("privacyStatus") != "public"
                or sn.get("liveBroadcastContent") == "upcoming" or not sn.get("publishedAt")):
            continue
        published = int(datetime.fromisoformat(sn["publishedAt"].replace("Z", "+00:00")).timestamp())
        if published > now:
            continue
        iso = item.get("contentDetails", {}).get("duration", "")
        m = re.fullmatch(r"PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?", iso)
        duration = sum(int(k or 0)*u for k,u in zip(m.groups(), (3600,60,1))) if m else None
        live = bool(item.get("liveStreamingDetails")) or sn.get("liveBroadcastContent") == "live"
        older = prev.get(vid, {})
        samples = older.get("samples", []) if older.get("published") == published else []
        samples = observe(samples, [now, views])
        # Reduced daily sampling after the first two days.
        kept = {}
        for ts, n in samples:
            key = ("hour", ts//3600) if ts-published <= 2*DAY else ("day", ts//DAY)
            kept[key] = [ts, n]
        fresh[vid] = dict(id=vid, title=title(item), published=published, views=views,
                          duration=duration, live=live, samples=list(kept.values()), **peer_review.public_flags(sn))
    return sorted(fresh.values(), key=lambda x: -x["published"])


def scan(s, get, mine, now, excluded=()):
    watched = {k:v for k,v in s["watched"].items() if k not in excluded}
    if not watched:
        raise ValueError("کانال قابل پایش در فهرست نیست. / No eligible channels to scan.")
    found = get("channels", part="snippet,statistics,contentDetails",
                id=",".join([*watched, mine["id"]]), maxResults=50)
    # Supplement the often delayed Studio/Analytics titles with visible uploads only.
    own_channel = next((row for row in found if row["id"] == mine["id"]), None)
    if own_channel:
        visible=public_videos(get,own_channel,[],now)
        from .catalog import remember_titles
        # Reuse the public counters already read for this channel. No extra request.
        from .performance import observe as capture_launch
        for v in visible:
            capture_launch(s.setdefault("launch_samples", {}), v["id"], v["published"], now, v["views"], "monitor")
        latest={v["id"]:v["title"] for v in visible}
        remember_titles(s.setdefault("aliases",{}),s.get("uploads",{}),latest)
        s.setdefault("uploads",{}).update(latest)
        s.setdefault("upload_times",{}).update({v["id"]:datetime.fromtimestamp(v["published"],timezone.utc).isoformat()
                                                for v in visible})
    peers = {row["id"]: row for row in found if row["id"] in watched}
    for cid, w in watched.items():
        ch = peers.get(cid)
        if not ch:
            w["error"] = "missing"
            continue
        try:
            items = public_videos(get, ch, w["items"], now)
        except google.GoogleError as error:
            if error.status not in (400, 404):
                raise
            w["error"] = "playlist"
            continue
        w.update(**pack(ch), items=items, at=now, error=None,
                 operator=peer_review.operator(ch.get("snippet",{}).get("customUrl","")))
        w["history"] = observe(w["history"], [now, w["views"], w["subs"]])
    own = s["own"]
    own.update(**pack(mine), at=now)
    own["history"] = observe(own.get("history", []), [now, own["views"], own["subs"]])
    valid = {v["id"] for w in s["watched"].values() for v in w["items"]}
    s["formats"] = {k:v for k,v in s["formats"].items() if k in valid}
    s.update(scanned=now, error=None, next=now+s["interval"]*60 if s["interval"] else None)


def schedule(s, minutes, now, weekly=False):
    if minutes not in INTERVALS or (minutes and not s["watched"]):
        raise ValueError("زمان‌بندی یا فهرست نامعتبر است. / Check schedule and watchlist.")
    s.update(interval=minutes, next=now+minutes*60 if minutes else None,
             weekly=bool(weekly and minutes and s["queries"]))


def stop(p):
    if path(p).exists():
        s = state(p)
        schedule(s, 0, 0)
        save(p, s)


def title_sources(s, text, now):
    """Optional offline references supply titles only. They never enter counter history."""
    rows = base.rows(text)
    if len(rows) > 500:
        raise ValueError("حداکثر ۵۰۰ عنوان / Up to 500 public titles.")
    refs = {}
    today = datetime.fromtimestamp(now, timezone.utc).date()
    for row in rows:
        cid = base.pick(row, "channel_id")
        video = base.pick(row, "video_id")
        name = base.pick(row, "title").strip()
        day = date.fromisoformat(base.pick(row, "published"))
        if (cid not in s["watched"] or not VID.fullmatch(video) or not name or len(name)>150
                or day>today or video in refs):
            raise ValueError("عنوان، تاریخ یا شناسهٔ کانال فهرست را بررسی کن. / Check titles, dates and watchlist IDs.")
        refs[video] = dict(id=video, cid=cid, title=name, published=day.isoformat())
    s["references"] = refs


def blocked_ids(p,s,now):
    return {cid for cid, a in peer_review.assessments(p,s,now).items() if a["status"]=="blocked"}


def run(p, action, d):
    s = state(p)
    now = int(time.time())
    if action in ("radar", "radar_mark", "radar_expand", "radar_follow","radar_next","radar_recover","radar_feedback","radar_plan","radar_scout","radar_recheck","radar_observe"):
        from . import radar
        return radar.run(p,s,action,d,now)
    original = {key:s[key] for key in ("next","scanned") if key in s}
    cid = d.get("peer", "")
    kind = d.get("kind", "direct")
    partner_action = action in ("rival_partner_check", "rival_partner_search")
    if partner_action:
        if d.get("online") is not True:
            raise ValueError("Explicit read-only online action required")
        partners.refresh(p, s, action, d, now)
    elif action in ONLINE:
        if action == "rival_review" and not s["candidates"]:
            raise ValueError("ابتدا کانال‌ها را جست‌وجو کن. / Run discovery first.")
        if action == "rival_scan" and not s["watched"]:
            raise ValueError("فهرست رقبا خالی است. / Watchlist is empty.")
        if action == "rival_add" and kind not in KINDS:
            raise ValueError("Invalid category")
        if d.get("online") is not True:
            raise ValueError("Explicit read-only online action required")
        if action in ("rival_discover", "rival_start"):
            q = queries(d) if "fa" in d or "en" in d else queries(s["queries"])
        if action == "rival_add":
            key = channel_key(cid)
        get, mine = get_reader(p)
        # A first upgrade must evaluate the saved suggestions before any new search.
        retained = (action=="rival_start" and "fa" not in d and "en" not in d and bool(s["candidates"])
                    and (not s.get("reviewed") or now-s.get("searched",0)<7*DAY))
        if action == "rival_discover" or action=="rival_start" and not retained:
            discover(p, s, q, get, now)
        if action in ("rival_discover","rival_start","rival_review"):
            needs_check = not retained or not s.get("reviewed") or now-s["reviewed"]>=7*DAY or any(
                c["id"] not in s["watched"] and c["id"] not in s.get("reviews",{}) for c in s["candidates"])
            ratings = review_candidates(p, s, get, now) if needs_check else peer_review.assessments(p,s,now)
            if action == "rival_start":
                select_top(s,ratings)
        if action == "rival_add":
            rows = get("channels", part="snippet,statistics", **key)
            if len(rows) != 1 or ("id" in key and key["id"] != rows[0]["id"]):
                raise ValueError("کانال پیدا نشد. / Channel not found.")
            manual = pack(rows[0])
            if peer_review.context(p,s)["block"] and any(peer_review.operator(x) for x in (
                    manual["name"], rows[0].get("snippet",{}).get("customUrl",""))):
                raise ValueError("کانال تبلیغ شرط‌بندی فیلتر شد. / Betting operator excluded.")
            follow(s, manual, kind)
        if action in ("rival_scan", "rival_start") and s["watched"]:
            scan(s, get, mine, now, blocked_ids(p,s,now))
            if "minutes" in d and not (retained and "scanned" in original):
                schedule(s, int(d["minutes"]), now, d.get("weekly") is True)
            if retained and original.get("next") and original["next"] > now:
                s["next"] = original["next"]
    elif action == "rival_sources":
        title_sources(s, d["text"], now)
    elif action == "rival_follow":
        options = {c["id"]: c for c in s["candidates"]}
        if cid not in options and cid not in s["watched"]:
            raise ValueError("Unknown channel")
        if cid in blocked_ids(p,s,now):
            raise ValueError("کانال تبلیغ شرط‌بندی فیلتر شد. / Betting operator excluded.")
        follow(s, s["watched"].get(cid) or options[cid], kind)
    elif action == "rival_remove":
        w = s["watched"].pop(cid)
        for item in w["items"]:
            s["formats"].pop(item["id"], None)
        s["references"] = {k:v for k,v in s.get("references", {}).items() if v["cid"] != cid}
        s.get("reviews",{}).pop(cid,None)
        s.get("explore",{}).pop(cid,None)
        s["hidden"].append(cid)
        if not s["watched"]:
            schedule(s, 0, now)
    elif action == "rival_format":
        vid = d["video"]
        if (d["format"] not in ("long", "short", "unknown") or
                not any(v["id"] == vid and not v["live"] for v in s["watched"][cid]["items"])):
            raise ValueError("Invalid format or video")
        s["formats"][vid] = d["format"]
    elif action == "rival_schedule":
        mins = int(d["minutes"])
        if mins and (not connection.status(p)["connected"] or d.get("online") is not True):
            raise ValueError("برای پایش، یوتیوب را وصل کن. / Connect YouTube for scheduled reads.")
        schedule(s, mins, now, d.get("weekly") is True)
    elif action != "rivals":
        raise ValueError("Unknown watchlist action")
    result = rival_analysis.summary(p, s, metrics.history(p), now)
    result["partners"] = partners.summary(p, s, result, now)
    if action != "rivals" and not partner_action:
        from . import peer_intel
        peer_intel.remember(s,now)
        save(p, s)
    return result


def tick(clock=None):
    now = int(time.time() if clock is None else clock)
    for p in base.profiles():
        if p["slug"] == "demo" or not path(p).is_file():
            continue
        try:
            s = state(p)
            if not s["interval"] or not s["next"] or s["next"] > now or not connection.status(p)["connected"]:
                continue
            s["next"] = now + s["interval"]*60
            save(p, s)
            try:
                get, mine = get_reader(p)
                scan(s, get, mine, now, blocked_ids(p,s,now))
                if s.get("weekly") and now-s.get("searched", 0) >= 7*DAY:
                    import copy
                    candidate_state = copy.deepcopy(s)
                    discover(p, candidate_state, queries(s["queries"]), get, now)
                    review_candidates(p,candidate_state,get,now)
                    s = candidate_state
            except google.AccessExpired:
                s = state(p)
                schedule(s, 0, now)
                s["error"] = "refresh"
            except Exception:
                s = state(p) if s.get("scanned") != now else s
                s["error"] = "refresh"
            from . import peer_intel
            peer_intel.remember(s,now)
            save(p, s)
        except Exception:
            continue
