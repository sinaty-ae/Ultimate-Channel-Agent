"""Separate exact Studio measurements, near-time counters and missing observations."""
import math
from . import performance


def timestamp(v):
    return type(v) in (int,float) and 0<v<32503680000 and math.isfinite(v)


def exact(mark,published,hours,now):
    return milestone(published,hours,now,mark)["state"]=="exact"


def milestone(published,hours,now,record):
    tolerance=performance.TARGETS[hours]*60
    due=published+hours*3600 if timestamp(published) else None
    status=dict(due=due,start=due-tolerance if due else None,end=due+tolerance if due else None)
    if record is not None:
        if (not isinstance(record,dict) or not isinstance(record.get("source"),str) or not record["source"]):
            return dict(status,state="conflict")
        approx=record.get("approximate")
        seconds=record.get("seconds")
        views=record.get("views")
        when=record.get("at")
        ref=record.get("published",published)
        if (not timestamp(seconds) or type(views) is not int or views<0 or type(approx) is not bool
                or abs(seconds-hours*3600)>(tolerance if approx else 0)
                or due and published+seconds>now or when is not None and (not timestamp(when) or when>now)
                or "published" in record and (not timestamp(ref) or ref+seconds>now)
                or approx and due and (abs(ref-published)>=1 or
                                       when is not None and abs(published+seconds-when)>=1)):
            return dict(status,state="conflict")
        return dict(status,state="near" if approx else "exact",offset=seconds-hours*3600)
    state=("unknown" if not due else "waiting" if now<status["start"] else
           "open" if now<=status["end"] else "missing")
    return dict(status,state=state)


def classify(items,points,now):
    return {vid:{str(h):milestone(video.get("published"),h,now,points.get(vid,{}).get(str(h)))
                 for h in performance.TARGETS} for vid,video in items.items()}


def totals(videos):
    groups={}
    for h in performance.TARGETS:
        counts={}
        for video in videos:
            state=video["milestones"][str(h)]["state"]
            counts[state]=counts.get(state,0)+1
        groups[str(h)]=counts
    return groups


def upcoming(videos,now):
    """Upcoming measurement targets and any window still open, not scheduled jobs."""
    out=[]
    for v in videos:
        for key,slot in v["milestones"].items():
            if slot["state"]!="open" and not (slot["state"]=="waiting" and slot["due"]<=now+72*3600):
                continue
            out.append(dict(id=v["id"],hours=int(key),**slot))
    return sorted(out,key=lambda x:(x["due"],x["id"],x["hours"]))
