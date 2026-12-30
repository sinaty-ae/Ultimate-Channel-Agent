"""An unscored starting point for creators, including profiles without statistics."""
from . import base,release_kit,narration


def topics(p):
    items={}
    for raw in p.get("topics",[]):
        if not isinstance(raw,str):continue
        text=raw.strip()
        key=base.key(text)
        if key and len(text)<=100:items.setdefault(key,text)
    return list(items.values())


def blueprint(t,mode,fa):
    if fa:
        return {
            "lesson":("قدم اول","تمرین با یک مثال",f"برای یاد گرفتن «{t}» از کجا شروع کنیم؟",
                "اول نتیجهٔ تمرین را نشان بده.\nیک مثال را گام‌به‌گام توضیح بده.\nهمان تمرین را با یک تغییر تکرار کن و برای پاسخ مکث کن.",
                "کدام گام را با یک مثال دیگر تمرین کنیم؟","یک مثال از"),
            "compare":("کدام را انتخاب می‌کنی؟","فرقش کجاست؟",f"برای «{t}» دو انتخاب داریم. تو با چه معیاری تصمیم می‌گیری؟",
                "دو انتخاب را در شرایط یکسان کنار هم بگذار.\nیک تفاوت مؤثر را نشان بده.\nشرطی را بررسی کن که می‌تواند انتخاب را عوض کند.",
                "کدام تفاوت روی انتخابت اثر گذاشت؟","دو راه برای"),
            "story":("نقطهٔ تغییر","بعدش چی شد؟",f"در داستان «{t}» کدام لحظه مسیر اتفاق‌ها را عوض کرد؟",
                "لحظهٔ تصمیم را با جزئیات تأییدشده نشان بده.\nبه اتفاق قبل برگرد و ترتیب رویدادها را مشخص کن.\nپیامد را با منبع نشان بده و از حدس دربارهٔ انگیزه‌ها بپرهیز.",
                "کدام اتفاق را در قسمت بعدی دنبال کنیم؟","داستان"),
            "check":("اصل ادعا","سند چه می‌گوید؟",f"دربارهٔ «{t}» دقیقاً چه گفته شده و از کجا می‌شود بررسی‌اش کرد؟",
                "متن اصلی ادعا، گوینده و تاریخ را در منابع بنویس.\nنسخهٔ اصلی سند، دوره و واحد سنجش را بررسی کن.\nشواهد موافق و مخالف و ابهام‌ها را کنار هم بگذار.\nفقط به اندازهٔ شواهد نتیجه بگیر.",
                "کدام منبع را هم باید بررسی کنیم؟","بررسی ادعای")
        }[mode]
    return {
        "lesson":("First step","Try it",f"Where would you start with {t}?",
            "Show the outcome of an exercise.\nWalk through one example step by step.\nChange one detail and pause for the viewer to try again.",
            "Which step needs a second example?","A worked example of"),
        "compare":("Your choice?","Spot the difference",f"When comparing two options for {t}, what would you look at first?",
            "Put two options in the same conditions.\nShow one difference that matters.\nCheck when the choice might change.",
            "Which difference changed your choice?","Two approaches to"),
        "story":("Turning point","What happened next?",f"Which moment changed the course of the story of {t}?",
            "Start at a documented decision.\nGo back to the event that preceded it.\nShow the outcome with a source and avoid guessing at motives.",
            "Which part of the story should we follow next?","The story of"),
        "check":("The claim","What does the record say?",f"What exactly was said about {t}, and how can we check it?",
            "Record the original words, speaker and date in sources.\nCheck the primary record, period and units.\nSet out supporting and conflicting evidence and outstanding uncertainties.\nLimit the conclusion to what the evidence establishes.",
            "Which other source should we check?","Checking the claim about")
    }[mode]


def outline(p,d):
    topic=d.get("topic")
    fmt=d.get("format")
    mode=d.get("mode")
    if (not isinstance(topic,str) or not base.key(topic) or len(topic.strip())>100 or
            any(char in topic for char in "\n\r\x00") or fmt not in ("long","short","post") or
            mode not in ("lesson","story","compare","check") or d.get("online")):
        raise ValueError("موضوع را در یک خط و حداکثر ۱۰۰ نویسه بنویس. / Enter a topic up to 100 characters on one line.")
    topic=topic.strip()
    fa=p["lang"]=="fa"
    a,b,hook,plan,cta,alt=blueprint(topic.rstrip("؟?.!"),mode,fa)
    if topic.endswith(("?","؟")):hook=topic
    if fmt=="short":
        plan+=("\nفقط یک نکته را نگه دار و واژه‌های ضروری را روی تصویر نشان بده." if fa else
               "\nKeep one point and show the key words on screen.")
    title=topic
    # Already composed topics shouldn't receive a second stock introduction.
    stem=set(base.words(topic.lower()))
    written=any(base.key(w) in stem for w in (
        ("مثال","تفاوت","مقایسه","داستان","بررسی","چطور","چرا","چگونه","آیا","کدام") if fa else
        ("example","vs","compare","story","checking","why","how","what","which")))
    if not written and len(alt)+len(topic)+1<=100 and not topic.endswith(("?","؟")):
        title=alt+" "+topic
    fields=dict(title=title,notes=plan)
    if fmt=="post":
        fields.update(description=hook if hook==topic else topic+"\n\n"+cta)
    else:
        fields.update(thumb=a,thumbB=b,hook=hook,cta=cta)
        if topic!=title:fields["titleB"]=topic
        elif len(topic)+len(b)+3<=100 and not topic.endswith(("?","؟")):
            suffix=b
            if mode=="lesson" and ((fa and "مثال" in topic) or (not fa and "try it" in topic.lower())):
                suffix="نوبت تو" if fa else "Quiz"
            fields["titleB"]=topic+" | "+suffix
        elif len(hook)<=100 and hook!=title:fields["titleB"]=hook
        else:fields.pop("thumbB")
    narration.custom(p,d,fields)
    return fields


def preview(p,d,cards):
    fields=outline(p,d)
    mode=d["mode"]
    title=fields["title"]
    key=base.key(d["topic"])
    hits=[]
    for c in cards:
        if c.get("id")==d.get("id") or c["stage"]=="archived":continue
        if key in (base.key(c.get("topic")),base.key(c["title"])) or base.key(title)==base.key(c["title"]):
            hits.append(dict(title=c["title"],format=c["format"],where="board"))
    if p.get("channel_id"):
        for v in release_kit.library(p)[1].values():
            if base.key(v["title"]) in (key,base.key(title)):
                hits.append(dict(title=v["title"],format=v["format"],where="archive"))
    return dict(fields=fields,matched=hits[:8],total=len(hits),suggestSource=mode in ("check","story"),
                lang=p["lang"],mode=mode)
