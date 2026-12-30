"""Data center: local previews, searchable evidence and explicit, bounded reads."""
import math
import time
from . import pulse, learning, sources, base, catalog, comment_access, decisions, evidence, forecast, intelligence, metrics, performance, revisions, rivals, strategy as st, thumbnails




def references(p,r,ctx):
    peers={v["id"]:v for v in r["peers"]}
    refs={}
    for v in r["videos"]:
        if not catalog.VID.fullmatch(v["id"]) or not v["cid"] or v["format"]=="post":
            continue
        proof=peers.get(v["id"],{})
        probe=ctx["imports"]["items"].get(v["id"],{})
        probe_at=probe.get("commentsAt",0) if probe.get("cid")==v["cid"] else 0
        refs[v["id"]]=dict(v,scope=r["scope"],probeAt=probe_at,topics=sorted(set(v["primary"]+v["secondary"])),
                       at=proof.get("at"),views=proof.get("views"),image=bool(thumbnails.read(p,v["id"])))
    return refs


def make_plan(p,d,refs,store,now):
    limit=d.get("limit",5)
    if type(limit) is not int or limit not in (0,5,10,20,50):raise ValueError("Invalid budget")
    if comment_access.status()=="missing":limit=0
    refresh=d.get("refresh") is True
    targets=d.get("targets","all")
    if targets not in ("all","own","peers"):raise ValueError("Invalid group")
    metadata,images=[],[]
    queue={True:[],False:[]}
    for vid,v in sorted(refs.items()):
        if targets!="all" and v["own"]!=(targets=="own"):continue
        row=store["items"].get(vid,{})
        if row.get("cid") not in (None,v["cid"]):raise ValueError("Channel mismatch")
        if refresh or row.get("unavailable") or not row.get("at") or now-row["at"]>=evidence.DAY:
            metadata.append(vid)
        last_thread=max(row.get("commentsAt",0),row.get("blockedAt",0),v.get("probeAt",0))
        if (row.get("commentCount")!=0 or vid in metadata) and (refresh or not last_thread or now-last_thread>=evidence.DAY):
            queue[v["own"]].append((last_thread,-int(row.get("commentCount") or 0),vid))
        if not v["image"] and d.get("images",True) is True:images.append(vid)
    # Alternate owner/peer channels so a small budget does not starve one side.
    threads=[]
    for group in queue.values():group.sort(reverse=True)
    while len(threads)<limit and any(queue.values()):
        for group in queue.values():
            if group and len(threads)<limit:threads.append(group.pop()[2])
    batches=math.ceil(len(metadata)/50)
    units=batches+len(threads)+int(bool(batches or threads))
    plan=dict(scope=d.get("scope","direct"),metadata=metadata,threads=threads,images=images,units=units,batches=batches)
    plan["key"]=revisions.fingerprint([p["channel_id"],plan,store["revision"],targets,limit,refresh])
    return plan


def archive(p,r,ctx,refs,store):
    rows=[]
    items=store["items"]
    for vid in sorted(set(refs)|set(items)):
        record=items.get(vid,{})
        v=refs.get(vid,{})
        if not v and not record.get("own") and record.get("scope")!=r["scope"]:continue
        note=ctx["book"]["media"].get(vid,{})
        note=sources.combine({},v.get("cid"),note,ctx["imports"]["items"].get(vid))
        entry={**v,**record}
        if v.get("probeAt",0):
            entry["commentsAt"]=max(entry.get("commentsAt",0),v["probeAt"])
            if v["probeAt"]>=entry.get("blockedAt",0):entry.pop("blockedAt",None)
        seen={base.key(s) for s in record.get("comments",[])}
        if v:
            entry.update(format=v["format"],topics=v["topics"],signal=v.get("signal"),primary=v["primary"],secondary=v["secondary"])
        entry.update(active=bool(v),image=bool(thumbnails.read(p,vid)),manual=note.get("description",""),
                     transcript=note.get("transcript",""),manualComments=[s for s in note.get("comments","").splitlines() if s and base.key(s) not in seen],
                     description=record.get("description",""),comments=record.get("comments",[]))
        if not entry.get("format"):entry["format"]="live" if entry.get("live") else "unknown"
        rows.append(entry)
    return sorted(rows,key=lambda x:(not x["active"],not x["own"],-int(x.get("at") or 0),x["title"]))


def checkpoints(rows,launch,store,now):
    data=[]
    for v in rows:
        if not v["own"] or v["format"]=="live":continue
        pub=store["items"].get(v["id"],{}).get("published")
        if not pub:
            # Date-only Studio exports cannot give an hourly release clock.
            exact=base.local_time(v.get("published"),"UTC")
            pub=int(exact.timestamp()) if exact else None
        slots={**store["launch"].get(v["id"],{}),**launch.get(v["id"],{})}
        cells=[]
        for h,tolerance in performance.TARGETS.items():
            value=slots.get(str(h))
            status=("near" if value.get("approximate") else "exact") if value else (
                   "unknown" if not pub else "missing" if now>pub+h*3600+tolerance*60 else "pending")
            cells.append(dict(hours=h,state=status,**(value or {})))
        data.append(dict(id=v["id"],title=v["title"],published=pub,cells=cells))
    return sorted(data,key=lambda x:-(x["published"] or 0))


def run(p,action,d):
    if p["slug"]=="demo" or not p.get("channel_id"):
        if action=="hub":return dict(demo=True)
        raise ValueError("Select a real channel")
    options={k:d[k] for k in ("window","goal","scope") if k in d}
    store=evidence.book(p)
    now=int(time.time())
    r,ctx,launch=decisions.analyze(p,options,decisions.book(p))
    refs=references(p,r,ctx)
    plan=make_plan(p,d,refs,store,now)
    if action=="hub_plan":
        if d.get("online"):raise ValueError("Preview is local only")
        return plan
    if action!="hub":
        stopping=action=="hub_tracking" and d.get("enabled") is False
        if d.get("channel_id")!=p["channel_id"] or (not stopping and d.get("key")!=plan["key"]):
            raise ValueError("پیش‌نمایش تغییر کرد. دوباره بارگذاری کن. / Refresh the preview.")
        progress=d.get("_progress") or (lambda *args:None)
        if action=="hub_sync":
            if d.get("online") is not True:raise ValueError("Explicit read required")
            evidence.enrich(p,store,refs,plan,progress)
        elif action=="hub_inspect":
            evidence.inspect(p,store,refs,progress)
        elif action=="hub_tracking":
            enabled=d.get("enabled")
            if type(enabled) is not bool or (enabled and d.get("online") is not True):
                raise ValueError("Explicit opt-in required")
            if enabled and pulse.status(pulse.book(p),now)=="running":
                raise ValueError("پایش مستقل فعال است. / Background tracking is already running.")
            store["tracking"]=dict(enabled=enabled,next=now if enabled else None)
            evidence.save(p,store)
        else:raise ValueError("Invalid operation")
        return run(p,"hub",{k:v for k,v in d.items() if k not in ("key","online","_progress")})
    if d.get("online"):raise ValueError("Preview is local only")
    rows=archive(p,r,ctx,refs,store)
    active=[v for v in rows if v["active"]]
    quality=dict(total=len(active),own=sum(v["own"] for v in active),channels=r["channels"],
                 metadata=sum(bool(store["items"].get(v["id"],{}).get("at")) and not v.get("unavailable") for v in active),
                 fresh=sum(not v.get("unavailable") and 0<=now-store["items"].get(v["id"],{}).get("at",0)<evidence.DAY for v in active),
                 formats=sum(v["format"]!="unknown" for v in active),
                 images=sum(v["image"] for v in active),visual=sum(bool(v.get("visual")) for v in active),
                 comments=sum(bool(v.get("commentsAt") or v["manualComments"]) for v in active),
                 transcript=sum(bool(v["transcript"]) for v in active))
    win=next((x for x in ctx["records"] if x.get("start") and
              metrics.window_key(x)==r["window"]),{})
    own=st.own_rows(p,win)
    st.benchmark(own)
    state=rivals.state(p)
    return dict(pulse=pulse.summary(p,r,ctx,launch,now),learning=learning.report(p,r,ctx,rows),revision=r["revision"],accuracy=forecast.summarize(p,r,ctx,store["items"]),
                access=comment_access.status(),plan=plan,quality=quality,archive=rows,needs=r["needs"],scope=r["scope"],goal=r["goal"],
                windows=r["windows"],window=r["window"],checkpoints=checkpoints(rows,launch,store,now),
                tracking=store["tracking"],last=store.get("last"),analysis=store.get("analysis"),
                checks=intelligence.validate(p,r,ctx,now),comparison=intelligence.compare_visual(own,r["peers"],store["items"]),
                trends=intelligence.trends(r["peers"],store["items"],state,now,ctx["vocab"]))
