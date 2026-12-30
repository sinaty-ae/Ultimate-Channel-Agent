"use strict";

function productionSlots(slots){
 return `<ol class="tdKit">${slots.map((z,i)=>`<li><b>${nf(i+1)}</b><div><small>${format(z.format)} · ${z.date?`<bdi>${esc(z.date)}</bdi>`:f("روز ","Day ")+nf(z.offset+1)}</small><p dir="auto">${esc(z.title)}</p></div></li>`).join("")}</ol>`
}
async function productionCalendar(view,owner){
 const r=await call("decision_agenda",{},owner);
 if(!view.isConnected||slug!==owner||page!==4)return;
 const heading=view.querySelector("h1").closest(".row");
 const desk=r.production;
 if(desk){
  const events=desk.events,overlap=events.filter(x=>x.coincidences).length;
  heading.insertAdjacentHTML("afterend",`<section class="tdBox tdCalendar"><div class="tdLine"><h2>${icon("layers")}${f("موعدهای پروژه‌ها","Project due dates")} · ${nf(events.length)}</h2>${act("tdSchedule","calendar",f("تقویم پروژه‌ها","Project calendar"))}</div>
    ${desk.pending?note(f("موعدهای قبل از اتصال را در میز تولید بررسی کن.","Review projects created before connection on the production board.")):desk.damaged?note(f("برای نمایش موعدها ابتدا بازیابی میز تولید را بررسی کن.","Review the production recovery screen to see scheduled items.")):events.length?note(f("به وقت کانال ","Channel time ")+desk.zone+f(" · تاریخ‌های بدون ساعت جدا نمایش داده می‌شوند."," · Plans without a time appear separately.")):note(f("هنوز زمانی در میز تولید ثبت نشده.","No production times yet."))}
    ${overlap?note(nf(overlap)+f(" موعد با بسته‌های روزانه در یک تاریخ است. ساعت را بررسی کن."," plans share a date with a day-only package. Check times.")):""}
    ${events.length?`<details open><summary>${f("فهرست موعدها","Local plans")}</summary><ol class="tdKit">${events.map((x,i)=>`<li><b>${nf(i+1)}</b><div><small>${format(x.format)} · <bdi dir="ltr">${esc(x.channel)}</bdi> · <bdi>${esc(desk.zone)}</bdi>${x.overdue?f(" · موعد گذشته"," · overdue"):""}${x.coincidences?f(" · روز مشترک"," · same date"):""}</small><p dir="auto">${esc(x.title)}</p></div></li>`).join("")}</ol></details>`:""}</section>`);
  on("tdSchedule",()=>{productionDesk.jump={owner,tab:desk.pending||desk.damaged?"board":"week"};$("#nav11").click()})
 }
 if(!r.calendar.length)return;
 const plans=r.calendar.sort((a,b)=>a.start.localeCompare(b.start));
 heading.insertAdjacentHTML("afterend",`<section class="tdBox tdCalendar"><div class="tdLine"><h2>${icon("calendar")}${f("بسته‌های برنامه‌ریزی‌شده","Planned packages")}</h2>${act("tdManage","spark",f("مدیریت بسته‌ها","Manage packages"))}</div>
  ${note(f("این تاریخ‌ها فقط برای برنامه‌ریزی محلی‌اند. هیچ انتشار خودکاری انجام نمی‌شود.","Local planning dates only. No automatic publishing."))}
  ${plans.map((x,i)=>`<details ${i?"":"open"}><summary>${esc(x.title)} · <bdi>${esc(x.start)}</bdi></summary>${productionSlots(x.slots)}</details>`).join("")}</section>`);
 on("tdManage",()=>{todayDesk.next="track";$("#nav8").click()})
}

// Keep the same native inputs, labels and handlers across viewport changes.
const compactPicks=window.matchMedia("(max-width:780px)");
function layoutPickFilters(){
 const panel=document.querySelector(".tdDesk .tdPickFilters");
 if(!panel)return;
 const desk=panel.closest(".tdDesk"),top=desk.querySelector(".tdTop");
 const selectors=desk.querySelector(".tdSelectors"),goals=desk.querySelector(".tdGoals"),meta=desk.querySelector(".tdMeta");
 if(compactPicks.matches){
  panel.hidden=false;panel.append(meta,selectors,goals)
 }else{
  top.firstElementChild.append(meta);top.append(selectors);top.after(goals);panel.hidden=true
 }
}
compactPicks.addEventListener("change",layoutPickFilters);

async function todayDesk(){
 const root=$("#view"),owner=slug,channel=data.profile.channel_id;
 const live=()=>root.isConnected&&owner===slug&&page===8;
 const goals=f({subscribers:"جذب مشترک",views:"افزایش بازدید",watch:"زمان تماشا",course:"تکمیل دوره",balanced:"رشد متعادل"},
   {subscribers:"Subscribers",views:"Reach",watch:"Watch time",course:"Course coverage",balanced:"Balanced growth"});
 const tabs=f({picks:"پیشنهاد امروز",sources:"ویدیو و شواهد",needs:"صدای مخاطب",track:"پیگیری نتیجه"},
   {picks:"Today’s picks",sources:"Video evidence",needs:"Audience needs",track:"Outcomes"});
 const scopes=f({direct:"رقبای مستقیم",watch:"پایش مستقیم",reference:"منابع زبان دیگر"},
   {direct:"Direct peers",watch:"Direct watchlist",reference:"Other languages"});
 const reasons=f({channelTab:"تطبیق با تب کانال",manual:"تأیید دستی",record:"فهرست محلی",duration:"مدت بیش از ۱۸۰ ثانیه",stream:"نشانهٔ پخش زنده",likelyShort:"احتمال شورت · تأیید نشده",missing:"شواهد ناکافی"},
   {channelTab:"Verified channel tab",manual:"Manual label",record:"Local record",duration:"Over 180 seconds",stream:"Live evidence",likelyShort:"Possible Short · unverified",missing:"Insufficient data"});
 const levels=f({unknown:"سطح نامشخص",basic:"مقدماتی",intermediate:"متوسط",advanced:"پیشرفته"},{unknown:"Level unknown",basic:"Beginner",intermediate:"Intermediate",advanced:"Advanced"});
 const kinds=f({question:"پرسش",difficulty:"مشکل یادگیری",request:"درخواست تولید",interest:"علاقه",other:"سایر"},
   {question:"Question",difficulty:"Learning difficulty",request:"Content request",interest:"Interest",other:"Other"});
 const covers=f({title:"در عنوان درس",partial:"اشاره در متن",substantial:"توضیح چندباره",missing:"پوشش پیدا نشد",unknown:"پوشش نامعلوم"},
   {title:"Title match",partial:"Text mention",substantial:"Repeated explanation",missing:"No coverage found",unknown:"Coverage unknown"});
 const signals=f({limited:"شواهد محدود",mixed:"نتایج متفاوت",explore:"قالب نامطمئن",corroborated:"چند منبع مستقل"},
   {limited:"Limited evidence",mixed:"Mixed results",explore:"Unverified format",corroborated:"Multiple sources"});
 const actions=f({save:"ثبت برای پیگیری",plan:"افزودن به تقویم",studio:"پیش‌نویس در کارگاه"},
   {save:"Track idea",plan:"Add to calendar",studio:"Use in studio"});
 const hdr=(k,t)=>`<h2>${icon(k,18)}${esc(t)}</h2>`;
 const empty=t=>`<div class="tdEmpty">${icon("info",22)}<p>${esc(t)}</p></div>`;
 const tag=(text,style="")=>`<span class="tdPill ${style}">${esc(text)}</span>`;
 const ratio=n=>n==null?"—":`<bdi dir="ltr">${nf(n)}×</bdi>`;
 const ring=(n,title,muted=false)=>`<div class="tdDial ${muted?"tdCool":""}"><div style="--pct:${n}%"><b>${nf(n)}</b></div><small>${title}</small></div>`;
 const escTitle=v=>`<bdi>${esc(v.title)}</bdi>`;
 const openVideo=v=>/^[\w-]{11}$/.test(v.id||"")?`<a href="https://www.youtube.com/watch?v=${encodeURIComponent(v.id)}" rel="noopener noreferrer" target="_blank">${escTitle(v)} ${icon("external",13)}</a>`:escTitle(v);
 const jump=todayDesk.jump?.owner===owner?todayDesk.jump:null;
 todayDesk.jump=null;
 let tab=todayDesk.next||"picks",key=jump?.key||"",scope=jump?.scope||"direct",period=jump?.window||"",goal=jump?.goal||"",r,vid=jump?.id||"",side="all",ticket=0,editDirty=false,busy=false;
 const transferred=todayDesk.comments?.owner===owner?todayDesk.comments:null;
 let incoming=transferred;
 if(incoming)vid=incoming.video;
 todayDesk.next="";todayDesk.comments=null;
 todayDesk.canLeave=()=>!live()||(!busy&&canLeave());
 const params=()=>({scope,window:period,...(goal?{goal}:{})});
 const canLeave=()=>!editDirty||confirm(f("تغییرات ذخیره‌نشدهٔ این منبع کنار گذاشته شود؟","Discard unsaved source edits?"));
 const bind=(name,fn)=>root.querySelectorAll("[data-"+name+"]").forEach(el=>el.onclick=async()=>{
  if(!live()||busy)return;
  try{await fn(el.getAttribute("data-"+name),el)}catch(e){if(live())error(e)}
 });
 function switchTab(next){
  if(busy||!canLeave())return;
  editDirty=false;tab=next;renderPage();
  $("#tdTabs").scrollIntoView({block:"nearest"})
 }
 async function refresh(patch=null,after){
  if(busy)return;
  busy=true;
  const token=++ticket;
  if(!r)root.innerHTML=`<section class="tdEmpty" role="status">${icon("pulse",24)}${f("در حال بررسی شواهد محلی…","Reading local evidence…")}</section>`;
  root.setAttribute("aria-busy","true");
  try{
   const fresh=await call(patch?"decision_update":"decisions",{...params(),...(patch?{...patch,expected:r.revision,channel_id:channel}:{})},owner);
   if(token!==ticket||!live())return;
   r=fresh;scope=r.scope;period=r.window;goal=r.goal;editDirty=false;
   if(after)after();
   renderPage()
  }catch(e){
   if(!live())return;
   if(r){scope=r.scope;period=r.window;goal=r.goal}
   else root.innerHTML=empty(e.message)+act("tdRetry","refresh",f("تلاش دوباره","Retry"));
   on("tdRetry",()=>refresh());
   error(e)
  }finally{busy=false;root.removeAttribute("aria-busy")}
 }
 function renderPage(){
  if(!live())return;
  choices.close(false);
  const own=r.videos.filter(v=>v.own).length;
  const filtersOpen=root.querySelector(".tdPickFilters")?.open;
  const windows=Object.fromEntries(r.windows.map(w=>[w.key,w.source.toUpperCase()+" · "+w.start+" → "+w.end]));
  root.innerHTML=`<section class="tdDesk">
   <div class="tdTop"><div><h1>${f("امروز چی بسازم؟","What to make today")}</h1>
   <div class="tdMeta">${icon("shield",15)} ${f("تحلیل محلی","Local analysis")} · ${nf(own)} ${f("ویدیوی من","own videos")} · ${nf(r.peers.length)} ${f("ویدیو از","videos across")} ${nf(r.channels)} ${f("کانال","channels")}</div></div>
   <div class="tdSelectors">${select("tdScope",f("منبع","Source"),scopes,scope)}
    ${r.windows.length?select("tdWindow",f("گزارش کانال من","My report"),windows,period):""}</div></div>
   <div class="tdGoals"><span>${icon("compass",17)}${f("هدف کانال","Channel goal")}</span>
    ${Object.entries(goals).map(([k,t])=>`<button data-goal="${k}" aria-pressed="${goal===k}">${t}</button>`).join("")}
    ${goal!==r.preferred?act("tdDefault","tick",f("ثبت پیش‌فرض","Make default")):`<small>${icon("tick",14)} ${f("پیش‌فرض","Default")}</small>`}
   </div>
   ${tab==="picks"&&r.ideas.length?`<details class="tdPickFilters" hidden ${filtersOpen?"open":""}>
    <summary>${icon("sliders",16)}<span>${f("هدف و منبع","Goal & source")}</span><b>${esc(goals[goal])} · ${esc(scopes[scope])}</b></summary>
   </details>`:""}
   <div class="tdTabs sectionTabs" id="tdTabs" role="group" aria-label="${f("بخش‌های تصمیم‌گیری","Decision views")}">${Object.entries(tabs).map(([k,t],i)=>`<button data-section="${k}" aria-pressed="${tab===k}">${icon(["spark","grid","chat","history"][i],17)}${t}${k==="track"&&r.projects.length?`<b>${nf(r.projects.length)}</b>`:""}</button>`).join("")}</div>
   <div id="tdBody"></div>
   <div class="tdFoot">${icon("clock",14)} ${f("آخرین نمونهٔ رقبا","Latest peer sample")} · ${r.observed?stampLocal(r.observed*1000):"—"} · ${f("امتیازها از ۱۰۰ هستند و احتمال موفقیت را نشان نمی‌دهند.","Scores out of 100 describe priority and evidence quality, not success probability.")}</div>
  </section>`;
  layoutPickFilters();
  bind("section",switchTab);
  bind("goal",async v=>{if(v===goal||!canLeave())return;goal=v;key="";await refresh()});
  on("tdDefault",()=>canLeave()?refresh({op:"goal"}):null);
  for(const [id,change] of [["tdScope",v=>{scope=v;vid="";side="all"}],["tdWindow",v=>{period=v}]]){
   on(id,async el=>{if(!canLeave()){el.value=id==="tdScope"?scope:period;return}change(el.value);key="";await refresh()},"onchange")
  }
  ({picks,sources,needs,track})[tab]($("#tdBody"));
  choices.mount()
 }
 function picks(body){
  if(!r.ideas.length){
   body.innerHTML=empty(f("فعلاً ایده‌ای با شواهد کافی پیدا نشد. منبع رو عوض کن یا متن و نظرهای ذخیره‌شده رو اضافه کن.","No supported ideas yet. Switch sources or add saved text and comments."))+act("tdAdd","plus",tabs.sources);
   on("tdAdd",()=>switchTab("sources"));return
  }
  const index=Math.max(0,r.ideas.findIndex(x=>x.key===key)),idea=r.ideas[index];key=idea.key;
  const top=r.ideas.slice(0,3);
  body.innerHTML=`<div class="tdLayout">
    <aside class="tdBox tdRanks"><div class="tdLine">${hdr("sort",f("رتبه بر اساس فرصت","By opportunity"))}${tag(nf(r.ideas.length))}</div>
     ${top.map((x,i)=>`<button type="button" class="tdRank" data-rank="${i}" aria-pressed="${index===i}"><span class="tdNumber">${nf(i+1)}</span>
      <span><strong>${esc(x.name)}</strong><small>${f("اطمینان","Confidence")} ${nf(x.certainty)} · ${nf(x.videos.length)} ${f("ویدیو","videos")}</small></span><b>${nf(x.opportunity)}</b></button>`).join("")}
     ${select("tdMore",f("جست‌وجو در همهٔ ایده‌ها","Search all ideas"),Object.fromEntries(r.ideas.map((x,i)=>[i,x.name+" · "+nf(x.opportunity)])),String(index))}
     <div class="tdCheck"><span>${icon("info",15)}${f("کیفیت داده‌ها","Data quality")}</span>
     <p>${nf(r.formats.unknown||0)} ${f("ویدیو با قالب نامشخص","unverified video formats")} · ${nf(r.notes)} ${f("ویدیو با توضیح یا متن گفتار","videos with descriptions or speech text")} · ${nf(r.needs.total)} ${f("نظر","comments")}</p>
     ${act("tdEvidence","plus",f("تکمیل شواهد","Add evidence"))}</div>
    </aside>
    <div id="tdIdea"></div></div>`;
  function pick(i){
   key=r.ideas[i].key;picks(body);choices.mount();
   if(matchMedia("(max-width:780px)").matches)$("#tdIdea").scrollIntoView({block:"start"})
  }
  bind("rank",pick);on("tdMore",el=>pick(el.value),"onchange");
  on("tdEvidence",()=>{vid=idea.videos[0]||"";side="all";switchTab("sources")});
  showIdea(idea,index)
 }
 function showIdea(x,index){
  const list=x.videos.map(id=>r.peers.find(v=>v.id===id)).filter(Boolean);
  const tracked=r.projects.find(z=>z.key===x.key&&z.goal===goal&&z.scope===scope&&z.forecast&&!z.video);
  const labels=[f("بازخورد رقبا","Peer evidence"),f("عملکرد کانال","Own results"),f("تناسب آموزشی","Course fit"),f("درخواست مخاطب","Audience needs")];
  const evidenceLabels=f({channels:"تنوع کانال",measured:"نمونهٔ قابل‌سنجش",format:"قالب تأییدشده",local:"دادهٔ کانال",audience:"نظرهای مخاطبان",depth:"متن ویدیو",focus:"اتکای صرف به متن",conflict:"تعارض شواهد"},
   {channels:"Channels",measured:"Measurable",format:"Verified format",local:"Own data",audience:"Comments",depth:"Text",focus:"Text-only reliance",conflict:"Disagreement"});
  const description=f({subscribers:"جذب مشترک به‌ازای هزار بازدید",views:"بازدید در بازه",watch:"زمان تماشا و درصد دیده‌شدن",course:"درصد دیده‌شدن",balanced:"ترکیب شاخص‌ها"},
   {subscribers:"Subscribers per 1K views",views:"Window views",watch:"Watch time and average viewed",course:"Average viewed",balanced:"Combined performance"})[goal];
  const related=x.bridge||x.covered[0];
  const why=x.confidence==="mixed"?f("نتیجهٔ رقبا یکدست نیست. اول یک شورت آزمایشی بساز.","Peer results disagree. Try a short pilot."):
   x.verified<2?f("شواهد هم‌قالب محدوده. با یک نمونهٔ کوچک شروع کن.","Few verified examples. Try a small test."):f("برای مقایسه، ویدیوهای هم‌قالب رو بررسی کن.","Check the comparable uploads below.");
  $("#tdIdea").innerHTML=`
  <article class="tdHero"><div class="tdLine"><div class="tdCluster">${tag(f("پیشنهاد ","Pick ")+nf(index+1),"tdMint")}${tag(x.name)}${tag(signals[x.confidence],"tdGold")}</div></div>
    <div class="tdMain"><div class="tdIntro"><h2>${esc(x.title)}</h2><p>${esc(x.hook)}</p></div>
     <div class="tdMeters">${ring(x.opportunity,f("فرصت","Opportunity"))}${ring(x.certainty,f("اطمینان","Confidence"),true)}</div></div>
    <div class="tdBar tdStartActions">${act("tdStudio","pen",actions.studio,"primary")}
     ${act("tdProduce","layers",f("بررسی در میز تولید","Review in Production"))}</div>
    <p class="uxScoreHint">${f("فرصت، ظرفیت موضوع است. اطمینان، قدرت شواهد است. میز تولید سابقه و صف پروژه‌ها را هم در رتبه لحاظ می‌کند.","Opportunity measures potential. Confidence reflects evidence. Production also considers past work and queued projects.")}</p>
    <div class="axPriorLine">${tag(repeatName(x.repeat),x.penalty?"tdGold":"tdMint")}${x.penalty?tag(nf(x.penalty)+f(" امتیاز کسر شد"," points deducted"),"tdGold"):""}
       ${x.prior?.length?openVideo(x.prior[0]):""}</div>
    <div class="tdBar tdFollow">${act("tdSave","tick",tracked?tabs.track:actions.save)}
     ${act("tdAccuracy","pulse",f("سنجش دقت","Accuracy"))}
     ${act("tdPlan","calendar",tracked?.start?f("تاریخ بسته","Package date"):actions.plan)}</div>
     <div id="tdPlanner" hidden>${text("tdStart",f("شروع بستهٔ پنج‌روزه","Start of five-day plan"),tracked?.start||r.today,"date")}
      ${act("tdConfirm","tick",f("ثبت در تقویم محلی","Save to local calendar"),"primary")}${note(f("فقط برنامه‌ریزی محلی، بدون انتشار در یوتیوب","Local plan only. Nothing is published."))}</div>
  </article>
  <section class="tdBox">
   <div class="tdLine">${hdr("pulse",f("چرا این پیشنهاد؟","Why this pick?"))}${tag(covers[x.coverage])}</div>
   <div class="tdProofLine">${icon("channel",18)}<div><strong>${description} · ${ratio(x.ownIndex)}</strong>
   <p>${x.ownIndex==null?f("دادهٔ کافی نداریم. این شاخص از امتیاز کنار گذاشته شد.","Not enough comparable data. This metric was left out."):
    x.related?f("این ضریب از درس مرتبط محاسبه شده و با وزن کمتر اثر گذاشته.","A related lesson supplied this ratio at reduced weight."):f("ضریب نسبت به میانهٔ ویدیوهای هم‌قالب کانال محاسبه شده.","Relative to the median of other uploads of the same format.")}</p>
   ${related?openVideo(related):""}</div></div>
   <div class="tdProofLine">${icon("users",18)}<div><strong>${nf(x.channels)} ${f("کانال","channels")} · ${nf(x.verified)} ${f("نمونه با قالب مشخص و مبنای مقایسه","measurable verified examples")} · ${nf(x.audience)} ${f("نظر مرتبط","matching comments")}</strong><p>${why}</p></div></div>
   <details id="tdExplain"><summary>${f("جزئیات امتیازها و ویدیوهای شاهد","Score details & examples")}</summary>
    ${note(f("شاهد در عنوان","Title evidence")+" "+nf(x.support.title)+" · "+f("شاهد در متن","Text evidence")+" "+nf(x.support.other)+" · "+f("اشارهٔ کنارگذاشته‌شده","Excluded mentions")+" "+nf(x.support.incidental))}
    <div class="tdFactors">${labels.map((l,i)=>`<div><span>${l}</span><b>${x.weights[i]?nf(x.facts[i],1):"—"}</b></div>`).join("")}</div>
    ${note(f("سهم هر عامل در امتیاز فرصت بالاست. خط تیره یعنی داده کافی نبوده. اطمینان از مجموع شواهد زیر محاسبه شده.","Opportunity contributions appear above. Missing factors are excluded. Confidence combines the following evidence."))}
    <div class="tdCluster">${Object.entries(x.certaintyParts).map(([k,n])=>tag(evidenceLabels[k]+" "+nf(n))).join("")}</div>
    ${note(f("پوشش از روی عنوان، توضیحات و متن‌های موجود تخمین زده می‌شه. تعداد اشاره‌ها کامل بودن آموزش رو ثابت نمی‌کنه.","Coverage uses titles and available text. Repetition alone does not establish completeness."))}
    ${list.map((v,i)=>`<div class="tdExample">${v.image?videoThumbnail(v.id,v.format):icon("play",20)}<div><small>${esc(v.channel)} · ${format(v.format)} · ${ratio(v.ratio)}</small><div>${openVideo(v)}</div></div><button data-source="${i}">${f("بررسی","Inspect")}</button></div>`).join("")}
   </details>
  </section>
  <section class="tdBox"><div class="tdLine">${hdr("grid",f("بستهٔ پیشنهادی","Suggested package"))}${tag(f("۵ روز","5 days"),"tdMint")}</div>
   ${productionSlots(x.pack)}
   <details><summary>${f("طرح درس و متن تامبنیل","Outline & cover copy")}</summary><ol>${x.outline.map(t=>`<li>${esc(t)}</li>`).join("")}</ol><div class="tdCluster">${x.cover.map(a=>tag(a)).join("")}</div></details>
  </section>`;
  on("tdProduce",()=>{productionDesk.jump={owner,tab:"ideas",key:x.key,scope:r.scope,goal:r.goal,window:r.window};$("#nav11").click()});
  on("tdStudio",()=>startDraft(x.name,x.outline.join("\n"),{title:x.title,hook:x.hook,thumb:x.cover[0]}));
  const finished=()=>{tab="track";toast(f("در همین دستگاه ثبت شد","Saved on this device"))};
  on("tdAccuracy",()=>{dataCenter.next={owner,scope,window:period,goal,key:x.key,tab:"accuracy"};$("#nav9").click()});
  on("tdSave",()=>tracked?switchTab("track"):refresh({op:"save",key:x.key},finished));
  on("tdPlan",()=>{$("#tdPlanner").hidden=!$("#tdPlanner").hidden;if(!$("#tdPlanner").hidden)$("#tdStart").focus()});
  on("tdConfirm",()=>{const start=val("tdStart");if(start)return refresh({op:tracked?"schedule":"save",project:tracked?.id,key:x.key,start},finished)});
  bind("source",i=>{side="all";vid=list[i].id;switchTab("sources")})
 }
 function sources(body){
  const collection={all:f("همهٔ ویدیوها","All videos"),own:f("ویدیوهای من","My uploads"),peer:f("ویدیوهای رقبا","Peer uploads"),missing:f("قالب نامشخص","Unknown format")};
  const videos=r.videos.filter(v=>side==="all"||side==="own"&&v.own||side==="peer"&&!v.own||side==="missing"&&!v.own&&v.format==="unknown");
  const v=videos.find(z=>z.id===vid)||videos[0];vid=v?.id||"";
  body.innerHTML=`<section class="tdBox">
   <div class="tdLine">${hdr("grid",f("بررسی منبع","Review a source"))}${tag(nf(r.notes)+" "+f("ویدیو با توضیح یا متن گفتار","videos with descriptions or speech text"))}</div>
   <div class="tdFilters">${select("tdSide",f("گروه","Group"),collection,side)}
   ${v?select("tdVideo",f("نام کانال یا عنوان ویدیو","Channel or title"),Object.fromEntries(videos.map(z=>[z.id,z.channel+" · "+z.title])),vid):""}</div>
   <div id="tdEdit">${v?note(f("در حال خواندن…","Reading…")):empty(f("ویدیویی در این گروه موجود نیست.","No videos in this group."))}</div>
   </section>`;
  on("tdSide",el=>{if(!canLeave()){el.value=side;return}editDirty=false;side=el.value;vid="";renderPage()},"onchange");
  on("tdVideo",el=>{if(!canLeave()){el.value=vid;return}editDirty=false;vid=el.value;renderPage()},"onchange");
  if(v)edit($("#tdEdit"),v).catch(e=>{if(live())error(e)})
 }
 async function edit(el,v){
  const x=await call("decision_input",{...params(),video:v.id},owner);
  if(!el.isConnected||!live())return;
  if(r.revision!==x.revision){el.innerHTML=empty(f("داده تغییر کرده. صفحه را تازه کن.","Data changed. Refresh first."));return}
  const a=x.fields,formats={auto:f("تشخیص خودکار","Automatic"),short:format("short"),long:format("long"),live:format("live")};
  const field=(id,label,value,n=4)=>`<div>${area(id,label,value||"",n)}
    <label class="tdUpload">${icon("plus",14)}${f("انتخاب فایل متنی","Choose text file")}<input type="file" id="${id}File" accept=".srt,.vtt,.txt,.csv,text/plain"></label></div>`;
  el.innerHTML=`<div class="tdProfile">${videoThumbnail(v.id,v.format)}
    <div><small>${esc(v.channel)}</small><div>${openVideo(v)}</div>
     <div class="tdCluster">${tag(signalName(v),"tdMint")}${tag(reasons[v.formatReason])}${v.duration?tag(nf(v.duration)+f(" ثانیه"," sec")):""}${tag(levels[v.level])}</div>
    </div></div>
   ${!v.own?`<div class="tdPair">${select("tdFormat",f("اصلاح قالب","Correct format"),formats,a.format||"auto")}
    ${text("tdSeconds",f("مدت در صورت اطلاع، به ثانیه","Known duration in seconds"),a.duration||"","number")}</div>
    ${note(f("هشتگ شورت یا مدت کوتاه، قالب را قطعی نمی‌کند. موارد تأییدنشده جدا می‌مانند.","A hashtag or short runtime cannot verify Shorts. Unverified results stay separate."))}`:""}
   <div class="tdTopics"><div><small>${f("موضوع اصلی","Primary topics")}</small><div class="tdCluster">${v.primary.map(t=>tag(t,"tdMint")).join("")||"—"}</div></div>
    <div><small>${f("اشاره‌های فرعی","Other mentions")}</small><div class="tdCluster">${v.secondary.map(t=>tag(t)).join("")||"—"}</div></div></div>
   <p>${f("فقط متن‌هایی رو وارد کن که مجاز به استفاده از اون‌ها هستی. فایل از همین دستگاه خوانده می‌شه. برای حذف متن، فیلد رو خالی کن و ذخیره بزن.","Use authorized local text only. Files are read on this device. Clear a field and save to remove its text.")}</p>
   <div class="tdPair">${field("tdDesc",f("توضیحات ویدیو","Video description"),a.description)}
    ${field("tdSub",f("متن گفتار یا زیرنویس","Transcript or captions"),a.transcript)}</div>
   ${field("tdComments",f("نظرهای این ویدیو، هر نظر در یک خط","Comments for this video, one per line"),a.comments,4)}
   <div class="tdBar">${act("tdSaveSource","tick",f("ذخیره و تحلیل محلی","Save & analyse locally"),"primary")}
    ${act("tdAudience","chat",tabs.needs)}</div>`;
  if(incoming&&incoming.video===v.id){
   $("#tdComments").value=[a.comments,incoming.text].filter(Boolean).join("\n");
   editDirty=true;incoming=null;
   $("#tdComments").focus();
   toast(f("نظرها آمادهٔ بررسی‌اند. برای نگهداری، ذخیره بزن.","Review the comments, then save to keep them."))
  }
  for(const name of ["tdDesc","tdSub","tdComments"]){
   on(name+"File",async input=>{
    if(!input.files.length)return;
    const value=await file(name+"File");
    if(!el.isConnected)return;
    if(val(name)&&!confirm(f("متن فعلی این کادر جایگزین شود؟","Replace the current text in this field?")))return;
    $("#"+name).value=value;editDirty=true
   },"onchange")
  }
  el.addEventListener("input",()=>editDirty=true);
  el.addEventListener("change",()=>editDirty=true);
  on("tdAudience",()=>switchTab("needs"));
  on("tdSaveSource",()=>{
   const patch={op:"note",video:v.id,description:val("tdDesc"),transcript:val("tdSub"),comments:val("tdComments")};
   if(!v.own)Object.assign(patch,{format:val("tdFormat"),duration:val("tdSeconds")?Number(val("tdSeconds")):null});
   return refresh(patch,()=>{side="all";key="";toast(f("شواهد در این دستگاه ثبت شد","Saved on this device"))})
  });choices.mount()
 }
 function needs(body){
  const n=r.needs;
  body.innerHTML=`<section class="tdBox"><div class="tdLine">${hdr("chat",tabs.needs)}${act("tdAddComments","plus",f("افزودن نظرات","Add comments"),"primary")}</div>
    <div class="tdFactors">${Object.entries(kinds).slice(0,4).map(([k,t])=>`<div><span>${t}</span><b>${nf(n.types[k]||0)}</b></div>`).join("")}</div>
    ${note(n.total?nf(n.total)+" "+f("نظر قابل بررسی","usable comments")+" · "+nf(n.excluded)+" "+f("تکراری یا نامعتبر. هر نظر می‌تواند چند موضوع داشته باشد.","filtered or duplicated. One comment can cover multiple topics."):
     f("متن نظری ذخیره نشده. شمارندهٔ یوتیوب به‌تنهایی نیاز مخاطب را مشخص نمی‌کنه.","No comments saved. A public count alone cannot identify audience needs."))}
    ${n.topics.length?select("tdKind",f("نوع بازخورد","Feedback type"),{all:f("همه","All"),...kinds},"all"):""}
    <div id="tdRequests"></div></section>`;
  on("tdAddComments",()=>{side="all";switchTab("sources")});
  function display(kind){
   const list=n.topics.filter(x=>kind==="all"||x.kinds[kind]);
   $("#tdRequests").innerHTML=list.map((x,i)=>`<div class="tdRequest">
    <div class="tdLine"><h3 dir="auto">${esc(x.name)}</h3>${r.ideas.some(z=>z.key===x.key)?`<button data-ask="${i}">${f("دیدن پیشنهاد","See idea")}</button>`:""}</div>
    <div class="tdCluster">${tag(f("کانال من ","Own ")+nf(x.own),"tdMint")}${tag(f("رقبا ","Peers ")+nf(x.peer))}
     ${Object.entries(x.kinds).map(([k,count])=>tag(kinds[k]+" "+nf(count))).join("")}</div>
    ${x.examples.map(e=>`<blockquote dir="auto">${esc(e.text)}</blockquote>`).join("")}</div>`).join("")||empty(f("هنوز درخواست یا پرسش قابل‌نمایش نداریم.","No matching audience needs yet."));
   bind("ask",i=>{key=list[i].key;switchTab("picks")})
  }
  on("tdKind",el=>display(el.value),"onchange");display("all")
 }
 function track(body){
  const m=r.model;
  if(jump?.project)r.projects.sort((a,b)=>Number(b.id===jump.project)-Number(a.id===jump.project));
  const opts={none:f("هنوز متصل نشده","Not linked yet"),...Object.fromEntries(r.videos.filter(v=>v.own).map(v=>[v.id,v.title]))};
  body.innerHTML=`<section class="tdBox"><div class="tdLine">${hdr("history",tabs.track)}${act("tdReturnAccuracy","pulse",f("سنجش دقت","Accuracy"))}</div>
   <p>${tag(goals[goal],"tdMint")} ${f("تغییر وزن عملکرد رقبا","Peer weight adjustment")} <bdi>${nf(m.adjustment)}</bdi> · ${f("شواهد قوی‌تر","Stronger group")} ${nf(m.positive)} · ${f("گروه مقایسه","Comparison group")} ${nf(m.control)} ${m.hours?" · "+format(m.format)+" · "+nf(m.hours/24)+f(" روزه"," days"):""}</p>
   ${note(f("برای تغییر وزن به حداقل سه انتشار تازه در هر گروه، با قالب و بازهٔ یکسان و دادهٔ دقیق نیاز داریم. ویدیوهای قدیمی و داده‌های تقریبی فقط برای بررسی‌اند.","Weight changes require three new releases per group in the same format at the same exact checkpoint. Estimates and historical links are for review only."))}
   </section>
   ${r.projects.map((x,i)=>`<article class="tdBox tdProject">
    <div class="tdLine">${tag(goals[x.goal],"tdMint")}<small>${stampLocal(x.created*1000)} · ${f("فرصت","Opportunity")} ${nf(x.opportunity)} · ${f("اطمینان","Confidence")} ${nf(x.certainty)}</small></div>
    <h2>${esc(x.title)}</h2>
    <div class="tdBar">${select("tdLink"+i,f("ویدیوی منتشرشدهٔ خودت","Your published upload"),opts,x.video||"none")}
     <button data-link="${i}">${f("ثبت اتصال","Save link")}</button></div>
    ${x.video&&!x.prospective?note(f("این اتصال برای بازبینی است. تاریخ انتشار تازه بعد از پیشنهاد تأیید نشده.","Review only. Publication after the recommendation is unverified.")):""}
    <p>${f("هدف بازدید، رسیدن به میانهٔ ویدیوهای هم‌قالب در زمان ثبت ایده است. برای اتصال قدیمی، تنها مقدار مشاهده‌شده نمایش داده می‌شود.","The view target is the saved median of comparable uploads. Historical links show observations only.")}</p>
    <div class="tdSteps">${x.checkpoints.map((c,j)=>`<div><small>${f(["۲۴ ساعت","۷ روز","۲۸ روز"],["24 hours","7 days","28 days"])[j]}</small>
      <strong>${c.views==null?"—":nf(c.views)+" "+f("بازدید","views")}</strong><span>${ratio(c.ratio)} ${c.ratio==null?"":c.ratio>=1?f("به هدف رسید","Met target"):f("زیر هدف","Below target")}</span>
      <small>${c.approximate?f("تقریبی در ساعت ","Approx. at hour ")+nf(c.seconds/3600):c.views==null?f("بدون داده","Missing"):f("دقیق","Exact")}${c.reference?" · "+f("مبنا ","Baseline ")+nf(c.reference.value):""}</small></div>`).join("")}</div>
    <details><summary>${f("بسته و زمان‌بندی محلی","Package & local dates")}</summary>
     <p>${esc(x.hook)}</p>${productionSlots(x.pack)}
     <div class="tdBar">${text("tdDate"+i,f("شروع بسته","Start date"),x.start||r.today,"date")}
      <button data-date="${i}">${actions.plan}</button>${x.start?`<button data-unplan="${i}">${f("خروج از تقویم","Unplan")}</button>`:""}</div></details>
    <div class="tdLine"><button data-draft="${i}">${actions.studio}</button><button class="tdRemove" data-remove="${i}">${f("حذف از پیگیری","Remove tracking")}</button></div>
   </article>`).join("")||empty(f("هنوز پیشنهادی برای پیگیری ثبت نکردی. از پیشنهاد امروز شروع کن.","No tracked ideas yet. Start with today’s picks."))}`;
  on("tdReturnAccuracy",()=>{dataCenter.next={owner,scope,window:period,goal,key,tab:"accuracy"};$("#nav9").click()});
  const change=(i,op,more)=>refresh({op,project:r.projects[i].id,...more},()=>toast(f("ذخیره شد","Saved")));
  bind("link",i=>{const video=val("tdLink"+i);return change(i,"link",{video:video==="none"?"":video})});
  bind("date",i=>{const start=val("tdDate"+i);if(start)return change(i,"schedule",{start})});
  bind("unplan",i=>change(i,"schedule",{start:null}));
  bind("draft",i=>{const x=r.projects[i];startDraft(x.name,x.outline.join("\n"),{title:x.title,hook:x.hook,thumb:x.cover[0]})});
  bind("remove",i=>{if(confirm(f("پیگیری و برنامهٔ محلی این ایده حذف شود؟","Remove this local plan and tracking entry?")))return change(i,"remove",{})})
 }
 await refresh()
}
