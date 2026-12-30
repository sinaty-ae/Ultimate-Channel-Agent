"""An immutable, profile-specific post-review test. It is independent of the search gate."""
import json
from . import base, benchmark, precision, revisions, VERSION


def path(p):
    return base.profile_dir(p["slug"])/"peer-lab.json"


def predict(p, data):
    from . import radar
    if data["schema"]!=1 or data["channel"]!=p["channel_id"]:
        raise ValueError("Reference profile mismatch")
    now=data["at"]
    ctx={k:set(v) if isinstance(v,list) else v for k,v in data["context"].items()}
    test=dict(watched={},hidden=[],explore={})
    strict=set(data["queries"])=={"fa"}
    for row in data["cases"]:
        c,z=row["candidate"],row["proof"]
        if not strict or precision.sample_language(z,now)["passed"]:
            test["explore"][c["id"]]=dict(candidate=c,proof=z,strict=strict)
    return {c["id"] for c in radar.pool(p,test,dict(candidates=[],partners={}),ctx,now) if c["autoGroup"]=="direct"}


def evaluate(p, snapshot):
    data=snapshot["data"]
    key=revisions.fingerprint(data)[:16]
    if key!=snapshot["key"]:raise ValueError("Changed evidence")
    cases=data["cases"]
    rows=[dict(id=x["candidate"]["id"],name=x["candidate"]["name"],expected=x["expected"],
               basis=x.get("basis","label")) for x in cases]
    ids={x["id"] for x in rows}
    previous=set(snapshot["prior"]["ids"])
    if (len(rows)!=len(ids) or not previous<=ids or not 1<=len(rows)<=100 or
        any(type(x["expected"])!=bool for x in rows)):raise ValueError("Invalid cohort")
    before=benchmark.metrics(rows,previous,data["at"],key)
    before.pop("rows")
    before["version"]=snapshot["prior"]["version"]
    current=benchmark.metrics(rows,predict(p,data),data["at"],key)
    for row in current["rows"]:
        row["prior"]=row["id"] in previous
    return dict(current,prior=before,changes=sum(x["prior"]!=x["predicted"] for x in current["rows"]))


def report(p):
    try:
        snap=base.read(path(p))
        return evaluate(p,snap) if snap else None
    except (OSError,ValueError,TypeError,KeyError,AttributeError,IndexError):
        return {"error":True}


def install(p, snapshot):
    result=evaluate(p,snapshot)
    try:
        with path(p).open("x",encoding="utf-8") as f:
            json.dump(snapshot,f,ensure_ascii=False,separators=(",",":"))
    except FileExistsError:
        raise ValueError("A frozen lab already exists for this profile.") from None
    return result


def create(p,labels,queries,now):
    from . import peer_review, rivals
    s=rivals.state(p)
    if not isinstance(labels,dict) or not set(labels)<=set(s.get("explore",{})):
        raise ValueError("Provide saved channel IDs and boolean labels")
    data=benchmark.freeze(p,s,peer_review.context(p,s),queries,labels,now)
    return install(p,dict(data=data,key=revisions.fingerprint(data)[:16],
                    prior=dict(version=VERSION,ids=sorted(predict(p,data)))))
