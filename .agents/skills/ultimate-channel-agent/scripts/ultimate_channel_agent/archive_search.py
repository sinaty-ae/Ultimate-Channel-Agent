"""Channel-only search over imported, locally stored transcript lines."""
from collections import Counter
import math
import re
from . import base,release_kit,sources,storyboard,revisions


def words(s):
    # Treat a Persian half-space like a word boundary. Normalization also handles digits.
    return base.words(s.replace("\u200c"," "))


def stamp(v):
    return storyboard.stamp(round(v*1000),True) if v is not None else None


def index_lines(cap):
    out=[]
    prev=-1
    for v in cap.get("lines",[]):
        if not isinstance(v,(list,tuple)) or len(v)!=2 or not isinstance(v[1],str):continue
        point,body=v
        if point is not None:
            if type(point) not in (int,float) or not math.isfinite(point) or not prev<=point<=86400 or point<0:
                return []
            prev=point
        tokens=words(body)
        if tokens:out.append((point,body,tokens))
    return out


def matches(lines,query):
    """Match complete words, optionally spanning one neighboring cue without guessing an end."""
    if not query:return []
    events=[]
    for i,(at,body,tokens) in enumerate(lines):
        tail=[]
        first=query[0]
        if first not in tokens:continue
        if i+1<len(lines):
            nxt,_,more=lines[i+1]
            if at is not None and nxt is not None and 0<=nxt-at<=8:
                tail=more[:len(query)-1]
        joined=tokens+tail
        for j,w in enumerate(tokens):
            if w==first and joined[j:j+len(query)]==query:
                events.append((i,i+int(j+len(query)>len(tokens))))
                break
    return events


def extract(lines,first,last):
    def excerpt(i):
        if 0<=i<len(lines):
            return dict(text=lines[i][1][:280],time=stamp(lines[i][0]))
        return None
    return dict(time=stamp(lines[first][0]),line=first+1,last=last+1,text=" ".join(x[1] for x in lines[first:last+1])[:520],
                before=excerpt(first-1),after=excerpt(last+1))


def inspect(p,d):
    if d.get("online"):raise ValueError("Offline only")
    query=d.get("topic","")
    if not isinstance(query,str) or len(query)>120 or query.strip() and not words(query):
        raise ValueError("عبارتی تا ۱۲۰ نویسه وارد کن. / Enter up to 120 characters.")
    query=query.strip()
    tokens=words(query)
    library=release_kit.library(p)[1]
    ident=d.get("video") or ""
    if not isinstance(ident,str) or ident and ident not in library:
        raise ValueError("این ویدیو در آرشیو کانال نیست. / Video is not in this channel.")
    subset=d.get("format","all")
    if subset not in ("all","short","long","unknown"):raise ValueError("Invalid format.")
    if not p.get("channel_id"):library={}
    data=sources.book(p)["items"] if library else {}
    rows=[]
    modes=Counter()
    scanned=0
    timed=0
    population=0
    for vid,video in library.items():
        if ident and ident!=vid or subset!="all" and subset!=video["format"]:continue
        population+=1
        doc=data.get(vid,{})
        if doc.get("cid")!=p["channel_id"] or not doc.get("caption"):continue
        cap=doc["caption"]
        lines=index_lines(cap)
        if not lines:continue
        scanned+=1
        modes[cap["mode"]]+=1
        has_time=all(line[0] is not None for line in lines)
        if has_time:timed+=1
        events=matches(lines,tokens)
        if tokens and not events:continue
        opening=[x for x in lines if x[0]<15] if has_time else []
        first_question=next((x for x in lines if "؟" in x[1] or "?" in x[1]),None)
        rows.append(dict(id=vid,title=video["title"],format=video["format"],published=video["published"],mode=cap["mode"],
           firstQuestion=stamp(first_question[0]) if first_question else None,
           opening=" ".join(x[1] for x in opening)[:650],timed=has_time,
           proof=proof(video,cap["mode"],lines),wordCount=sum(len(x[2]) for x in lines),count=len(events),
           hits=[extract(lines,a,b) for a,b in events[:(40 if ident else 3)]] if tokens else [extract(lines,0,0)]))
    rows.sort(key=lambda x:(-x["count"],-x["published"],x["id"]))
    return dict(topic=query,format=subset,video=ident,scanned=scanned,total=population,timed=timed,
                modes=dict(modes),found=len(rows),matches=sum(r["count"] for r in rows),items=rows[:60])


def proof(video,mode,lines):
    return revisions.fingerprint([video["id"],video["title"],mode,[(at,text) for at,text,_ in lines]])


_END=re.compile(r"""[.!?؟…]+[»”"')\]]*$""")
_CONT=re.compile(r"^(?:که|و|ولی|چون|اما|تا|یا|پس از|بنابراین|همچنین|یعنی|برای اینکه|which|and|because|that|but|or|so)\b",re.I)


def boundary(lines,index):
    """Classify a cut before index without claiming a precise audio endpoint."""
    if index==0 or index==len(lines):return "edge"
    before,body,_=lines[index-1]
    after,text,_=lines[index]
    if before is not None and after is not None and after-before>=9:return "pause"
    if _END.search(body.rstrip()):return "sentence"
    if body.rstrip().endswith(("،",",",":","؛","-","—")) or _CONT.match(text.lstrip()):
        return "join"
    return "unknown"


def suggested_range(lines,hit,last):
    # Seek the preceding sentence, with limited context for unpunctuated tracks.
    start=hit
    for i in range(hit,max(-1,hit-7),-1):
        kind=boundary(lines,i)
        if kind in ("pause","edge","sentence"):
            start=i
            break
        if not i:break
        a,b=lines[i-1][0],lines[hit][0]
        if a is not None and b is not None and b-a>12:break
        if sum(len(x[1])+1 for x in lines[i-1:last+1])>10000:break
        if kind=="join" and start==i:start=i-1
    end=last
    count=sum(len(x[2]) for x in lines[start:end+1])
    size=sum(len(x[1])+1 for x in lines[start:end+1])
    ends=[]
    while True:
        kind=boundary(lines,end+1)
        if kind in ("sentence","pause","edge"):
            ends.append((end,count))
            if count>=45 or kind!="sentence":break
        if count>=85 or end-start>=24 or end+1>=len(lines):break
        at,text,terms=lines[end+1]
        if lines[start][0] is not None and at is not None and at-lines[start][0]>=35:break
        if size+len(text)+1>10000:break
        count+=len(terms)
        size+=len(text)+1
        end+=1
    # Prefer a complete thought over a longer fragment at the duration limit.
    if ends:end=ends[-1][0]
    return start,end


def passage(p,d):
    """Return a contiguous, editable copy of indexed source lines, never a media cut."""
    vid=d.get("video")
    if d.get("online") or not p.get("channel_id") or not isinstance(vid,str):raise ValueError("Offline channel only.")
    video=release_kit.library(p)[1].get(vid)
    doc=sources.book(p)["items"].get(vid,{})
    cap=doc.get("caption") or {}
    if not video or doc.get("cid")!=p["channel_id"] or not cap:
        raise ValueError("منبع در این کانال نیست. / Missing channel transcript.")
    lines=index_lines(cap)
    if not lines or proof(video,cap["mode"],lines)!=d.get("proof"):
        raise ValueError("متن تغییر کرده. دوباره جست‌وجو کن. / Transcript changed. Search again.")
    first=d.get("line")
    last=d.get("last",first)
    if type(first) is not int or type(last) is not int or not 1<=first<=last<=min(first+1,len(lines)):
        raise ValueError("Invalid match.")
    auto="start" not in d and "end" not in d
    left,right=suggested_range(lines,first-1,last-1)
    start=d.get("start",left+1 if auto else first)
    end=d.get("end")
    if end is None:end=max(last,right+1)
    if (type(start) is not int or type(end) is not int or not 1<=start<=first<=last<=end<=len(lines)
            or end-start>=80):
        raise ValueError("محدوده باید عبارت و حداکثر ۸۰ سطر را دربر بگیرد. / Include the match within 80 lines.")
    chosen=lines[start-1:end]
    script="\n".join(x[1] for x in chosen)
    if len(script)>40000 or "\x00" in script:
        raise ValueError("بخش کوتاه‌تری انتخاب کن. / Select a shorter passage.")
    times=[x[0] for x in chosen]
    timed=None not in times
    after=lines[end][0] if end<len(lines) else None
    gap=timed and any(b-a>=9 for a,b in zip(times,times[1:]))
    fa=p["lang"]=="fa"
    label=(f"سطرهای {start} تا {end}" if fa else f"Lines {start}–{end}")
    if timed:label+=(" · شروع " if fa else " · starts ")+stamp(times[0])
    entry=f'{video["title"]} [{vid}] · {label}'
    note=("متن برگرفته از آرشیو است. شروع و پایان را با فایل اصلی تطبیق بده و روایت را مستقل بازنویسی کن."
          if fa else "Archive excerpt. Check the boundaries against the recording and rewrite for a standalone Short.")
    question=next((x[1] for x in chosen if x[1].strip().endswith(("?","؟")) and 12<=len(x[1])<=95),"")
    title=question or (("برشی از " if fa else "From ")+video["title"])[:190]
    return dict(video=vid,start=start,end=end,total=len(lines),words=sum(len(x[2]) for x in chosen),
        at=stamp(times[0]) if timed else None,nextStart=stamp(after) if timed and after is not None and after>times[-1] else None,
        bounds=dict(auto=auto,lead=first-start,left=boundary(lines,start-1),right=boundary(lines,end)),
        gap=gap,lines=[dict(line=i,time=stamp(x[0]),text=x[1],hit=first<=i<=last) for i,x in enumerate(chosen,start)],
        fields=dict(title=title,format="short",script=script,notes=note,sources=entry[:6000]))


def topic_mentions(p, terms):
    """Match the radar dictionary in a single pass. Return attribution, not private text."""
    result = dict(total=0, scanned=0, topics={}, available=True)
    if not p.get("channel_id") or not terms:
        return result
    by_first = {}
    for term, topic in terms.items():
        key = words(term)
        if key and len(term) <= 120:
            by_first.setdefault(key[0], []).append((key, term, topic))
    try:
        docs = sources.book(p)["items"]
        videos = release_kit.library(p)[1]
    except (ValueError, KeyError, TypeError, OSError):
        return dict(result, available=False)
    result["total"] = len(videos)
    found = {}
    for vid in videos:
        doc = docs.get(vid, {})
        if doc.get("cid") != p["channel_id"] or not doc.get("caption"):
            continue
        lines = index_lines(doc["caption"])
        if not lines:
            continue
        result["scanned"] += 1
        for i, (at, _, tokens) in enumerate(lines):
            right = []
            if i+1 < len(lines):
                nxt, _, more = lines[i+1]
                if at is not None and nxt is not None and 0 <= nxt-at <= 8:
                    right = more[:4]
            joined = tokens + right
            for offset, token in enumerate(tokens):
                for key, term, topic in by_first.get(token, ()):
                    if joined[offset:offset+len(key)] == key:
                        found.setdefault(topic, {}).setdefault(term, set()).add(vid)
    for topic, variants in found.items():
        result["topics"][topic] = dict(
            videos=len(set().union(*variants.values())),
            terms=[dict(phrase=term, videos=len(vids)) for term, vids in
                   sorted(variants.items(), key=lambda pair: (-len(pair[1]),pair[0]))])
    return result
