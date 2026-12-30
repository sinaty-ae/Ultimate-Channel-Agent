from __future__ import annotations
import csv
import io
import json
import math
import os
import re
import tempfile
import unicodedata as ud
import zoneinfo
from contextvars import ContextVar
from functools import wraps
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[5]


def data_home(root, env):
    """Keep existing installations in place. Never merge or move private data."""
    configured = env.get("UCA_HOME") or env.get("PYA_HOME")
    if configured:
        folder = Path(configured).expanduser()
    else:
        folder = root.parent / "ultimate-channel-agent-private"
        legacy = root.parent / "pya-private"
        if not folder.exists() and legacy.is_dir():
            folder = legacy
    home = folder.resolve()
    if home.is_relative_to(root):
        raise ValueError("UCA_HOME must be outside the project.")
    return home


HOME = data_home(ROOT, os.environ)
if (HOME / "runtime/tzdata/zoneinfo").is_dir():
    zoneinfo.reset_tzpath([*zoneinfo.TZPATH, str(HOME / "runtime/tzdata/zoneinfo")])
MAP = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩يكۀىؤأإة٫٬٪", "01234567890123456789یکهیوااه.,%")
WEEK = ["دوشنبه","سه‌شنبه","چهارشنبه","پنجشنبه","جمعه","شنبه","یکشنبه"]
DAYS = ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"]

def norm(s):
    s = ud.normalize("NFKC", str(s or "")).translate(MAP).casefold()
    return " ".join(re.sub(r"[\u064b-\u065f\u0670\u0640\u200c-\u200f\ufeff]", "", s).split())

# Share small, immutable intermediates only inside one synchronous analysis.
# Reset on failures. No labels or channel text are retained across requests.
_TEXT=ContextVar("ultimate_channel_agent.text_analysis",default=None)


def text_analysis(fn):
    @wraps(fn)
    def run(*args,**kwargs):
        if _TEXT.get() is not None:return fn(*args,**kwargs)
        token=_TEXT.set(({},{}))
        try:return fn(*args,**kwargs)
        finally:_TEXT.reset(token)
    return run


def label_cache():
    cache=_TEXT.get()
    return cache[1] if cache is not None else None


def words(s):
    cache=_TEXT.get()
    if cache is None or not isinstance(s,str) or len(s)>500:
        return re.findall(r"[^\W_]+", norm(s), re.UNICODE)
    tokens=cache[0]
    if s in tokens:return list(tokens[s])
    result=re.findall(r"[^\W_]+", norm(s), re.UNICODE)
    if len(tokens)<10000:tokens[s]=tuple(result)
    return result


def key(s):
    return "".join(words(s))

def tr(lang, fa, en):
    return fa if lang == "fa" else en

def number(s, *, integer=False, negative=False):
    if s is None or str(s).strip() in {"","—","–","-","N/A","--"}:
        return None
    t = norm(str(s)).strip("%").replace(" ", "").replace("−","-")
    if "," in t and "." not in t and not re.fullmatch(r"-?\d{1,3}(,\d{3})+", t):
        t = t.replace(",", ".")
    else:
        t = t.replace(",", "")
    try:
        n = float(t)
        if not math.isfinite(n) or (n < 0 and not negative) or (integer and not n.is_integer()):
            raise ValueError
        return int(n) if integer else n
    except ValueError:
        raise ValueError("عدد نامعتبر / Invalid number: " + t[:40]) from None

def seconds(s):
    t = norm(str(s)).replace(",", ".")
    parts = t.split(":")
    if len(parts) > 3 or any(not re.fullmatch(r"\d+(?:\.\d+)?", p) for p in parts) or any(float(p)>=60 for p in parts[1:]):
        raise ValueError("زمان نامعتبر / Invalid time: " + t[:40])
    return sum(float(p)*60**i for i,p in enumerate(reversed(parts)))

def stamp(s, ms=False):
    n = round(s*1000) if ms else int(s)*1000
    m, sec = divmod(n//1000,60)
    h, m = divmod(m,60)
    return (f"{h:02d}:" if h or ms else "")+f"{m:02d}:{sec:02d}"+(f".{n%1000:03d}" if ms else "")

def rows(text):
    text = text.lstrip("\ufeff \r\n\t")
    if not text:
        raise ValueError("فایل خالی / Empty file")
    if text.startswith(("[","{")):
        data = json.loads(text)
        if isinstance(data,dict):
            data = data.get("videos",data.get("rows"))
        if not isinstance(data,list) or not data or not all(isinstance(d,dict) for d in data):
            raise ValueError("Expected a JSON array of records")
        return [{key(k):v for k,v in d.items()} for d in data]
    first = text.splitlines()[0]
    delim = max(",;\t", key=first.count)
    reader = csv.reader(io.StringIO(text),delimiter=delim,strict=True)
    names = [key(v) for v in next(reader)]
    if not all(names) or len(set(names)) != len(names):
        raise ValueError("نام ستون تکراری یا خالی / Ambiguous header")
    out = []
    for r in reader:
        if not any(c.strip() for c in r):
            continue
        if len(r)!=len(names):
            raise ValueError(f"CSV row {reader.line_num}: expected {len(names)} columns, got {len(r)}")
        out.append(dict(zip(names,[c.strip() for c in r])))
    if not out:
        raise ValueError("بدون ردیف / No rows")
    return out

def pick(r,*names,default=""):
    for n in names:
        if key(n) in r and r[key(n)] not in (None,""):
            return r[key(n)]
    return default

def tz(name):
    try:
        return zoneinfo.ZoneInfo(name)
    except (ValueError, KeyError):
        if name == "UTC":
            from datetime import timezone
            return timezone.utc
        raise ValueError("منطقه زمانی نامعتبر یا tzdata نصب نیست / Check time zone or install tzdata") from None

def profile_dir(channel):
    if not re.fullmatch("[a-z][a-z0-9_-]{0,47}",channel) or channel in {"con","prn","aux","nul",*["com"+str(i) for i in range(10)],*["lpt"+str(i) for i in range(10)]}:
        raise ValueError("شناسه لاتین نامعتبر / Invalid profile slug")
    p = HOME / "channels" / channel
    if p.resolve() != p:
        raise ValueError("Invalid channel path")
    return p

def read(path,default=None):
    from .rehearsal import ACTIVE
    overlay=ACTIVE.get()
    if overlay is not None and path in overlay:
        from copy import deepcopy
        return deepcopy(default if overlay[path] is None else overlay[path])
    if not path.is_file():
        return default
    return json.loads(path.read_text(encoding="utf-8-sig"))

def save(path,data):
    from . import rehearsal
    files=rehearsal.ACTIVE.get()
    if files is not None:return rehearsal.write(files,path,data)
    path.parent.mkdir(parents=True,exist_ok=True)
    content = data if isinstance(data,str) else json.dumps(data,ensure_ascii=False,indent=2,allow_nan=False)
    # Keep the old file and remove incomplete output even if writing or flushing fails.
    staged = None
    try:
        with tempfile.NamedTemporaryFile(mode="w",encoding="utf-8",dir=path.parent,delete=False) as f:
            staged = Path(f.name)
            f.write(content)
            f.flush()
            os.fsync(f.fileno())
        os.replace(staged,path)
        staged = None
    finally:
        if staged is not None:
            staged.unlink(missing_ok=True)

def create_bytes(dest,data):
    """Commit a complete new local file without replacing an earlier export."""
    from . import rehearsal
    if rehearsal.ACTIVE.get() is not None:raise ValueError(rehearsal.STOP)
    staged=None
    try:
        with tempfile.NamedTemporaryFile(mode="wb",dir=dest.parent,delete=False) as stream:
            staged=Path(stream.name)
            if stream.write(data)!=len(data):raise OSError("Incomplete local output")
            stream.flush()
            os.fsync(stream.fileno())
        if os.name=="nt":
            os.rename(staged,dest)  # On Windows rename fails if dest already exists.
            staged=None
        else:
            os.link(staged,dest)   # Atomic and exclusive on POSIX.
    finally:
        if staged is not None:staged.unlink(missing_ok=True)


def _profile_document(slug):
    path=profile_dir(slug)/"profile.json"
    if path.resolve()!=path:
        raise ValueError("Invalid profile path")
    p=read(path)
    if not isinstance(p,dict) or p.get("slug")!=slug:
        raise ValueError("پروفایل پیدا نشد / Profile not found")
    if (not all(isinstance(p.get(k),str) for k in ("name","lang","zone","channel_id"))
         or not p["name"].strip() or p["lang"] not in ("fa","en")
         or p["channel_id"] and not re.fullmatch(r"UC[\w-]{22}",p["channel_id"],re.ASCII)
         or not all(isinstance(p.get(k,""),str) for k in ("audience","brand","voice","avoid"))
         or not isinstance(p.get("topics",[]),list)
         or not all(isinstance(t,str) for t in p.get("topics",[]))
         or type(p.get("wpm",135))!=int or not 60<=p.get("wpm",135)<=240):
        raise ValueError("اطلاعات پروفایل معتبر نیست / Invalid profile details")
    tz(p["zone"])
    defaults=profile_defaults(slug)
    return p,{k:p.get(k,default) for k,default in defaults.items()}


def get_profile(slug):
    return _profile_document(slug)[1]

def profile_defaults(slug):
    return dict(slug=slug,name=slug,lang="fa",zone="UTC",voice="",audience="",topics=[],brand="",avoid="",channel_id="",wpm=135)


class ProfileChanged(ValueError):
    def __init__(self,current):
        super().__init__("تنظیمات کانال تغییر کرده است. / Channel settings changed.")
        self.snapshot=current


def set_profile(slug,fields,create=False):
    path = profile_dir(slug)/"profile.json"
    if not path.exists() and path.parent.is_dir() and any(path.parent.iterdir()):
        raise ValueError("پوشهٔ قبلی داده دارد. شناسهٔ دیگری انتخاب کن. / Existing data. Choose a new profile ID.")
    if create and path.exists():
        raise ValueError("این پروفایل موجود است / Profile already exists")
    if path.exists():
        original,current=_profile_document(slug)
    else:
        original,current={},profile_defaults(slug)
    if not create and "expected_profile" in fields and fields["expected_profile"]!=current:
        raise ProfileChanged(current)
    p=_validated_profile(current,fields)
    # Preserve unrecognised values from earlier local versions; never import these from another machine.
    save(path,{**original,**p})
    return p


def validate_copy(slug,fields):
    return _validated_profile(profile_defaults(slug),fields)


def _validated_profile(current,fields):
    p=dict(current)
    for k in p:
        if k in fields and k!="slug":
            p[k]=fields[k]
    if not all(isinstance(p[k],str) for k in ("name","audience","brand","voice","avoid","channel_id","zone")):
        raise ValueError("Profile fields must contain text")
    if (p["lang"] not in ("fa","en") or not p["name"].strip() or
            type(p["wpm"]) not in (int,str) or not re.fullmatch(r"\d{2,3}",str(p["wpm"]).strip()) or
            not 60<=int(p["wpm"])<=240):
        raise ValueError("Check name, language and speech rate")
    tz(p["zone"])
    if p["channel_id"] and not re.fullmatch(r"UC[\w-]{22}",p["channel_id"],re.ASCII):
        raise ValueError("Invalid YouTube channel ID")
    if current["channel_id"] not in ("",p["channel_id"]):
        raise ValueError("Use a new profile for another channel ID")
    if isinstance(p["topics"],str):
        p["topics"]=re.split(r"[\n,،]+",p["topics"])
    if not isinstance(p["topics"],list) or not all(isinstance(t,str) for t in p["topics"]):
        raise ValueError("Topics must contain text")
    p["topics"]=[t.strip() for t in p["topics"] if t.strip()]
    p["wpm"]=int(p["wpm"])
    return p

def profile_inventory():
    """Only inspect the profile marker. Never infer identity from neighboring files."""
    available=[]
    unavailable=[]
    root=HOME/"channels"
    if root.is_dir():
        for directory in sorted(root.iterdir()):
            slug=directory.name
            try:
                profile_dir(slug)
            except (ValueError,OSError,RuntimeError):
                continue
            try:
                if not directory.is_dir():continue
                marker=directory/"profile.json"
                if not marker.is_file():
                    if not any(directory.iterdir()):continue
                    reason="missing"
                elif marker.resolve()!=marker:
                    reason="path"
                else:
                    available.append(get_profile(slug))
                    continue
            except (OSError,RuntimeError):
                reason="unreadable"
            except (ValueError,TypeError,KeyError,OverflowError):
                reason="invalid"
            unavailable.append(dict(slug=slug,reason=reason))
    return dict(profiles=available,unavailable=unavailable)


def profiles():
    return profile_inventory()["profiles"]

def publication(t,zone):
    """Comparable UTC timestamp or a date-only value for sorting, never a fake slot."""
    exact=local_time(t,zone)
    if exact:return exact.timestamp()
    s=str(t or "").translate(MAP).strip()
    match=re.fullmatch(r"([A-Za-z]+) (\d{1,2}), (\d{4})",s)
    try:
        if match:
            mo,day,year=match.groups()
            months="jan feb mar apr may jun jul aug sep oct nov dec".split()
            dt=datetime(int(year),months.index(mo[:3].lower())+1,int(day))
        else:
            dt=datetime.strptime(s,"%Y-%m-%d")
        return dt.replace(tzinfo=tz(zone)).timestamp()
    except (ValueError,OverflowError):
        return None

def local_time(t,zone):
    if not t:
        return None
    s = str(t).translate(MAP).strip()
    if not re.search(r"\d:\d\d",s):
        return None
    try:
        dt = datetime.fromisoformat(s.replace("Z","+00:00"))
        return dt.astimezone(tz(zone)) if dt.tzinfo else dt.replace(tzinfo=tz(zone))
    except ValueError:
        return None
