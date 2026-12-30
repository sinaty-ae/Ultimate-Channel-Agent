"""Read bounded Analytics pages and public conversations without retaining author data."""
import re

VIDEO_PAGE = 200
VIDEO_MAX_PAGES = 50


def video_rows(fetch):
    """startIndex is one-based. Reject moving/overlapping pages before any archive write."""
    from .google import GoogleError
    seen = set()
    rows = []
    for page in range(VIDEO_MAX_PAGES):
        params = dict(sort="-views", maxResults=VIDEO_PAGE)
        if page:
            params["startIndex"] = 1 + len(rows)
        try:
            batch = fetch(**params)
        except GoogleError as exc:
            # Only an unsupported FIRST request can trigger a dimension/metric fallback.
            if page and exc.status == 400:
                raise ValueError("صفحهٔ بعدی قابل دریافت نبود؛ گزارش قبلی حفظ شد. / Next page unavailable. Previous report kept.") from None
            raise
        if not isinstance(batch, list) or len(batch) > VIDEO_PAGE:
            raise ValueError("Invalid Analytics page")
        for r in batch:
            key = (r["video"], r.get("creatorContentType"))
            if key in seen:
                raise ValueError("ردیف تکراری میان صفحه‌ها؛ دوباره تلاش کن. / Overlapping Analytics pages. Retry later.")
            seen.add(key)
            rows.append(r)
        if len(batch) < VIDEO_PAGE:
            return rows
    raise ValueError("بازه را کوتاه‌تر کن. / Too many video pages. Use a shorter interval.")


def conversations(get, video, *, pages=5, budget=20):
    """Prefer breadth, then read replies within one shared bound. A partial reply set is not silence."""
    from .google import DATA
    if not re.fullmatch(r"[a-zA-Z0-9_-]{11}", video):
        raise ValueError("Invalid video")
    if type(pages) is not int or type(budget) is not int or not 1 <= pages <= budget <= 50:
        raise ValueError("Invalid comment budget")
    used = 0
    truncated = False
    seen_ids = set()
    rows = []
    pending = []

    def read(endpoint, limit, **criteria):
        nonlocal used, truncated
        token = None
        tokens = set()
        for _ in range(limit):
            if used >= budget:
                break
            extra = dict(pageToken=token) if token else {}
            page = get(DATA+endpoint, part="snippet", maxResults=100, textFormat="plainText", **criteria, **extra)
            used += 1
            for obj in page.get("items", []):
                yield obj
            token = page.get("nextPageToken")
            if not token:
                return
            if token in tokens:
                raise ValueError("Repeated comments page token")
            tokens.add(token)
        truncated = True

    def plain(obj, parent=None):
        snippet = obj["snippet"]
        cid = obj.get("id")
        if snippet.get("videoId", video) != video or parent and snippet.get("parentId") != parent:
            raise ValueError("Unexpected conversation source")
        if cid and cid in seen_ids:
            return ""
        if cid:
            seen_ids.add(cid)
        text = snippet.get("textDisplay", "")
        return text.strip()[:5000] if isinstance(text, str) else ""

    for entry in read("commentThreads", pages, videoId=video, order="time"):
        sn = entry["snippet"]
        if sn.get("videoId", video) != video:
            raise ValueError("Unexpected thread video")
        obj = sn["topLevelComment"]
        text = plain(obj)
        if not text:
            continue
        count = sn.get("totalReplyCount")
        if type(count) is not int or count < 0:
            count = None
        row = dict(text=text, replyCount=count, replies=[])
        rows.append(row)
        if count:
            pending.append((obj.get("id"), row))
    for parent, row in pending:
        if not parent or used >= budget:
            truncated = True
            continue
        for reply in read("comments", budget-used, parentId=parent):
            text = plain(reply, parent)
            if text:
                row["replies"].append(text)
        if len(row["replies"]) < row["replyCount"]:
            truncated = True
    return dict(threads=rows, calls=used, partial=truncated,
                replies=sum(len(row["replies"]) for row in rows), comments=[r["text"] for r in rows])
