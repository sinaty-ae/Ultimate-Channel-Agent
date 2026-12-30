"""Replay stored public samples in memory. No account, media, private statistics or network."""
from collections import Counter
import json
from datetime import datetime,timezone
from pathlib import Path
from statistics import median
import sys
import argparse
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/".agents/skills/ultimate-channel-agent/scripts"))
from ultimate_channel_agent import base,rivals,peer_intel,market,metrics,assistant_lab as lab,google,vault,local_models


def verify(cid,proof):
    at=proof["at"]
    public={}
    for v in proof["rows"]:
        if (v.get("live") or v.get("promotion") or not v.get("title") or not v.get("id")
                or type(v.get("views")) is not int or v["views"]<0 or type(v.get("published")) not in (int,float)
                or not 0<v["published"]<at):continue
        if v["id"] in public:raise ValueError("Duplicate public video")
        public[v["id"]]=v
    if not public:return {},set()
    # Do not infer the content format from duration, hashtags or unverified hints.
    raw=json.dumps([dict(video_id=vid,title=v["title"],views=v["views"],channel_id=cid,
                     published=datetime.fromtimestamp(v["published"],timezone.utc).isoformat()) for vid,v in public.items()])
    check=dict(matched=0,ids=set())
    items=metrics.videos(raw,channel_id=cid,check=check)
    assert check==dict(matched=len(public),ids={cid})
    assert {v["id"]:v["views"] for v in items}=={k:v["views"] for k,v in public.items()}
    for row in items:
        assert row["channel"]==cid and row["format"]=="unknown"
        assert not any(row[k] is not None for k in ("gained","lost","net","ctr","impressions","hours","avg_pct","per1k"))
    primary=lab.archive_search({"items":items},"بیشترین بازدید",metric="views")
    assert primary[0]["views"]==max(x["views"] for x in public.values())
    assert all(r["id"] in public for r in primary)
    assert not lab.archive_search(dict(items=items),"موضوعغیرموجود","",metric="ctr")
    # Independent age comparison by integer multiplication, preserving boundary equality.
    eligible=0
    expected=Counter()
    for video in public.values():
        age=at-video["published"]
        peers=[v["views"] for v in public.values() if
               2*age<=3*(at-v["published"]) and 2*(at-v["published"])<=3*age]
        if len(peers)<4 or median(peers)<=0:continue
        eligible+=1
        if video["views"]>=2*median(peers):
            expected[video["views"],len(peers),median(peers)]+=1
    analysis=metrics.outliers(raw,as_of=at)
    assert not analysis["undated"]
    assert sum(x["count"] for x in analysis["skipped"])==len(items)-eligible
    observed=Counter((o["views"],o["n"],o["median"]) for o in analysis["outliers"])
    assert expected==observed
    assert all(o["channel"]==cid and o["age_checked"] for o in analysis["outliers"])
    return dict(channels=1,rows=len(items),cohorts=eligible,flagged=sum(observed.values())),set(public)


def replay(slug,term):
    forbidden=AssertionError("Unexpected write, service or credentials")
    with patch.object(base,"save",side_effect=forbidden),patch.object(google,"request",side_effect=forbidden),\
         patch.object(vault,"transform",side_effect=forbidden),patch.object(local_models,"_api",side_effect=forbidden):
        p=base.get_profile(slug)
        if slug=="demo":raise ValueError("Requires a saved public sample")
        s=rivals.state(p)
        peers=market.report(p,None,lab.memory(p),dict(topic=term))["peers"]
        seen=set()
        cids=set()
        summary=Counter()
        for row in peers:
            cid=row["id"]
            assert cid not in cids and cid!=p["channel_id"]
            cids.add(cid)
            ref=max(peer_intel.records(s,cid),key=lambda x:x[1]["at"])[1]
            summary["sampled"]+=len(ref["rows"])
            result,ids=verify(cid,ref)
            if seen & ids:raise ValueError("Overlapping public channel samples")
            seen.update(ids)
            summary.update(result)
        assert len(seen)==summary["rows"] and summary["channels"]>=2
        return dict(summary)


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("slug")
    parser.add_argument("term")
    args=parser.parse_args()
    print(json.dumps(replay(args.slug,args.term)))
