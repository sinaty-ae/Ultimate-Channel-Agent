"""Versioned channel-local projects. The renderer and upload path have separate entry points."""
import base64
import datetime as dt
import json
import os
import re
import tempfile
import uuid
from . import base, channel_lab, production, rehearsal, studio_media, studio_upload, motion, studio_audio, director
from . import studio_voice


def folder(p):
    directory = base.profile_dir(p["slug"]) / "content-studio"
    if directory.resolve() != directory:
        raise ValueError("Invalid studio directory")
    return directory


def child(directory, name):
    path = directory / name
    if path.resolve() != path:
        raise ValueError("Invalid local file")
    return path


def project(p, key):
    if not isinstance(key, str) or not re.fullmatch("[0-9a-f]{32}", key):
        raise ValueError("Invalid studio ID")
    directory = child(folder(p), key)
    info = base.read(child(directory, "info.json"), {})
    if info.get("channel") != p["channel_id"] or info.get("id") != key:
        raise ValueError("این نسخه برای کانال فعلی نیست. / Project unavailable for this channel.")
    info["receipt"] = base.read(child(directory, "upload.json"))
    return directory, info


def ideas(p, key=""):
    from . import app
    now = dt.datetime.now(base.tz(p["zone"]))
    day = now.date().toordinal()
    fa = p["lang"] == "fa"
    output = []
    def add(source, subject, **fields):
        word = str(subject).strip()[:130]
        if not word:
            return
        patterns = (["{}؛ یک اشتباه رایج و راه اصلاحش", "{} را با یک مثال یاد بگیر", "{}؛ قبل از تصمیم چه چیزی را بررسی کنیم؟",
                     "{}؛ دو روش را مقایسه کنیم", "{}؛ از کجا شروع کنیم؟"] if fa else
                    ["{} · one mistake and how to fix it", "{} in one example", "{} · what to check before deciding",
                     "{} · compare two approaches", "{} · where to begin"])
        if source=="channel":
            patterns=(["ادامهٔ «{}» با یک مثال تازه", "بعد از «{}» کدام سؤال هنوز بی‌جواب مانده؟",
                       "یک تمرین کوتاه برای «{}»"] if fa else
                      ["Follow up on ‘{}’ with a new example", "What did ‘{}’ leave unanswered?", "A short exercise after ‘{}’"])
        subject=word.split(" | ")[0].strip() if source=="channel" else word
        output.append(dict(source=source, topic=patterns[(day+len(output)) % len(patterns)].format(subject),
                           subject=word, **fields))
    try:
        w, _ = channel_lab.windows(p, key)
    except ValueError:
        w, _ = channel_lab.windows(p)
    if w:
        rows = sorted([x for x in w["items"] if x.get("title") and x.get("views")],
                      key=lambda x: x["views"], reverse=True)[:5]
        if rows:
            r = rows[day % len(rows)]
            add("channel", r["title"], views=r["views"], video=r["id"], start=w["start"], end=w["end"])
    try:
        radar = app.run(p["slug"], "radar", {})
        signals = [v for v in radar.get("topics", []) if v.get("current", 0) and v.get("name")]
        if signals:
            top = [v for v in signals if v["status"] in ("new", "rising")] or signals[:3]
            v = top[day % len(top)]
            add("radar", v["name"], count=v["current"], channels=v["channels"], at=radar.get("at"))
    except (ValueError, KeyError, OSError):
        pass
    topics = [x for x in p.get("topics", []) if isinstance(x, str) and x.strip()]
    if topics:
        add("profile", topics[day % len(topics)])
    return dict(date=now.date().isoformat(), suggestions=output)


def start(p, d):
    from . import vault, offline_engines, loopback_text, local_art
    saved = []
    if folder(p).is_dir():
        for path in folder(p).iterdir():
            if re.fullmatch("[0-9a-f]{32}", path.name):
                try:
                    saved.append(project(p, path.name)[1])
                except (ValueError, OSError):
                    continue
    cards = []
    try:
        for c in production.book(p)["cards"]:
            if c["stage"] != "archived":
                cards.append({k:c.get(k, "") for k in ("title", "topic", "hook", "script", "cta", "thumb", "tags", "description")})
    except (ValueError, OSError):
        pass
    art = ("comfy" if offline_engines.image_paths() and offline_engines.configured("MODEL_PYTHON")
           else "diffusers" if all(local_art.capabilities().values()) else "")
    return dict(**ideas(p, d.get("window", "")), name=p["name"], audience=p.get("audience", ""),animation=bool(motion.runtime()),
                musicLibrary=studio_audio.tracks(p),director=director.status(),
                art=art, offlineWriter=offline_engines.QWEN if loopback_text.paths() else "",
                wpm=p["wpm"], cards=cards, saved=sorted(saved, key=lambda x:x["created"], reverse=True),
                upload=bool(studio_upload.linked(p) and vault.path().is_file()), **studio_media.capabilities())


def clean(data, render):
    if not isinstance(data, dict):
        raise ValueError("Invalid storyboard")
    def field(obj, key, size, required=False):
        value = obj.get(key, "")
        if (not isinstance(value, str) or len(value) > size or "\0" in value or (required and not value.strip())):
            raise ValueError("فیلد را بررسی کن / Check " + key)
        return value.strip()
    spec = {k:field(data,k,n,k=="topic") for k,n in dict(topic=250, fact1=120, fact2=120, audience=250, goal=250,
            title=100, description=4400, tags=450, cover=90, language=8, format=10, style=12, voice=12).items()}
    if (spec["format"] not in ("wide", "short") or spec["language"] not in ("fa", "en", "sv") or
            spec["style"] not in ("poker","product","dialog","studio") or
            spec["voice"] not in ("silent","recorded","slt","rms",*studio_voice.BANK)):
        raise ValueError("Check content options")
    scenes = data.get("scenes", [])
    if not isinstance(scenes, list) or not (int(render) <= len(scenes) <= 12):
        raise ValueError("یک تا دوازده صحنه انتخاب کن. / Select 1–12 scenes.")
    spec["scenes"] = []
    for s in scenes:
        seconds = s.get("seconds")
        if type(seconds) is not int or not 1 <= seconds <= 45:
            raise ValueError("Scene length 1–45 s")
        spec["scenes"].append(dict(text=field(s,"text",600,render), cue=field(s,"cue",350),
                                   caption=field(s,"caption",135,render), seconds=seconds,
                                   image=field(s,"image",1200000)))
    spec["photo"] = field(data, "photo", 1200000)
    spec["artPrompt"] = field(data, "artPrompt", 500)
    spec["pcm"] = field(data, "pcm", 5120000) if spec["voice"]=="recorded" else ""
    if render and (not spec["title"] or not spec["cover"]):
        raise ValueError("عنوان و متن کاور لازم است. / Add title and cover text.")
    motion.attach(spec,data)
    studio_audio.attach(spec,data,render)
    director.attach(spec,data)
    studio_voice.attach(spec,data)
    return spec


def save(p, d, render):
    spec = clean(d.get("project"), render)
    if render and "director" in spec:director.check(spec)
    track = studio_audio.source(p,spec) if render else None
    root = folder(p)
    root.mkdir(exist_ok=True, parents=True)
    key = uuid.uuid4().hex
    meta = dict(id=key, channel=p["channel_id"], title=spec["title"] or spec["topic"],
                created=dt.datetime.now(dt.timezone.utc).isoformat(), rendered=render, animated=spec.get("motion",{}).get("enabled",False),files=[])
    with tempfile.TemporaryDirectory(dir=root, prefix=".working-") as tmp:
        from pathlib import Path
        path = Path(tmp)
        base.save(path/"project.json", spec)
        if render:
            meta.update(studio_media.build(path, spec, d, track) if track else studio_media.build(path, spec, d))
        base.save(path/"info.json",meta)
        if base.get_profile(p["slug"])["channel_id"] != p["channel_id"]:
            raise ValueError("Channel changed")
        path.rename(child(root,key))
    return meta


def run(p, action, d):
    if rehearsal.ACTIVE.get() is not None or os.environ.get("UCA_TEMPORARY_DEMO") == "1":
        raise ValueError("Main workspace only")
    if p["channel_id"] != d.get("channel") or d.get("online"):
        raise ValueError("کانال را دوباره بررسی کن. / Check channel.")
    if action == "content_start":
        return start(p, d)
    if action == "content_direct":
        return director.direct(p,d)
    if action == "content_music_import":
        return studio_audio.import_chunk(p,d)
    if action == "content_audio_preview":
        return studio_audio.preview(p,clean(d.get("project"),True),d.get("index",0))
    if action == "content_voice_preview":
        return studio_voice.preview(clean(d.get("project"),False),d.get("index",0))
    if action in ("content_save","content_render"):
        return save(p, d, action=="content_render")
    directory, info = project(p, d.get("id"))
    if action == "content_open":
        return dict(project=base.read(child(directory,"project.json")), info=info)
    if not info["rendered"]:
        raise ValueError("Render first")
    if action == "content_file":
        name = d.get("name")
        if name not in info["files"] or not re.fullmatch(r"[a-z0-9_-]+\.(mp4|wav|srt|json|jpg)",name):
            raise ValueError("Unknown export")
        file = child(directory,name)
        size = file.stat().st_size
        offset = d.get("offset",0)
        if type(offset) is not int or not 0 <= offset < size:
            raise ValueError("Invalid offset")
        with file.open("rb") as stream:
            stream.seek(offset)
            return dict(size=size, chunk=base64.b64encode(stream.read(1024*1024)).decode("ascii"))
    if action == "content_review":
        return studio_upload.review(p, directory, info, d)
    if action == "content_upload":
        return studio_upload.send(p, directory, info, d)
    raise ValueError("Unknown studio action")
