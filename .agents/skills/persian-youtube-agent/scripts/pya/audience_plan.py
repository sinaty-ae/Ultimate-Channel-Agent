"""Private, read-only outline suggestions from the channel's own viewer questions."""
from . import base,catalog,creator_brief,decisions,learning,lesson_briefs,metrics,rivals,strategy

KINDS=("request","question","difficulty")


def stamp(seconds):
    m,s=divmod(int(seconds),60)
    return (f"{m//60:02}:" if m>=60 else "")+f"{m%60:02}:{s:02}"


def project(p,ctx,cards):
    counts=ctx["needs"].get("ownDirect",{})
    out=dict(count=sum(counts.get(k,0) for k in KINDS),continued=counts.get("continuation",0),
             unassigned=counts.get("unmapped",0),multiple=counts.get("multiple",0),uncurated=0,items=[])
    if not out["count"]:return out
    lessons={}
    for v in ctx["videos"]:
        if not v["own"] or v["cid"]!=p["channel_id"] or v["format"]=="post":continue
        i=v["id"]
        row=ctx["cached"].get(i,{})
        if row and (row.get("unavailable") or row.get("cid")!=v["cid"]):continue
        record=ctx["imports"]["items"].get(i,{})
        if record.get("cid")!=v["cid"]:record={}
        lessons[i]=learning.proof(v,ctx["detail"][i],record,ctx["vocab"],
                                  ctx["book"]["media"].get(i,{}).get("transcript"))
    fa=p["lang"]=="fa"
    for t in learning.demand(ctx,list(lessons.values())):
        # Never forward a free-form question, ID derived from it, or comment quote.
        if not t["own"] or not t["known"] or t["key"] not in ctx["vocab"]:continue
        label,origin=ctx["vocab"][t["key"]]
        if origin not in ("profile","dictionary") or not base.key(label) or len(label)>100 or any(
                x in label for x in "\x00\n\r"):
            out["uncurated"]+=1
            continue
        related=None
        lesson=lessons.get(t["related"])
        seed=creator_brief.outline(p,dict(topic=label,format="long",mode="lesson"))
        short=creator_brief.outline(p,dict(topic=label,format="short",mode="lesson"))
        if fa and ctx.get("poker") and origin=="dictionary" and t["key"] in lesson_briefs.LESSONS:
            sample=dict(key=t["key"],topic=label,pack=[dict(format=fmt) for fmt in
                         ("long","short","short","short","post")])
            lesson_briefs.apply(sample)
            seed.update({k:sample[k] for k in ("title","titleB","thumb","thumbB","hook","notes")})
            example=sample["pack"][1]
            short.update({k:example[k] for k in ("title","hook","script","notes") if k in example},
                         thumb=sample["thumb"])
        if lesson:
            proof=next(q for q in lesson["topics"] if q["key"]==t["key"])
            at=stamp(proof["at"]) if isinstance(proof["at"],(int,float)) and proof["at"]>=0 else None
            related=dict(id=lesson["id"],title=lesson["title"],format=lesson["format"],
                         season=lesson["season"],episode=lesson["episode"],at=at)
            seed["sources"]=" · ".join(filter(None,[lesson["title"],lesson["id"],at]))
            short["sources"]=seed["sources"]
            reminder=("اول درس قبلی را مرور کن. برای تمرین دوم یک شرط مثال را عوض کن." if fa else
                           "Review the earlier lesson. Change one condition for the follow-up exercise.")
            for draft in (seed,short):draft["notes"]=reminder+"\n"+draft["notes"]
        duplicates=sum(c["stage"] not in ("archived","linked") and base.key(label) in
                       (base.key(c.get("topic")),base.key(c["title"])) for c in cards)
        out["items"].append(dict(name=label,counts={k:t["ownTypes"].get(k,0) for k in KINDS},
                            count=t["own"],related=related,duplicates=duplicates,
                            long=dict(seed,topic=label,format="long"),short=dict(short,topic=label,format="short")))
    out["items"].sort(key=lambda x:(-x["count"],-x["counts"]["difficulty"],base.key(x["name"])))
    return out


@base.text_analysis
def review(p,d,cards):
    if d.get("channel_id")!=p.get("channel_id"):raise ValueError("کانال تغییر کرده است. / Channel changed.")
    if not p.get("channel_id") or p["slug"]=="demo":
        return project(p,{"needs":{}},[])
    ctx={"book":decisions.book(p)}
    # The channel's labels must not depend on terms mined from other creators.
    profile=base.get_profile(p["slug"])
    if profile["channel_id"]!=p["channel_id"]:raise ValueError("Channel changed")
    state=rivals.state(profile)
    records=metrics.history(profile)
    library=catalog.build(profile,records,state)["items"]
    poker=strategy.poker_domain(profile,state,library)
    ctx.update(decisions.prepare(profile,records,state,library,[],[],poker,p["lang"],ctx))
    return project(p,ctx,cards)
