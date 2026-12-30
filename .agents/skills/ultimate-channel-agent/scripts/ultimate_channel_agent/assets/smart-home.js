"use strict";
// The overview reuses the dashboard response, the existing controls and local reads.
// No writes or online actions run on mount. A new render invalidates all pending reads.
window.smartHome=(()=>{
 function link(id,key,label,short,run){
  const el=document.createElement("button");
  el.type="button";el.id=id;el.className="route";
  el.title=label;el.setAttribute("aria-label",label);
  el.innerHTML=icon(key,20)+`<span class="fullNav">${esc(label)}</span><span class="smallNav">${esc(short)}</span>`;
  el.onclick=run;
  return el
 }
 function assistantLink(){
  const el=link("shAssistant","spark",f("دستیار هوشمند","AI assistant"),f("دستیار","Assistant"),()=>channelAssistant.open("ask"));
  el.setAttribute("aria-haspopup","dialog");
  return el
 }
 function rail(nav,items,section){
  section(f("میز کار","Workspace"),[0,8,11],nav,true);
  items[0].after(assistantLink());
  section(f("تولید محتوا","Create"),[1,2,4],nav);
  section(f("تحلیل و رشد","Analytics & growth"),[7,10,6,3],nav);
  section(f("مدیریت","Manage"),[9,5],nav);
  const all=link("shTools","more",f("همهٔ ابزارها","All tools"),"",()=>$("#quickOpen").click());
  const models=window.aiHub?link("shModels","database",f("مرکز هوش مصنوعی","AI Hub"),"",()=>window.aiHub.open(lang,true)):
   link("shModels","database",f("پردازش محلی","Local processing"),"",()=>channelAssistant.open("operations"));
  for(const el of [models,all])el.setAttribute("aria-haspopup","dialog");
  items[5].after(models,all)
 }
 const uploadId=id=>typeof id==="string"&&/^[\w-]{11}$/.test(id);
 const action=(id,label,cls="shLink",ic="next")=>`<button type="button" class="${cls}" id="${id}">${label}${icon(ic,16)}</button>`;
 const title=(i,t,button="")=>`<div class="shTitle"><h2>${icon(i,20)}${t}</h2>${button}</div>`;
 function uploads(root,r){
  const list=r.groups.all.items.filter(v=>v.format!=="post"&&uploadId(v.id));
  const selectOrder=`<select id="shOrder" aria-label="${f("ترتیب ویدیوها","Video order")}">${[
   ["published",f("جدیدترین","Latest")],["views",f("بیشترین بازدید","Most views")],
   ["gained",f("بیشترین جذب","Most gained")],["hours",f("بیشترین تماشا","Watch time")]
  ].filter(([k])=>list.some(v=>v[k]!=null)).map(([k,t])=>`<option value="${k}">${t}</option>`).join("")}</select>`;
  const ctr=list.some(v=>v.ctr!=null);
  root.innerHTML=title("play",f("عملکرد ویدیوها","Video performance"),list.length?selectOrder:"")+
   (list.length?`<div class="shRow shLabels"><span>${f("ویدیو","Video")}</span><span>${f("بازدید","Views")}</span><span>${f("جذب","Gained")}</span><span>${ctr?f("نرخ کلیک","CTR"):f("میانگین تماشا","Avg. viewed")}</span><span>${f("ساعت","Hours")}</span></div>
   <div id="shRows"></div>`:note(f("در این بازه ویدیویی با شناسهٔ قابل بررسی وجود ندارد.","No identifiable uploads in this report.")))+
   action("shAll",f("همهٔ محتوا","All content")+" · "+nf(r.groups.all.items.length));
  on("shAll",()=>{
   if(fmt!=="all")$("#filterall")?.click();
   const panel=$("#contentPanel"),table=panel.querySelector(".shFold");
   if(table)table.open=true;
   panel.scrollIntoView({block:"start"})
  });
  if(!list.length)return;
  const value=(v,k)=>k==="published"?(Date.parse(v[k])||0):(v[k]??-Infinity);
  function paint(){
   const key=$("#shOrder").value,rows=[...list].sort((a,b)=>value(b,key)-value(a,key)).slice(0,3);
   $("#shRows").innerHTML=rows.map(v=>`<button type="button" class="shRow shUpload" data-sh-video="${esc(v.id)}">
    <span class="shVideo">${videoThumbnail(v.id,v.format)}<span><bdi title="${esc(v.title)}">${esc(v.title)}</bdi><small>${format(v.format)}</small></span></span>
    <strong>${num(v.views)}</strong><span class="positive">${num(v.gained)}</span><span>${num(ctr?v.ctr:v.avg_pct,"%")}</span><span>${num(v.hours)}</span></button>`).join("");
   for(const el of root.querySelectorAll("[data-sh-video]"))el.onclick=()=>{
    performancePage.selected={slug,id:el.dataset.shVideo};
    navigateDesk({i:7}).catch(error)
   }
  }
  $("#shOrder").onchange=paint;paint()
 }
 function work(root,board,failed=false){
  const list=board?.cards?.filter(c=>c.queue?.active)||[];
  const item=list.sort(productionQueueOrder("priority"))[0];
  const draft=data.workspace&&editState().fields;
  const available=draft&&Object.values(draft).some(t=>typeof t==="string"&&t.trim());
  if(root.classList.contains("shLocal")&&!item&&!available&&!failed){
   root.remove();return
  }
  root.hidden=false;
  const name=item?.title||item?.topic||(available&&(draft.title||draft.topic||draft.hook))||
    (available?f("پیش‌نویس کارگاه","Studio draft"):f("شروع یک پروژه","Start a project"));
  const label=item?f("میز تولید","Production"):available?f("پیش‌نویس کارگاه","Studio draft"):f("پروژهٔ جدید","New project");
  const checks=item?[[f("عنوان","Title"),"title"],item.format==="post"?[f("متن","Copy"),"summary"]:[f("سناریو","Script"),"script"],[f("بازبینی","Review"),"reviewed"]]:
   [[f("موضوع","Topic"),"topic"],[f("یادداشت","Notes"),"notes"],[f("عنوان","Title"),"title"]];
  const stamp=item?.slot?.at?new Date(item.slot.at*1000).toLocaleString(dateLocale(),{timeZone:board.zone,month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"})+" · "+board.zone:
   item?f("بدون موعد","Unscheduled"):available&&data.workspace.at?stampLocal(data.workspace.at):"";
  const stage=item?({idea:f("ایده","Idea"),writing:f("در تولید","In production"),ready:f("آماده","Ready")})[item.stage]||label:
   available?f("آخرین ویرایش","Last edit"):f("پروژهٔ فعالی نیست","No active projects");
  const resume=item?f("ادامهٔ پروژه","Resume project"):available?f("ادامهٔ پیش‌نویس","Resume draft"):f("پروژهٔ جدید","New project");
  root.innerHTML=title("studio",f("در حال تولید","In production"),action("shResume",resume,"shContinue"))+
   `<div class="shCardName"><span>${icon(item?"studio":"pen",30)}</span><div><small>${label}</small><h3 dir="auto">${esc(name)}</h3></div></div>
   <div class="shStage"><span>${icon("calendar",16)} ${esc(stamp)}</span><b>${failed?f("صف در دسترس نیست","Queue unavailable"):stage}</b></div>`+
   (available||item?`<div class="shSteps">${checks.map(([t,k])=>{
    const yes=item?!item.queue.missing.includes(k):!!draft[k]?.trim();
    return `<span class="${yes?"shDone":""}">${icon(yes?"tick":"clock",14)}${t}</span>`
   }).join("")}</div>`:note(f("از یک موضوع یا ایدهٔ ذخیره‌شده شروع کن.","Start from a topic or a saved idea.")))+
   action("shDesk",f("میز تولید","Production"),"shWide");
  on("shDesk",()=>navigateDesk({i:11}));
  on("shResume",()=>navigateDesk(item?{i:11,tab:"board",task:"project",itemId:item.id}:available?{i:1}:{i:11,tab:"board",task:"new"}))
 }
 function ideaFallback(root){
  const daily=data.daily;
  // When there is no timed clip the same daily idea already occupies the feature card.
  // Keep the original evidence and draft action, and avoid showing the topic twice.
  const strip=root.closest(".shGrid")?.querySelector(".shDaily");
  if(strip){
   strip.classList.add("shWhy");
   const heading=strip.querySelector("h2");
   heading.innerHTML=`<span>${esc(heading.textContent)}</span><span>${f("دلیل انتخاب","Why this idea")}</span>`
  }
  root.innerHTML=`<div class="shKicker">${icon("spark",18)}${f("ایدهٔ امروز","Today's idea")}</div>
    <h2 dir="auto">${esc(daily?.topic||f("امروز چه بسازم؟","What should I make today?"))}</h2>
    <p>${daily?.evidence?f("مرتبط با ","Related to ")+esc(daily.evidence[0]):f("موضوع‌ها و پیشنهادهای همین کانال را بررسی کن.","Review topics and suggestions for this channel.")}</p>
    <div class="shActions">${action("shToday",f("بررسی پیشنهادها","See ideas"),"primary","bulb")}${action("shArchive",f("آرشیو درس‌ها","Archive"))}</div>`;
  on("shToday",()=>navigateDesk({i:8}));
  on("shArchive",()=>navigateDesk({i:11,tab:"board",task:"clip"}))
 }

 const seconds=t=>typeof t==="string"&&/^\d+:\d\d:\d\d([.,]\d+)?$/.test(t)?t.replace(",",".").split(":").reduce((n,x)=>60*n+Number(x),0):NaN;
 const time=t=>t.replace(/^00:/,"").replace(/[.,]\d+$/,"");
 async function clip(root,read,valid){
  const archive=await read("production_lookup",{topic:"",format:"long",video:""});
  if(!valid())return;
  // The archive already sorts by publication and supplies the suggested range.
  const v=archive.items.find(row=>row.timed&&uploadId(row.id)&&row.hits?.length);
  if(!v)return ideaFallback(root);
  const passage=await read("production_passage",{video:v.id,proof:v.proof,line:1,last:1});
  if(!valid())return;
  const from=seconds(passage.at),to=seconds(passage.nextStart),duration=Math.round(to-from);
  if(!Number.isFinite(duration)||duration<1||duration>90||!passage.lines.length)return ideaFallback(root);
  // Height is cue text length, not sampled audio or audience retention.
  const lengths=passage.lines.map(l=>Math.max(1,l.text.length)),peak=Math.max(...lengths);
  const bars=passage.lines.map((l,i)=>{
   const next=seconds(passage.lines[i+1]?.time||passage.nextStart);
   const length=Math.max(.1,next-seconds(l.time));
   return `<span style="flex:${length}">${Array.from(l.text.trim().split(/\s+/)).map(word=>`<i style="height:${Math.min(100,5+Math.min(8,word.length)*10+lengths[i]/peak*10)}%"></i>`).join("")}</span>`
  }).join("");
  const heading=f("از این "+nf(duration)+" ثانیه<br>یک شورت بساز",uiLocale.format("Try these @1 seconds@2as a Short",nf(duration),"<br>"));
  root.innerHTML=`<div class="shArt">${videoThumbnail(v.id,v.format)}</div>
   <div class="shKicker">${icon("spark",18)}${f("پیشنهاد برش از شروع درس","Clip from the lesson opening")}</div>
   <h2>${heading}</h2><p dir="auto" title="${esc(v.title)}">${esc(v.title)}</p>
   <button id="shRange" type="button" class="shRange" title="${f("زمان و تراکم واژه‌های زیرنویس","Subtitle timing and word density")}">
    <span class="shBars" dir="ltr" aria-hidden="true">${bars}</span>
    <span class="shTimes" dir="ltr"><b>${time(passage.at)}</b><small>${f("تراکم واژه‌های زیرنویس","Caption word density")}</small><b>${time(passage.nextStart)}</b></span>
   </button>
   <div class="shActions">${action("shCut",f("بررسی برش","Review clip"),"primary","cc")}${action("shReason",f("چرا این بخش؟","Why this clip?"))}</div>
   <div id="shWhy" hidden>${f("پیشنهاد از متن شروع این درس است. زمان پایان، شروع سطر بعدی است. قبل از برش، مرز جمله‌ها را بررسی کن.","Based on the lesson opening. The end marks the next cue. Verify the boundaries before cutting.")}
   <blockquote dir="auto">${esc(passage.lines[0].text)}</blockquote></div>`;
  const review=()=>{
   if(!valid())return;
   productionDesk.jump={owner:slug,channel:data.profile.channel_id,tab:"board",tour:"groupIntro",intro:v};
   return navigateDesk({i:11})
  };
  on("shCut",review);on("shRange",review);
  const why=$("#shReason");
  why.setAttribute("aria-controls","shWhy");why.setAttribute("aria-expanded","false");
  why.onclick=()=>{const info=$("#shWhy");info.hidden=!info.hidden;why.setAttribute("aria-expanded",String(!info.hidden))}
 }
 function mount(){
  const view=$("#view"),period=$("#periodPanel"),r=data.report;
  if(!data.build||data.rehearsal||deskMode!=="main")return;
  const owner=slug,cid=data.profile.channel_id,model=data;
  const valid=()=>section.isConnected&&page===0&&model===data&&owner===slug&&cid===data.profile.channel_id;
  // A local board belongs to the profile even before a report or YouTube ID exists.
  function loadWork(board){
   call("production",{},owner).then(b=>{if(valid())work(board,b)})
    .catch(()=>{if(valid())work(board,null,true)})
  }
  const read=(key,d={})=>call(key,{channel_id:cid,window:r.key,...d},owner);
  const goBoard=()=>navigateDesk({i:11,tab:"board",task:"new"});
  const section=document.createElement("section");section.className="shHome";
  if(!r||!period){
   const start=view.querySelector("#getData")?.closest(".card");
   if(!start)return;
   section.classList.add("shLocal","shPanel","shProject");
   section.setAttribute("aria-live","polite");
   section.hidden=true;
   start.before(section);
   loadWork(section);return
  }
  section.innerHTML=`<div class="shHeading"><h1>${f("نمای کلی کانال","Channel overview")}</h1></div>
    <div class="shGrid">
     <section class="shPanel shReport">${title("channel",f("عملکرد کانال","Channel performance"))}</section>
     <section class="shPanel shIdea" aria-live="polite">${note(f("در حال خواندن زیرنویس‌ها…","Reading local captions…"))}</section>
     <section class="shPanel shVideos"></section>
     <section class="shPanel shProject" aria-live="polite">${note(f("در حال خواندن پروژه‌ها…","Reading projects…"))}</section>
    </div>`;
  const report=section.querySelector(".shReport"),heading=section.querySelector(".shHeading");
  const head=period.querySelector(".periodLine"),tools=head.querySelector(".periodActions");
  heading.append(tools);head.remove();
  const analysis=tools.querySelector("#review,#ytAnalysis");
  if(analysis)report.querySelector(".shTitle").append(analysis);
  report.append(period.querySelector(".stats"));
  const trend=period.querySelector(".trend");
  if(trend){
   const charts=trend.parentElement;
   report.append(trend);
   if(!charts.children.length)charts.remove();
   else charts.classList.add("solo")
  }else{
   const ranks=$("#contentPanel .ranking");
   if(ranks){
    const summary=ranks.cloneNode(true);
    while(summary.children.length>3)summary.lastElementChild.remove();
    report.insertAdjacentHTML("beforeend",note(f("پربازدیدترین‌ها در بازهٔ انتخابی","Most viewed during the selected period")));
    report.append(summary)
   }else report.insertAdjacentHTML("beforeend",note(f("دادهٔ روزانه در این گزارش موجود نیست.","Daily data is unavailable for this report.")))
  }
  report.append(period.querySelector(".when"));
  period.prepend(section);view.prepend(period);
  // Keep the existing detailed comparison, traffic, export, connection and review panels.
  const extra=document.createElement("div");extra.className="shDetails stack";
  while(section.nextElementSibling)extra.append(section.nextElementSibling);
  const grid=section.querySelector(".shGrid"),daily=$("#useDaily")?.closest(".card");
  if(daily){
   daily.classList.add("shDaily");
   grid.querySelector(".shVideos").before(daily)
  }
  // Move the existing DOM nodes so filters, exports and form state keep their bindings.
  function fold(card){
   const heading=card?.querySelector(":scope > h2");
   if(!heading)return;
   const box=document.createElement("details"),summary=document.createElement("summary");
   box.className="shFold card";
   summary.append(...heading.childNodes);heading.remove();
   card.replaceWith(box);box.append(summary,...card.childNodes)
  }
  fold($("#contentPanel > .card:last-child"));
  const archive=$("#view > .archive");
  if(archive){
   const summary=document.createElement("summary"),box=document.createElement("details");
   summary.textContent=f("گزارش‌های ذخیره‌شده","Saved reports");box.className="shFold";
   archive.before(box);box.append(summary,archive)
  }
  const bar=$(".mainDesk");
  if(bar)extra.prepend(bar);
  const current=$("#currentPanel");if(current)extra.prepend(current);
  const status=$(".ytStatus");
  if(status){
   if(data.connection?.connected||status.querySelector(".banner"))period.before(status);
   else extra.append(status)
  }
  period.append(extra);
  const header=$(".channelBar");
  header.insertAdjacentHTML("beforeend",act("shNew","plus",f("پروژهٔ جدید","New project")));
  on("shNew",goBoard);
  uploads(section.querySelector(".shVideos"),r);
  const board=section.querySelector(".shProject"),idea=section.querySelector(".shIdea");
  loadWork(board);
  if(!cid||owner==="demo"){ideaFallback(idea);return}
  clip(idea,read,valid).catch(()=>{if(valid())ideaFallback(idea)})
 }
 return {mount,rail,assistantLink}
})();
