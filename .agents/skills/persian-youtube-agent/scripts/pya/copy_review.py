"""Field-specific editorial suggestions. No account data, inference API or automatic edits."""
import re
from . import base,caption_track

PENDING=re.compile(r"(?<!\w)(?:TODO|FIXME|TBD)(?!\w)|\{\{[^{}\n]{1,60}\}\}|\[(?:لینک|نام|زمان|عنوان|تکمیل|link|name|insert|title|placeholder)(?:[ :][^\]\n]{0,40})?\]",re.I)
ABRIDGED=re.compile(r"\b(?:https?://|www\.)",re.I)


def chapter_rows(s):
    out=[]
    for number,line in enumerate(s.splitlines(),1):
        if not line.strip():continue
        row=re.fullmatch(r"((?:\d{1,2}:)?\d{1,3}:\d{2})\s+(.+)",base.norm(line.strip()))
        if not row or not base.words(row[2]):return None,("syntax",number)
        try:at=int(base.seconds(row[1]))
        except ValueError:return None,("syntax",number)
        if not out and at:return None,("start",number)
        if out and at<=out[-1][0]:return None,("order",number)
        out.append((at,number,base.key(row[2])))
    return out,None


def inspect(c,seconds):
    notices=[]
    def add(field,code,line=1,**kw):
        notices.append(dict(field=field,code=code,line=line,**kw))
    for k in ("title","titleB","thumb","thumbB","description","script","hook","cta","tags","chapters"):
        v=c.get(k,"")
        hit=PENDING.search(v)
        if hit:add(k,"placeholder",1+v.count("\n",0,hit.start()))
    if len(c.get("titleB",""))>100:add("titleB","length")
    if c.get("titleB") and base.key(c["titleB"])==base.key(c["title"]):add("titleB","same")
    if c.get("thumbB") and not c.get("titleB"):add("titleB","orphan")
    tags=[base.key(v) for v in re.findall(r"[\w\u200c]+",c.get("tags","")) if base.key(v)]
    if len(tags)!=len(set(tags)):add("tags","duplicateTag")
    if c["format"]=="post":return dict(notices=notices,duration=None,basis=None,chapters=[])
    if c.get("hook") and not PENDING.search(c["hook"]) and base.words(c.get("script","")):
        from .opening import hook_position
        if hook_position(c["hook"],c["script"])["state"]=="missing":add("hook","missingHook")
    track=c.get("track")
    current=bool(track and track["script"]==caption_track.digest(c))
    duration=track["cues"][-1]["end"]/1000 if current else seconds
    if track and not current:add("script","outdated")
    body,error=chapter_rows(c.get("chapters",""))
    if error:add("chapters",*error)
    elif body:
        past=next((x for x in body if duration and x[0]>=duration),None)
        if past:add("chapters","afterTrack" if current else "afterEstimate",past[1])
        seen=set()
        for stamp,line,name in body:
            if name in seen:
                add("chapters","sameChapter",line)
                break
            seen.add(name)
    repeated=set()
    for i,line in enumerate(c.get("script","").splitlines(),1):
        for text in re.split(r"[.?!؟!…]+",line):
            words=base.words(text)
            if len(words)<8 or ABRIDGED.search(text):continue
            key=" ".join(words)
            if key in repeated:
                add("script","repeat",i)
                break
            repeated.add(key)
        else:continue
        break
    return dict(notices=notices,duration=duration,basis="track" if current else "estimate",
                chapters=[r[0] for r in body] if body is not None else None)
