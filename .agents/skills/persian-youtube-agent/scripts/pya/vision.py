"""Local-only thumbnail features. Unknown readings must stay unknown."""
from collections import Counter
import base64
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import sys
import statistics
import tempfile
import subprocess
from . import base, thumbnails

ROOT=Path(__file__).parent


def engine():
    # The optional language packs must be present on disk before launching OCR.
    binary=shutil.which("tesseract")
    if binary:
        try:
            languages=subprocess.run([binary,"--list-langs"],timeout=6,capture_output=True).stdout.splitlines()
            if b"fas" in languages:
                return "fas+eng" if b"eng" in languages else "fas"
        except (OSError,subprocess.TimeoutExpired):
            pass
    packages=base.HOME/"vision-runtime"/"node_modules"
    if (ROOT/"vision-ocr.cjs").is_file() and shutil.which("node") and all((packages/f).is_file() for f in (
            "tesseract.js/package.json","@tesseract.js-data/fas/package.json","@tesseract.js-data/eng/package.json")):
        return "node"
    return "system"


def fingerprint(raw,model):
    return "3-"+model+"-"+hashlib.sha256(raw).hexdigest()


def features(pixels,faces,texts):
    buf=base64.b64decode(pixels,validate=True)
    if len(buf)!=96*54*3:
        raise ValueError("Invalid bitmap")
    rgb=list(zip(buf[::3],buf[1::3],buf[2::3]))
    luma=[.2126*r+.7152*g+.0722*b for r,g,b in rgb]
    colors=Counter(tuple(c//48 for c in pix) for pix in rgb)
    palette=[]
    for group,total in colors.most_common(3):
        sample=[pix for pix in rgb if tuple(c//48 for c in pix)==group]
        palette.append(dict(hex="#"+"".join("%02x"%(sum(c)//total) for c in zip(*sample)),
                            share=round(100*total/len(rgb),1)))
    edges=sum((i%96 and abs(y-luma[i-1])>42) or (i>=96 and abs(y-luma[i-96])>42)
              for i,y in enumerate(luma))
    text=" ".join(" ".join(texts.values()).split())[:600]
    words=len(re.findall(r"[\w\u200c]+",text)) if texts else None
    contrast=round(min(100,statistics.pstdev(luma)*100/90))
    density=round(100*edges/len(rgb),1)
    # Editorial checklist only. No detected text means we cannot assess it.
    flags=[]
    if words:
        if contrast<40:flags.append("contrast")
        if density>30:flags.append("busy")
        if words>7:flags.append("length")
    return dict(palette=palette,clutter=density,contrast=contrast,review=flags if words else None,
                faces=faces,text=text,words=words,
                languages=sorted(texts))


def process(args,data,timeout):
    try:
        job=subprocess.run(args,input=data,timeout=timeout,capture_output=True,
                           creationflags=getattr(subprocess,"CREATE_NO_WINDOW",0))
        if job.returncode==0:
            return [json.loads(line) for line in job.stdout.splitlines() if line.strip()]
    except (OSError,ValueError,subprocess.TimeoutExpired):
        pass
    return []


def analyze(p,ids,model):
    with tempfile.TemporaryDirectory() as work:
        paths=[]
        for i,k in enumerate(ids):
            src=thumbnails.location(p,k)
            if thumbnails.read(p,k)[1]!="image/jpeg" and shutil.which("ffmpeg"):
                target=Path(work)/f"{i}.png"
                try:
                    task=subprocess.run(["ffmpeg","-v","error","-nostdin","-protocol_whitelist","file",
                            "-i",str(src),"-frames:v","1","-vf","scale=640:-2",str(target)],
                            timeout=10,capture_output=True,creationflags=getattr(subprocess,"CREATE_NO_WINDOW",0))
                    if task.returncode==0:src=target
                except (OSError,subprocess.TimeoutExpired):pass
            paths.append(str(src))
        return process_paths(paths,ids,model)


def process_paths(paths,ids,model):
    payload=json.dumps(paths).encode()
    native=process(["powershell.exe","-NoProfile","-NonInteractive","-File",str(ROOT/"vision-win.ps1")],
                   base64.b64encode(payload)+b"\n",20+5*len(paths)) if os.name=="nt" else []
    extra=process(["node",str(ROOT/"vision-ocr.cjs"),str(base.HOME/"vision-runtime")],
                  payload,45+12*len(paths)) if model=="node" else []
    results={}
    for i,vid in enumerate(ids):
        row=native[i] if len(native)==len(ids) else {}
        if not row.get("pixels"):
            decoded=process([sys.executable,"-B","-c","import json,sys,base64; from PIL import Image; "
                  "print(json.dumps(base64.b64encode(Image.open(sys.argv[1]).convert('RGB').resize((96,54)).tobytes()).decode()))",
                  paths[i]],b"",8)
            if not decoded:
                continue
            row["pixels"]=decoded[0]
        texts=row.get("texts",{})
        if len(extra)==len(ids) and isinstance(extra[i],str):
            texts={"fa+en":extra[i]}
        if model.startswith("fas"):
            try:
                run=subprocess.run(["tesseract",paths[i],"stdout","-l",model,"--psm","11"],capture_output=True,timeout=15)
                if run.returncode==0:
                    if model=="fas+eng": texts={}
                    texts[model]=run.stdout.decode().strip()
            except (OSError,ValueError,subprocess.TimeoutExpired):
                pass
        results[vid]=features(row["pixels"],row.get("faces"),texts)
    return results
