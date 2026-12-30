"""A reversible, descriptive re-ordering for the production board only."""
from statistics import median
from . import base,revisions


def usable(video):
    mark=video.get("mark") or {}
    return (video.get("direct") and video.get("inTitle") and mark.get("ratio") is not None
            and not (video.get("reference") or {}).get("sensitive"))


def alternative(x,fmt,rows,fa):
    # Each format has a separate baseline. Don't cherry-pick the best upload.
    middle=median(v["mark"]["ratio"] for v in rows)
    exemplar=min(rows,key=lambda v:(abs(v["mark"]["ratio"]-middle),v["id"]))
    question="?" in exemplar["title"] or "؟" in exemplar["title"]
    repeat=middle>1
    style="question" if question==repeat else "exercise"
    # If two examples point in opposite directions, don't assign a winning style.
    if min(v["mark"]["ratio"] for v in rows)<=1<=max(v["mark"]["ratio"] for v in rows):return None
    i=0 if fmt=="long" else 1
    piece=x["pack"][i]
    topic=x["topic"].strip().rstrip("؟?.!")
    test=x["pack"][2 if i==0 else i]["title"].strip()
    # A generated opening should introduce the exercise instead of reading its title twice.
    if style=="question":
        title=(test if test.endswith(("؟","?")) else
               (f"کجای {topic} ممکنه اشتباه کنیم؟" if fa else f"Where can {topic} go wrong?"))
        hook=(f"این بار قبل از اینکه جواب «{topic}» رو ببینی، پیش‌بینی خودت رو بنویس. آخر تمرین می‌تونی ببینی کدوم جزئیات نتیجه رو عوض کرده." if fa else
              f"Make a prediction about {topic} before you see the answer. Then check which detail changed the outcome.")
        if i:
            title=(f"{topic} در یک سؤال | " if fa else f"Quick quiz on {topic} | ")+title
        else:title=title+(" | "+topic)
    else:
        title=(f"تمرین کوتاه {topic}" if i else f"{topic} با سه مثال و یک تمرین") if fa else (
               f"One quick exercise in {topic}" if i else f"{topic} in three examples and a challenge")
        hook=(f"اول خودت امتحان کن. {test} بعد جوابمون رو با هم مقایسه می‌کنیم." if fa else
              f"Try this first. {test} Then compare your answer with mine.")
    if fa and x.get("editorial") and not i:
        hook={
            "counting outs":"اگه نه کارت برای رنگ و هشت کارت برای استریت داری، چرا جمع زدنشون ممکنه دو تا جواب اضافه بهت بده؟",
            "all in":"وقتی سه نفر با سه استک متفاوت آل‌این می‌شن، حتی بهترین دست هم ممکنه نتونه همهٔ چیپ‌ها رو برداره. کدوم چیپ‌ها از دسترسش خارجن؟",
            "bluffing":"فرض کن فقط خال کارت آخر رو عوض کنیم. کدوم دست حریف که تا یک لحظه قبل می‌تونست بلوف باشه، حالا برای ارزش شرط می‌بنده؟",
            "flop decisions":"سه عدد روی میز ثابت می‌مونن. فقط خال یک کارت رو عوض می‌کنیم. چرا حالا برای رنگ به دو کارت دیگه نیاز داری؟"
        }.get(x["key"],hook)
    if not 0<len(title)<=100 or base.key(title) in {base.key(v["title"]) for v in rows} or base.key(title)==base.key(piece["title"]):
        return None
    suggestion=dict(index=i,title=title,hook=hook,style=style,above=repeat,total=len(rows),
                    sample=exemplar["title"],mark=exemplar["mark"],id=exemplar["id"])
    suggestion["proof"]=revisions.fingerprint(suggestion)
    return suggestion


def rank(p,ideas,histories,cards):
    active=[c for c in cards if c["stage"] not in ("archived","linked")]
    keys={(c.get("origin") or {}).get("key") for c in active}
    topics={base.key(c.get("topic") or c["title"]) for c in active}
    results={}
    for x in ideas:
        key=x["key"]
        evidence=x.get("evidence") or {}
        busy=key in keys or base.key(x["topic"]) in topics
        entries=histories.get(key,{}).get("videos",[])
        usable_rows=[v for v in entries if usable(v)]
        angles={}
        for fmt in ("long","short"):
            group=[v for v in usable_rows if v["format"]==fmt]
            if group:
                suggestion=alternative(x,fmt,group,p["lang"]=="fa")
                if suggestion:angles[fmt]=suggestion
        # The original opportunity already includes a repetition adjustment.
        # Count independent observations, never a sum of first-day view counts.
        parts=dict(base=x["opportunity"],peers=min(evidence.get("channels",0),3)*3 if evidence.get("measured") else 0,
                   own=min(2,len({v["id"] for v in usable_rows}))*4,
                   requests=min(2,evidence.get("requests",0))*3,queue=-25 if busy else 0)
        results[key]=dict(parts=parts,score=sum(parts.values()),angles=angles)
    return results
