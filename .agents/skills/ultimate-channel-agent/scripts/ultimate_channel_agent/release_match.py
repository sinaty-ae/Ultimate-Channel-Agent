"""Local title suggestions for manual linking. They never qualify a prospective result."""
import re
from . import base

CUT=re.compile(r"(?:\s+#|\s*[|｜]\s*|\s+[—–]\s+)")


def main(title):
    return CUT.split(title,1)[0].strip()


def match(title,other):
    if not base.words(title) or not base.words(other):return None
    if base.key(title)==base.key(other):return "exact"
    a,b=main(title),main(other)
    if len(base.words(a))<4 or len(base.words(b))<4:return None
    # Keep sequence and episode numbers meaningful, even when the words look identical.
    if re.findall(r"\d+",base.norm(title))!=re.findall(r"\d+",base.norm(other)):return None
    if base.key(a)==base.key(b):return "main"
    return None


def published_state(c,v,now):
    if c.get("video") or c.get("stage") in ("linked","archived") or v.get("card"):return "busy"
    if c.get("format") not in ("long","short") or v.get("format")!=c["format"]:return "format"
    trial=c.get("trial") or {}
    if v["id"] in c["known"] or v["id"] in trial.get("known",[]):return "old"
    at=v.get("published")
    if type(at) not in (int,float) or not at or at>now:return "date"
    if at<=max(c["created"],trial.get("at",0)):return "old"
    return "new"


def choices(c,videos,now):
    options=[]
    for v in videos:
        state=published_state(c,v,now)
        if state in ("busy","format"):continue
        reason=match(c["title"],v["title"])
        if not reason and v["title"] and c.get("titleB") and match(c["titleB"],v["title"])=="exact":reason="alternate"
        options.append(dict(video=v["id"],state=state,reason=reason,
                    trial=bool(c.get("trial")),candidate=bool(state=="new" and reason)))
    order={"exact":0,"main":1,"alternate":2,None:3}
    return sorted(options,key=lambda o:(not o["candidate"],o["state"]!="new",order[o["reason"]]))


def report(cards,videos,now):
    found=[]
    owners={}
    for c in cards:
        if c.get("stage") in ("archived","linked") or c["format"]=="post":continue
        hits=[x for x in choices(c,videos,now) if x["candidate"]]
        for x in hits:owners[x["video"]]=owners.get(x["video"],0)+1
        if hits:found.append(dict(id=c["id"],title=c["title"],matches=hits))
    for group in found:
        group["ambiguous"]=len(group["matches"])>1 or any(owners[x["video"]]>1 for x in group["matches"])
    return found
