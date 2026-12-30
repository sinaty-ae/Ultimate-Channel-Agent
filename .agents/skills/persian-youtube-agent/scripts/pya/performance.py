"""Local video performance, release checkpoints and prospective follow-ups."""
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta
from bisect import bisect_left, bisect_right
from uuid import uuid4
from . import base, catalog, media, metrics, revisions, workspace

# Maximum distance in minutes from each release checkpoint. A nearby count is
# always labelled with its actual age and kept apart from imported exact values.
TARGETS = {1: 10, 6: 30, 24: 60, 48: 120, 168: 360, 336: 480, 672: 720}
TRACK = ("views", "per1k", "ctr", "avg_pct", "hours", "impressions")
FORMATS = ("short", "long", "live")
MIN_VIEWS = 100
MIN_PEERS = 3


def observe(store, vid, published, at, views, source):
    if not catalog.VID.fullmatch(vid) or type(views) is not int or views < 0:
        return
    elapsed = at - published
    for hours, tolerance in TARGETS.items():
        distance = abs(elapsed - hours*3600)
        if distance > tolerance*60:
            continue
        key = str(hours)
        slots = store.setdefault(vid, {})
        old = slots.get(key)
        if old is None or distance < abs(old["seconds"] - hours*3600):
            slots[key] = dict(views=views, seconds=elapsed, at=at, source=source,
                              published=published, approximate=True)


def collect_api(store, record):
    if not record.get("api_version") or not record.get("observed"):
        return
    when = base.local_time(record["observed"], "UTC")
    if when is None:
        return
    for item in record["items"]:
        stamp = base.local_time(item.get("published"), "UTC")
        if stamp:
            observe(store, item["id"], stamp.timestamp(), when.timestamp(),
                    item.get("lifetime", {}).get("viewCount"), "api")


def checkpoints(p, selected, history):
    counts, nearby = {}, {}
    same = [w for w in history if w.get("channel_id") == p["channel_id"] and p["channel_id"]]
    records = [selected] + [w for w in same if w is not selected]
    # An explicit measure follows the video, never a similarly named upload.
    for window in records:
        for item in window["items"]:
            vid = item["id"]
            if not vid or item["format"] == "post":
                continue
            for hours in TARGETS:
                value = item.get("first"+str(hours))
                if value is not None:
                    counts.setdefault(vid, {}).setdefault(str(hours), dict(
                        views=value, seconds=hours*3600, source=window["source"],
                        window=revisions.key(window), approximate=False))
        if p["channel_id"] and window.get("channel_id") == p["channel_id"]:
            collect_api(nearby, window)
    monitor = base.read(base.profile_dir(p["slug"])/"rivals.json", {})
    if p["channel_id"] and monitor.get("channel_id") == p["channel_id"]:
        for vid, slots in monitor.get("launch_samples", {}).items():
            for sample in slots.values():
                observe(nearby, vid, sample["published"], sample["at"], sample["views"], "monitor")
    for window in same:
        for vid, slots in window.get("launch_samples", {}).items():
            for sample in slots.values():
                observe(nearby, vid, sample["published"], sample["at"], sample["views"], "api")
    from . import evidence
    for vid, slots in evidence.book(p)["launch"].items():
        for sample in slots.values():
            observe(nearby,vid,sample["published"],sample["at"],sample["views"],"hub")
    for vid, slots in nearby.items():
        for key, sample in slots.items():
            counts.setdefault(vid, {}).setdefault(key, sample)
    return counts


def value(item, key):
    if key == "per1k":
        v, n = item.get("views"), item.get("gained")
        return 1000*n/v if v and n is not None else None
    if key == "ctr" and not item.get("impressions"):
        return None
    return item.get(key)


def benchmark(values, target, total):
    """Leave the subject out exactly once, including ties and missing values."""
    if target is None:
        return None
    idx = bisect_left(values, target)
    n = len(values)-1
    def other(i):
        return values[i + (i >= idx)]
    mid = (other((n-1)//2)+other(n//2))/2 if n else None
    return dict(n=n, median=round(mid, 3) if n else None,
                mean=round((total-target)/n, 3) if n else None,
                ratio=round(target/mid, 3) if mid else None,
                rank=len(values)-bisect_right(values, target)+1)


def analyze_rows(rows):
    groups = defaultdict(list)
    for row in rows:
        if row["format"] in FORMATS and not row["ambiguous"]:
            groups[row["format"]].append(row)
    for peers in groups.values():
        for key in TRACK:
            pairs = [(r, value(r, key)) for r in peers
                     if key != "per1k" or r["views"] >= MIN_VIEWS]
            vals = sorted(v for r, v in pairs if v is not None)
            total = sum(vals)
            for row, v in pairs:
                if v is not None:
                    row["bench"][key] = benchmark(vals, v, total)
        for h in map(str, TARGETS):
            for approx in (True, False):
                entries = [r["launch"][h] for r in peers if h in r["launch"]
                           and r["launch"][h]["approximate"] == approx]
                vals = sorted(s["views"] for s in entries)
                total = sum(vals)
                for sample in entries:
                    sample["bench"] = benchmark(vals, sample["views"], total)


def diagnosis(v, fa):
    def f(a, b):
        return a if fa else b
    def reliable(key):
        b = v["bench"].get(key)
        if b and b["n"] >= MIN_PEERS and b["median"] > 0:
            return b["ratio"]
    def result(state, key, advice):
        return dict(state=state, metric=key, action=advice)
    if v["ambiguous"] or v["format"] == "unknown":
        return result("unrated", None, f("شناسه و قالب ویدیو را در منبع بررسی کن تا گروه مقایسه مشخص شود.",
                                          "Verify the video ID and format before benchmarking."))
    reach, conversion = reliable("views"), reliable("per1k")
    watch, clicks = reliable("avg_pct"), reliable("ctr")
    if reach is None or v["views"] < MIN_VIEWS:
        return result("sample", "views", f("برای ارزیابی، حداقل ۱۰۰ بازدید و سه ویدیوی هم‌قالب با میانهٔ بازدید مثبت لازم است.",
                                              "Wait for 100 views and three same-format peers with a positive median."))
    if conversion is not None and conversion >= 1.25 and reach < 1:
        return result("potential", "per1k", f("جذب به‌ازای هزار بازدید بالاست. یک قسمت مرتبط بساز و نرخ جذب آن را در بازه‌ای هم‌اندازه بررسی کن.",
                                              "Subscriber yield is high. Test a sequel and compare yield over equal windows."))
    if clicks is not None and clicks < .8 and v["impressions"] >= 100 and v["format"] != "short":
        return result("potential", "ctr", f("نرخ کلیک از میانه پایین‌تر است. یک تصویر با موضوع واضح‌تر را با همان عنوان امتحان کن.",
                                            "CTR trails the median. Test a cover with a clearer subject and keep the title fixed."))
    if watch is not None and watch < .8:
        return result("weak" if reach < .75 else "potential", "avg_pct",
                      f("درصد تماشا پایین‌تر از میانه است. در نسخهٔ بعدی نتیجهٔ اصلی را قبل از مقدمه نشان بده.",
                        "Average percentage viewed trails the median. Show the payoff before the intro in the next edit."))
    if conversion is not None and conversion < .75:
        return result("potential", "per1k", f("جذب از میانه پایین‌تر است. یک دعوت کوتاه برای دنبال‌کردن ادامهٔ همین موضوع را امتحان کن.",
                                               "Yield is below the median. Test a short invitation to follow this series."))
    if reach >= 1.5:
        return result("strong", "views", f("بازدید بالاتر از میانه است. ادامه‌ای با یک مثال تازه بساز و بازدید ۲۴ ساعت اول را مقایسه کن.",
                                           "Views beat the median. Try a follow-up with a new example and compare first-day views."))
    if reach < .75:
        return result("weak", "views", f("بازدید از میانه کمتر است. در محتوای مرتبط یک مسیر مشخص برای رسیدن به این ویدیو امتحان کن.",
                                         "Views trail the median. Test a link to this video from a related piece."))
    return result("steady", "views", f("بازدید نزدیک محدودهٔ معمول است. در قسمت بعد فقط شروع را تغییر بده و درصد تماشا را مقایسه کن.",
                                         "Views are in the usual range. Change just the opening in the next episode and compare percentage viewed."))


def sustained_drop(pts):
    """Compare equal spans of observed samples; reject sparse or irregular runs."""
    if len(pts) < 8:
        return None
    stamps = [p[0] for p in pts]
    span = max(5 if stamps[-1] < 180 else 15, round((stamps[-1]-stamps[0])*.05, 2))
    changes = []
    for i, (start, level) in enumerate(pts):
        right = bisect_left(stamps, start+span)
        j = min((k for k in (right-1, right) if k < len(pts)),
                key=lambda k:abs(stamps[k]-start-span))
        if j-i < 3 or abs(stamps[j]-start-span) > span*.15:
            continue
        if any(stamps[k+1]-stamps[k] > span*.45 for k in range(i,j)):
            continue
        # The end and the preceding two observations must stay below the start.
        if max(pts[k][1] for k in range(j-2,j+1)) >= level:
            continue
        pp = round(pts[j][1]-level, 2)
        if pp < 0:
            changes.append(dict(start=base.stamp(start,True),end=base.stamp(stamps[j],True),
                                pp=pp, first=start,last=stamps[j],points=j-i+1))
    return min(changes, key=lambda x:x["pp"], default=None)


def retention_info(p, index, info):
    try:
        payload = workspace.curves(p, index, info["id"])
        result = media.retention(payload)
        pts = result["points"]
        # Interpolate only inside observed segments. Durations are in seconds.
        def at(t):
            for (a, y), (b, z) in zip(pts, pts[1:]):
                if a <= t <= b and b > a:
                    return round(y+(z-y)*(t-a)/(b-a), 2)
        result["markers"] = {str(t):at(t) for t in (5, 15, 30, 60) if at(t) is not None}
        result["sustained"] = sustained_drop(pts)
        return dict(result, **info)
    except (ValueError, KeyError, TypeError, OSError):
        return None

def store_path(p):
    return base.profile_dir(p["slug"])/"video-experiments.json"


def journal(p):
    data = base.read(store_path(p), {"channel_id":p["channel_id"], "entries":[]})
    if data["channel_id"] != p["channel_id"]:
        raise ValueError("Experiment channel mismatch")
    return data


def days(w):
    return (date.fromisoformat(w["end"])-date.fromisoformat(w["start"])).days+1


def complete(w):
    return w.get("days_with_data", days(w)) == days(w)


def measure(v, key):
    x = value(v, key)
    if x is None or (key == "per1k" and v["views"] < MIN_VIEWS):
        return None
    return round(x, 2)


def evaluation(entry, history, today):
    if entry.get("result") or entry.get("closed"):
        return entry
    for w in sorted(history, key=lambda x:x["start"]):
        if (w["start"] < entry["earliest"] or w["end"] >= today
                or days(w) != entry["days"] or w["source"] != entry["source"]
                or w.get("api_version") != entry["api_version"] or not complete(w)):
            continue
        videos = [x for x in w["items"] if x["id"] == entry["video"]]
        if len(videos) != 1 or videos[0]["format"] != entry["format"]:
            continue
        n = measure(videos[0], entry["metric"])
        if n is None:
            continue
        result = dict(value=n, delta=round(n-entry["baseline"], 2), reached=n >= entry["target"],
                      start=w["start"], end=w["end"], window=revisions.key(w),
                      revision=revisions.fingerprint(w))
        return dict(entry, candidate=result)
    return entry


def run(p, action, d, *, growth_key=None):
    history = metrics.history(p)
    selected = d.get("window")
    if not history:
        if action != "performance" or selected or d.get("video"):
            raise ValueError("No matching report")
        return {"items":[], "experiments":[], "leaderboard":{}}
    w = next((v for v in history if revisions.key(v) == selected), None) if selected else history[0]
    if not w or w.get("channel_id", "") != p["channel_id"]:
        raise ValueError("Unknown window or channel")
    bound = [v for v in history if v.get("channel_id", "") == p["channel_id"]]
    now = datetime.now(base.tz(p["zone"]))
    today = now.date().isoformat()
    log = journal(p)
    trials = [evaluation(e, bound, today) for e in log["entries"]]
    fingerprint = revisions.fingerprint([w, trials, today, p["slug"], p["channel_id"]])
    if action != "performance":
        if d.get("expected") != fingerprint:
            raise ValueError("اطلاعات تغییر کرده، صفحه را تازه کن. / Data changed. Reload first.")
        if action == "experiment_start":
            video, metric = d.get("video"), d.get("metric")
            note = str(d.get("hypothesis") or "").strip()
            target = base.number(d.get("target"))
            if target is not None:
                target = round(target, 2)
            matches = [v for v in w["items"] if v["id"] == video]
            if not video or len(matches) != 1 or matches[0]["format"] not in FORMATS:
                raise ValueError("Unique video and known format required")
            if not complete(w) or w["end"] >= today:
                raise ValueError("یک بازهٔ کامل و پایان‌یافته انتخاب کن. / Select a complete past period.")
            if metric not in TRACK or not note or len(note) > 400:
                raise ValueError("تغییر مورد نظر را کوتاه بنویس. / Provide a metric and a short description.")
            baseline = measure(matches[0], metric)
            if baseline is None or target is None or target <= baseline or (metric == "ctr" and target > 100):
                raise ValueError("هدف باید بالاتر از مقدار مبنا و معتبر باشد. / Set a valid target above baseline.")
            if metric in ("views", "impressions") and int(target) != target:
                raise ValueError("عدد صحیح لازم است. / Enter a whole number.")
            if any(e["video"] == video and not (e.get("closed") or e.get("result")) for e in trials):
                raise ValueError("یک آزمایش برای این ویدیو باز است. / Finish the active experiment first.")
            log["entries"].insert(0, dict(id=uuid4().hex, video=video, title=matches[0]["title"],
                format=matches[0]["format"], metric=metric, hypothesis=note, target=target,
                created=now.isoformat(), baseline=baseline, start=w["start"], end=w["end"],
                window=revisions.key(w), revision=revisions.fingerprint(w), days=days(w),
                source=w["source"], api_version=w.get("api_version"),
                earliest=str(now.date()+timedelta(days=1)), through=str(now.date()+timedelta(days=days(w)))))
            if growth_key:
                log["entries"][0]["growthKey"]=growth_key
        elif action in ("experiment_finish", "experiment_cancel"):
            idx = next((i for i, t in enumerate(trials) if t["id"] == d.get("trial")), None)
            if idx is None or trials[idx].get("closed"):
                raise ValueError("Experiment unavailable")
            if action == "experiment_finish":
                if "candidate" not in trials[idx]:
                    raise ValueError("No comparable follow-up")
                log["entries"][idx]["result"] = trials[idx]["candidate"]
            log["entries"][idx]["closed"] = now.isoformat()
        else:
            raise ValueError("Unknown action")
        base.save(store_path(p), log)
        return run(p, "performance", {"window":revisions.key(w)})

    index = catalog.build(p, bound)
    launch = checkpoints(p, w, bound)
    studio_windows = {}
    if p["channel_id"]:
        for record in bound:
            if record["source"] == "studio" and record is not w:
                for item in record["items"]:
                    if item["id"] and item["format"] != "post" and value(item, "ctr") is not None:
                        studio_windows.setdefault(item["id"], revisions.key(record))
    by_video = defaultdict(list)
    for curve in workspace.curves(p, index):
        by_video[curve["video"]].append(curve)
    all_rows = [v for v in w["items"] if v["format"] != "post"]
    frequency = Counter(v["id"] for v in all_rows)
    rows = []
    for i, original in enumerate(all_rows):
        vid = original["id"]
        ambiguous = not vid or frequency[vid] != 1
        row = {k:original.get(k) for k in ("id", "title", "format", "views", "hours", "gained", "net",
                                             "impressions", "avg_pct", "published", "likes", "comments", "shares")}
        row.update(ambiguous=ambiguous, bench={}, launch={} if ambiguous else launch.get(vid, {}),
                   available=[k for k in TRACK if measure(original, k) is not None],
                   ctr=value(original, "ctr"), per1k=measure(original, "per1k"),
                   curve=None, other_curves=0, position=i,
                   studio_window=studio_windows.get(vid) if not ambiguous else None)
        if not ambiguous:
            for info in by_video[vid]:
                if (info["start"], info["end"]) == (w["start"], w["end"]):
                    if row["curve"] is None:
                        row["curve"] = retention_info(p, index, info)
                else:
                    row["other_curves"] += 1
        rows.append(row)
    analyze_rows(rows)
    for row in rows:
        row.update(diagnosis(row, p["lang"] == "fa"))
        row["rank"] = {k:b["rank"] for k,b in row["bench"].items() if b["n"] >= MIN_PEERS}
    rows.sort(key=lambda r: -r["views"])
    leaderboard = {}
    for fmt in FORMATS:
        ranked = [r for r in rows if r["format"] == fmt and "per1k" in r["bench"]]
        ranked.sort(key=lambda r:r["bench"]["per1k"]["rank"])
        if ranked:
            leaderboard[fmt] = [dict(id=r["id"], title=r["title"], views=r["views"],
                                     gained=r["gained"], per1k=r["per1k"],
                                     rank=r["bench"]["per1k"]["rank"]) for r in ranked]
    if d.get("video"):
        rows = [r for r in rows if r["id"] == d["video"]]
        if len(rows) != 1:
            raise ValueError("Need one matching video ID")
    return dict(items=rows, leaderboard=leaderboard, experiments=trials, expected=fingerprint, window=revisions.key(w),
                source=w["source"], start=w["start"], end=w["end"], today=today, days=days(w),
                can_start=complete(w) and w["end"] < today, min_views=MIN_VIEWS, min_peers=MIN_PEERS)
