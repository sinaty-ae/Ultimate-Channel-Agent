"""Channel-scoped local production board, independent of the legacy draft and forecasts."""
from copy import deepcopy
from datetime import datetime
import json
import re
import time
from uuid import uuid4
from . import agenda,base,board_recovery,caption_track,catalog,creator_brief,decisions,editing_kit,idea_evidence,lesson_briefs,lesson_hands,narration,local_binding,pilot,pulse,release_kit as kit,release_match,research_plan,revisions,scratchpad,storyboard,workspace

STAGES=("idea","writing","ready","linked","archived")
TYPES=("short","long","post")
FIELDS=dict(title=200,titleB=200,thumb=120,thumbB=120,topic=250,hook=1200,script=40000,
            cta=800,description=5000,chapters=3500,tags=500,sources=6000,notes=10000)
FLAGS=("captions","reviewed")
MAX_CARDS=250
ID=re.compile(r"[a-f0-9]{32}")


class EditConflict(ValueError):
    """The failed write and this read-only snapshot share the same board revision."""
    def __init__(self, p, db, now, request):
        super().__init__("میز تولید تغییر کرده. نوشته را بازبینی کن. / Board changed. Review your edits.")
        uid=request.get("id") if request["op"]=="edit" else None
        row=next((x for x in db["cards"] if x["id"]==uid),None)
        self.snapshot=dict(board=desk(p,db,now), channel=p["channel_id"], id=uid,
                           current=detail(p,db,row) if row else None)


def path(p):
    return base.profile_dir(p["slug"])/"production.json"


def book(p):
    try:
        obj=base.read(path(p),dict(schema=1,channel=p["channel_id"],slug=p["slug"],revision=0,cards=[],history={},log=[]))
    except (ValueError,RecursionError) as exc:
        raise board_recovery.Damaged("مشکل در خواندن میز تولید / Unreadable production board") from exc
    if local_binding.pending(p,obj):raise local_binding.Unassigned("Review drafts from before the channel was linked.")
    return board_recovery.validate(p,obj)


def clean(d):
    result={}
    for k,n in FIELDS.items():
        v=d.get(k,"")
        if not isinstance(v,str) or len(v)>n or "\x00" in v:
            raise ValueError("فیلد نامعتبر / Invalid field "+k+" · "+str(n))
        result[k]=v.strip()
    if not base.words(result["title"]):raise ValueError("عنوان را وارد کن. / Enter a title.")
    for k in FLAGS:
        if type(d.get(k,False)) is not bool:raise ValueError("Invalid flag")
        result[k]=d.get(k,False)
    if d.get("format") not in TYPES:raise ValueError("Invalid format")
    result["format"]=d["format"]
    return result


def sources(p,d,*,history=None):
    args=dict(scope=d.get("scope") or "direct",goal=d.get("goal") or decisions.book(p)["goal"],window=d.get("window",""))
    result,ctx,_=decisions.analyze(p,args,decisions.book(p))
    peers={x["id"]:x for x in result["peers"]}
    ideas=[]
    for item in result["ideas"][:40]:
        ideas.append(dict(key=item["key"],topic=item["name"],title=item["title"],hook=item["hook"],
            thumb=item["cover"][0],thumbB=item["cover"][1] if len(item["cover"])>1 else "",
            notes="\n".join(item["outline"]),pack=item["pack"],opportunity=item["opportunity"],
            certainty=item["certainty"],coverage=item["coverage"],proof=len(item["videos"]),
            window=result["window"],goal=result["goal"],scope=result["scope"]))
        ideas[-1]["evidence"]=idea_evidence.explain(item,result,ctx,peers)
        if p["lang"]=="fa" and ctx.get("poker"):
            lesson_briefs.apply(ideas[-1])
            ideas[-1]["bundleId"]=revisions.fingerprint(ideas[-1]["pack"])
            narration.lesson(p,ideas[-1])
    fields=workspace.draft(p).get("fields",{})
    draft={k:v for k,v in fields.items() if k in FIELDS}
    out=dict(ideas=ideas,evidence=idea_evidence.breakdown(ideas),draft=draft,
                research=research_plan.report(p,ideas,result["peers"],ctx),
                showdowns=lesson_hands.examples() if ctx["poker"] else [],
                goal=result["goal"],window=result["window"],scope=result["scope"])
    if history is not None:
        from . import idea_history,editorial
        out["history"]=idea_history.report(p,ideas,ctx,*history)
        out["ownCoverage"]=idea_history.coverage(out["history"])
        out["priority"]=editorial.rank(p,ideas,out["history"],history[0])
    return out


def summary(c):
    return {k:c.get(k) for k in ("id","stage","format","title","thumb","updated","created","slot","video","origin","topic")}


def find(db,uid):
    c=next((x for x in db["cards"] if x["id"]==uid),None)
    if not c:raise ValueError("پروژه پیدا نشد. / No such project.")
    return c


def visible(c):
    return {k:v for k,v in c.items() if k not in ("known","track","trial")}


def zone_for(p):
    return pulse.book(p)["schedule"]["zone"] if p.get("channel_id") and p["slug"]!="demo" else p["zone"]


def calendar_bridge(p,plans,events):
    # Day-only plans belong to the channel's calendar. Never infer a UTC time for them.
    by_day={}
    for project in plans:
        for slot in project["slots"]:
            by_day.setdefault(slot["date"],[]).append(dict(title=slot["title"],format=slot["format"]))
    open_events=[]
    for event in events:
        event["coincidences"]=0
        if event["stage"]=="linked":continue
        event["coincidences"]=len(by_day.get(event["channel"][:10],[]))
        open_events.append({k:event[k] for k in ("id","title","channel","format","overdue","coincidences")})
    return dict(zone=p["zone"],events=open_events)


def shared_agenda(p,existing):
    try:db=book(p)
    except local_binding.Unassigned:
        return dict(existing,production=dict(zone=p["zone"],events=[],pending=True))
    except board_recovery.Damaged:
        return dict(existing,production=dict(zone=p["zone"],events=[],damaged=True))
    events=agenda.agenda(db["cards"],zone_for(p),p["zone"],int(time.time()))
    return dict(existing,production=calendar_bridge(p,existing["calendar"],events))


def queue_summary(card,event):
    info=summary(card)
    closed=card["stage"] in ("linked","archived")
    missing=[] if closed else [key for key,ok in kit.required_fields(card).items() if not ok]
    overdue=bool(event and event["overdue"])
    collisions=len(event["conflicts"]) if event else 0
    if closed:step=card["stage"]
    elif overdue:step="overdue"
    elif collisions:step="conflict"
    elif missing:step=next(k for k in ("title","hook","script","summary","reviewed") if k in missing)
    elif card["stage"]!="ready":step="readyCheck"
    elif not event:step="plan"
    else:step="scheduled"
    return dict(info,queue=dict(next=step,missing=missing,overdue=overdue,conflicts=collisions,active=not closed))


def desk(p,db,now):
    zone=zone_for(p)
    cards=sorted(db["cards"],key=lambda x:-x["updated"])
    events=agenda.agenda(cards,zone,p["zone"],now)
    from . import rehearsal
    packages=[] if rehearsal.ACTIVE.get() is not None else decisions.calendar(decisions.book(p))
    calendar_bridge(p,packages,events)
    by_id={x["id"]:x for x in events}
    return dict(scratch=scratchpad.listing(p,db),ownTopics=creator_brief.topics(p),packages=packages,revision=db["revision"],
                cards=[queue_summary(c,by_id.get(c["id"])) for c in cards],events=events,zone=zone,
                channelZone=p["zone"],zones=agenda.zones(p,zone),now=now,history=db["log"][-30:][::-1],
                today=str(datetime.fromtimestamp(now,base.tz(zone)).date()),limits=FIELDS)


def detail(p,db,c):
    snapshots=db["history"].get(c["id"],[])
    trial=pilot.result(p,c,int(time.time()),pilot.context(p)) if c.get("trial") else None
    return dict(card=visible(c),trial=trial,track=caption_track.summary(c["track"],c) if c.get("track") else None,
                story=storyboard.preview(p,c),check=kit.preflight(p,c,db["cards"]),
                versions=[dict(key=x["key"],at=x["at"],title=x["card"]["title"],op=x["op"],
                    stage=x["card"]["stage"]) for x in snapshots[::-1]])


def revision(db,c,key):
    entry=next((x for x in db["history"].get(c["id"],[]) if x["key"]==key),None)
    if not entry:raise ValueError("نسخه در دسترس نیست. / Version unavailable.")
    return entry


def revision_preview(db,c,key):
    entry=revision(db,c,key)
    past=entry["card"]
    fields=[dict(field=k,current=c[k],previous=past[k]) for k in FIELDS if c[k]!=past[k]]
    changes=[k for k in ("stage","format","slot","video","trial","track",*FLAGS)
             if c.get(k)!=past.get(k)]
    return dict(revision=db["revision"],id=c["id"],version=entry["key"],at=entry["at"],
                op=entry["op"],fields=fields,changes=changes,stage=past["stage"],
                format=past["format"],editable=c["stage"] not in ("linked","archived"))


def save_previous(db,c,now,op):
    versions=db["history"].setdefault(c["id"],[])
    versions.append(dict(key=uuid4().hex,card=deepcopy(c),at=now,op=op))
    del versions[:-12]


def allocate(p,db,fields,now,known,origin=None):
    if len(db["cards"])>=MAX_CARDS:raise ValueError("سقف ۲۵۰ پروژه / Project limit reached")
    if any(x["stage"] not in ("archived","linked") and x["format"]==fields["format"]
            and base.key(x["title"])==base.key(fields["title"]) for x in db["cards"]):
        raise ValueError("این عنوان با همین قالب در صف است. / Already in production.")
    row=dict(clean(fields),id=uuid4().hex,calendar_uid_version=2,stage="idea",slot=None,video=None,created=now,updated=now,known=known,origin=origin)
    db["cards"].insert(0,row)
    return row


def valid_link(p,db,c,vid):
    library=kit.library(p)[1]
    if not vid or vid not in library or c["format"]=="post" or library[vid]["format"]!=c["format"]:
        raise ValueError("ویدیو و قالب باید با پروژه و کانال یکی باشند. / Pick a matching upload and format.")
    if any(x.get("video")==vid and x["id"]!=c["id"] for x in db["cards"]):
        raise ValueError("ویدیو قبلاً متصل شده. / Already linked.")


def change(p,db,d,now):
    op=d.get("op")
    if op in ("new","bundle","idea","pieces"):
        known=list(kit.library(p)[1])
        if op=="new":return allocate(p,db,clean(d["fields"]),now,known)
        angle=d.get("angle")
        proposed=sources(p,d,history=(db["cards"],now)) if angle else sources(p,d)
        ideas=proposed["ideas"]
        idea=next((x for x in ideas if x["key"]==d.get("key")),None)
        if not idea or revisions.fingerprint(idea)!=d.get("proof"):
            raise ValueError("پیشنهاد تغییر کرده. دوباره بازش کن. / Reopen the changed idea.")
        origin={k:idea[k] for k in ("key","window","goal","scope","certainty","opportunity","proof")}
        if "evidence" in idea:origin["signal"]=idea_evidence.brief(idea["evidence"])
        indices=list(range(len(idea["pack"]))) if op=="bundle" else [0]
        if op=="pieces":
            indices=d.get("indices")
            if (not isinstance(indices,list) or not indices or len(indices)>len(idea["pack"])
                or any(type(i) is not int or not 0<=i<len(idea["pack"]) for i in indices)
                or len(set(indices))!=len(indices)):
                raise ValueError("موردهای بسته را انتخاب کن. / Select distinct pieces.")
            indices=sorted(indices)
        selected=None
        if angle:
            if op!="pieces" or len(indices)!=1 or angle not in ("long","short"):raise ValueError("Invalid suggestion")
            selected=proposed["priority"][idea["key"]]["angles"].get(angle)
            if not selected or selected["index"]!=indices[0] or selected["proof"]!=d.get("angleProof"):
                raise ValueError("شواهد تغییر کرده. پیشنهاد را دوباره ببین. / Reopen the changed suggestion.")
            origin["angle"]={k:selected[k] for k in ("id","style","above","total","mark")}
        origin["plan"]=idea.get("bundleId") or revisions.fingerprint(idea["pack"])
        if any((row.get("origin") or {}).get("plan")==origin["plan"] and row["origin"].get("index") in indices
               and row["stage"] not in ("archived","linked") for row in db["cards"]):
            raise ValueError("یک مورد از این بسته در صف است. / One of these pieces is active.")
        if len(indices)>1:
            origin.update(set=uuid4().hex,size=len(indices))
        rows=[]
        for i in indices:
            k=idea["pack"][i]
            fields=dict(topic=idea["topic"],title=k["title"],format=k["format"],notes=idea["notes"])
            if not i:fields.update(hook=idea["hook"],thumb=idea["thumb"],thumbB=idea["thumbB"],titleB=idea.get("titleB",""))
            fields.update({key:k[key] for key in ("hook","script","notes","description","cta","titleB","thumb","thumbB") if key in k})
            if selected:
                fields.update(titleB=k["title"],title=selected["title"],hook=selected["hook"])
            rows.append(allocate(p,db,fields,now,known,dict(origin,index=i,offset=indices.index(i) if op=="pieces" else k["offset"])))
        return rows[0]
    c=find(db,d.get("id"))
    saved=deepcopy(c)
    if op=="edit":
        fields=clean(d["fields"])
        if c["stage"] in ("linked","archived"):raise ValueError("ابتدا پروژه را به صف برگردان. / Reopen the project first.")
        if any(fields[k]!=c[k] for k in ("title","format","script","hook","thumb","description","chapters","cta","tags","sources")):
            fields["reviewed"]=False
        if fields["format"]=="post" and c.get("track"):
            raise ValueError("پیش از تبدیل به پست، زیرنویس را جدا کن. / Detach subtitles before switching to post.")
        if fields["format"]!=c["format"] or fields["script"]!=c["script"]:
            fields["captions"]=False
        if c["stage"]=="ready" and not fields["reviewed"]:c["stage"]="writing"
        c.update(fields)
        if c["stage"]=="idea":c["stage"]="writing"
    elif op=="slot":
        if c["stage"] in ("linked","archived"):raise ValueError("Inactive project")
        zone=d.get("zone")
        if zone not in agenda.zones(p,zone_for(p)):raise ValueError("Invalid time zone")
        when=agenda.slot(d.get("day",""),d.get("clock",""),zone,d.get("fold"))
        if when and when["at"]<=now:raise ValueError("زمان آینده را انتخاب کن. / Choose a future time.")
        if when and d.get("batch") is True:
            batch=c.get("origin") or {}
            if not batch.get("set"):raise ValueError("No bundle")
            from datetime import date,timedelta
            for other in db["cards"]:
                o=other.get("origin") or {}
                if other is c or o.get("set")!=batch["set"] or other["stage"] in ("linked","archived"):continue
                day=str(date.fromisoformat(when["day"])+timedelta(days=o["offset"]-batch["offset"]))
                planned=agenda.slot(day,when["clock"],zone,d.get("fold"))
                if planned["at"]<=now:raise ValueError("یک موعد گذشته است. / An event is in the past.")
                if other["slot"] and other["slot"]!=planned:raise ValueError("یکی از قسمت‌ها از قبل برنامه دارد. / An item already has a slot.")
                if not other["slot"]:
                    save_previous(db,other,now,op)
                    other.update(slot=planned,updated=now)
        c["slot"]=when
    elif op=="stage":
        state=d.get("stage")
        if state not in STAGES or state=="linked" or c["video"]:raise ValueError("Check stage or unlink the upload first.")
        if state=="ready" and kit.preflight(p,c,db["cards"])["required"]:
            raise ValueError("موارد ضروری بازبینی را کامل کن. / Complete the required checks.")
        c["stage"]=state
    elif op=="restore":
        target=revision(db,c,d.get("version"))["card"]
        if target.get("video"):valid_link(p,db,target,target["video"])
        c.clear()
        c.update(deepcopy(target))
    elif op in ("register_trial","withdraw_trial"):
        pilot.register(p,c,d,now)
    elif op in ("attach_track","detach_track"):
        caption_track.update(c,d,now)
    elif op=="link":
        vid=d.get("video")
        if vid:
            if c["stage"] in ("linked","archived"):raise ValueError("Reopen first")
            valid_link(p,db,c,vid)
            c.update(stage="linked",video=vid)
        else:
            if not c["video"]:raise ValueError("No link")
            c.update(stage="writing",video=None)
    else:raise ValueError("Unknown board action")
    if c["stage"] not in ("archived","linked") and any(
        x["id"]!=c["id"] and x["stage"] not in ("archived","linked") and c["format"]==x["format"]
        and base.key(c["title"])==base.key(x["title"]) for x in db["cards"]):
        raise ValueError("پروژه‌ای با همین عنوان و قالب در صف است. / Duplicate active title and format.")
    save_previous(db,saved,now,op)
    c["updated"]=now
    return c


def slot_preview(p,db,d,now):
    """Apply the same scheduling rules to a disposable in-memory board."""
    if d.get("channel_id")!=p["channel_id"] or type(d.get("expected")) is not int or d["expected"]!=db["revision"]:
        raise ValueError("تقویم تغییر کرده. دوباره بازش کن. / Calendar changed. Reload first.")
    if not d.get("day") or not d.get("clock"):
        raise ValueError("هم تاریخ و هم ساعت را وارد کن. / Enter date and time.")
    trial=dict(db,cards=[dict(c) for c in db["cards"]],history={})
    focus=change(p,trial,dict(d,op="slot"),now)
    bundle=(focus.get("origin") or {}).get("set") if d.get("batch") is True else None
    ids={c["id"] for c in trial["cards"] if c is focus or
         bundle and (c.get("origin") or {}).get("set")==bundle and c["stage"] not in ("linked","archived")}
    names={c["id"]:c["title"] for c in trial["cards"]}
    schedule_zone=zone_for(p)
    dates=agenda.agenda(trial["cards"],schedule_zone,p["zone"],now)
    calendar_bridge(p,decisions.calendar(decisions.book(p)),dates)
    zones=list(dict.fromkeys([d["zone"],schedule_zone,p["zone"]]+(["Europe/Stockholm","Asia/Tehran"] if p["lang"]=="fa" else ["UTC"])))
    times=[]
    others=[x["at"] for x in dates if x["id"] not in ids and x["stage"]!="linked"]
    for row in dates:
        if row["id"] not in ids:continue
        views=[dict(zone=z,day=datetime.fromtimestamp(row["at"],base.tz(z)).strftime("%Y-%m-%d %H:%M")) for z in zones]
        times.append(dict(id=row["id"],title=row["title"],at=row["at"],times=views,dayPlans=row["coincidences"],
                conflicts=[names[uid] for uid in row["conflicts"]]))
    conflicts=sum(bool(x["conflicts"]) for x in times)
    alternatives=[]
    if conflicts and len(times)==1:
        for i in range(1,17):
            for direction in (1,-1):
                at=focus["slot"]["at"]+i*direction*900
                if at<=now or any(abs(at-x)<3600 for x in others):continue
                local=datetime.fromtimestamp(at,base.tz(d["zone"]))
                pick=dict(day=str(local.date()),clock=local.strftime("%H:%M"),fold=str(local.fold),at=at)
                if pick["day"]==d["day"]:alternatives.append(pick)
            if len(alternatives)>=3:break
    return dict(times=times,conflicts=conflicts,alternatives=alternatives[:3],revision=db["revision"])


def snapshot_dir(p):
    folder=path(p).parent/"production-copies"
    if folder.resolve()!=folder:raise ValueError("Invalid archive")
    return folder


def snapshot(p,db,now,reason):
    dest=snapshot_dir(p)/(str(now)+"-"+uuid4().hex+".json")
    base.save(dest,dict(at=now,reason=reason,count=len(db["cards"]),digest=revisions.fingerprint(db),board=db))
    return dest.stem


def copies(p):
    return [x.stem for x in sorted(snapshot_dir(p).glob("*.json"),reverse=True)
            if x.is_file() and x.resolve()==x and re.fullmatch(r"[0-9]{10,12}-[a-f0-9]{32}",x.stem)]


def read_copy(p,key):
    return board_recovery.archive(p,key)


def copy_label(card):
    return {k:card[k] for k in ("title","format","stage")} if card else None


def diff(db,copy):
    current={x["id"]:x for x in db["cards"]}
    prior={x["id"]:x for x in copy["board"]["cards"]}
    items=[]
    for uid in dict.fromkeys([*prior,*current]):
        a,b=current.get(uid),prior.get(uid)
        earlier=copy["board"]["history"].get(uid,[])
        history=db["history"].get(uid,[])!=earlier
        action="add" if not a else "drop" if not b else "change" if a!=b else "history" if history else "same"
        keys=[k for k in (*FIELDS,*FLAGS,"format","stage","slot","video","trial","track","origin")
              if a and b and a.get(k)!=b.get(k)]
        if history:keys.append("history")
        items.append(dict(id=uid,action=action,keys=keys,
            current=copy_label(a),prior=copy_label(b)))
    counts={k:sum(item["action"]==k for item in items) for k in ("add","drop","change","history","same")}
    return dict(**counts,items=items,revision=db["revision"],
                proof=copy["digest"],unassigned=copy.get("unassigned",False),at=copy["at"],reason=copy["reason"],count=len(prior))


def copy_text(p,db,d):
    saved=read_copy(p,d.get("copy"))
    if d.get("proof")!=saved["digest"]:
        raise ValueError("نسخه را دوباره بررسی کن. / Preview the backup again.")
    card=find(saved["board"],d.get("id"))
    fields={key:card[key] for key in (*FIELDS,"format")}
    # This is an unsigned new draft. It cannot inherit scheduling, trial or review state.
    fields.update(captions=False,reviewed=False)
    return dict(revision=db["revision"],fields=fields)


def run(p,action,d):
    if d.get("online"):raise ValueError("Local production only")
    if action=="ledger":
        from . import ledger
        return ledger.report(p,d)
    if action=="production_groups":
        from . import group_lab
        return group_lab.review(p,d)
    if action=="production_watch":
        from . import duration_peers
        return duration_peers.review(p,d)
    if action=="production_retention":
        from . import retention_lab
        return retention_lab.review(p,d)
    if action=="production_flow":
        from . import subscriber_flow
        return subscriber_flow.review(p,d)
    if action=="production_sources":
        from . import report_sources
        return report_sources.review(p,d)
    if action=="production_hand":return lesson_hands.compare(d)
    if action in ("production_lookup","production_passage"):
        from . import archive_search
        return archive_search.inspect(p,d) if action=="production_lookup" else archive_search.passage(p,d)
    now=int(time.time())
    if action=="production_bind":return local_binding.transfer(p,d.get("kind"),now,d)
    try:db=book(p)
    except local_binding.Unassigned:
        if action!="production":raise
        return dict(rescue=True,binding=local_binding.transfer(p,"board"),zone=p["zone"])
    except board_recovery.Damaged:return board_recovery.rescue(p,action,d,now)
    if action=="production_calendar_preview":
        if d.get("channel_id")!=p["channel_id"] or d.get("expected")!=db["revision"]:
            raise ValueError("تقویم را دوباره باز کن. / Reload calendar first.")
        events=desk(p,db,now)["events"]
        return dict(events=agenda.upcoming(p,events,now,db["revision"]),omitted=sum(
                    x["stage"]=="linked" or x["at"]<now for x in events))
    if action=="production_index":
        if d.get("channel_id")!=p.get("channel_id"):
            raise ValueError("کانال تغییر کرده است. / Channel changed.")
        if d.get("section")=="uploads" and p.get("channel_id") and p["slug"]!="demo":
            rows,library=kit.library(p)
            items=sorted(library.values(),key=lambda v:(-(v.get("published") or 0),v["id"]))
            return [{k:v[k] for k in ("id","title","format")} for v in items]
        if d.get("section")=="projects":
            return [{k:c[k] for k in ("id","title","format","stage")}
                for c in sorted(db["cards"],key=lambda c:(c["stage"]=="archived",-c["updated"],c["id"]))]
        raise ValueError("Invalid local index")
    if action=="production_opening":
        from . import opening
        return opening.inspect(p,d,find(db,d["id"]) if d.get("id") else {})
    if action=="production_audience":
        from . import audience_plan
        return audience_plan.review(p,d,db["cards"])
    if action=="production_brief":return creator_brief.preview(p,d,db["cards"])
    if action=="production_slot_preview":return slot_preview(p,db,d,now)
    if action=="production_scratch":return scratchpad.run(p,db,d,now)
    if action=="production":return desk(p,db,now)
    if action=="production_compare":
        from . import idea_compare
        return idea_compare.compare(sources(p,d)["ideas"],d)
    if action=="production_ideas":
        from . import idea_compare
        result=sources(p,d,history=(db["cards"],now))
        result["pairs"]=idea_compare.options(result["ideas"])
        result["ideas"]=[dict(x,digest=revisions.fingerprint(x),plan=x.get("bundleId") or revisions.fingerprint(x["pack"])) for x in result["ideas"]]
        return result
    if action=="production_trial_preview":return pilot.preview(p,find(db,d.get("id")),now)
    if action=="production_pair":
        from . import upload_pair
        return upload_pair.inspect(p,kit.results(p,db["cards"],now),d)
    if action=="production_review":
        from . import milestones,upload_sequence
        videos=kit.results(p,db["cards"],now)
        return dict(videos=videos,sequence=upload_sequence.report(videos),asOf=now,upcoming=milestones.upcoming(videos,now),revision=db["revision"],trials=pilot.report(p,db["cards"],now),
                    suggestions=release_match.report(db["cards"],videos,now))
    if action=="production_link_options":
        c=find(db,d.get("id"))
        videos=kit.results(p,db["cards"],now)
        by_id={x["id"]:x for x in videos}
        options=release_match.choices(c,videos,now)
        return dict(revision=db["revision"],options=[dict(x,**{k:by_id[x["video"]][k] for k in ("id","format","published","title")}) for x in options])
    if action=="production_open":
        return dict(detail(p,db,find(db,d.get("id"))),revision=db["revision"])
    if action=="production_copies":
        return dict(keys=copies(p),folder=str(snapshot_dir(p)),revision=db["revision"])
    if action=="production_copy_text":return copy_text(p,db,d)
    if action=="production_revision":return revision_preview(db,find(db,d.get("id")),d.get("version"))
    if action=="production_files":
        return dict(editing_kit.plan(p,find(db,d.get("id"))),revision=db["revision"])
    if action=="production_timing":
        c=find(db,d.get("id"))
        if c["format"]=="post":raise ValueError("Video only")
        if d.get("mode")=="timed":
            t=c.get("track")
            if not t or t["script"]!=caption_track.digest(c):raise ValueError("Review timed captions again.")
            cues=t["cues"]
        elif d.get("mode")=="draft":
            cues=storyboard.build(p,c)["cues"]
        else:raise ValueError("Choose timing source.")
        return dict(cues=cues,revision=db["revision"])
    if action=="production_caption_preview":
        t,preview=caption_track.propose(find(db,d.get("id")),d)
        return dict(preview,cues=t["cues"])
    if action=="production_preview":
        if d.get("copy"):return diff(db,read_copy(p,d["copy"]))
        fields=clean(d["fields"])
        uid=d.get("id")
        prior=find(db,uid) if uid else {}
        return kit.preflight(p,dict(fields,id=uid,track=prior.get("track")),db["cards"])
    if (action=="production_update" and d.get("channel_id")==p["channel_id"]
            and type(d.get("expected")) is int and 0<=d["expected"]<db["revision"]
            and d.get("op") in ("edit","new")):
        raise EditConflict(p,db,now,d)
    if action!="production_update" or d.get("channel_id")!=p["channel_id"] or type(d.get("expected")) is not int or d["expected"]!=db["revision"]:
        raise ValueError("اطلاعات تغییر کرده. متن را کپی و صفحه را تازه کن. / Board changed. Copy edits and reload.")
    op=d.get("op")
    if op=="editing_kit":return editing_kit.build(p,find(db,d.get("id")),d)
    if op in ("timed_srt","timed_shots"):
        body=caption_track.render(p,find(db,d.get("id")),op)
        if op=="timed_srt":return agenda.export(p,"Timed",body,"srt")
        return agenda.export(p,"ShotList",body)
    if op in ("calendar","export","story","subtitles"):
        if op=="calendar":
            events=desk(p,db,now)["events"]
            if "selection" in d:
                events=agenda.chosen(p,events,now,db["revision"],d["selection"])
            content=agenda.calendar(events,now,db["revision"])
            return agenda.export(p,"Calendar",content,"ics")
        c=find(db,d.get("id"))
        if op in ("story","subtitles"):
            sheet=storyboard.build(p,c)
            if op=="subtitles":return agenda.export(p,"Draft",storyboard.captions(sheet),"srt")
            return agenda.export(p,"Storyboard",storyboard.markdown(p,c,sheet))
        return agenda.export(p,"Production",kit.markdown(p,c,kit.preflight(p,c,db["cards"])))
    if op=="backup":
        return dict(copy=snapshot(p,db,now,"manual"))
    if op=="recover":
        copy=read_copy(p,d.get("copy"))
        if d.get("proof")!=copy["digest"] or d.get("confirmed") is not True:raise ValueError("Review and confirm this copy.")
        old=snapshot(p,db,now,"before_restore")
        db.update(cards=copy["board"]["cards"],history=copy["board"]["history"])
        c=None
    else:c=change(p,db,d,now)
    db["revision"]+=1
    db["log"]=(db["log"]+[dict(op=op,at=now,id=c["id"] if c else None,title=c["title"] if c else "")])[-120:]
    if len(json.dumps(db,ensure_ascii=False).encode())>30000000:raise ValueError("Board size limit reached")
    board_recovery.validate(p,db)
    response=desk(p,db,now)
    if c:response["focus"]=detail(p,db,c)
    else:response["before"]=old
    base.save(path(p),db)
    return response
