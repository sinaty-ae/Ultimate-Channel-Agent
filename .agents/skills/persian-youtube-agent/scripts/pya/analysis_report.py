"""Local period comparison and evidence-based summaries. No remote text generation."""
from . import metrics,base,revisions

def comparison(p,first,second):
    if not first or not second or first==second:raise ValueError("دو بازهٔ متفاوت انتخاب کن. / Select two different periods.")
    current,old=(metrics.snapshot(p,k) for k in (first,second))
    if current["source"]!=old["source"] or current.get("api_version")!=old.get("api_version"):
        raise ValueError("منبع دو بازه باید یکی باشد. / Choose matching data sources.")
    a,b=metrics.period(current["start"],current["end"])
    c,d=metrics.period(old["start"],old["end"])
    if b-a!=d-c:raise ValueError("دو بازه باید هم‌طول باشند. / Choose periods of equal length.")
    if max(a,c)<=min(b,d):raise ValueError("دو بازه هم‌پوشانی دارند. / Choose non-overlapping periods.")
    output=[]
    for fmt,g in current["groups"].items():
        if fmt not in old["groups"]:continue
        for key in ["views","hours","gained","lost","net","likes","comments","shares","ctr","per1k"]:
            new=g["stats"].get(key)
            prior=old["groups"][fmt]["stats"].get(key)
            if new is not None and prior is not None:
                output.append(dict(format=fmt,metric=key,value=new,prior=prior,change=round(new-prior,3)))
    return dict(first=first,second=second,rows=output)

def analysis(p,r):
    if not r:raise ValueError("ابتدا آمار را دریافت کن. / Get data first.")
    def f(fa,en):return base.tr(p["lang"],fa,en)
    def clean(s):return " ".join(str(s).replace("|","·").split())
    def val(n):
        if n is None:return "—"
        return f"{n:,}" if isinstance(n,int) else f"{n:,.2f}".rstrip("0").rstrip(".")
    def days(w):return w["start"]+" → "+w["end"]
    all_stats=r["groups"]["all"]["stats"]
    lines=["# "+f("تحلیل عملکرد","Channel review")+" · "+clean(p["name"]),days(r)+" · "+r["source"],""]
    if r.get("observed"):lines.append(f("زمان دریافت به وقت UTC  ","Retrieved UTC  ")+r["observed"])
    lines.extend(r["warnings"])
    if r.get("calendar_days"):
        lines.append(f("روزهای دارای ردیف آماری  ","Days with reported data  ")+str(r["days_with_data"])+" / "+str(r["calendar_days"]))
    lines.append(f("ویدیوهای دارای زمان دقیق و بازدید روز اول  ","Uploads with exact publication time and first-day views  ")+str(r["timed_count"]))
    lines.append(f("شناسهٔ دریافت  ","Observation  ")+r["revision"][:12])
    if not r.get("prior_key"):lines.append(f("دورهٔ قبلی هم‌طول و از همین منبع موجود نیست.","No preceding period from the same source."))
    else:lines.append(f("دورهٔ مقایسه  ","Comparison period  ")+" → ".join(r["prior_key"].split("_")[:2]))
    def table(headers,rows):
        lines.extend([""," | ".join(headers)," | ".join(["---"]*len(headers))])
        lines.extend(" | ".join(clean(x) for x in row) for row in rows)
        lines.append("")
    def section(t):lines.extend(["","## "+t,""])
    section(f("نتیجهٔ کل کانال","Channel totals"))
    keys={"views":f("بازدید","Views"),"hours":f("ساعت","Hours"),"gained":f("جذب","Gained"),"lost":f("ریزش","Lost"),
        "net":f("خالص","Net"),"likes":f("پسند","Likes"),"shares":f("اشتراک‌گذاری","Shares"),"comments":f("نظر","Comments"),"ctr":f("نرخ کلیک تصویر ٪","Thumbnail CTR %")}
    totals=[]
    prior=r["groups"]["all"]["previous"] or {}
    for k,label in keys.items():
        new,prev=all_stats.get(k),prior.get(k)
        if new is not None:totals.append([label,val(new),val(prev),val(new-prev) if prev is not None else "—"])
    table(f(["شاخص","بازهٔ جاری","قبلی","تغییر"],["Metric","Current","Prior","Change"]),totals)
    if r.get("attributed_net")!=None:
        lines.append(f("خالص منتسب به ردیف‌های محتوا","Net attributed to listed content")+"  "+val(r["attributed_net"])+
                     f("  •  اختلاف با خالص کل  ","  •  Difference from total  ")+val(all_stats["net"]-r["attributed_net"]))
    if r.get("view_delta") is not None:
        lines.append(f("مجموع ردیف‌های محتوا  ","Listed views  ")+val(all_stats["views"]-r["view_delta"])+f("  •  اختلاف با علامت  ","  •  Signed difference  ")+f'{r["view_delta"]:+,}')
    for fmt,g in r["groups"].items():
        if fmt=="all": continue
        name=f(dict(short="شورت",long="ویدیوی بلند",post="پست",unknown="نامشخص",live="زنده")[fmt],fmt.title())
        s=g["stats"]
        section(name+" · "+val(s["views"])+" "+f("بازدید","views"))
        if all_stats["views"] and s["views"]!=None:
            lines.append(f("سهم بازدید  ","Share of views  ")+val(100*s["views"]/all_stats["views"])+"%  •  "+
                         f("جذب در هزار بازدید  ","Gained per thousand  ")+val(s["per1k"]))
        table(f(["عنوان","بازدید","ساعت","جذب","خالص","درصد تماشا"],["Title","Views","Hours","Gained","Net","Avg viewed %"]),
              ([i["title"],val(i["views"]),val(i["hours"]),val(i["gained"]),val(i["net"]),val(i["avg_pct"])] for i in g["items"]))
        lines.extend(g["advice"])
    if r.get("daily"):
        section(f("روند روزانه در تقویم یوتیوب","Daily trends, YouTube reporting calendar"))
        best=max(r["daily"],key=lambda d:d["views"])
        subs=max(r["daily"],key=lambda d:d["subscribersGained"]-d["subscribersLost"])
        lines.append(f("بیشترین بازدید در ","Most views on ")+best["day"]+f(" و بالاترین تغییر خالص مشترک در "," and highest net subscriptions on ")+subs["day"])
        table(f(["روز","بازدید","دقایق تماشا","جذب","ریزش","خالص"],["Day","Views","Minutes","Gained","Lost","Net"]),
            ([d["day"],val(d["views"]),val(d["estimatedMinutesWatched"]),val(d["subscribersGained"]),val(d["subscribersLost"]),val(d["subscribersGained"]-d["subscribersLost"])] for d in r["daily"]))
    for k,rows in r.get("breakdowns",{}).items():
        section(f(dict(countries="کشورها",traffic="مسیر ورود",devices="دستگاه",audience="وضعیت اشتراک")[k],k.title()))
        if rows:
            table(f(["گروه","بازدید","سهم از کل ٪","ساعت"],["Group","Views","% of channel views","Hours"]),
                ([i["label"],val(i["views"]),val(100*i["views"]/all_stats["views"]) if all_stats["views"] else "—",val(i["hours"])] for i in rows[:20]))
        else:lines.append(f("اطلاعات کافی در دسترس نبود.","Insufficient data."))
    lines.append(f("جزئیات به ۲۰ ردیف اول هر تفکیک محدود است. اختلاف‌ها علت افت یا رشد را اثبات نمی‌کنند.",
                   "Breakdowns show up to 20 rows each. Changes do not establish the cause."))
    report="\n".join(lines)
    dest=base.profile_dir(p["slug"])/"reports"/("Analysis-"+metrics.window_key(r)+"-"+p["lang"]+".md")
    revisions.write_report(p,dest,report)
    base.save(dest.with_suffix(".meta.json"),dict(channel=p["channel_id"],basis=r["basis"],
                                               content=revisions.fingerprint(report)))
    return dict(name=dest.name,report=report)
