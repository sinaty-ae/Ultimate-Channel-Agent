"""Local-only casting, aligned voice takes and frame-exact dialogue assembly."""
import base64
import json
import math
import os
from pathlib import Path
import subprocess
import tempfile
import wave

from . import base, offline_engines, studio_audio
from .voice_models import BANK
from .voice_worker import STYLES


def runtime():
    root = Path(os.environ.get("UCA_VOICE_RUNTIME") or base.HOME/"studio-voice")
    if not root.is_absolute() or str(root).startswith(("\\\\","//")):
        return None
    python = root/("Scripts/python.exe" if os.name=="nt" else "bin/python")
    if not python.is_file():
        return None
    return python,root


def available():
    pair = runtime()
    if not pair:
        return []
    _,root = pair
    if not (root/"Lib"/"site-packages"/"onnx").is_dir() and not any(root.glob("lib/python*/site-packages/onnx")):
        return []
    return [k for k,(_,name,_) in BANK.items()
            if all((root/(name+ext)).is_file() for ext in (".onnx",".onnx.json"))]


def attach(spec,raw):
    if "speech" not in raw and spec["voice"] in ("silent","recorded","slt","rms","piper"):
        return
    if spec["voice"] not in BANK:
        return
    opts=raw.get("speech",{})
    if not isinstance(opts,dict) or not isinstance(opts.get("words",True),bool):
        raise ValueError("Check voice options")
    spec["speech"]=dict(tone=studio_audio.option(opts.get("tone","lesson"),tuple(STYLES)),
                        speed=studio_audio.bounded(opts.get("speed",100),80,120),words=opts.get("words",True))
    if BANK[spec["voice"]][0]!=spec["language"]:
        raise ValueError("Check voice language")
    for s,src in zip(spec["scenes"],raw["scenes"]):
        speaker=studio_audio.option(src.get("speaker",""),("",*BANK))
        if speaker:
            if BANK[speaker][0]!=spec["language"]:
                raise ValueError("Check speaker language")
            s["speaker"]=speaker


def countdown(spec,scene):
    if not (spec.get("director") and spec.get("motion",{}).get("enabled")):
        return None
    return next((layer for layer in scene["motion"]["layers"]
                 if layer["kind"]=="timer" and not layer["keys"] and layer["value"]=="3"),None)


def takes(work,spec):
    voices=available()
    lines=[]
    for s in spec["scenes"]:
        name=s.get("speaker") or spec["voice"]
        if name not in voices:
            raise ValueError("صدای انتخابی نصب نیست. / Run tools/optional/Install-Voice.cmd.")
        if not any(c.isalnum() for c in s["text"]):
            raise ValueError("متن گفتار خالی است. / Enter spoken words.")
        lines.append(dict(voice=name,text=s["text"],wait=3 if countdown(spec,s) else 0))
    python,_=runtime()
    payload=dict(lines=lines,**spec["speech"])
    try:
        job=subprocess.run([str(python),"-I","-B","-X","utf8",str(Path(__file__).with_name("voice_worker.py"))],
            input=json.dumps(payload).encode(),capture_output=True,timeout=180,cwd=work,
            env=offline_engines.environment(),creationflags=getattr(subprocess,"CREATE_NO_WINDOW",0))
        if job.returncode==0 and len(job.stdout)<1_000_000:
            items=json.loads(job.stdout)
            if isinstance(items,list) and len(items)==len(lines):
                return items
    except (OSError,ValueError,subprocess.TimeoutExpired):
        pass
    raise ValueError("متن و نصب صدا را بررسی کن. / Check speech length and tools/optional/Install-Voice.cmd.")


def narration(work,path,spec):
    from . import studio_media as media
    lengths=[]
    with wave.open(str(path/"narration.wav"),"wb") as w:
        w.setparams((1,2,media.RATE,0,"NONE",""))
        for i,(s,take) in enumerate(zip(spec["scenes"],takes(work,spec))):
            src=work/f"take-{i}.raw"
            if not src.is_file() or not 1000<src.stat().st_size<=16_000_000:
                raise ValueError("Invalid voice take")
            media.ff(work,"-f","s16le","-ar",str(take["rate"]),"-ac","1","-i",src.name,
                     "-ar",str(media.RATE),"-f","s16le","line.raw")
            audio=(work/"line.raw").read_bytes()
            # Keep manual shot lengths. For an automatic cut let speech drive the pace.
            minimum=s["seconds"]
            if "director" in spec:
                minimum=min(minimum,max(2.4,len(s["caption"])/16))
            frames=max(math.ceil(minimum*media.FPS),math.ceil(len(audio)*media.FPS/(2*media.RATE)))
            if sum(lengths)+frames>300*media.FPS:
                raise ValueError("حداکثر ۵ دقیقه. / 5 minute limit")
            raw=take["words"]
            times=[]
            for mark in raw:
                start=max(times[-1]["end"] if times else 0,round(mark["start"]*1000))
                end=max(start+1,round(mark["end"]*1000))
                if end>round(1000*frames/media.FPS):
                    raise ValueError("Check voice timing")
                times.append(dict(word=mark["word"],start=start,end=end,aligned=mark["aligned"]))
            s["_words"]=times
            timer=countdown(spec,s)
            if timer and take["wait"] is not None:
                # The sound cues and moving ring share exactly three seconds of silence.
                timer.update(start=100*take["wait"]*media.FPS/frames,
                             end=100*(take["wait"]+3)*media.FPS/frames)
            if "director" in spec and spec.get("motion",{}).get("enabled"):
                sync_reveals(s,times,frames/media.FPS)
            lengths.append(frames)
            w.writeframes(audio.ljust(frames*media.RATE*2//media.FPS,b"\0"))
    return lengths


def sync_reveals(scene,words,seconds):
    """Keep number reveals on the corresponding spoken number, including sound cues."""
    for layer in scene["motion"]["layers"]:
        value=layer["value"]
        if layer["kind"] not in ("text","number") or not value.isdecimal() or layer["keys"]:
            continue
        token=next((x for x in words if x["word"].strip("?.!,:،؟") == value),None)
        if not token:
            continue
        start=max(0,(token["start"]/1000-.11)*100/seconds)
        if start<=layer["end"]-5:
            layer["start"]=start


def preview(spec,index):
    from . import studio_media as media
    index=studio_audio.bounded(index,0,len(spec["scenes"])-1)
    if "speech" not in spec or not media._JOB.acquire(blocking=False):
        raise ValueError("یک صدای نصب‌شده انتخاب کن یا تا پایان رندر صبر کن. / Check voice or renderer.")
    try:
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)
            work=path/"work"
            work.mkdir()
            one=dict(spec,scenes=[spec["scenes"][index]])
            narration(work,path,one)
            media.ff(work,"-i","../narration.wav","-t","20","-ar","24000","clip.wav")
            return dict(clip=base64.b64encode((work/"clip.wav").read_bytes()).decode())
    finally:
        media._JOB.release()


def subtitles(spec,lengths,fps):
    def stamp(ms):
        return f"{ms//3600000:02}:{ms//60000%60:02}:{ms//1000%60:02},{ms%1000:03}"
    rows=[]
    for i,scene in enumerate(spec["scenes"]):
        shift=round(sum(lengths[:i])*1000/fps)
        for word in scene["_words"]:
            a,b=shift+word["start"],shift+word["end"]
            rows.append(f"{len(rows)+1}\n{stamp(a)} --> {stamp(b)}\n{word['word']}\n\n")
    return "".join(rows)
