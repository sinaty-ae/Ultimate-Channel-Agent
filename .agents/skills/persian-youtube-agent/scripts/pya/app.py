from datetime import date,timedelta,datetime
import json
from .base import (HOME, get_profile,set_profile,profiles,profile_dir,save,tz,tr,stamp)
from .metrics import archive,history,snapshot,videos,outliers
from .editor import draft,plan,remember,comments,known,duplicates,hook,package,daily,audit
from .media import analyze,retention
from . import VERSION, workspace, catalog, revisions, connection, sync_service, analysis_report, metrics

def seed():
    # A missing/damaged marker must not reassign the folder or recreate sample data.
    try:
        folder=profile_dir("demo")
        if folder.exists() and any(folder.iterdir()):return
    except (ValueError,OSError,RuntimeError):return
    p=set_profile("demo",dict(name="استودیوی نمونه • Demo",zone="UTC",audience="علاقه‌مندان به عکاسی",
        topics=["ثبت حرکت","نور پنجره","رنگ در شب","شروع عکاسی با گوشی","چیدمان قاب","ساخت سایه","لنز دستی"],
        voice="فارسی محاوره‌ای، با یک مثال تصویری",brand="فیروزه‌ای و مشکی"),True)
    titles=["عکاسی از باران","تفاوت دو لنز","نور غروب","روایت با تصویر","پرتره کنار پنجره","عکاسی در بازار",
            "تنظیم نور در خانه","تقارن در شهر","ترکیب‌بندی ساده","یک قاب در سفر","سایه‌های بلند","عکاسی ماکرو"]
    for ix,a in enumerate((date(2026,12,7),date(2026,12,14))):
        data=[]
        for i,t in enumerate(titles):
            b=i%6
            dt=date(2026,8,3)+timedelta(days=(b%3)*7+int(b>=3)*2+int(i>=6)*28)
            data.append(dict(id=f"sample{i}",title=t,views=([1580,946,722,674,385,288,5270,4321,3770,2150,1690,845][i]*(8+2*ix))//10,
                format="long" if i<6 else "short",gained=[35,14,9,13,6,3,17,9,19,12,10,8][i]+ix,
                lost=int(i%3==0),impressions=4200+i*250,ctr=round(6.7-b*.57+.3*ix,2),hours=round((119-14*b)*(1 if i<6 else .14)*(1+.1*ix),2),
                avg_pct=(54 if i<6 else 89)-b*3,first24=200+40*b+50*ix,published=str(dt)+("T17:00:00Z" if b<3 else "T19:00:00Z")))
        archive(p,videos(json.dumps(data)),str(a),str(a+timedelta(days=6)),"demo")

def weekly(p,r):
    f=lambda a,b:tr(p["lang"],a,b)
    if not r: raise ValueError("No data")
    start,end=date.fromisoformat(r["start"]),date.fromisoformat(r["end"])
    is_week=(end-start).days==6
    name=f("گزارش هفتگی","Weekly report") if is_week else f("گزارش بازه","Period report")
    def show(n): return "—" if n is None else str(n)
    out=[f'# {name} · {p["name"]}',"",f'{start} — {end} · {r["source"]}',""]
    if r["source"]=="demo": out.append(f("همهٔ اعداد آزمایشی‌اند.","Synthetic data only."))
    out.extend(r["warnings"])
    for k,g in r["groups"].items():
        s=g["stats"]
        out.extend(["","## "+f(dict(all="همه",long="بلند",short="شورت",unknown="نامشخص",live="زنده",post="پست")[k],k.title()),"",
           "| "+f("شاخص | این بازه | بازه قبل","Metric | This period | Prior period")+" |","|---|---:|---:|"])
        for label,id in [(f("بازدید","Views"),"views"),(f("ساعت تماشا","Watch hours"),"hours"),
              (f("جذب","Gained"),"gained"),(f("خالص","Net"),"net"),("CTR %","ctr"),(f("جذب به هزار بازدید","Gained per 1k"),"per1k")]:
            out.append(f'| {label} | {show(s[id])} | {show((g["previous"] or {}).get(id))} |')
        if k!="all":
            out.extend(["",*g["advice"],""])
            for item in g["items"][:3]:
                out.append(f'- {" ".join(item["title"].split())} · {item["views"]:,} '+f("بازدید","views"))
            if g["timing"]:
                z=g["timing"][0]
                out.extend(["",f("زمان پیشنهادی برای آزمایش","Time to test")+f' · {z["day"]} {z["hour"]:02d}:00 {p["zone"]} · n={z["n"]}'])
    out+=["","## "+f("برنامهٔ پیشنهادی بعدی","Suggested next plan"),""]
    cal=plan(p,"",str(max(datetime.now(tz(p["zone"])).date(),end+timedelta(days=1))),8,r)
    for x in cal["slots"]:
        out.append(f'- {x["date"]} · {x["time"] or "—"} · {x["format"]} · {x["topic"]}')
    if not cal["slots"]: out.append(f("موضوع تازه به پروفایل اضافه کن.","Add fresh topics to your profile."))
    out+=["",cal["note"]]
    return "\n".join(out)

def run(slug,action,d=None):
    d=d or {}
    if action.startswith("ai_") or (action in ("welcome_script","assist_ask","assist_reply","assist_script")
                                   and str(d.get("model","")).startswith("@")):
        from . import ai_hub
        return ai_hub.route(slug,action,d,lambda: _dispatch(slug,action,d))
    return _dispatch(slug,action,d)


def _dispatch(slug,action,d):
    if action=="list":
        if d.get("inventory"):
            from .base import profile_inventory
            return profile_inventory()
        return profiles()
    if action=="create": return set_profile(slug,d,True)
    if action.startswith("welcome_"):
        from . import onboarding
        return onboarding.run(slug,action,d)
    p=get_profile(slug)
    if d.get("lang") in ("fa","en"): p["lang"]=d["lang"]
    if action.startswith("content_"):
        from . import content_studio
        return content_studio.run(p,action,d)
    l=p["lang"]
    txt=d.get("text","")
    sel=d.get("window","")
    if action.startswith("assist_"):
        from . import assistant_lab
        return assistant_lab.run(p,action,d)
    if action in ("ledger","production") or action.startswith("production_"):
        from . import production
        return production.run(p,action,d)
    if action in ("growth","growth_update"):
        from . import growth
        return growth.run(p,action,d)
    if action=="growth_monitor":
        from . import login
        return login.configure(p,d)
    if action=="pulse_update":
        from . import pulse
        return pulse.run(p,d)
    if action in ("learn_preview","learn_save"):
        from . import learning
        return learning.edit(p,action,d)
    if action=="hub_comments_key":
        from . import comment_access
        return comment_access.configure(p,d)
    if action in ("hub","hub_plan","hub_sync","hub_inspect","hub_tracking"):
        from . import hub
        return hub.run(p,action,d)
    if action in ("decisions","decision_update","decision_input","decision_agenda"):
        from . import decisions
        result=decisions.run(p,action,d)
        if action=="decision_agenda":
            from . import production
            return production.shared_agenda(p,result)
        return result
    if action=="strategy":
        from . import strategy
        return strategy.report(p,d)
    if action=="radar_images":
        from . import thumbnails
        return thumbnails.peer_images(p,d)
    if action in ("performance", "experiment_start", "experiment_finish", "experiment_cancel"):
        from . import performance
        return performance.run(p, action, d)
    if action in ("rivals","radar","radar_expand","radar_mark","radar_follow","radar_next","radar_recover","radar_feedback","radar_plan","radar_scout","radar_recheck","radar_observe") or action.startswith("rival_"):
        from . import rivals
        return rivals.run(p, action, d)
    if action=="profile": return set_profile(slug,d)
    if action=="save_draft":return workspace.update(p,d)
    if action=="compare_revision":
        from . import revision_diff
        return revision_diff.compare(p,d)
    if action=="restore":return revisions.recover(p,sel,d["version"],d["expected"])
    if action=="catalog":return catalog.build(p,history(p))
    if action=="catalog_refresh":
        if d.get("online") is not True:raise ValueError("Explicit read-only online action required")
        return catalog.refresh(p)
    if action=="analyze":return analysis_report.analysis(p,snapshot(p,sel))
    if action=="compare":return analysis_report.comparison(p,sel,d.get("other"))
    if action.startswith("yt_"):
        connection.check_profile(p)
        if action=="yt_status":return dict(connection.status(p),channel_id=p["channel_id"])
        if action=="yt_disconnect":return connection.disconnect(p)
        if action=="yt_schedule":return connection.schedule(p,int(d["minutes"]),int(d.get("days",28)))
        if action in ("yt_connect","yt_refresh","yt_detail"):
            if d.get("online") is not True:raise ValueError("Explicit read-only online action required")
            if action=="yt_connect":return connection.connect(p,d.get("client"))
            if action=="yt_detail":return sync_service.detail(p,sel,d["video"],d["mode"])
            return sync_service.refresh(p,days=int(d.get("days",28)),start=d.get("start",""),end=d.get("end",""),compare=d.get("compare") is True)
    if action in ("import_preview","import_checked","import"):
        if action=="import":
            data=videos(txt,d.get("format","unknown"),p["channel_id"])
        else:
            from . import import_review
            review,data=import_review.prepare(p,d)
            if action=="import_preview":return review
            import_review.validate(review,d)
        rec=archive(p,data,d["start"],d["end"],replace=d.get("replace") is True)
        sel=metrics.window_key(rec)
        action="dashboard"
    if action in ("dashboard","period_status"):
        from . import window_health
        records,health=window_health.inventory(p)
        if action=="period_status":return health
        today=str(datetime.now(tz(p["zone"])).date())
        if sel and d.get("allow_fallback") is True and not any(metrics.window_key(r)==sel for r in records):
            health["selection_missing"]=True
            sel=""
        r=snapshot(p,sel,records=records)
        reports=sorted((f.name for f in (profile_dir(slug)/"reports").glob("*.md") if f.is_file() and f.resolve()==f),reverse=True)
        index=catalog.build(p,records)
        return dict(profile=p,report=r,periods=health,build=VERSION,assistant_v2=True,workspace=workspace.draft(p),catalog=index,
                    curves=workspace.curves(p,index),ideas=known(p),today=today,daily=daily(p,today,r),reports=reports,connection=connection.status(p) if slug!="demo" else None)
    if action=="past_analysis":return revisions.past(p,sel,d["version"])
    if action=="read_report":
        path=profile_dir(slug)/"reports"
        for file in path.glob("*.md"):
            if file.is_file() and file.name==d["name"] and file.resolve()==file:
                return file.read_text(encoding="utf-8-sig")
        raise ValueError("Report not found")
    if action=="audit":
        return audit(p,snapshot(p,sel))
    if action=="daily":
        return daily(p,d.get("start") or str(datetime.now(tz(p["zone"])).date()),snapshot(p,sel),outliers(txt,p["zone"]) if txt else None)
    if action in ("weekly","export"):
        r=snapshot(p,sel)
        md=weekly(p,r)
        if action=="weekly": return md
        path=profile_dir(slug)/"reports"/(metrics.window_key(r)+"-"+l+".md")
        revisions.write_report(p,path,md)
        return dict(path=str(path),report=md)
    if action=="draft": return draft(p,d)
    if action=="check": return dict(duplicates=duplicates(p,d.get("title")),hook=hook(d["hook"]) if d.get("hook") else None,pair=package(d["title"],d.get("thumb",""),l) if d.get("title") else None)
    if action=="remember": return remember(p,d["topic"])
    if action=="plan": return plan(p,txt,d["start"],float(d.get("hours",8)),snapshot(p,sel),d.get("allow_repeat") is True)
    if action=="comments": return comments(p,txt)
    if action=="competitors": return outliers(txt,p["zone"])
    if action=="transcript": return analyze(txt,l,int(d.get("min",20)),int(d.get("max",55)))
    if action=="retention":
        if d.get("curve_id"):txt=workspace.curves(p,catalog.build(p,history(p)),d["curve_id"])
        return retention(txt,d.get("duration"),d.get("subtitles",""),d.get("axis","auto"),d.get("unit","auto"))
    raise ValueError("Unknown action")
