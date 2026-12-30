"""Transparent ranking from completed public routes. Never starts an online search."""
from collections import defaultdict
from . import precision, intent, base

DAY=86400


def learn(logs,queries,s,now):
    words=lambda txt:set(base.words(txt))-precision.GENERIC
    stop=set().union(*(words(v) for v in queries.values()))
    tickets=s.get("peer_feedback",{})
    votes=defaultdict(dict)
    trails=defaultdict(set)
    scores=defaultdict(list)
    topics=set()
    samples=0
    scope={k:intent.clean(v) for k,v in queries.items()}
    for h in logs:
        if not h.get("steps") or h.get("pending") or not 0<=now-h["at"]<30*DAY:continue
        if {k:intent.clean(v) for k,v in h["queries"].items()}!=scope:continue
        if h["checked"] and not h["saved"]:continue
        samples+=1
        steps={x["id"]:x for x in h["steps"]}
        for x in h.get("outcomes",[])+h.get("rejected",[]):
            cid=x["id"]
            action=tickets.get(cid,{}).get("choice")
            for key in x.get("steps") or [r["step"] for r in x.get("routes",[])]:
                if key not in steps:continue
                st=steps[key]
                trails[key].add(cid)
                if action not in ("direct","ignored") or cid in s.get("hidden",[]):continue
                for token in words(st["term"])-stop:
                    if len(token)>=3:
                        votes[(st["lang"],token)][cid]=1 if action=="direct" else -1
        for g in precision.grades(h):
            step=steps[g["id"]]
            topics.add((g["lang"],intent.clean(step.get("topic") or g["term"])))
            if g["score"] is not None and g["fresh"]>=2:
                scores[g["id"]].append((g["score"],min(15,g["fresh"])/(1+((now-h["at"])//DAY)/7)))
    memory={key:round(sum(v*w for v,w in pairs)/sum(w for _,w in pairs),1) for key,pairs in scores.items()}
    return dict(stop=stop,topics=topics,votes=votes,trails=trails,memory=memory,runs=samples)


def annotate(steps,model):
    for st in steps:
        terms=set(base.words(st["term"]))-model["stop"]-precision.GENERIC
        examples={}
        markers=[]
        for token in sorted(terms):
            sources=model["votes"].get((st["lang"],token),{})
            if abs(sum(sources.values()))>=2:
                examples.update(sources)
                markers.append(token)
        net=sum(examples.values())
        adjustment=max(-12,min(12,net*4)) if abs(net)>=2 else 0
        past=model["memory"].get(st["id"])
        new=(st["lang"],intent.clean(st.get("topic") or st["term"])) not in model["topics"]
        st.update(learning=adjustment,signals=markers,voters=len(examples),historical=past,untested=new)
        # Feedback never changes the classifier, gates, quotas or protected route classes.
        st["preference"]=round(st.get("priorScore",st.get("familyScore",15))*.7+
                              (past if past is not None else st.get("priorScore",st.get("familyScore",15)))*.3+
                              adjustment+(3 if new and model["runs"] else 0),1)


def shortlist(eligible,model,cap,offset):
    """Defer overlapping result sets, then fill missing families without dropping slots."""
    chosen=[]
    early=[]
    overlaps=[]
    duplicates=set()
    for i,st in enumerate(eligible):
        key=st["id"]
        family="archive" if st["mode"]=="archive" else st["source"]
        same=family in early
        if i>=offset:
            a=model["trails"].get(key,set())
            if len(a)>=3:
                for other in chosen:
                    b=model["trails"].get(other["id"],set())
                    if other["lang"]!=st["lang"] or len(b)<3:continue
                    fraction=len(a&b)/len(a|b)
                    if fraction>=.60:
                        duplicates.add(key)
                        if len(overlaps)<6:overlaps.append(dict(a=other["term"],b=st["term"],percent=round(100*fraction)))
                        break
            if key in duplicates or same:continue
        chosen.append(st)
        early.append(family)
        if len(chosen)>=cap:break
    for st in sorted(eligible,key=lambda v:v["id"] in duplicates):
        if len(chosen)>=cap:break
        if st not in chosen:chosen.append(st)
    return [st["id"] for st in chosen],overlaps


def history_overlap(logs,model):
    # Only IDs retained in the receipts can be compared.
    by_id={s["id"]:s for h in logs for s in h.get("steps",[])}
    rows=[(k,v) for k,v in model["trails"].items() if len(v)>=3]
    pairs=[]
    for i,(k,a) in enumerate(rows):
        for j,b in rows[:i]:
            x,y=by_id[k],by_id[j]
            if x["term"]==y["term"] or x["lang"]!=y["lang"]:continue
            ratio=len(a&b)/len(a|b)
            if ratio>=.60:pairs.append(dict(a=x["term"],b=y["term"],percent=round(100*ratio)))
    return sorted(pairs,key=lambda x:-x["percent"])[:6]
