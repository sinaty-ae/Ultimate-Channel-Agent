"""Offline image sequence renderer. Inputs are JPEG frames, text and optional mono PCM."""
import base64
import math
import os
import shutil
import subprocess
import threading
import wave
from . import base, studio_audio, studio_voice

_JOB = threading.BoundedSemaphore(1)
FPS = 24
RATE = 24000
MODEL = "fa_IR-amir-medium"


def engine():
    home = base.HOME/"studio-voice"
    return home/("Scripts/python.exe" if os.name=="nt" else "bin/python"), home/(MODEL+".onnx")


def capabilities():
    python, model = engine()
    path = shutil.which("ffmpeg")
    english = False
    if path:
        try:
            result = subprocess.run([path,"-nostdin","-hide_banner","-filters"],capture_output=True,timeout=6,
                                    creationflags=getattr(subprocess,"CREATE_NO_WINDOW",0))
            english = b" flite " in result.stdout
        except (OSError,subprocess.TimeoutExpired):
            pass
    voices=studio_voice.available()
    return dict(ffmpeg=bool(path), english=english, audioMix=bool(path and shutil.which("node")),voices=voices,
                persian=any(v in voices for v in ("piper","mana","reza")) or
                all(f.is_file() for f in (python,model,model.with_suffix(".onnx.json"))))


def execute(cwd, args, data=b""):
    try:
        job = subprocess.run(args,cwd=cwd,input=data,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE,timeout=150,
                             creationflags=getattr(subprocess,"CREATE_NO_WINDOW",0))
        if job.returncode == 0:
            return
    except (OSError,subprocess.TimeoutExpired):
        pass
    raise ValueError("ساخت رسانه انجام نشد. موتور صدا و FFmpeg را بررسی کن. / Check voice and FFmpeg.")


def ff(path,*args):
    binary = shutil.which("ffmpeg")
    if not binary:
        raise ValueError("FFmpeg لازم است. / Install FFmpeg.")
    execute(path,[binary,"-nostdin","-y","-loglevel","error","-threads","3",*args])


def jpeg(s, size):
    if not isinstance(s,str) or len(s)>1500000:
        raise ValueError("Image too large")
    buf = base64.b64decode(s,validate=True)
    if not buf.startswith(b"\xff\xd8") or not buf.endswith(b"\xff\xd9"):
        raise ValueError("JPEG required")
    # Require browser baseline JPEG dimensions before giving any data to the decoder.
    i = 2
    while i+9<len(buf) and buf[i]==255:
        tag = buf[i+1]
        length = int.from_bytes(buf[i+2:i+4],"big")
        if length<2 or i+length+2>len(buf): break
        if tag==192 and length>=8:
            if (int.from_bytes(buf[i+7:i+9],"big"),int.from_bytes(buf[i+5:i+7],"big"))==size:
                return buf
            break
        if tag not in (196,219,254) and not 224<=tag<=239: break
        i += length+2
    raise ValueError("Unexpected frame dimensions")


def narration(work, path, spec):
    if "speech" in spec:
        return studio_voice.narration(work,path,spec)
    scenes=spec["scenes"]
    voice=spec["voice"]
    weights=[s["seconds"] for s in scenes]
    if voice=="silent":
        return [s*FPS for s in weights]
    output=path/"narration.wav"
    if voice=="recorded":
        raw=base64.b64decode(spec["pcm"],validate=True)
        if not 32000<=len(raw)<=3840000 or len(raw)%2:
            raise ValueError("صدای ۱ تا ۱۲۰ ثانیه لازم است. / Voice track must be 1–120 s.")
        with wave.open(str(output),"wb") as w:
            w.setparams((1,2,16000,0,"NONE",""))
            w.writeframes(raw)
        frames=math.ceil(len(raw)*FPS/32000)
        bounds=[round(frames*sum(weights[:n])/sum(weights)) for n in range(len(scenes)+1)]
        return [b-a for a,b in zip(bounds,bounds[1:])]
    lengths=[]
    with wave.open(str(output),"wb") as w:
        w.setparams((1,2,RATE,0,"NONE",""))
        for scene in scenes:
            text=" ".join(scene["text"].split())
            if voice=="piper" and spec["language"]=="fa":
                python,model=engine()
                execute(work,[str(python),"-I","-X","utf8","-m","piper_tts","-m",str(model),"-f","line.wav"],(text+"\n").encode())
                args=["-i","line.wav"]
            elif voice in ("slt","rms") and spec["language"]=="en":
                if spec.get("director"):
                    import unicodedata
                    text=unicodedata.normalize("NFKD",text.translate(str.maketrans({"’":"'","‘":"'","“":"","”":"","—":", ","–":", ","…":"..."}))).encode("ascii","ignore").decode()
                    if not any(c.isalnum() for c in text):raise ValueError("Check English narration.")
                (work/"line.txt").write_text(text,encoding="utf-8")
                args=["-f","lavfi","-i","flite=textfile=line.txt:voice="+voice]
            else:
                raise ValueError("Select a matching voice")
            ff(work,*args,"-ar",str(RATE),"-ac","1","-f","s16le","line.raw")
            audio=(work/"line.raw").read_bytes()
            if len(audio)<1000:
                raise ValueError("No speech generated")
            count=math.ceil(len(audio)*FPS/(2*RATE))+6
            if spec.get("director"):
                # Let the viewer finish reading a short line or watching a timed reveal.
                count=max(count,round(FPS*min(scene["seconds"],max(2.2,len(scene["caption"])/16))))
                if any(l["kind"]=="timer" for l in scene.get("motion",{}).get("layers",[])):
                    count=max(count,scene["seconds"]*FPS)
            lengths.append(count)
            w.writeframes(audio.ljust(count*2*RATE//FPS,b"\0"))
    return lengths


def timestamp(frame):
    ms=round(frame*1000/FPS)
    return f"{ms//3600000:02}:{ms//60000%60:02}:{ms//1000%60:02},{ms%1000:03}"


def build(path,spec,data,track=None):
    if not _JOB.acquire(blocking=False):
        raise ValueError("در حال ساخت ویدیوی دیگر / Renderer busy")
    try:
        return render(path,spec,data,track)
    finally:
        _JOB.release()


def render(path,spec,data,track=None):
    work=path/"work"
    work.mkdir()
    wide=(1280,720)
    size=wide if spec["format"]=="wide" else wide[::-1]
    frames=data.get("frames")
    animated=spec.get("motion",{}).get("enabled",False)
    if not animated and (not isinstance(frames,list) or len(frames)!=len(spec["scenes"])):
        raise ValueError("Frame count mismatch")
    (path/"cover.jpg").write_bytes(jpeg(data.get("thumbnail"),wide))
    if not animated:
        for n,image in enumerate(frames):
            (path/f"frame-{n+1}.jpg").write_bytes(jpeg(image,size))
    lengths=narration(work,path,spec)
    if min(lengths)<12 or sum(lengths)>300*FPS:
        raise ValueError("هر نما حداقل نیم ثانیه و کل ویدیو حداکثر ۵ دقیقه. / 0.5 s per scene, 5 min total.")
    cues=[]
    pos=0
    for n,(scene,count) in enumerate(zip(spec["scenes"],lengths)):
        cues.append(f"{n+1}\n{timestamp(pos)} --> {timestamp(pos+count)}\n{' '.join(scene['text'].split())}\n\n")
        pos+=count
    score=studio_audio.mix(path,work,spec,lengths,FPS,track) if studio_audio.enabled(spec) else None
    if animated:
        from . import motion
        motion.render(path,spec,lengths,size,FPS)
    else:
        classic(work,spec,lengths,size)
    if score:
        # Preserve every frame of the animation while replacing the single audio stream.
        ff(work,"-i","../video.mp4","-i","../mix.wav","-map","0:v:0","-map","1:a:0",
           "-c:v","copy","-c:a","aac","-b:a","192k","-movflags","+faststart","complete.mp4")
        (work/"complete.mp4").replace(path/"video.mp4")
    shutil.rmtree(work)
    (path/"subtitles.srt").write_text("".join(cues),encoding="utf-8-sig")
    meta={k:spec[k] for k in ("title","description","tags","language","format","voice","cover")}
    meta["scenes"]=[dict(text=s["text"],cue=s["cue"],caption=s["caption"],seconds=round(fr/FPS,3))
                    for s,fr in zip(spec["scenes"],lengths)]
    if animated:
        meta["animation"]=dict(fps=FPS,palette=spec["motion"]["palette"],
                               scenes=[s["motion"] for s in spec["scenes"]])
    if score:meta["audio"]=score
    files=["video.mp4","cover.jpg","subtitles.srt","storyboard.json"]
    if "speech" in spec:
        meta["speech"]=dict(spec["speech"],unit="ms",relativeTo="scene")
        for item,scene in zip(meta["scenes"],spec["scenes"]):
            item.update(speaker=scene.get("speaker",spec["voice"]),words=scene["_words"])
        if spec["speech"]["words"]:
            (path/"words.srt").write_text(studio_voice.subtitles(spec,lengths,FPS),encoding="utf-8-sig")
            files.append("words.srt")
    base.save(path/"storyboard.json",meta)
    if spec["voice"]!="silent":files.append("narration.wav")
    if score:files.append("mix.wav")
    files.extend(f"frame-{i+1}.jpg" for i in range(len(lengths)))
    return dict(files=files,duration=round(pos/FPS,2),size=list(size),seconds=[round(x/FPS,2) for x in lengths],
                mixed=bool(score))


def classic(work,spec,lengths,size):
    playlist=[]
    for n,count in enumerate(lengths):
        motion="on" if n%2==0 else f"({count}-on)"
        vf=(f"scale=iw*2:ih*2,zoompan=z='1+0.045*{motion}/{count}':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':"
            f"d={count}:s={size[0]}x{size[1]}:fps={FPS},fade=in:0:4,fade=out:{count-4}:4,format=yuv420p")
        if spec.get("speech",{}).get("words"):
            # Classic clips use a separate line below the existing artwork.
            cues=studio_voice.subtitles({"scenes":[spec["scenes"][n]]},[count],FPS)
            (work/"line.srt").write_text(cues,encoding="utf-8-sig")
            vf+=",subtitles=line.srt:force_style='FontName=Tahoma,Bold=1,Fontsize=16,PrimaryColour=&H00B3F156,Outline=2,MarginV=28'"
        out=f"clip{n}.mp4"
        ff(work,"-protocol_whitelist","file","-f","image2","-pattern_type","none","-c:v","mjpeg","-i",
           f"../frame-{n+1}.jpg","-vf",vf,"-frames:v",str(count),"-an","-c:v","libx264","-threads","3",
           "-preset","veryfast","-crf","20",out)
        playlist.append("file '"+out+"'\n")
    (work/"list.txt").write_text("".join(playlist),encoding="ascii")
    sound=spec["voice"]!="silent"
    args=(["-i","../narration.wav","-c:a","aac","-b:a","96k"] if sound else ["-an"])
    ff(work,"-f","concat","-safe","1","-i","list.txt",*args,"-c:v","copy","-movflags","+faststart","../video.mp4")
