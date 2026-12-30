"use strict";

function pulseDesk({r,journal,body,goals,scopes,profile,connected,changeGoal,jump,next,update}){
 const z=r.pulse,c=z.schedule,rt=z.runtime,b=z.calibration,today=z.history.find(x=>x.date===z.today);
 const running=z.status==="running",inactive=z.status==="stale",recent=z.history[0];
 const days=[1,6,24,48,168,336,672],counts=z.counts,due=z.due;
 const duration=h=>h>=168?nf(h/24)+f(" روز","d"):nf(h)+f(" ساعت","h");
 const stamp=x=>x?stampLocal(x*1000):f("هنوز اجرا نشده","No check yet");
 const tag=(s,type="")=>`<span class="pcTag ${type}">${esc(s)}</span>`;
 const heading=(ic,label)=>`<h2>${icon(ic,19)}${label}</h2>`;
 const small=(text)=>`<small>${esc(text)}</small>`;
 const menu=(id,label,list,v)=>select(id,label,Object.fromEntries(list),String(v));
 const get=id=>body.querySelector("#"+id);
 const many=(id,fn)=>body.querySelectorAll("[data-"+id+"]").forEach(el=>el.onclick=()=>fn(el.dataset[id],el));
 const ready=z.alerts.filter(a=>!a.read),exact=counts.exact||0,near=counts.near||0,miss=counts.missing||0;
 const completed=exact+near,held=z.linked.filter(x=>x.result.state!=="skipped").length;
 const stat=(ic,label,value,caption,k,cls="")=>`<button class="pcStat ${cls}" data-jump="${k}"><span>${icon(ic,17)}${label}</span><b>${value}</b>${small(caption)}</button>`;
 const state=f({off:"پایش مستقل خاموش",stale:"پایش قطع شده",running:"پایش مستقل فعال"},{off:"Background off",stale:"Worker stopped",running:"Background on"});
 const gallery=r.checkpoints.filter(v=>z.releaseIds.includes(v.id));
 const uploads=gallery.slice(0,5);
 const bands=f({near:"نزدیک به موعد",exact:"دقیق",unknown:"نامشخص",pending:"در انتظار",missing:"ثبت نشده"},
  {near:"Nearby",exact:"Exact",unknown:"Unknown",pending:"Upcoming",missing:"Missed"});
 const timeline=x=>`<div class="pcLine"><span class="pcVideo">${videoThumbnail(x.id,r.archive.find(v=>v.id===x.id)?.format)}<bdi title="${esc(x.title)}">${esc(x.title)}</bdi></span>
  <div class="pcCells">${x.cells.map(v=>{const title=duration(v.hours)+" · "+bands[v.state]+(v.at?" · "+stamp(v.at):"");
   return `<button class="pcDot ${v.state}" data-cell="${x.id}-${v.hours}" title="${esc(title)}" aria-label="${esc(title)}">${v.views==null?(v.state==="pending"?"·":"–"):(v.approximate?"≈":"")+nf(v.views)}</button>`}).join("")}</div></div>`;
 const tally=`<section class="icCard pcTime" id="pcTime"><div class="pcRow">${heading("pulse",f("عملکرد پس از انتشار","Release timeline"))}
  <button class="pcLink" id="pcAll">${f("همهٔ ویدیوها","All uploads")} ${icon("next",14)}</button></div>
  <div class="pcLegend"><b>${f("انتشارهای ۲۹ روز اخیر","Last 29 days")}</b>${["exact","near","missing","pending"].map(k=>`<span class="${k}">${bands[k]} ${nf(counts[k]||0)}</span>`).join("")}</div>
  ${uploads.length?`<div class="pcLine pcAxis"><span>${f("ویدیوهای اخیر","Recent uploads")}</span><div class="pcCells">${days.map(x=>`<small>${duration(x)}</small>`).join("")}</div></div>
  ${uploads.map(timeline).join("")}<div id="pcDetail" role="status">${f("برای دیدن زمان و منبع، روی هر خانه بزن.","Select a cell for its source and time.")}</div>`:note(f("برای شروع، مشخصات انتشارهای عمومی را دریافت کن.","Read public upload details to start."))}</section>`;
 const blockDue=`<section class="icCard pcDue"><div class="pcRow">${heading("clock",due&&due.at<=Date.now()/1000?f("در انتظار ثبت","Due now"):f("موعد بعدی","Next milestone"))}${due?tag(duration(due.hours),"mint"):""}</div>
  ${due?`<div class="pcPoster">${videoThumbnail(due.video,"long")}<div><bdi>${esc(due.title)}</bdi>${small(stamp(due.at))}</div></div>
   <div class="pcTrack">${days.map(h=>`<div class="${h===due.hours?"pcCurrent":""} ${gallery.find(v=>v.id===due.video)?.cells.find(x=>x.hours===h)?.state||""}"><i></i><small>${duration(h)}</small></div>`).join("")}</div>`:note(f("موعد تازه‌ای برای ویدیوهای شناخته‌شده وجود ندارد.","No upcoming milestone for known uploads."))}
  ${note(running?f("بررسی بعدی انتشارها · ","Next release check · ")+stamp(rt.releasesNext):r.tracking?.enabled?f("پایش با داشبورد باز فعاله.","Tracking while the dashboard is open."):f("برای ثبت خودکار بازدیدها، پایش مستقل را روشن کن.","Start background tracking to capture public counts."))}
  ${act("pcSetup2",running?"tune":"clock",running?f("جزئیات اجرا و توقف","Run details and stop"):f("تنظیم پایش","Set up tracking"))}</section>`;
 const feedback=`<section class="icCard pcLearn" id="pcLearn"><div class="pcRow">${heading("network",f("یادگیری از انتشار","Learning from outcomes"))}${tag(b.ready?f("کالیبراسیون فعال","Calibrated"):f("در انتظار نمونه","Collecting evidence"),b.ready?"mint":"gold")}</div>
  <div class="pcGauge" style="--pct:${Math.round(100*z.hits/(z.graded||1))}%"><strong>${z.graded?nf(100*z.hits/z.graded,0)+f("٪","%"):"—"}</strong></div>
  <b>${z.graded?nf(z.hits)+f(" پیش‌بینی درست از "," correct out of ")+nf(z.graded):f("هنوز دقت قابل سنجش نیست","Accuracy pending")}</b>
  ${note(f("فقط ویدیوهای تأییدشده با نتیجهٔ قابل مقایسه وارد سنجش می‌شوند.","Only confirmed uploads with comparable results count."))}
  ${[[f("پیش‌بینی بالاتر از میانه","Predicted above median"),b.high],[f("در حد میانه یا کمتر","At or below median"),b.low]].map(([label,n])=>`<div class="pcRow"><small>${label}</small><bdi>${nf(n)} / ${nf(3)}</bdi></div>
   <div class="pcMeter"><i style="width:${Math.min(100,n*100/3)}%"></i></div>`).join("")}
  <div class="pcRow">${small(f("اصلاح امتیاز پیشنهادهای بعدی","Offset for future scores"))}<bdi>${b.delta>0?"+":""}${nf(b.delta)}</bdi></div>
  <details><summary>${f("شرط ارزیابی و نحوهٔ اصلاح","Evidence and scoring rules")}</summary>${note(f("برای هدف بازدید، عدد دقیق ۲۴ ساعت و سه نمونهٔ قبلی هم‌قالب لازم است. برای جذب مشترک، حداقل ۱۰۰ بازدید و سه ویدیوی مشابه در گزارش ۷ تا ۲۸ روز پس از انتشار لازم است. سه نتیجه در هر گروه، اصلاح حداکثر ۵ امتیاز را فعال می‌کند. این اصلاح برای همین هدف و گروه رقباست و رتبه‌های گذشته تغییر نمی‌کنند.","Reach needs an exact first day with three prior controls. Subscriber yield needs 100 views and three comparable uploads in a matching window at 7–28 days. Three graded uploads on each side permit up to five points of correction for this goal and scope. Old picks stay frozen."))}</details>
  </section>`;
 body.innerHTML=`<section class="pc">
  <header class="pcHero"><div><div class="pcState">${heading("layers",f("دفتر یادگیری","Learning journal"))}${tag(state[z.status],running?"mint":inactive?"red":"neutral")}</div>
  ${small(f("آخرین آمار عمومی · ","Public data · ")+stamp(z.publicAt)+" · "+displayZone())}</div>
  <div class="pcActions">${act("pcSetup","tune",f("زمان‌بندی","Schedule"))}${act("pcRefresh","refresh",f("بررسی اکنون","Check now"),"primary")}</div>
  </header>
  <div class="pcPanel icCard" id="pcPanel" hidden></div>
  ${z.alerts.some(a=>a.kind==="error"&&!a.read)?`<button class="pcWarning" data-jump="pcAlerts">${icon("bell",16)}${f("بخشی از بررسی اخیر کامل نشد. جزئیات هشدارها","The last check was incomplete. View alerts")}</button>`:""}
  <div class="pcStats">
  ${stat("bulb",f("پیشنهادهای امروز","Today’s picks"),nf(today?.picks.length||0),goals[r.goal],"pcBook")}
  ${stat("layers",f("آمادهٔ تطبیق","Ready to match"),nf(z.pending.length),nf(z.new)+f(" انتشار تازه · "," new · ")+nf(held)+f(" متصل"," linked"),"pcMatches","blue")}
  ${stat("pulse",f("موعدهای ثبت‌شده","Samples captured"),`<bdi>${nf(completed)} <em>/ ${nf(completed+miss)}</em></bdi>`,nf(exact)+f(" دقیق · "," exact · ")+nf(near)+f(" تقریبی"," nearby"),"pcTime","violet")}
  ${stat("bell",f("هشدارهای تازه","Unread alerts"),nf(ready.length),nf(ready.filter(t=>["surge","drop"].includes(t.kind)).length)+f(" تغییر عملکرد"," performance flags"),"pcAlerts","gold")}
  </div>
  <div class="pcGrid">${tally}${blockDue}</div>
  <div class="pcGrid"><section id="pcBook" class="icCard"><div class="pcRow">${heading("history",f("سابقهٔ پیشنهادها","Daily history"))}
    ${select("pcGoal",f("هدف","Goal"),goals,r.goal)}</div>
    <div class="pcRow"><div class="pcDate">${z.history.length?menu("pcDate",f("تاریخ ثبت","Record date"),z.history.map(x=>[x.date,x.date]),recent.date):""}</div>
    ${today?tag(f("امروز ثبت شد","Saved today"),"mint"):act("pcCapture","plus",f("ثبت پیشنهادهای امروز","Save today’s picks"),"primary")}</div>
    <div id="pcIdeas"></div>
  </section>${feedback}</div>
  <section id="pcMatches" class="icCard"><div class="pcRow">${heading("network",f("اتصال ویدیوها","Match uploads"))}${tag(nf(z.pending.length)+f(" در انتظار بررسی"," pending review"))}</div>
    ${note(f("فقط ویدیوهای عمومی تازه تا ۲۸ روز پس از ثبت پیشنهاد نشان داده می‌شوند. انتخاب خودکار تا تأیید تو در امتیاز اثر ندارد.","Only new public videos within 28 days of a snapshot qualify. A suggested match has no scoring effect until confirmed."))}
    ${!z.pending.length&&!z.linked.length?`<div class="pcEmpty">${icon("layers",22)}${f("وقتی ویدیوی تازه شناسایی شود، عنوان و پیشنهاد مرتبط را اینجا مقایسه می‌کنی.","New uploads will appear here alongside suggested matches.")}</div>`:""}
    <div id="pcInbox"></div>${act("pcGrade","pulse",f("محاسبه با داده‌های محلی","Recheck local results"))}
  </section>
  <section id="pcAlerts" class="icCard"><div class="pcRow">${heading("bell",f("هشدارهای محلی","Local alerts"))}<div class="pcTabs">${Object.entries(f({all:"تازه",events:"عملکرد",missing:"دادهٔ ناقص",read:"خوانده‌شده"},{all:"Unread",events:"Performance",missing:"Gaps",read:"Read"})).map(([k,s])=>`<button data-alerts="${k}">${s}</button>`).join("")}</div></div>
   ${note(f("حداقل ۳ ویدیوی قدیمی‌تر با قالب، موعد و نوع ثبت یکسان لازم است. دو برابر میانه یا بیشتر، و نصف میانه یا کمتر علامت‌گذاری می‌شود.","Flags show ≥2× or ≤0.5× the median of at least three earlier uploads with the same format, milestone and sample type."))}
   <div id="pcFeed"></div>
  </section></section>`;
 const scroll=el=>el.scrollIntoView({block:"start"});
 many("jump",id=>{if(id==="pcAlerts")feed("all");scroll(get(id))});
 on("pcAll",()=>next("track"));
 many("cell",(id,el)=>{
  const v=gallery.find(x=>x.id===id.slice(0,11)),cell=v.cells.find(x=>x.hours===Number(id.slice(12)));
  body.querySelectorAll(".pcDot").forEach(a=>a.setAttribute("aria-pressed",a===el));
  get("pcDetail").textContent=[v.title,duration(cell.hours),bands[cell.state],({studio:"YouTube Studio",api:"YouTube API",hub:f("شمارندهٔ عمومی","Public counter")})[cell.source]||cell.source,
      cell.at?stamp(cell.at):v.published?f("موعد ","Due ")+stamp(v.published+cell.hours*3600):"",cell.views==null?"":nf(cell.views)+f(" بازدید"," views")].filter(Boolean).join(" · ")
 });
 on("pcGoal",el=>changeGoal(el.value),"onchange");
 on("pcCapture",()=>update("capture",{},f("پیشنهادهای امروز ذخیره شد.","Today’s picks saved.")));
 if(get("pcCapture")){
  get("pcCapture").disabled=!z.hasIdeas;
  if(!z.hasIdeas&&recent)get("pcCapture").after(document.createTextNode(f("برای ثبت امروز پیشنهاد تازه‌ای در دسترس نیست.","No ideas available for today.")))
 }
 on("pcGrade",()=>update("regrade",{},f("ارزیابی محلی انجام شد.","Local outcomes checked.")));
 function picks(day){
  if(!day){get("pcIdeas").innerHTML=note(z.hasIdeas?f("برای مقایسهٔ آینده اولین فهرست را ثبت کن.","Save the first list to compare future results."):f("گزارش و پیشنهاد کافی موجود نیست.","A report with recommendations is needed."));return}
  get("pcIdeas").innerHTML=`<div class="pcRow pcMeta">${small(stamp(day.at)+" · "+(day.origin==="daily"?f("خودکار","Automatic"):f("دستی","Manual")))}<bdi>${esc(day.window.split("_").slice(0,2).join(" → "))}</bdi></div>
   ${day.picks.map((x,i)=>`<details class="pcPick"><summary><i>${nf(i+1)}</i><b>${esc(x.name)}</b><span>${f("امتیاز ","Score ")}${nf(x.opportunity)}</span>${icon("down",15)}</summary>
    <p>${esc(x.title)}</p>${small(f("اطمینان از شواهد ","Evidence strength ")+nf(x.certainty)+f(" از ۱۰۰ · "," / 100 · ")+(x.opportunity>=60?f("بالاتر از میانه","Above median"):f("در حد میانه یا کمتر","At or below median")))}
    ${r.checks.some(a=>a.key===x.key)?`<button class="pcLink" data-idea="${i}">${f("طرح تولید فعلی","Current brief")} ${icon("next",14)}</button>`:""}</details>`).join("")}`;
  many("idea",n=>jump(day.picks[n].key))
 }
 picks(recent);on("pcDate",el=>picks(z.history.find(x=>x.date===el.value)),"onchange");
 const resultLabel=f({unavailable:"در دسترس نیست",exact:"نیاز به بازدید دقیق ۲۴ ساعت",period:"دورهٔ کوتاه",format:"قالب نامعلوم",awaiting:"منتظر نمونهٔ کافی",baseline:"مرجع کافی نیست",skipped:"کنار گذاشته شد"},
 {unavailable:"Unavailable",exact:"Exact first day needed",period:"Window too short",format:"Unknown format",awaiting:"Waiting for data",baseline:"Insufficient baseline",skipped:"Skipped"});
 const rows=[...z.pending,...z.linked];
 get("pcInbox").innerHTML=rows.map(({video:v,matches:m,result:t,name,date},i)=>{
  const hit=t?.state==="graded",best=m[0],proposed=best?.score>=65;
  const labels=[["",f("انتخاب دستی","Choose a match")],...m.map(a=>[a.id,a.date+" · "+a.name])];
  return `<article class="pcChoice"><div class="pcRow"><span class="pcVideo">${videoThumbnail(v.id,v.format)}<bdi>${esc(v.title)}</bdi></span>
   ${tag(t?(hit?(t.hit?f("درست","Hit"):f("خطا","Miss")):resultLabel[t.state]||t.state):proposed?f("تطبیق پیشنهادی","Suggested match"):f("نیاز به انتخاب","Choose manually"),hit?(t.hit?"mint":"red"):"")}</div>
   ${name?note(date+" · "+name):""}
   ${hit?note(nf(t.ratio)+"× "+f("میانهٔ گروه مقایسه","matched median")+" · "+t.parts.map(p=>p.key+" · "+nf(p.n)+f(" مرجع"," controls")).join(" / ")):""}
   ${!t&&proposed?note(f("شباهت ","Match score ")+nf(best.score)+f(" از ۱۰۰ · "," / 100 · ")+({title:f("عنوان","Title"),topic:f("موضوع عنوان","Title topic"),lesson:f("شاهد در متن","Transcript"),similar:f("عنوان مشابه","Similar title")})[best.reason]):""}
   <div class="pcActions">${!t&&m.length?menu("pcPick"+i,f("پیشنهاد مرتبط","Related forecast"),labels,proposed?best.id:"")+act("pcLink"+i,"tick",f("تأیید تطبیق","Confirm match"),"primary"):""}
   ${t?act("pcUndo"+i,"pen",f("برگشت و اصلاح","Undo and correct")):act("pcSkip"+i,"x",f("بی‌ارتباط","Skip"))}</div></article>`
 }).join("");
 rows.forEach(({video:v},i)=>{
  on("pcLink"+i,()=>{const pick=val("pcPick"+i);if(!pick)throw Error(f("یک پیشنهاد انتخاب کن.","Select a pick."));return update("link",{video:v.id,pick},f("ارتباط ثبت شد.","Match saved."))});
  on("pcSkip"+i,()=>update("skip",{video:v.id},f("ویدیو کنار گذاشته شد.","Video skipped.")));
  on("pcUndo"+i,()=>update("unlink",{video:v.id},f("برای بررسی دوباره آماده شد.","Ready for review.")))
 });
 const kinds=f({surge:"رشد بازدید",drop:"افت بازدید",missing:"ثبت ناقص",error:"مشکل دریافت",stale:"پایش قطع شده"},
  {surge:"Surge",drop:"Drop",missing:"Gaps",error:"Read failed",stale:"Worker stopped"});
 const errors=f({offline:"اینترنت در دسترس نیست. تلاش مجدد خودکار است.",quota:"سهمیه کافی نیست",account:"اتصال دوباره لازم است",connection:"اتصال برقرار نشد",insufficient:"پیشنهاد کافی نیست",local:"تحلیل محلی کامل نشد"},
  {offline:"Offline. Automatic retry pending.",quota:"Quota unavailable",account:"Reconnect the channel",connection:"Connection failed",insufficient:"Insufficient ideas",local:"Local analysis failed"});
 const stages=f({analytics:"گزارش تحلیلی",releases:"ویدیوهای عمومی",local:"تحلیل محلی"},{analytics:"Analytics",releases:"Public uploads",local:"Local analysis"});
 function feed(key,limit=5){
  journal.filter=key;journal.limit=limit;
  const list=z.alerts.filter(a=>key==="read"?a.read:key==="all"?!a.read:key==="events"?["surge","drop"].includes(a.kind):a.kind==="missing");
  body.querySelectorAll("[data-alerts]").forEach(el=>el.setAttribute("aria-pressed",el.dataset.alerts===key));
  get("pcFeed").innerHTML=list.length?list.slice(0,limit).map(a=>{
   const title=a.title||(a.kind==="error"?stages[a.stage]+" · "+errors[a.reason]:f("از زمان‌بندی، پایش را دوباره راه‌اندازی کن.","Restart monitoring in Schedule."));
   const detail=a.ratio!=null?[duration(a.hours),a.near?bands.near:bands.exact,nf(a.views)+f(" بازدید"," views"),nf(a.n)+f(" مرجع"," controls")].join(" · "):
    a.kind==="missing"?a.hours.map(duration).join("، "):"";
   return `<article class="pcAlert">${tag(kinds[a.kind]+(a.ratio!=null?" · "+nf(a.ratio)+"×":""),a.kind==="surge"?"mint":a.kind==="missing"?"gold":"red")}
    <div><bdi>${esc(title)}</bdi>${small([stamp(a.at),detail].filter(Boolean).join(" · "))}</div>
    ${a.read?tag(f("خوانده شد","Read")):`<button class="pcLink" data-ack="${a.id}">${icon("tick",16)}${f("خواندم","Mark read")}</button>`}</article>`
  }).join("")+(list.length>limit?act("pcMore","down",f("نمایش بیشتر","Show more")+" · "+nf(list.length-limit)):""):note(f("در این بخش هشداری نیست.","No alerts here."));
  on("pcMore",()=>feed(key,limit+8));
  many("ack",alert=>update("ack",{alert},f("هشدار خوانده شد.","Alert marked read.")))
 }
 many("alerts",key=>feed(key));feed(journal.filter,journal.limit);
 const hold=r.tracking?.enabled;
 const gap=x=>x?f("هر ","Every ")+duration(x):f("خاموش","Off");
 function panel(once){
  const el=get("pcPanel"),zones=[...new Set([profile.zone,c.zone,"Europe/Stockholm","UTC"].filter(Boolean))];
  const clock=h=>String(h).padStart(2,"0")+":00";
  const config=`<div class="pcFields">
   ${menu("pcMinutes",f("بررسی انتشارها","Public checks"),[15,30,60,180,360].map(x=>[x,x<60?nf(x)+f(" دقیقه"," min"):duration(x/60)]),c.minutes)}
   ${menu("pcAnalytics",f("آمار تحلیلی ۲۸ روزه","28-day analytics"),[0,6,12,24].map(x=>[x,gap(x)]),c.analytics)}
   ${menu("pcHour",f("ساعت ثبت روزانه","Daily record time"),Array.from({length:24},(_,i)=>[i,clock(i)]),c.hour)}
   ${menu("pcZone",f("منطقهٔ زمانی ثبت","Journal time zone"),zones.map(zone=>[zone,zone]),c.zone)}
   </div><label class="pcCheck"><input id="pcDaily" type="checkbox" ${c.daily?"checked":""}>${f("هر روز تا پنج پیشنهاد اول را با داده‌های محلی ثبت کن.","Save up to five daily picks using local data.")}</label>`;
  const saved=[goals[c.goal],scopes[c.scope],c.daily?clock(c.hour)+" · "+c.zone:f("ثبت روزانه خاموش","Daily journal off")].join(" · ");
  const edit=!once&&!running;
  el.innerHTML=`<div class="pcRow">${heading(once?"refresh":"tune",once?f("بررسی یک‌باره با یوتیوب","One-time YouTube check"):f("زمان‌بندی پایش","Monitoring schedule"))}
   ${act("pcClose","x",f("بستن","Close"))}</div>
   ${note(f("تنظیمات ذخیره‌شده · ","Saved schedule · ")+saved)}
   ${edit?(r.goal!==c.goal||r.scope!==c.scope?tag(f("با ذخیره تغییر می‌کند به ","Save to switch to ")+goals[r.goal]+" · "+scopes[r.scope],"mint"):"")+config:""}
   ${once?note(f("تا ۵۰ انتشار اخیر بررسی می‌شود. دریافت آمار تحلیلی ۲۸ روزه طبق تنظیمات ذخیره‌شده ","Read up to 50 recent uploads. Saved 28-day analytics setting · ")+gap(c.analytics)):
   note(f("ثبت محلی هنگام اجرای داشبورد یا پایشگر انجام می‌شود. پایش مستقل بعد از بستن داشبورد ادامه دارد. پس از راه‌اندازی مجدد رایانه باید آن را دوباره روشن کنی.","Daily records require the dashboard or worker. Background checks continue after closing the dashboard. Restart the worker after a reboot."))}
   ${running&&!once?note(f("فاصلهٔ بررسی (دقیقه) · ","Check interval (min) · ")+nf(c.minutes)+" · "+stages.analytics+" · "+gap(c.analytics)+" · "+f("آخرین فعالیت · ","Heartbeat · ")+stamp(rt.beat)):""}
   ${rt.releasesAttempt?note(stages.releases+" · "+stamp(rt.releasesAt)+" · "+stages.analytics+" · "+stamp(rt.analyticsAt)):""}
   ${!connected?note(f("برای دریافت آنلاین، ابتدا کانال را متصل کن.","Connect the channel before online checks.")):""}
   ${hold&&edit?note(f("پیش از شروع پایش مستقل، پایش قبلی را در «پس از انتشار» متوقف کن.","First stop dashboard tracking in Releases.")):""}
   <div class="pcRow">${small(f("یوتیوب فقط‌خواندنی · مصرف سهمیه با دریافت آنلاین · ذخیره روی این دستگاه","Read-only YouTube · Online reads use quota · Saved on this device"))}
    <div class="pcActions">${once?act("pcRead","refresh",f("دریافت از یوتیوب","Read from YouTube"),"primary"):running?act("pcStop","x",f("توقف پایش مستقل","Stop worker")):
     act("pcSave","tick",f("فقط ذخیرهٔ تنظیمات","Save settings only"))+act("pcStart","pulse",f("شروع پایش مستقل","Start worker"),"primary")}</div></div>`;
  el.hidden=false;choices.mount();
  const values=()=>({minutes:Number(val("pcMinutes")),analytics:Number(val("pcAnalytics")),hour:Number(val("pcHour")),zone:val("pcZone"),daily:get("pcDaily").checked});
  if(get("pcStart"))get("pcStart").disabled=!connected||!!hold;
  if(get("pcRead"))get("pcRead").disabled=!connected;
  on("pcClose",()=>{el.hidden=true;get(once?"pcRefresh":"pcSetup").focus()});
  on("pcRead",()=>update("refresh",{online:true},f("بررسی انجام شد.","Check finished.")));
  on("pcSave",()=>update("settings",values(),f("تنظیمات روی این دستگاه ذخیره شد.","Local settings saved.")));
  on("pcStart",()=>update("start",{...values(),online:true},f("پایش مستقل شروع شد. برای دیدن آخرین نتیجه از بازخوانی محلی استفاده کن.","Worker started. Reload locally for current results.")));
  on("pcStop",()=>update("stop",{},f("پایش مستقل متوقف شد.","Background tracking stopped.")));
  scroll(el)
 }
 on("pcSetup",()=>panel(false));on("pcSetup2",()=>panel(false));on("pcRefresh",()=>panel(true))
}
