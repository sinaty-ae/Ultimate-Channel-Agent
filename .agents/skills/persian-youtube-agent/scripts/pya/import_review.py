"""Preview the exact file, destination and existing snapshot before local import."""
from collections import Counter
from . import base,metrics,revisions


def summary(items):
    return dict(count=len(items),views=sum(r["views"] for r in items),
                formats=dict(Counter(r["format"] for r in items)),
                **{name:sum(r[name] for r in items) if items and
                      all(r.get(name) is not None for r in items) else None
                   for name in ("gained","lost","net")})


def prepare(p,d):
    cid=p.get("channel_id","")
    if d.get("channel_id")!=cid or d.get("online"):
        raise ValueError("پروفایل را دوباره بررسی کن. / Check the channel profile again.")
    start,end=metrics.period(d.get("start",""),d.get("end",""))
    check=dict(matched=0,ids=set())
    raw=d.get("text","")
    rows=metrics.videos(raw,d.get("format","unknown"),cid,check=check)
    if len(check["ids"])>1:
        raise ValueError("فایل مربوط به چند کانال است. / Mixed channel IDs in file.")
    rec=dict(channel_id=cid,start=str(start),end=str(end),source="csv",items=rows)
    try:
        path=revisions.assign(p,rec)
        previous=base.read(path)
        if path.exists() and (not isinstance(previous,dict) or not revisions.compatible(p,previous,rec)):
            raise ValueError()
        before=summary(previous["items"]) if previous else None
        proof=revisions.fingerprint([p["slug"],p["name"],rec,raw,previous,d.get("replace") is True])
    except (ValueError,TypeError,AttributeError,KeyError,OSError) as exc:
        raise ValueError("گزارش قبلی قابل بررسی نیست. / Cannot verify the existing report.") from exc
    return dict(proof=proof,previous=before,summary=summary(rows),matched=check["matched"],
                start=str(start),end=str(end),name=p["name"],
                sample=[r["title"][:130] for r in rows[:3]]),rows


def validate(review,d):
    if d.get("proof")!=review["proof"]:
        raise ValueError("داده تغییر کرده است. پیش‌نمایش را تکرار کن. / Data changed. Preview again.")
    if review["previous"] and d.get("replace") is not True:
        raise ValueError("جایگزینی را تأیید کن. / Confirm replacement.")
