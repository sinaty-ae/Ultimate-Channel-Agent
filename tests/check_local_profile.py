"""Opt-in local smoke check. No real API, vault reads, source writes or identifying output."""
import argparse
import sys
import json
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/".agents/skills/ultimate-channel-agent/scripts"))
from ultimate_channel_agent import app,base,metrics,market,google,assistant_lab as lab,vault,local_models,maintenance

def smoke(slug,term,embedding=False):
    forbidden=AssertionError("unexpected external action or write")
    with patch.object(base,"save",side_effect=forbidden),patch.object(google,"request",side_effect=forbidden),\
         patch.object(vault,"transform",side_effect=forbidden),patch.object(local_models,"_api",side_effect=forbidden):
        p=base.get_profile(slug)
        windows=metrics.history(p)
        out=[]
        for w in windows:
            token=metrics.window_key(w)
            def run(action,**fields):
                return app.run(slug,"assist_"+action,dict(fields,channel_id=p["channel_id"],window=token))
            o=run("overview")
            a=o["analysis"]
            assert a["key"]==token
            assert a["observed"]>=len(w.get("daily",[]))
            assert len(a["daily"])==a["observed"]
            assert a["days"]>=a["observed"]
            assert a["views"]==w.get("channel_stats",{}).get("views",sum(r["views"] for r in w["items"]))
            values=run("ask",question="بیشترین بازدید")
            if w["items"]:
                assert values["references"]
                assert values["references"][0]["views"]==max(r["views"] for r in w["items"])
            assert len(run("strategy")["options"])<=len(w["items"])
            schedule=run("capacity",start="2026-12-29",minutes=480,short=60,long=240,goal=100)
            assert all(x["short"]*60+x["long"]*240==x["minutes"] for x in schedule["horizons"])
            assert len(run("maintenance",op="status")["periods"])==3
            out.append(dict(source=w["source"],rows=len(w["items"]),observed=a["observed"],days=a["days"],
                      fill=len(o["repair"]["filled"]),forecast=a["forecast"].get("issue","estimated")))
        r=market.report(p,windows[0] if windows else None,lab.memory(p),{"topic":term})
        assert all(v["id"]!=p["channel_id"] for v in r["peers"])
        assert len({v["id"] for v in r["peers"]})==len(r["peers"])
        extra={}
        if embedding:
            encoded=market.report(p,windows[0] if windows else None,lab.memory(p),
                                   dict(topic=term,embed=local_models.engines.BGE))
            assert encoded["eligible"]==r["eligible"] and encoded["topics"]==r["topics"]
            assert encoded["embedded"]>0
            extra=dict(embedded=encoded["embedded"],candidates=encoded["semanticOnly"])
        return dict(**extra,periods=out,peers=r["total"],matches=r["eligible"],trends=sum(t["emerging"] for t in r["topics"]))


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("slug")
    parser.add_argument("topic")
    parser.add_argument('--bge',action='store_true')
    a=parser.parse_args()
    print(json.dumps(smoke(a.slug,a.topic,a.bge)))
