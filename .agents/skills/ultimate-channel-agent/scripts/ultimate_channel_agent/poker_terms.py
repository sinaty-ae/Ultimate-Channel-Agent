"""Literal, review-only substitutions in the body of individual timed cues."""
import re
from . import base,peer_review

TERMS={
    "تکزاس هولدن":"تگزاس هولدم","تگزاس هولدن":"تگزاس هولدم","تکزاس":"تگزاس",
    "ریوه":"ریور","های کارت":"های‌کارد","سرواز":"سرباز","تخصیم":"تقسیم",
    "کچیک":"کوچیک","کچیکترین":"کوچیک‌ترین","شهست":"شصت","جفت نو":"جفت نُه",
    "پا تقسیم":"پات تقسیم","پا تخصیم":"پات تقسیم",
    "پاکر":"پوکر","پکر":"پوکر","فلوپ":"فلاپ","بلوفف":"بلوف",
    "هولدمم":"هولدم","هولدم تگزاز":"هولدم تگزاس","تگزاز هولدم":"تگزاس هولدم",
    "آلین":"آل‌این","آل این":"آل‌این","بای این":"بای‌این","کیکرر":"کیکر","پوزیشین":"پوزیشن",
    "استک موثر":"استک مؤثر","بیگ بلایندد":"بیگ بلایند","پری فلوپ":"پری‌فلاپ",
    "قاتل ست چیپی":"پات صد چیپی","پاته ست تایی":"پات صدتایی","پاته ستایی":"پات صدتایی",
    "بازیکون":"بازیکن","دولار":"دلار","دولاری":"دلاری","جوف":"جفت","حسلش":"حوصله‌ش",
    "شدرنج":"شطرنج","ملیون":"میلیون","چانس":"شانس","زعیفتر":"ضعیف‌تر","شلوخی":"شلوغی",
    "لاسفگاس":"لاس‌وگاس","آرچیکاراس":"آرچی کاراس","زرره":"ضرره","بیستوم":"بیستم"
}
_TOKEN=re.compile(r"[^\W_][\w\u064b-\u065f\u200c]*")
_PAIR=re.compile(r"[^\W_][\w\u064b-\u065f\u200c]*(?: [^\W_][\w\u064b-\u065f\u200c]*){0,4}")

def enabled(p):
    if p.get("lang")!="fa":return False
    label=base.norm(" ".join(p.get(k,"") for k in ("name","audience","voice")))
    auto="پوکر" in label or "poker" in label or "هولدم" in label
    return peer_review.choose_domain(p,auto) if p.get("slug") else auto

def parse(text):
    if not isinstance(text,str) or len(text)>8000:raise ValueError("Check vocabulary length")
    entries={}
    for line in text.splitlines():
        if not line.strip():continue
        left,_,right=line.partition("=")
        left,right=" ".join(left.split())," ".join(right.split())
        key=base.norm(left)
        if (len(entries)>=100 or any(len(x)>60 or not _PAIR.fullmatch(x) for x in (left,right))
                or left==right or key in entries):
            raise ValueError("هر سطر یک جفت واژهٔ یکتا با علامت =، حداکثر صد سطر. / Use one unique pair per line, up to 100.")
        entries[key]=right
    return entries

def find(p,text,custom=""):
    """Match the longest literal phrase first. Preserve line breaks, timing and punctuation."""
    if not enabled(p):return []
    extra=parse(custom)
    dictionary={tuple(base.words(k)):v for k,v in {**TERMS,**extra}.items()}
    edits=[]
    pos=0
    start=None
    for line in text.splitlines(keepends=True):
        offset=pos
        pos+=len(line)
        if "-->" in line:
            start=base.seconds(line.split("-->",1)[0])
            continue
        if not line.strip():start=None
        if start is None or "<" in line or ">" in line:continue
        tokens=list(_TOKEN.finditer(line))
        keys=[base.norm(m[0]) for m in tokens]
        i=0
        while i<len(keys):
            for j in range(min(i+5,len(keys)),i,-1):
                key=tuple(keys[i:j])
                if key not in dictionary:continue
                a,b=tokens[i].start(),tokens[j-1].end()
                phrase=line[a:b]
                if not _PAIR.fullmatch(phrase):continue
                replacement=dictionary[key]
                if phrase!=replacement:
                    edits.append(dict(at=start,word=phrase,option=replacement,
                                     begin=offset+a,end=offset+b,custom=" ".join(key) in extra))
                i=j
                break
            else:i+=1
    return edits

def apply(text,edits,selection):
    if (not isinstance(selection,list) or not selection or len(selection)>1000 or
            any(type(n)!=int or not 0<=n<len(edits) for n in selection) or len(set(selection))!=len(selection)):
        raise ValueError("یک یا چند اصلاح را انتخاب کن. / Select corrections.")
    chunks=[]
    last=0
    for n in sorted(selection):
        item=edits[n]
        chunks.extend((text[last:item["begin"]],item["option"]))
        last=item["end"]
    return "".join(chunks)+text[last:]
