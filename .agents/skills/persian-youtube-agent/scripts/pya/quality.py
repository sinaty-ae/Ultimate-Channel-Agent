"""Private browser measurement review. No media paths, URL inputs or downloads."""
import base64
import math
import re
import shutil
import statistics
from pathlib import Path
import tempfile
import subprocess
import threading
from . import base, media

_slot=threading.BoundedSemaphore(1)

def whisper_status():
    root=base.HOME/"models"
    model=root/"ggml-whisper.bin"
    ok=model.resolve()==model and model.is_file() and model.stat().st_size>=10000000
    return dict(model=ok,ffmpeg=bool(shutil.which("ffmpeg")))


def speech_capabilities():
    """Probe the installed binary with no media and no model inference."""
    state=whisper_status()
    path=shutil.which("ffmpeg")
    found=False
    if path:
        try:
            proc=subprocess.run([path,"-nostdin","-hide_banner","-h","filter=whisper"],
                stdin=subprocess.DEVNULL,capture_output=True,timeout=6,
                creationflags=getattr(subprocess,"CREATE_NO_WINDOW",0))
            probe=(proc.stdout+proc.stderr)[:65536]
            found=proc.returncode==0 and all(flag in probe for flag in (
                b"Filter whisper",b"model",b"language",b"use_gpu",b"queue",b"destination",b"format",b"srt",b"max_len"))
        except (OSError,subprocess.TimeoutExpired):pass
    from . import speech
    return dict(state,filter=found,turbo=speech.available())


def whisper(p,d):
    # A single 16 kHz, mono signed PCM utterance at a time. Never let a user
    # supply a path, command option, media container or filter expression.
    from . import speech
    encoded=d.get("pcm")
    if not isinstance(encoded,str) or len(encoded)>5120000:raise ValueError("Check PCM length")
    pcm=base64.b64decode(encoded,validate=True)
    if not 3200<=len(pcm)<=32000*120 or len(pcm)%2:raise ValueError("Check PCM length")
    engine=d.get("engine","auto")
    if engine not in ("auto","turbo","ggml"):raise ValueError("Unknown speech engine")
    if not _slot.acquire(blocking=False):raise ValueError("Whisper busy")
    try:
        lang="fa" if p["lang"]=="fa" else "en"
        if engine=="turbo" or (engine=="auto" and speech.available()):
            prompt="poker" if d.get("poker") is True and lang=="fa" else None
            return speech.recognize(pcm,lang,d.get("more") is True,prompt)
        if not all(whisper_status().values()):raise ValueError("FFmpeg + models/ggml-whisper.bin required")
        with tempfile.TemporaryDirectory(dir=base.HOME/"models",prefix="speech-") as tmp:
            args=[shutil.which("ffmpeg"),"-nostdin","-loglevel","error","-protocol_whitelist","pipe",
                  "-f","s16le","-ar","16000","-ac","1","-i","pipe:0","-af",
                  f"whisper=model=../ggml-whisper.bin:language={lang}:use_gpu=false:queue=15:destination=part.srt:format=srt:max_len=60",
                  "-f","null","-"]
            proc=subprocess.run(args,input=pcm,capture_output=True,timeout=240,cwd=tmp,
                               creationflags=getattr(subprocess,"CREATE_NO_WINDOW",0))
            path=Path(tmp)/"part.srt"
            if proc.returncode or not path.is_file():raise ValueError("Check local FFmpeg Whisper filter and weights.")
            raw=path.read_text(encoding="utf-8-sig")
            return dict(segments=media.cues(raw) if raw.strip() else [],engine="Whisper GGML",device="CPU")
    except subprocess.TimeoutExpired:raise ValueError("Whisper timed out") from None
    finally:_slot.release()


def clean_srt(lang,text):
    if not isinstance(text,str) or len(text)>400000:raise ValueError("Check caption size")
    if text.count("-->")>2500:raise ValueError("Maximum 2500 captions")
    rows=media.cues(text)
    converted=[];warnings=[];last=0
    for i,(a,b,s) in enumerate(rows,1):
        if not (0<=a<b<=86400):raise ValueError("Check timecodes")
        if lang=="fa":
            s=s.translate(str.maketrans("يك","یک"))
            s=re.sub(r"(?<!\w)(ن?می) (?=(?:کن|شو|بین|دان|تون|خواه|گ|رس|رو|آی|ساز|ده))",r"\1"+"‌",s)
            s=re.sub(r"(?<=[آ-ی])\s*\?", "؟",s)
        s=re.sub(r"\s+([؟،.!?])",r"\1"," ".join(s.split()))
        if a<last:warnings.append([i,"overlap"])
        if len(s)/(b-a)>20:warnings.append([i,"speed"])
        last=b
        t=lambda x:base.stamp(x,True).replace(".",",")
        converted.append(f"{i}\n{t(a)} --> {t(b)}\n{s}\n")
    srt="\n".join(converted)
    plan=media.analyze(srt,lang) if len(rows)<1000 and all(base.words(s) for _,_,s in rows) else {}
    return dict(srt=srt,warnings=warnings,clips=plan.get("clips",[]),count=len(rows))


def _num(v,lo=0,hi=86400):
    if type(v) not in (int,float) or not math.isfinite(v) or not lo<=v<=hi:raise ValueError("Invalid sample")
    return v


def mix(d):
    voice=d.get("voice",[])
    backing=d.get("backing",[])
    if not isinstance(voice,list) or not isinstance(backing,list) or not voice or abs(len(voice)-len(backing))>1 or max(len(voice),len(backing))>36000:
        raise ValueError("دو فایل هم‌زمان و هم‌طول وارد کن. / Use aligned stems of the same duration.")
    margin=[];flags=[]
    for i,(a,b) in enumerate(zip(voice,backing)):
        if _num(a,0,8)<.009 or _num(b,0,8)<.001:continue
        diff=20*math.log10(a/b)
        margin.append(diff)
        if diff<6:
            if flags and flags[-1][1]==i:flags[-1][1]+=1
            else:flags.append([i,i+1])
    return dict(margin=round(statistics.median(margin),1) if margin else None,
                overlap=len(margin)/10,review=[[a/10,b/10] for a,b in flags if b-a>=5][:40])


def inspect(d):
    duration=_num(d["duration"],.1,3600)
    frames=d.get("frames",[])
    audio=d.get("audio",[])
    if not isinstance(frames,list) or len(frames)>240 or not isinstance(audio,list) or len(audio)>36001:
        raise ValueError("Check sample count")
    if len(audio)>duration*10+2:raise ValueError("Check audio duration")
    edits=[];cuts=[];seen=-1;stable=None
    def mark(a,b,kind):
        edits.append(dict(start=round(a,2),end=round(min(duration,b),2),kind=kind))
    for i,(at,level,diff) in enumerate(frames):
        _num(at,0,duration);_num(level,0,255);_num(diff,0,255)
        if at<=seen:raise ValueError("Frame order")
        if level<12 or level>244:mark(at,at+.5,"dark" if level<12 else "white")
        if i and diff>=35:cuts.append(at)
        if i and diff<1.6:
            if stable is None:stable=seen
        elif stable is not None:
            if seen-stable>=4:mark(stable,seen,"still")
            stable=None
        seen=at
    if stable is not None and seen-stable>=4:mark(stable,seen,"still")
    quiet=None;loud=[];clipped=0;peak=0;silence=0;voice=None
    for i,(rms,top) in enumerate(audio):
        _num(rms,0,8);_num(top,rms,8)
        peak=max(peak,top)
        if top>=.999:clipped+=1
        if rms<.009:
            silence+=1
            if quiet is None:quiet=i
        else:
            if voice is None:voice=i/10
            if quiet is not None and i-quiet>=8:mark(quiet/10,i/10,"quiet")
            quiet=None;loud.append(20*math.log10(rms))
    if quiet is not None and len(audio)-quiet>=8:mark(quiet/10,len(audio)/10,"quiet")
    if audio and (voice is None or voice>=1):mark(0,voice or duration,"lead")
    if clipped:
        t=next(i for i,(_,v) in enumerate(audio) if v>=.999)/10
        mark(t,t+.1,"peak")
    if len(loud)>50 and statistics.pstdev(loud)<1:mark(0,duration,"level")
    drops=[]
    raw=d.get("retention","")
    if not isinstance(raw,str) or len(raw)>100000:raise ValueError("Check retention size")
    if raw.strip():
        result=media.retention(raw,duration)
        pts=result["points"]
        if pts[-1][0]>duration+.01 or pts[0][0]<0:raise ValueError("Retention timeline mismatch")
        for (a,start),(b,end) in sorted(zip(pts,pts[1:]),key=lambda r:r[1][1]-r[0][1])[:5]:
            if start<=end:continue
            drops.append(dict(start=a,end=b,loss=round(start-end,2),changes=sum(a<t<=b for t in cuts),
                      flags=sorted({e["kind"] for e in edits if e["start"]<b and e["end"]>a})))
    return dict(audio=len(audio),frames=len(frames),first=voice,opening=sum(t<=3 for t in cuts),cuts=len(cuts),
        silence=round(silence/10,1),level=round(statistics.median(loud),1) if loud else None,
        peak=round(20*math.log10(peak),1) if peak else None,peaks=clipped,drops=drops,
        edits=sorted(edits,key=lambda r:r["start"])[:100])
