"""Publication rhythm of the current discovery cohort, separate from the watchlist."""
from collections import defaultdict
from . import catalog, peer_intel, peer_review, radar, strategy


def samples(p, state, board, now, own_ids, unavailable):
    # The latest complete observation is the only denominator. Do not combine a
    # channel's old posts with its latest public upload count to infer coverage.
    rows = []
    owners = defaultdict(set)
    for c in board["peers"]:
        cid = c["id"]
        if c["group"]!="direct" or c["autoGroup"]!="direct" or cid==p.get("channel_id"):
            continue
        sample = next(((meta,z) for meta,z in peer_intel.records(state,cid)
                       if z.get("at")==c["checked"] and not z.get("error")
                       and 0 <= now-z["at"] < peer_review.FRESH), None)
        if not sample:
            rows.append(dict(id=cid,name=c["name"],at=None,items={},videos=None,invalid=True,matched=set()))
            continue
        meta,z = sample
        valid = {}
        invalid = False
        for v in z.get("rows", []):
            vid = v.get("id","")
            if (not catalog.VID.fullmatch(vid or "") or vid in own_ids or
                    not radar.valid_age(v,z["at"]) or not v.get("title")):
                invalid = True
                continue
            if vid in valid and (valid[vid]["published"],valid[vid]["title"])!=(v["published"],v["title"]):
                invalid = True
            owners[vid].add(cid)
            valid[vid] = v
        rows.append(dict(id=cid,name=c["name"],at=z["at"],items=valid,videos=meta.get("videos"),
                         invalid=invalid,matched=set(c["matchIds"])))
    for row in rows:
        items = row["items"]
        for vid in list(items):
            if len(owners[vid])>1 or vid in unavailable:
                del items[vid]
                row["invalid"] = True
    return rows


def report(p, state, board, records, now, lang):
    from . import evidence
    own = {v["id"] for v in catalog.build(p,records,state)["items"]}
    own.update(state.get("uploads",{}))
    missing = {vid for vid,v in evidence.book(p)["items"].items() if v.get("unavailable")}
    selected = samples(p, state, board, now, own, missing)
    at = min((row["at"] for row in selected if row["at"]), default=None)
    if not at:
        return dict(at=None, channels=len(selected), periods=[])
    rows = []
    for c in selected:
        for vid, v in c["items"].items():
            if (vid not in c["matched"] or v.get("live") or v.get("format") in ("live","post")
                    or v.get("music") or v.get("promotion")
                    or peer_review.CTA.search(radar.normalized(v["title"]))
                    or not at-60*radar.DAY < v["published"] <= at):
                continue
            rows.append(dict(id=vid,cid=c["id"],channel=c["name"],title=v["title"],published=v["published"]))
    known,tags = strategy.vocabulary(board["poker"],rows,p,lang)
    for v in rows:
        v["topics"] = tags(v["title"])
    rows.sort(key=lambda v:(-v["published"],v["id"]))
    return dict(at=at, channels=len(selected), clips=rows,
                periods=[period(selected,at,days,rows,known) for days in radar.PERIODS])


def period(selected, at, days, rows, known):
    start = at-days*radar.DAY
    prior = start-days*radar.DAY
    contributors = []
    for source in selected:
        items = list(source["items"].values())
        span = radar.window_coverage(dict(items=items,videos=source["videos"]),at,days)
        # A later observation may have posts beyond the anchor. It still spans
        # the full catalog when every upload was present and dated at collection.
        whole = bool(items and len(items)==source["videos"])
        covered = not source["invalid"] and (whole or span["covered"])
        contributors.append(dict(id=source["id"],name=source["name"],at=source["at"],
            sample=len(items),oldest=span["oldest"],covered=covered,whole=whole,
            invalid=source["invalid"],current=0,previous=0))
    valid=[v for v in rows if prior<v["published"]<=at]
    result=summarize(days,start,prior,contributors,valid,known)
    included={c["id"] for c in contributors if c["covered"]}
    # Never silently change the population. Both periods and all drills share
    # the original anchor, including when its supplier is not in this subset.
    if not result["complete"] and len(included)>=2:
        subset=[c for c in contributors if c["id"] in included]
        result["comparable"]=summarize(days,start,prior,subset,
            [v for v in valid if v["cid"] in included],known)
    return result


def direction(rows, total, before):
    if len(rows)<2:return None
    def sign(n):return (n>0)-(n<0)
    delta=total-before
    trials=[]
    for row in rows:
        current=total-row["current"]
        previous=before-row["previous"]
        diff=current-previous
        trials.append(dict(id=row["id"],name=row["name"],current=current,previous=previous,
            delta=diff,changed=sign(diff)!=sign(delta),reversed=diff*delta<0))
    trials.sort(key=lambda t:(not t["reversed"],not t["changed"],-abs(t["delta"]-delta),t["id"]))
    return dict(changed=sum(t["changed"] for t in trials),reversed=sum(t["reversed"] for t in trials),
                low=min(t["delta"] for t in trials),high=max(t["delta"] for t in trials),trials=trials)


def summarize(days,start,prior,contributors,valid,known):
    contributors=[dict(c,current=0,previous=0) for c in contributors]
    by_id={c["id"]:c for c in contributors}
    topics = defaultdict(list)
    for v in valid:
        channel = by_id[v["cid"]]
        current = v["published"]>start
        channel["current" if current else "previous"] += 1
        for key in v["topics"]:
            topics[key].append((v,current))
    total = sum(c["current"] for c in contributors)
    before = len(valid)-total
    complete = bool(contributors) and all(c["covered"] for c in contributors)
    signals, earlier = [], []
    for key, items in topics.items():
        current = [v for v,recent in items if recent]
        if not current:
            earlier.append(dict(key=key,name=known[key][0],current=0,previous=len(items),
                channels=len({v["cid"] for v,_ in items}),status="earlier",required=None))
            continue
        n = len(current)
        m = len(items)-n
        active = len({v["cid"] for v in current})
        threshold = radar.growth_floor(m) if complete else None
        status = ("partial" if not complete else "single" if active<2 else
                  "up" if n>=threshold else "shared")
        signals.append(dict(key=key,name=known[key][0],current=n,previous=m,channels=active,
                            status=status,required=threshold))
    signals.sort(key=lambda v:(-v["channels"],-v["current"],v["name"]))
    earlier.sort(key=lambda v:(-v["channels"],-v["previous"],v["name"]))
    return dict(days=days,start=start,prior=prior,complete=complete,channels=contributors,
                earlier=earlier,direction=direction(contributors,total,before) if complete else None,
                current=total,previous=before,delta=total-before if complete else None,
                untitled=sum(v["published"]>start and not v["topics"] for v in valid),
                signals=signals)


def brief(report, days):
    data = next((v for v in report["periods"] if v["days"]==days),None)
    return dict(at=report["at"],peers=report["channels"],activity=data)
