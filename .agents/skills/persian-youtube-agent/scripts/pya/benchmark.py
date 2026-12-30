"""Private, frozen reference cohorts. A benchmark never calls YouTube or consumes feedback."""
from . import base, precision, revisions, VERSION


def path(p):
    return base.profile_dir(p["slug"])/"discovery-benchmark.json"


def freeze(p,s,ctx,queries,labels,at):
    """Explicit local operation. Labels are editorial judgements keyed by channel ID."""
    cases=[]
    if not labels or len(labels)>100 or any(type(v)!=bool for v in labels.values()):
        raise ValueError("Expected 1–100 true/false reference labels")
    for cid,direct in sorted(labels.items()):
        entry=s["explore"][cid]
        candidate=entry["candidate"]
        proof=entry["proof"]
        if not proof.get("rows") or not 0<=at-proof["at"]<86400:
            raise ValueError("Reference needs a contemporaneous public sample")
        cases.append(dict(expected=direct,proof=proof,candidate={k:candidate[k] for k in
            ("id","name","query","example","lang","subs","videos","matched","hits","score","kind") if k in candidate}))
    return dict(schema=1,channel=p["channel_id"],at=at,queries=queries,cases=cases,
        context={k:sorted(v) if isinstance(v,set) else v for k,v in ctx.items()})


def evaluate(p,data):
    from . import radar
    if data["schema"]!=1 or data["channel"]!=p["channel_id"]:
        raise ValueError("Reference channel mismatch")
    now=data["at"]
    ctx={k:set(v) if isinstance(v,list) else v for k,v in data["context"].items()}
    test=dict(watched={},hidden=[],explore={})
    rows=[]
    strict=set(data["queries"])=={"fa"}
    seen=set()
    for case in data["cases"]:
        c,z=case["candidate"],case["proof"]
        cid=c["id"]
        if cid in seen or type(case["expected"])!=bool:
            raise ValueError("Bad reference")
        seen.add(cid)
        reason=precision.gate([c.get("example","")],c["name"],data["queries"],ctx["poker"],ctx["block"])
        if not reason and strict and not precision.sample_language(z,now)["passed"]:
            reason="sample"
        if not reason:
            test["explore"][cid]=dict(candidate=c,proof=z,strict=strict)
        rows.append(dict(id=cid,name=c["name"],expected=case["expected"],reason=reason))
    predicted={c["id"] for c in radar.pool(p,test,dict(candidates=[],partners={}),ctx,now) if c["autoGroup"]=="direct"}
    return metrics(rows,predicted,now,revisions.fingerprint(data)[:10])


def metrics(rows,predicted,at,key):
    truth={x["id"] for x in rows if x["expected"]}
    hits=len(truth & predicted)
    def pct(a,b):
        return round(100*a/b,1) if b else None
    return dict(at=at,key=key,version=VERSION,total=len(rows),positives=len(truth),tp=hits,
        fp=len(predicted-truth),fn=len(truth-predicted),tn=len(rows)-len(truth|predicted),
        precision=pct(hits,len(predicted)),recall=pct(hits,len(truth)),
        rows=[dict(x,predicted=x["id"] in predicted) for x in rows])


def report(p):
    try:
        data=base.read(path(p))
        return evaluate(p,data) if data else None
    except (ValueError,TypeError,KeyError,OSError,AttributeError,IndexError):
        return {"error":True}

def install(p,labels,queries,now):
    """Build once, from an explicit local ID-to-boolean label file. No web API."""
    import json
    from . import peer_review,rivals
    if not isinstance(labels,dict) or not labels or any(not rivals.CID.fullmatch(k) for k in labels):
        raise ValueError("Provide a JSON object mapping public channel IDs to true or false")
    s=rivals.state(p)
    if not set(labels)<=set(s.get("explore",{})):raise ValueError("Missing discovery evidence")
    dataset=freeze(p,s,peer_review.context(p,s),queries,labels,now)
    result=evaluate(p,dataset)
    try:
        with path(p).open("x",encoding="utf-8") as file:
            json.dump(dataset,file,ensure_ascii=False)
    except FileExistsError:
        raise ValueError("A fixed cohort already exists. It has not been overwritten.") from None
    return result
