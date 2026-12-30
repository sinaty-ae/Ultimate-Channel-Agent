"""Channel growth desk. Only cached public counters, analytics and local notes."""
from collections import defaultdict, Counter
from datetime import datetime, date, timedelta
from statistics import median, quantiles
from math import ceil, isfinite
import re
import time
from uuid import uuid4

from . import (base, metrics, decisions, intelligence, pulse, growth_log, performance,
               revisions, rivals, VERSION)

DAY=86400
MIN_HISTORY=14
GOALS=(500,1000,5000)
ACTIONS={
 "yield":("دعوت به عضویت را بازبینی کن","Review the subscribe prompt"),
 "repeat":("یک قسمت مرتبط آزمایش کن","Test a follow-up"),
 "cover":("تامبنیل جایگزین را آزمایش کن","Test a different thumbnail"),
 "hook":("شروع ویدیو را بررسی کن","Review the opening"),
 "distribution":("مسیرهای ورودی را بررسی کن","Review traffic sources"),
 "watch":("ریزش مخاطب را بررسی کن","Inspect retention"),
 "momentum":("ادامهٔ این موضوع را بررسی کن","Explore a follow-up"),
 "match":("پیشنهاد و انتشار را تطبیق بده","Review a release match"),
 "gap":("شواهد این موضوع را بررسی کن","Check this opportunity"),
}
STYLES={
 "psych":r"روان ?شنا|ذهن|احساس|تیلت|psycholog|mindset|tilt\b",
 "education":r"آموزش|درس |اشتباه|چطور [بم]ی ?توان|tutorial|lesson|mistakes|how to",
 "story":r"داستان|میلیون|میلیارد|ماجرا|روایت|story|million|billion|documentary",
}


def location(p):
    return base.profile_dir(p["slug"])/"growth.json"


def book(p):
    d=base.read(location(p),dict(channel=p["channel_id"],revision=0,actions={},audit=[],target=None,days=90))
    if d["channel"]!=p["channel_id"]:raise ValueError("Growth profile mismatch")
    return d


def series(history,today):
    # Latest available API revision wins. Never sum overlapping reports or impute missing days.
    indexed={}
    for w in sorted(history,key=lambda v:(v.get("observed",""),v["end"])):
        if w.get("source")!="api":continue
        for row in w.get("daily",[]):
            day=row.get("day","")
            if not w["start"]<=day<=w["end"] or day>=today:continue
            plus,minus=row.get("subscribersGained"),row.get("subscribersLost")
            mins=row.get("estimatedMinutesWatched")
            indexed[day]=dict(day=day,views=row.get("views"),net=plus-minus if None not in (plus,minus) else None,
                              hours=round(mins/60,2) if mins is not None else None)
    if not indexed:return []
    end=date.fromisoformat(max(indexed))
    start=max(end-timedelta(days=89),date.fromisoformat(min(indexed)))
    return [indexed.get(str(start+timedelta(days=i)),dict(day=str(start+timedelta(days=i)),views=None,net=None,hours=None))
            for i in range((end-start).days+1)]


def outlook(rows,current,target,horizon,now):
    n=current.get("subscribers")
    goals=sorted(set(GOALS+(target,)))
    tail=[]
    for row in reversed(rows):
        if row.get("net") is None:break
        tail.append(row)
    recent=tail[:56]
    lag=(now.date()-date.fromisoformat(rows[-1]["day"])).days if rows else None
    enough=len(recent)>=MIN_HISTORY and lag<=7
    fresh=bool(current and 0<=now.timestamp()-current["at"]<=2*DAY)
    out=dict(used=len(recent),minimum=MIN_HISTORY,lag=lag,ready=enough and fresh and n is not None,
             target=target,horizon=horizon,fresh=fresh,levels=goals,scenarios=[],
             need=round(max(0,target-n)/horizon,2) if n is not None else None)
    if not enough:return out
    def rates(k):
        if any(x.get(k) is None for x in recent):return [None]*3
        rolling=[sum(x[k] for x in recent[i:i+7])/7 for i in range(len(recent)-6)]
        return quantiles(rolling,n=4,method="inclusive")
    for mode,s,h in zip(("low","middle","high"),rates("net"),rates("hours")):
        dates=[]
        if out["ready"]:
            for level in goals:
                days=0 if level<=n else ceil((level-n)/s) if s>0 else None
                dates.append(dict(goal=level,days=days,date=str(now.date()+timedelta(days=days)) if days is not None and days<=365 else None))
        out["scenarios"].append(dict(mode=mode,rate=round(s,2),dates=dates,
            projected=max(0,round(n+s*horizon)) if out["ready"] else None,
            hours=round(h*horizon,1) if h is not None else None))
    return out


def cohort(rows):
    v=sum(x["views"] for x in rows)
    known=[x for x in rows if x["gained"] is not None]
    gains=sum(x["gained"] for x in known)
    observed=sum(x["views"] for x in known)
    valid=len(known)==len(rows) and observed>=100
    return dict(n=len(rows),views=v,gained=gains if len(known)==len(rows) else None,known=len(known),
                per1k=round(1000*gains/observed,2) if valid else None)


def style(title):
    t=base.norm(title).replace("\u200c"," ")
    return next((k for k,pat in STYLES.items() if re.search(pat,t)),"other")


def attribution(w):
    stats=w.get("channel_stats") or {}
    items=w["items"]
    def total(k):
        if not items or any(row.get(k) is None for row in items):return None
        return sum(row[k] for row in items)
    covered=total("net")
    net=stats.get("net")
    return dict(net=net,attributed=covered,gap=net-covered if covered is not None and net is not None else None,
                gross=stats.get("gained"),grossRows=total("gained"),rows=len(items))


def evaluate(v):
    """Return possible tests with explicit evidence. Weak evidence stays visible as a gap."""
    def ratio(metric):
        b=v["bench"].get(metric,{})
        return b.get("ratio") if b.get("n",0)>=3 and (b.get("median") or 0)>0 else None
    reach,yield_rate,watch,clicks=[ratio(k) for k in ("views","per1k","avg_pct","ctr")]
    insufficient=v["ambiguous"] or v["format"] not in ("long","short") or v["views"]<100 or reach is None
    results=[]
    def add(kind,metric,priority):
        b=v["bench"][metric]
        results.append(dict(kind=kind,metric=metric,value=v[metric],median=b["median"],n=b["n"],
                            ratio=b["ratio"],priority=priority,
                            strength="strong" if b["n"]>=6 and v["views"]>=500 else "limited"))
    if not insufficient:
        if yield_rate is not None and reach>=1 and yield_rate<.75:
            add("yield","per1k",94 if v["gained"]==0 else 76)
        if yield_rate is not None and yield_rate>=1.25 and v["gained"]>=2:
            add("repeat","per1k",89 if reach<1 else 85)
        if v["format"]=="long" and clicks is not None and (v["impressions"] or 0)>=100:
            if clicks<.8:add("cover","ctr",82)
            if clicks>=1 and watch is not None and watch<.8:
                opening=(v.get("curve") or {}).get("markers",{}).get("30")
                add("hook" if opening is not None and opening<60 else "watch","avg_pct",81)
        if watch is not None and watch>=1.15 and reach<.8:add("distribution","views",74)
        if watch is not None and watch<.8 and not any(x["kind"] in ("watch","hook") for x in results):
            add("watch","avg_pct",67)
    missing=[k for k in ("per1k","avg_pct","ctr") if (k!="ctr" or v["format"]=="long") and ratio(k) is None]
    return results,missing,insufficient


def video_analysis(report,ctx):
    rows=[]
    for v in report["items"]:
        if v["format"] not in ("long","short") or v["ambiguous"]:continue
        signals,missing,limited=evaluate(v)
        info=ctx["detail"].get(v["id"],{})
        topics=sorted(info.get("title",[]))
        curve=v.get("curve") or {}
        rows.append(dict({k:v.get(k) for k in ("id","title","format","views","per1k","net","gained",
                          "ctr","impressions","avg_pct","published","studio_window")},signals=signals,
                          missing=missing,limited=limited,style=style(v["title"]),
                          retention30=curve.get("markers",{}).get("30"),
                          topics=[ctx["vocab"].get(t,(t,))[0] for t in topics]))
    groups=[]
    for fmt in ("short","long"):
        subset=[v for v in rows if v["format"]==fmt]
        if not subset:continue
        themes=defaultdict(list)
        categories=defaultdict(list)
        for v in subset:
            categories[v["style"]].append(v)
            for name in set(v["topics"]):themes[name].append(v)
        groups.append(dict(format=fmt,**cohort(subset),styles={k:cohort(v) for k,v in categories.items()},
                           topics=[dict(name=k,**cohort(v)) for k,v in sorted(themes.items(),key=lambda x:-len(x[1]))[:20]]))
    return rows,groups


def proposal(kind,video,title,priority,**info):
    return dict(key=kind+"."+video,kind=kind,video=video,title=title,priority=priority,**info)


def tasks(rows,summary,r,store,now,window,trials):
    options=[]
    for row in rows:
        for hint in row["signals"]:
            options.append(proposal(hint["kind"],row["id"],row["title"],hint["priority"],
                 format=row["format"],hint=hint,window=window,views=row["views"]))
    for x in summary["pending"]:
        v=x["video"]
        options.append(proposal("match",v["id"],v["title"],100,window=window))
    for a in summary["alerts"]:
        if a["kind"]=="surge" and not a["read"] and now-2*DAY<=a["at"]<=now:
            options.append(proposal("momentum",a["video"],a["title"],72,window=window,
                                   ratio=a["ratio"],hours=a["hours"],near=a["near"],n=a["n"]))
    for idea in r["ideas"][:3]:
        key="idea."+revisions.fingerprint(idea["key"])[:15]
        options.append(dict(key=key,kind="gap",title=idea["name"],priority=62,video="",
                       certainty=idea["certainty"],window=window,opportunity=idea["opportunity"]))
    selected={}
    seen=set()
    for x in sorted(options,key=lambda a:-a["priority"]):
        if x["video"] and x["video"] in seen:continue
        selected[x["key"]]=dict(x,state="open")
        seen.add(x["video"])
    for k,obj in store["actions"].items():
        current=dict(obj)
        if current["state"]=="later" and current["until"]<=now:current["state"]="open"
        if current.get("window")!=window:current["historical"]=True
        selected[k]=current
    # Only the newest linked test may affect a decision. A cancellation releases
    # the action for manual follow-up, and resetting it preserves the journal.
    handled=set()
    for t in sorted(trials,key=lambda t:t["created"],reverse=True):
        k=t.get("growthKey")
        if not k or k in handled or k not in selected:continue
        handled.add(k)
        x=selected[k]
        if t.get("closed"):
            if not t.get("result") or k not in store["actions"] or x.get("updated",0)>datetime.fromisoformat(t["closed"]).timestamp():continue
        x.update(trial=t["id"],trialAt=t["created"],state="done" if t.get("result") else "testing")
    order=["testing","accepted","open","later","done","rejected"]
    return sorted(selected.values(),key=lambda x:(order.index(x["state"]),-x["priority"]))


def build(p,d,now=None):
    if not p.get("channel_id") or p["slug"]=="demo":return dict(demo=True)
    from . import login, WORKER_COMPATIBLE
    now=int(time.time()) if now is None else now
    data=pulse.book(p)
    store=book(p)
    m=growth_log.summary(p,data,now)
    clock=datetime.fromtimestamp(now,base.tz(m["zone"]))
    today=str(clock.date())
    history=[w for w in metrics.history(p) if w.get("channel_id")==p["channel_id"]]
    if not history:return dict(empty=True,monitor=m)
    key=d.get("window") or revisions.key(history[0])
    w=next((x for x in history if revisions.key(x)==key),None)
    if not w:raise ValueError("Check report selection")
    config=data["schedule"]
    args=dict(scope=config["scope"],goal="subscribers",window=key)
    r,ctx,launch=decisions.analyze(p,args,decisions.book(p))
    journal=pulse.summary(p,r,ctx,launch,now)
    perf=performance.run(p,"performance",dict(window=key))
    rows,groups=video_analysis(perf,ctx)
    new=tasks(rows,journal,r,store,now,key,perf["experiments"])
    target=store["target"] or next((g for g in GOALS if g>(m["current"].get("subscribers") or 0)),10000)
    timeline=series(history,today)
    scenarios=outlook(timeline,m["current"],target,store["days"],clock)
    state=rivals.state(p)
    trends=intelligence.trends(r["peers"],ctx["cached"],state,now,ctx["vocab"])
    trending=[dict(name=x["name"],state=x["state"],channels=x["channels"],speed=x["speed"],
                   recent=x["recent"],proof=x["proof"][:2]) for x in trends if x["state"] in ("emerging","crowded","fading")]
    peers=[dict(id=v["id"],title=v["title"],channel=v["channel"],views=v["views"],at=v.get("at"),
                published=v["published"]) for v in r["peers"] if 0<=now-v["published"]<=7*DAY]
    notices=Counter(a["kind"] for a in journal["alerts"] if not a["read"])
    baseline=rt_begin=data["runtime"].get("firstStarted") or data["runtime"].get("started") or (data["days"][0]["at"] if data["days"] else now)
    gaps=Counter("old" if a["at"]<baseline else "new" for a in journal["alerts"] if a["kind"]=="missing" and not a["read"])
    alerts=[dict(a,historical=a["at"]<baseline) for a in journal["alerts"] if not a["read"] and a["kind"]!="missing"]
    today_reads=[v for v in journal["alerts"] if v["kind"] in ("surge","drop") and v["at"]>=rt_begin and not v["read"]]
    timed=sorted((v["published"]+3600*h,v["id"],h) for v in pulse.released(p,ctx,now).values()
                 for h in performance.TARGETS if v["published"]+3600*h>now)
    if timed:
        t,vid,h=timed[0]
        m["milestone"]=dict(at=t,video=vid,hours=h,title=ctx["cached"][vid]["title"])
    morning="Morning-"+today+"-"+p["lang"]+".md"
    m["morning"]=morning if (base.profile_dir(p["slug"])/"reports"/morning).is_file() else None
    m.update(compatible=m["version"] in WORKER_COMPATIBLE,login=login.enabled(p),available=login.available(),build=VERSION,interval=config["minutes"],
             analyticsInterval=config["analytics"],nextGap=journal["due"],lastAnalytics=data["runtime"].get("analyticsAt"),
             scheduled=config["daily"],hour=config["hour"])
    actions=[x for x in new if x["state"] in ("open","accepted") and not x.get("historical")]
    selected=[]
    for a in actions:
        if len(selected)>=3:break
        if not any(x["kind"]==a["kind"] for x in selected):selected.append(a)
    for a in actions:
        if len(selected)<3 and a not in selected:selected.append(a)
    original={x["id"]:x for x in w["items"]}
    exp=[]
    for t in perf["experiments"]:
        if not t.get("growthKey"):continue
        row=dict(t)
        if t.get("result") or t.get("candidate"):
            result=t.get("result") or t.get("candidate")
            prior=next((z for z in history if revisions.fingerprint(z)==t["revision"]),None)
            after=next((z for z in history if revisions.fingerprint(z)==result["revision"]),None)
            row["traffic"]=[traffic(z) for z in (prior,after)]
        exp.append(row)
    for a in new:
        x=original.get(a["video"])
        if x and a.get("hint"):
            if not perf["can_start"]:
                a["alternative"]=next((revisions.key(z) for z in history if z["start"]==w["start"] and
                    z["end"]==w["end"] and z["end"]<perf["today"] and performance.complete(z) and
                    sum(j["id"]==a["video"] and j["format"]==a["format"] for j in z["items"])==1),None)
            a["measures"]={k:performance.measure(x,k) for k in performance.TRACK if performance.measure(x,k) is not None}
    alternatives={}
    for k in {a["alternative"] for a in new if a.get("alternative")}:
        other=performance.run(p,"performance",dict(window=k))
        if not other["can_start"]:continue
        z=next(w for w in history if revisions.key(w)==k)
        alternatives[k]=dict(source=z["source"],revision=other["expected"],
            values={v["id"]:{m:performance.measure(v,m) for m in performance.TRACK if performance.measure(v,m) is not None}
                    for v in z["items"]})
    baseline_key=revisions.fingerprint([p["channel_id"],key,store["revision"],perf["expected"],today,journal["revision"]])
    return dict(today=today,zone=m["zone"],at=now,monitor=m,scope=args["scope"],expected=baseline_key,
        window=key,windows=[dict(key=revisions.key(rec),start=rec["start"],end=rec["end"],source=rec["source"]) for rec in history],
        period=dict(start=w["start"],end=w["end"],source=w["source"],observed=w.get("observed"),
                    count=w.get("days_with_data"),days=performance.days(w)),
        series=timeline,outlook=scenarios,attribution=attribution(w),groups=groups,items=rows,
        alternatives=alternatives,actions=new,top=[x["key"] for x in selected],experiments=exp,canStart=perf["can_start"],
        trialKey=perf["expected"],alerts=alerts,gaps=dict(gaps),recentFlags=len(today_reads),notices=dict(notices),
        peers=sorted(peers,key=lambda v:-v["published"])[:5],scanned=state.get("scanned"),trends=trending[:5],
        ideas=[{k:x[k] for k in ("name","title","opportunity","certainty")} for x in r["ideas"][:3]],
        graded=journal["graded"],pending=len(journal["pending"]),history=len(journal["history"]))


def traffic(w):
    rows=((w or {}).get("breakdowns") or {}).get("traffic") or []
    if not isinstance(rows,list):return None
    vals=[x for x in rows if isinstance(x,dict) and type(x.get("views")) in (int,float)]
    if not vals:return None
    leader=max(vals,key=lambda v:v["views"])
    return dict(name=leader.get("insightTrafficSourceType") or leader.get("label") or leader.get("key"),
                views=leader["views"],total=sum(x["views"] for x in vals))


def brief(r):
    if r.get("demo") or r.get("empty"):return r
    return dict(window=r["window"],source=r["period"],date=r["today"],attribution=r["attribution"],
        outlook=r["outlook"],top=[a for a in r["actions"] if a["key"] in r["top"]],
        monitor={k:r["monitor"].get(k) for k in ("status","beat","current","change","next","milestone","quota","quality")},
        gaps=r["gaps"],notices=r["notices"],graded=r["graded"],pending=r["pending"])


def markdown(p,r):
    fa=p["lang"]=="fa"
    tr=lambda a,b:a if fa else b
    m=r["monitor"]
    local=lambda t:datetime.fromtimestamp(t,base.tz(m["zone"])).strftime("%Y-%m-%d %H:%M") if t else "—"
    def safe(x):
        return "—" if x is None else re.sub(r'[<>\[\]#|*\\\x00-\x1f]'," ",str(x))
    def field(name,value):return "- "+name+" · "+safe(value)
    c=m["current"]
    a=r["attribution"]
    lines=["# "+tr("گزارش رشد","Growth report")+" · "+safe(p["name"]),local(r["at"])+" · "+m["zone"],"",
           field(tr("آخرین شمارنده","Last channel counter"),local(c.get("at"))),
           field(tr("مشترک","Subscribers"),c.get("subscribers")),field(tr("کل بازدید","Total views"),c.get("views"))]
    for key,label in (("previous",tr("نسبت به مشاهدهٔ قبلی","Previous observation")),("yesterday",tr("نسبت به دیروز","Since yesterday"))):
        item=m[key] or {}
        lines.extend([field(label,local(item.get("start"))),field(tr("تغییر بازدید","View change"),item.get("views")),
                      field(tr("تغییر مشترک","Subscriber change"),item.get("subscribers"))])
    w=r["period"]
    lines.extend(["","## "+tr("سهم محتوا","Content attribution"),r["window"],
        field(tr("منبع","Source"),w["source"].upper()),
        field(tr("روزهای دارای داده از بازه","Days with data in window"),
              str(w["count"])+" / "+str(w["days"]) if w["count"] is not None else None),
        field(tr("خالص کانال","Channel net"),a["net"]),field(tr("منتسب به محتوا","Attributed"),a["attributed"]),
        field(tr("باقی‌مانده بدون انتساب","Unattributed"),a["gap"])])
    for g in r["groups"]:
        label=tr("شورت","Shorts") if g["format"]=="short" else tr("ویدیوهای بلند","Long videos")
        lines.extend(["","### "+label+" · "+str(g["n"]),field(tr("بازدید","Views"),g["views"]),
                field(tr("جذب ناخالص","Gross gains"),g["gained"]),
                field(tr("جذب در هزار بازدید","Gains per 1,000 views"),g["per1k"])])
    lines.extend(["",tr("جذب ناخالص با خالص پس از ریزش متفاوت است. نرخ جذب فقط برای ویدیوهای دارای قالب مشخص محاسبه شده است.",
                        "Gross gains exclude losses. Format rates only cover identified uploads."),"",
                  "## "+tr("اقدام‌های امروز","Today’s actions")])
    labels={"views":tr("بازدید","Views"),"per1k":tr("جذب در هزار بازدید","Gains per 1K"),
            "avg_pct":tr("درصد تماشا","Viewed %"),"ctr":tr("نرخ کلیک","CTR")}
    for key in r["top"]:
        x=next(a for a in r["actions"] if a["key"]==key)
        lines.append(field(ACTIONS[x["kind"]][0 if fa else 1],x["title"]))
        if x.get("hint"):
            h=x["hint"]
            lines.append("  "+labels.get(h["metric"],h["metric"])+" · "+str(round(h["value"],2))+
                     tr(" · میانهٔ مرجع "," · peer median ")+str(round(h["median"],2))+
                     tr(" · تعداد مرجع "," · peers ")+str(h["n"]))
    diff=m["change"] or {}
    lines+=["","## "+tr("تغییرات ویدیوهای مشترک","Matched public video changes"),
            local(diff.get("start"))+" → "+local(diff.get("end")),field(tr("جمع تغییر","Net view change"),diff.get("views"))]
    if m.get("quality",{}).get("state","ok")!="ok":
        lines.append(tr("برخی ثبت‌های پایش برای محاسبه قابل استفاده نبودند. کیفیت تاریخچه را در داشبورد ببین.",
                        "Monitor history needs review. Check the dashboard before interpreting changes."))
    if m["legacy"]:
        lines.append(tr("این مقایسه بر پایهٔ نمونه‌های ذخیره‌شده است.","Compared stored samples."))
    changes=[x for x in m["movers"] if x["gain"]]
    for x in changes[:6]:lines.append(field(safe(x["title"]),x["gain"]))
    if any(x["gain"]<0 for x in changes):
        lines.append(tr("کاهش شمارنده می‌تواند ناشی از اصلاح آمار باشد.","A lower counter can reflect a revision."))
    if m["movers"]:
        lines.append(field(tr("ویدیوهای بدون تغییر در این فاصله","Unchanged in interval"),len(m["movers"])-len(changes)))
    lines+=["","## "+tr("موضوع‌های پیشنهادی","Topic leads")]
    for x in r["ideas"]:lines.append(field(safe(x["name"]),x["opportunity"]))
    lines+=["","## "+tr("انتشارهای اخیر رقبا","Recent peer uploads"),local(r.get("scanned"))]
    for x in r["peers"]:lines.append(field(safe(x["channel"]),x["title"]))
    o=r["outlook"]
    lines+=["","## "+tr("مسیر رشد","Growth outlook"),
            field(tr("هدف مشترک","Subscriber target"),o["target"]),field(tr("افق زمانی به روز","Horizon in days"),o["horizon"]),
            field(tr("رشد خالص روزانهٔ لازم","Daily net needed"),o["need"]),
            field(tr("روزهای متوالی برای برآورد","Consecutive days for projection"),o["used"])]
    if not o["ready"]:
        lines.append(tr("برای برآورد، ۱۴ روز متوالی، گزارش حداکثر ۷ روزه و شمارندهٔ معتبر در ۴۸ ساعت اخیر لازم است.",
                        "Projections need 14 consecutive days, analytics within seven days and a subscriber count within 48 hours."))
    for z,label in zip(o["scenarios"],(tr("محافظه‌کارانه","Conservative"),tr("میانه","Median"),tr("خوش‌بینانه","Optimistic"))):
        lines+=["","### "+label,field(tr("تخمین مشترک","Projected subscribers"),z["projected"]),
                field(tr("ساعت تماشای دوره","Watch hours in period"),z["hours"])]
    lines+=["","## "+tr("پایش","Monitoring"),
            field(tr("هشدار عملکرد تازه از آغاز پایش","Performance flags since monitoring began"),r["recentFlags"]),
            field(tr("کل هشدارهای رشد نخوانده","All unread growth flags"),r["notices"].get("surge",0)),
            field(tr("هشدار افت","Drop flags"),r["notices"].get("drop",0)),
            field(tr("موعد بعدی","Next milestone"),local((m.get("milestone") or {}).get("at"))),
            field(tr("بررسی بعدی انتشارها","Next upload API check"),local(m.get("next")) if m["status"]=="running" else None),"",
            tr("خط تیره یعنی داده کافی نیست. پیشنهادها فرضیه‌اند و اثر قطعی را اثبات نمی‌کنند.",
               "A dash indicates missing evidence. These hypotheses do not establish cause.") ]
    return "\n".join(lines)+"\n"


def save_report(p,r,automatic=False):
    name=("Morning" if automatic else "Growth")+"-"+r["today"]+"-"+p["lang"]
    if not automatic:name+="-"+str(r["at"])+"-"+uuid4().hex[:6]
    dest=base.profile_dir(p["slug"])/"reports"/(name+".md")
    if not dest.exists():base.save(dest,markdown(p,r))
    return dest.name


def daily(p,now):
    if not pulse.path(p).exists():return
    state=pulse.book(p)
    c=state["schedule"]
    dt=datetime.fromtimestamp(now,base.tz(c["zone"]))
    if not c["daily"] or dt.hour<c["hour"]:return
    name="Morning-"+str(dt.date())+"-"+p["lang"]+".md"
    if (base.profile_dir(p["slug"])/"reports"/name).exists():return
    try:
        r=build(p,{},now)
        if not r.get("empty") and not r.get("demo"):save_report(p,r,True)
        if state["runtime"].get("briefError"):
            state["runtime"].pop("briefError")
            pulse.save(p,state)
    except (ValueError,TypeError,KeyError,OSError):
        if not state["runtime"].get("briefError"):
            state["runtime"]["briefError"]="local"
            pulse.save(p,state)


def run(p,action,d):
    if d.get("online"):raise ValueError("Local growth report only")
    if action=="growth":return build(p,d)
    if p["slug"]=="demo" or not p.get("channel_id") or p["channel_id"]!=d.get("channel_id"):
        raise ValueError("Verify the channel")
    r=build(p,d)
    if not r.get("expected") or d.get("expected")!=r["expected"]:
        raise ValueError("اطلاعات تغییر کرد. دوباره بارگذاری کن. / Reload to review new data.")
    op=d.get("op")
    if op=="export":
        r["report"]=save_report(p,r)
        return r
    data=book(p)
    key=d.get("key")
    row=next((a for a in r["actions"] if a["key"]==key),None)
    if op=="goal":
        if type(d.get("target")) is not int or not 1<=d["target"]<=10**9 or d.get("days") not in (7,30,60,90,180,365):
            raise ValueError("هدف و بازه معتبر لازم است. / Invalid target or horizon.")
        data.update(target=d["target"],days=d["days"])
    elif op in ("experiment_finish","experiment_cancel","experiment_start"):
        args=dict(expected=r["trialKey"],window=r["window"])
        if op=="experiment_start":
            if not row or not row.get("hint") or row["state"]!="accepted" or row.get("historical") or d.get("confirmed") is not True:
                raise ValueError("ابتدا تغییر را تأیید کن. / Confirm the applied change first.")
            if not isfinite(float(base.number(d.get("target")) or 0)):raise ValueError("Invalid target")
            if d.get("baseline"):
                if not row.get("alternative") or row["alternative"]!=d["baseline"]:raise ValueError("Check baseline source")
                base_args=dict(window=row["alternative"])
                other=performance.run(p,"performance",base_args)
                if not other["can_start"] or other["expected"]!=d.get("baselineRevision"):
                    raise ValueError("گزارش مبنا تغییر کرد. / Review the updated baseline.")
                args.update(window=row["alternative"],expected=other["expected"])
            args.update(video=row["video"],hypothesis=d.get("hypothesis"),metric=d.get("metric"),target=d.get("target"))
        else:
            if not any(t["id"]==d.get("trial") for t in r["experiments"]):raise ValueError("Unknown trial")
            args["trial"]=d["trial"]
        performance.run(p,op,args,growth_key=key)
        return build(p,d)
    elif op in ("accepted","rejected","later","done","reset"):
        if not row or row.get("state")=="testing":raise ValueError("Check the open action")
        if op=="reset":
            if key not in data["actions"]:raise ValueError("Not saved")
            del data["actions"][key]
        else:
            obj={k:v for k,v in row.items() if k not in ("trial","trialAt","historical","measures","alternative","until","note")}
            obj.update(state=op,updated=r["at"])
            if op=="later":
                if d.get("days") not in (1,3,7):raise ValueError("Choose 1, 3 or 7 days")
                obj["until"]=r["at"]+d["days"]*DAY
            if op=="done":
                note=str(d.get("note") or "").strip()
                if not 1<=len(note)<=500:raise ValueError("نتیجه را بنویس. / Enter a result.")
                obj["note"]=note
            data["actions"][key]=obj
    else:raise ValueError("Unknown growth action")
    data["revision"]+=1
    data["audit"]=(data["audit"]+[dict(at=r["at"],op=op,key=key if row else None)])[-300:]
    base.save(location(p),data)
    return build(p,d)
