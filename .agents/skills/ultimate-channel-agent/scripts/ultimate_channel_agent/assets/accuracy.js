"use strict";

function repeatName(level){
 return f({duplicate:"عنوان بسیار مشابه",explained:"آموزش قبلی",lesson:"درس مرتبط قبلی",discussed:"پوشش در توضیحات",mention:"اشارهٔ گذرا",new:"سابقه‌ای پیدا نشد"},
 {duplicate:"Similar title",explained:"Covered in depth",lesson:"Related lesson",discussed:"Covered in description",mention:"Brief mention",new:"No prior match"})[level]||"—"
}
function signalName(v){
 const label=v.signal?.label;
 return ({possibleShort:f("شورت احتمالی · فقط مدت","Possible Short · duration"),likelyShort:f("نشانهٔ شورت · تأیید نشده","Likely Short · unverified")})[label]||format(v.format)
}
function publicKeyBox(r){
 const ok=r.access!=="missing";
 return `<details class="axAccess" id="axKeyBox"><summary>${icon("chat",16)}${f("نظرات عمومی","Public comments")}<b>${ok?f("کلید تنظیم شده","Key configured"):f("نیاز به کلید API","API key needed")}</b>${icon("down",15)}</summary>
  ${note(f("برای نظرات عمومی، کلید محدود به YouTube Data API v3 را فقط در این فرم محلی وارد کن. کلید با حساب ویندوز رمزگذاری می‌شود و برای همهٔ کانال‌های این برنامه کاربرد دارد. مجوزهای یوتیوب تغییری نمی‌کنند.","Enter a YouTube Data API v3 restricted key only in this local form. It is encrypted for this Windows account and applies to all profiles. YouTube permissions remain unchanged."))}
  ${r.access==="environment"?note(f("کلید از محیط اجرای برنامه خوانده می‌شود.","Using the key configured in this process.")):
    `<div class="axKeyLine"><div><label for="axKey">Google API key</label><input id="axKey" type="password" dir="ltr" spellcheck="false" maxlength="128" autocomplete="off"></div>
     ${act("axStore","shield",f("ذخیره روی دستگاه","Save locally"))}
     ${ok?act("axForget","trash",f("حذف کلید","Forget key")):""}</div>`}
  ${note(f("بدون کلید می‌توانی نظرها را در بخش ویدیو و شواهد به‌صورت دستی وارد کنی.","Without a key, paste authorized comments in Video evidence."))}
 </details>`
}
function readErrors(r){
 const issues=r.last?.issues||[];
 if(!r.last?.failed)return "";
 const names=f({commentsDisabled:"نظرات غیرفعال است",videoNotFound:"ویدیو پیدا نشد",notPublic:"ویدیو عمومی نیست",channelMismatch:"کانال همخوانی ندارد",notPublished:"انتشار تأیید نشد",notReturned:"پاسخی برای این شناسه نیامد",keyInvalid:"کلید نامعتبر",apiKeyInvalid:"کلید نامعتبر",publicKeyRequired:"کلید عمومی لازم است",keyRestricted:"محدودیت کلید",dailyLimitExceeded:"اتمام سهمیهٔ روزانه",rateLimitExceeded:"تعداد درخواست بیش از حد",ipRefererBlocked:"محدودیت کلید",accessNotConfigured:"API فعال نیست",insufficientPermissions:"مجوز کافی نیست",quotaExceeded:"اتمام سهمیه",network:"خطای ارتباط",imageRead:"تصویر دریافت نشد",forbidden:"دسترسی رد شد",httpError:"خطای سرویس"},
 {commentsDisabled:"Comments disabled",videoNotFound:"Video not found",notPublic:"Not public",channelMismatch:"Channel mismatch",notPublished:"Unverified release",notReturned:"No result returned",keyInvalid:"Invalid key",apiKeyInvalid:"Invalid key",publicKeyRequired:"Key required",keyRestricted:"Restricted key",dailyLimitExceeded:"Daily quota reached",rateLimitExceeded:"Rate limit reached",ipRefererBlocked:"Restricted key",accessNotConfigured:"API disabled",insufficientPermissions:"Missing permission",quotaExceeded:"Quota reached",network:"Connection error",imageRead:"Image unavailable",forbidden:"Access denied",httpError:"Service error"});
 return `<details class="icCard axErrors"><summary>${f("گزارش خطاهای آخرین دریافت","Latest read errors")} · ${nf(r.last.failed)}</summary>
 ${issues.length?issues.map(x=>`<div><bdi>${esc(x.stage)} ${x.status?"HTTP "+nf(x.status):""}</bdi> · ${esc(names[x.reason]||x.reason)}
 <small>${x.ids.map(id=>esc(r.archive.find(v=>v.id===id)?.title||id)).join(" · ")}</small></div>`).join(""):note(f("در نسخهٔ قبلی جزئیات خطا ثبت نشده. از دریافت بعدی علت و ویدیو نمایش داده می‌شوند.","Earlier runs did not record reasons. Future reads will show errors by video."))}</details>`
}

function accuracyDesk({r,body,goals,focus,changeFocus,setGoal,save,open,track}){
 const a=r.accuracy,rows=r.checks,channels=rows[0]?.drops||[],n=rows.length*channels.length;
 const stable=rows.reduce((sum,x)=>sum+x.retained,0),rate=n?Math.round(stable*100/n):null;
 const fmt=v=>v==null?"—":nf(v),pct=v=>v==null?"—":nf(v)+f("٪","%");
 const selected=rows.find(x=>x.key===focus)||rows[0];
 const tile=(num,cls)=>`<bdi class="axCell ${cls}">${fmt(num)}</bdi>`;
 const labels=f({historical:"انتشار قبلی",legacy:"فاقد پیش‌بینی",unlinked:"منتظر اتصال ویدیو",period:"بازهٔ نامناسب",format:"قالب نامشخص",awaiting:"منتظر دادهٔ کافی",graded:"ارزیابی شده"},
 {historical:"Historical",legacy:"No forecast",unlinked:"Link an upload",period:"Ineligible window",format:"Unknown format",awaiting:"Awaiting data",graded:"Evaluated"});
 const expectation=above=>above?f("بالاتر از میانه","Above median"):f("برابر یا کمتر از میانه","At or below median");
 const metrics=f({first24:"بازدید ۲۴ ساعت اول",per1k:"جذب مشترک در هزار بازدید",avg_pct:"درصد تماشای ویدیو",hours:"ساعت تماشا",views:"بازدید"},
 {first24:"First 24h views",per1k:"Subscribers per 1K views",avg_pct:"Average viewed",hours:"Watch hours",views:"Views"});
 const metric={subscribers:metrics.per1k,watch:metrics.hours,views:metrics.first24,course:metrics.avg_pct,balanced:f("ترکیب عملکرد","Combined performance")}[r.goal];
 const state=(num,rank)=>num==null||num>5?"out":num===rank?"same":"inside";
 const saved=selected&&a.rows.find(v=>v.plan&&!v.video&&v.key===selected.key);
 const heading=(ic,title)=>`<h2>${icon(ic,19)}${title}</h2>`;
 body.innerHTML=`<section class="axBoard">
  <header class="axHeadline"><div>${heading("pulse",f("سنجش پیشنهادها","Recommendation scorecard"))}
   <p>${f("با حذف هر رقیب، رتبهٔ موضوع‌ها دوباره محاسبه می‌شود.","Each column shows the ranking with one channel removed.")}</p></div>
   ${select("axGoal",f("هدف ارزیابی","Evaluation goal"),goals,r.goal)}</header>
  <div class="axMeters">
   <div class="axMetric axLead"><div class="axDial" style="--pct:${rate||0}%"><b>${pct(rate)}</b></div>
    <div><strong>${f("پایداری در پنج رتبهٔ اول","Top-five stability")}</strong><small>${n?nf(stable)+f(" از "," of ")+nf(n)+f(" جایگاه حفظ شد"," placements retained"):f("حداقل دو رقیب لازم است","At least two peers needed")}</small></div></div>
   <div class="axMetric">${icon("history",23)}<div><small>${f("پیش‌بینی‌های ثبت‌شده","Predictions recorded")}</small><strong>${nf(a.total-(a.states.legacy||0))} <small>${nf(a.graded)} ${f("ارزیابی شده","graded")}</small></strong></div></div>
   <div class="axMetric">${icon("spark",23)}<div><small>${f("دقت پس از انتشار","Post-release accuracy")}</small><strong>${a.rate==null?f("در انتظار نتیجه","Awaiting results"):pct(a.rate)} ${a.graded?`<small>${nf(a.hits)} / ${nf(a.graded)}</small>`:""}</strong></div></div>
  </div>
  ${selected?`<div class="axGrid">
   <section class="icCard axMatrix">
    <div class="icRow">${heading("network",f("آزمون حذف رقیب","Leave one channel out"))}<span class="icTag">${nf(channels.length)} ${f("کانال","channels")}</span></div>
    <p>${f("هر ستون یک رقیب حذف‌شده و هر خانه رتبهٔ جدید موضوع است.","Column headings name the excluded peer. Cells show the resulting rank.")}</p>
    <div class="axScroll" tabindex="0"><div class="axTable" style="--cols:${Math.max(channels.length,1)}">
      <div class="axHeading"><span>${f("موضوع و رتبهٔ فعلی","Topic and rank")}</span>${channels.map((d,i)=>`<span title="${esc(d.name)}"><bdi>${esc(d.name)}</bdi></span>`).join("")}</div>
      ${rows.map((x,i)=>`<button class="axRow" data-axrow="${i}" aria-pressed="${selected===x}">
       <span><b>${nf(x.rank)}</b>${esc(x.name)}</span>${x.drops.map(d=>tile(d.rank,state(d.rank,x.rank))).join("")}</button>`).join("")}
    </div></div>
    <div class="axLegend"><span>${f("رتبه ثابت","Unchanged")}</span><span>${f("در پنج رتبهٔ اول","Still top five")}</span><span>${f("خروج از پنج رتبه","Outside top five")}</span></div>
   </section>
   <aside class="icCard axDetail">
    <div class="icRow"><span class="icTag ok">${f("رتبهٔ ","Rank ")+nf(selected.rank)}</span><small>${f("امتیاز فرصت","Opportunity")} <bdi>${nf(selected.opportunity)} / ${nf(100)}</bdi></small></div>
    <h3>${esc(selected.name)}</h3><div class="axTitle">${esc(selected.title)}</div>
    <div class="axEvidence"><div><b>${nf(selected.support.title)}</b>${f("در عنوان","In titles")}</div><div><b>${nf(selected.support.other)}</b>${f("در متن","In text")}</div><div><b>${nf(selected.support.incidental)}</b>${f("اشارهٔ حذف‌شده","Mentions excluded")}</div></div>
    <p>${repeatName(selected.repeat)} ${selected.penalty?" · "+nf(selected.penalty)+f(" امتیاز کسر شد"," points deducted"):""}</p>
    ${selected.prior.length?`<small class="axPrior">${esc(selected.prior[0].title)}</small>`:""}
    ${channels.length?`<div class="axStays">${icon("network",15)}<span>${f("حضور بین پنج پیشنهاد اول","Top-five finishes")} <b>${nf(selected.retained)} ${f("از","of")} ${nf(channels.length)}</b></span></div>`:""}
    <div class="axExpectation"><small>${saved?f("ثبت‌شده · ","Recorded · "):""}${metric}</small><strong>${expectation(saved?saved.plan.above:selected.opportunity>=60)}</strong></div>
    <div class="axActions">${act("axSave",saved?"tick":"plus",saved?f("اتصال ویدیو","Link upload"):f("ثبت پیش‌بینی","Record forecast"),"primary")}${act("axOpen","bulb",f("طرح تولید","Brief"))}</div>
   </aside></div>`:`<div class="icCard">${note(f("این منبع هنوز پیشنهاد قابل ارزیابی ندارد.","No recommendations in this scope yet."))}</div>`}
   <section class="icCard axLedger">
    <div class="icRow">${heading("history",f("نتیجهٔ پیش‌بینی‌ها","Forecast outcomes"))}${act("axTrack","next",f("مدیریت و اتصال ویدیو","Manage uploads"))}</div>
    ${a.rows.length?a.rows.map(v=>`<details class="icLine"><summary><strong>${esc(v.name)}</strong><small>${esc(v.plan?.version||"—")}</small>
     <span class="icTag ${v.state==="graded"?v.hit?"ok":"warn":""}">${v.state==="graded"?v.hit?f("درست","Hit"):f("نادرست","Miss"):labels[v.state]}</span></summary>
     <p>${esc(v.title)} · ${stampLocal(v.created*1000)}</p>
     ${v.plan?note(f("پیش‌بینی ثبت‌شده","Frozen forecast")+" · "+expectation(v.plan.above)+" · "+f("رتبه ","Rank ")+nf(v.plan.rank)+" · "+f("امتیاز ","Score ")+nf(v.score)):""}
     ${v.state==="awaiting"?note(r.goal==="views"?f("آمار دقیق ۲۴ ساعت اول و دست‌کم سه نمونهٔ قبلی با همین قالب لازم است.","Requires exact first-day views and at least three comparable uploads at the time of saving."):f("گزارش تکمیل‌شده با حداقل سه ویدیوی هم‌قالب و هم‌سن لازم است.","Needs a completed window with three controls in the same format and age group.")+" · "+esc(v.plan.source)+" · "+nf(v.plan.days)+f(" روز"," days")):""}
     ${v.parts?`<bdi>${esc(v.window)} · ${nf(v.ratio,2)}×</bdi>${v.parts.map(t=>note(metrics[t.key]+" · "+nf(t.value)+" / "+nf(t.median)+" · "+nf(t.n)+f(" مرجع"," controls"))).join("")}`:""}</details>`).join(""):note(f("یک موضوع انتخاب کن و پیش‌بینی را قبل از انتشار ثبت کن. بعد ویدیوی تازه را به همان پیش‌بینی وصل کن.","Select a topic and record a forecast before publishing. Link the new video once it is released."))}
    ${a.versions.map(v=>`<div class="icTag">${esc(v.version)} · ${pct(v.rate)} · ${nf(v.graded)} ${f("نتیجه","outcomes")}</div>`).join(" ")}
    <details class="axRules"><summary>${f("دقت چطور محاسبه می‌شود؟","How is accuracy scored?")}</summary>
     ${note(f("پایداری نشان می‌دهد با حذف یک رقیب، چند پیشنهاد در پنج رتبهٔ اول می‌مانند. دقت از نتایج واقعی ویدیوهای بعد از پیش‌بینی محاسبه می‌شود. امتیاز فرصت ۶۰ یا بیشتر پیش‌بینی عملکرد بالاتر از میانه است. این مرز آزمایشی است.","Stability measures top-five retention after removing a peer. Accuracy grades later uploads. The provisional forecast threshold is 60 opportunity points for above-median performance."))}
     ${note(f("برای هدف بازدید فقط آمار دقیق ۲۴ ساعت اول با میانهٔ ثبت‌شده مقایسه می‌شود. سایر هدف‌ها به گزارش کامل هم‌منبع و هم‌طول، عمر ۷ تا ۲۸ روز و حداقل سه ویدیوی هم‌قالب و هم‌سن نیاز دارند. برای جذب مشترک حداقل ۱۰۰ بازدید لازم است. درصد تماشا نشانگر تقریبی هدف دوره است.","Views use exact 24-hour counts and frozen baselines. Other goals require the same source and window length, age 7–28 days and at least three same-format controls in the same age band. Subscribers require 100 views per video. Course uses average percentage viewed as a proxy."))}
    </details>
   </section>
 </section>`;
 on("axGoal",e=>setGoal(e.value),"onchange");
 on("axOpen",()=>open(selected.key));on("axSave",()=>saved?track(saved.id):save(selected));on("axTrack",()=>track());
 body.querySelectorAll("[data-axrow]").forEach(b=>b.onclick=()=>changeFocus(rows[Number(b.dataset.axrow)].key));
}
