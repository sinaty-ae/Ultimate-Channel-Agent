"use strict";

function sourcePanel(){
 return slug==="demo"||!data.profile.channel_id?"":`<details class="sourceReview" id="sourceReview"><summary>${icon("swap",18)}${f("تطبیق دو گزارش هم‌تاریخ","Compare same-period reports")} <bdi>API · Studio</bdi></summary><div id="sourceBody" aria-live="polite"></div></details>`
}

function bindSourcePanel(windowKey="",strict=false){
 const el=$("#sourceReview"),box=$("#sourceBody");
 if(!el)return;
 const owner=slug,cid=data.profile.channel_id;
 let ticket=0,metric="views",filter="changed",query="";
 const labels=f({views:"بازدید",hours:"ساعت تماشا",gained:"جذب مشترک",lost:"ریزش مشترک",net:"مشترک خالص",likes:"پسند",comments:"نظر",shares:"اشتراک‌گذاری",impressions:"نمایش تصویر",ctr:"نرخ کلیک ٪",avg_pct:"درصد تماشای میانگین"},
 {views:"Views",hours:"Watch hours",gained:"Subscribers gained",lost:"Subscribers lost",net:"Net subscribers",likes:"Likes",comments:"Comments",shares:"Shares",impressions:"Impressions",ctr:"CTR %",avg_pct:"Average viewed %"});
 const value=(v,d=false)=>v==null?"—":`<bdi>${d&&v>0?"+":""}${nf(v,6)}</bdi>`;
 const labels2=f({changed:"متفاوت",matched:"یکسان",missing:"ناقص",all:"همه"},{changed:"Different",matched:"Equal",missing:"Incomplete",all:"All"});
 const cells=o=>`<span>${value(o.api)}</span><span>${value(o.studio)}</span><span>${value(o.delta,true)}</span>`;
 const headers=label=>`<div class="scRow scHeader"><span>${label}</span><bdi>API</bdi><bdi>Studio</bdi><span>${f("اختلاف","Delta")}</span></div>`;
 const current=()=>owner===slug&&el.isConnected&&cid===data.profile.channel_id;
 async function loadPair(period){
  const task=++ticket;
  box.innerHTML=note(f("در حال خواندن دو گزارش محلی…","Reading saved reports…"));
  try{
   const r=await call("production_sources",{window:windowKey,channel_id:cid,period,strict},owner);
   if(!current()||task!==ticket)return;
   renderPair(r);
  }catch(e){
   if(current()&&task===ticket){
    box.innerHTML=note(f("گزارش‌ها باز نشدند. بخش را ببند و دوباره امتحان کن.","Could not load reports. Close and reopen to retry."));
    delete el.dataset.loaded;error(e)
   }
  }
 }
 function renderPair(r){
  const c=r.comparison,opts=Object.fromEntries(r.choices.map(o=>[o.key,o.start+" → "+o.end]));
  if(!c)opts[""]=f("بازهٔ دیگری انتخاب کن","Select a different period");
  const controls=r.choices.length?select("scWindow",f("بازهٔ مشترک","Shared period"),opts,r.key):"";
  const hint=r.ambiguous?note(nf(r.ambiguous)+f(" بازه چند نسخهٔ هم‌نام داشت و مقایسه نشد."," periods had ambiguous source copies and were excluded.")):"";
  box.innerHTML=controls+hint+(c?`<section class="scOverview"><div><strong>${nf(c.shared)} ${f("شناسهٔ مشترک","matched IDs")}</strong>${note(f("اختلاف برابر عدد API منهای عدد Studio است. خط تیره یعنی عددی برای مقایسه در دسترس نیست.","Delta is API minus Studio. A dash means no comparable value."))}</div>
    <div>${["api","studio"].map(s=>`<small><bdi>${s==="api"?"API":"Studio"}</bdi> · ${nf(c[s].unique)} ${f("شناسهٔ یکتا","unique IDs")} · ${nf(c[s].unkeyed+c[s].duplicate)} ${f("ردیف کنارگذاشته‌شده","excluded rows")}</small>`).join("")}</div></section>
   <div class="scTotals">${headers(f("کل کانال","Channel totals"))}${Object.entries(c.channel).map(([k,o])=>`<button type="button" class="scRow" data-sc="${k}" aria-pressed="${k===metric}"><span>${labels[k]}</span>${cells(o)}</button>`).join("")}</div>
   ${note(f("تغییرهای کوچک ممکن است از دقت ثبت یا زمان تهیهٔ گزارش باشند. اختلاف درصدها بر حسب واحد درصد است. هیچ‌یک از دو گزارش بازنویسی نمی‌شود.","Small differences may reflect precision or timing. Rate differences are percentage points. Neither report is overwritten."))}
   <div class="scTools">${select("scMetric",f("مقایسهٔ ردیف‌های محتوا","Compare content rows"),labels,metric)}${text("scFind",f("جست‌وجوی عنوان","Search titles"),query,"search")}</div>
   <div id="scRows"></div>`:note(f("برای این بازه دو گزارش هم‌تاریخ پیدا نشد. فقط گزارش‌های ذخیره‌شدهٔ API و خروجی Studio با شناسهٔ کانال یکسان و تاریخ شروع و پایان یکسان قابل مقایسه‌اند.","No pair is available for this period. Saved API and Studio reports must have identical channel IDs, start dates and end dates.")));
  choices.mount();
  on("scWindow",node=>{filter="changed";query="";return loadPair(node.value)},"onchange");
  if(!c)return;
  const list=$("#scRows");
  function rows(){
   const stats=c.stats[metric],kw=choices.compact(query);
   const videos=c.videos.filter(v=>!kw||choices.compact(v.title+" "+v.id).includes(kw));
   const state=v=>v.metrics[metric].delta==null?"missing":v.metrics[metric].delta===0?"matched":"changed";
   const group=videos.filter(v=>filter==="all"||state(v)===filter);
   group.sort((a,b)=>Math.abs(b.metrics[metric].delta||0)-Math.abs(a.metrics[metric].delta||0));
   const count=k=>videos.filter(v=>k==="all"||state(v)===k).length;
   list.innerHTML=`<div class="scTabs">${Object.entries(labels2).map(([k,t])=>`<button type="button" data-sc-filter="${k}" aria-pressed="${k===filter}">${t} · ${nf(count(k))}</button>`).join("")}</div>`+
     (stats.comparable&&stats.delta!=null?`<div class="scTotals scSum">${headers(labels[metric])}<div class="scRow"><span>${f("جمع ","Sum of ")+nf(stats.comparable)+f(" ردیف مشترک"," matched rows")}</span>${cells(stats)}</div></div>`:"")+
     (group.length?`<div class="scList">${group.map(v=>`<article><bdi>${esc(v.title)}</bdi>${v.present!=="both"?`<small>${v.present==="api"?"API":"Studio"} · ${f("فقط در یک فهرست یکتا","Unique in one list only")}</small>`:""}<div>${["api","studio","delta"].map((k,i)=>`<span>${["API","Studio",f("اختلاف","Delta")][i]} <strong>${value(v.metrics[metric][k],i===2)}</strong></span>`).join("")}</div></article>`).join("")}</div>`:
      note(f("ردیفی با این فیلتر نیست.","No rows match these filters.")))+
     note(f("جمع بالا برای تمام ردیف‌های هم‌شناسه با مقدار موجود در هر دو گزارش است. فیلتر و جست‌وجو فقط نمایش فهرست را تغییر می‌دهند. اعداد کانال ممکن است شامل تغییرهایی باشند که به هیچ محتوایی نسبت داده نشده‌اند.","Matched sums use every shared ID measured in both reports. Filters change the list only. Channel totals can include changes with no content attribution."));
   list.querySelectorAll("[data-sc-filter]").forEach(b=>b.onclick=()=>{filter=b.dataset.scFilter;rows();list.querySelector('[aria-pressed=true]').focus({preventScroll:true})})
  }
  function choose(k,scroll){
   metric=k;$("#scMetric").value=k;choices.mount();
   box.querySelectorAll("[data-sc]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.sc===k)));
   const stat=c.stats[k];
   filter=stat.changed?"changed":stat.missing||!stat.comparable?"missing":"matched";
   rows();
   if(scroll){$("#pick-scMetric")?.focus({preventScroll:true});box.querySelector(".scTools").scrollIntoView({block:"start"})}
  }
  on("scMetric",node=>choose(node.value,false),"onchange");
  box.querySelectorAll("[data-sc]").forEach(b=>b.onclick=()=>choose(b.dataset.sc,true));
  $("#scFind").oninput=e=>{query=e.target.value;rows()};
  choose(metric,false)
 }
 el.ontoggle=()=>{
  if(el.open&&!el.dataset.loaded){el.dataset.loaded="1";loadPair("")}
 }
}

function flowPanel(){
 if(slug==="demo"||!data.profile.channel_id)return "";
 return `<details class="sourceReview" id="flowReview"><summary>${icon("users",18)}${f("جذب و ریزش مشترک‌ها","Subscriber gains and losses")}<small>${f("به تفکیک روز و قالب","By day and format")}</small></summary><div id="flowBody"></div></details>`
}

function bindFlowPanel(initial=""){
 const el=$("#flowReview"),box=$("#flowBody");
 if(!el)return;
 const owner=slug,cid=data.profile.channel_id;
 let ticket=0;
 const num=(v,sign=false)=>v==null?"—":`<bdi>${sign&&v>0?"+":""}${nf(v)}</bdi>`;
 const labels=f({gained:"جذب",lost:"ریزش",net:"خالص"},{gained:"Gains",lost:"Losses",net:"Net"});
 const row=(t,o,cls="")=>`<div class="scRow ${cls}"><span>${t}</span><span>${num(o.gained)}</span><span>${num(o.lost)}</span><span>${num(o.net,true)}</span></div>`;
 const head=t=>`<div class="scRow scHeader"><span>${t}</span><span>${labels.gained}</span><span>${labels.lost}</span><span>${labels.net}</span></div>`;
 async function renderFlow(key){
  const task=++ticket;
  box.innerHTML=note(f("در حال خواندن آمار ذخیره‌شده…","Reading saved data…"));
  let report;
  try{report=await call("production_flow",{window:key,channel_id:cid},owner)}
  catch(e){if(box.isConnected&&task===ticket){delete el.dataset.loaded;box.innerHTML=note(f("بخش را ببند و دوباره امتحان کن.","Close and reopen to retry."));error(e)}return}
  if(!box.isConnected||task!==ticket||slug!==owner||cid!==data.profile.channel_id)return;
  const r=report.flow,keys=Object.fromEntries(report.choices.map(o=>[o.key,o.start+" → "+o.end+" • "+o.source.toUpperCase()]));
  if(!r)keys[""]=f("بازهٔ دیگری انتخاب کن","Select another period");
  box.innerHTML=(report.choices.length?select("flowWindow",f("بازه و منبع","Period and source"),keys,report.key):"")+
    (report.ambiguous?note(f("بازه‌هایی با شناسهٔ تکراری کنار گذاشته شدند.","Duplicate period keys are excluded.")):"");
  if(r){
   const d=r.daily,rows=d.rows;
   const flags=r.info.unkeyed+r.info.duplicate+r.invalid;
   const hasDelta=Object.values(d.difference).some(v=>v!=null&&v!==0);
   box.insertAdjacentHTML("beforeend",`<div class="scTotals flowTotals">${head(f("دامنه","Scope"))}
    ${row(f("کل کانال","Channel"),r.overall,"flowAll")}
    ${row(f("منتسب به محتوا","Content rows"),r.content)}
    ${row(f("باقی‌مانده","Remainder"),r.remaining,"flowBalance")}</div>
    ${r.disagree?note(f("خالص گزارش‌شده با تفاضل جذب و ریزش نمی‌خواند. ارقام کل کنار گذاشته شد.","Reported net conflicts with gains minus losses. Channel totals were withheld.")):""}
    ${flags?note(f(nf(flags)+" ردیف نامعتبر یا تکراری است. محاسبهٔ جمع محتوا ممکن نیست.",uiLocale.format("@1 invalid or duplicate rows. The content total was withheld.",nf(flags)))):""}
    ${note(f("خالص برابر جذب منهای ریزش است. باقی‌مانده، اختلاف کل کانال با ردیف‌های محتواست. این بخش را به قالب یا ویدیوی خاصی نسبت نمی‌دهیم.","Net is gains minus losses. The remainder is the channel total less the content rows. It cannot be assigned to any upload or format."))}
    ${Object.keys(r.groups).length?`<div class="scTotals">${head(f("قالب محتوا","Format"))}${Object.entries(r.groups).map(([k,v])=>row(esc(format(k))+" · "+nf(v.n),v)).join("")}</div>`:""}
    <div class="flowDaysHead"><strong>${f("روزهای ثبت‌شده","Reported days")}</strong><small>${nf(rows.length)+f(" از "," of ")+nf(d.days)}</small></div>
    ${d.invalid?note(nf(d.invalid)+f(" ثبت نامعتبر، تکراری یا بیرون از بازه است."," invalid, duplicate or out-of-period readings.")):""}
    ${rows.length?`<div id="flowPeak" aria-live="polite" aria-atomic="true"></div>
      <div class="scTabs" id="flowOrder">${Object.entries(f({day:"جدیدترین",movements:"بیشترین جابه‌جایی",net:"بیشترین خالص",low:"کمترین خالص",lost:"بیشترین ریزش"},{day:"Latest",movements:"Most activity",net:"Highest net",low:"Lowest net",lost:"Most losses"})).map(([k,t])=>`<button data-order="${k}">${t}</button>`).join("")}</div>
      <div class="flowDays" id="flowDaily"></div>
      ${d.missing?note(nf(d.missing)+f(" روزِ بدون ردیف معتبر در محاسبه نیامده‌اند. نبود ردیف نشانهٔ صفر بودن نیست."," days without valid rows were omitted. Missing days are unknown.")):""}
      ${hasDelta?note(f("مجموع روزهای موجود و آمار کل یکسان نیستند.","The observed daily sums differ from the channel totals.")):""}
      ${tinyFlow()}`:note(f("در این گزارش ردیف روزانه نداریم. می‌توانی یک بازهٔ ذخیره‌شده از API انتخاب کنی.","No daily rows in this report. Try a saved API period."))}`);
   if(rows.length){
    const peak=Math.max(1,...rows.map(v=>Math.max(v.gained,v.lost)));
    let day;
    const actions=Array.from(box.querySelectorAll("[data-order]"));
    const days=$("#flowDaily");
    function choose(date){
     day=date;
     const v=rows.find(x=>x.day===date);
     const heading=d.peaks.includes(day)?f("بیشترین جابه‌جایی ثبت‌شده","Most recorded activity"):f("روز انتخاب‌شده","Selected day");
     const c=v.context;
     const measure=(label,value)=>`<div><small>${label}</small><strong>${value}</strong></div>`;
     const pct=c.share==null?"—":`<bdi>${nf(c.share)}${f("٪","%")}</bdi>`;
     $("#flowPeak").innerHTML=`<div class="flowDaysHead"><strong>${heading}</strong><bdi>${esc(day)}</bdi></div>
       <div class="flowValues">${Object.entries(labels).map(([k,label])=>measure(label,num(v[k],k==="net"))).join("")}</div>
       <div class="flowContext">
       ${measure(f("بازدید همان روز","Views that day"),num(v.views))}
       ${measure(f("جمع جذب و ریزش","Gains + losses"),num(v.movements))}
       ${measure(f("سهم از کل جابه‌جایی‌ها","Share of activity"),pct)}
       ${measure(f("میانهٔ جابه‌جایی دیگر روزها","Other days’ median activity"),num(c.typical))}
       </div>
       <div class="flowImpact">
        ${c.others?`<span>${f("خالص کل روزهای ثبت‌شده","Net across reported days")} <strong>${num(d.totals.net,true)}</strong></span>
           <span>${f("خالص بدون این روز","Net excluding this day")} <strong>${num(c.without_net,true)}</strong></span>`:""}
        <small>${c.typical==null?f("برای میانه حداقل سه روز دیگر لازم است.","At least three other days are required for a median."):f("میانه بر اساس "+nf(c.others)+" روز دیگرِ ثبت‌شده است.",uiLocale.format("Median based on @1 other reported days.",nf(c.others)))} ${f("هم‌زمانی بازدید و تغییر مشترک‌ها علت را نشان نمی‌دهد.","Same-day views cannot explain subscriber changes.")}</small>
       </div>`;
     days.querySelectorAll("[data-date]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.date===day)))
    }
    function sort(k){
     actions.forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.order===k)));
     const items=[...rows].sort((a,b)=>(k==="day"?0:k==="low"?a.net-b.net:b[k]-a[k])||b.day.localeCompare(a.day));
     days.innerHTML=items.map(v=>`<button data-date="${v.day}"><bdi>${v.day}</bdi>
       <span class="flowBars">${["gained","lost"].map(k=>`<span><small>${labels[k]}</small><meter aria-label="${labels[k]}" min="0" max="${peak}" value="${v[k]}"></meter>${num(v[k])}</span>`).join("")}</span>
       <span>${labels.net} ${num(v.net,true)}</span></button>`).join("");
     days.scrollTop=0;
     days.querySelectorAll("button").forEach(b=>b.onclick=()=>choose(b.dataset.date));
     choose(items[0].day)
    }
    for(const b of actions)b.onclick=()=>sort(b.dataset.order);
    sort("movements")
   }
  }else box.insertAdjacentHTML("beforeend",note(f("برای این بازه گزارش معتبر کانال موجود نیست.","There is no verified channel report for this period.")));
  choices.mount();on("flowWindow",node=>renderFlow(node.value),"onchange")
 }
 function tinyFlow(){
  return `<small>${f("جابه‌جایی جمع جذب و ریزش ثبت‌شده است. از این اعداد نمی‌شود تعداد افراد یکتا، علت حرکت یا اصالت حساب‌ها را تشخیص داد.","Activity adds recorded gains and losses. It cannot identify unique people, explain the changes or establish account authenticity.")}</small>`
 }
 el.ontoggle=()=>{
  if(el.open&&!el.dataset.loaded){el.dataset.loaded="1";renderFlow(initial)}
 }
}
