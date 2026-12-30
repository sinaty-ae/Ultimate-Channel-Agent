"""Editorial preflight, packs, and observed release checkpoints. All processing is local."""
import re
from statistics import median
from . import base, editor, performance, metrics, catalog, evidence, copy_review


def chapters(s):
    body,_=copy_review.chapter_rows(s)
    return [x[0] for x in body] if body is not None else None


def required_fields(c,word_count=None):
    """Cheap, shared checks for the queue and the full project review."""
    result=dict(title=bool(base.words(c["title"])) and len(c["title"])<=100,
                summary=bool(c["description"]))
    if c["format"]!="post":
        result.update(hook=bool(c["hook"]),script=bool(base.words(c["script"])) if word_count is None else word_count>0)
    result["reviewed"]=bool(c["reviewed"])
    return result


def preflight(p,c,other):
    fa=p["lang"]=="fa"
    f=lambda a,b:a if fa else b
    title=c["title"]
    tags=list(dict.fromkeys(re.findall(r"[\w\u200c]+",c["tags"])))
    count=len(base.words(c["script"]))
    seconds=round(60*count/max(1,p.get("wpm") or 140))
    audit=copy_review.inspect(c,seconds)
    body=audit["chapters"]
    issues=[]
    def check(key,passed,label,required=False):
        issues.append(dict(key=key,ok=bool(passed),label=label,required=required))
    required=required_fields(c,count)
    check("title",required["title"],f("عنوان مشخص و حداکثر ۱۰۰ نویسه","Title up to 100 characters"),True)
    check("summary",required["summary"],f("توضیحات آماده است","Description ready"),True)
    if c["format"]!="post":
        check("hook",required["hook"],f("جملهٔ شروع","Opening line"),True)
        check("script",required["script"],f("متن روایت","Narration"),True)
        check("cover",1<=len(base.words(c["thumb"]))<=5,f("متن کوتاه روی تصویر","Short thumbnail copy"))
        check("cta",c["cta"],f("دعوت به قدم بعدی","Next step for viewers"))
        check("captions",c["captions"],f("بازبینی زیرنویس","Subtitles reviewed"))
        if c["format"]=="long" or c["chapters"]:
            check("chapters",body and (not audit["duration"] or body[-1]<audit["duration"]),f("زمان‌های صعودی از ۰ و در محدودهٔ روایت","Chapters from 0, increasing within narration"))
    check("source",c["sources"],f("یادداشت منابع یا مثال‌ها","Sources or worked examples"))
    check("reviewed",required["reviewed"],f("بازبینی نهایی محتوا","Final editorial review"),True)
    pairs=[]
    for title,thumb in [(c["title"],c["thumb"]),(c["titleB"],c["thumbB"])]:
        if not base.words(title):continue
        pack=editor.package(title,thumb,p["lang"])
        if c["format"]=="post":pack.update(issues=[],repeated=False)
        dupe=[x for x in editor.duplicates(p,title) if not c.get("video") or x["id"]!=c.get("video")]
        planned=editor.similar(title,[x["title"] for x in other if x["id"]!=c["id"] and x["stage"]!="archived"])
        pairs.append(dict(pack,duplicates=dupe,planned=planned[:3]))
    return dict(audit=audit,checks=issues,done=sum(x["ok"] for x in issues),required=[x["key"] for x in issues if x["required"] and not x["ok"]],
                words=count,seconds=seconds,chapters=body,pairs=pairs,tags=tags,
                hook=editor.hook(c["hook"]) if base.words(c["hook"]) else None)


def markdown(p,c,review):
    f=lambda a,b:a if p["lang"]=="fa" else b
    def safe(text):
        return re.sub(r"([\\\[\]<>*_#\x60!|])",r"\\\1",str(text).replace("\r","")).strip()
    lines=["# "+safe(c["title"]),"",f("برنامهٔ محلی","Local plan")+" · "+safe(p["name"])]
    if c.get("slot"):
        x=c["slot"]
        lines+=["",x["day"]+" · "+x["clock"]+" · "+x["zone"]]
    fields=[("hook","شروع","Opening"),("script","روایت","Narration"),("cta","دعوت","Call to action"),
            ("thumb","متن روی تصویر","Thumbnail copy"),("titleB","عنوان دوم","Alternative title"),
            ("thumbB","متن دوم تصویر","Alternative cover"),("description","توضیحات","Description"),
            ("chapters","فصل‌بندی","Chapters"),("tags","برچسب‌ها","Tags"),("sources","منابع","Sources"),("notes","یادداشت تولید","Production notes")]
    for k,fa,en in fields:
        if c[k]:lines+=["","## "+f(fa,en),"",safe(c[k])]
    lines+=["","## "+f("بازبینی","Checklist"),""]
    for x in review["checks"]:
        lines.append(("- [x] " if x["ok"] else "- [ ] ")+x["label"])
    return "\n".join(lines)+"\n"



def library(p):
    rows=[w for w in metrics.history(p) if w.get("channel_id")==p["channel_id"] and p["channel_id"]]
    library={x["id"]:dict(id=x["id"],title=x["title"],format=x["format"],published=0)
             for x in catalog.build(p,rows)["items"] if catalog.VID.fullmatch(x["id"])}
    from . import decisions,sources
    media=decisions.book(p)["media"]
    imports=sources.book(p)["items"]
    cache=evidence.book(p)["items"]
    for k,item in cache.items():
        if not (catalog.VID.fullmatch(k) and item.get("own") and item.get("cid")==p["channel_id"]):continue
        if item.get("unavailable") or item.get("live"):
            library.pop(k,None)
            continue
        row=library.setdefault(k,dict(id=k,format="unknown"))
        row.update(title=item["title"],published=item.get("published") or 0)
    for k,row in library.items():
        row["reason"]="record"
        if row["format"]!="unknown":continue
        # A duration alone never confirms Shorts. Ignore hashtag and title hints.
        scratch=dict(row)
        note=evidence.attach(scratch,p["channel_id"],True,cache,media.get(k,{}))
        note=sources.combine(scratch,p["channel_id"],note,imports.get(k))
        fmt,reason,_=decisions.classify(scratch,note,{})
        row.update(format=fmt,reason=reason)
    return rows,library


def results(p,cards,now):
    rows,items=library(p)
    points=performance.checkpoints(p,rows[0] if rows else {"items":[]},rows) if p["channel_id"] else {}
    from . import milestones
    timing=milestones.classify(items,points,now)
    output=[]
    for vid,v in items.items():
        facts=[]
        for h in performance.TARGETS:
            mark=points.get(vid,{}).get(str(h))
            if timing[vid][str(h)]["state"] not in ("near","exact"):continue
            peer=[x["views"] for k,entries in points.items() if k!=vid and k in items and
                  v["format"] in ("long","short") and items[k]["format"]==v["format"] and
                  timing[k][str(h)]["state"]==timing[vid][str(h)]["state"] and (x:=entries.get(str(h)))
                    and x["source"]==mark["source"]]
            typical=median(peer) if len(peer)>=3 else None
            facts.append(dict(hours=h,views=mark["views"],approx=bool(mark.get("approximate")),n=len(peer),
                          seconds=mark["seconds"],median=typical,source=mark["source"],
                          ratio=round(mark["views"]/typical,2) if typical else None))
        latest=None
        if rows:
            window=rows[0]
            match=[x for x in window["items"] if x["id"]==vid]
            if len(match)==1:
                x=match[0]
                latest=dict(start=window["start"],end=window["end"],source=window["source"],views=x.get("views"),
                            gains=x.get("gained"),per1k=performance.value(x,"per1k") if (x.get("views") or 0)>=100 else None)
        card=next((x for x in cards if x.get("video")==vid),None)
        output.append(dict(v,measures=facts,milestones=timing[vid],period=latest,card=card["id"] if card else None,
             prospect=bool(card and card["created"]<v["published"]<=now and vid not in card["known"])))
    return sorted(output,key=lambda v:(not v["card"],-v["published"],v["id"]))
