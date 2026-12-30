"""An editor-only look at narration openings and repeated phrases in saved captions."""
import re
from . import archive_search,base,caption_track,release_kit,sources,storyboard

MIN_SHARED=5
SECS=(5,15,30)


def hook_position(hook,script):
    """Match normalized words, avoiding partial-word or punctuation-only hits."""
    tokens=archive_search.words(hook)
    if not tokens:return dict(state="empty")
    # Search a string with explicit complete-word boundaries, even in a long script.
    body=archive_search.words(script)
    joined=" "+" ".join(body)+" "
    start=joined.find(" "+" ".join(tokens)+" ")
    if start==0:return dict(state="start")
    if start>0:return dict(state="later",word=joined[:start].count(" ")+1)
    common=0
    for a,b in zip(body,tokens):
        if a!=b:break
        common+=1
    if common>=2 or (common and common==len(body)):return dict(state="partial",common=common)
    return dict(state="missing")


def prefix(lines,limit):
    return " ".join(" ".join(text.split()) for at,text in lines if 0<=at<limit)


def overlap(index,lines):
    """Compare sequences across neighboring captions. Never cross an untimed break."""
    chunks=[]
    for at,_,tokens in lines:
        if at is None or at>=30:break
        if not chunks or at-chunks[-1][-1][1]>8:chunks.append([])
        chunks[-1].extend((word,at) for word in tokens[:180])
    for chunk in chunks:
        for i in range(len(chunk)-MIN_SHARED+1):
            words=tuple(q[0] for q in chunk[i:i+MIN_SHARED])
            if words in index:
                return dict(phrase=" ".join(words)[:180],at=archive_search.stamp(chunk[i][1]))


def archive(p,lines,kind,exclude):
    index=set()
    prev=None
    words=[]
    count=0
    for at,text in lines:
        if at>=30 or count>=180:break
        if prev is None or at-prev>8:words=[]
        more=archive_search.words(text)[:180-count]
        count+=len(more)
        words.extend(more)
        prev=at
        index.update(tuple(words[i:i+MIN_SHARED]) for i in range(len(words)-MIN_SHARED+1))
        words=words[1-MIN_SHARED:]
    if not p.get("channel_id") or not index:return dict(eligible=0,scanned=0,hits=[],checked=False)
    library=release_kit.library(p)[1]
    docs=sources.book(p)["items"]
    out=dict(eligible=0,scanned=0,hits=[],checked=True)
    for vid,row in library.items():
        if vid==exclude or row["format"]!=kind:continue
        out["eligible"]+=1
        doc=docs.get(vid,{})
        if doc.get("cid")!=p["channel_id"] or not doc.get("caption"):continue
        lines=archive_search.index_lines(doc["caption"])
        if not lines or any(x[0] is None for x in lines) or lines[0][0]>5:continue
        out["scanned"]+=1
        result=overlap(index,lines)
        if result:out["hits"].append(dict(result,id=vid,title=row["title"]))
    out["hits"].sort(key=lambda row:(row["at"],row["id"]))
    out["total"]=len(out["hits"])
    out["hits"]=out["hits"][:10]
    return out


def variants(p,card):
    """Move a complete question without rewriting the surrounding sentences."""
    script=card["script"]
    if not script:return None
    parts=re.split(r"((?<=[.!?؟…])\s+|[\r\n]+\s*)",script,maxsplit=12)
    phrases=parts[::2]
    question=next((i for i,s in enumerate(phrases[:12]) if "?" in s or "؟" in s),None)
    if not question or len(phrases[question])>420 or not base.words(phrases[question]):return None
    if not phrases[question].rstrip().endswith(("?","؟","؟!","?!")):return None
    if sum(len(base.words(s)) for s in phrases[:question])>130:return None
    def describe(target):
        moved=parts.copy()
        order=phrases.copy()
        if target!=question:order.insert(target,order.pop(question))
        moved[::2]=order
        body="".join(moved)
        cues=storyboard.build(p,dict(card,script=body))["cues"]
        text=[(x["start"]/1000,x["text"]) for x in cues]
        limit=next((t for t,s in text if "?" in s or "؟" in s),None)
        samples={s:prefix(text,s)[:1200] for s in SECS}
        return dict(target=target,script=body,question=limit,windows=samples,
                    position=hook_position(card["hook"],body)["state"])
    return dict(text=phrases[question],number=question+1,
                cases=[describe(i) for i in [question,*range(min(question,2))]])


def inspect(p,d,prior):
    from .production import FIELDS
    kind=d.get("format")
    if kind not in ("long","short"):raise ValueError("ویدیو یا شورت انتخاب کن. / Select a video format.")
    c=dict(format=kind)
    for key in ("hook","script"):
        value=d.get(key,"")
        if not isinstance(value,str) or len(value)>FIELDS[key] or "\0" in value:raise ValueError("Invalid "+key)
        c[key]=value.strip()
    if not base.words(c["script"]+c["hook"]):raise ValueError("جملهٔ شروع یا روایت را وارد کن. / Add a hook or narration.")
    position=hook_position(c["hook"],c["script"])
    track=prior.get("track")
    current=bool(track and track["script"]==caption_track.digest(c))
    cues=track["cues"] if current else storyboard.build(p,c)["cues"] if base.words(c["script"]) else []
    lines=[(q["start"]/1000,q["text"]) for q in cues]
    samples=[]
    for limit in SECS:
        excerpt=prefix(lines,limit)
        samples.append(dict(limit=limit,text=excerpt[:1200],clipped=len(excerpt)>1200,words=len(base.words(excerpt))))
    question=next((round(t,3) for t,text in lines if "?" in text or "؟" in text),None)
    return dict(hook=position,source="track" if current else "estimate" if cues else "none",
                wpm=p["wpm"],windows=samples,question=question,
                captionHook=hook_position(c["hook"]," ".join(text for _,text in lines)) if current else None,
                variants=variants(p,c),matches=archive(p,lines,kind,prior.get("video")))
