"""Read local subtitles and retention exports. Never edit the original media."""
import html
import json
import re
from collections import Counter
from .base import key,norm,number,pick,rows,seconds,stamp,tr,words
from .editor import hook,tokens

def cues(text):
    out=[]
    lines=text.lstrip("\ufeff").splitlines()
    for i,line in enumerate(lines):
        if "-->" not in line: continue
        a,b=line.split("-->",1)
        if not b.strip(): raise ValueError("Missing end time")
        t,u=seconds(a),seconds(b.strip().split()[0])
        if u<=t or (out and t<out[-1][0]): raise ValueError("Check subtitle order and duration")
        body=[]
        for ln in lines[i+1:]:
            if not ln.strip() or "-->" in ln: break
            body.append(ln.strip())
        s=html.unescape(re.sub(r"<[^>]*>",""," ".join(body)))
        if s: out.append((t,u,s))
    if not out: raise ValueError("زیرنویس زمان‌دار لازم است / Supply SRT or VTT")
    return out

def analyze(text,lang,minimum=20,maximum=55):
    f=lambda a,b:tr(lang,a,b)
    c=cues(text)
    if not 5<=minimum<=maximum<=180: raise ValueError("5 ≤ min ≤ max ≤ 180")
    gaps=[]; candidates=[]; cuts=[]
    def terms(seq):
        return set(tokens(" ".join(v[2] for v in seq)))
    for i,(a,b,s) in enumerate(c):
        if norm(s).strip(" .،,") in {"اممم","اوم","خب","یعنی","مثلا","um","uh","basically","okay"}:
            cuts.append(dict(time=stamp(a,True),end=stamp(b,True),kind="filler",text=s))
        if i:
            prev=c[i-1]
            gap=a-prev[1]
            if gap>=.65:
                cuts.append(dict(time=stamp(prev[1],True),end=stamp(a,True),kind="pause",text=prev[2][-50:]))
            if len(words(s))>=3 and words(prev[2])[:5]==words(s)[:5]:
                cuts.append(dict(time=stamp(prev[0],True),end=stamp(prev[1],True),kind="repeat",text=prev[2]))
            left,right=terms(c[max(0,i-5):i]),terms(c[i:i+5])
            change=1-len(left&right)/max(1,len(left|right))
            gaps.append((min(gap,5)+3*change+int(prev[2].endswith(("؟","?","!","."))),int(a)))
        if not tokens(s): continue
        if norm(s).startswith(("هر سه جواب","هر کدوم رو","یادته","یادت هست","این دفعه","همون","قسمت بعد","as we saw","remember when","last time","as i said")): continue
        end=i
        while end<len(c) and c[end][1]-a<=maximum:
            u=c[end][1]; length=u-a
            if end>i and c[end][0]-c[end-1][1]>4: break
            if length>=minimum:
                tail=c[end][2]
                rank=hook(s)["score"]+18*tail.endswith((".","!","؟","?"))-abs(length-(minimum+maximum)/2)/2
                if tail.endswith(("؟","?")): rank-=28
                if i and not c[i-1][2].endswith((".","!","؟","?")): rank-=35
                if words(s)[0] in ("و","اما","بعد","پس","so","and","but","then"): rank-=25
                candidates.append((rank,i,end))
            end+=1
    clips=[]
    for _,i,j in sorted(candidates,reverse=True):
        a,b=c[i][0],c[j][1]
        if any(a<z["to"] and b>z["from"] for z in clips): continue
        quote=" ".join(v[2] for v in c[i:j+1])
        opening=re.split(r"(?<=[.!؟?])\s+",c[i][2])[0].strip()
        question=re.search(r"(?:^|[.!؟?]\s+)([^.!؟?]{5,100}[؟?])",quote)
        lead=question.group(1).strip() if question else opening
        subject=f("تو چی فکر می‌کنی؟","Your call?") if question else f("اول حدس بزن","Make a guess")
        if not question and not opening.endswith((".","!")):
            lead=quote.split(".")[0][:140].strip()
        clips.append({"from":a,"to":b,"start":stamp(a,True),"end":stamp(b,True),"text":quote,
          "hook":lead,
          "overlay":subject,"loop":c[j][2]})
        if len(clips)==5: break
    length=c[-1][1]
    boundaries=[0]
    for _,at in sorted(gaps,reverse=True):
        if all(abs(at-x)>=max(10,min(90,length/10)) for x in boundaries) and length-at>=10:
            boundaries.append(at)
        if len(boundaries)>=min(9,max(3,int(length//90)+1)): break
    boundaries.sort()
    chapters=[]
    for a,b in zip(boundaries,boundaries[1:]+[length]):
        seq=[v[2] for v in c if a<=v[0]<b]
        label=re.split(r"[.؟?!،,]", " ".join(seq),maxsplit=1)[0].strip()
        if len(words(label))<2 or len(label)>65:
            label=" · ".join(w for w,n in Counter(tokens(" ".join(seq))).most_common(3))
        chapters.append(stamp(a)+" "+(label or f("بخش","Section")))
    return dict(duration=length,chapter_ready=len(chapters)>=3 and length>=30,chapters=chapters,
        cuts=cuts,clips=clips,note=f("پیشنهادها را با تصویر تطبیق بده. مکث می‌تواند فرصت فکر کردن باشد.",
            "Check the visuals before editing. A pause can give viewers time to think."))

def retention(text,duration=None,subtitles="",axis="auto",unit="auto"):
    obj=json.loads(text.lstrip("\ufeff \r\n\t")) if isinstance(text,str) and text.lstrip("\ufeff \r\n\t").startswith("{") else text
    if isinstance(obj,dict) and "curve" in obj:
        curve=obj["curve"]
        if not isinstance(curve,list) or len(curve)<2 or any(
                not isinstance(pt,list) or len(pt)!=2 or any(type(n) not in (int,float) for n in pt)
                or not 0<=pt[0]<=1 or not 0<=pt[1]<float("inf") for pt in curve):
            raise ValueError("Invalid API curve")
        duration=obj.get("duration") or duration
        axis=unit="ratio"
        table=[{key("elapsedVideoTimeRatio"):x,key("audienceWatchRatio"):y} for x,y in curve]
    else:
        table=rows(text)
    head=table[0]
    def field(names):
        return next((key(n) for n in names if key(n) in head),None)
    xratio=field(["elapsedVideoTimeRatio","fraction"])
    xpct=field(["video position (%)","position pct","percent","درصد ویدیو","درصد پیشرفت ویدیو","relativeVideoTime","video position"])
    xsec=field(["seconds","time","time (seconds)","elapsed seconds","زمان","ثانیه","زمان ویدیو","timestamp"])
    yr=field(["audienceWatchRatio","ratio"])
    x=xratio or xpct or xsec
    y=yr or field(["retention","audience retention (%)","audience retention","absolute audience retention","viewers","حفظ مخاطب","ماندگاری مخاطب","درصد تماشاگران","درصد حفظ مخاطب"])
    if axis=="auto":
        axis="ratio" if xratio else "percent" if xpct else "seconds" if xsec else ""
    if axis not in ("ratio","percent","seconds") or unit not in ("auto","percent","ratio"):
        raise ValueError("واحد محور زمان را انتخاب کن / Specify seconds, percent or ratio")
    x=x or list(head)[0]
    if not y and len(head)==2: y=list(head)[1]
    if not y or x==y: raise ValueError("Missing retention column")
    dur=seconds(duration) if duration else None
    if axis!="seconds" and not dur: raise ValueError("مدت واقعی لازم است / Supply actual video duration")
    points=[]
    for r in table:
        t=seconds(r[x]) if axis=="seconds" else number(r[x])
        v=number(r[y])
        if t==None or v==None: continue
        if axis=="percent": t=t*dur/100
        if axis=="ratio": t=t*dur
        if unit=="ratio" or (unit=="auto" and yr): v*=100
        if (dur and t>dur+.001) or (points and t<=points[-1][0]):
            raise ValueError("محور زمان نامعتبر / Time positions must increase within the video")
        points.append((round(t,4),round(v,3)))
    if len(points)<2: raise ValueError("Need at least two data points")
    c=cues(subtitles) if subtitles.strip() else []
    changes=[]; intro=None
    for (a,y0),(b,y1) in zip(points,points[1:]):
        if a<=30<=b: intro=round(y0+(y1-y0)*(30-a)/(b-a),2)
        if y0==y1: continue
        changes.append(dict(start=stamp(a,True),end=stamp(b,True),pp=round(y1-y0,2),
            text=" ".join(s for t,u,s in c if t<b and u>a)[:220]))
    return dict(points=points,at30= intro,first=points[0][1],last=points[-1][1],
        drops=sorted((z for z in changes if z["pp"]<0),key=lambda z:z["pp"])[:5],
        spikes=sorted((z for z in changes if z["pp"]>0),key=lambda z:-z["pp"])[:3])
