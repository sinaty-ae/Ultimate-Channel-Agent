"""Bilingual editorial checks and source-driven drafts. Scores are review aids."""
from collections import Counter
from datetime import date,timedelta
from difflib import SequenceMatcher
from .base import WEEK,DAYS,norm,words,key,tr,read,save,profile_dir
from .metrics import history

STOP=set(words("و از با که این آن رو را تو در برای به تا هم یک یه است بود ها می چطور the a an to of at in and for on it this that how"))
def tokens(s):
    return [w for w in words(s) if w not in STOP and len(w)>1]
def has(s,terms):
    return bool(set(words(s)) & set(words(terms)))

def hook(s):
    w=words(s)
    if not w: raise ValueError("متن لازم است / Enter a hook")
    parts={
        "focus": min(25,len(set(tokens(s)))*4 + 5*any(t.isdigit() for t in w)),
        "question":20 if "?" in s or "؟" in s or has(s,"چرا کی چطور چگونه کدوم کدام چی چرا what when how why which if") else 0,
        "address":15 if has(s,"شما تو تورو حریفت داری میکنی میدی میدونی دستت you your yours") else 0,
        "decision":20 if has(s,"اگه اگر اشتباه ریسک ولی اما میبازی تصمیم قبل بدون خطر فولد کال انتخاب ببازی lose before risk mistake fold but without choose cost") else 0,
        "brevity":20 if 5<=len(w)<=23 else (10 if len(w)<=32 else 0)}
    if norm(s).startswith(("سلام","خوش اومد","welcome","hello","hi ")):
        parts["focus"]=max(0,parts["focus"]-10)
    return dict(text=s,score=sum(parts.values()),words=len(w),parts=parts)

def package(title,thumb,lang):
    f=lambda a,b:tr(lang,a,b)
    issues=[]
    if not words(title): raise ValueError("عنوان لازم است / Missing title")
    dup=sorted(set(tokens(title))&set(tokens(thumb)))
    if key(title)==key(thumb) or dup:
        issues.append(f("تکرار متن عنوان روی تصویر","Title words repeated on thumbnail"))
    if len(title)>100: issues.append(f("عنوان بیش از ۱۰۰ نویسه","Title over 100 characters"))
    elif len(title)>55: issues.append(f("خوانایی ابتدای عنوان روی موبایل را بررسی کن","Check the opening words on mobile"))
    if len(words(thumb))>4: issues.append(f("متن تصویر را کوتاه کن","Shorten the thumbnail text"))
    if not words(thumb): issues.append(f("متن تصویر وارد نشده","No thumbnail text to check"))
    if has(title,"باورنکردنی تضمینی معجزه guaranteed unbelievable insane"):
        issues.append(f("ادعا را مستند یا دقیق‌تر کن","Substantiate or narrow the claim"))
    return dict(title=title,thumb=thumb,shared=dup,issues=issues,characters=len(title),
                repeated=bool(dup or (key(title) and key(title)==key(thumb))))

def title_index(p):
    from .catalog import build
    index={}
    for title in read(profile_dir(p["slug"])/"ideas.json",[]):
        index[title]={"source":"idea","id":""}
    for v in build(p,history(p))["items"]:
        kind="upload" if set(v["sources"]) & {"monitor","youtube"} else "report"
        for title in v["aliases"]:index[title]={"source":kind,"id":v["id"]}
    return index

def known(p):
    return list(title_index(p))

def duplicates(p,*subjects):
    index=title_index(p)
    found={}
    for text in subjects:
        if not text or not key(text):continue
        for match in similar(text,index):
            title=match["title"]
            info=index[title]
            identity=info["id"] or key(title)
            if identity not in found or found[identity]["similarity"]<match["similarity"]:
                found[identity]={**match,**info}
    return sorted(found.values(),key=lambda x:-x["similarity"])[:5]

def similar(s,archive):
    import re
    # Compare the main title separately from hashtags and series labels.
    def main(title):
        return key(re.split(r"(?:\s+#|\s*[|｜]\s*|\s+[—–]\s+)",title,maxsplit=1)[0])
    short=main(s)
    a=set(tokens(s))
    out=[]
    for t in archive:
        b=set(tokens(t))
        j=len(a&b)/max(1,len(a|b))
        ratio=max(j,SequenceMatcher(None,key(s),key(t)).ratio())
        if len(short)>=5 and short==main(t):ratio=max(.96,ratio)
        if ratio>=.64: out.append(dict(title=t,similarity=round(ratio,2)))
    return sorted(out,key=lambda r:-r["similarity"])[:5]

def remember(p,s):
    if not words(s): raise ValueError("Empty idea")
    path=profile_dir(p["slug"])/"ideas.json"
    old=read(path,[])
    if key(s) not in {key(i) for i in old}: save(path,old+[s])
    return similar(s,old)

# The 21 lenses ask questions so that unknown claims are never filled with fake facts.
FA=[
"اگه امروز با {t} روبه‌رو بشی، اولین تصمیمت چیه؟","چطور دربارهٔ {t} تصمیم بگیری، وقتی همهٔ اطلاعات رو نداری؟",
"قبل از اینکه سراغ {t} بری، کدوم نشونه رو بررسی می‌کنی؟","در {t} چه اشتباهی ممکنه از چشمت پنهان بمونه؟",
"اگه فقط یک چیز رو دربارهٔ {t} تغییر بدی، کدومه؟","چرا ممکنه دو نفر دربارهٔ {t} به جواب‌های متفاوت برسن؟",
"وقتی حرف از {t} می‌شه، از کجا باید شروع کنی؟","به نظرت چه زمانی بهتره در مورد {t} عجله نکنی؟",
"اگر نتیجه رو نمی‌دونستی، باز هم دربارهٔ {t} همین تصمیم رو می‌گرفتی؟","اولین چیزی که دربارهٔ {t} به ذهنت می‌رسه چیه؟",
"کدوم بخش از {t} رو می‌شه با یک مثال روشن کرد؟","برای سنجیدن {t} چه عددی به کارت میاد؟",
"اگه بخوای {t} رو به یک دوست یاد بدی، از کجا شروع می‌کنی؟","مرز بین حدس و تحلیل در {t} کجاست؟",
"چطور می‌تونی بدون حفظ کردن فرمول، {t} رو توضیح بدی؟","فکر می‌کنی ریسک اصلی در {t} کجاست؟",
"اگر زمان کم باشه، برای {t} چی رو در اولویت می‌ذاری؟","چه چیزی می‌تونه نظرت رو دربارهٔ {t} عوض کنه؟",
"در عمل چه چیزی دربارهٔ {t} با تصور اولیه‌ات فرق داره؟","اگه در {t} اشتباه کردی، چطور پیداش می‌کنی؟",
"حالا نوبت توئه، برای {t} چه راهی انتخاب می‌کنی؟"]
EN=[
"If you faced {t} today, what would you do first?","How do you approach {t} when some details are missing?",
"Which sign would you check before getting into {t}?","What mistake might you miss when dealing with {t}?",
"If you could change one thing about {t}, what would it be?","Why might two people disagree about {t}?",
"Where do you start with {t}?","When should you slow down with {t}?",
"Without knowing the outcome, would you still make the same choice about {t}?","What comes to mind when you hear {t}?",
"Which part of {t} could you explain with one example?","Which number helps you evaluate {t}?",
"How would you teach a friend about {t}?","Where does guessing stop and analysis begin with {t}?",
"How would you explain {t} without a formula?","Where is the risk in {t}?",
"If time is short, what matters most about {t}?","What would change your mind about {t}?",
"How does {t} compare with your expectations?","If you made a mistake with {t}, how would you catch it?",
"Your turn. Which approach would you choose for {t}?"]

def draft(p,d):
    t=d.get("topic","").strip().rstrip("؟? ")
    if not tokens(t): raise ValueError("موضوع را بنویس / Enter a topic")
    lang=p["lang"]
    f=lambda a,b:tr(lang,a,b)
    lines=[x.strip() for x in d.get("notes","").splitlines() if x.strip()]
    variants=f(FA,EN)
    seed=sum(map(ord,norm(t)))%len(variants)
    candidates=[hook(variants[(seed+i*4)%21].format(t=t)) for i in range(5)]
    if d.get("hook","").strip(): candidates.insert(0,hook(d["hook"]))
    best=sorted(candidates,key=lambda v:-v["score"])
    pairs=f([(f"{t} در یک مثال","تصمیمت چیه؟"),(f"چطور {t} رو تحلیل کنیم؟","کجا اشتباه می‌کنی؟"),(f"راهنمای {t} برای شروع","اول اینو ببین")],
            [(f"{t} in one example","Your call?"),(f"How to analyze {t}","Spot the mistake"),(f"A beginner’s guide to {t}","Start here")])
    if d.get("title","").strip(): pairs.insert(0,(d["title"],d.get("thumb","")))
    beats=[dict(say=candidates[0]["text"] if d.get("hook","").strip() else best[0]["text"],
                show=f("موقعیت را نشان بده و جواب را نگه دار","Show the situation before the answer"))]
    for i,line in enumerate(lines):
        beats.append(dict(say=line, show=f(f"نمونهٔ {i+1} را با تأکید روی عبارت کلیدی نشان بده",f"Show example {i+1} and highlight the key phrase")))
    beats.append(dict(say=f("تو این موقعیت چه تصمیمی می‌گیری؟ توی کامنت‌ها بگو چرا.","What would you choose here? Tell us why in the comments."),show=f("بازگشت به تصویر آغازین","Return to the opening frame")))
    kw=list(dict.fromkeys([t]+[w for w,n in Counter(tokens(" ".join([t]+lines))).most_common(6)]))
    tags=" ".join("#"+"_".join(words(x)) for x in [p["name"],t]+kw[1:2] if words(x))
    return dict(hooks=best,pairs=[package(a,b,lang) for a,b in pairs],duplicates=duplicates(p,t,d.get("title")),
            script=beats,needs_facts=not lines,spoken_seconds=round(sum(len(words(b["say"])) for b in beats)*60/p["wpm"]),
            seo=dict(description="\n".join([t]+lines[:2]+["",tags]),keywords=kw,queries=f([t,"آموزش "+t,t+" با مثال"],[t,"how to learn "+t,t+" example"])),
            style={k:p[k] for k in ("voice","audience","brand","avoid")})

def comments(p,text):
    lang=p["lang"]
    f=lambda a,b:tr(lang,a,b)
    out=[]
    for s in text.splitlines():
        if not s.strip(): continue
        if has(s,"telegram whatsapp spam پول تضمینی سود دایرکت bitcoin") or "://" in s:
            cat="review"; msg=""
        elif has(s,"غلط اشتباه بد ضعیف مخالف wrong false error disagree") or "درست نیست" in norm(s):
            cat="feedback"; msg=f("ممنون که گفتی. کدوم بخش رو دوباره بررسی کنیم؟","Thanks for flagging this. Which part should we double-check?")
        elif "?" in s or "؟" in s or has(s,"چرا چطور کی کدام how what why"):
            cat="question"; msg=f("سؤال خوبیه. اگه یه مثال هم بدی، دقیق‌تر می‌تونیم بررسیش کنیم.","Good question. Could you share a specific example?")
        else:
            cat="other"; msg=f("ممنون که وقت گذاشتی و نظرت رو گفتی.","Thanks for taking the time to share this.")
        out.append(dict(text=s,category=cat,draft=msg))
    return out

def audit(p,context):
    f=lambda a,b:tr(p["lang"],a,b)
    items=context["groups"]["all"]["items"] if context else []
    from .base import publication
    recent=sorted(items,key=lambda v:publication(v.get("published"),p["zone"]) or -1,reverse=True)[:10]
    no_image=f("متن تصویر وارد نشده","No thumbnail text to check")
    reviews=[dict(item=i["title"],issues=[x for x in package(i["title"],"",p["lang"])["issues"] if x!=no_image]) for i in recent]
    repeated=[]
    for i,x in enumerate(recent):
        near=similar(x["title"],[v["title"] for v in recent[:i]])
        if near: repeated.append([x["title"],near[0]["title"]])
    watch=[r for r in reviews if r["issues"]]
    groups=(context or {}).get("groups",{})
    if not items:
        goal=f("اولین جدول ویدیوها را برای یک بازه کامل وارد کن.","Import the video table for one complete reporting period.")
    elif "unknown" in groups:
        goal=f("نوع ویدیوها را مشخص کن تا شورت و درس بلند مخلوط نشوند.","Label formats to separate Shorts from long uploads.")
    elif repeated:
        goal=f("دو عنوان مشابه را از نظر قولی که به بیننده می‌دهند مقایسه کن.","Compare the viewer promises of the two similar titles.")
    elif watch:
        goal=f("خوانایی عنوان روی موبایل را بررسی کن.","Check title readability on mobile.")
    else:
        goal=next((v["advice"][0] for k,v in groups.items() if k!="all"),"")
    return dict(priority=goal,title_reviews=watch,similar=repeated,sample_size=len(recent),
                limits=f("فقط عنوان و آمار ورودی بررسی شده است. تصویر و ثانیه‌های اول جدا بررسی شوند.",
                         "Based on supplied titles and metrics. Review artwork and openings separately."))

def daily(p,when,context=None,peers=None):
    """Match fresh ideas to past subscriber yield and relevant public outliers."""
    when=date.fromisoformat(when)
    existing=known(p)
    candidates=[]
    evidence=[]
    for fmt in ("long","short"):
        group=(context or {}).get("groups",{}).get(fmt,{})
        vs=[v for v in group.get("items",[]) if v.get("per1k") is not None and v["views"]>=100]
        if len(vs)>=2:
            high=max(vs,key=lambda i:i["per1k"])
            if high["per1k"]>0:
                evidence.append((high["title"],fmt,"per1k",high["per1k"]))
    for v in (peers or {}).get("outliers",[]):
        if v["format"] in ("long","short"):
            evidence.append((v["title"],v["format"],"multiple",v["multiple"]))
    for t in p["topics"]:
        if similar(t,existing): continue
        overlap=lambda v:len(set(tokens(t))&set(tokens(v[0])))
        top=max(evidence,key=overlap,default=None)
        score=overlap(top) if top else 0
        candidates.append(dict(topic=t,score=score,signal=top if score else None))
    if not candidates: return None
    best=max(i["score"] for i in candidates)
    tied=[i for i in candidates if i["score"]==best]
    selected=tied[when.toordinal()%len(tied)]
    return dict(date=str(when),topic=selected["topic"],evidence=selected["signal"],
                unverified_age=bool((peers or {}).get("undated") and selected["signal"] and selected["signal"][2]=="multiple"))

def plan(p,ideas,start,hours=8,context=None,allow_repeat=False):
    f=lambda a,b:tr(p["lang"],a,b)
    anchor=date.fromisoformat(start)
    remaining=float(hours)
    if not 0<remaining<=168: raise ValueError("Budget must be 0–168 hours")
    archive=known(p)
    topics=[t.strip() for t in ideas.splitlines() if t.strip()] or p["topics"]
    use,skip=[],[]
    for t in topics:
        near=similar(t,use if allow_repeat else archive+use)
        if near: skip.append(dict(topic=t,match=near[0]["title"]))
        else: use.append(t)
    slots=[]
    for n in range(7):
        fmt="long" if n in (0,3) and remaining>=4 else "short"
        cost=4 if fmt=="long" else 1
        if remaining<cost or not use: break
        day=anchor+timedelta(days=n)
        weekday=(WEEK if p["lang"]=="fa" else DAYS)[day.weekday()]
        group=(context or {}).get("groups",{}).get(fmt,{})
        times=[s for s in group.get("timing",[]) if s["day"]==weekday]
        hour=f'{times[0]["hour"]:02d}:00' if times else None
        slots.append(dict(date=str(day),day=weekday,format=fmt,hours=cost,topic=use.pop(0),time=hour))
        remaining-=cost
    return dict(slots=slots,skipped=skip,zone=p["zone"],remaining=remaining,unused=use,
                note=f("برآورد تولید، چهار ساعت برای درس و یک ساعت برای شورت. زمان خالی یعنی داده کافی نیست.",
                       "Allow four hours per lesson and one per Short. A blank time means insufficient data."))
