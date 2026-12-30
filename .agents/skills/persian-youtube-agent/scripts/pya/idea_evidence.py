"""Local explanations for production ideas. Do not change the stored strategy or forecast."""
from collections import Counter
from statistics import median
import math
from . import catalog

FACTORS=("peers","channel","course","audience")


def positive_number(v):
    return type(v) in (float,int) and math.isfinite(v) and v>=0


def alternate(key,target,peers,details):
    """What remains if same-topic peers and very different exposure times are removed?"""
    values=[]
    close=[]
    related=0
    def age(v):
        if not positive_number(v.get("at")) or not positive_number(v.get("published")):return None
        dt=v["at"]-v["published"]
        return dt if dt>=86400 else None
    target_age=age(target)
    for vid,v in peers.items():
        if (vid==target["id"] or vid!=v.get("id") or not catalog.VID.fullmatch(vid) or v.get("own") or
                v.get("tentative") or any(v.get(k)!=target.get(k) for k in ("cid","format","band","metric")) or
                not positive_number(v.get("value"))):continue
        info=details.get(vid,{})
        if any(key in v.get(k,[]) for k in ("topics","direct","deep")) or any(
                key in info.get(k,[]) for k in ("title","explained","deep")):
            related+=1
            continue
        values.append(v["value"])
        dt=age(v)
        if target_age and dt and abs(dt-target_age)<=target_age*.25:
            close.append(v["value"])
    def group(group_values):
        med=median(group_values) if len(group_values)>=3 else None
        return dict(n=len(group_values),median=med,ratio=round(target["value"]/med,3) if med else None)
    others=group(values)
    narrow=group(close)
    sides={(target["value"]>mid)-(target["value"]<mid)
           for mid in (target["baseline"],others["median"],narrow["median"]) if mid}
    return dict(other=others,near=narrow,removed=related,sensitive=len(sides)>1,
                age=round(target_age/86400,1) if target_age else None)


def explain(item, report, ctx, peers):
    key=item["key"]
    examples=[]
    for vid in dict.fromkeys(item["videos"]):
        v=peers.get(vid)
        if not v or not catalog.VID.fullmatch(vid) or v.get("own") or not v.get("cid") or v["cid"]==ctx["profile"].get("channel_id"):
            continue
        description=ctx.get("detail",{}).get(vid,{})
        match=("title" if key in description.get("title",[]) else
               "explained" if key in description.get("explained",[]) else
               "direct" if key in v.get("direct",[]) else "context")
        ratio=v.get("ratio")
        if v.get("tentative") or v.get("format") not in ("short","long"):
            reason="format"
        elif v.get("band")=="early":
            reason="early"
        elif (v.get("n") or 0)<3:
            reason="small"
        elif not positive_number(ratio) or not positive_number(v.get("baseline")) or not v["baseline"]:
            reason="missing"
        else:
            reason="ok"
        examples.append(dict(id=vid,cid=v["cid"],channel=v["channel"],title=v["title"],at=v.get("at"),
            format=v.get("format"),band=v.get("band"),match=match,reason=reason,
            ratio=ratio if reason=="ok" else None,n=v.get("n",0),views=v.get("value"),baseline=v.get("baseline")))
    examples.sort(key=lambda v:(v["match"]=="context",v["reason"]!="ok",-(v["ratio"] or 0),v["id"]))
    direct=[v for v in examples if v["match"]!="context"]
    comparable=[v for v in direct if v["reason"]=="ok"]
    for v in comparable:
        if positive_number(v.get("views")):
            v["reference"]=alternate(key,peers[v["id"]],peers,ctx.get("detail",{}))
    counts=Counter(x["cid"] for x in comparable)
    formats=Counter(x["format"] for x in comparable)
    # Count each channel once for sensitivity. A format or topic match is not a success.
    dependent=len(comparable)-max(counts.values(),default=0)
    channel_strength=[median(v["ratio"] for v in comparable if v["cid"]==cid) for cid in counts]
    level=("several" if dependent else "one" if comparable else "unmeasured" if direct
           else "context" if examples else "local")
    proof=dict(level=level,examples=examples,direct=len(direct),measured=len(comparable),
               channels=len(counts),withoutLargest=dependent,above=sum(x>1 for x in channel_strength),
               formats=dict(formats),requests=item.get("audience",0),own=item.get("ownIndex"),
               related=bool(item.get("related")),repeat=item["repeat"],penalty=item["penalty"],
               bias=report["model"].get("bias",0),coverage=item.get("coverage"),
               factors=[dict(key=k,value=x,enabled=w>0) for k,x,w in zip(FACTORS,item["facts"],item["weights"])],
               prior=item.get("prior",[])[:4],bridge=item.get("bridge"),observed=report.get("observed"))
    return proof


def brief(detail):
    # Bounded audit information for the board. No copied transcripts or comments.
    return dict({k:detail[k] for k in ("level","direct","measured","channels","formats","withoutLargest",
                "above","observed","penalty","bias","factors","requests","repeat","coverage")},
                references=[x["id"] for x in detail["examples"]][:20])


def breakdown(ideas):
    rows=[x["evidence"] for x in ideas if x.get("evidence")]
    samples=[v for r in rows for v in r.get("examples",[]) if v.get("reference")]
    sensitive=sum(any(v.get("reference",{}).get("sensitive") for v in r.get("examples",[])) for r in rows)
    return dict(peerClips=len({v["id"] for v in samples}),peerChannels=len({v["cid"] for v in samples}),
                peerMatches=len(samples),sensitive=sensitive,total=len(rows),direct=sum(r["direct"]>0 for r in rows),
                measured=sum(r["measured"]>0 for r in rows),several=sum(r["channels"]>=2 for r in rows),
                long=sum(r["formats"].get("long",0)>0 for r in rows),
                short=sum(r["formats"].get("short",0)>0 for r in rows))
