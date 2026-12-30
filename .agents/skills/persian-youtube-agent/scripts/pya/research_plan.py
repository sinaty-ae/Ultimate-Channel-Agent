"""Identify under-represented formats and propose public searches, offline only."""
from collections import Counter
import re
from . import pathways,performance,rivals


def usable(v):
    return not v.get("tentative") and v.get("band")!="early" and v.get("n",0)>=performance.MIN_PEERS and v.get("ratio") is not None


def group(rows,fmt):
    videos=[v for v in rows if v["format"]==fmt]
    measured=[v for v in videos if usable(v)]
    gaps=Counter()
    for v in videos:
        if usable(v):continue
        reason=("early" if v.get("band")=="early" else "value" if v.get("value") is None
                else "thin" if v.get("n",0)<performance.MIN_PEERS else "baseline")
        gaps[reason]+=1
    return dict(videos=len(videos),measured=len(measured),channels=len({v["cid"] for v in videos}),
                comparableChannels=len({v["cid"] for v in measured}),gaps=dict(gaps))


def terms(topic,lang,fmt,poker):
    if lang not in ("fa","en") or not pathways.safe_title(topic) or len(topic)>60:return []
    subject=pathways.norm(topic)
    if not subject or ("@" in topic or "#" in topic or "://" in topic):return []
    if lang=="fa" and not re.search(r"[آ-ی]",subject):return []
    if lang=="en" and not re.search(r"[a-z]",subject,re.I):return []
    if poker:
        if lang=="fa" and "پوکر" not in subject:subject+=" در پوکر"
        elif lang=="en" and "poker" not in subject:subject="poker "+subject
    if lang=="fa":
        forms=("آموزش کامل {}","بررسی {} با مثال","درس {} فارسی") if fmt=="long" else ("نکته کوتاه {}","{} در یک دقیقه","آموزش سریع {}")
    else:
        forms=("{} full tutorial","{} worked examples","{} complete lesson") if fmt=="long" else ("{} quick tips","{} in one minute","{} shorts")
    return [s for q in forms if len(s:=q.format(subject))<=90 and pathways.safe_title(s)]


def build(p,ideas,peers,ctx,history):
    # Only public topic labels from direct examples. Never use draft text, comments or notes.
    rows=list({v["id"]:v for v in peers if v.get("cid") and v["cid"]!=p["channel_id"] and not v.get("own")}.values())
    allowed={v["id"] for v in rows}
    previous={pathways.norm(s["term"]) for log in history for s in pathways.past_steps(log)
              if s.get("lang")==p["lang"] and s.get("term")}
    groups={k:group(rows,k) for k in ("long","short")}
    for fmt,bucket in groups.items():
        candidates=[]
        for i,x in enumerate(ideas):
            label,origin=ctx["vocab"].get(x["key"],("",""))
            if origin not in ("dictionary","phrase") or not label:continue
            sources=[v for v in x["evidence"]["examples"] if v["id"] in allowed and v["match"]!="context"]
            if not sources:continue
            sample=[v for v in sources if v["format"]==fmt]
            measured={v["cid"] for v in sample if v["reason"]=="ok"}
            if len(measured)>=2:continue
            proposals=terms(label,p["lang"],fmt,ctx["poker"])
            if not proposals:continue
            reason=("one" if measured else "thin" if sample else "absent")
            n=len({v["cid"] for v in sources})
            candidates.append(((bool(measured),not sample,-n,i),dict(key=x["key"],topic=label,
                reason=reason,samples=len(sample),comparable=len(measured),sources=n,language=p["lang"],
                references=[v["id"] for v in sources][:3]),proposals))
        chosen=[]
        seen=set(previous)
        covered=set()
        repeated=0
        for _,item,options in sorted(candidates,key=lambda row:row[0]):
            term=next((q for q in options if pathways.norm(q) not in seen),None)
            if not term:
                repeated+=1
                continue
            seen.add(pathways.norm(term))
            chosen.append(dict(item,term=term))
        # Prefer diversity among the first three suggestions when several topics share a single reference.
        output=[]
        for candidate in chosen:
            if set(candidate["references"])<=covered:continue
            output.append(candidate)
            covered.update(candidate["references"])
            if len(output)==3:break
        output.extend(x for x in chosen if x not in output and len(output)<3)
        bucket.update(suggestions=output,skipped=repeated)
    return dict(groups=groups,unknown=sum(x["format"] not in groups for x in rows),total=len(rows),
                recent=len(previous),language=p["lang"])


def report(p,ideas,peers,ctx):
    h=rivals.state(p).get("radar_history",[]) if p.get("channel_id") and p["slug"]!="demo" else []
    return build(p,ideas,peers,ctx,h)
