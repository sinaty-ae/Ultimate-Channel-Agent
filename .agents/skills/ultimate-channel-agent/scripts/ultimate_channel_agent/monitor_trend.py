"""Descriptive comparisons on common IDs. This module never triggers a refresh."""
from collections import Counter


def direction(before,after,length,duration):
    # Small timing differences between runs should not manufacture movement.
    expected=before*duration/length
    if abs(after-expected)<max(.5,.05*max(expected,after)):return "level"
    return "up" if after>expected else "down"


def change_readings(runs,valid,report):
    items=report["items"]
    pos=sum(max(0,x["delta"]) for x in items)
    neg=sum(min(0,x["delta"]) for x in items)
    total=report["viewsDelta"]
    pair=report["views"]
    relation=("unknown" if total is None or pair is None else "equal" if total==pair
              else "flat" if total==0 and pair>0 else "different")
    report.update(positive=pos,negative=neg,relation=relation,
        increased=sum(x["delta"]>0 for x in items),decreased=sum(x["delta"]<0 for x in items))
    for item in items:
        item["share"]=round(100*item["delta"]/pos,1) if item["delta"]>0 and pos else None
    if report["state"]!="ok":return dict(state="partial")
    duration=report["duration"]
    if duration<600:return dict(state="short")
    window = report.get("span") or report.get("custom")
    if not window and duration>21600:return dict(state="gap")
    start=report["start"]
    previous=[v for v in valid if v["at"]<start]
    if not previous:return dict(state="history")
    target=start-duration
    prior=min(previous,key=lambda x:abs(x["at"]-target))
    length=start-prior["at"]
    if abs(length-duration)>min(3600,duration*.15) or length<600:return dict(state="length")
    series=[x for x in valid if x["at"]>=prior["at"]]
    if any(prior["at"]<x["at"]<=report["end"] and x.get("errors",{}).get("releases") for x in runs):
        return dict(state="failed")
    if window and any(y["at"]-x["at"]>max(3600,duration*.55) for x,y in zip(series,series[1:])):
        return dict(state="gap")
    left=series[0]["points"]
    # A stable cohort excludes videos missing at any intermediate run and any downward revision.
    cohort=set(left)
    revised=set()
    for x,y in zip(series,series[1:]):
        cohort.intersection_update(y["points"])
        revised.update(k for k in cohort if y["points"][k]<x["points"][k])
    revised.intersection_update(cohort)
    cohort-=revised
    if not cohort:return dict(state="missing",revised=len(revised))
    total_before=total_after=0
    changes=Counter()
    for item in items:
        if item["id"] not in cohort:continue
        before=item["before"]-left[item["id"]]
        after=item["delta"]
        total_before+=before
        total_after+=after
        state=direction(before,after,length,duration)
        changes[state]+=1
        item["trend"]=dict(state=state,before=before,after=after,
            previousRate=round(3600*before/length,2),currentRate=round(3600*after/duration,2))
    return dict(state="ok",at=prior["at"],seconds=length,common=len(cohort),readings=len(series),
        revised=len(revised),excluded=report["matched"]-len(cohort),before=total_before,after=total_after,
        previousRate=round(3600*total_before/length,2),currentRate=round(3600*total_after/duration,2),
        changes=dict(changes),direction=direction(total_before,total_after,length,duration))
