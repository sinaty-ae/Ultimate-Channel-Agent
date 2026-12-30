"""Preview exactly the UTF-8 files of an editing kit. No arbitrary paths or network reads."""
from datetime import datetime,timezone
from io import BytesIO
from uuid import uuid4
from zipfile import ZIP_DEFLATED,ZipFile
from . import base,caption_track,revisions,storyboard

PARTS=("copy","voice","shots","captions")


def materials(p,c):
    fa=p["lang"]=="fa"
    f=lambda a,b:a if fa else b
    entries={}
    def add(part,stem,body,ext="txt"):
        if body and body.strip():
            entries[part]=dict(name=stem+"."+ext,content=body.rstrip()+"\n")
    post=c["format"]=="post"
    sheet=[]
    for k,fa_label,en_label in [("title","عنوان","Title"),("thumb","متن روی تصویر","Cover copy"),
            ("hook","جملهٔ شروع","Opening line"),("cta","دعوت پایانی","Closing line"),
            ("description","متن پست" if post else "توضیحات","Post" if post else "Description"),
            ("chapters","فصل‌ها","Chapters"),("tags","برچسب‌ها","Tags")]:
        if c.get(k) and (not post or k in ("title","description","tags")):
            sheet.extend([f(fa_label,en_label),c[k],""])
    add("copy","01-Copy","\n".join(sheet))
    warnings=[]
    timing=None
    if not c.get("reviewed"):warnings.append("unreviewed")
    if not post:
        if c.get("script"):add("voice","02-Narration",c["script"])
        else:warnings.append("silent")
        track=c.get("track")
        if track and track.get("script")==caption_track.digest(c):
            timing="timed"
            add("shots","03-Timed-Shots",caption_track.render(p,c,"timed_shots"),"md")
            add("captions","04-Timed-Captions",caption_track.render(p,c,"timed_srt"),"srt")
            if not c.get("captions"):warnings.append("notChecked")
        elif base.words(c["script"]):
            if track:warnings.append("stale")
            timing="estimated"
            warnings.append("estimate")
            sheet=storyboard.build(p,c)
            add("shots","03-Draft-Shots",storyboard.markdown(p,c,sheet),"md")
            try:captions=storyboard.captions(sheet)
            except ValueError:warnings.append("invalid")
            else:add("captions","04-Draft-Captions",captions,"srt")
    return entries,warnings,timing


def plan(p,c):
    entries,warnings,timing=materials(p,c)
    files=[dict(part=k,name=x["name"],size=len(x["content"].encode()),text=x["content"]) for k,x in entries.items()]
    digest=revisions.fingerprint([p["slug"],p["channel_id"],c["id"],c["updated"],entries,warnings,timing])
    return dict(files=files,warnings=warnings,timing=timing,proof=digest)


def build(p,c,d):
    kit=plan(p,c)
    chosen=d.get("parts")
    if (d.get("confirmed") is not True or d.get("proof")!=kit["proof"] or not isinstance(chosen,list)
        or not 1<=len(chosen)<=len(PARTS) or not all(type(k) is str and k in PARTS for k in chosen)
        or len(set(chosen))!=len(chosen)):
        raise ValueError("فایل‌ها را دوباره بررسی کن. / Review the file list again.")
    files=[x for x in kit["files"] if x["part"] in chosen]
    if len(files)!=len(chosen):raise ValueError("فایل انتخاب‌شده موجود نیست. / Missing selection.")
    target=BytesIO()
    with ZipFile(target,"w",compression=ZIP_DEFLATED) as z:
        for x in files:z.writestr(x["name"],x["text"].encode("utf-8"))
    target.seek(0)
    with ZipFile(target,"r") as z:
        if z.testzip() is not None or any(z.read(x["name"])!=x["text"].encode("utf-8") for x in files):
            raise ValueError("فایل ساخته‌شده با پیش‌نمایش یکسان نیست. / File verification failed.")
    root=base.profile_dir(p["slug"])/"reports"
    if root.resolve()!=root:raise ValueError("Invalid reports folder")
    root.mkdir(exist_ok=True)
    name="EditingKit-"+datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")+"-"+uuid4().hex[:8]+".zip"
    dest=root/name
    base.create_bytes(dest,target.getvalue())
    return dict(name=name,path=str(dest),count=len(files),size=target.getbuffer().nbytes)
