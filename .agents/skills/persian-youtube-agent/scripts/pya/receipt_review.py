"""Read-only projection of an existing monitor journal. Never rewrite a damaged source."""
import re
from . import base

STAGES={"releases","analytics","local","log","brief"}
ERRORS={"local","offline","account","quota","connection","insufficient"}


def count(v):
    return type(v) is int and 0<=v<=9007199254740991


def counter(value,now):
    if not isinstance(value,dict):return None
    t=value.get("at")
    if type(t) is not int or not 0<t<=now:return None
    if not all(count(value.get(k)) for k in ("views","videos")):return None
    if value.get("subscribers") is not None and not count(value["subscribers"]):return None
    row={k:value.get(k) for k in ("at","views","videos","subscribers")}
    if value.get("source") in ("monitor","analytics"):row["source"]=value["source"]
    return row


def normalize(row,now):
    """Retain independently usable fields. Never drop a damaged point inside a count."""
    at=row["at"]
    stage=row.get("stages")
    valid=isinstance(stage,list) and all(isinstance(s,str) and s in STAGES for s in stage)
    stages=list(dict.fromkeys(stage)) if valid else []
    if not stages and "points" in row:stages=["releases"]
    errors=row.get("errors",{})
    malformed=not isinstance(errors,dict)
    issues={} if malformed else {k:v if isinstance(v,str) and v in ERRORS else "local"
                                  for k,v in errors.items() if k in STAGES and v}
    calls=row.get("requests")
    complete=isinstance(calls,dict) and all(count(calls.get(k)) for k in ("data","analytics"))
    receipt=dict(at=at,manual=row.get("manual") is True,stages=stages,errors=issues,
                 requests={k:calls[k] if complete else None for k in ("data","analytics")})
    damaged=malformed or not valid or not complete
    points=row.get("points")
    if "releases" in stages or points is not None:
        if malformed or "releases" not in stages or not isinstance(points,dict) or not all(
                re.fullmatch(r"[a-zA-Z0-9_-]{11}",k) and count(v) for k,v in points.items()):
            if "releases" not in issues:
                issues["releases"]="local"
                damaged=True
        elif "releases" not in issues:
            receipt["points"]=points
            if count(row.get("new")):receipt["new"]=row["new"]
    if row.get("current") is not None:
        c=counter(row["current"],now)
        if c and ((at==c["at"] and "releases" not in issues) or
                  ("analytics" in stages and "analytics" not in issues and at<=c["at"]<=at+600)):
            receipt["current"]=c
        else:damaged=True
    if isinstance(row.get("asOf"),str) and re.fullmatch(r"\d{4}-\d\d-\d\d",row["asOf"]):
        receipt["asOf"]=row["asOf"]
    if damaged:issues["log"]="local"
    return receipt,damaged


def project(p,path,now):
    info=dict(state="ok",invalid=0,future=0,partial=0,repeated=0,conflict=0,reordered=False)
    try:
        log=base.read(path,{"channel":p["channel_id"],"runs":[]})
    except (ValueError,OSError,RecursionError):
        return [],dict(info,state="unreadable")
    if not isinstance(log,dict) or not isinstance(log.get("runs"),list):
        return [],dict(info,state="invalid")
    if log.get("channel")!=p["channel_id"]:
        return [],dict(info,state="channel")
    groups={}
    last=0
    for row in log["runs"]:
        t=row.get("at") if isinstance(row,dict) else None
        if type(t) is not int or t<=0:
            info["invalid"]+=1
            continue
        if t>now:
            info["future"]+=1
            continue
        info["reordered"]|=t<last
        last=t
        groups.setdefault(t,[]).append(row)
    result=[]
    for t,group in sorted(groups.items()):
        first=group[0]
        if any(other!=first or normalize(other,now)!=normalize(first,now) for other in group[1:]):
            # Keep an interruption marker so no chart treats this as a normal interval.
            info["conflict"]+=1
            result.append(dict(at=t,manual=False,requests={"data":None,"analytics":None},
                               stages=["releases"],errors={"releases":"local","log":"local"}))
            continue
        info["repeated"]+=len(group)-1
        receipt,damaged=normalize(first,now)
        info["partial"]+=int(damaged)
        result.append(receipt)
    if any(v for k,v in info.items() if k!="state"):info["state"]="review"
    return result,info
