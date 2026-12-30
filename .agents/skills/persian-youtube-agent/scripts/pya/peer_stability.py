"""Sensitivity of the automatic direct-peer label to the saved video sample."""
from collections import defaultdict
from . import discovery, peer_review, precision, radar


def lineage(logs, cid):
    """Old receipts can establish first presence without having a per-channel label."""
    seen, rated = None, None
    for run in sorted(logs, key=lambda x:x["at"]):
        fresh = cid in run.get("new", [])
        record = next((v for v in run.get("outcomes", []) if v["id"] == cid), None)
        if not (fresh or record or cid in run.get("reviewed", [])):
            continue
        stamp = dict(at=run["at"], version=run.get("version"), fresh=fresh)
        if seen is None:
            seen = stamp
        if record and rated is None and (record.get("autoGroup") or record.get("group") == "filtered"):
            rated = dict(stamp, group=record.get("autoGroup", "filtered"))
    return dict(first=seen, rated=rated)


def inspect(p, s, report, ctx, now, channel):
    cid = channel["id"]
    candidate = next((c for c in report["candidates"] if c["id"]==cid), None)
    entry = s.get("explore", {}).get(cid)
    original = s.get("reviews", {}).get(cid)
    sample, times = {}, []
    for proof in (original if candidate else None, entry["proof"] if entry and not entry.get("languageRejected") else None):
        if not proof or proof.get("error") or not 0 <= now-proof["at"] < peer_review.FRESH:
            continue
        times.append(proof["at"])
        for v in proof.get("rows", []):
            if (v.get("id") and radar.valid_age(v, proof["at"]) and
                    now-v["published"] <= peer_review.WINDOW and
                    sample.get(v["id"], (0,))[0] < proof["at"]):
                sample[v["id"]] = (proof["at"], v)

    def cut(proof, excluded):
        return dict(proof, rows=[v for v in proof.get("rows", []) if v.get("id") not in excluded])

    def replay(excluded):
        # Remove the same ID from every source. Keep title-only examples out of scoring.
        state = dict(s, explore={}, reviews={}, peer_feedback={})
        subset = dict(candidates=[], partners={})
        if candidate:
            proof = cut(original, excluded) if original else {}
            state["reviews"][cid] = proof
            rating = peer_review.evaluate(ctx, candidate, proof, now)
            subset["candidates"].append(dict(candidate, review=rating))
        if entry:
            proof = cut(entry["proof"], excluded)
            if not entry.get("strict") or precision.sample_language(proof, now)["passed"]:
                state["explore"][cid] = dict(entry, proof=proof)
        peers = radar.pool(p, state, subset, ctx, now)
        return peers[0] if peers else dict(autoGroup="filtered", reasons=["noMatch"])

    info = dict(id=cid, name=channel["name"], checked=channel["checked"], matching30=channel["matching30"],
                matching90=channel["matches"], teaching=channel["teaching"], active=channel["active"],
                latest=channel["latestMatch"], manual=channel["feedback"]!="auto",
                **lineage(discovery.history(s), cid))
    # Refuse extrapolation if the exact baseline cannot be recovered.
    before = replay(set())
    fields = ("autoGroup", "lang", "matching30", "active", "similarity", "explicit", "teaching")
    if (not sample or len(sample)!=channel["active"] or
            any(before.get(k)!=channel.get(k) for k in fields) or
            set(before.get("matchIds", []))!=set(channel["matchIds"])):
        return dict(info, status="insufficient")
    rows, families, repeats = [], defaultdict(list), []
    for vid, (_, v) in sorted(sample.items(), key=lambda item:-item[1][1]["published"]):
        outcome = replay({vid})
        title = v["title"]
        key = radar.normalized(title.split("#", 1)[0])
        if key:
            families[key].append(vid)
        rows.append(dict(id=vid, title=title, published=v["published"], match=vid in channel["matchIds"],
                         group=outcome["autoGroup"], reasons=outcome["reasons"]))
    for ids in families.values():
        if len(ids) < 2:
            continue
        outcome = replay(set(ids))
        repeats.append(dict(ids=ids, title=sample[ids[0]][1]["title"],
                            group=outcome["autoGroup"], reasons=outcome["reasons"]))
    flips = sum(row["group"]!="direct" for row in rows)
    sensitive = any(row["group"]!="direct" for row in repeats)
    # Earliest expiring review and last observed upload aging out are distinct boundaries.
    return dict(info, status="single" if flips else "repeat" if sensitive else "held",
                until=min(times)+peer_review.FRESH, lastActive=channel["latestMatch"]+peer_review.ACTIVE,
                flips=flips, rows=rows, repeats=repeats)


def report(p, s, source, board, now):
    ctx = dict(peer_review.context(p,s), poker=board["poker"])
    direct = [c for c in board["peers"] if c["group"]=="direct"]
    peers = [inspect(p,s,source,ctx,now,c) for c in direct if c["autoGroup"]=="direct"]
    return dict(at=now, manual=len(direct)-len(peers), peers=peers, trials=sum(len(c.get("rows",[])) for c in peers))


def brief(audit):
    items = []
    for c in audit["peers"]:
        items.append({k:v for k,v in c.items() if k not in ("rows","repeats")} |
                     dict(changes=[v for v in c.get("rows", []) if v["group"]!="direct"],
                          repeatedChanges=[v for v in c.get("repeats", []) if v["group"]!="direct"]))
    return dict(audit, peers=items)
