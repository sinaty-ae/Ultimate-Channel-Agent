"""Comparable snapshots. Never infer a Short from duration, or a zero from missing data."""
from collections import defaultdict, Counter
import re
from . import revisions
from datetime import date, timedelta
from statistics import median
from .base import (DAYS, WEEK, key, local_time, norm, number, pick, profile_dir, read,
                   rows, save, seconds, tr)

def kind(value):
    s = key(value)
    for k,names in {
        "short":["short","shorts","youtube shorts","شورت","شورتز","کوتاه","ویدیوهای کوتاه"],
        "long":["long","longform","video","videos","VIDEO_ON_DEMAND","ویدیو","ویدئو","بلند","عادی"],
        "post":["post","posts","community post","پست"],
        "live":["live","live_stream","stream","زنده","پخش زنده"]
    }.items():
        if s in [key(x) for x in names]:
            return k
    return "unknown"

def watch_seconds(value,*,duration=False):
    """Read the same units for Studio, API and manual reports. Missing is not zero."""
    if type(value) not in (int,float,str) or len(str(value))>32:return None
    iso=re.fullmatch(r"PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?",str(value))
    try:
        v=(sum(float(k or 0)*u for k,u in zip(iso.groups(),(3600,60,1))) if iso and any(iso.groups())
           else seconds(value))
    except (ValueError,TypeError,OverflowError):return None
    if 0<=v<=86400 and (not duration or v>0):return v
    return None


def videos(text,default_kind="unknown",channel_id="",*,check=None):
    data=[]
    seen=set()
    for r in rows(text):
        vid=str(pick(r,"video_id","video","content","شناسه ویدیو","محتوا","id"))
        title=str(pick(r,"video title","title","عنوان ویدیو","عنوان ویدئو","عنوان"))
        if key(vid) in ("total","جمع","مجموع","کل") or (not vid and key(title) in ("total","جمع","مجموع","کل")):
            continue
        if not title and not vid:
            raise ValueError("ستون عنوان ویدیو یا شناسه لازم است / Missing Video title or Content")
        cid=pick(r,"channel_id","شناسه کانال")
        if channel_id and cid and cid!=channel_id:
            raise ValueError("کانال مطابقت ندارد / Wrong channel")
        if check is not None:
            if cid and channel_id and cid==channel_id:check["matched"]+=1
            if cid:check["ids"].add(str(cid))
        views=number(pick(r,"views","بازدید","تعداد بازدید","بازدیدها","مشاهده"),integer=True)
        if views is None:
            raise ValueError("تعداد بازدید لازم است / Missing views")
        fmt=kind(pick(r,"format","type","content type","creatorContentType","نوع محتوا","نوع",default=default_kind))
        fingerprint=(vid or norm(title),fmt,str(pick(r,"channel","channel title","کانال","نام کانال",default=cid)))
        if fingerprint in seen:
            raise ValueError("ردیف تکراری / Duplicate video: "+fingerprint[0][:48])
        seen.add(fingerprint)
        imp=number(pick(r,"impressions","thumbnail impressions","تعداد نمایش","نمایش‌ها","نمایش"),integer=True)
        ctr=number(pick(r,"thumbnail click-through rate (%)","impressions click-through rate (%)","impressions click-through rate","ctr","نرخ کلیک نمایش‌ها","نرخ کلیک به ازای نمایش","نرخ کلیک"))
        if ctr is not None and ctr > 100:
            raise ValueError("CTR must be between 0 and 100")
        gained=number(pick(r,"subscribers gained","gained","مشترکین به دست آمده","مشترکین جذب شده","مشترک جدید","مشترکین جدید"),integer=True)
        lost=number(pick(r,"subscribers lost","lost","مشترکین از دست رفته"),integer=True)
        net=number(pick(r,"subscribers","net subscribers","net","مشترکین","مشترک","مشترکین خالص"),integer=True,negative=True)
        if gained is not None and lost is not None:
            if check is not None and net is not None and net!=gained-lost:
                raise ValueError("خالص با جذب و ریزش برابر نیست. / Net conflicts with gains and losses.")
            net=gained-lost
        minutes=number(pick(r,"estimatedMinutesWatched","watch minutes","دقیقه تماشا"))
        hours=number(pick(r,"watch time (hours)","watch hours","hours","زمان تماشا (ساعت)","زمان تماشا برحسب ساعت"))
        avg=number(pick(r,"average percentage viewed (%)","averageViewPercentage","avg_pct","میانگین درصد مشاهده","میانگین درصد تماشا"))
        duration=watch_seconds(pick(r,"duration","duration seconds","duration_iso","مدت زمان","مدت"),duration=True)
        avd=watch_seconds(pick(r,"average view duration","avd","avd_seconds","میانگین مدت زمان مشاهده"))
        if avg is None and avd is not None and duration is not None:
            avg=avd*100/duration
        data.append(dict(id=vid,title=title or vid,format=fmt,views=views,gained=gained,lost=lost,net=net,
            impressions=imp,ctr=ctr,hours=hours if hours is not None else (minutes/60 if minutes!=None else None),
            duration=duration,avd_seconds=avd,avg_pct=avg,per1k=round(gained*1000/views,2) if views and gained!=None else None,
            published=str(pick(r,"published","publishedAt","video publish time","زمان انتشار ویدیو","تاریخ انتشار")),
            first6=number(pick(r,"first6","views6h","بازدید ۶ ساعت اول"),integer=True),
            first336=number(pick(r,"first336","first14d","views14d","بازدید ۱۴ روز اول"),integer=True),
            first1=number(pick(r,"first1","views1h","بازدید ساعت اول"),integer=True),
            first48=number(pick(r,"first48","views48h","بازدید ۴۸ ساعت اول"),integer=True),
            first672=number(pick(r,"first672","first28d","views28d","بازدید ۲۸ روز اول"),integer=True),
            first168=number(pick(r,"first168","first7d","views7d","بازدید ۷ روز اول"),integer=True),
            first24=number(pick(r,"first24","views24h","بازدید ۲۴ ساعت اول"),integer=True),
            channel=str(pick(r,"channel","channel title","کانال","نام کانال",default=cid)),
            url=str(pick(r,"url","لینک"))))
    if not data:
        raise ValueError("بدون ویدیو / No video rows")
    return data

def period(start,end):
    a,b=date.fromisoformat(start),date.fromisoformat(end)
    if a>b:
        raise ValueError("تاریخ شروع بعد از پایان است / Reversed dates")
    return a,b

def archive(p,data,start,end,source="csv",replace=False,*,paged=False):
    a,b=period(start,end)
    rec=dict(start=str(a),end=str(b),source=source,items=data,channel_id=p["channel_id"])
    if paged:rec["video_pages_read"]=True
    revisions.store(p,rec,replace)
    return rec

window_key=revisions.key

def history(p):
    from . import window_health
    return window_health.inventory(p)[0]

def total(items,field):
    vals=[r.get(field) for r in items]
    return round(sum(vals),2) if vals and all(n is not None for n in vals) else None

def summary(items):
    ctr=[r for r in items if r.get("impressions") and r.get("ctr") is not None]
    denom=sum(i["impressions"] for i in ctr)
    views=total(items,"views")
    sub=total(items,"gained")
    return dict(count=len(items),views=views,hours=total(items,"hours"),gained=sub,net=total(items,"net"),
        ctr=round(sum(i["ctr"]*i["impressions"] for i in ctr)/denom,2) if denom else None,
        ctr_rows=len(ctr),impressions=total(items,"impressions"),
        per1k=round(sub*1000/views,2) if views and sub is not None else None)

def timing(items,p):
    groups=defaultdict(list)
    for i in items:
        dt=local_time(i.get("published"),p["zone"])
        if dt and i.get("first24") is not None:
            groups[dt.weekday(),dt.hour].append(i["first24"])
    slots=[dict(day=(WEEK if p["lang"]=="fa" else DAYS)[d],hour=h,n=len(g),median=median(g))
           for (d,h),g in groups.items() if len(g)>=3]
    return sorted(slots,key=lambda s:-s["median"]) if len(slots)>=2 else []

def report(p,window,previous=None):
    f=lambda a,b:tr(p["lang"],a,b)
    items=window["items"]
    out={k:v for k,v in window.items() if k!="items"}
    out.update(profile=p["name"],zone=p["zone"],groups={},warnings=[])
    if previous and window["source"]!=previous["source"]:
        previous=None
        out["warnings"].append(f("منبع دو بازه متفاوت است. مقایسه حذف شد.","Different sources. Comparison omitted."))
    if window.get("api_version"):
        out["warnings"].append(f("آمار کل از گزارش روزانهٔ کانال است. زمان دریافت با آخرین روز گزارش فرق دارد. نرخ کلیک تصویر در این گزارش موجود نیست.",
            "Channel totals use daily Analytics. Retrieval time differs from the last reporting day. Thumbnail CTR is unavailable here."))
        if window.get("days_with_data",0)<window.get("calendar_days",0):
            out["warnings"].append(f("برای بعضی روزهای این دوره ردیف آماری برنگشته است.","Some calendar days have no returned rows."))
        if window.get("unavailable"):
            labels={"traffic":"مسیر ورود","countries":"کشورها","devices":"دستگاه‌ها","audience":"وضعیت اشتراک",
                    "videoDetails":"جزئیات ویدیوها","videos":"آمار هر ویدیو","creatorContentType":"نوع محتوا از API",
                    "videoEngagement":"تعامل و ماندگاری هر ویدیو","videoSubscribers":"مشترک‌های هر ویدیو",
                    "dailyEngagement":"تعامل روزانه"}
            unavailable=window["unavailable"]
            out["unavailable_note"]=f("اطلاعات مربوط به "+"، ".join(labels.get(k,k) for k in unavailable)+" در دسترس نیست.",
                                      "Unavailable breakdowns include "+", ".join(unavailable)+".")
            out["warnings"].append(out["unavailable_note"])
    elif window.get("channel_stats"):
        out["warnings"].append(f("آمار کل از ردیف کل استودیو است. جذب و ریزش کانال لزوماً به ویدیوها منتسب نمی‌شود.",
                                 "Channel totals come from Studio. Gains and losses may not be attributed to individual videos."))
        if window.get("unmeasured"):
            out["warnings"].append(f("ردیف‌های فاقد بازدید گزارش‌شده در جدول محتوا نمایش داده نمی‌شوند.",
                                     "Rows with no reported views are omitted from the content breakdown."))
    for fmt in ["all","long","short","live","post","unknown"]:
        a=sorted([i for i in items if fmt=="all" or i["format"]==fmt],key=lambda i:-i["views"])
        if not a and not (fmt=="all" and window.get("channel_stats")): continue
        s=summary(a)
        if fmt=="all" and window.get("channel_stats"):
            s.update(window["channel_stats"])
        before=None
        if previous:
            before=summary([i for i in previous["items"] if fmt=="all" or i["format"]==fmt])
        if fmt=="all" and previous and previous.get("channel_stats"):
                before.update(previous["channel_stats"])
        slots=timing(a,p) if fmt not in ("all","unknown") else []
        advice=[]
        if fmt=="unknown":
            advice.append(f("نوع ویدیو را از استودیو مشخص کن تا مقایسه معتبر باشد.","Label content type in Studio for like-for-like comparisons."))
        if fmt not in ("all","unknown","post"):
            strong=[i for i in a if i.get("per1k") is not None and i["views"]>=100]
            if len(strong)>=2:
                v=max(strong,key=lambda i:i["per1k"])
                advice.append(f(f'بیشترین جذب به‌ازای هزار بازدید بین ویدیوهای با حداقل ۱۰۰ بازدید برای «{v["title"]}» بود. یک قسمت مرتبط را آزمایش کن.',
                    f'Top subscriber yield among videos with 100+ views was “{v["title"]}”. Test a follow-up.'))
            eligible=[i for i in a if (i.get("impressions") or 0)>=100 and i.get("ctr") is not None]
            if len(eligible)>=3 and fmt=="long":
                v=min(eligible,key=lambda i:i["ctr"])
                if v["ctr"] < median(i["ctr"] for i in eligible):
                    advice.append(f(f'نرخ کلیک «{v["title"]}» زیر میانه است. یک طرح دیگر را با همان عنوان امتحان کن.',
                       f'“{v["title"]}” has below-median CTR. Try one thumbnail change with the same title.'))
            av=[i for i in a if i.get("avg_pct") is not None and i["views"]>=100]
            if len(av)>1 and min(i["avg_pct"] for i in av)<median(i["avg_pct"] for i in av):
                v=min(av,key=lambda i:i["avg_pct"])
                advice.append(f(f'نمودار حفظ مخاطب «{v["title"]}» را با متن شروعش بررسی کن.', f'Review retention against the opening lines of “{v["title"]}”.'))
        if not advice:
            advice.append(f("گزارش هر قالب را جدا بررسی کن. دادهٔ بیشتر به مقایسه کمک می‌کند.","Compare formats separately and collect more observations."))
        out["groups"][fmt]=dict(stats=s,previous=before,items=a,timing=slots,advice=advice)
    if window["source"]=="api" and len(items)>=200 and not window.get("video_pages_read"):
        out["warnings"].append(f("محدود به ۲۰۰ ردیف برتر","Limited to the top 200 rows"))
    if not window.get("channel_stats") and out["groups"]["all"]["stats"]["ctr_rows"]<len(items):
        out["warnings"].append(f("نرخ کلیک فقط از ردیف‌های دارای نمایش و نرخ محاسبه شده است.","CTR covers only rows with impressions and click rates."))
    return out

def snapshot(p,selected="",records=None):
    h=history(p) if records is None else records
    if not h: return None
    win=next((r for r in h if window_key(r)==selected),None) if selected else h[0]
    if not win: raise ValueError("Unknown interval")
    a,b=period(win["start"],win["end"])
    prior=next((r for r in h if r.get("api_version")==win.get("api_version") and r["source"]==win["source"]
                and (a-date.fromisoformat(r["end"])).days==1 and a-date.fromisoformat(r["start"])==b-a+timedelta(days=1)),None)
    from . import catalog
    joined=catalog.enrich(p,win["items"],h)
    out=report(p,dict(win,items=joined),prior)
    out["revision"]=revisions.fingerprint(win)
    out["basis"]=revisions.fingerprint([out["revision"],prior,joined,p["zone"],p["name"],"1.2"])
    out["sources"]={window_key(x):x["source"] for x in h}
    out["versions"],out["version_issues"]=revisions.inventory(p,win)
    out["key"]=window_key(win)
    out["analysis_versions"]=revisions.past(p,out["key"])
    out["analysis_state"]=revisions.report_state(p,out)
    if win.get("channel_stats") and win["channel_stats"].get("views") is not None:
        delta=win["channel_stats"]["views"]-sum(x["views"] for x in joined)
        out["listed_views"]=win["channel_stats"]["views"]-delta
        out["view_delta"]=delta
        out["missing_views"]=max(0,delta)
        if delta:
            out["warnings"].append(tr(p["lang"],"اختلاف بازدید کل منهای مجموع ردیف‌های محتوا","Channel views minus listed views")+f"  {delta:+,}")
    out["timed_count"]=sum(bool(x.get("first24") is not None and local_time(x.get("published"),p["zone"])) for x in joined)
    out["windows"]=[window_key(r) for r in h]
    out["prior_key"]=window_key(prior) if prior else ""
    return out

def outliers(text,zone="UTC",as_of=None):
    """A dated CSV is compared against similarly aged videos only."""
    from .base import publication
    from datetime import datetime,timezone
    now=as_of or datetime.now(timezone.utc).timestamp()
    groups=defaultdict(list)
    for v in videos(text):
        if not v["channel"]:raise ValueError("ستون کانال لازم است / Missing channel")
        groups[v["channel"],v["format"]].append(v)
    out,skip=[],[]
    undated=0
    for (c,fmt),vs in groups.items():
        dated=any(v["published"] for v in vs)
        ages=[publication(v["published"],zone) for v in vs]
        ages=[now-x if x and x<now else None for x in ages]
        if not dated:undated+=len(vs)
        excluded=0
        for v,age in zip(vs,ages):
            cohort=vs if not dated else [other for other,t in zip(vs,ages)
                                        if age and t and age/1.5<=t<=age*1.5]
            if len(cohort)<4:
                excluded+=1
                continue
            m=median(x["views"] for x in cohort)
            if not m:
                excluded+=1
            elif v["views"]>=2*m:
                out.append(dict(channel=c,format=fmt,title=v["title"],views=v["views"],url=v["url"],
                                median=m,multiple=round(v["views"]/m,2),age_checked=dated,n=len(cohort)))
        if excluded:skip.append(dict(channel=c,format=fmt,count=excluded))
    return dict(outliers=sorted(out,key=lambda v:-v["multiple"]),skipped=skip,undated=undated)
