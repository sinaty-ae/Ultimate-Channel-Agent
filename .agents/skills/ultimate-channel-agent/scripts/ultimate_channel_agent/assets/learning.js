"use strict";

function learningDesk({r,body,owner,channel,goals,alive,next,show,changeGoal,saved}){
 const l=r.learning,all=r.archive.filter(v=>v.active),video=id=>all.find(v=>v.id===id);
 const lesson=id=>l.lessons.find(t=>t.id===id),first=l.priority;
 const label=f({formats:"قالب ویدیوهای رقبا",text:"متن ویدیوهای من",comments:"بررسی نظرها به تفکیک ویدیو",metadata:"مشخصات عمومی"},
               {formats:"Peer formats",text:"My transcripts",comments:"Comment checks by video",metadata:"Public details"});
 const inputs=f({caption:"متن و زیرنویس",comments:"نظرهای عمومی",api:"دریافت از یوتیوب",short:"تب شورت‌ها",long:"تب ویدیوها",lesson:"فصل و قسمت",clear:"پاک‌کردن شواهد واردشده"},
                {caption:"Transcript",comments:"Public comments",api:"Read from YouTube",short:"Shorts tab",long:"Videos tab",lesson:"Season and episode",clear:"Clear imported evidence"});
 const stage=f({explained:"شواهد آموزش",title:"در عنوان",discussed:"در توضیحات",mention:"اشاره",mentioned:"اشاره یا عنوان",unseen:"شاهدی پیدا نشد"},
               {explained:"Teaching evidence",title:"Title",discussed:"Description",mention:"Mention",mentioned:"Mention or title",unseen:"No evidence"});
 const mark=(ic,t)=>`<h2>${icon(ic,19)}${esc(t)}</h2>`;
 const pair=(a,b)=>`<bdi>${nf(a)} / ${nf(b)}</bdi>`;
 const pill=(t,cls="")=>`<span class="icTag ${cls}">${esc(t)}</span>`;
 const bind=(name,fn)=>body.querySelectorAll("[data-"+name+"]").forEach(el=>el.onclick=()=>fn(el.dataset[name],el));
 const time=t=>[...(t>=3600?[Math.floor(t/3600)]:[]),Math.floor(t/60)%60,Math.floor(t%60)].map(n=>nf(n).padStart(2,f("۰","0"))).join(":");
 const srcLink=(id,t,key)=>`<button class="lhText" data-topic="${esc(key)}" data-lesson="${esc(id)}">${esc(t)} ${icon("next",14)}</button>`;
 const count=l.requests.filter(t=>t.own).length;
 const ownRequests=l.requests.filter(t=>t.own).slice(0,3);
 const maps=[...l.seasons];
 if(maps.some(s=>s.number))maps.unshift({number:0,ids:l.lessons.map(v=>v.id),texts:l.lessons.filter(v=>v.lines).length,missing:[],duplicates:[],checks:[]});
 let season=maps.length-1,active="";
 const cards=["formats","text","comments","metadata"].map((k,i)=>{
  const m=l.progress[k],pct=m.total?Math.round(m.done*100/m.total):0;
  const before=m.before==null?"—":nf(m.before);
  const change=m.before==null?f("بدون سابقهٔ مشابه","No matching history"):m.done===m.before?f("بدون تغییر","Unchanged"):f("قبلی ","Before ")+before;
  return `<button class="lhMeter lhC${i}" data-metric="${k}">
   <span>${icon(["play","cc","chat","shield"][i],17)}${label[k]}</span>
   <div><strong>${m.total?pair(m.done,m.total):"—"}</strong><small>${change}</small></div>
   <i><b style="width:${pct}%"></b></i>
  </button>`
 }).join("");
 const seasonTitle=n=>n?f("فصل ","Season ")+nf(n):f("همه","All videos");
 const topicList=(v,key)=>[...v.topics].sort((a,b)=>Number(b.key===key)-Number(a.key===key)).map(t=>`<div class="lhPoint${t.key===key?" lhMatched":""}"><div>${pill(stage[t.level],t.level==="explained"?"ok":"")}<b>${esc(t.name)}</b>
   ${t.at==null?"":l.public.includes(v.id)?`<a class="lhAt" href="https://www.youtube.com/watch?v=${esc(v.id)}&amp;t=${Math.floor(t.at)}s" rel="noopener noreferrer" target="_blank" title="${f("مشاهدهٔ این بخش در یوتیوب","Open this part on YouTube")}"><bdi dir="ltr">${time(t.at)}</bdi> ↗</a>`:`<bdi dir="ltr">${time(t.at)}</bdi>`}<small>${nf(t.count)} ${f("بخش","segments")}</small></div>
   ${t.quote?`<p dir="auto">${esc(t.quote)}</p>`:""}</div>`).join("");
 const apiReady=r.access!=="missing";
 body.innerHTML=`<section class="lh">
 <div class="lhHeader"><div><h2>${f("سلامت داده‌ها","Data health")}</h2><p>${f("پوشش شواهد در مقایسه با اولین بررسی همین فهرست","Coverage compared with the first check of this same set")}</p></div>
  <div>${act("lhRead","chat",f("آزمون نظرات","Test comments"))}${act("lhAdd","plus",f("افزودن شواهد","Add evidence"),"primary")}</div>
 </div>
 <div id="lhEdit" hidden class="icCard"></div>
 <div class="lhMeters">${cards}</div>
 <div class="lhLayout">
 <section class="icCard lhCourse">
  <header>${mark("grid",f("نقشهٔ آموزش","Course map"))}
   <div class="lhTabs">${maps.map((s,i)=>`<button data-season="${i}">${seasonTitle(s.number)}</button>`).join("")}</div></header>
  <div id="lhMap"></div>
 </section>
 <div class="lhStack">
 <section class="icCard lhVoice"><header>${mark("chat",f("درخواست‌های مخاطبان","Viewer needs"))}${pill(nf(count)+" "+f("موضوع","topics"),"ok")}</header>
  ${ownRequests.map(t=>{const x=t.examples.find(e=>e.own&&e.kind!=="interest")||t.examples.find(e=>e.own),y=lesson(t.related);
   return `<article>${t.known?`<h3>${esc(t.name)}</h3>`:""}<p dir="auto">${esc(x?.text||t.name)}</p>
    ${y?srcLink(y.id,f("درس مرتبط","Related lesson")+" · "+(y.season?seasonTitle(y.season)+" / "+nf(y.episode):y.title.slice(0,40)),t.key):pill(f("برای بررسی","Review"),"warn")}</article>`}).join("")||note(f("درخواستی از کانال خودت ثبت نشده.","No requests from your channel yet."))}
  <button class="lhText" id="lhNeeds">${f("بررسی همهٔ نظرها","Review all comments")} ${icon("next",15)}</button>
 </section>
 <section class="icCard lhNext"><header>${mark("compass",f("قدم بعدی","Next step"))}</header>
 <div id="lhNext"></div></section>
 </div></div>
 <section class="icCard lhAdvice"><header>${mark("pulse",f("چطور اطمینان پیشنهادها رو بیشتر کنیم؟","How to strengthen each recommendation"))}${select("lhGoal",f("هدف","Goal"),goals,r.goal)}</header>
 ${l.suggestions.map((v,i)=>`<details class="lhSuggest" ${i?"":"open"}><summary><span>${nf(i+1)}. ${esc(v.name)}</span><small>${f("اطمینان","Confidence")} ${pair(v.certainty,100)}</small>${icon("down",15)}</summary>
  <div class="lhTasks">${v.actions.map((a,j)=>`<button data-task="${i}-${j}">${esc(taskName(a.kind))} ${icon("next",14)}</button>`).join("")}</div>
  <small>${nf(v.channels)} ${f("کانال مرتبط","peer channels")} · ${nf(v.verified)} ${f("ویدیوی قابل مقایسه با قالب تأییدشده","comparable videos with confirmed format")}</small>
 </details>`).join("")||note(f("هنوز پیشنهادی برای این گروه نداریم.","No ideas in this group yet."))}
 </section>
 <details class="icCard lhHelp"><summary>${f("روش محاسبه و سابقهٔ تغییرات","Method and recent changes")}</summary>
 ${note(f("هر شاخص مستقل است. پوشش نظرها تعداد ویدیوهای بررسی‌شده از میان ویدیوهای عمومی خودت با نظر ثبت‌شده است. ممکن است فقط بخشی از نظرها خوانده شده باشند. منبع ویدیوهای رقبا با تب کانال، مدت یا تأیید دستی بررسی می‌شود.","Each measure stands alone. Comment coverage counts your public videos with comments checked, including partial reads. Peer formats use channel tabs, duration or manual review."))}
 ${note(f("بررسی موضوع‌ها بر پایهٔ متن و عنوان است. تکرار واژه‌ها و عنوان مرتبط نشانهٔ آموزش‌اند. زمان کنار هر شاهد اولین اشاره را نشان می‌دهد. تعداد فصل‌ها و درس‌ها از اطلاعات محلی می‌آید.","Coverage is inferred from titles and repeated transcript mentions. Times point to the first mention. Lessons and seasons come from local evidence."))}
 ${l.recent.map(h=>`<p>${inputs[h.kind]} · ${nf(h.count)} · ${stampLocal(h.at*1000)}</p>`).join("")}</details>
 </section>`;
 function taskName(k){
  return f({format:"تأیید قالب رقیب",caption:"افزودن متن مرتبط",comments:"خواندن نظرهای مخاطبان",peer:"بررسی منابع بیشتر",cohort:"بررسی نمونه‌های هم‌قالب",inspect:"بازبینی شاهد متنی",forecast:"آزمون با انتشار تازه"},
   {format:"Verify format",caption:"Add transcript",comments:"Read comments",peer:"Check more sources",cohort:"Review comparable videos",inspect:"Inspect textual evidence",forecast:"Test a new release"})[k]
 }
 function map(){
  const s=maps[season],list=s.ids.map(lesson).filter(Boolean);
  body.querySelectorAll("[data-season]").forEach(b=>b.setAttribute("aria-pressed",Number(b.dataset.season)===season));
  const groups=["explained","mentioned","unseen"].map(k=>[k,s.checks.filter(t=>t.status===k)]);
  $("#lhMap").innerHTML=`<div class="lhInfo">${nf(list.length)} ${f("ویدیو","videos")} · ${nf(s.texts)} ${f("با متن قابل تحلیل","with transcripts")}</div>
   ${s.missing.length?note(f("شماره‌های پیدا نشده در فهرست محلی ","Missing local episodes ")+s.missing.map(n=>nf(n)).join("، ")):""}
   ${s.duplicates.length?note(f("شماره‌های تکراری ","Duplicate episode numbers ")+s.duplicates.map(n=>nf(n)).join("، ")):""}
   <div class="lhVideos" tabindex="0" aria-label="${seasonTitle(s.number)}">${list.map(v=>`<button data-lesson="${v.id}" aria-pressed="${active===v.id}">
    ${videoThumbnail(v.id,v.format)}<span><small>${v.episode?f("قسمت ","Episode ")+nf(v.episode):format(v.format)} · ${v.lines?nf(v.lines)+f(" بخش متن"," segments"):f("بدون متن","No transcript")}</small><bdi>${esc(v.title)}</bdi></span>${icon("next",15)}</button>`).join("")}</div>
   <div id="lhProof" hidden></div>
   <div class="lhTopics" ${s.checks.length?"":"hidden"}><h3>${f("پوشش موضوع‌های پیشنهادی","Suggested topic coverage")}</h3>
   ${groups.map(([k,a],i)=>!a.length?"":`<div class="lhBand lhBand${i}"><strong>${stage[k]} · ${nf(a.length)}</strong><div>
    ${a.map(t=>t.evidence?`<button data-topic="${esc(t.key)}" data-lesson="${esc(t.evidence)}">${esc(t.name)} ${icon("next",12)}</button>`:t.elsewhere?`<button data-topic="${esc(t.key)}" data-lesson="${esc(t.elsewhere)}">${esc(t.name)} · ${f("درس دیگر","Other lesson")}</button>`:`<span>${esc(t.name)}</span>`).join("")}</div></div>`).join("")}
    <p>${f("این فهرست برای مرور فصل است. نبودن شاهد، به‌تنهایی به معنی تدریس‌نشدن نیست.","Suggested review list. Missing evidence alone cannot establish a gap.")}</p></div>`;
  bind("lesson",detail)
 }
 function detail(id,trigger){
  const v=lesson(id);if(!v)return;
  const which=maps.findLastIndex(s=>s.ids.includes(id));
  if(which>=0)season=which;
  active=id;map();
  $(".lhVideos [aria-pressed=true]")?.scrollIntoView({block:"nearest",behavior:"instant"});
  const panel=$("#lhProof");panel.hidden=false;
  panel.innerHTML=`<header><bdi>${esc(v.title)}</bdi>${act("lhCloseProof","x",f("بستن","Close"))}</header>
    <p>${v.mode?esc(v.mode.toUpperCase())+" · "+nf(v.lines)+f(" بخش"," segments"):f("متن ویدیو ثبت نشده","No transcript")} ${v.words?" · "+nf(v.words)+f(" واژه"," words"):""}</p>
    ${topicList(v,trigger?.dataset.topic)||note(f("شاهد موضوعی موجود نیست.","No topic match yet."))}
    <div class="lhTasks">${act("lhCap","cc",inputs.caption)}${act("lhLesson","pen",inputs.lesson)}${act("lhArchive","search",f("مشاهدهٔ منبع","Open source"))}</div>`;
  on("lhCloseProof",()=>{active="";map()});on("lhCap",()=>form("caption",id));on("lhLesson",()=>form("lesson",id));
  on("lhArchive",()=>show(id));panel.scrollIntoView({block:"start"})
 }
 function suggest(){
  const k=first.format?"format":first.comments?"comments":first.caption?"caption":first.metadata?"metadata":"forecast";
  const v=video(first[k]);
  $("#lhNext").innerHTML=`<p>${esc(k==="metadata"?f("تازه‌سازی مشخصات عمومی","Refresh public details"):taskName(k))}</p>
    ${v?`<div class="lhTarget">${videoThumbnail(v.id,v.format)}<bdi>${esc(v.title)}</bdi></div>`:""}
    ${act("lhNextBtn",k==="caption"?"cc":"next",f("شروع","Start"))}`;
  on("lhNextBtn",()=>go(k,v?.id))
 }
 function go(k,id,key){
  if(k==="caption"||k==="comments")form(k,id);
  else if(k==="format")form("short",id);
  else if(k==="inspect"||k==="cohort"&&id)show(id);
  else if(k==="forecast")next("accuracy",key);
  else if(k==="peer")next("checks");
  else next(k==="metadata"?"start":"archive")
 }
 bind("task",v=>{const [i,j]=v.split("-"),s=l.suggestions[i],a=s.actions[j];go(a.kind,a.video,s.key)});
 bind("metric",k=>{if(k==="formats"&&!first.format)next("archive");else go({formats:"format",text:"caption",comments:"comments",metadata:"metadata"}[k],({formats:first.format,text:first.caption,comments:first.comments})[k])});
 bind("season",n=>{season=Number(n);active="";map()});
 on("lhAdd",()=>form("caption",first.caption));
 on("lhRead",()=>form("api",first.comments));on("lhNeeds",()=>next("needs"));
 on("lhGoal",el=>changeGoal(el.value),"onchange");map();suggest();

 function form(kind,vid){
  const panel=$("#lhEdit");panel.hidden=false;choices.close(false);
  const tab=["short","long"].includes(kind),live=kind==="api";
  const list=all.filter(v=>kind==="clear"?l.files.includes(v.id):!v.unavailable&&
   (kind!=="lesson"||v.own)&&(!live||l.public.includes(v.id)));
  const byComments=[...list].sort((a,b)=>Number(b.own)-Number(a.own)||(b.commentCount||0)-(a.commentCount||0));
  const options=Object.fromEntries((live||kind==="comments"?byComments:list).map(v=>[v.id,v.channel+" · "+v.title]));
  const info=f({
   caption:"فایل SRT، VTT، خروجی متنی یوتیوب یا متن مجاز را وارد کن. زمان و شناسهٔ موجود در فایل بررسی می‌شوند.",
   comments:"فقط متن نظرهای عمومی را وارد کن. هر نظر در یک خط، بدون نام کاربری یا اطلاعات تماس. حداکثر ۱۰۰ نظر.",
   short:"فقط لینک واقعی شورت‌ها را از تب Shorts یک کانال کپی کن. هر لینک یا شناسه در یک خط.",
   long:"فقط لینک ویدیوهای تب Videos یک کانال را وارد کن. هر لینک یا شناسه در یک خط. لینک watch به‌تنهایی قالب را تأیید نمی‌کند.",
   lesson:"شماره‌های فصل و قسمت را برای همین ویدیوی کانالت ثبت کن.",
   api:"پس از پیش‌نمایش، یک درخواست فقط‌خواندنی برای حداکثر ۱۰۰ نظر اصلی ارسال می‌شود. بدون نام نویسنده یا پاسخ‌ها.",
   clear:"تمام شواهد واردشده از این بخش برای ویدیوی انتخابی حذف می‌شود. فایل اصلی، یادداشت‌های دستی و گزارش‌های کانال باقی می‌مانند."
  },{
   caption:"Use an authorized SRT, VTT, YouTube transcript or plain text. Timestamps and embedded video IDs are checked.",
   comments:"Up to 100 public comments, one per line. Omit usernames and contact details.",
   short:"Use actual links or IDs from one channel’s Shorts tab, one per line.",
   long:"Use links or IDs from one channel’s Videos tab, one per line. A watch link alone does not establish format.",
   lesson:"Set the season and episode number for your own upload.",
   api:"After preview, a single read fetches up to 100 top-level comments. No author names or replies.",
   clear:"Remove this video’s imported evidence from this page. Original files, manual notes and analytics remain."
  });
  const chosen=options[vid]?vid:Object.keys(options)[0]||"";
  const target=lesson(chosen);
  const lock=live&&!apiReady,blocked=!tab&&!list.length;
  panel.innerHTML=`<header>${mark("plus",f("ثبت شواهد","Record evidence"))}${act("lhClose","x",f("بستن","Close"))}</header>
    <div class="lhInputs">${select("lhKind",f("نوع ورودی","Input"),inputs,kind)}
    ${tab||blocked?"":select("lhVideo",f("ویدیوی هدف","Target video"),options,chosen)}</div>
    ${note(info[kind])}
    ${tab&&/^UC[\w-]{22}$/.test(video(vid)?.cid||"")?`<a class="lhText" rel="noreferrer noopener" target="_blank" href="https://www.youtube.com/channel/${video(vid).cid}/${kind==="short"?"shorts":"videos"}">${esc(video(vid).channel)} · ${inputs[kind]} ↗</a>`:""}
    ${blocked?note(f("برای این انتخاب ویدیویی در دسترس نیست.","No eligible videos for this input.")):""}
    ${lock?`<div class="lhLock">${note(f("کلید خواندن نظرها روی این دستگاه تنظیم نشده. می‌تونی بدون کلید متن نظرها رو وارد کنی.","No key configured on this device. You can also paste public comments."))}
      <div class="lhTasks">${act("lhSetup","shield",f("تنظیم دسترسی نظرات","Set up comments"))}${act("lhManual","pen",f("ورود دستی نظرات","Paste comments"))}</div></div>`:""}
    ${kind==="lesson"&&!blocked?`<div class="lhInputs"><label>${f("فصل","Season")}<input type="number" id="lhSeason" min="1" max="999" value="${target?.season||""}"></label>
     <label>${f("قسمت","Episode")}<input type="number" id="lhEpisode" min="1" max="999" value="${target?.episode||""}"></label></div>`:""}
    ${(kind==="caption"||kind==="comments"||tab)&&!blocked?`<textarea id="lhText" dir="auto" rows="4" maxlength="350000" aria-label="${inputs[kind]}" placeholder="${f("متن را اینجا قرار بده…","Paste text here…")}">${tab&&vid&&video(vid)?.format==="unknown"?esc(vid):""}</textarea>
    ${tab?`<label class="lhConsent"><input id="lhConfirm" type="checkbox">${f("شناسه‌ها را در همین تب کانال بررسی کرده‌ام.","I verified the IDs on this channel tab.")}</label>`:""}`:""}
    <div class="lhTasks">${kind==="caption"&&!blocked?`<input id="lhFile" type="file" accept=".srt,.vtt,.txt" hidden>${act("lhChoose","cc",f("انتخاب فایل","Choose file"))}<small id="lhName"></small>`:""}
    ${lock||blocked?"":act("lhPreview","eye",f("پیش‌نمایش","Preview"),"primary")}</div>
    <div id="lhResult" role="status" aria-live="polite"></div>`;
  const current=()=>result.isConnected&&alive()&&panel===document.getElementById("lhEdit")&&!panel.hidden&&$("#lhKind")?.value===kind;
  const pickedId=()=>$("#lhVideo")?.value||"";
  const result=$("#lhResult");
  const invalid=()=>{result.innerHTML=""};
  const err=e=>{if(current()){result.textContent=e.message;result.scrollIntoView({block:"nearest"})}};
  on("lhKind",el=>form(el.value,tab?vid:pickedId()),"onchange");
  on("lhClose",()=>{panel.hidden=true;panel.innerHTML=""});
  on("lhSetup",()=>{next("start");$("#axSetup")?.click()});
  on("lhManual",()=>form("comments",pickedId()));
  on("lhVideo",()=>{invalid();if(kind==="lesson")form(kind,pickedId())},"onchange");
  for(const id of ["lhText","lhConfirm","lhSeason","lhEpisode"])$("#"+id)?.addEventListener("input",invalid);
  on("lhChoose",()=>$("#lhFile").click());
  on("lhFile",async el=>{
    const file=el.files[0];if(!file)return;
    try{
      invalid();
      if(file.size>1400000||!/\.(srt|vtt|txt)$/i.test(file.name))throw Error(f("فایل معتبر انتخاب کن.","Select a supported file."));
      const t=new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer());
      if(!current()||file!==el.files[0])return;invalid();$("#lhText").value=t;$("#lhName").textContent=file.name
    }catch(e){err(e)}
  },"onchange");
  const build=()=>({channel_id:channel,goal:r.goal,scope:r.scope,window:r.window,revision:l.revision,kind,
    video:pickedId(),tabConfirmed:tab&&$("#lhConfirm").checked,text:$("#lhText")?.value||"",season:Number($("#lhSeason")?.value||0),episode:Number($("#lhEpisode")?.value||0)});
  on("lhPreview",async()=>{
    invalid();
    if(tab&&!$("#lhConfirm").checked){err(Error(f("اول تطبیق با تب کانال را تأیید کن.","Confirm the channel tab first.")));return}
    const data=build();
    try{
     result.textContent=f("در حال بررسی…","Checking…");
     const t=await call("learn_preview",data,owner);
     if(!current()||JSON.stringify(build())!==JSON.stringify(data))return;
     const review=[nf(t.matched)+f(" ویدیو"," videos")];
     if(t.words)review.push(nf(t.cues)+f(" بخش"," segments"),nf(t.words)+f(" واژه"," words"));
     if(kind==="comments")review.push(nf(t.comments)+f(" نظر پس از پالایش"," eligible comments"));
     if(t.replaced)review.push(nf(t.replaced)+f(" تغییر در دادهٔ قبلی"," existing records affected"));
     result.innerHTML=`<div class="lhReview"><b>${esc(review.join(" · "))}</b>
      ${note(t.titles.join(" · "))}${t.sample?note(t.sample):""}
      ${act("lhCommit",live?"download":kind==="clear"?"trash":"tick",live?f("خواندن نظرات از یوتیوب","Read from YouTube"):kind==="clear"?f("حذف شواهد این ویدیو","Clear this import"):f("ذخیره روی دستگاه","Save locally"),kind==="clear"?"":"primary")}</div>`;
     result.scrollIntoView({block:"nearest"});
     on("lhCommit",async()=>{
       if(!current()||JSON.stringify(data)!==JSON.stringify(build())||(tab&&!$("#lhConfirm").checked))return invalid();
       if(kind==="clear"&&!confirm(f("شواهد واردشدهٔ این ویدیو پاک شود؟","Clear imported evidence for this video?")))return;
       const root=body.closest("#view"),desk=body.closest(".ic");
       root.setAttribute("aria-busy","true");desk.inert=true;
       result.textContent=live?f("در حال خواندن نظرها…","Reading comments…"):f("در حال ذخیره…","Saving…");
       try{
        const res=await call("learn_save",{...data,key:t.key,online:live},owner);
        if(current())await saved(live?nf(res.received)+f(" دریافت شد، "," received, ")+nf(res.kept)+f(" نظر پذیرفته شد"," kept"):f("شواهد محلی به‌روز شد.","Local evidence updated."))
       }catch(e){err(e)}finally{if(desk.isConnected){desk.inert=false;root.removeAttribute("aria-busy")}}
     })
    }catch(e){err(e)}
  });
  choices.mount();panel.scrollIntoView({block:"start"})
 }
}
