"""Descriptive comparisons of two ideas using only distinct, like-for-like public clips."""
from collections import defaultdict
from statistics import median
from . import revisions,idea_evidence

FORMATS=("short","long")


def direct(idea,fmt):
    items={}
    for v in idea["evidence"]["examples"]:
        if v["match"]=="context" or v["format"]!=fmt:continue
        items.setdefault(v["id"],v)
    return items


def matched(groups,shared):
    buckets=defaultdict(list)
    for vid,v in groups.items():
        if vid in shared or v["reason"]!="ok" or not v.get("band") or not v.get("cid"):continue
        if not idea_evidence.positive_number(v.get("views")):continue
        buckets[v["cid"],v["band"]].append(v)
    return buckets


def sample(rows):
    return dict(count=len(rows),median=median(x["views"] for x in rows),
                examples=[dict(id=x["id"],title=x["title"],views=x["views"]) for x in rows])


def pair(left,right,fmt):
    if fmt not in FORMATS or left["key"]==right["key"]:raise ValueError("Choose distinct ideas and a video format.")
    a,b=direct(left,fmt),direct(right,fmt)
    same=a.keys() & b.keys()
    one,two=matched(a,same),matched(b,same)
    pairs=[]
    for cid,band in sorted(one.keys() & two.keys()):
        x,y=one[cid,band],two[cid,band]
        pairs.append(dict(channel=x[0]["channel"],cid=cid,band=band,left=sample(x),right=sample(y)))
    def side(x,raw,groups,which):
        return dict(key=x["key"],topic=x["topic"],coverage=x["coverage"],opportunity=x["opportunity"],
                    direct=len(raw),unique=sum(map(len,groups.values())),
                    paired=sum(g[which]["count"] for g in pairs))
    channels=len({v["cid"] for v in pairs})
    return dict(format=fmt,channels=channels,groups=pairs,
                state="several" if channels>1 else "single" if channels else "none",
                shared=[dict(id=k,title=a[k]["title"],channel=a[k]["channel"]) for k in sorted(same)],
                left=side(left,a,one,"left"),right=side(right,b,two,"right"))


def compare(ideas,d):
    items={x["key"]:x for x in ideas}
    a=items.get(d.get("left"))
    b=items.get(d.get("right"))
    if not a or not b or a is b:
        raise ValueError("دو ایدهٔ مجزا انتخاب کن. / Select two different ideas.")
    expected=d.get("digests")
    if expected is not None and expected!=[revisions.fingerprint(a),revisions.fingerprint(b)]:
        raise ValueError("شواهد عوض شده‌اند. پیشنهادها را بازخوانی کن. / Evidence changed. Reload ideas.")
    return pair(a,b,d.get("format","short"))


def options(ideas):
    """Offer matched alternatives first. Shared videos remain visible as an overlap warning."""
    result={}
    for fmt in FORMATS:
        choices={x["key"]:[] for x in ideas}
        for i,a in enumerate(ideas):
            for b in ideas[i+1:]:
                result_pair=pair(a,b,fmt)
                count=result_pair["channels"]
                overlap=len(result_pair["shared"])
                if count or overlap:
                    for current,other in ((a,b),(b,a)):
                        choices[current["key"]].append(dict(key=other["key"],channels=count,overlap=overlap))
        for rows in choices.values():
            rows.sort(key=lambda x:(-x["channels"],x["overlap"]))
        result[fmt]=choices
    return result
