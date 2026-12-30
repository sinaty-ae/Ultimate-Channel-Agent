"""Channel-local narrative sources. Keep private additions separate from imports and analytics."""
import hashlib
import json
import re
from . import base,metrics,poker_terms,sources,speech_review as speech

def path(p):
    file=base.profile_dir(p["slug"])/"story-memory.json"
    if file.resolve()!=file:raise ValueError("Check content memory location")
    return file

def read(p):
    blank=dict(version=1,channel=p.get("channel_id"),revision=0,terms="",items={},topics=[])
    if not p.get("slug") or not p.get("channel_id"):return blank
    file=path(p)
    if file.exists() and file.stat().st_size>32_000_000:raise ValueError("Content memory size")
    data=base.read(file,blank)
    if (not isinstance(data,dict) or data.get("version")!=1 or data.get("channel")!=p["channel_id"]
            or type(data.get("revision"))!=int or not isinstance(data.get("items"),dict)
            or not isinstance(data.get("topics"),list) or not all(isinstance(t,str) for t in data["topics"])
            or any(not isinstance(x,dict) or x.get("format") not in ("short","long") or
                   not isinstance(x.get("title"),str) or not isinstance(x.get("lines"),list)
                   for x in data["items"].values())):
        raise ValueError("حافظهٔ محتوا با کانال همخوان نیست. / Check local content memory.")
    poker_terms.parse(data.get("terms"))
    return data

def summary(p,data):
    return dict(revision=data["revision"],terms=data["terms"],topics=data["topics"],
                enabled=poker_terms.enabled(p),builtins=len(poker_terms.TERMS),
                items=[dict(id=k,title=v["title"]) for k,v in data["items"].items()])

def edit(p,w,d):
    if not p.get("channel_id") or not p.get("slug") or d.get("online"):raise ValueError("Local channel required")
    data=read(p)
    if type(d.get("revision"))!=int or d["revision"]!=data["revision"]:
        raise ValueError("حافظه تغییر کرده. دستیار را دوباره باز کن. / Reopen assistant to refresh memory.")
    op=d.get("op")
    if op=="terms":
        poker_terms.parse(d.get("terms"))
        data["terms"]=d["terms"].strip()
    elif op=="store":
        raw=d.get("subtitles")
        rows=speech.read(raw)
        anchor=speech.selected(w,d,rows)
        if not anchor or not w or w.get("channel_id")!=p["channel_id"] or not speech.duration(anchor):
            raise ValueError("ویدیوی متناظر در گزارش را انتخاب کن. / Select the matching upload.")
        if d.get("confirmed") is not True:raise ValueError("Confirm the edit matches the upload")
        vid=anchor["id"]
        if vid in data["items"] and d.get("replace") is not True:
            raise ValueError("متن قبلی حفظ شد. / Existing transcript preserved.")
        clean=sources.transcript(raw,vid,speech.duration(anchor))
        if clean["mode"] not in ("srt","vtt"):raise ValueError("Timed captions required")
        data["items"][vid]=dict(title=anchor["title"],format=anchor["format"],duration=speech.duration(anchor),
                                lines=clean["lines"],window=metrics.window_key(w))
    elif op=="forget":
        if d.get("confirmed") is not True or d.get("video") not in data["items"]:raise ValueError("Check saved upload")
        del data["items"][d["video"]]
    elif op in ("reserve","release"):
        title=d.get("topic")
        if not isinstance(title,str) or not 1<=len(title.strip())<=200 or not base.words(title):raise ValueError("Check topic")
        title=title.strip()
        if op=="reserve":
            if base.key(title) in {base.key(t) for t in data["topics"]}:raise ValueError("موضوع قبلاً ثبت شده. / Already held.")
            if len(data["topics"])>=150:raise ValueError("Release an older topic first")
            data["topics"].append(title)
        elif title in data["topics"]:data["topics"].remove(title)
        else:raise ValueError("Unknown topic")
    else:raise ValueError("Unknown content operation")
    data["revision"]+=1
    if len(json.dumps(data,ensure_ascii=False,indent=2).encode())>32_000_000:raise ValueError("Content memory full")
    base.save(path(p),data)
    return summary(p,data)

def proof(raw,revision):
    return hashlib.sha256((str(revision)+"\n"+raw).encode()).hexdigest()

def correct(p,d):
    raw=d.get("subtitles")
    speech.read(raw)
    data=read(p)
    if d.get("proof")!=proof(raw,data["revision"]):raise ValueError("پیش‌نمایش را تازه کن. / Refresh suggestions.")
    edits=poker_terms.find(p,raw,data["terms"])
    result=poker_terms.apply(raw,edits,d.get("selected"))
    speech.read(result)
    return dict(subtitles=result,applied=len(d["selected"]))

def catalog(p,w,data):
    """Deduplicate by ID across windows. Performance always comes from w alone."""
    records={}
    cid=p.get("channel_id")
    stored={}
    windows=[w] if w else []
    if cid and p.get("slug"):
        stored=sources.book(p)["items"]
        windows.extend(x for x in metrics.history(p) if x.get("channel_id")==cid)
    for window in windows:
        if window.get("channel_id")!=cid:continue
        for item in speech.videos(window):
            records.setdefault(item["id"],item)
    for vid,item in data["items"].items():
        records.setdefault(vid,dict(id=vid,title=item["title"],format=item["format"]))
    for vid,r in records.items():
        doc=stored.get(vid,{})
        lines=doc.get("caption",{}).get("lines",[]) if cid and doc.get("cid")==cid else []
        r.update(lines=lines,origin="archive" if lines else "title")
        entry=data["items"].get(vid)
        if entry and entry["format"]==r["format"]:r.update(lines=entry["lines"],origin="saved")
    return records

_STOP=set(base.words("پوکر این اون یک یه دوتا دو چرا چطوری چطور چجوری چه کدوم میشه برای اگه اگر هم روی رو با بازی دست درس فصل شورت قسمت تو شما میکنی آموزش مقدماتی توی داریم وقتی تگزاس هولدم the this your how and are for what why you poker video"))
_ALIAS={"کارتها":"کارت","کارتهای":"کارت","آوتها":"آوت","کیکرت":"کیکر","بازیکنا":"بازیکن","فلوپ":"فلاپ",
        "بلوفها":"بلوف","دلارها":"دلار","position":"پوزیشن","outs":"آوت","kicker":"کیکر","bluff":"بلوف"}

def tokens(s):
    return {_ALIAS.get(k,k) for k in base.words(s) if (len(k)>1 or k.isdecimal()) and k not in _STOP}

def index(p,rec,data,records):
    entries=[]
    def add(title,ref,kind,at=None,quote=None,joined=False):
        value=quote or title
        entries.append((base.key(value),tokens(value),dict(title=title,kind=kind,at=at,quote=value[:200],video=ref,joined=joined)))
    for vid,r in records.items():
        add(r["title"],vid,"title")
        lines=r["lines"]
        for i in range(len(lines)):
            a,text=lines[i]
            if text:add(r["title"],vid,"speech",a,text)
            if i+1<len(lines) and len(text)<110:
                add(r["title"],vid,"speech",a,text+" "+lines[i+1][1],True)
    for kind,items in [("held",data["topics"]),("profile",p.get("topics",[])),
                       ("feedback",[x["topic"] for x in rec.get("decisions",[]) if x.get("topic")])]:
        for title in items:
            if title:add(title,None,kind)
    return entries

def search(entries,query,strict=False):
    if not isinstance(query,str) or len(query)>500:raise ValueError("Check topic")
    key=base.key(query)
    if not key:return []
    words=tokens(query)
    found={}
    for norm,terms,meta in entries:
        exact=key==norm or len(key)>=14 and key in norm
        shared=words & terms
        score=len(shared)/max(1,len(words|terms))
        duplicate=exact or (len(shared)>=3 and score>=.8)
        if not duplicate and (strict or not shared or len(shared)<min(2,len(words))):continue
        if not duplicate and len(words)>2 and score<.18:continue
        rank=(int(duplicate),int(exact),score,len(shared))
        ref=meta["video"] or meta["title"]
        if ref not in found or rank>found[ref][0]:
            found[ref]=(rank,dict(meta,shared=sorted(shared)[:8],duplicate=duplicate))
    return [v for _,v in sorted(found.values(),key=lambda x:x[0],reverse=True)[:5]]
