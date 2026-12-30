"""Separate a main topic from passing mentions and inspect repeat coverage."""
from collections import Counter
from difflib import SequenceMatcher
import re
from . import radar

LINK=re.compile(r"https?://|t\.me/|www\.|[\w.]+@[\w.]+",re.I)
NUMBERED=re.compile(r"^\s*(?:\d{1,2}:){1,2}\d{2}\b")
PROMPT=re.compile(r"subscribe|follow me|سابسکرایب|عضو کانال|اینستاگرام|تلگرام|لینک خرید",re.I)


def narrative(text):
    seen=set()
    for line in text.splitlines():
        if LINK.search(line) or NUMBERED.match(line) or PROMPT.search(line):continue
        line=re.sub(r"[#@][\w\u200c]+"," ",line)
        for sentence in re.split(r"[.؟!?؛…]+",line):
            chunk=radar.normalized(sentence)
            if chunk in seen or len(chunk.split())<3:continue
            seen.add(chunk)
            yield chunk


def central(description,tags):
    # Repetition in distinct sentences is stronger than a single keyword in a list.
    hits=Counter()
    for chunk in narrative(description):
        for tag in set(tags(chunk)):hits[tag]+=1
    return {k for k,n in hits.items() if n>=2}


def format_signal(v):
    if v.get("format")!="unknown":
        return dict(label=v.get("format"),source=v.get("formatReason","record"),confirmed=True)
    secs=v.get("duration")
    if v.get("formatReason")=="likelyShort":
        return dict(label="likelyShort",source="tag",confirmed=False)
    if secs and 0<secs<=60:
        return dict(label="possibleShort",source="duration",confirmed=False)
    return dict(label="unknown",source="missing" if not secs else "ambiguous",confirmed=False)


def similarity(a,b):
    a=radar.normalized(a)
    b=radar.normalized(b)
    if not a or not b:return 0
    x,y=set(a.split()),set(b.split())
    overlap=len(x&y)/len(x|y)
    if 2*min(len(a),len(b))/(len(a)+len(b))<.84:return overlap
    return max(SequenceMatcher(None,a,b,autojunk=False).ratio(),overlap)


def review(idea,ctx,proof):
    key=idea["key"]
    title_count=sum(key in ctx["detail"].get(v["id"],{}).get("title",[]) for v in proof)
    idea["support"]=dict(title=title_count,other=len(proof)-title_count,
                         incidental=sum(not v["own"] and key in ctx["detail"][v["id"]]["secondary"]
                                        for v in ctx["videos"]))
    prior=[]
    matches=ctx.setdefault("titleMatches",{})
    for v in ctx["videos"]:
        if not v["own"]:continue
        item=ctx["detail"][v["id"]]
        pair=idea["title"],v["title"]
        if pair not in matches:matches[pair]=similarity(*pair)
        sim=matches[pair]
        level=("duplicate" if sim>=.84 else "explained" if key in item["explained"]
               else "lesson" if key in item["title"] else "discussed" if key in item["primary"]
               else "mention" if key in item["secondary"] else None)
        if level:
            prior.append(dict(id=v["id"],title=v["title"],level=level,match=round(sim*100)))
    order=["duplicate","explained","lesson","discussed","mention"]
    prior.sort(key=lambda v:(order.index(v["level"]),-v["match"],v["id"]))
    level=prior[0]["level"] if prior else "new"
    idea.update(prior=prior,repeat=level)
    # A previous lesson calls for an application or a fresh angle, not a second introduction.
    if level in ("duplicate","explained","lesson","discussed"):
        fa=ctx["profile"]["lang"]=="fa"
        name=idea["name"]
        if level=="duplicate":
            idea["title"]=f"آزمون {name}، کدام تصمیم را عوض می‌کنی؟" if fa else f"{name} challenge — which decision would you change?"
        idea["outline"][0]=(f"از «{prior[0]['title']}» فقط یک نکته را یادآوری کن. مثال تازه را با دو انتخاب شروع کن."
                            if fa else f"Recall one point from “{prior[0]['title']}”. Open a new example with two choices.")
    return {"duplicate":26,"explained":16,"lesson":9,"discussed":4}.get(level,0)
