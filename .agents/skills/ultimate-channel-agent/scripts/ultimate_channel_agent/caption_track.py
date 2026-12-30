"""Plain text SRT / WebVTT cues. Imported timings and narration estimates stay separate."""
from collections import Counter
import html
import re
from . import base, storyboard, revisions

TIME=re.compile(r"(?:(\d{1,2}):)?([0-5]\d):([0-5]\d)[.,](\d{3})")
TAG=re.compile(r"</?(?:c(?:\.[^ >]+)?|i|u|b|lang|v|ruby|rt)(?:\s+[^>]*)?>|<\d{2}:\d{2}(?::\d{2})?[.]\d{3}>",re.I)


def milliseconds(s):
    m=TIME.fullmatch(base.norm(s))
    if not m:raise ValueError("زمان دقیق با میلی‌ثانیه لازم است. / Invalid subtitle timestamp.")
    h,mins,sec,ms=map(int,(m[1] or "0",m[2],m[3],m[4]))
    return ((h*60+mins)*60+sec)*1000+ms


def parse(raw,offset=0):
    if not isinstance(raw,str) or not raw.strip() or "\0" in raw or len(raw)>250000:
        raise ValueError("فایل متنی خالی یا بیش از ۲۵۰ هزار نویسه است. / Check file and length.")
    if type(offset) is not int or abs(offset)>60000:
        raise ValueError("جابجایی تا ۶۰ ثانیه مجاز است. / Use an integer offset within 60,000 ms.")
    text=raw.lstrip("\ufeff").replace("\r\n","\n").replace("\r","\n").strip()
    if any(ord(ch)<32 and ch not in ("\n","\t") for ch in text):
        raise ValueError("فایل متنی معتبر نیست. / Invalid text file.")
    blocks=re.split(r"\n[ \t]*\n+",text)
    fmt="vtt" if text.startswith("WEBVTT") else "srt"
    if fmt=="vtt":
        header=blocks.pop(0)
        if "-->" in header:raise ValueError("پس از WEBVTT خط خالی لازم است. / Missing blank line.")
    rows=[]
    stripped=False
    for block in blocks:
        lines=block.strip().splitlines()
        if not lines:continue
        if fmt=="vtt" and re.match(r"^(?:NOTE|STYLE|REGION)(?:\s|$)",lines[0]) and "-->" not in block:
            stripped=True
            continue
        if "-->" not in lines[0] and (fmt=="vtt" or lines[0].strip().isdigit()):lines.pop(0)
        if len(lines)<2 or block.count("-->")!=1 or "-->" not in lines[0]:
            raise ValueError("بخش زیرنویس ناقص است. / Incomplete cue "+str(len(rows)+1))
        left,right=lines[0].split("-->")
        fields=right.strip().split()
        if not fields or len(fields)>1 and fmt!="vtt":raise ValueError("Invalid end time")
        a=milliseconds(left)+offset
        b=milliseconds(fields[0])+offset
        if a<0 or b<=a or b>86400000 or rows and a<rows[-1]["start"]:
            raise ValueError("زمان یا ترتیب نادرست در بخش / Invalid time or order at cue "+str(len(rows)+1))
        original="\n".join(lines[1:]).strip()
        body=html.unescape(TAG.sub("",original)).strip()
        if not body or "-->" in body or "\0" in body or "\r" in body or "\n\n" in body or len(body)>4000:
            raise ValueError("متن نامعتبر در بخش / Invalid cue text "+str(len(rows)+1))
        stripped|=original!=body or len(fields)>1
        rows.append(dict(start=a,end=b,text=body))
    if not 1<=len(rows)<=4000:raise ValueError("بین ۱ تا ۴۰۰۰ بخش لازم است. / Use 1 to 4,000 cues.")
    return dict(cues=rows,mode=fmt,offset=offset,plain=stripped)


def match(script,cues):
    a=base.words(script)
    b=base.words(" ".join(q["text"] for q in cues))
    if not a or not b:return None
    size=min(3,len(a),len(b))
    def groups(seq):
        return Counter(tuple(seq[i:i+size]) for i in range(len(seq)-size+1))
    common=sum((groups(a)&groups(b)).values())
    return dict(similarity=round(200*common/(len(a)+len(b)-2*size+2),1),
                exact=a==b,size=size,scriptWords=len(a),cueWords=len(b))


def digest(c):
    return revisions.fingerprint([c["format"],c["script"]])


def summary(track,c):
    stats=Counter()
    issues=[]
    last_end=0
    cues=track["cues"]
    pause=0
    for index,row in enumerate(cues,1):
        a,b=row["start"],row["end"]
        text=row["text"]
        reasons=[]
        if a<last_end:reasons.append("overlap")
        if b-a<700:reasons.append("brief")
        if len(" ".join(text.split()))*1000/(b-a)>19:reasons.append("speed")
        if len(text.splitlines())>2:reasons.append("lines")
        if any(len(line)>39 for line in text.splitlines()):reasons.append("wide")
        if last_end and a-last_end>2500:pause+=1
        last_end=max(last_end,b)
        if reasons:
            stats.update(reasons)
            if len(issues)<20:
                issues.append(dict(index=index,at=storyboard.stamp(a,True),issues=reasons,text=text[:150]))
    return dict(mode=track["mode"],offset=track["offset"],plain=track["plain"],count=len(cues),
                start=storyboard.stamp(cues[0]["start"],True),end=storyboard.stamp(last_end,True),
                issues=issues,stats=dict(stats),pauses=pause,match=match(c["script"],cues),
                changed=track.get("script")!=digest(c),lines=cues[:2],at=track.get("at"))


def propose(c,d):
    if c["format"]=="post" or c["stage"] in ("linked","archived"):
        raise ValueError("یک پروژهٔ ویدیویی فعال انتخاب کن. / Select an active video project.")
    track=parse(d.get("text"),d.get("offset",0))
    track["script"]=digest(c)
    preview=summary(track,c)
    preview["proof"]=revisions.fingerprint([c["id"],c["updated"],track])
    return track,preview


def update(c,d,now):
    if c["format"]=="post" or c["stage"] in ("linked","archived"):
        raise ValueError("An active video project is required.")
    if d["op"]=="detach_track":
        if not c.get("track") or d.get("confirmed") is not True:raise ValueError("Confirm unlink.")
        c.pop("track")
    else:
        track,preview=propose(c,d)
        if preview["proof"]!=d.get("proof") or d.get("confirmed") is not True:
            raise ValueError("ابتدا نسخهٔ فعلی را بررسی کن. / Preview the current file first.")
        if preview["stats"].get("overlap"):
            raise ValueError("زمان‌های هم‌پوشان را اصلاح کن. / Fix overlapping cues first.")
        comparison=preview["match"]
        if comparison and not comparison["exact"] and d.get("acknowledged") is not True:
            raise ValueError("اختلاف متن نیاز به تأیید دارد. / Review the difference in narration.")
        c["track"]=dict(track,at=now)
    c.update(captions=False,reviewed=False)
    if c["stage"]=="ready":c["stage"]="writing"


def render(p,c,kind):
    track=c.get("track")
    if not track or track["script"]!=digest(c):
        raise ValueError("متن تغییر کرده، فایل را دوباره بررسی کن. / Review captions against the current script.")
    cues=track["cues"]
    if kind=="timed_srt":return storyboard.captions(dict(wide=0,cues=cues))
    f=lambda a,b:a if p["lang"]=="fa" else b
    rows=["# "+f("فهرست نماها با زمان فایل","Shot list using imported timing"),"",
          f("جابجایی بر حسب میلی‌ثانیه","Offset in milliseconds")+" · "+str(track["offset"]),""]
    for i,scene in enumerate(storyboard.compose(p,cues),1):
        rows+=["## "+str(i)+" · "+storyboard.stamp(scene["start"],True)+" – "+storyboard.stamp(scene["end"],True),"",
            re.sub(r"([\\\[\]<>*_#\x60!|])",r"\\\1",scene["text"]),"",scene["visual"],""]
    return "\n".join(rows)
