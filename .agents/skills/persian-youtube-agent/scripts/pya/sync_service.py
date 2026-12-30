"""Read the latest available YouTube data and save independent channel windows."""
import json
import re
import time
from datetime import datetime,date,timedelta
from . import base,connection as auth,google,metrics,thumbnails,revisions

DAILY="views,estimatedMinutesWatched,subscribersGained,subscribersLost,likes,comments,shares,averageViewDuration,averageViewPercentage"
WATCH="views,estimatedMinutesWatched"
SUBS="subscribersGained,subscribersLost"
CORE=WATCH+","+SUBS
BREAKDOWNS={"traffic":"insightTrafficSourceType","countries":"country","devices":"deviceType",
            "audience":"subscribedStatus"}
ONE=timedelta(days=1)

key=metrics.window_key

def destination(p,rec):
    return revisions.target(p,rec)

def request_rows(get,start,end,dimensions,fields,**params):
    q=dict(ids="channel==MINE",startDate=str(start),endDate=str(end),dimensions=dimensions,metrics=fields,**params)
    return google.records(get(google.ANALYTICS,**q))

def public_counts(ch):
    stats=ch.get("statistics",{})
    def val(k):
        return base.number(stats.get(k),integer=True)
    return dict(subscribers=None if stats.get("hiddenSubscriberCount") else val("subscriberCount"),
                views=val("viewCount"),videos=val("videoCount"),at=auth.now())

def grouped(items,k):
    total=0
    for v in items:
        if v.get(k) is None: return None
        total+=base.number(v[k],integer=True)
    return total

def merge_days(rows,extra,required=False):
    # Join only on the reporting date. Row order and reporting lag can differ.
    by_day={r["day"]:r for r in extra}
    if len(by_day)!=len(extra):raise ValueError("Duplicate day")
    if required and set(by_day)!={r["day"] for r in rows}:
        raise ValueError("آمار روزانهٔ بازدید و مشترک‌ها هم‌تاریخ نیست. / Daily dates differ.")
    for row in rows:
        row.update(by_day.get(row["day"],{}))

def daily_rows(get,start,end):
    result=[]
    # No optional ordering or pagination parameters on day reports.
    while start<=end:
        stop=min(end,start+89*ONE)
        def get_days(fields):return request_rows(get,start,stop,"day",fields)
        try:
            rows=get_days(DAILY)
        except google.GoogleError as error:
            if error.status!=400:raise
            try:
                rows=get_days(CORE)
            except google.GoogleError as basic_error:
                if basic_error.status!=400:raise
                rows=get_days(WATCH)
                merge_days(rows,get_days(SUBS),required=True)
            try:
                merge_days(rows,get_days("likes,comments,shares"))
            except google.GoogleError as optional_error:
                if optional_error.status!=400:raise
        if any(not str(start)<=r["day"]<=str(stop) for r in rows):
            raise ValueError("Date outside requested interval")
        result.extend(rows)
        start=stop+ONE
    return result

def top_videos(p,query,missing):
    for dimensions,fields in (("video,creatorContentType",DAILY),("video",DAILY),
                              ("video",CORE),("video",WATCH)):
        try:
            rows=google.paging.video_rows(lambda **opts:query(dimensions,fields,**opts))
        except google.GoogleError as error:
            if error.status!=400:raise
            continue
        if not rows:break
        if dimensions=="video":
            # Use explicit classifications for the same channel and exact video ID only.
            known={}
            for rec in metrics.history(p):
                if rec.get("channel_id")!=p["channel_id"]:continue
                for item in rec["items"]:
                    if item["id"] and item["format"]!="unknown":
                        known.setdefault(item["id"],item["format"])
            for row in rows:row["format"]=known.get(row["video"],"unknown")
            missing.append("creatorContentType")
        if fields!=DAILY:missing.append("videoEngagement")
        if fields==WATCH:missing.append("videoSubscribers")
        return rows
    missing.append("videos")
    return []

def build_window(p,get,a,b,daily,covers=None):
    rows=sorted([row for row in daily if str(a)<=row["day"]<=str(b)],key=lambda x:x["day"])
    if not rows:return None
    if len({r["day"] for r in rows})!=len(rows): raise ValueError("Duplicate day")
    gained,lost=grouped(rows,"subscribersGained"),grouped(rows,"subscribersLost")
    views=grouped(rows,"views")
    mins=grouped(rows,"estimatedMinutesWatched")
    if None in (gained,lost,views,mins):raise ValueError("Incomplete channel totals")
    stats=dict(views=views,gained=gained,lost=lost,net=gained-lost,hours=round(mins/60,2),
               likes=grouped(rows,"likes"),comments=grouped(rows,"comments"),shares=grouped(rows,"shares"),
               impressions=None,ctr=None,per1k=None)
    def query(d,m,**kw):return request_rows(get,a,b,d,m,**kw)
    missing=[]
    if any(stats[k] is None for k in ("likes","comments","shares")):missing.append("dailyEngagement")
    by_video=top_videos(p,query,missing) if views else []
    ids=list(dict.fromkeys(r["video"] for r in by_video if re.fullmatch(r"[a-zA-Z0-9_-]{11}",r["video"])))
    meta={}
    for i in range(0,len(ids),50):
        try:
            videos=get(google.DATA+"videos",part="snippet,statistics,contentDetails",id=",".join(ids[i:i+50]))
        except google.GoogleError as error:
            if error.status!=400:raise
            if "videoDetails" not in missing:missing.append("videoDetails")
            continue
        for video in videos.get("items",[]):
            if video["snippet"].get("channelId") not in (None,p["channel_id"]):raise ValueError("Unexpected video channel")
            meta[video["id"]]=video
            if (covers is not None and video["id"] in ids and video["snippet"].get("thumbnails")
                    and video["snippet"].get("channelId")==p["channel_id"]):
                covers.append(video["id"])
    for r in by_video:
        m=meta.get(r["video"],{}).get("snippet",{})
        r.update(title=m.get("title",r["video"]),published=m.get("publishedAt",""))
    items=metrics.videos(json.dumps(by_video),channel_id=p["channel_id"]) if by_video else []
    for item,row in zip(items,by_video,strict=True):
        vid=item["id"]
        live=meta.get(vid,{}).get("statistics",{})
        item.update(likes=row.get("likes"),comments=row.get("comments"),shares=row.get("shares"),
                    lost=row.get("subscribersLost"),avd_seconds=row.get("averageViewDuration"),
                    duration_iso=meta.get(vid,{}).get("contentDetails",{}).get("duration"),
                    lifetime={k:base.number(live.get(k),integer=True) for k in ("viewCount","likeCount","commentCount")})
    groups={}
    for name,dim in BREAKDOWNS.items():
        try:
            records=query(dim,"views,estimatedMinutesWatched") if views else []
            groups[name]=sorted([dict(label=str(x[dim]),views=int(x["views"]),hours=round(float(x["estimatedMinutesWatched"])/60,2))
                                 for x in records],key=lambda x:-x["views"])
            if not groups[name]:missing.append(name)
        except google.AccessExpired:raise
        except google.GoogleError as error:
            if error.status!=400:raise
            groups[name]=[]
            missing.append(name)
        except ValueError:
            groups[name]=[]
            missing.append(name)
    return dict(api_version=1,video_pages_read=True,channel_id=p["channel_id"],start=str(a),end=str(b),source="api",items=items,
        channel_stats=stats,attributed_net=metrics.total(items,"net"),daily=rows,breakdowns=groups,unavailable=missing,
        missing_views=max(0,views-sum(v["views"] for v in items)),observed=auth.now(),
        days_with_data=len(rows),calendar_days=(b-a).days+1)

def window_bounds(days,start="",end=""):
    if start or end:
        a,b=metrics.period(start,end)
        if (b-a).days>=366:raise ValueError("حداکثر ۳۶۶ روز / Max 366 days")
        return a,b,False
    if days not in (7,28,90):raise ValueError("Invalid report length")
    # Use the reporting calendar, regardless of the user or server time zone.
    b=datetime.now(base.tz("America/Los_Angeles")).date()-ONE
    return b-(days-1)*ONE,b,True

def _refresh(p,days=28,start="",end="",compare=False):
    a,b,rolling=window_bounds(days,start,end)
    if a<date(2006,1,1) or b>datetime.now(base.tz("America/Los_Angeles")).date():
        raise ValueError("Invalid reporting dates")
    token,ch=auth.session(p)
    def get(api,**params):return google.request(api,params,token)
    counts=public_counts(ch)
    auth.update(p,current=counts)
    size=(b-a).days+1
    # Ask for an additional window when comparing, plus leeway for reporting latency.
    lower=a-(size*ONE if compare else timedelta())-(timedelta(days=14) if rolling else timedelta())
    daily=daily_rows(get,lower,b)
    if not daily:raise ValueError("گزارش روزانه هنوز آماده نیست. / No Analytics days returned.")
    dates=[date.fromisoformat(r["day"]) for r in daily]
    if min(dates)<lower or max(dates)>b:raise ValueError("Date outside requested interval")
    requested=b
    b=max(dates)
    if rolling:a=b-(size-1)*ONE
    if a>b:raise ValueError("آمار این تاریخ هنوز آماده نیست. / Report unavailable for these dates.")
    if b<requested:
        # A missing trailing day can otherwise silently change the selected period.
        for saved in metrics.history(p):
            if (saved.get("api_version")==1 and saved["channel_id"]==p["channel_id"]
                    and saved.get("requested_end",saved["end"])==str(requested) and saved["end"]>str(b)
                    and (saved.get("calendar_days")==size if rolling else saved["start"]==str(a))):
                raise ValueError("آخرین روز قبلی در دسترس نیست. گزارش قبلی حفظ شد. / Last day missing. Kept the more complete report.")
    covers=[]
    current=build_window(p,get,a,b,daily,covers)
    if current is None:raise ValueError("No current period")
    current["requested_end"]=str(requested)
    previous=build_window(p,get,a-(b-a+ONE),a-ONE,daily,covers) if compare else None
    # Fetch all required sections before updating anything. Never write into a Studio import.
    pending=[]
    for rec in (current,previous):
        if not rec:continue
        target=destination(p,rec)
        if target.exists():
            old=base.read(target)
            if old.get("channel_id")!=p["channel_id"] or old.get("api_version")!=1:
                raise ValueError("Unexpected interval source")
            if revisions.regression(old,rec):
                if rec is previous:continue
                raise ValueError("گزارش تازه جزئیات کمتری داشت. نسخهٔ قبلی حفظ شد. / Kept the more complete report.")
            from .performance import collect_api
            samples = old.get("launch_samples", {})
            collect_api(samples, old)
            if samples:
                rec["launch_samples"] = samples
        pending.append((target,rec))
    revisions.commit(p,list(reversed(pending)))
    auth.update(p,last=auth.now(),window=key(current),expired=False,error=None,detail=None)
    if covers:
        thumbnails.enqueue(p,covers)
    return dict(window=key(current),previous=key(previous) if previous else "",current=counts,days=len(current["daily"]),
                as_of=current["end"],views=current["channel_stats"]["views"],channel_id=p["channel_id"],
                video_rows=len(current["items"]),unavailable=current["unavailable"])

def refresh(p,**params):
    auth.check_profile(p)
    if not auth.status(p)["connected"]:raise ValueError("اتصال یوتیوب لازم است. / Connect YouTube first.")
    s=auth.read_state(p)
    interval=s.get("interval",0)
    from uuid import uuid4
    request=dict(days=int(params.get("days",28)),start=params.get("start",""),end=params.get("end",""),compare=params.get("compare") is True)
    window_bounds(request["days"],request["start"],request["end"])
    auth.update(p,attempt=auth.now(),next=int(time.time())+interval*60 if interval else None,
                pending=dict(ticket=uuid4().hex,interval=request))
    try:
        result=_refresh(p,**params)
        auth.update(p,pending=None)
        return result
    except google.AccessExpired:
        auth.update(p,expired=True,interval=0,next=None,error="reconnect")
        raise
    except google.GoogleError as error:
        auth.update(p,error="refresh",detail=error.diagnostic)
        raise
    except Exception:
        auth.update(p,error="refresh",detail=None)
        raise

def detail(p,window,vid,mode):
    rec=metrics.snapshot(p,window)
    if not rec or not re.fullmatch(r"[a-zA-Z0-9_-]{11}",vid) or not any(
            t["id"]==vid and t["format"]!="post" for t in rec["groups"]["all"]["items"]):
        raise ValueError("Select a video in this channel")
    token,_=auth.session(p)
    def get(api,**params):return google.request(api,params,token)
    info=get(google.DATA+"videos",part="snippet,contentDetails",id=vid).get("items",[])
    if not info or info[0]["snippet"]["channelId"]!=p["channel_id"]:
        raise ValueError("Video does not belong to this channel")
    if mode=="conversations":
        return google.paging.conversations(get,vid)
    if mode=="comments":
        result=get(google.DATA+"commentThreads",part="snippet",videoId=vid,textFormat="plainText",maxResults=100,order="time")
        # No author identifiers. Raw text is returned only to this loopback page.
        return {"comments":[x["snippet"]["topLevelComment"]["snippet"]["textDisplay"] for x in result.get("items",[])]}
    if mode!="retention":raise ValueError("Invalid detail request")
    data=request_rows(get,rec["start"],rec["end"],"elapsedVideoTimeRatio","audienceWatchRatio",filters="video=="+vid)
    curve=sorted([[float(row["elapsedVideoTimeRatio"]),float(row["audienceWatchRatio"])] for row in data])
    if not curve:raise ValueError("دادهٔ ماندگاری این ویدیو هنوز کافی نیست. / Retention unavailable.")
    iso=info[0]["contentDetails"]["duration"]
    parts=re.fullmatch(r"PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?",iso)
    duration=sum(int(k or 0)*u for k,u in zip(parts.groups(),(3600,60,1))) if parts else None
    result=dict(video=vid,start=rec["start"],end=rec["end"],curve=curve,duration=duration,
                channel_id=p["channel_id"],title=info[0]["snippet"].get("title",vid),observed=auth.now())
    base.save(base.profile_dir(p["slug"])/"imports"/f"curve-{vid}-{rec['start']}-{rec['end']}.json",result)
    return result

def tick(clock=None):
    for p in base.profiles():
        if p["slug"]=="demo":continue
        try:
            s=auth.status(p)
            if s["connected"] and s["interval"] and (s["next"] or 0)<=(time.time() if clock is None else clock):
                refresh(p,days=s["days"])
        except Exception:
            # Never include exceptions, tokens or channel content in background logs.
            continue
