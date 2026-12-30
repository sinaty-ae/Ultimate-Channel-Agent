"""Deterministic draft cue sheet from the saved narration. No recording or speech service."""
import re
import textwrap
from . import base


def stamp(ms, full=False):
    seconds,frac=divmod(ms,1000)
    minutes,s=divmod(seconds,60)
    h,m=divmod(minutes,60)
    return (f"{h:02d}:" if h or full else "")+f"{m:02d}:{s:02d}"+(f",{frac:03d}" if full else "")


def chunks(script):
    # No splitting inside a word or a Persian ZWNJ. Respect explicit paragraph breaks.
    for block in script.splitlines():
        if not block.strip():continue
        for sentence in re.split(r"(?<=[.!?؟…])\s+"," ".join(block.split())):
            lines=textwrap.wrap(sentence,width=39,break_long_words=False,break_on_hyphens=False)
            for i in range(0,len(lines),2):
                yield "\n".join(lines[i:i+2]), i+2>=len(lines)


def build(p,c):
    if c["format"]=="post" or not base.words(c["script"]):
        raise ValueError("اول متن روایت را وارد کن. / Enter the narration first.")
    wpm=p["wpm"]
    cues=[]
    start=0
    for text,end in chunks(c["script"]):
        duration=max(1000,round(max(len(base.words(text))*60000/wpm,len(text)*1000/19)))
        cues.append(dict(text=text,start=start,end=start+duration,breakpoint=end))
        start+=duration
    return dict(cues=cues,scenes=compose(p,cues),ms=start,wpm=wpm,
                wide=sum(any(len(line)>39 for line in q["text"].splitlines()) for q in cues))


def compose(p,cues):
    f=lambda a,b:a if p["lang"]=="fa" else b
    scenes=[]
    current=[]
    def finish():
        body=" ".join(x["text"].replace("\n"," ") for x in current)
        if "?" in body or "؟" in body:
            visual=f("سؤال را نشان بده و برای انتخاب مخاطب مکث کن.","Hold on the question and pause for the viewer.")
        elif any(k.isdecimal() for k in body):
            visual=f("عددها را به‌ترتیب گفتار روی تصویر مشخص کن.","Reveal figures in narration order.")
        elif not scenes:
            visual=f("نمای آغاز و عبارت اصلی روی تصویر","Establish the setting and show the key phrase.")
        else:
            visual=f("توضیح را با یک مثال تصویری همراه کن.","Illustrate the explanation with one example.")
        a,b=current[0]["start"],current[-1]["end"]
        scenes.append(dict(start=a,end=b,time=stamp(a)+" – "+stamp(b),text=body,visual=visual))
        current.clear()
    for cue in cues:
        if current and cue["start"]-current[-1]["end"]>=2500:finish()
        current.append(cue)
        length=cue["end"]-current[0]["start"]
        end=cue.get("breakpoint",cue["text"].endswith((".","?","؟","!","…")))
        if length>=18000 or end and length>=9000:finish()
    if current:finish()
    return scenes


def preview(p,c):
    if c["format"]=="post" or not base.words(c["script"]):return None
    sheet=build(p,c)
    return dict(total=len(sheet["scenes"]),cues=len(sheet["cues"]),sample=sheet["scenes"][:3],
                runtime=stamp(round(sheet["ms"]/1000)*1000),wpm=sheet["wpm"],wide=sheet["wide"])


def captions(sheet):
    if sheet["wide"]:
        raise ValueError("یک واژهٔ بلندتر از ۳۹ نویسه را کوتاه کن. / Shorten a token longer than 39 characters.")
    if any("-->" in q["text"] for q in sheet["cues"]):
        raise ValueError("در متن به‌جای --> از پیکان استفاده کن. / Replace --> in the text with an arrow.")
    return "".join(str(i)+"\n"+stamp(q["start"],True)+" --> "+stamp(q["end"],True)+"\n"+q["text"]+"\n\n"
                   for i,q in enumerate(sheet["cues"],1))


def markdown(p,c,sheet):
    def safe(text):
        return re.sub(r"([\\\[\]<>*_#\x60!|])",r"\\\1"," ".join(text.split()))
    f=lambda a,b:a if p["lang"]=="fa" else b
    lines=["# "+safe(c["title"]),"",
           f("پیش‌نویس تصویری بر پایهٔ متن روایت. زمان‌ها تقریبی‌اند و باید با صدای نهایی تطبیق داده شوند.",
             "Draft storyboard from narration only. Align the estimated timings with the final recording."),
           "",str(sheet["wpm"])+f(" واژه در دقیقه"," words per minute"),""]
    for i,scene in enumerate(sheet["scenes"],1):
        lines+=["## "+str(i)+" · "+scene["time"],"",safe(scene["text"]),"",scene["visual"],""]
    return "\n".join(lines)
