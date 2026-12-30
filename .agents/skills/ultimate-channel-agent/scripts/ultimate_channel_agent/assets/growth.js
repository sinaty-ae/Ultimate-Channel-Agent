"use strict";

async function growthDesk(){
 const root=$("#view"),owner=slug,channel=data.profile.channel_id;
 const live=()=>root.isConnected&&page===10&&owner===slug;
 let r,busy=false,section=growthDesk.next==="worker"?"worker":"day",period="",metric="views",length=28,selected="",filter="all",kind="all",search="";
 growthDesk.next=null;
 const tabs=f({day:"امروز",videos:"تحلیل جذب",tasks:"اقدام‌ها و آزمایش‌ها",plan:"مسیر رشد",worker:"پایشگر"},{day:"Today",videos:"Acquisition",tasks:"Actions & tests",plan:"Outlook",worker:"Monitor"});
 const compact=f({day:"امروز",videos:"جذب",tasks:"اقدام‌ها",plan:"هدف",worker:"پایشگر"},{day:"Today",videos:"Gains",tasks:"Tasks",plan:"Goal",worker:"Monitor"});
 const measures=f({views:"بازدید",net:"مشترک خالص",hours:"ساعت تماشا",per1k:"جذب در هزار بازدید",avg_pct:"درصد تماشا",ctr:"نرخ کلیک ٪",impressions:"نمایش تصویر"},{views:"Views",net:"Net subscribers",hours:"Watch hours",per1k:"Gains per 1K",avg_pct:"Average viewed %",ctr:"CTR %",impressions:"Impressions"});
 const reasons=f({yield:"دعوت به عضویت را بازبینی کن",repeat:"یک قسمت مرتبط آزمایش کن",cover:"تصویر جایگزین را آزمایش کن",hook:"شروع ویدیو را بررسی کن",watch:"محل ریزش را پیدا کن",distribution:"مسیرهای ورودی را بررسی کن",momentum:"ادامهٔ موضوع را بررسی کن",match:"پیشنهاد و انتشار را تطبیق بده",gap:"شواهد موضوع را ببین"},
 {yield:"Review the subscribe prompt",repeat:"Test a follow-up",cover:"Test a new cover",hook:"Check the opening",watch:"Inspect retention",distribution:"Review traffic sources",momentum:"Explore a sequel",match:"Review a release match",gap:"Check this topic"});
 const tests=f({yield:"بررسی کن آیا پایان ویدیو دلیل روشنی برای دنبال‌کردن کانال می‌دهد. یک دعوت مشخص به درس مرتبط را آزمایش کن.",repeat:"یک سؤال مکمل برای قسمت بعدی انتخاب کن. جذب در هزار بازدید را بعداً با ویدیوهای هم‌قالب و هم‌سن بسنج.",cover:"یک تصویر ساده‌تر با عنوان ثابت آزمایش کن. تغییر ترکیب ورودی‌ها هم می‌تواند نرخ کلیک را جابه‌جا کند.",hook:"درصد تماشا پایین و نگهداشت ثانیهٔ ۳۰ زیر ۶۰٪ است. وعدهٔ عنوان را در شروع بررسی کن.",watch:"درصد تماشا پایین‌تر از میانه است. پیش از تغییر مقدمه، نمودار ماندگاری را بررسی کن.",distribution:"درصد تماشا مناسب و بازدید پایین است. سهم منابع ورودی را با ویدیوهای مشابه مقایسه کن.",momentum:"عملکرد در موعد مشابه بالاتر از معمول بود. یک زاویهٔ تازه برای ادامهٔ همین محتوا پیدا کن.",match:"پیش از سنجش، ارتباط ویدیو با پیشنهاد قبلی را در دفتر یادگیری تأیید کن.",gap:"موضوع را با درس‌های موجود مقایسه کن تا زاویهٔ تکراری انتخاب نشود."},
 {yield:"Check whether the ending explains why to subscribe. Test a single invitation to the next lesson.",repeat:"Pick one related question. Compare gains per 1K with same-format releases of similar age.",cover:"Try one simpler cover with the same title. Traffic mix can also affect CTR.",hook:"Average viewed is low and retention at 30 seconds is under 60%. Check the opening promise.",watch:"Average viewed trails comparable uploads. Inspect the retention curve.",distribution:"Viewing depth is strong but reach is low. Check referral mix.",momentum:"Compare this milestone and find a fresh follow-up angle.",match:"Confirm the journal match before scoring.",gap:"Compare with existing lessons before developing this angle."});
 const states=f({all:"همه",open:"پیشنهاد",accepted:"پذیرفته‌شده",testing:"در آزمایش",later:"موکول‌شده",done:"تکمیل‌شده",rejected:"ردشده"},{all:"All",open:"Suggested",accepted:"Accepted",testing:"Testing",later:"Later",done:"Complete",rejected:"Dismissed"});
 const styles=f({psych:"روان‌شناسی",education:"آموزشی",story:"داستانی",other:"سایر"},{psych:"Psychology",education:"Teaching",story:"Story",other:"Other"});
 const elt=id=>root.querySelector("#"+id),n=x=>x==null?"—":nf(x),d=x=>x==null?"—":(x>0?"+":"")+nf(x);
 const date=(s,t=false)=>s?new Date(s*1000).toLocaleString(f("fa-IR-u-ca-gregory","en-GB"),{timeZone:r.zone,...(t?{}:{day:"numeric",month:"short"}),hour:"2-digit",minute:"2-digit",hourCycle:"h23"}):"—";
 const day=s=>new Date(s+"T12:00:00Z").toLocaleDateString(f("fa-IR-u-ca-gregory","en-GB"),{timeZone:"UTC",day:"numeric",month:"short"});
 const tag=(label,cls="")=>`<span class="grTag ${cls}">${esc(label)}</span>`;
 const heading=(ic,title,after="")=>`<div class="grRow"><h2>${icon(ic,18)}${esc(title)}</h2>${after}</div>`;
 const sub=s=>`<small>${esc(s)}</small>`,panel=html=>`<section class="grPanel">${html}</section>`;
 const link=(where,label)=>`<button class="grLink" data-go="${where}">${esc(label)}${icon("next",15)}</button>`;
 const empty=s=>`<div class="grEmpty">${icon("info",16)}${esc(s)}</div>`;
 const vid=v=>`<span class="grTitle">${v.id||v.video?videoThumbnail(v.id||v.video,v.format||"long"):icon("bulb",23)}<bdi>${esc(v.title)}</bdi></span>`;
 const choose=(key,values,selected)=>`<div class="grSwitch">${Object.entries(values).map(([v,s])=>`<button data-${key}="${v}" aria-pressed="${String(selected)===v}">${esc(s)}</button>`).join("")}</div>`;
 const many=(key,fn)=>root.querySelectorAll("[data-"+key+"]").forEach(el=>el.onclick=async()=>{if(!busy)try{await fn(el.dataset[key],el)}catch(e){error(e)}});
 const digits=id=>Number(val(id).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776)).replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace("٫","."));
 const move=id=>elt(id)?.scrollIntoView({block:"start"});
 const jump=tab=>{dataCenter.next={owner,tab,window:r.window,scope:r.scope,goal:"subscribers"};$("#nav9").click()};
 function go(tab){section=tab;selected="";filter="all";render();move("grTabs")}
 async function readReport(name){
  const doc=await call("read_report",{name},owner);
  if(live()){$("#result").innerHTML=pre(doc);$("#result").scrollIntoView({block:"start"})}
 }
 async function fetchDesk(op="",extra={},feedback=""){
  if(busy)return;
  busy=true;root.setAttribute("aria-busy","true");$("#notice").textContent="";
  if(!r)root.innerHTML=`<section class="grLoading">${icon("pulse",23)}${f("در حال بررسی اطلاعات کانال…","Reviewing channel data…")}</section>`;
  try{
   const payload={channel_id:channel,window:period,expected:r?.expected,op,...extra};
   const special=["login","upgrade"].includes(op);
   if(special)await call("growth_monitor",payload,owner);
   const next=await call(op&&!special?"growth_update":"growth",special?{window:period}:payload,owner);
   if(!live())return;
   r=next;period=r.window||"";
   if(r.demo||r.empty){root.innerHTML=card(f("رشد کانال","Growth"),note(f("یک کانال واقعی و گزارش آماری آن را انتخاب کن.","Select a real channel with a saved report."))+act("grSetup","channel",f("کانال و تنظیمات","Channel settings")));on("grSetup",()=>$("#nav5").click());return}
   render();
   if(r.report){
    elt("grReceipt").innerHTML=tag(f("گزارش ذخیره شد","Report saved"),"mint")+`<bdi>${esc(r.report)}</bdi>`+act("grRead","eye",f("نمایش گزارش","Read report"));
    on("grRead",()=>readReport(r.report));
    move("grReceipt")
   }else if(feedback)toast(feedback);
  }catch(e){if(live()){if(!r)root.innerHTML=act("grRetry","refresh",f("تلاش دوباره","Retry"));on("grRetry",()=>fetchDesk());error(e)}}
  finally{busy=false;root.removeAttribute("aria-busy")}
 }
 function render(){
  choices.close(false);
  const m=r.monitor,c=m.current;
  root.innerHTML=`<div class="gr">
   <header class="grRow grHead"><div><div class="grStatus"><h1>${f("رشد کانال","Channel growth")}</h1>
   <button class="grBadge ${m.status}" data-go="worker"><i></i>${m.status==="running"?f("پایش فعال","Tracking on"):m.status==="off"?f("پایش مستقل خاموش","Worker off"):f("پایش قطع شده","Worker stopped")}</button></div>
   ${sub(f("آمار کانال ","Channel counts ")+date(c.at)+f("  ·  گزارش ","  ·  Report ")+r.period.source.toUpperCase()+" · "+day(r.period.start)+f(" تا "," – ")+day(r.period.end)+"  ·  "+r.zone)}</div>
   <div class="grButtons">${m.morning?act("grMorning","eye",f("گزارش صبح","Morning brief")):""}${act("grReload","refresh",f("بازخوانی محلی","Reload locally"))}${act("grExport","download",f("ذخیرهٔ گزارش","Save report"),"primary")}</div></header>
   ${receiptWarning(m.quality)}<div id="grReceipt" role="status"></div>
   <div id="grTabs" class="sectionTabs" role="group" aria-label="${f("بخش‌های رشد","Growth sections")}">${Object.entries(tabs).map(([k,s],i)=>`<button data-go="${k}" aria-label="${esc(s)}" aria-pressed="${section===k}">${icon(["grid","users","tick","trend","pulse"][i],17)}<span class="grWide">${esc(s)}</span><span class="grNarrow">${compact[k]}</span>${k==="tasks"&&r.top.length?`<b>${n(r.top.length)}</b>`:""}</button>`).join("")}</div>
   <div id="grBody">${({day:overview,videos:acquisition,tasks:inbox,plan:plan,worker:worker})[section]()}</div></div>`;
  on("grReload",()=>{period="";return fetchDesk("",{},f("تازه‌ترین گزارش محلی انتخاب شد.","Loaded latest local report."))});
  on("grMorning",()=>readReport(m.morning));
  on("grExport",()=>fetchDesk("export"));
  many("go",k=>go(k));
  many("review",key=>{section="tasks";selected=key;filter="all";render();move("grFocus")});
  many("inspect",id=>{performancePage.selected={slug:owner,id};win=r.window;page=7;load().catch(error);window.scrollTo(0,0)});
  on("grWindow",el=>{period=el.value;selected="";return fetchDesk()},"onchange");
  if(section==="day")chart();
  if(section==="tasks")bindInbox();
  if(section==="videos")bindVideos();
  if(section==="plan")bindPlan();
  if(section==="worker")bindWorker();
  choices.mount();
  const nav=elt("grTabs"),active=nav.querySelector('[aria-pressed=true]');
  if(nav.scrollWidth>nav.clientWidth)nav.scrollLeft+=active.getBoundingClientRect().left-nav.getBoundingClientRect().left-(nav.clientWidth-active.offsetWidth)/2
 }
 const selector=()=>select("grWindow",f("گزارش تحلیلی","Analysis period"),Object.fromEntries(r.windows.map(w=>[w.key,w.source.toUpperCase()+" · "+w.start+" → "+w.end])),r.window);
 const info=x=>x.hint?measures[x.hint.metric]+"  "+n(x.hint.value)+f("  ·  میانه ","  ·  median ")+n(x.hint.median)+f("  ·  ","  ·  ")+n(x.hint.n)+f(" مرجع"," peers"):x.kind==="momentum"?(x.near?"≈ ":"")+n(x.ratio)+"× · "+n(x.hours)+f(" ساعت","h"):x.kind==="gap"?f("امتیاز فرصت ","Opportunity ")+n(x.opportunity)+f(" · شواهد "," · evidence ")+n(x.certainty):f("منتظر تأیید تو","Needs review");
 function overview(){
  const m=r.monitor,c=m.current,o=r.outlook,diff=m.change,y=m.yesterday;
  const stat=(ic,label,count,small,tone)=>`<div class="grStat ${tone}"><span>${icon(ic,18)}${label}</span><strong>${n(count)}</strong>${sub(small)}</div>`;
  const pct=c.subscribers==null?0:Math.min(100,c.subscribers/o.target*100);
  const ids=r.top.map(k=>r.actions.find(x=>x.key===k)),changed=m.movers.filter(v=>v.gain!==0),flat=m.movers.filter(v=>v.gain===0);
  const prior=(key)=>y?.[key]!=null?d(y[key])+f(" از دیروز"," vs yesterday"):m.previous?.[key]!=null?d(m.previous[key])+f(" از ثبت قبلی"," since prior read"):f("مقایسهٔ روزانه در انتظار نمونه","Awaiting daily comparison");
  return `<div class="grStats">
   ${stat("users",f("مشترک‌های فعلی","Subscribers"),c.subscribers,prior("subscribers"),"mint")}
   ${stat("eye",f("کل بازدید کانال","Channel views"),c.views,prior("views"),"blue")}
   ${stat("play",f("ویدیوهای عمومی","Public uploads"),c.videos,m.last?f("آخرین بررسی ","Checked ")+date(m.last):"","purple")}
   ${stat("pulse",m.legacy&&diff?f("تغییر از نمونهٔ قدیمی","Change from saved sample"):f("تغییر شمارندهٔ ویدیوها","Video view change"),diff?.views,diff?(diff.views<0?f("افت شمارنده","Lower count"):n(diff.n)+f(" ویدیو"," videos"))+" · "+date(diff.start,true)+f(" تا "," to ")+date(diff.end,true):f("دو ثبت لازم است","Two readings needed"),"gold")}</div>
   ${heading("spark",f("اولویت‌های امروز","Today’s priorities"),link("tasks",f("همهٔ اقدام‌ها","All actions")))}
   <div class="grTop">${ids.length?ids.map((x,i)=>`<button class="grPick" data-review="${esc(x.key)}"><div class="grRow">${tag(f("اولویت ","Priority ")+n(i+1),["gold","mint","blue"][i])}${icon("next",17)}</div>
    <strong>${reasons[x.kind]}</strong>${vid(x)}${sub(info(x))}</button>`).join(""):empty(f("فعلاً اقدام تازه‌ای نداریم.","No new actions."))}</div>
   <div class="grHero">${panel(`<div id="grChart"></div>`)}
   <section class="grPanel grGoal">${heading("compass",f("هدف مشترک‌ها","Subscriber goal"),link("plan",f("تنظیم هدف","Edit goal")))}
    <div class="grRing" style="--pct:${pct}%"><div><b>${c.subscribers==null?"—":n(Math.floor(pct*10)/10)+f("٪","%")}</b><small>${n(c.subscribers)} / ${n(o.target)}</small></div></div>
    <div><h3>${c.subscribers==null?f("تعداد مشترک نامشخص","Subscriber count unavailable"):c.subscribers>=o.target?f("به هدف رسیدی","Goal reached"):n(o.target-c.subscribers)+f(" مشترک تا هدف"," to go")}</h3>
    ${sub(o.need==null?"":f("رشد خالص لازم در روز ","Daily net needed ")+n(o.need)+f(" · طی "," · over ")+n(o.horizon)+f(" روز"," days"))}</div>
   </section></div>
   <div class="grPair">
   ${panel(heading("trend",f("تغییرات ویدیوها","Public counters"),tag(m.legacy?f("نمونه‌های ذخیره‌شده","Saved samples"):f("بین دو پایش","Between checks")))+
   (diff&&m.legacy?note(f("این فاصله از نمونهٔ قدیمی شروع می‌شود. برای مقایسهٔ دو پایش جدید به دو نوبت ثبت‌شده نیاز است.","The interval begins with a legacy sample. Two recorded checks are needed to compare runs.")):"")+
   (diff?sub(date(diff.start)+" → "+date(diff.end)+f(" · فقط شناسه‌های مشترک"," · Matched IDs only")):"")+
   (changed.slice(0,5).map(x=>`<div class="grItem">${vid(x)}<div><bdi class="${x.gain>0?"gain":"loss"}">${d(x.gain)}</bdi>${x.perHour!=null?sub(n(x.perHour)+f(" در ساعت"," / hr")):""}</div></div>`).join("")||note(f("تغییر قابل مقایسه‌ای ثبت نشده.","No comparable changes.")))+
   (changed.some(x=>x.gain<0)?sub(f("تغییر منفی یعنی شمارنده کمتر شده است. اصلاح آمار هم می‌تواند دلیل آن باشد.","A lower counter can reflect a revision to reported views.")):"")+
   (flat.length?`<details><summary>${n(flat.length)} ${f("ویدیو بدون تغییر در این فاصله","unchanged in this interval")}</summary>${flat.map(v=>`<p>${esc(v.title)}</p>`).join("")}</details>`:""))}
   ${panel(heading("bulb",f("فرصت‌های محتوا","Topic leads"),tag(f("هدف جذب مشترک","Subscriber goal"),"mint"))+
   (r.ideas.map(v=>`<div class="grItem"><div><b>${esc(v.name)}</b>${sub(v.title)}</div>${tag(n(v.opportunity)+" / "+n(100),"mint")}</div>`).join("")||note(f("هنوز شواهد کافی نیست.","More evidence needed.")))+
   sub(f("امتیاز فرصت، احتمال موفقیت را نشان نمی‌دهد.","Opportunity scores are not probabilities."))+
   heading("network",f("تازه‌های رقبا در ۷ روز","Peer activity · 7 days"))+sub(f("آخرین بررسی ","Last scan ")+date(r.scanned))+
   (r.peers.map(v=>`<div class="grItem">${vid(v)}${sub(v.channel)}</div>`).join("")||note(f("انتشار تازه‌ای در نمونه نیست.","No new peer uploads in this sample.")))+
   r.trends.map(t=>tag(t.name+" · "+n(t.channels)+f(" کانال"," channels"),"blue")).join(""))}
   </div>`
 }
 function chart(){
  const el=elt("grChart"),rows=r.series.slice(-length),nums=rows.map(x=>x[metric]).filter(x=>x!=null);
  const lo=Math.min(0,...nums),hi=Math.max(0,...nums),span=hi-lo||1,zero=-lo/span*100;
  const tooltip=i=>{
   const x=rows[i],prior=rows[i-1]?.[metric];
   if(x)elt("grPoint").textContent=day(x.day)+" · "+measures[metric]+"  "+n(x[metric])+
    (x[metric]!=null&&prior!=null?f("  ·  نسبت به روز قبل ","  ·  vs prior day ")+d(Math.round((x[metric]-prior)*100)/100):"")
  };
  el.innerHTML=heading("trend",f("روند روزانه","Daily performance"),choose("range",Object.fromEntries([7,28,90].map(t=>[t,n(t)+f(" روز","d")])),length))+
    `<div class="grRow">${choose("series",Object.fromEntries(["views","net","hours"].map(k=>[k,measures[k]])),metric)}<small id="grPoint" aria-live="polite"></small></div>`+
   (nums.length?`<div class="grPlot" dir="ltr"><div class="grScale"><small>${n(hi)}</small><small>${n((hi+lo)/2)}</small><small>${n(lo)}</small></div>
   <div class="grBars" style="--base:${zero}%">${rows.map((x,i)=>{
    const v=x[metric],h=v==null?0:Math.abs(v)/span*100,title=day(x.day)+" · "+measures[metric]+" "+n(v);
    return `<button title="${esc(title)}" aria-label="${esc(title)}" data-point="${i}" class="${v<0?"negative":v==null?"gap":""}"><i style="height:${h}%;bottom:${v<0?zero-h:zero}%"></i></button>`
   }).join("")}</div></div>
   <div class="grDates" dir="ltr"><small>${day(rows[0].day)}</small><small>${day(rows.at(-1).day)}</small></div>`:empty(f("دادهٔ روزانه برای این شاخص نداریم.","No daily records for this metric.")))+
   sub(f("گزارش‌های روزانهٔ API · ","Daily API reports · ")+n(nums.length)+f(" روز دارای داده از "," days observed out of ")+n(length)+f(" روز درخواستی"," requested"));
  el.querySelectorAll("[data-point]").forEach(b=>b.onclick=b.onfocus=b.onmouseenter=()=>tooltip(b.dataset.point));tooltip(rows.length-1);
  many("series",k=>{metric=k;chart()});many("range",t=>{length=Number(t);chart()})
 }
 function acquisition(){
  const a=r.attribution;
  const badge=(text,value,cls)=>`<div class="${cls}">${sub(text)}<strong>${n(value)}</strong></div>`;
  return panel(heading("users",f("جذب و انتساب مشترک‌ها","Subscriber attribution"),selector())+
    `<div class="grBalance">${badge(f("خالص کل کانال","Channel net"),a.net,"mint")}<span>=</span>${badge(f("خالص منتسب به محتوا","Content net"),a.attributed,"blue")}<span>+</span>${badge(f("باقی‌مانده بدون انتساب","Unattributed difference"),a.gap,"gold")}</div>`+
    note(f("خالص یعنی جذب منهای ریزش. باقی‌مانده بین ویدیوها توزیع نمی‌شود. نرخ جذب در هزار بازدید با جذب ناخالص محاسبه می‌شود.","Net is gains minus losses. Unattributed changes stay separate. Yield counts gross gains per 1,000 views.")))+
    `<div class="grPair">${r.groups.map(g=>panel(heading("play",format(g.format),tag(n(g.n)+f(" ویدیو"," uploads"),"mint"))+
    `<div class="grRow"><strong class="grBig">${n(g.per1k)} <small>${measures.per1k}</small></strong>${sub(n(g.views)+f(" بازدید · "," views · ")+n(g.gained)+f(" جذب"," gains"))}</div>`+
    Object.entries(g.styles).map(([k,a])=>`<div class="grItem"><b>${styles[k]} · ${n(a.n)}</b>${sub(n(a.views)+f(" بازدید · "," views · ")+n(a.gained)+f(" جذب"," gains"))}${tag(n(a.per1k)+f(" در هزار"," per 1K"),"blue")}</div>`).join("")+
    `<details><summary>${f("تفکیک موضوع از عنوان","Title topics")}</summary>${g.topics.map(t=>`<div class="grItem">${esc(t.name)}${sub(n(t.n)+f(" ویدیو"," videos"))}${tag(n(t.per1k)+f(" در هزار"," per 1K"))}</div>`).join("")||note(f("موضوعی تطبیق داده نشد.","No matches."))}</details>`)).join("")}</div>`+
    sub(f("سبک از روی عنوان تخمین زده می‌شود. موضوع‌ها می‌توانند هم‌پوشانی داشته باشند. گروه‌های کوچک برای تصمیم قطعی کافی نیستند.","Style is inferred from titles. Topics can overlap. Treat small samples as exploratory."))+
    panel(heading("sliders",f("بررسی ویدیوها","Video diagnostics"),choose("format",{all:f("همه","All"),short:format("short"),long:format("long")},kind))+
      `<input type="search" dir="auto" id="grSearch" aria-label="${f("جستجوی ویدیو","Search videos")}" placeholder="${f("جستجوی عنوان یا موضوع…","Search titles and topics…")}" value="${esc(search)}"><div id="grList"></div>`+
      note(f("حداقل ۱۰۰ بازدید و سه ویدیوی هم‌قالب برای مقایسه لازم است. سن ویدیوها در این گزارش یکسان نیست. تشخیص‌ها فرضیه‌هایی برای آزمایش هستند.","Comparisons need at least 100 views and three same-format peers. Upload ages vary. These are hypotheses to test.")))
 }
 function bindVideos(){
  const fill=()=>{
   const norm=x=>x.toLowerCase().replace(/ي/g,"ی").replace(/ك/g,"ک").replace(/[\s‌]+/g,"");
   const list=r.items.filter(v=>(kind==="all"||v.format===kind)&&norm(v.title+v.topics.join(" ")).includes(norm(search))).sort((a,b)=>(b.per1k??-1)-(a.per1k??-1));
   elt("grList").innerHTML=list.map(v=>`<details class="grVideo"><summary>${vid(v)}${sub(n(v.views)+f(" بازدید"," views"))}${sub(n(v.gained)+f(" جذب"," gains"))}${tag(n(v.per1k)+f(" در هزار"," per 1K"),v.gained===0?"gold":"mint")}${icon("down",16)}</summary>
    <div class="grExpanded">
    ${v.signals.map(h=>`<b>${reasons[h.kind]}</b>${sub(info({hint:h}))}${note(tests[h.kind])}`).join("")||note(v.limited?f("نمونه برای مقایسه کافی نیست.","Insufficient evidence."):f("نشانهٔ برجسته‌ای دیده نشد.","No distinct flag."))}
    ${v.missing.length?sub(f("داده یا مرجع ناکافی برای ","Insufficient evidence for ")+v.missing.map(k=>measures[k]).join(" · ")):""}
    ${v.retention30!=null?sub(f("ماندگاری در ثانیهٔ ۳۰ ","Retention at 30s ")+n(v.retention30)+"%"):""}
    <div class="grButtons"><button data-inspect="${esc(v.id)}">${f("تحلیل کامل ویدیو","Video insights")}</button>
    ${r.actions.filter(x=>x.video===v.id).slice(0,1).map(x=>`<button class="primary" data-review="${esc(x.key)}">${f("بررسی اقدام","Review action")}</button>`).join("")}</div></div></details>`).join("")||empty(f("ویدیویی پیدا نشد.","No videos found."));
   many("review",key=>{section="tasks";selected=key;filter="all";render();move("grFocus")});
   many("inspect",id=>{performancePage.selected={slug:owner,id};win=r.window;page=7;load().catch(error);window.scrollTo(0,0)})
  };
  fill();elt("grSearch").oninput=e=>{search=e.target.value;fill()};
  many("format",key=>{kind=key;render()})
 }
 function inbox(){
  const items=r.actions.filter(x=>filter==="all"||x.state===filter);
  const a=items.find(v=>v.key===selected)||items[0];selected=a?.key||"";
  return panel(heading("tick",f("اقدام‌های رشد","Growth actions"),selector())+choose("filter",states,filter)+
   (a?`<div class="grInbox"><div class="grQueue">${items.map(x=>`<button data-queue="${esc(x.key)}" aria-pressed="${a===x}"><span>${reasons[x.kind]}</span>${sub(x.title)}${tag(states[x.state],x.state==="accepted"?"mint":"")}</button>`).join("")}</div>
    <div id="grFocus" class="grFocus">${action(a)}</div></div>`:empty(f("اقدامی در این وضعیت نیست.","No actions in this state."))))+
   panel(heading("history",f("آزمایش‌های متصل","Linked experiments"))+
    (r.experiments.map(x=>{
     const z=x.result||x.candidate;
     return `<article class="grTrial"><div class="grRow"><bdi>${esc(x.title)}</bdi>${tag(x.result?f("نتیجه ثبت شد","Finalized"):x.closed?f("لغوشده","Cancelled"):z?f("آمادهٔ بررسی","Ready"):f("در انتظار دورهٔ مشابه","Awaiting matching period"),"mint")}</div>
     ${note(x.hypothesis)}${sub(x.source.toUpperCase()+" · "+measures[x.metric]+" · "+f("مبنا ","Base ")+n(x.baseline)+f(" · هدف "," · target ")+n(x.target)+" · "+x.start+" → "+x.end)}
     ${z?`<div class="grRow"><bdi>${esc(z.start)} → ${esc(z.end)}</bdi><b>${n(z.value)} · <bdi>${d(z.delta)}</bdi></b>${tag(z.reached?f("هدف محقق شد","Goal reached"):f("زیر هدف","Below target"),z.reached?"mint":"gold")}</div>`:x.closed?"":sub(f("اولین دورهٔ قابل بررسی ","Earliest follow-up ")+x.earliest+" → "+x.through)}
     ${x.traffic?.every(t=>t?.total&&t.name)?sub(f("منبع اصلی ترافیک کانال، قبل و بعد · ","Top channel traffic source, before and after · ")+x.traffic.map(t=>t.name+" "+n(100*t.views/t.total)+"%").join(" → ")):""}
     ${!x.closed?`<div class="grButtons">${z?`<button class="primary" data-finish="${x.id}">${f("ثبت نتیجه","Finalize")}</button>`:""}<button data-cancel="${x.id}">${f("لغو آزمایش","Cancel test")}</button></div>`:""}</article>`
    }).join("")||note(f("هنوز آزمایشی از اینجا شروع نشده.","No linked experiments yet.")))+
    sub(f("مقایسه روی همان ویدیو، با منبع و طول دورهٔ یکسان انجام می‌شود. افزایش سن و تغییر ورودی‌ها هم بر نتیجه اثر دارند. تفاوت قبل و بعد رابطهٔ علت و معلولی را اثبات نمی‌کند.","Same video, source and period length. Age and traffic can shift. A before/after result does not prove causation.")))
 }
 function action(x){
  const closed=["rejected","done","testing"].includes(x.state);
  return `<div class="grRow">${tag(states[x.state],"blue")}${x.hint?tag(x.hint.strength==="strong"?f("شواهد بیشتر","More evidence"):f("نمونهٔ محدود","Limited data"),"gold"):""}</div>
   <h2>${reasons[x.kind]}</h2>${vid(x)}${sub(info(x))}
   ${note(tests[x.kind])}${x.until?sub(f("بازگشت در ","Returns ")+date(x.until)):""}
   ${x.historical?note(f("این پیشنهاد از گزارش قبلی است. برای آزمایش همان بازه را انتخاب کن. ","Saved from another period. Select that period for a test. ")+x.window):""}
   ${x.note?note(x.note):""}
   <div class="grButtons">
   ${x.kind==="match"?act("grMatch","layers",f("دفتر یادگیری","Journal")):""}
   ${!closed?`${x.state!=="accepted"?act("grAccept","tick",f("پذیرش","Accept"),"primary"):act("grDone","tick",f("ثبت نتیجهٔ دستی","Record outcome"))}
   ${act("grLater","clock",f("بعداً","Later"))}${act("grReject","x",f("رد پیشنهاد","Dismiss"))}`:""}
   ${x.state!=="open"&&x.state!=="testing"?act("grReset","history",f("بازگشت به پیشنهادها","Reset")):""}
   </div>
   <div id="grExtra" hidden></div>
   ${x.state==="accepted"&&x.hint&&!x.historical?trial(x):""}`
 }
 function trial(x){
  const alt=r.alternatives[x.alternative];
  if(!r.canStart&&!alt)return empty(f("بازه کامل نیست. برای ثبت آزمایش، یک گزارش پایان‌یافته با پوشش کامل انتخاب کن. نتیجهٔ دستی همچنان در دسترس است.","Incomplete window. Choose a completed report with full coverage for a test. Manual notes remain available."));
  const measuresAtStart=alt?.values[x.video]||x.measures;
  if(!measuresAtStart||!Object.keys(measuresAtStart).length)return "";
  const opts=Object.fromEntries(Object.keys(measuresAtStart).map(k=>[k,measures[k]]));
  return `<details id="grTrialForm"><summary>${f("آزمایش تغییر روی همین ویدیو","Test a change to this upload")}</summary><div class="grForm">
    ${alt?`<label class="grCheck"><input id="grAlt" type="checkbox">${f("گزارش فعلی ناقص است. این منبع را برای مبنا و پیگیری انتخاب می‌کنم","Incomplete report. Use this source for baseline and follow-up")} · <bdi>${esc(alt.source.toUpperCase())}</bdi></label>`:""}
    ${note(f("فقط برای تغییری که خودت روی همین ویدیو انجام دادی. انتشار قسمت تازه را در دفتر یادگیری دنبال کن.","Only for a change you made to this video. Track a new upload via Learning."))}
    ${select("grMetric",f("شاخص","Metric"),opts,opts[x.hint.metric]?x.hint.metric:Object.keys(opts)[0])}
    <small id="grBaseline"></small>${text("grTarget",f("هدف بالاتر از مبنا","Target above baseline"),"")}
    ${area("grHypothesis",f("تغییر و فرضیهٔ آزمایش","Change and hypothesis"),"",2)}
    <label class="grCheck"><input id="grApplied" type="checkbox">${f("این تغییر را خودم انجام داده‌ام.","I made this change.")}</label>
    ${act("grTest","pulse",f("شروع سنجش محلی","Start local test"),"primary")}</div></details>`
 }
 function bindInbox(){
  const x=r.actions.find(a=>a.key===selected);
  const edit=async(op,extra={})=>{filter="all";await fetchDesk(op,{key:selected,...extra},f("ثبت شد.","Saved."));move("grFocus")};
  many("filter",k=>{filter=k;selected="";render()});
  many("queue",k=>{selected=k;render();if(innerWidth<850)move("grFocus")});
  many("finish",id=>fetchDesk("experiment_finish",{trial:id},f("نتیجه ذخیره شد.","Outcome saved.")));
  many("cancel",id=>{if(confirm(f("آزمایش محلی لغو شود؟","Cancel this local test?")))return fetchDesk("experiment_cancel",{trial:id})});
  on("grMatch",()=>jump("pulse"));
  on("grAccept",()=>edit("accepted"));on("grReject",()=>edit("rejected"));on("grReset",()=>edit("reset"));
  const extra=html=>{const el=elt("grExtra");el.innerHTML=html;el.hidden=false;choices.mount();el.scrollIntoView({block:"nearest"})};
  on("grLater",()=>{extra(select("grWait",f("بازگشت به فهرست","Return after"),{1:f("فردا","Tomorrow"),3:f("سه روز","3 days"),7:f("یک هفته","1 week")},"1")+act("grDelay","clock",f("ثبت تعویق","Defer"),"primary"));on("grDelay",()=>edit("later",{days:Number(val("grWait"))}))});
  on("grDone",()=>{extra(area("grNote",f("نتیجهٔ مشاهده‌شده","Observed outcome"),"",3)+act("grSaveNote","tick",f("ذخیره","Save"),"primary"));on("grSaveNote",()=>edit("done",{note:val("grNote")}))});
  if(elt("grMetric")){
   const alt=r.alternatives[x.alternative];
   const update=()=>{elt("grBaseline").textContent=(alt?.source||r.period.source).toUpperCase()+f(" · مبنا "," · baseline ")+n((alt?.values[x.video]||x.measures)[val("grMetric")])};
   update();on("grMetric",update,"onchange");
   on("grTest",()=>{
    if(alt&&!elt("grAlt").checked){elt("grAlt").focus();return toast(f("ابتدا منبع گزارش کامل را تأیید کن.","Confirm the complete report source first."))}
    return edit("experiment_start",{metric:val("grMetric"),target:digits("grTarget"),hypothesis:val("grHypothesis"),confirmed:elt("grApplied").checked,
      ...(alt?{baseline:x.alternative,baselineRevision:alt.revision}:{})})
   })
  }
 }
 function plan(){
  const o=r.outlook,c=r.monitor.current;
  const modes=f({low:"محافظه‌کارانه",middle:"میانه",high:"خوش‌بینانه"},{low:"Conservative",middle:"Median",high:"Optimistic"});
  const msg=o.used<o.minimum?f("برای برآورد، ۱۴ روز پیوسته با آمار خالص لازم است.","Projections need 14 consecutive days of net gains."):o.lag>7?f("دادهٔ تحلیلی بیش از ۷ روز تأخیر دارد.","Analytics are more than seven days old."):f("شمارندهٔ مشترک‌ها باید در ۴۸ ساعت اخیر دریافت شده باشد.","Subscriber projections need a counter from the last 48 hours.");
  return panel(heading("compass",f("هدف رشد کانال","Channel goal"),tag(n(o.used)+f(" روز متوالی"," consecutive days"),o.ready?"mint":"gold"))+
    `<div class="grSettings">${text("grGoalValue",f("تعداد مشترک هدف","Subscriber target"),o.target)}
    ${select("grHorizon",f("افق زمانی","Horizon"),Object.fromEntries([7,30,60,90,180,365].map(k=>[k,n(k)+f(" روز"," days")])),String(o.horizon))}
    ${act("grGoalSave","tick",f("ذخیرهٔ هدف","Save goal"),"primary")}</div>
    <div class="grButtons">${[500,1000,5000].map(v=>`<button data-goal="${v}">${n(v)}</button>`).join("")}</div>
    <div class="grBalance">${[ [f("مشترک فعلی","Subscribers"),c.subscribers],[f("فاصله تا هدف","To go"),c.subscribers==null?null:Math.max(o.target-c.subscribers,0)],[f("رشد خالص لازم در روز","Required net per day"),o.need] ].map(([label,v])=>`<div>${sub(label)}<strong>${n(v)}</strong></div>`).join("")}</div>`)+
    panel(heading("trend",f("سه سناریوی رشد","Growth scenarios"))+
    (!o.ready?empty(msg)+(o.used<o.minimum?`<div class="grProgress"><progress aria-label="${f("روزهای لازم برای برآورد","Days for projections")}" max="${o.minimum}" value="${Math.min(o.minimum,o.used)}"></progress><bdi>${n(o.used)} / ${n(o.minimum)}</bdi></div>`:""):"")+
    `<div class="grTop">${o.scenarios.map(s=>`<article class="grCase">
     ${tag(modes[s.mode],s.mode==="middle"?"mint":"blue")}<strong>${n(s.projected)}</strong>${sub(f("تخمین مشترک در پایان دوره","Projected subscribers"))}
     ${note(f("خالص روزانه ","Daily net ")+d(s.rate)+f(" · ساعت تماشای دوره "," · watch hours ")+n(s.hours))}
     ${s.dates.map(z=>`<div class="grItem"><b>${n(z.goal)}</b><bdi>${z.days===0?f("محقق شده","Reached"):z.date?esc(z.date):z.days==null?f("رشد کافی نیست","No positive growth"):f("بیش از یک سال","Over one year")}</bdi></div>`).join("")}</article>`).join("")}</div>`+
     note(f("مبنای محاسبه، چارک پایین، میانه و چارک بالای میانگین‌های متحرک ۷ روزه در حداکثر ۵۶ روز اخیر است. ساعت تماشا برای بازهٔ انتخابی تخمین زده می‌شود. این سناریوها تضمین یا فاصلهٔ اطمینان آماری نیستند.","Uses lower, median and upper quartiles of rolling seven-day averages across up to 56 consecutive days. Watch hours refer to the chosen horizon. Scenarios are not statistical confidence intervals.")))
 }
 function bindPlan(){
  many("goal",v=>{elt("grGoalValue").value=v});
  on("grGoalSave",()=>fetchDesk("goal",{target:digits("grGoalValue"),days:Number(val("grHorizon"))},f("هدف ذخیره شد.","Goal saved.")))
 }
 function worker(){
  const m=r.monitor,z=m.milestone,active=m.status==="running",legacy=active&&!m.compatible;
  const pair=(a,b)=>`<div class="grItem"><small>${esc(a)}</small><bdi>${esc(b)}</bdi></div>`;
  const reasons=f({connection:"خطای اتصال",offline:"آفلاین · تلاش مجدد خودکار",account:"اتصال دوباره لازم است",quota:"محدودیت سهمیه",local:"خطا در پردازش محلی"},{connection:"Connection error",offline:"Offline · retries enabled",account:"Reconnect",quota:"Quota limit",local:"Local processing failed"});
  const stages=f({analytics:"گزارش تحلیلی",releases:"انتشارها",local:"ارزیابی محلی",log:"تاریخچه",brief:"خلاصهٔ روزانه"},{analytics:"Analytics",releases:"Uploads",local:"Evaluation",log:"Ledger",brief:"Daily report"});
  const issue=errors=>Object.entries(errors).map(([k,v])=>tag(stages[k]+" · "+(reasons[v]||v),"gold")).join("");
  const flags=r.alerts.filter(z=>["surge","drop"].includes(z.kind)),old=flags.filter(x=>x.historical);
  const flagRow=x=>`<div class="grItem">${vid({id:x.video,title:x.title})}${sub(date(x.at)+" · "+n(x.hours)+f(" ساعت","h"))}${tag((x.near?"≈ ":"")+n(x.ratio)+"×",x.kind==="surge"?"mint":"gold")}</div>`;
  return (legacy?panel(heading("refresh",f("انتقال پایشگر فعال به نسخهٔ جدید","Upgrade the running monitor"))+
    note(f("پایشگر قدیمی هنوز فعال است. این کار زمان‌بندی را حفظ می‌کند. ثبت جزئیات و شمارش درخواست‌ها از پایش بعدی شروع می‌شود.","Your previous worker is active. Keep its scheduled times and start logging requests at the next check."))+
    act("grUpgrade","refresh",f("ارتقای پایشگر فعال","Upgrade running worker"),"primary")):"")+
    `<div class="grPair">${panel(heading("clock",f("زمان‌بندی","Schedule"),tag(m.zone))+
    pair(f("نسخهٔ پایشگر","Worker version"),m.version||"—")+pair(f("آخرین فعالیت","Heartbeat"),date(m.beat))+pair(f("درخواست بعدی انتشارها","Next upload API check"),active?date(m.next):"—")+
    pair(f("گزارش تحلیلی بعدی","Next analytics read"),active?date(m.analytics):"—")+
    pair(f("نزدیک‌ترین موعد ویدیو","Next video milestone"),z?date(z.at)+" · "+n(z.hours)+f(" ساعت","h"):"—")+
    (z?vid(z):"")+pair(f("موعد بدون نمونه","Next unsampled milestone"),date(m.nextGap?.at))+
    pair(f("گزارش خودکار محلی","Local daily report"),m.scheduled?String(m.hour).padStart(2,"0")+":00":f("خاموش","Off"))+
    issue(m.errors)+act("grWorkerSettings","tune",f("زمان‌بندی و کنترل پایش","Manage schedule")))}
    ${panel(heading("pulse",f("مصرف امروز پایشگر","Monitor usage today"))+
    pair(f("تعداد نوبت‌های ثبت‌شده","Recorded runs"),n(m.today))+
    pair(f("واحد تخمینی Data API","Estimated Data API units"),m.today?n(m.quota.data):"—")+
    pair(f("درخواست‌های تحلیلی","Analytics calls"),m.today?n(m.quota.analytics):"—")+
    note(f("برای هر درخواست فهرست، یک واحد تخمین زده می‌شود. این شمارش فقط برای نوبت‌های ثبت‌شدهٔ پایشگر جدید است و ماندهٔ سهمیهٔ گوگل را نشان نمی‌دهد.","Estimate assumes one unit per list request in recorded runs. Google quota remaining is unknown."))+
    heading("power",f("شروع با ورود به ویندوز","Windows sign-in"),tag(m.login?f("فعال","On"):f("غیرفعال","Off"),m.login?"mint":""))+
    note(f("با فعال‌سازی، یک میان‌بر در پوشهٔ Startup حساب ویندوز ساخته می‌شود. پایش مستقل هنگام ورود اجرا خواهد شد و از سهمیه استفاده می‌کند.","Adds a shortcut to the current user’s Startup folder. The worker starts at sign-in and uses read quota."))+
    (m.available?act("grLogin","power",m.login?f("حذف از شروع ویندوز","Remove from startup"):f("فعال‌سازی هنگام ورود","Enable at sign-in")):""))}</div>
    ${panel(heading("bell",f("هشدارهای عملکرد","Performance alerts"),tag(n(r.recentFlags)+f(" از شروع پایش"," since start"),"mint"))+
      note(f("کمبود داده‌های قدیمی ","Older gaps ")+n(r.gaps.old||0)+f(" ویدیو · کمبود تازه "," uploads · newer gaps ")+n(r.gaps.new||0))+
      (flags.filter(x=>!x.historical).slice(0,5).map(flagRow).join("")||sub(f("پس از شروع پایش، هشدار عملکرد تازه‌ای ثبت نشده.","No new flags since monitoring started.")))+
      (old.length?`<details><summary>${f("پیش از شروع پایش","Before tracking began")} · ${n(old.length)}</summary>${old.map(flagRow).join("")}</details>`:"")+act("grAlerts","bell",f("مرور و علامت‌گذاری هشدارها","Review alerts")))}
    ${panel(heading("history",f("تاریخچهٔ پایش","Run history"),tag(n(m.total)+f(" نوبت"," runs")))+
      act("grLedger","trend",f("مقایسهٔ نوبت‌های پایش","Compare monitor runs"),"primary")+
      (m.runs.map(x=>`<details class="grRun"><summary>${date(x.at)} · ${x.manual?f("دستی","Manual"):f("خودکار","Automatic")} · ${x.stages.map(k=>stages[k]).join(" / ")} ${tag(Object.keys(x.errors).length?f("ناقص","Partial"):f("موفق","OK"),Object.keys(x.errors).length?"gold":"mint")}</summary>
       ${issue(x.errors)}${pair(f("ویدیوی بررسی‌شده","Counters sampled"),n(x.n))}
       ${x.current?pair(f("مشترک‌ها و تغییر از ثبت قبلی","Subscribers and change"),n(x.current.subscribers)+" · "+d(x.subscriberDelta))+pair(f("کل بازدید و تغییر از ثبت قبلی","Total views and change"),n(x.current.views)+" · "+d(x.viewDelta)):""}
       ${pair(f("تغییر بازدید ویدیوهای مشترک","Matched view delta"),d(x.delta))}${pair("Data API · Analytics",n(x.requests.data)+" · "+n(x.requests.analytics))}</details>`).join("")||empty(f("تاریخچه از اولین اجرای پایشگر نسخهٔ ۱.۱۹ ثبت می‌شود.","History starts with the first 1.19 worker run."))))}`
 }
 function bindWorker(){
  on("grLedger",()=>{productionDesk.jump={owner,tab:"ledger"};$("#nav11").click()});
  on("grUpgrade",()=>fetchDesk("upgrade",{online:true,confirmed:true},f("نسخهٔ جدید فعال شد.","Worker upgraded.")));
  on("grWorkerSettings",()=>{dataCenter.next={owner,tab:"pulse",window:r.window,scope:r.scope,goal:"subscribers",setup:true};$("#nav9").click()});
  on("grAlerts",()=>{dataCenter.next={owner,tab:"pulse",window:r.window,scope:r.scope,goal:"subscribers",alerts:true};$("#nav9").click()});
  on("grLogin",()=>{const enabled=!r.monitor.login;if(confirm(enabled?f("پایش هنگام ورود به ویندوز فعال شود؟","Enable monitoring at Windows sign-in?"):f("میان‌بر شروع پایش حذف شود؟","Remove the sign-in shortcut?")))return fetchDesk("login",{confirmed:true,enabled},f("تنظیم شروع ویندوز تغییر کرد.","Sign-in setting updated."))})
 }
 await fetchDesk()
}
