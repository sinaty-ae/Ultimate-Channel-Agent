"""Local interface preferences. No model or channel credentials are involved."""
from functools import lru_cache
import html
import json
from pathlib import Path
import re
from . import base

ROOT = Path(__file__).with_name("assets") / "i18n"
TAG = re.compile(r"[a-z]{2,3}(?:-[A-Z][a-z]{3})?(?:-[A-Z]{2})?")
DEFAULTS = {
    "fa": {"name": "فارسی", "label": "زبان پنل", "auto": "زبان مرورگر", "dir": "rtl"},
    "en": {"name": "English", "label": "Interface language", "auto": "Browser language", "dir": "ltr"},
}


@lru_cache(maxsize=1)
def catalogue():
    languages = dict(DEFAULTS)
    files = {}
    for path in sorted(ROOT.glob("*.json")):
        tag = path.stem
        if not TAG.fullmatch(tag) or tag in languages or not path.is_file() or path.resolve().parent != ROOT:
            continue
        try:
            pack = json.loads(path.read_text(encoding="utf-8"))
            info = {k: pack[k] for k in ("name", "label", "auto", "dir")}
            if info["dir"] not in ("ltr", "rtl") or not all(isinstance(s, str) and 0 < len(s) <= 64 for s in info.values()):
                continue
            messages = pack["messages"]
            if not isinstance(messages, dict) or not messages or not all(
                    k and isinstance(v, str) and v.strip() and not re.search(r'[<>"\x00]', v)
                    and sorted(re.findall(r"@\d+", k)) == sorted(re.findall(r"@\d+", v))
                    for k, v in messages.items()):
                continue
            files["/i18n/" + path.name] = json.dumps(messages, ensure_ascii=False).encode()
            languages[tag] = info
        except (ValueError, KeyError, TypeError, OSError):
            continue
    return languages, files


def page_settings():
    languages = catalogue()[0]
    try:
        selected = base.read(base.HOME / "interface-language.json", {}).get("locale")
    except (OSError, ValueError, AttributeError):
        selected = None
    if not isinstance(selected, str) or selected not in languages:
        selected = "auto"
    return html.escape(json.dumps(dict(locales=languages, selected=selected), ensure_ascii=False), quote=True).encode()


def save(selected):
    if not isinstance(selected, str) or (selected != "auto" and selected not in catalogue()[0]):
        raise ValueError("Unsupported interface language")
    base.save(base.HOME / "interface-language.json", {"locale": selected})
