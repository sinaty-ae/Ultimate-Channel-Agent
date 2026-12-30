"""Local timeline schema and bounded Canvas -> FFmpeg rendering."""
import base64
import json
import math
import os
from pathlib import Path
import re
import shutil
import subprocess

from . import base
from .studio_audio import CUES

ROOT = Path(__file__).resolve().parent
FLAGS = getattr(subprocess, "CREATE_NO_WINDOW", 0)
KINDS = "image label text panel cross check number timer ring bar slot".split()
EFFECTS = "none rise drop glide pop flip spin fade draw".split()
TRANSFORMS = dict(x=(-150,250,50), y=(-150,250,50), scale=(0,500,100),
                  angle=(-1440,1440,0), opacity=(0,100,100), flip=(-360,360,0))


def runtime():
    node = shutil.which("node")
    root = Path(os.environ.get("UCA_MOTION_RUNTIME") or base.HOME/"runtime"/"motion")
    if not node or not root.is_absolute() or str(root).startswith(("\\\\","//")):
        return None
    if not (root/"node_modules"/"@napi-rs"/"canvas"/"index.js").is_file():
        return None
    return node, root


def invalid():
    raise ValueError("تنظیمات حرکت را بررسی کن. / Invalid motion settings.")


def mapping(value):
    if not isinstance(value,dict):
        invalid()
    return value


def choice(obj,key,values):
    value=obj.get(key,values[0])
    if not isinstance(value,str) or value not in values:
        invalid()
    return value


def string(obj,key,limit):
    value=obj.get(key,"")
    if not isinstance(value,str) or len(value)>limit or "\x00" in value:
        invalid()
    return value


def number(obj,key,low,high,default):
    value=obj.get(key,default)
    if type(value) not in (int,float) or not low<=value<=high or not math.isfinite(value):
        invalid()
    return value


def graphic(encoded):
    # Only studio raster imports, never a URL, executable vector or filesystem path.
    if not isinstance(encoded,str) or len(encoded)>1800000:
        invalid()
    buf=base64.b64decode(encoded,validate=True)
    if buf.startswith(b"\x89PNG\r\n\x1a\n") and buf[12:16]==b"IHDR":
        w,h=(int.from_bytes(buf[k:k+4],"big") for k in (16,20))
    elif buf.startswith(b"\xff\xd8") and buf.endswith(b"\xff\xd9"):
        i=2
        while i+9<len(buf) and buf[i]==255:
            size=int.from_bytes(buf[i+2:i+4],"big")
            if size<2 or i+size+2>len(buf):
                invalid()
            if buf[i+1] in (192,194) and size>=8:
                h,w=(int.from_bytes(buf[i+k:i+k+2],"big") for k in (5,7))
                break
            i+=size+2
        else:
            invalid()
    else:
        invalid()
    if not 0<w<=2400 or not 0<h<=2400 or w*h>3200000:
        invalid()
    return w*h


def layer(raw,assets):
    mapping(raw)
    item=dict(kind=choice(raw,"kind",KINDS),value=string(raw,"value",160),
              asset=choice(raw,"asset",["",*assets]),back=choice(raw,"back",["",*assets]),
              effect=choice(raw,"effect",EFFECTS),ease=choice(raw,"ease",["smooth","linear","out","spring"]),
              sound=choice(raw,"sound",CUES),
              color=choice(raw,"color",["paper","ink","accent","gold","red","dim"]),
              w=number(raw,"w",.1,200,30),h=number(raw,"h",.1,150,10),
              start=number(raw,"start",0,99.99,0),end=number(raw,"end",.01,100,100),
              speed=number(raw,"speed",.05,6,.45),depth=number(raw,"depth",0,2,1),
              exit=choice(raw,"exit",["none","fade","rise","drop","shrink"]),
              **{k:number(raw,k,*limits) for k,limits in TRANSFORMS.items()})
    if item["start"]>=item["end"] or (item["kind"]=="image" and not item["asset"]):
        invalid()
    keys=raw.get("keys",[])
    if not isinstance(keys,list) or len(keys)>32:
        invalid()
    item["keys"]=[]
    last=-1
    for point in keys:
        mapping(point)
        t=number(point,"t",0,100,-1)
        if t<=last or not item["start"]<=t<=item["end"]:
            invalid()
        last=t
        item["keys"].append(dict(t=t,**{k:number(point,k,*limits) for k,limits in TRANSFORMS.items() if k in point}))
    return item


def attach(spec,raw):
    if "motion" not in raw:
        return
    m=mapping(raw["motion"])
    assets=mapping(m.get("assets",{}))
    if type(m.get("enabled")) is not bool or len(assets)>48:
        invalid()
    budget=0
    for name,value in assets.items():
        if not re.fullmatch(r"[a-zA-Z][a-zA-Z0-9_-]{0,39}",name) or name in ("constructor","prototype"):
            invalid()
        budget+=graphic(value)
    spec["motion"]=dict(enabled=m["enabled"],palette=choice(m,"palette",["mint","lilac","amber","blue"]),
                        assets=assets,logo=choice(m,"logo",["",*assets]),
                        backdrop=choice(m,"backdrop",["",*assets]),brand=string(m,"brand",110))
    for scene,source in zip(spec["scenes"],raw["scenes"]):
        if scene["image"]:
            budget+=graphic(scene["image"])
        s=mapping(source.get("motion",{}))
        layers=s.get("layers",[])
        if not isinstance(layers,list) or len(layers)>32 or budget>32000000:
            invalid()
        scene["motion"]=dict(template=choice(s,"template",["focus","steps","compare","quote","stage","stat"]),
            camera=choice(s,"camera",["push","still","pull","glide"]),
            transition=choice(s,"transition",["dissolve","cut","wipe","slide"]),
            title=string(s,"title",90),details=string(s,"details",250),
            layers=[layer(v,assets) for v in layers])


def render(path,spec,lengths,size,fps):
    pair=runtime()
    if not pair:
        raise ValueError("موتور حرکت در دسترس نیست. / Configure the local motion runtime.")
    node,root=pair
    w,h=size
    work=path/"work"
    # Do not forward the voice recording, account, publishing fields or environment secrets.
    data={k:spec[k] for k in ("language","format","motion")}
    data["scenes"]=[{k:s[k] for k in ("motion","image","caption","seconds")} for s in spec["scenes"]]
    data.update(lengths=lengths,fps=fps)
    if spec.get("speech",{}).get("words"):
        for item,scene in zip(data["scenes"],spec["scenes"]):
            item["words"]=scene["_words"]
    (work/"timeline.json").write_text(json.dumps(data,ensure_ascii=False),encoding="utf-8")
    args=[shutil.which("ffmpeg"),"-hide_banner","-nostdin","-loglevel","error","-y",
          "-f","rawvideo","-pixel_format","rgba","-video_size",f"{w}x{h}","-framerate",str(fps),"-i","pipe:0"]
    if spec["voice"]!="silent":
        args.extend(["-i","../narration.wav","-c:a","aac","-b:a","128k"])
    else:
        args.append("-an")
    args.extend(["-c:v","libx264","-threads","4","-preset","veryfast","-crf","16","-pix_fmt","yuv420p",
                 "-movflags","+faststart","../video.mp4"])
    env={k:v for k,v in os.environ.items() if k.upper() in ("PATH","SYSTEMROOT","WINDIR","TEMP","TMP","HOME","USERPROFILE","LOCALAPPDATA")}
    options=dict(cwd=work,creationflags=FLAGS,stderr=subprocess.DEVNULL,env=env)
    try:
        with subprocess.Popen([node,str(ROOT/"motion_render.js"),str(root)],
                stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,**options) as engine:
            try:
                with subprocess.Popen(args,stdin=engine.stdout,stdout=subprocess.DEVNULL,**options) as encoder:
                    engine.stdout.close()
                    try:
                        code=encoder.wait(timeout=max(90,sum(lengths)/fps*6))
                        if engine.wait(timeout=10) or code:
                            raise ValueError("ساخت انیمیشن ناموفق بود. / Check local animation runtime and FFmpeg.")
                    finally:
                        if encoder.poll() is None:encoder.kill()
            finally:
                if engine.poll() is None:engine.kill()
    except (OSError,subprocess.TimeoutExpired):
        raise ValueError("رندر انیمیشن متوقف شد. / Animation render interrupted.") from None
    if not (path/"video.mp4").is_file() or not (work/"complete").is_file():
        invalid()
