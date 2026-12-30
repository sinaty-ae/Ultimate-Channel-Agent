"""Local decisions, bounded discovery history and resumable public review batches."""
from collections import Counter
import uuid
import re
from . import VERSION, partners, peer_review, pathways, precision

BATCH = 12
HISTORY = 20
CACHE = 240
CHOICES = {"auto", "direct", "reference", "practice", "inspect", "ignored"}


def decide(s, c, same, matched, share, lessons, explicit, stats, mix, size, drills, recent_drills):
    dominant = max(mix, key=mix.get) if mix else "other"
    reasons = []
    if not matched:
        reasons.append("historical")
    else:
        if not stats["matching30"]: reasons.append("paused")
        if len(matched)<2: reasons.append("sample")
        if share<.35: reasons.append("share")
        if lessons<2: reasons.append("lessons")
        elif not explicit: reasons.append("weak")
        if sum(mix.get(k,0) for k in ("fun","story","event","ad","quiz")) > size/2:
            reasons.append("genre")
        if (c["similarity"] or 0)<30: reasons.append("fit")
    if not matched:
        auto = "archive"
    elif "paused" in reasons:
        auto = "quiet"
    elif (set(reasons) in ({"lessons"},{"weak"}) and recent_drills and
          len({peer_review.norm(v["title"].split("#",1)[0]) for v in drills}) >= 2 and len(drills) >= .35 * size):
        auto = "practice"
        reasons = ["practice"]
    elif reasons:
        auto = "inspect"
    else:
        auto = "direct" if same else "reference"
    choice = s.get("peer_feedback",{}).get(c["id"],{}).get("choice","auto")
    group = auto
    if choice=="ignored" or (choice!="auto" and stats["matching30"]):
        group = choice
    base = stats["priority"]
    score = peer_review.adjusted_priority(base,choice if group==choice else "auto")
    return dict(group=group, autoGroup=auto,feedback=choice, dominant=dominant,
                adjustment=score-base if base is not None else 0,score=score,
                reasons=reasons or ["same" if same else "foreign"])


def correct(s, board, d, now):
    cid, choice = d.get("peer"), d.get("choice")
    peer = next((x for x in board["peers"] if x["id"]==cid),None)
    if not peer or choice not in CHOICES:
        raise ValueError("گزینهٔ نامعتبر / Invalid peer or decision")
    if choice not in ("auto","ignored") and not peer["matching30"]:
        raise ValueError("شواهد تازه لازم است / Recent evidence required")
    choices=s.setdefault("peer_feedback",{})
    if choice=="auto":
        choices.pop(cid,None)
    else:
        choices[cid]=dict(choice=choice,at=now)


def history(s):
    if s.get("radar_history"):
        return s["radar_history"]
    old=s.get("expanded")
    if not old:
        return []
    # Old versions discarded the unreviewed IDs. Never invent them or count them as queued.
    n=max(0,old.get("unique",0)-old.get("excluded",0)-old.get("checked",0)) if "excluded" in old else None
    return [dict(old,version="1.5" if "newGroups" in old else "1.4",legacy=True,
                 missing=n,run="legacy-"+str(old["at"]),lastAt=old["at"],pending=0)]


def record(s, summary):
    others=[h for h in history(s) if h["run"]!=summary["run"]]
    # Do not evict a pending run. Only prune older completed searches.
    kept=[]
    for h in others:
        if len(kept)<HISTORY-1 or h.get("pending"):
            kept.append(h)
    s["radar_history"]=[summary]+kept
    s["expanded"]=summary


def operator_name(name):
    return peer_review.operator(name) or bool(re.search(r"\b(?:casino|slots|کازینو)\b",peer_review.norm(name)))


def audit(s, peers, ids):
    pool={c["id"]:c for c in peers}
    results=[]
    for cid in ids:
        c=pool.get(cid)
        entry=s.get("explore",{}).get(cid,{})
        name=entry.get("candidate",{}).get("name",cid)
        if c:
            results.append({k:c[k] for k in ("id","name","score","group","autoGroup","feedback","reasons","dominant","teaching","matching30","lang","practiceCount","practice30")})
        else:
            proof=entry.get("proof",{})
            if cid in s["watched"]: reason="watch"
            elif cid in s.get("hidden",[]): reason="hidden"
            elif not entry: reason="expired"
            elif entry.get("blocked") or proof.get("operator") or operator_name(name): reason="blocked"
            elif entry.get("languageRejected"):reason="language"
            elif not proof.get("rows"): reason="empty"
            else: reason="noMatch"
            results.append(dict(id=cid,name=name,group="filtered",reasons=[reason]))
    return results


def title_language(entry, now):
    proof=entry.get("proof",{})
    rows=[v for v in proof.get("rows",[]) if v.get("title") and 0<v.get("published",0)<=proof.get("at",0)]
    if not rows or not 0<=now-proof["at"]<peer_review.FRESH:
        return "unknown"
    if entry.get("strict"):
        vote=precision.sample_language(proof,now)
        return ("fa" if vote["passed"] else "global") if vote["total"] else "unknown"
    recent=[v for v in rows if now-v["published"]<=peer_review.WINDOW]
    sample=recent or rows
    return "fa" if 2*sum(peer_review.persian_title(v["title"]) for v in sample)>=len(sample) else "global"


def decorate(s, board, now):
    logs=history(s)
    board["comparisons"]={}
    for h in logs:
        ids=h.get("new",[])
        # Later rechecks, a new watchlist or missing samples would change the cohort.
        valid=[cid for cid in ids if cid in s.get("explore",{}) and
               cid not in s["watched"] and cid not in s["hidden"] and
               (s["explore"][cid].get("run")==h["run"] or (h.get("legacy") and
                 not s["explore"][cid].get("run") and s["explore"][cid]["proof"]["at"]==h["at"])) and
               0<=now-s["explore"][cid]["proof"]["at"]<peer_review.FRESH]
        current=audit(s,board["peers"],valid)
        board["comparisons"][h["run"]]=dict(covered=len(valid),total=len(ids),
            groups=dict(Counter(row.get("autoGroup","filtered") for row in current)),rows=current)
    if logs:
        latest=logs[0]
        languages=Counter()
        for cid in latest.get("reviewed",[]):
            entry=s.get("explore",{}).get(cid,{})
            same=entry.get("run")==latest["run"] or (latest.get("legacy") and not entry.get("run")
                  and entry.get("proof",{}).get("at")==latest["at"])
            languages[title_language(entry,now) if same else "unknown"]+=1
        board["languages"]=dict(languages)
        board["expanded"]=logs[0]
        board["replay"]=board["comparisons"][logs[0]["run"]]
    board["history"]=logs
    board["queues"]=[dict(run=h["run"],cursor=h["cursor"],remaining=h["pending"],at=h["at"],
                         queries=h["queries"]) for h in logs if h.get("pending")]
    return board


def prioritized(candidates, earlier, preferred):
    """Language first, then novelty within the same language. Never drop the tail."""
    return sorted(candidates, key=lambda c:(c.get("lang")!=preferred, c["id"] in earlier,
                                             not (c.get("recentSearch") and type(c.get("subs"))==int and 0<=c["subs"]<1000),
                                             c["kind"]!="direct", -c["score"], c["id"]))


def run_batch(p,s,d,now,action,q=None,variants=(),preview=None,steps=None):
    from . import rivals
    if d.get("online") is not True:
        raise ValueError("Explicit read-only online action required")
    progress=d.get("_progress") if callable(d.get("_progress")) else lambda *args:None
    logs=history(s)
    queues=s.setdefault("radar_queues",{})
    previous=dict(s.get("explore",{}))
    excluded=set(s["watched"])|set(s.get("hidden",[]))|{c["id"] for c in s["candidates"]}
    earlier=set(previous)|set(s.get("reviews",{}))|{c.get("id") for c in partners.book(p)["leads"]}
    earlier.update(cid for log in logs for cid in log.get("reviewed",[]))
    counts=Counter()
    def reader():
        read,_=rivals.get_reader(p)
        def counted(endpoint,**params):
            counts[endpoint]+=1
            return read(endpoint,**params)
        return counted
    recovering=action=="radar_recover"
    if action=="radar_next":
        job=next((x for x in logs if x.get("pending") and x.get("cursor")==d.get("cursor")),None)
        if not job or not queues.get(job["run"]):
            raise ValueError("صف به‌روز شده، دوباره بارگذاری کن. / Reload the review queue.")
        job=dict(job)
        q=job["queries"]
        if job.get("steps"):excluded.update(earlier)
        waiting=queues[job["run"]]
        remaining=[x for x in waiting if x["candidate"]["id"] not in excluded and x["candidate"]["id"] not in job["reviewed"]]
        job["skipped"]+=len(waiting)-len(remaining)
        if remaining:
            progress("connect",0,1)
            get=reader()
    else:
        if recovering:
            old=next((x for x in logs if x.get("legacy") and x.get("missing") and x["run"]==d.get("cursor")),None)
            if not old or any(x.get("recoveryOf")==old["run"] for x in logs):
                raise ValueError("بازسازی در دسترس نیست / No legacy search to recover")
            q=rivals.queries(old["queries"])
            variants=old.get("variants",[])
            excluded.update(cid for log in logs for cid in log.get("reviewed",[]))
        if steps:excluded.update(earlier)
        for queue in queues.values():
            excluded.update(x["candidate"]["id"] for x in queue)
        progress("connect",0,1)
        get=reader()
        found={}
        options=preview or {}
        reserves=[x for x in options.get("steps",[]) if x["id"] in options.get("reserves",[])] if d.get("adaptive") is True else []
        sources=options.get("sources",[]) if d.get("read_links") is True else []
        highlights=rivals.discover(p,found,q,get,now,orders=("relevance","date","viewCount"),
                                   variants=variants,progress=progress,steps=steps,skip_ids=excluded if steps else (),
                                   screening=peer_review.context(p,s) if steps else None,
                                   sources=sources,reserves=reserves,deep=d.get("deep") is True,
                                   extend=d.get("extend_links") is True)
        picks=[c for c in found["candidates"] if c["id"] not in excluded]
        preferred=next(iter(q)) if len(q)==1 else peer_review.context(p,s)["lang"]
        picks=prioritized(picks,earlier,preferred)
        remaining=[dict(candidate=c,hits=list(dict.fromkeys([*highlights.get(c["id"],{}).values(),
                                                           *c.get("routes",{}).values()]))) for c in picks]
        total=len(found["candidates"])+len(found.get("seen_routes",{}))+len(found.get("cut",{}))
        job=dict(run=uuid.uuid4().hex, version=VERSION, at=now, preferred=preferred, queries=q, variants=variants,
                 recoveryOf=old["run"] if recovering else None, calls=3*len(q)+len(variants),
                 unique=total,excluded=total-len(picks),checked=0,skipped=0,saved=0,
                 reviewed=[],new=[],outcomes=[],batches=0)
        if steps:
            pathways.attach(job,steps,preview,found,excluded)
            job.update(adaptive=bool(reserves),deep=d.get("deep") is True)
            job.update(precision=True,strict=set(q)=={"fa"},early=len(found["cut"]),
                       earlyReasons=dict(Counter(x["reason"] for x in found["cut"].values())),
                       known=len(found["seen_routes"]),late=0)
    batch,tail=remaining[:BATCH],remaining[BATCH:]
    if tail:
        queues[job["run"]]=tail
    else:
        queues.pop(job["run"],None)
    scratch=dict(watched={},hidden=[],candidates=[x["candidate"] for x in batch],queries=q,
                 uploads=s.get("uploads",{}),channel_id=p["channel_id"])
    if batch:
        ratings=rivals.review_candidates(p,scratch,get,now,progress=progress)
    block=peer_review.context(p,s)["block"]
    owners={}
    rejected=set()
    for x in batch:
        cid=x["candidate"]["id"]
        proof=scratch["reviews"][cid]
        if proof.get("error"):continue
        if job.get("strict") and not precision.sample_language(proof,now)["passed"]:
            rejected.add(cid)
            continue
        known={v["id"] for v in proof["rows"]}
        for vid in x["hits"]:
            if vid and vid not in known:owners[vid]=cid
    progress("evidence",0,len(owners))
    ids=list(owners)
    for start in range(0,len(ids),50):
        for v in rivals.video_details(get, {key:owners[key] for key in ids[start:start+50]}, now):
            if not v["live"]:
                evidence=scratch["reviews"][owners[v["id"]]].setdefault("highlights",[])
                evidence.append({k:v[k] for k in ("id","title","published","views","teaching","promotion","music","duration","live","short_hint") if k in v})
    progress("evidence",len(owners),len(owners))
    reviewed=[]
    failures=[]
    for c in scratch["candidates"]:
        cid=c["id"]
        proof=scratch["reviews"][cid]
        if proof.get("error"):
            failures.append(dict(id=cid,name=c["name"],group="filtered",reasons=["unavailable"]))
            continue
        blocked=ratings[cid]["status"]=="blocked" or (block and operator_name(c["name"]))
        previous[cid]=dict(candidate=c,proof=proof,blocked=blocked,run=job["run"])
        if job.get("strict"):
            previous[cid]["strict"]=True
        if cid in rejected:
            previous[cid]["languageRejected"]=True
            job["late"]+=1
        reviewed.append(cid)
    current=set(reviewed)
    s["explore"]=dict(sorted(previous.items(),key=lambda x:(x[0] not in current,-x[1]["proof"]["at"]))[:CACHE])
    job.update(checked=job["checked"]+len(batch),lastAt=now, pending=len(tail),
               saved=job["saved"]+len(reviewed),new=job["new"]+[cid for cid in reviewed if cid not in earlier],
               reviewed=job["reviewed"]+reviewed,batches=job["batches"]+1,
               cursor=uuid.uuid4().hex if tail else None)
    if job.get("steps"):
        job["reads"]=dict(Counter(job.get("reads",{}))+counts)
    progress("ranking",0,len(reviewed))
    return job,reviewed,failures,progress


def finish(s,board,job,reviewed,failures,progress):
    job["outcomes"]=job["outcomes"]+audit(s,board["peers"],reviewed)+failures
    new=set(job["new"])
    job["newGroups"]=dict(Counter(x["group"] for x in job["outcomes"] if x["id"] in new and x["group"]!="filtered"))
    job["newFiltered"]=len(new)-sum(job["newGroups"].values())
    pathways.annotate(s,job,reviewed)
    if "rejected" in job:
        logged={x["id"] for x in job["rejected"]}
        job["rejected"]+= [dict(id=x["id"],name=x["name"],steps=[r["step"] for r in x.get("routes",[])],
                              reason="sample" if x["reasons"][0]=="language" else x["reasons"][0],
                              source=x.get("linked"),late=True)
                           for x in job["outcomes"] if x["group"]=="filtered" and x["id"] not in logged]
    if job.get("precision"):
        job["grades"]=precision.grades(job)
    record(s,job)
    progress("ranking",len(reviewed),len(reviewed))
