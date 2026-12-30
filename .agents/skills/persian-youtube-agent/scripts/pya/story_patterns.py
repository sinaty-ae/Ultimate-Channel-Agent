"""Use a single report for performance and the channel's timecoded archive for style."""
import re
from statistics import median
from . import base,metrics,retention_lab,report_sources,story_memory as memory,speech_review as speech

def curve(p,w,r,lines):
    if (not p.get("slug") or not p.get("channel_id") or w.get("channel_id")!=p["channel_id"]
            or not re.fullmatch(r"[a-zA-Z0-9_-]{11}",r["id"])):return None
    key=f"curve-{r['id']}-{w['start']}-{w['end']}.json"
    try:
        path=base.profile_dir(p["slug"])/"imports"/key
        if not path.is_file() or path.resolve()!=path or path.stat().st_size>1_000_000:return None
        raw=base.read(path)
        if (not isinstance(raw,dict) or raw.get("video")!=r["id"] or not speech.duration(r)
                or any(raw.get(k)!=w[k] for k in ("start","end"))
                or raw.get("channel_id",p["channel_id"])!=p["channel_id"]
                or sum(x.get("id")==r["id"] for x in w["items"])!=1):return None
        # A legacy export has no channel field. Its exact ID and dates must also
        # appear in a report saved for this channel.
        legacy="channel_id" not in raw
        if legacy and not any(x.get("channel_id")==p["channel_id"] and
                metrics.window_key(x)==metrics.window_key(w) and
                sum(y.get("id")==r["id"] for y in x["items"])==1 for x in metrics.history(p)):return None
        view=retention_lab.evaluate(raw,[])
        if abs(view["duration"]-speech.duration(r))>2:return None
        drop=view["drop"]
        info=dict(count=len(view["points"]),over=view["over"],legacy=legacy,drop=None,
                  samples=[view["points"][x["index"]] for x in view["stops"] if x["key"]!="question"])
        if drop:
            first,last=drop["first"],drop["last"]
            cues=[t for a,t in lines if type(a) in (float,int) and first<=a<=last]
            info["drop"]=dict(start=first,end=last,pp=drop["pp"],text=" ".join(cues)[:260],
                               before=view["points"][drop["left"]][1],after=view["points"][drop["right"]][1])
        return info
    except (ValueError,TypeError,OSError,KeyError,IndexError,RuntimeError,OverflowError):return None

def describe(p,w,row,record):
    lines=record["lines"]
    timed=[(a,b) for a,b in lines if type(a) in (int,float) and a>=0]
    intro=" ".join(line for a,line in timed if a<10)[:320]
    tail=" ".join(line for _,line in lines[-3:])[-200:]
    example=next((round(a,2) for a,line in timed if speech._EXAMPLE.search(base.norm(line))),None)
    seconds=speech.duration(row)
    wc=sum(len(base.words(line)) for a,line in lines)
    covered=seconds and timed and timed[0][0]<10 and timed[-1][0]>=seconds*.85
    return dict(title=row["title"],origin=record["origin"],published=(row.get("published") or "")[:10],
                seconds=seconds,views=report_sources.number(row,"views"),avg=report_sources.number(row,"avg_pct"),
                intro=intro,outro=tail,example=example,
                question=bool(speech._QUESTION.search(base.norm(intro))) if intro else None,
                exercise=bool(speech._EXERCISE.search(base.norm(tail))) if tail else None,
                rate=round(60*wc/seconds) if covered else None,curve=curve(p,w,row,lines))

def compare(p,w,records,fmt):
    t=lambda fa,en:base.tr(p["lang"],fa,en)
    if fmt not in ("short","long"):raise ValueError("Select one format")
    valid={x["id"] for x in speech.videos(w) if x["format"]==fmt}
    rows=[describe(p,w,r,records[r["id"]]) for r in (w or {}).get("items",[])
          if r.get("id") in valid and r.get("id") in records]
    rows.sort(key=lambda r:-(r["views"] if r["views"] is not None else -1))
    timed=[r for r in rows if r["intro"]]
    rates=[r["rate"] for r in timed if r["rate"]]
    style=dict(openings=len(timed),questions=sum(bool(r["question"]) for r in timed),
               exercises=sum(bool(r["exercise"]) for r in timed),rates=len(rates),
               wpm=round(median(rates)) if rates else None)
    pairs=[]
    # Require both measures to move together. Do not rank missing, tiny or post-period samples as failures.
    pool=[i for i,r in enumerate(rows) if r["intro"] and r["seconds"] and r["avg"] is not None and
          r["views"] is not None and r["views"]>=30 and r["published"] and r["published"]<=w["end"]]
    for i in pool:
        a=rows[i]
        for j in pool:
            b=rows[j]
            if a["views"]<=b["views"] or a["avg"]<=b["avg"]:continue
            if max(a["seconds"],b["seconds"])>min(a["seconds"],b["seconds"])*1.25:continue
            pairs.append((i,j))
    # Lead with the most viewed eligible upload. Prefer the larger retention contrast for that upload.
    pair=min(pairs,key=lambda x:(x[0],rows[x[1]]["avg"],-x[1]),default=None)
    summary=t("جفت قابل مقایسه با برتری هم‌زمان در هر دو شاخص نداریم.","No comparable pair leads on both measures.")
    test=t("برای ارزیابی، یک شروع تازه را در ویدیوهای هم‌موضوع و هم‌سن بسنج.","Test a new opening with similar topics at equal ages.")
    if pair:
        a,b=[rows[i] for i in pair]
        delta=round(a["avg"]-b["avg"],2)
        diff=a["views"]-b["views"]
        summary=t(f"نمونهٔ اول {diff:,} بازدید بیشتر دارد. میانگین درصد مشاهدهٔ آن {delta:g} واحد درصد بالاتر است.",
                  f"The first upload has {diff:,} more views and {delta:g} percentage points higher average viewed.")
        if a["question"]!=b["question"]:
            test=t("یک موضوع را با سؤال مستقیم و با روایت خبری شروع کن. تصویر و مدت را ثابت بگیر و ماندگاری ثانیهٔ پانزدهم را در سن یکسان بسنج.",
                   "Test a question against a statement. Hold visuals and duration fixed and compare 15-second retention at equal ages.")
        elif a["example"]!=b["example"] and any(x["example"] is not None for x in (a,b)):
            test=t("همان مثال را یک بار در شروع و یک بار بعد از توضیح بیاور. ماندگاری ثانیهٔ پانزدهم را در سن یکسان بسنج.",
                   "Move the same example before or after the explanation. Compare 15-second retention at equal ages.")
        else:
            test=t("موضوع، تصویر و مدت را ثابت بگیر. یک شروع با دوراهی و یک شروع با نتیجه بساز و ماندگاری ثانیهٔ پانزدهم را در سن یکسان بسنج.",
                   "Try a dilemma versus the outcome first. Hold topic, visuals and duration fixed and compare 15-second retention at equal ages.")
    return dict(format=fmt,rows=rows,style=style,eligible=len(pool),curves=sum(bool(r["curve"]) for r in rows),
                pair=pair,summary=summary,test=test,start=w["start"] if w else "",end=w["end"] if w else "",
                source=w["source"] if w else "")

def prepare(p,w,rec,d,fmt):
    state=memory.read(p)
    records=memory.catalog(p,w,state)
    entries=memory.index(p,rec,state,records)
    comparison=compare(p,w,records,fmt)
    output=dict(uploads=len(records),captions=sum(bool(x["lines"]) for x in records.values()),
                matches=memory.search(entries,d.get("topic","")),comparison=comparison,
                memory=memory.summary(p,state))
    return output,entries

def brief(p,w,rec,fmt):
    t=lambda fa,en:base.tr(p["lang"],fa,en)
    report,entries=prepare(p,w,rec,{},fmt)
    cmp=report["comparison"]
    style=cmp["style"]
    pair=cmp["pair"]
    notes=[t(f'حافظهٔ محتوا · {report["captions"]} متن از {report["uploads"]} ویدیو در آرشیو',
             f'Channel memory · {report["captions"]} transcripts across {report["uploads"]} uploads'),
           t(f'در این قالب، از {style["openings"]} شروع زمان‌دار، {style["questions"]} مورد نشانهٔ پرسش داشت. نمودارهای معتبر این بازه · {cmp["curves"]}',
             f'{style["questions"]} of {style["openings"]} timed openings have a question cue. Matched curves · {cmp["curves"]}')]
    if pair:
        notes.extend([r["title"]+" · "+str(r["views"])+" · "+str(round(r["avg"],2))+"%" for r in (cmp["rows"][i] for i in pair)])
    notes.extend([cmp["summary"],cmp["test"],t("اختلاف روز انتشار و موضوع می‌تواند مهم باشد. این مقایسه علت را نشان نمی‌دهد.",
                                                "Publication dates and topics can differ. This is a descriptive comparison.")])
    def redact(value):
        return re.sub(r"\d+|https?://\S+","…",value)[:145]
    best=[cmp["rows"][pair[0]]] if pair else [r for r in cmp["rows"] if r["intro"]][:1]
    ctx=dict(opening=redact(best[0]["intro"]) if best else "",closing=redact(best[0]["outro"]) if best else "",
             experiment=cmp["test"],avoid_topics=[redact(t) for t in report["memory"]["topics"][-6:]],
             avoid_titles=[redact(r["title"]) for r in cmp["rows"][:10]])
    if pair:ctx["other_opening"]=redact(cmp["rows"][pair[1]]["intro"])
    if best and best[0]["curve"] and best[0]["curve"]["drop"]:
        drop=best[0]["curve"]["drop"]
        if drop["text"]:ctx["review_passage"]=redact(drop["text"])
        notes.append(t(f'افت هم‌زمان در نمونهٔ اول از ثانیهٔ {drop["start"]:g} تا {drop["end"]:g} · {abs(drop["pp"]):g} واحد درصد',
                       f'Concurrent decline in first sample from {drop["start"]:g} to {drop["end"]:g}s · {abs(drop["pp"]):g} pp'))
    return ctx,entries,"\n".join(notes)

def duplicates(draft,entries):
    """Reject literal reuse before display. Related topics remain reviewable."""
    seen=[]
    for item in draft["ideas"]:
        value=item["topic"]
        if memory.search(entries,value,True) or memory.search(seen,value,True):return True
        seen.append((base.key(value),memory.tokens(value),dict(video=None,title=value,quote=value)))
    for k in ("title","hook"):
        if memory.search(entries,draft[k],True):return True
    # Block substantial verbatim reuse spanning cue boundaries.
    words=base.words(draft["script"])
    fragments={" ".join(words[i:i+12]) for i in range(len(words)-11)}
    if not fragments:return False
    last=None
    carry=[]
    for _,_,meta in entries:
        if meta["kind"]!="speech":continue
        if meta["video"]!=last:carry=[]
        last=meta["video"]
        if meta.get("joined"):continue
        run=carry+base.words(meta["quote"])
        if any(" ".join(run[i:i+12]) in fragments for i in range(len(run)-11)):return True
        carry=run[-11:]
    return False
