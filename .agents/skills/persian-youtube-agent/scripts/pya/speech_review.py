"""Read-only, same-channel analysis of explicitly chosen timed speech."""
from collections import Counter
import re
from . import base,media,metrics,sources,report_sources

_EXAMPLE=re.compile(r"\b(?:مثال|مثلا|فرض|تصور|فرضکن|imagine|example|suppose)\b")
_EXERCISE=re.compile(r"\b(?:تمرین|مکث|کامنت|حدس|انتخاب|جوابت|pause|choose|guess|comment|exercise)\b")
_QUESTION=re.compile(r"[?؟]|\b(?:چرا|کدوم|کدام|چطور|چجوری|چند|آیا|کی|چی|why|which|how|what|when)\b")
_STOP=set(base.words("برای اینکه بعد قبل ولی فقط وقتی همین اینجا الان خیلی یعنی داریم داری شما ویدیو پوکر این اون میشه هست بود شده باید اینه میکنه کنیم نیست میکنیم داریم میکنی کارت دست your that this what have with will from when then video about just poker hands hand cards card"))


def videos(w):
    rows=(w or {}).get("items",[])
    counts=Counter(r.get("id") for r in rows)
    return [dict(id=r["id"],title=r["title"],format=r["format"]) for r in rows
            if r.get("format") in ("short","long") and r.get("title") and r.get("id") and counts[r["id"]]==1]


def read(text):
    if not isinstance(text,str) or not text.strip() or len(text)>400000 or text.count("-->")>2500 or "\0" in text:
        raise ValueError("زیرنویس زمان‌دار معتبر لازم است. / Check caption file.")
    rows=media.cues(text)
    if any(not (0<=start<end<=3600.5) for start,end,_ in rows):
        raise ValueError("زمان‌بندی زیرنویس را بررسی کن. / Invalid timestamps.")
    if not any(base.words(text) for _,_,text in rows):raise ValueError("No readable captions")
    return rows


def duration(row):
    return metrics.watch_seconds(row.get("duration_iso"),duration=True)


def selected(w,d,rows):
    key=d.get("video","")
    if not key:return None
    if not any(r["id"]==key for r in videos(w)):raise ValueError("ویدیو در این بازه نیست. / Check report video.")
    row=next(x for x in w["items"] if x.get("id")==key)
    seconds=duration(row)
    given=d.get("seconds")
    if given is not None and (type(given) not in (int,float) or not 0<given<=3600.5):
        raise ValueError("Invalid media length")
    end=max(r[1] for r in rows)
    if ((given and end>given+.5) or (seconds and (end>seconds+2 or
            (given and abs(seconds-given)>max(2,seconds*.015))))):
        raise ValueError("مدت فایل و ویدیوی انتخابی هم‌خوان نیست. / Media and selected upload differ in duration.")
    return row


def words(text):
    return [x for x in base.words(text) if len(x)>=3 and not x.isdecimal() and x not in _STOP]


def sample(rows):
    # Cue starts, not estimated word boundaries.
    def part(i):
        a,b,text=rows[i]
        return dict(start=a,end=b,text=text[:300])
    def first(pattern):
        return next((part(i) for i,(_,_,v) in enumerate(rows) if pattern.search(base.norm(v))),None)
    intro=" ".join(s for a,b,s in rows if a<10)[:350]
    return dict(first=part(0),last=part(-1),middle=part(len(rows)//2),
                intro=intro,question=bool(_QUESTION.search(base.norm(intro))),
                example=first(_EXAMPLE),exercise=first(_EXERCISE))


def _summary(r):
    return dict(title=r["title"],format=r["format"],duration=duration(r),
                **{k:report_sources.number(r,k) for k in ("views","gained","avg_pct")})


def analyze(p,w,d):
    t=lambda fa,en:base.tr(p["lang"],fa,en)
    rows=read(d.get("subtitles"))
    anchor=selected(w,d,rows)
    full=" ".join(s for _,_,s in rows)
    markers=sample(rows)
    from . import poker_terms,story_memory
    local=story_memory.read(p)
    raw=d["subtitles"]
    edits=poker_terms.find(p,raw,local["terms"])
    hints=[]
    seen=set()
    for change in edits:
        if change["word"] not in seen:
            hints.append({k:change[k] for k in ("at","word","option")})
            seen.add(change["word"])
    tokens=base.words(full)
    top=Counter(words(full)).most_common(10)
    gaps=[dict(start=round(b,3),seconds=round(c-b,2)) for (_,b,_),(c,_,_) in zip(rows,rows[1:]) if c-b>=2]
    ideas=[]
    if not markers["intro"]:ideas.append(t("در ده ثانیهٔ اول گفتاری ثبت نشده. شروع صدا را با خود ویدیو بررسی کن.","No cue starts in the first ten seconds. Check the audio."))
    elif markers["question"]:ideas.append(t("سؤال آغاز را حفظ کن و جواب را با یک مثال تصویری نشان بده.","Keep the opening question and reveal the answer visually."))
    else:ideas.append(t("یک نسخه با سؤال مستقیم از دل همین شروع امتحان کن.","Test a question based on the opening passage."))
    if not markers["example"] or markers["example"]["start"]>20:
        ideas.append(t("آوردن مثال در بخش اول را امتحان کن. تشخیص فعلی فقط بر اساس واژه‌های متن است.","Try an early example. Detection uses word cues only."))
    if not markers["exercise"]:ideas.append(t("پایان را با یک انتخاب یا تمرین مشخص امتحان کن.","Test a concrete choice or exercise at the end."))
    out=dict(count=len(rows),words=len(tokens),markers=markers,hints=hints,terms=[x for x,n in top if n>=2][:7],
             edits=edits[:1000],proof=story_memory.proof(raw,local["revision"]),editCount=len(edits),
             gaps=gaps[:6],suggestions=ideas,match=None,peers=[],repeats=[],coverage=0,eligible=0)
    if not w:return out
    saved=sources.book(p)["items"] if p.get("slug") else {}
    ids={r["id"] for r in videos(w)}
    peers=[]
    for r in w["items"]:
        vid=r.get("id")
        if vid not in ids or anchor and vid==anchor["id"]:continue
        if anchor and r["format"]!=anchor["format"]:continue
        out["eligible"]+=1
        rec=saved.get(vid,{})
        lines=rec.get("caption",{}).get("lines",[]) if rec.get("cid")==p["channel_id"] else []
        extra=local["items"].get(vid)
        if extra and extra["format"]==r["format"]:lines=extra["lines"]
        if lines:
            out["coverage"]+=1
            prev=Counter(words(" ".join(s for _,s in lines)))
            shared=[x for x,n in top if n>=2 and prev[x]>=2]
            if len(shared)>=2:
                at,quote=next((a,s) for a,s in lines if set(words(s))&set(shared))
                out["repeats"].append(dict(title=r["title"],terms=shared[:5],at=at,text=quote[:150]))
        if not anchor or not duration(anchor) or not duration(r):continue
        if abs(duration(r)-duration(anchor))>duration(anchor)*.25:continue
        item=_summary(r)
        if item["views"] is None:continue
        opening=" ".join(s for a,s in lines if type(a) in (int,float) and 0<=a<10)[:230]
        item["opening"]=opening
        peers.append(item)
    out["repeats"].sort(key=lambda r:-len(r["terms"]))
    out["repeats"]=out["repeats"][:3]
    if anchor:
        peers.sort(key=lambda r:-r["views"])
        out.update(match=_summary(anchor),start=w["start"],end=w["end"],source=w["source"],peerCount=len(peers))
        out["peers"]=peers[:1]+(peers[-1:] if len(peers)>1 else [])
        if len(peers)>=2 and peers[0]["opening"] and peers[-1]["opening"] and peers[0]["views"]!=peers[-1]["views"]:
            ideas.append(t("جملهٔ اول دو نمونه را مقایسه کن. برای آزمایش بعد، موضوع و مدت را ثابت بگیر و فقط نحوهٔ شروع را تغییر بده.",
                           "Compare the two opening lines. Test a new opening while keeping topic and duration fixed."))
    return out


def brief(p,w,data,fmt,rows):
    """Only an explicitly attached passage is shared with the local writer."""
    if not isinstance(data,dict):raise ValueError("Invalid transcript attachment")
    cues=read(data.get("subtitles"))
    anchor=selected(w,data,cues)
    if anchor and anchor["format"]!=fmt:
        raise ValueError("قالب سؤال و متن پیوست متفاوت است. / Attachment and question formats differ.")
    markers=sample(cues)
    label=anchor["title"] if anchor else base.tr(p["lang"],"متن محلی بدون اتصال به آمار","Unlinked local transcript")
    parts={k:markers[k] for k in ("first","middle","last")}
    ref=next((i+1 for i,r in enumerate(rows[:6]) if anchor and r["id"]==anchor["id"]),None)
    # A short cue may only contain a couple of words. Include its immediate
    # context without sending the entire transcript or repeating adjacent cues.
    n=len(cues)
    span=min(3,max(1,n//3))
    offsets={"first":0,"middle":(n-span+1)//2,"last":n-span}
    context={}
    for k,i in offsets.items():
        excerpt=" ".join(line for _,_,line in cues[i:i+span])
        trimmed=re.sub(r"\d+","…",excerpt)
        context[k]=trimmed[-220:] if k=="last" else trimmed[:220]
    text=base.tr(p["lang"],"نمونهٔ متن پیوست برای بازبینی","Attached transcript sample for review")
    text+=" · "+label+(f" [V{ref}]" if ref else "")
    text+="\n"+base.stamp(parts["first"]["start"],True)+" · "+parts["first"]["text"]
    return dict(excerpts=context,reference=f"V{ref}" if ref else None),text
