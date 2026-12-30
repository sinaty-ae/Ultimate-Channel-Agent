"""Profile-local evidence, bound to the exact channel, video and revision."""
import html
import re
import time
from urllib.parse import urlsplit
from . import base,catalog,evidence,media,google,comment_access,revisions


def path(p):
    return base.profile_dir(p["slug"])/"learning.json"


def book(p):
    data=base.read(path(p),None)
    if data is None:
        return dict(channel=p["channel_id"],revision=0,items={},history=[])
    if not p["channel_id"] or data.get("channel")!=p["channel_id"]:
        raise ValueError("پروندهٔ شواهد متعلق به کانال دیگری است. / Wrong evidence profile.")
    return data


def clean(text):
    return " ".join(html.unescape(re.sub(r"<[^>]*>","",text)).split())


def transcript(text,vid,duration=None):
    if not isinstance(text,str) or not text.strip() or len(text)>350000 or "\0" in text:
        raise ValueError("متن خالی یا نامعتبر است. / Invalid or empty transcript.")
    text=text.lstrip("\ufeff").replace("\r\n","\n").replace("\r","\n").strip()
    match=re.search(r"^Video ID:\s*(\S+)",text,re.M)
    if match and match[1]!=vid:
        raise ValueError("شناسهٔ فایل با ویدیو تطابق ندارد. / Transcript ID mismatch.")
    points=[]
    if "-->" in text:
        mode="vtt" if text.startswith("WEBVTT") else "srt"
        points=[(a,b,clean(s)) for a,b,s in media.cues(text)]
        if len(points)!=text.count("-->"):
            raise ValueError("زیرنویس ناقص است. / Incomplete subtitle cues.")
    elif match or re.search(r"^\[\d+:\d\d",text,re.M):
        mode="youtube"
        for line in text.splitlines():
            m=re.match(r"^\[([\d:.,]+)\]\s*(.+)",line)
            if m:
                t=base.seconds(m[1])
                points.append((t,t,clean(m[2])))
            elif line.startswith("[") and line.strip():
                raise ValueError("زمان‌بندی نامعتبر / Invalid timestamp")
    else:
        if text.startswith("WEBVTT"):raise ValueError("No timed cues")
        mode="txt"
        points=[(None,None,clean(s)) for s in re.split(r"\n|(?<=[.!؟?])\s+",text)]
    out=[]
    last=-1
    for start,end,line in points:
        if start is not None:
            if start<last or end>86400 or (duration and end>duration+max(5,duration*.02)):
                raise ValueError("زمان زیرنویس با ویدیو همخوان نیست. / Check timestamps and duration.")
            last=start
        if not base.words(line) or line.isdigit() or (out and base.key(out[-1][1])==base.key(line)):continue
        out.append([start,line])
    if not out or len(out)>15000:raise ValueError("متن قابل خواندن پیدا نشد. / No usable text or too many lines.")
    return dict(mode=mode,lines=out,words=sum(len(base.words(row[1])) for row in out),end=points[-1][1])


def linked_ids(text,fmt):
    found=[]
    for line in text.splitlines():
        line=line.strip()
        if not line:continue
        if catalog.VID.fullmatch(line):vid=line
        else:
            u=urlsplit(line)
            if u.scheme!="https" or u.netloc not in ("www.youtube.com","youtube.com","m.youtube.com"):
                raise ValueError("فقط لینک یوتیوب یا شناسهٔ ویدیو / Expected YouTube link or video ID.")
            if fmt=="short" and u.path.startswith("/shorts/"):
                vid=u.path[8:].rstrip("/")
            elif fmt=="long" and u.path=="/watch":
                from urllib.parse import parse_qs
                ids=parse_qs(u.query).get("v",[])
                vid=ids[0] if len(ids)==1 else ""
            else:vid=""
        if not catalog.VID.fullmatch(vid):
            raise ValueError("لینک با نوع فهرست همخوان نیست. / Wrong tab or invalid video.")
        if vid not in found:found.append(vid)
    if not 1<=len(found)<=250:raise ValueError("Choose 1–250 videos")
    return found


def public_lines(entries,vid):
    return evidence.comments([dict(snippet=dict(videoId=vid,topLevelComment=dict(
            snippet=dict(textDisplay=line)))) for line in entries if line.strip()],vid)


def resolve(refs,d):
    kind=d.get("kind")
    if kind not in ("short","long","caption","comments","api","lesson","clear"):
        raise ValueError("Invalid input type")
    text=d.get("text","")
    if not isinstance(text,str) or len(text)>350000:raise ValueError("Invalid input length")
    if kind in ("short","long") and d.get("tabConfirmed") is not True:
        raise ValueError("تطبیق با تب کانال را تأیید کن. / Confirm the source tab.")
    ids=linked_ids(text,kind) if kind in ("short","long") else [d.get("video")]
    if any(not isinstance(vid,str) or vid not in refs or not catalog.VID.fullmatch(vid) for vid in ids):
        raise ValueError("ویدیو در این فهرست نیست. / Unknown video in this scope.")
    if len({refs[vid]["cid"] for vid in ids})!=1:
        raise ValueError("در هر نوبت فقط یک کانال را وارد کن. / Import one channel tab at a time.")
    patch={}
    for vid in ids:
        v=refs[vid]
        if v.get("unavailable") and kind!="clear":raise ValueError("ویدیو در دسترس نیست. / Video unavailable.")
        if kind in ("short","long"):
            if v.get("format")=="live" or (kind=="short" and (v.get("duration") or 0)>180):
                raise ValueError("مدت یا قالب با شورت سازگار نیست. / Conflicting format.")
            item=dict(format=kind)
        elif kind=="caption":
            item=dict(caption=transcript(text,vid,v.get("duration")))
        elif kind=="comments":
            lines=[s.strip() for s in text.splitlines() if s.strip()]
            if len(lines)>100:raise ValueError("حداکثر ۱۰۰ نظر / Up to 100 comments")
            item=dict(comments=public_lines(lines,vid))
            if not item["comments"]:raise ValueError("نظر قابل بررسی پیدا نشد. / No eligible comments.")
        elif kind=="lesson":
            a,b=d.get("season"),d.get("episode")
            if not v["own"] or any(type(n)!=int or not 1<=n<=999 for n in (a,b)):
                raise ValueError("شماره فصل و قسمت لازم است. / Enter season and episode.")
            item=dict(season=a,episode=b)
        elif kind=="api":
            if not v.get("public"):raise ValueError("ابتدا مشخصات ویدیوی عمومی را تازه کن. / Refresh public metadata.")
            item={}
        else:item={}
        patch[vid]=item
    return patch


def read_public(vid):
    if comment_access.status()=="missing":
        raise ValueError("ابتدا دسترسی نظرات را در نمای مرکز تنظیم کن. / Set up comments in Overview.")
    data=google.request(google.DATA+"commentThreads",dict(videoId=vid))
    if (not isinstance(data,dict) or not isinstance(data.get("items"),list) or
            len(data["items"])>100 or any(not isinstance(item,dict) for item in data["items"])):
        raise ValueError("پاسخ نامعتبر یوتیوب / Invalid YouTube response.")
    rows=data["items"]
    try:
        comments=evidence.comments(rows,vid)
    except (AttributeError,TypeError):
        raise ValueError("پاسخ نامعتبر یوتیوب / Invalid YouTube response.") from None
    return dict(publicComments=comments,commentsAt=int(time.time()),received=len(rows))


def preview(p,refs,data,d):
    if (p["slug"]=="demo" or not p["channel_id"] or d.get("channel_id")!=p["channel_id"]
            or d.get("revision")!=data["revision"]):
        raise ValueError("اطلاعات تغییر کرده، صفحه را تازه کن. / Refresh first.")
    patch=resolve(refs,d)
    changed=[]
    for vid,fields in patch.items():
        old=data["items"].get(vid,{})
        if old.get("cid",refs[vid]["cid"])!=refs[vid]["cid"]:raise ValueError("Source channel mismatch")
        if d["kind"]=="clear" and not old:raise ValueError("برای این ویدیو دادهٔ واردشده وجود ندارد. / No import to clear.")
        if d["kind"] in ("short","long") and refs[vid].get("format") in ("long","short") and refs[vid]["format"]!=d["kind"]:
            raise ValueError("قالب با شواهد موجود متناقض است. / Resolve the previous format first.")
        if d["kind"]=="clear" or (d["kind"]=="api" and "publicComments" in old) or any(k in old and old[k]!=v for k,v in fields.items()):changed.append(vid)
    first=next(iter(patch.values()))
    cap=first.get("caption",{})
    digest=revisions.fingerprint([p["channel_id"],data["revision"],d["kind"],patch,
           [(v,refs[v]["cid"],refs[v]["title"]) for v in patch]])
    return patch,dict(key=digest,matched=len(patch),replaced=len(changed),words=cap.get("words"),
           cues=len(cap.get("lines",[])),sample=cap.get("lines",[[None,""]])[0][1][:125],
           comments=len(first.get("comments",[])),titles=[refs[v]["title"] for v in list(patch)[:3]])


def commit(p,refs,data,patch,kind,scope,before):
    now=int(time.time())
    for vid,fields in patch.items():
        if kind=="clear":
            data["items"].pop(vid,None)
            continue
        row=data["items"].setdefault(vid,dict(cid=refs[vid]["cid"]))
        if kind=="comments":
            fields["comments"]=list(dict.fromkeys(fields["comments"]+row.get("comments",[])))[:300]
        row.update(fields)
        row.setdefault("dates",{})[{"short":"format","long":"format"}.get(kind,kind)]=now
    data["history"].append(dict(at=now,kind=kind,scope=scope,count=len(patch),before=before))
    data["history"]=data["history"][-100:]
    current=book(p)
    if current["revision"]!=data["revision"]:raise ValueError("اطلاعات تغییر کرده. / Reload first.")
    data["revision"]+=1
    base.save(path(p),data)


def combine(v,cid,notes,row):
    if not row or row.get("cid")!=cid:return notes
    note=dict(notes)
    if row.get("format"):v["tabFormat"]=row["format"]
    if row.get("caption") and not note.get("transcript"):
        note["transcript"]="\n".join(line for _,line in row["caption"]["lines"])
    notes=[note.get("comments",""),*row.get("comments",[]),*row.get("publicComments",[])]
    if any(notes):
        unique={}
        for line in "\n".join(notes).splitlines():
            if line.strip():unique.setdefault(base.key(line),line)
        note["comments"]="\n".join(unique.values())
    return note
