"""Private PCM library, scene cue sheet and a deterministic offline stereo mix."""
import base64
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import threading
import time
import uuid
import json

from . import base

RATE = 48000
BYTE_RATE = RATE * 4
IMPORT_LOCK = threading.Lock()
CUES = ("auto","none","sweep","flip","tap","spark","tick","check","hit","pop","strike")
STYLES = ("mystery","calm","bright","pulse","cinema")
MOODS = ("auto","soft","build","reveal","pause")


def option(value, options):
    if not isinstance(value, str) or value not in options:
        raise ValueError("تنظیم صدا معتبر نیست. / Invalid audio setting.")
    return value


def bounded(value, lo, hi):
    if type(value) is not int or not lo <= value <= hi:
        raise ValueError("مقدار صدا خارج از محدوده است. / Invalid audio range.")
    return value


def track_id(value):
    if not isinstance(value, str) or not re.fullmatch("[0-9a-f]{32}", value):
        raise ValueError("قطعه را دوباره انتخاب کن. / Select a library track.")
    return value


def attach(spec, raw, render):
    if "audio" not in raw:
        return
    a = raw["audio"]
    if not isinstance(a, dict):
        raise ValueError("Invalid soundtrack")
    settings = dict(mode=option(a.get("mode","off"),("off","score","library")),
                    style=option(a.get("style","mystery"),STYLES),
                    music=bounded(a.get("music",48),0,100), fx=bounded(a.get("fx",50),0,100),
                    seed=bounded(a.get("seed",1),1,999999), offset=bounded(a.get("offset",0),0,299))
    for k, default in [("effects",False),("duck",True),("loop",True)]:
        if type(a.get(k,default)) is not bool:
            raise ValueError("Invalid audio option")
        settings[k] = a.get(k,default)
    key = a.get("track","")
    settings["track"] = track_id(key) if key != "" or (render and settings["mode"]=="library") else ""
    spec["audio"] = settings
    for target, source in zip(spec["scenes"],raw["scenes"]):
        target["mood"] = option(source.get("mood","auto"),MOODS)
        target["cueSound"] = option(source.get("cueSound","auto"),CUES)
        target["cueTime"] = bounded(source.get("cueTime",0),0,99)


def enabled(spec):
    a=spec.get("audio",{})
    return bool((a.get("mode","off")!="off" and a.get("music")) or (a.get("effects") and a.get("fx")))


def local(path):
    if path.resolve()!=path:
        raise ValueError("Invalid audio path")
    return path


def library(p):
    return local(base.profile_dir(p["slug"])/"content-studio"/"music")


def record(p,key):
    root=library(p)
    meta=base.read(local(root/(track_id(key)+".json")),{})
    src=local(root/(key+".pcm"))
    if (meta.get("channel")!=p["channel_id"] or meta.get("id")!=key or not src.is_file()
            or src.stat().st_size!=meta.get("size") or not BYTE_RATE<=meta["size"]<=300*BYTE_RATE):
        raise ValueError("قطعه در کتابخانهٔ این کانال نیست. / Library track not available.")
    return meta,src


def tracks(p):
    items=[]
    for f in library(p).glob("*.json"):
        try:
            meta,_=record(p,f.stem)
            items.append({k:meta[k] for k in ("id","name","seconds","created")})
        except (ValueError,KeyError,OSError):
            continue
    return sorted(items,key=lambda v:v["created"],reverse=True)


def import_chunk(p,d):
    # The browser decodes audio. The service only accepts bounded signed PCM, never paths.
    size=bounded(d.get("size"),BYTE_RATE,300*BYTE_RATE)
    offset=bounded(d.get("offset"),0,size-4)
    chunk=d.get("chunk")
    if not isinstance(chunk,str) or not 1<=len(chunk)<=3200000:
        raise ValueError("Invalid music chunk")
    data=base64.b64decode(chunk,validate=True)
    if not data or any(n%4 for n in (size,offset,len(data))) or len(data)+offset>size:
        raise ValueError("Invalid music length")
    name=d.get("name")
    if not isinstance(name,str) or not 0<len(name.strip())<=120 or re.search(r"[\\/\x00-\x1f]",name):
        raise ValueError("Invalid track label")
    with IMPORT_LOCK:
        root=library(p)
        root.mkdir(exist_ok=True,parents=True)
        if not offset:
            if d.get("id"):
                raise ValueError("Unexpected track ID")
            for f in root.glob("*.partial"):
                if re.fullmatch("[0-9a-f]{32}(?:[.]meta)?",f.stem) and time.time()-f.stat().st_mtime>86400:
                    local(f).unlink(missing_ok=True)
            key=uuid.uuid4().hex
            base.save(local(root/(key+".meta.partial")),dict(size=size,channel=p["channel_id"],name=name))
        else:
            key=track_id(d.get("id"))
        tmp=local(root/(key+".partial"))
        side=local(root/(key+".meta.partial"))
        if base.read(side,{})!=dict(size=size,channel=p["channel_id"],name=name):
            raise ValueError("Music import changed")
        if offset and (not tmp.is_file() or tmp.stat().st_size!=offset):
            raise ValueError("Unexpected music offset")
        with tmp.open("ab" if offset else "xb") as stream:
            stream.write(data)
        offset+=len(data)
        if offset==size:
            meta=dict(name=name.strip(),id=key,seconds=round(size/BYTE_RATE,3),created=time.time())
            tmp.rename(local(root/(key+".pcm")))
            base.save(local(root/(key+".json")),dict(**meta,channel=p["channel_id"],size=size))
            side.unlink()
            return dict(id=key,offset=offset,item=meta)
        return dict(id=key,offset=offset)


def source(p,spec):
    a=spec.get("audio",{})
    if a.get("mode")=="library" and a["music"]:
        meta,path=record(p,a["track"])
        if a["offset"]*BYTE_RATE>=meta["size"]:
            raise ValueError("نقطهٔ شروع بعد از پایان قطعه است. / Choose an earlier track offset.")
        return path


def timeline(spec,lengths,fps):
    """Align the scheduled sounds to the same rounded frame counts used by motion.js."""
    animated=spec.get("motion",{}).get("enabled",False)
    events=[]
    scenes=[]
    start=0
    for i,(s,n) in enumerate(zip(spec["scenes"],lengths)):
        m=s.get("motion",{}) if animated else {}
        layers=m.get("layers",[])
        mood=s.get("mood","auto")
        if mood=="auto":
            if any(l["kind"]=="timer" for l in layers):
                mood="build"
            elif any(l["kind"]=="check" for l in layers):
                mood="reveal"
            else:
                mood="soft" if i%4==1 else "auto"
        scenes.append(dict(start=start,frames=n,mood=mood))
        def add(kind,pct,pan=50,weight=1):
            frame=start+min(n-1,max(0,round(pct*(n-1)/100)))
            events.append(dict(frame=frame,kind=kind,pan=round(max(-.65,min(.65,(pan-50)/64)),2),weight=weight))
        cue=s.get("cueSound","auto")
        if cue not in ("auto","none"):
            add(cue,s.get("cueTime",0),weight=1.12)
        elif cue=="auto":
            if mood=="reveal":
                add("spark",1)
            elif i and (not animated or m.get("transition") in ("slide","wipe")):
                add("sweep",0,weight=.72)
            elif m.get("template") in ("compare","steps","stat"):
                add("tap",7)
        for l in layers:
            kind=l["kind"]
            t,end,x=l["start"],l["end"],l["x"]
            effect=l["effect"]
            sound=l.get("sound","auto")
            if sound!="auto":
                if sound!="none":add(sound,t,x)
                continue
            if kind=="timer":
                try:
                    count=int(l["value"])
                except ValueError:
                    count=3
                count=min(12,max(1,count),max(1,int((end-t)*n/100/fps*4)))
                for j in range(count):
                    add("tick",t+j*(end-t)/count,x)
            elif kind in ("cross","check"):
                add("strike" if kind=="cross" else "check",t,x)
            elif kind=="image":
                flip=effect=="flip" or any(k.get("flip",0) for k in l.get("keys",[]))
                if flip:
                    shift=min((end-t)*.35,l["speed"]*fps*38/n)
                    add("flip",t+shift,x)
                elif effect in ("glide","drop","rise","spin","pop"):
                    add("tap" if effect in ("spin","drop") else "sweep",t,x,.68)
            elif effect=="pop" and kind in ("label","number","text"):
                add("pop",t,x,.78)
        start+=n
    result=[]
    if spec["audio"]["effects"] and spec["audio"]["fx"]:
        for ev in sorted(events,key=lambda e:(e["frame"],-e["weight"])):
            if any(ev["frame"]-last["frame"]<3 and ev["kind"]==last["kind"] for last in result[-5:]):
                continue
            if len(result)>=2 and ev["frame"]-result[-2]["frame"]<4:
                continue
            result.append(ev)
    return dict(fps=fps,frames=start,scenes=scenes,events=result)

def mix(path,work,spec,lengths,fps,track):
    from . import studio_media
    score=timeline(spec,lengths,fps)
    node=shutil.which("node")
    if not node:
        raise ValueError("برای میکس محلی Node.js لازم است. / Node.js required for local mixing.")
    if track is not None:
        shutil.copyfile(track,work/"track.raw")
    voice=spec["voice"]!="silent"
    if voice:
        studio_media.ff(work,"-i","../narration.wav","-ar",str(RATE),"-ac","1","-f","s16le","speech.raw")
    # Only numeric controls and named cues leave the Python process.
    config={k:v for k,v in spec["audio"].items() if k!="track"}
    (work/"score.json").write_text(json.dumps(dict(**score,config=config,voice=voice)),encoding="utf-8")
    env={k:v for k,v in os.environ.items() if k.upper() in ("PATH","SYSTEMROOT","WINDIR","TEMP","TMP","HOME","USERPROFILE","LOCALAPPDATA")}
    try:
        job=subprocess.run([node,str(Path(__file__).with_name("studio_mix.js"))],cwd=work,env=env,
                           capture_output=True,timeout=160,creationflags=getattr(subprocess,"CREATE_NO_WINDOW",0))
        if job.returncode:
            raise ValueError("میکس انجام نشد. قطعه و تنظیمات را بررسی کن. / Check audio and local runtime.")
    except (OSError,subprocess.TimeoutExpired):
        raise ValueError("میکس محلی متوقف شد. / Local mix interrupted.") from None
    if (work/"mix.raw").stat().st_size != score["frames"]*BYTE_RATE//fps:
        raise ValueError("Incomplete mix")
    studio_media.ff(work,"-f","s16le","-ar",str(RATE),"-ac","2","-i","mix.raw","-c:a","pcm_s16le","../mix.wav")
    score["mix"]=base.read(work/"levels.json")
    score["settings"]=config
    return score


def preview(p,spec,index):
    from . import studio_media
    if not enabled(spec):
        raise ValueError("موسیقی یا افکت را فعال کن. / Enable music or effects first.")
    index=bounded(index,0,len(spec["scenes"])-1)
    track=source(p,spec)
    if not studio_media._JOB.acquire(blocking=False):
        raise ValueError("رندر در حال اجراست. / Renderer busy.")
    try:
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)
            work=path/"work"
            work.mkdir()
            lengths=studio_media.narration(work,path,spec)
            fps=studio_media.FPS
            if min(lengths)<fps//2 or sum(lengths)>300*fps:
                raise ValueError("زمان‌بندی صحنه‌ها را بررسی کن. / Check scene duration.")
            mix(path,work,spec,lengths,fps,track)
            start=sum(lengths[:index])/fps
            studio_media.ff(work,"-ss",str(start),"-i","../mix.wav","-t","12","-ar","32000","clip.wav")
            return dict(start=start,clip=base64.b64encode((work/"clip.wav").read_bytes()).decode("ascii"))
    finally:
        studio_media._JOB.release()
