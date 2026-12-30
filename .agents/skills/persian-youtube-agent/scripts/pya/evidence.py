"""Channel-scoped local public evidence. Never overwrite manual notes or reports."""
import re
import time
from . import base, catalog, google, performance, rivals, thumbnails, vision
from http.client import HTTPException

DAY=86400


def location(p):
    return base.profile_dir(p["slug"])/"intelligence.json"


def book(p):
    data=base.read(location(p),None)
    if data is None:
        return dict(channel=p["channel_id"],revision=0,items={},launch={},tracking={})
    if data.get("channel")!=p["channel_id"]:
        raise ValueError("پروندهٔ داده برای کانال دیگری است. / Channel mismatch.")
    return data


def save(p,store):
    if not p["channel_id"] or p["channel_id"]!=store["channel"]:
        raise ValueError("Channel mismatch")
    store["revision"]+=1
    base.save(location(p),store)


def attach(v,cid,mine,cache,manual):
    """Enrich an in-memory copy, keeping report-period metrics intact."""
    item=cache.get(v["id"],{})
    if item.get("cid")!=cid or item.get("unavailable"):
        return manual
    note=dict(manual)
    if item.get("description") and not note.get("description"):
        note["description"]=item["description"]
    if item.get("comments"):
        note["comments"]="\n".join([*item["comments"],note.get("comments","")]).strip()
    if item.get("duration"):
        v["duration"]=item["duration"]
    if item.get("live"):
        v["live"]=True
    if item.get("hint"):
        v["hint"]=True
    if not mine and item.get("at",0)>v.get("at",0) and item.get("views") is not None:
        age=(item["at"]-item["published"])//DAY
        v.update(views=item["views"],at=item["at"],published=item["published"],
                 age=age,ageNow=(int(time.time())-item["published"])//DAY)
    return note


def parse(obj,cid,now):
    sn=obj.get("snippet",{})
    if (sn.get("channelId")!=cid or obj.get("status",{}).get("privacyStatus")!="public"
            or sn.get("liveBroadcastContent")=="upcoming"):
        return
    dt=base.local_time(sn.get("publishedAt"),"UTC")
    if not dt or dt.timestamp()>now:
        return
    stats=obj.get("statistics",{})
    def count(k):
        val=str(stats.get(k,""))
        return int(val) if re.fullmatch(r"[0-9]{1,18}",val) else None
    match=re.fullmatch(r"P(?:(\d+)D)?T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?",
                       obj.get("contentDetails",{}).get("duration",""))
    duration=sum(int(k or 0)*u for k,u in zip(match.groups(),(DAY,3600,60,1))) if match else None
    text=sn.get("description","")[:5000]
    title=sn.get("title","")[:180]
    hashes=list(dict.fromkeys(re.findall(r"#([\w\u200c]+)",title+" "+text)))[:40]
    return dict(cid=cid,title=title,description=text,hashtags=hashes,duration=duration or None,
                hint=any(x.lower() in ("short","shorts","شورت") for x in hashes),
                live=bool(obj.get("liveStreamingDetails") or sn.get("liveBroadcastContent")=="live"),
                published=int(dt.timestamp()),views=count("viewCount"),likes=count("likeCount"),
                commentCount=count("commentCount"),at=now,unavailable=False)


def record(p,store,ref,info):
    vid=ref["id"]
    row=store["items"].setdefault(vid,{})
    if row.get("cid")!=info["cid"] or row.get("published")!=info["published"]:
        # Metadata can arrive later than the locally analysed cover.
        same=row.get("cid")==info["cid"]
        visual=row.get("visual") if same else None
        row.clear()
        if visual:
            row["visual"]=visual
        store["launch"].pop(vid,None)
    if (not row.get("samples") and not ref["own"] and type(ref.get("views")) is int
            and ref.get("at") and info["published"]<=ref["at"]<info["at"]):
        row["samples"]=[[ref["at"],ref["views"]]]
    row.update(info,channel=ref["channel"],own=ref["own"],id=vid)
    if info["views"] is not None:
        samples=row.setdefault("samples",[])
        # Bound growth without throwing away older daily points.
        samples.append([info["at"],info["views"]])
        row["samples"]=list({t//(3600 if info["at"]-t<7*DAY else DAY):[t,n] for t,n in samples}.values())[-365:]
        if ref["own"]:
            performance.observe(store["launch"],vid,info["published"],info["at"],info["views"],"hub")
    return row


def comments(rows,vid):
    from .decisions import classify_comment
    result=[]
    seen=set()
    for entry in rows[:100]:
        sn=entry.get("snippet",{})
        detail=sn.get("topLevelComment",{}).get("snippet",{})
        if sn.get("videoId",vid)!=vid or detail.get("videoId",vid)!=vid:
            continue
        line=" ".join(detail.get("textDisplay","").split())[:600]
        key=base.key(line)
        if key and key not in seen and classify_comment(line) and not re.search(r"@\w{3,}|\+?\d[\d -]{8,}\d",line):
            seen.add(key)
            result.append(line)
    return result


def quota(error):
    return isinstance(error,google.GoogleError) and (error.status==429 or error.reason in
                                      ("quotaExceeded","rateLimitExceeded","dailyLimitExceeded"))


def enrich(p,store,refs,plan,progress):
    stats=dict(requests=0,received=0,comments=0,images=0,failed=0,quota=False,at=int(time.time()),
               issues=[],pages=0,filtered=0,skipped=0)
    def issue(stage,ids,reason,status=None):
        stats["failed"]+=1
        stats["issues"].append(dict(stage=stage,ids=ids,reason=reason,status=status,at=int(time.time())))
    if plan["units"]:
        reader,mine=rivals.get_reader(p)
        if not mine or mine["id"]!=p["channel_id"]:
            raise ValueError("Channel mismatch")
        stats["requests"]=1
    def request(endpoint,**args):
        stats["requests"]+=1
        try:
            return reader(endpoint,**args)
        except (ValueError,OSError) as exc:
            if isinstance(exc,google.AccessExpired):raise
            reason=exc.reason or "httpError" if isinstance(exc,google.GoogleError) else "network"
            issue(endpoint,[args["videoId"]] if "videoId" in args else args["id"].split(","),
                  reason,getattr(exc,"status",None))
            stats["quota"]=quota(exc)
            if isinstance(exc,google.GoogleError) and exc.reason=="commentsDisabled" and endpoint=="commentThreads":
                store["items"][args["videoId"]]["blockedAt"]=int(time.time())
    allowed=set(refs)-set(plan["metadata"])
    for offset in range(0,len(plan["metadata"]),50):
        if stats["quota"]:break
        ids=plan["metadata"][offset:offset+50]
        progress("videos",offset,len(plan["metadata"]))
        result=request("videos",part="snippet,contentDetails,statistics,status,liveStreamingDetails",id=",".join(ids))
        if result is None:continue
        byid={x["id"]:x for x in result if x.get("id") in ids}
        for vid in ids:
            ref=refs[vid]
            info=parse(byid.get(vid,{}),ref["cid"],int(time.time()))
            if not info:
                obj=byid.get(vid,{})
                reason=("notReturned" if not obj else "notPublic" if obj.get("status",{}).get("privacyStatus")!="public"
                        else "channelMismatch" if obj.get("snippet",{}).get("channelId")!=ref["cid"] else "notPublished")
                issue("videos",[vid],reason)
                if vid in store["items"]:store["items"][vid]["unavailable"]=True
                continue
            row=record(p,store,ref,info)
            row.update(scope=plan["scope"],format=ref["format"],topics=ref["topics"])
            allowed.add(vid)
            stats["received"]+=1
        save(p,store)
    for i,vid in enumerate(plan["threads"]):
        if stats["quota"]:break
        if vid not in allowed or store["items"][vid].get("commentCount")==0:
            stats["skipped"]+=1
            continue
        progress("comments",i,len(plan["threads"]))
        row=store["items"][vid]
        data=request("commentThreads",part="snippet",videoId=vid,maxResults=100,textFormat="plainText",order="time")
        if data is None:
            if stats["issues"][-1]["reason"] in ("keyInvalid","keyRestricted","ipRefererBlocked","apiKeyInvalid",
                    "publicKeyRequired","accessNotConfigured","insufficientPermissions","network"):
                stats["skipped"]+=len(plan["threads"])-i-1
                break
            continue
        stats["pages"]+=1
        lines=comments(data,vid)
        stats["filtered"]+=len(data)-len(lines)
        seen={base.key(line) for line in lines}
        previous=[line for line in row.get("comments",[]) if base.key(line) not in seen]
        row.pop("blockedAt",None)
        row.update(comments=(lines+previous)[:300],commentsAt=int(time.time()))
        stats["comments"]+=len(lines)
        if i%5==4:save(p,store)
    added={}
    for i,vid in enumerate(plan["images"]):
        if stats["quota"]:break
        if vid not in allowed:continue
        progress("images",i,len(plan["images"]))
        try:
            raw=thumbnails.download(vid)
            if raw:
                thumbnails.put(p,vid,raw)
                added[vid]=refs[vid]
                stats["images"]+=1
                continue
        except (OSError,ValueError,HTTPException):
            pass
        issue("images",[vid],"imageRead")
    store["last"]=stats
    store["reads"]=(store.get("reads",[])+[stats])[-12:]
    save(p,store)
    if added:
        inspect(p,store,added,progress)


def inspect(p,store,refs,progress):
    model=vision.engine()
    pending={}
    for vid in refs:
        image=thumbnails.read(p,vid)
        if not image:continue
        sig=vision.fingerprint(image[0],model)
        visual=store["items"].get(vid,{}).get("visual",{})
        if visual.get("sig")!=sig or (model=="node" and "fa+en" not in visual.get("languages",[])):
            pending[vid]=sig
    done=0
    for start in range(0,len(pending),8):
        progress("vision",start,len(pending))
        ids=list(pending)[start:start+8]
        for vid,features in vision.analyze(p,ids,model).items():
            ref=refs[vid]
            row=store["items"].setdefault(vid,{k:ref[k] for k in ("id","cid","channel","own","title","format","topics","scope")})
            if row.get("cid")!=ref["cid"]:continue
            previous=row.get("visual",{})
            if ("fa+en" in previous.get("languages",[]) and "fa+en" not in features.get("languages",[])
                    and previous.get("sig","").split("-")[-1]==pending[vid].split("-")[-1]):
                continue
            row["visual"]=dict(features,sig=pending[vid],at=int(time.time()))
            done+=1
        save(p,store)
    store["analysis"]=dict(at=int(time.time()),done=done,failed=len(pending)-done,engine=model)
    save(p,store)

def check_releases(p,store,now):
    settings=store["tracking"]
    reader,mine=rivals.get_reader(p)
    if not mine or mine["id"]!=p["channel_id"]:
        raise ValueError("Channel mismatch")
    uploads=mine.get("contentDetails",{}).get("relatedPlaylists",{}).get("uploads")
    if not uploads:raise ValueError("Uploads unavailable")
    rows=reader("playlistItems",part="contentDetails",playlistId=uploads,maxResults=50)
    ids=[]
    for row in rows:
        meta=row.get("contentDetails",{})
        vid=meta.get("videoId","")
        if not catalog.VID.fullmatch(vid) or vid in ids:continue
        pub=base.local_time(meta.get("videoPublishedAt"),"UTC")
        if pub and not 0<=now-pub.timestamp()<=29*DAY:continue
        ids.append(vid)
    next_check=now+1800
    if ids:
        result=reader("videos",id=",".join(ids[:50]),part="snippet,contentDetails,statistics,status,liveStreamingDetails")
        for obj in result:
            vid=obj.get("id")
            if vid not in ids:continue
            info=parse(obj,p["channel_id"],now)
            # Retain historical measurements. Exclude an explicitly withdrawn
            # upload from future release reviews even if its old title is cached.
            previous=store["items"].get(vid)
            if (previous and previous.get("own") and previous.get("cid")==p["channel_id"]
                    and obj.get("snippet",{}).get("channelId")==p["channel_id"]
                    and (obj.get("status",{}).get("privacyStatus") in ("private","unlisted")
                         or obj.get("snippet",{}).get("liveBroadcastContent") in ("live","upcoming"))):
                previous["unavailable"]=True
            if info and now-info["published"]<29*DAY and not info["live"]:
                record(p,store,dict(id=vid,channel=p["name"],own=True),info)
                for h in performance.TARGETS:
                    due=info["published"]+h*3600
                    if due>now:next_check=min(next_check,due)
    settings.update(at=now,next=next_check,error=None)
    return rivals.counts(mine)


def tick():
    for p in base.profiles():
        if not p.get("channel_id") or p["slug"]=="demo" or not location(p).exists():continue
        data=book(p)
        opt=data["tracking"]
        now=int(time.time())
        if not opt.get("enabled") or now<opt.get("next",0):continue
        # Reserve a slot before any reads. Never retry rapidly on quota or auth errors.
        opt["next"]=now+1800
        save(p,data)
        try:
            check_releases(p,data,now)
        except (ValueError,OSError) as exc:
            opt.update(next=now+(6*3600 if quota(exc) else 3600),error="quota" if quota(exc) else "connection")
            if isinstance(exc,google.AccessExpired):opt["enabled"]=False
        save(p,data)
