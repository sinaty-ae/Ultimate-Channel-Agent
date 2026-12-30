"use strict";

productionDesk.leave=()=>true;
window.addEventListener("beforeunload",e=>{
 if(page===11&&productionDesk.unsaved?.()){e.preventDefault();e.returnValue=""}
});

function productionQueueOrder(order){
  const rank=c=>!c.queue.active?4:c.queue.overdue?0:c.queue.conflicts?1:c.slot?2:3;
  const byTime=(a,b)=>(a.slot?.at||Infinity)-(b.slot?.at||Infinity)||b.updated-a.updated;
  return order==="latest"?(a,b)=>b.updated-a.updated:order==="soon"?byTime:
   (a,b)=>rank(a)-rank(b)||byTime(a,b)
 }
async function productionDesk(receipt){
 const owner=slug,channel=data.profile.channel_id,root=$("#view");
 const session=Symbol();productionDesk.current=session;
 const live=()=>root.isConnected&&page===11&&owner===slug&&productionDesk.current===session;
 const jump=productionDesk.jump?.owner===owner?productionDesk.jump:{};
 productionDesk.jump=null;
 const tour=jump.channel===channel?jump.tour:null;
 const prior=jump.channel===channel?jump.monitorView:null;
 productionDesk.monitorView=()=>live()&&tab==="ledger"&&!log?.empty?{
  owner,channel,tab,monitorView:{span,periodChoice,mapOpen:!!$("#pdGrid")?.open,mapState,pointAt,chartMetric}
 }:null;
 const radarBrief=jump.channel===channel&&jump.back?.owner===owner&&jump.back.channel===channel?jump.brief:null;
 let evidenceFilter="all",previewFields,openArchive,openGroupPassage,restored,gapOpen=!!jump.gapFormat,gapFormat=jump.gapFormat||"long";
 let tab=jump.tab||"board",board,source,release,log,archives,detail,editMode=false;
 let filter="all",goal=jump.goal||"",scope=jump.scope||"direct",period=jump.window||"",selectedIdea=jump.key||"",search="",span=prior?.span??0,dirty=false,waiting=false,week=0;
 const names=f({board:"پروژه‌ها",ideas:"پیشنهادها",week:"تقویم پروژه‌ها",review:"ارزیابی ویدیو",ledger:"مقایسهٔ پایش‌ها",copies:"پشتیبان"},{board:"Projects",ideas:"Ideas",week:"Project calendar",review:"Outcomes",ledger:"Monitor runs",copies:"Backups"});
 const stages=f({idea:"ایده",writing:"در تولید",ready:"آماده",linked:"منتشرشده",archived:"بایگانی"},{idea:"Idea",writing:"In production",ready:"Ready",linked:"Linked",archived:"Archived"});
 const goals=f({subscribers:"جذب مشترک",views:"بازدید",watch:"زمان تماشا",course:"تکمیل دوره",balanced:"رشد متعادل"},{subscribers:"Subscribers",views:"Views",watch:"Watch time",course:"Course",balanced:"Balanced"});
 const scopes=f({direct:"رقبای مستقیم",watch:"زیر نظر",reference:"مرجع"},{direct:"Direct",watch:"Watchlist",reference:"Reference"});
 const n=v=>v==null?"—":nf(v),signed=v=>v==null?"—":(v>0?"+":"")+n(v);
 const fmtTime=(s,z=board.zone)=>s?new Date(s*1000).toLocaleString(f("fa-IR-u-ca-gregory","en-GB"),{timeZone:z,day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}):"—";
 const bdi=t=>`<bdi>${esc(t)}</bdi>`,tiny=t=>`<small>${esc(t)}</small>`,chip=(t,k="")=>`<span class="pdChip ${k}">${esc(t)}</span>`;
 const box=(s,cls="")=>`<section class="pdBox ${cls}">${s}</section>`;
 const bar=(a,b="")=>`<div class="pdLine">${a}${b}</div>`;
 const heading=(k,name,end="")=>bar(`<h2>${icon(k,18)}${esc(name)}</h2>`,end);
 const btn=(k,value,label,cls="",ic="")=>`<button type="button" class="${cls}" data-pd-${k}="${esc(value)}">${ic?icon(ic,16):""}${esc(label)}</button>`;
 const empty=s=>`<div class="pdEmpty">${icon("info",16)}${esc(s)}</div>`;
 const stats=(list)=>`<div class="pdStats">${list.map(([name,value,shade,ic])=>`<div class="${shade||""}">${bar(tiny(name),icon(ic||"trend",17))}<strong dir="auto">${esc(value)}</strong></div>`).join("")}</div>`;
 const upload=v=>`<span class="pdVid">${videoThumbnail(v.id,v.format||"long")}${bdi(v.title)}</span>`;
 const go=(k,label)=>btn("tab",k,label,"pdClear","next");
 const mount=()=>{choices.mount()};
 const formNames=f({topic:"موضوع",title:"عنوان اصلی",titleB:"عنوان جایگزین",thumb:"متن روی تصویر",thumbB:"متن تصویر جایگزین",hook:"جملهٔ شروع",script:"متن روایت",cta:"دعوت به قدم بعدی",description:"توضیحات ویدیو یا متن پست",chapters:"زمان و نام فصل‌ها",tags:"هشتگ‌ها",sources:"منابع و مثال‌ها",notes:"یادداشت تولید",captions:"زیرنویس بازبینی شد",reviewed:"محتوا را بازبینی کردم"},
 {topic:"Topic",title:"Main title",titleB:"Alternative title",thumb:"Cover text",thumbB:"Alternative cover",hook:"Opening line",script:"Narration",cta:"Call to action",description:"Description or post",chapters:"Chapters",tags:"Hashtags",sources:"Sources and examples",notes:"Production notes",captions:"Subtitles reviewed",reviewed:"Editorial review complete"});
 const api=(action,d={})=>call(action,{window:period,...d},owner);
 const update=(op,d={})=>api("production_update",{channel_id:channel,expected:board.revision,op,...d});
 productionDesk.unsaved=()=>live()&&dirty;
 productionDesk.leave=()=>!live()||(!waiting&&(!dirty||confirm(f("تغییرات ذخیره نشده‌اند. از این صفحه خارج می‌شوی؟","Discard unsaved edits?"))));
 const clean=()=>{dirty=false;editMode=false;restored=null;previewFields=null};
 const scroll=()=>root.querySelector("#pdContent")?.scrollIntoView({block:"start"});
 async function guard(fn){
  if(waiting||!live())return;
  waiting=true;root.setAttribute("aria-busy","true");$("#notice").textContent="";
  try{await fn()}catch(e){if(live())error(e)}finally{waiting=false;root.removeAttribute("aria-busy")}
 }
 function bind(key,fn){
  root.querySelectorAll("[data-pd-"+key+"]").forEach(el=>el.onclick=()=>guard(()=>fn(el.getAttribute("data-pd-"+key),el)))
 }
 function action(id,fn){on(id,()=>guard(fn))}
 async function refresh(){
  const fresh=await api("production");
  if(board&&fresh.revision!==board.revision)historyChanged=true;
  board=fresh;
  if(!live())return;
  release=null;archives=null;
 }
 let fetching=null,historyChanged=false;
 function resetIdeas(){
  fetching=null;source=null;historyChanged=false
 }
 async function loadIdeas(){
  if(source&&!historyChanged)return;
  if(data.blankRehearsal){source={ideas:[],draft:{}};historyChanged=false;return}
  if(!fetching)fetching=api("production_ideas",{scope,goal});
  const task=fetching;
  try{
   const next=await task;if(!live()||task!==fetching)return;
   source=next;goal=source.goal;period=source.window;historyChanged=false
  }finally{if(fetching===task)fetching=null}
 }
 function featured(){
  if(!source)return `<div class="pdLoading" role="status">${icon("pulse",18)}${f("در حال بررسی شواهد محلی… می‌توانی پروژه را باز کنی.","Checking local evidence… You can open a project now.")}</div>`;
  const shortlist=[...source.ideas];
  if(priorityOrder&&source.priority)shortlist.sort((a,b)=>source.priority[b.key].score-source.priority[a.key].score);
  return shortlist.length?`<div class="pdCards">${shortlist.slice(0,3).map(ideaCard).join("")}</div>`:
   empty(f("فعلاً پیشنهادی در دسترس نیست. از موضوع خودت شروع کن.","No ideas available yet. Start with your own topic."))
 }
 function bindFeatured(){
  bind("idea",async key=>{evidenceFilter="all";selectedIdea=key;await selectTab("ideas");scroll()})
 }
 async function fillFeatured(){
  const target=$("#pdFeatured");if(!target||source&&!historyChanged)return;
  try{await loadIdeas()}
  catch(e){if(live()&&target.isConnected)target.innerHTML=empty(e.message);return}
  if(!live()||!target.isConnected||!source)return;
  target.innerHTML=featured();bindFeatured()
 }
 async function fillExamples(){
  const host=$("#pdExampleHost");if(!host||source)return;
  try{await loadIdeas()}catch(e){if(live()&&host.isConnected)host.innerHTML=tiny(e.message);return}
  if(!live()||!host.isConnected||!source)return;
  host.innerHTML=exampleBox();bindExample()
 }
 function prepareTour(){
  if(!tour||!source?.ideas.length)return;
  if(tour==="recall"){
   const score=v=>source.history?.[v.key]?.measured||0;
   const best=[...source.ideas].sort((a,b)=>score(b)-score(a))[0];
   if(score(best)){selectedIdea=best.key;evidenceFilter="history"}
  }
  if(tour==="peers"){
   let top=-1;
   for(const kind of ["short","long"])for(const item of source.ideas){
    const choice=source.pairs?.[kind]?.[item.key]?.[0];if(!choice||choice.channels<=top)continue;
    top=choice.channels;pairKind=kind;pairKey=choice.key;selectedIdea=item.key
   }
   pairOpen=true
  }
 }
 function newProject(){
  if(dirty&&!confirm(f("تغییرات قبلی کنار گذاشته شود؟","Discard changes?")))return;
  clean();detail=null;tab="board";editMode=true;draw();scroll();
  $("#pd-topic")?.focus({preventScroll:true})
 }
 async function openTour(){
  if(!tour||!live())return;
  let focus="#pdContent";
  if(tour==="clip"){openArchive();return}
  if(tour==="new"){newProject();return}
  if(tour==="groupIntro"&&jump.intro&&openGroupPassage){openGroupPassage(jump.intro);return}
  if(tour==="audience"&&$("#pdAudience")){
   $("#pdAudience").open=true;focus="#pdAudience";await showAudience()
  }
  if(tour==="project"&&jump.itemId){
   if(board.cards.some(c=>c.id===jump.itemId)){await open(jump.itemId);return}
   toast(f("پروژه دیگر در صف نیست.","The project is no longer available."))
  }
  if(tour==="upload"&&jump.itemId){
   const el=document.getElementById("release-"+jump.itemId);
   if(el&&root.contains(el)){
    el.open=true;el.querySelector("summary").focus({preventScroll:true});el.scrollIntoView({block:"start"});return
   }
   toast(f("این ویدیو دیگر در ارزیابی موجود نیست.","This upload is no longer in Outcomes."))
  }
  const shortcuts={series:"#pdSequence",compareUploads:"#pdUploadPair",targets:"#pdTargets",retention:"#watchReview",flows:"#flowReview",sources:"#sourceReview"};
  if(Object.hasOwn(shortcuts,tour)){
   const section=$(shortcuts[tour]);
   if(section){section.open=true;focus=shortcuts[tour]}
   else $("#pdContent").insertAdjacentHTML("afterbegin",note(tour==="series"?
    f("حداقل شش ویدیوی تاریخ‌دار هم‌قالب با ثبت دقیق از یک منبع در یک سن لازم است.","At least six dated uploads of the same format need exact readings at one age from a single source."):
    tour==="targets"?f("در ۷۲ ساعت آینده موعد بازی در دادهٔ ذخیره‌شده نداریم.","No open or upcoming targets in the next 72 hours."):
    f("دو ویدیوی محلی لازم است.","Two saved uploads are needed.")))
  }
  if(tour==="write"){
   clean();detail=null;tab="board";editMode=true;draw();
   $("#pdGuide").open=true;focus="#pdGuide"
  }
  if(tour==="peers"&&$("#pdCompareIdeas")){
   $("#pdCompareIdeas").open=true;focus="#pdCompareIdeas"
  }
  if(tour==="recall"&&$("#pdRecall")){
   $("#pdRecall").open=true;focus="#pdRecall"
  }
  if(["session","matrix","accounting"].includes(tour)&&!log?.empty){
   const start_at=log.readings.find(v=>v>=log.since),end_at=log.readings.at(-1);
   if(log.since&&start_at<end_at){
    const result=await api("ledger",{start_at,end_at});if(!live())return;
    periodChoice="session";log=result;draw()
   }
   if($("#pdChart"))focus="#pdChart"
   if(tour==="accounting"&&$("#pdAccounting")){$("#pdAccounting").open=true;focus="#pdAccounting"}
   if(tour==="matrix"){
    const grid=$("#pdGrid");
    if(grid){grid.open=true;focus="#pdGrid"}
    else if($("#pdMapWaiting"))focus="#pdMapWaiting"
   }
  }
  if(!live())return;
  const el=$(focus);
  el?.querySelector("summary,button:not([disabled]),input")?.focus({preventScroll:true});
  el?.scrollIntoView({block:"start"})
 }
 async function loadReviews(){
  if(!release)release=await api("production_review")
 }
 async function selectTab(k){
  if(dirty&&!confirm(f("از تغییرات ذخیره‌نشده بگذریم؟","Discard unsaved edits?")))return;
  if(k==="ledger"){
   if(periodChoice==="session"){
    const current=await api("ledger",{span:0});if(!live())return;
    log=current;
    const bounds=sessionBounds();
    if(bounds)log=await api("ledger",bounds);else{periodChoice=null;span=0}
   }else log=await api("ledger",periodChoice||{span})
  }
  if(k==="review"){release=null;await loadReviews()}
  if(k==="copies")archives=await api("production_copies");
  if(k==="ideas")await loadIdeas();
  clean();detail=null;tab=k;draw()
 }
 async function open(id){
  const next=await api("production_open",{id});
  if(next.revision!==board.revision){await refresh();if(board.rescue)return recoveryView();if(next.revision!==board.revision)throw Error(f("پروژه به‌روز شد. دوباره بازش کن.","Project changed. Open again."))}
  if(!live())return;
  detail=next;clean();tab="board";draw();scroll()
 }
 async function mutate(op,d={},back=false){
  const result=await update(op,d);
  if(!live())return;
  board=result;release=null;archives=null;clean();
  historyChanged=true;fetching=null;
  detail=back?null:result.focus;tab="board";filter="all";search="";queueFocus=queueType="any";
  draw();toast(data.rehearsal?f("در حافظهٔ تمرین ثبت شد.","Stored in rehearsal memory."):f("روی دستگاه ذخیره شد.","Saved locally."));scroll()
 }
 function draw(){
  if(!live())return;
  choices.close(false);
  const buttons=Object.entries(names).map(([k,v],i)=>`<button data-pd-tab="${k}" aria-pressed="${tab===k}">${icon(["layers","bulb","calendar","pulse","trend","shield"][i],17)}${v}</button>`).join("");
  const headingText=data.rehearsal?f("میز تولید تمرینی","Practice production board"):f("میز تولید","Production");
  root.innerHTML=`<div class="pd"><div class="pdLine pdHead"><div><h1>${headingText}</h1>
   ${tiny(window.contentStudio&&!data.rehearsal?f("ساخت روی دستگاه · آپلود فقط با تأیید شما","Create locally · upload only with approval"):f("فقط برنامه‌ریزی روی این دستگاه · بدون انتشار","Local planning only · no publishing"))}</div>
   <div class="pdTools">${act("pdLookup","search",f("جست‌وجو در درس‌ها","Search lessons"))}${act("pdRefresh","refresh",f("بازخوانی محلی","Reload locally"))}${act("pdNew","plus",f("پروژهٔ جدید","New project"),"primary")}</div></div>
   <div class="pdNav sectionTabs" role="group" aria-label="${headingText}">${buttons}</div>
   ${radarBrief?bar(tiny(f("مسیر ورود از رادار","Opened from radar")+" · "+radarBrief.topic),act("pdToRadar","trend",f("بازگشت به روند موضوع","Back to topic"))):""}
   <div id="pdContent">${detail?project():editMode?editor({}):({board:home,ideas:ideas,week:calendarView,review:results,ledger:timeline,copies:backups})[tab]()}</div>
   <div id="pdOutput" role="status"></div><dialog id="pdDiffDialog" aria-label="${f("مقایسهٔ متن","Compare text")}"></dialog><dialog id="pdTrace" aria-label="${f("تغییر شمارندهٔ ویدیو","Video readings")}"></dialog><dialog id="pdFileList" aria-label="${f("بستهٔ تدوین","Editing kit")}"></dialog><dialog id="pdTiming" aria-label="${f("مرور هم‌زمان زیرنویس","Caption timing review")}"></dialog><dialog id="pdArchive" aria-label="${f("جست‌وجو در درس‌ها","Search transcripts")}"></dialog></div>`;
  bind("tab",selectTab);bind("open",open);
  action("pdToRadar",()=>{
   if(dirty&&!confirm(f("تغییرات ذخیره نشده‌اند. به رادار برمی‌گردی؟","Discard edits and return to the radar?")))return;
   rivalsPage.returnTopic=jump.back;clean();page=6;return load()
  });
  action("pdNew",newProject);
  if(window.contentStudio&&!data.rehearsal){
    root.querySelector(".pdHead .pdTools").insertAdjacentHTML("afterbegin",act("pdStudio","spark",f("استودیوی محتوا","Content studio"),"primary"));
    action("pdStudio",()=>window.contentStudio.open(owner,channel));
  }
  action("pdRefresh",async()=>{
    if(dirty&&!confirm(f("تغییرات کنار گذاشته شود؟","Discard changes?")))return;
    clean();resetIdeas();period="";await refresh();if(board.rescue)return recoveryView();await selectTab(tab);
  });
  if(editMode)bindEditor();else if(detail)bindDetail();else ({board:bindHome,ideas:bindIdeas,week:bindWeek,review:bindResults,ledger:bindLog,copies:bindCopies})[tab]();
  bindArchive();mount()
 }
 function bindArchive(){
  const dialog=$("#pdArchive");
  let input="",kind="all",focus="",ticket=0;
  const labels=f({all:"همه",long:"ویدیوی بلند",short:"شورت"},{all:"All",long:"Long",short:"Shorts"});
  const excerpt=v=>v?`<p>${v.time?`<bdi dir="ltr">${esc(v.time)}</bdi> · `:""}${esc(v.text)}</p>`:"";
   function openPassage(v,h,button,watch=false,introEnd=0){
    if(editMode||dirty||!dialog.open)return;
    const active=++ticket,base={video:v.id,proof:v.proof,line:h.line,last:h.last};
    const restoreTop=dialog.scrollTop;
    const desk=document.createElement("section");desk.id="pdCut";
    dialog.append(desk);dialog.classList.add("pdCutMode");dialog.scrollTop=0;
    desk.innerHTML=`<div class="pdCutHead">${bar(act("pdCutBack","next",watch==="group"?f("بازگشت به میز تولید","Back to board"):watch?f("بازگشت به نمودار","Back to curve"):f("بازگشت به نتایج","Back to results")),act("pdCutClose","x",f("بستن","Close")))}
     ${upload(v)}</div><div id="pdCutMain"></div>`;
    const main=$("#pdCutMain");
    const present=()=>dialog.open&&desk.isConnected&&live()&&ticket===active;
    const back=()=>{
     ticket++;desk.remove();dialog.classList.remove("pdCutMode");
     if(watch)dialog.close();
     dialog.oncancel=null;dialog.scrollTop=restoreTop;button.focus({preventScroll:true})
    };
    on("pdCutBack",back);on("pdCutClose",()=>dialog.close());
    dialog.oncancel=e=>{e.preventDefault();back()};
    $("#pdCutBack").focus({preventScroll:true});
    let serial=0;
    async function read(range={},focus=""){
     const turn=++serial;
     main.setAttribute("aria-busy","true");
     const first=!main.children.length;
     if(first)main.innerHTML=empty(f("در حال خواندن سطرهای آرشیو…","Reading the saved lines…"));
     let r;
     try{r=await api("production_passage",{...base,...range})}
     catch(err){if(present()&&turn===serial)main.innerHTML=empty(err.message);return}
     finally{if(present()&&turn===serial)main.removeAttribute("aria-busy")}
     if(!present()||turn!==serial)return;
     const controls=(key,label,a,b)=>`<div class="pdTools">${tiny(label)}
       <button id="pdCut${key}Plus" ${a&&r.lines.length<80?"":"disabled"}>${f("افزودن یک سطر","Add line")}</button>
       <button id="pdCut${key}Minus" ${b?"":"disabled"}>${f("کوتاه‌تر","Trim")}</button></div>`;
     function cutHint(row){
      const b=row.bounds;if(!b)return "";
      const uncertain=[b.left,b.right].some(k=>k==="join"||k==="unknown");
      const summary=b.auto?(b.lead?f("برای کامل شدن شروع، "+n(b.lead)+" سطر قبل از عبارت اضافه شد.",uiLocale.format("Included @1 earlier cue(s) for context.",n(b.lead))):f("بازهٔ پیشنهادی بر اساس متن","Suggested from the transcript")):f("بازهٔ انتخابی شما","Your selection");
      const hint=uncertain?f("مرز جمله روشن نیست. ابتدا و انتها را با سطرهای کناری بررسی کن.","Unclear sentence boundary. Check adjacent cues."):f("عبارت جست‌وجو در متن مشخص شده است.","The matching text is highlighted.");
      return '<div class="pdCutHint'+(uncertain?' needsReview':'')+'">'+icon(uncertain?"clock":"tick",16)+'<div><strong>'+esc(summary)+'</strong>'+tiny(hint)+'</div></div>'
     }
     const after=r.nextStart?f("شروع بخش بعدی ","Next cue starts ")+r.nextStart:f("پایان نامشخص","End unknown");
     main.innerHTML=`${bar(heading("cc",f("متن پیشنهادی شورت","Short excerpt")),chip(n(r.words)+f(" واژه"," words"),"mint"))}
      ${cutHint(r)}
      ${bar(controls("From",f("ابتدا","Start"),r.start>1,r.start<h.line),controls("To",f("انتها","End"),r.end<r.total,r.end>h.last))}
      <div id="pdCutLines" tabindex="0" aria-label="${f("متن انتخابی","Selected passage")}">
       ${r.lines.map(q=>`<div class="${q.hit?"pdCutHit":""}"><bdi>${esc(q.time||n(q.line))}</bdi><span dir="auto">${esc(q.text)}</span></div>`).join("")}</div>
      <div role="status">${bar(tiny(f("سطرهای ","Lines ")+n(r.start)+" – "+n(r.end)),tiny(after))}
       ${r.gap?chip(f("وقفهٔ ۹ ثانیه یا بیشتر بین دو سطر","Gap of 9s or more between cue starts"),"gold"):""}</div>
      ${tiny(f("زمان‌ها شروع سطرند. پایان دقیق برش را در فایل اصلی بررسی کن. فقط متن و نشانی منبع به پیش‌نویس می‌روند.","Times are line starts. Verify the actual end in the recording. Only text and a source reference enter the draft."))}
      ${bar(act("pdCutUse","pen",introEnd?f("تمرین شروع در پیش‌نویس شورت","Try this opening in a Short draft"):f("ساخت پیش‌نویس شورت","Draft a Short"),"primary"),act("pdCutReset","refresh",f("بازهٔ پیشنهادی","Reset range")))}`;
     for(const [id,a,b] of [["FromPlus",-1,0],["FromMinus",1,0],["ToPlus",0,1],["ToMinus",0,-1]]){
      const k="pdCut"+id;
      on(k,()=>read({start:r.start+a,end:r.end+b},k))
     }
     on("pdCutReset",()=>read(introEnd?{end:introEnd}:{},"pdCutReset"));
     const list=$("#pdCutLines");
     if(focus.startsWith("pdCutTo"))list.scrollTop=list.scrollHeight;
     if(focus){const el=$("#"+focus);(el.disabled?list:el).focus({preventScroll:true})}
     action("pdCutUse",()=>{
      if(!present()||serial!==turn||dirty||editMode)return;
      dialog.close();clean();tab="board";detail={card:{...r.fields,topic:input||v.title.slice(0,200)}};
      editMode=true;dirty=true;draw();scroll();
      if(introEnd){
       const audit=$("#pdCheckOpening");
       if(audit)requestAnimationFrame(()=>{
        if(!live()||!audit.isConnected||$("#pd-script").value!==r.fields.script)return;
        audit.dataset.rehearse="1";audit.click()
       })
      }else $("#pd-title")?.focus({preventScroll:true})
     })
    }
    read(introEnd?{end:introEnd}:{})
   }
  async function searchArchive(){
    const q=$("#pdQuery").value.trim(),active=++ticket;
    const dest=$("#pdMatches");
    dest.innerHTML=empty(f("در حال جست‌وجو در متن‌های همین کانال…","Searching this channel’s local captions…"));
    try{
     const r=await api("production_lookup",{topic:q,format:kind,video:focus});
     if(!dialog.open||!live()||active!==ticket)return;
     input=q;
     const canInsert=!!$("#pd-sources");
     dest.innerHTML=bar(chip(n(r.scanned)+f(" متن از "," transcripts of ")+n(r.total),"blue"),
      chip(n(r.found)+f(" ویدیو"," uploads")+(input?" · "+n(r.matches)+f(" بخش"," sections"):""),"mint"))+
      tiny(f("جست‌وجوی عبارت در متن ذخیره‌شده انجام می‌شود. ویدیوهای بدون متن کنار گذاشته می‌شوند. زمان نشان‌دهندهٔ شروع بخش است.","Only saved transcript text is searched. Videos without text are excluded. Times are cue starts."))+
      (!input?tiny(f("برای مرور شروع ویدیو، بخش‌هایی را می‌بینی که در ۱۵ ثانیهٔ اول شروع شده‌اند.","The opening shows cues starting in the first 15 seconds.")):"")+
      (focus?act("pdClearFocus","layers",f("جست‌وجو در کل کانال","Search entire channel")):"")+
      (r.items.map((v,i)=>`<details class="pdArchiveRow" ${i===0?"open":""}>
       <summary>${upload(v)}${chip(input?n(v.count)+f(" بخش"," sections"):format(v.format),"blue")}</summary>
       <div class="pdInset">
        ${bar(tiny(v.mode.toUpperCase()+" · "+n(v.wordCount)+f(" واژه"," words")),tiny(v.firstQuestion?f("اولین علامت سؤال ","First question mark ")+v.firstQuestion:f("بدون زمان سؤال","No timed question mark")))}
        ${v.hits.map((h,j)=>`<div class="pdMatch">
          ${bar(h.time?`<bdi dir="ltr">${esc(h.time)}</bdi>`:tiny(f("خط ","Line ")+n(h.line)),canInsert?btn("cite",i+"-"+j,f("درج در منابع","Insert citation"),"","plus"):btn("cut",i+"-"+j,f("انتخاب متن شورت","Select Short excerpt"),"","cc"))}
          <p dir="auto">${esc(!input&&v.opening?v.opening:h.text)}</p>
          ${input&&(h.before||h.after)?`<details><summary>${f("جملهٔ قبل و بعد","Surrounding cues")}</summary>${excerpt(h.before)}<strong>${esc(h.text)}</strong>${excerpt(h.after)}</details>`:""}
         </div>`).join("")}
        ${v.count>v.hits.length?(focus?tiny(f("۴۰ نتیجهٔ اول نمایش داده شده‌اند.","Showing the first 40 matches.")):btn("focus",v.id,f("نتایج بیشتر همین ویدیو","More from this video"))):""}
       </div></details>`).join("")||empty(f("متن منطبقی پیدا نشد. یک عبارت کوتاه‌تر را امتحان کن.","No matching transcript. Try a shorter phrase.")))+
       (r.items.length<r.found?tiny(f("۶۰ ویدیوی اول نمایش داده شده‌اند.","Showing first 60 uploads.")):"");
     on("pdClearFocus",()=>{focus="";searchArchive()});
     for(const button of dest.querySelectorAll("[data-pd-focus]"))button.onclick=()=>{focus=button.dataset.pdFocus;searchArchive()};
     for(const button of dest.querySelectorAll("[data-pd-cut]"))button.onclick=()=>{
        const [a,b]=button.dataset.pdCut.split("-").map(Number),v=r.items[a];
        openPassage(v,v.hits[b],button)
      };
      for(const button of dest.querySelectorAll("[data-pd-cite]"))button.onclick=()=>{
       const [a,b]=button.dataset.pdCite.split("-").map(Number),v=r.items[a],h=v.hits[b],field=$("#pd-sources");
       if(!field)return;
       const reference=[v.title,"["+v.id+"]",h.time||f("خط ","line ")+n(h.line)].join(" · ");
       const content=field.value.trim();
       if(content.split("\n").includes(reference)){button.textContent=f("قبلاً ثبت شده","Already added");return}
       const value=[content,reference].filter(Boolean).join("\n");
       if(value.length>field.maxLength){button.textContent=f("فضای کافی نیست","Field full");return}
       field.value=value;field.dispatchEvent(new Event("input",{bubbles:true}));
       dialog.close();field.focus();field.scrollIntoView({block:"center"})
     };
    }catch(e){if(dialog.open&&active===ticket)dest.innerHTML=empty(e.message)}
  }
  const show=(topic="",vid="")=>{
   kind="all";focus=vid;
   dialog.innerHTML=`<div class="pdShelfHead">
    ${bar(heading("search",f("جست‌وجو در درس‌ها","Search transcripts")),act("pdCloseShelf","x",f("بستن","Close")))}
    <div class="pdShelfQuery">${text("pdQuery",f("عبارت در متن ویدیو","Phrase in transcript"),topic,"search")}${act("pdFind","search",f("جست‌وجو","Search"),"primary")}</div>
    <div class="pdTools pdFilters">${Object.entries(labels).map(([k,v])=>btn("shelf",k,v,k===kind?"selected":"")).join("")}</div></div>
    <div id="pdMatches" aria-live="polite"></div>`;
   dialog.showModal();
   on("pdCloseShelf",()=>dialog.close());on("pdFind",searchArchive);
   $("#pdQuery").maxLength=120;
   $("#pdQuery").onkeydown=e=>{if(e.key==="Enter"&&!e.isComposing){e.preventDefault();searchArchive()}};
   $("#pdQuery").oninput=()=>{ticket++;$("#pdMatches").innerHTML=empty(f("برای دیدن نتیجه، جست‌وجو یا Enter را بزن.","Press Search or Enter to see matching cues."))};
   for(const button of dialog.querySelectorAll("[data-pd-shelf]"))button.onclick=()=>{
    kind=button.dataset.pdShelf;focus="";
    for(const option of dialog.querySelectorAll("[data-pd-shelf]"))option.classList.toggle("selected",option===button);
    searchArchive()
   };
   $("#pdQuery").focus();searchArchive()
  };
  dialog.onkeydown=e=>{if(e.key==="Escape"&&!e.isComposing){e.preventDefault();e.stopPropagation();if($("#pdCutBack"))$("#pdCutBack").click();else dialog.close()}};
  dialog.onclose=()=>{ticket++;dialog.oncancel=null;dialog.classList.remove("pdCutMode");dialog.replaceChildren()};
  bindRetentionPanel((v,line,button,end)=>{
   if(!live()||dirty||editMode||dialog.open)return;
   input="";dialog.showModal();
   openPassage(v,{line,last:line},button,true,end)
  },period);
  on("pdLookup",()=>show());
  on("pdCiteSearch",()=>show($("#pd-topic").value.substring(0,120)));
  on("pdTopicSearch",()=>show(source?.ideas.find(x=>x.key===selectedIdea)?.topic||""));
  openGroupPassage=v=>{
   if(!live()||dirty||editMode||dialog.open)return;
   input="";dialog.showModal();
   openPassage(v,{line:1,last:1},$("#pdNew"),"group",v.end)
  };
  openArchive=show
 }
 function workingCopies(){
  const s=board.scratch;
  if(s?.binding)return attachBox(s.binding);
  if(s?.preview){
   const q=s.preview;
   return box(heading("shield",f("بازیابی نوشته‌های نیمه‌کاره","Recover working copies"),chip(f("نیاز به بررسی","Review needed"),"gold"))+
     bar(chip(n(q.kept)+f(" نوشتهٔ سالم"," valid copies"),"mint"),chip(n(q.skipped)+f(" نوشتهٔ آسیب‌دیده"," damaged copies"),"gold"))+
     note(f("ابتدا نسخهٔ کامل فایل روی همین دستگاه نگه داشته می‌شود. فقط نوشته‌های سالم به فهرست برمی‌گردند. پروژه‌ها و تقویم تغییری نمی‌کنند.","The original file will be preserved on this device. Only intact copies will return to the list. Projects and the calendar stay unchanged."))+
     `<ol class="pdRecovered">${q.titles.map(t=>`<li>${bdi(t||f("بدون عنوان","Untitled"))}</li>`).join("")}</ol>`+
     bar(act("pdRecoverScratch","history",f("حفظ اصل فایل و بازیابی","Preserve original and recover")),act("pdReloadScratch","next",f("بررسی دوباره","Recheck"))))
  }
  if(s?.error)return empty(f("نسخه‌های موقت خوانده نشدند. تغییری در آن‌ها داده نشده.","Could not read working copies. They were left untouched."));
  if(!s?.items.length)return "";
  return box(heading("history",f("ادامهٔ نوشته‌های نیمه‌کاره","Resume your writing"),chip(n(s.items.length)+" / "+n(s.limit),"blue"))+
   tiny(f("نسخه‌های موقت مستقل از صف و تقویم‌اند و تا حذف دستی باقی می‌مانند.","Working copies stay separate from the queue and calendar until you remove them."))+
   s.items.map(x=>`<div class="pdScratchRow">${bar(`<strong>${bdi(x.title||f("بدون عنوان","Untitled"))}</strong>`,chip(x.mode==="fork"?f("پروژه تغییر کرده","Project changed"):format(x.format),x.mode==="fork"?"gold":"blue"))}
    ${bar(tiny(fmtTime(x.at)+" · "+n(x.characters)+f(" نویسهٔ روایت"," script characters")),`<span class="pdTools">${btn("resume",x.key,x.mode==="fork"?f("باز کردن کپی","Open a copy"):f("ادامهٔ نوشتن","Continue"),"","pen")}${btn("forget",x.key,f("حذف نسخهٔ موقت","Remove copy"),"pdClear","x")}</span>`)}</div>`).join(""),"pdScratchBox")
 }
 function bindWorkingCopies(){
  if(board.scratch?.binding){attachEvents(board.scratch.binding);return}
  if(board.scratch?.preview){
   const q=board.scratch.preview;
   action("pdReloadScratch",()=>productionDesk());
   action("pdRecoverScratch",async()=>{
    if(!confirm(f("اصل فایل نگهداری شود و فقط نوشته‌های سالم بازیابی شوند؟","Keep the original file and restore only intact copies?")))return;
    const r=await api("production_scratch",{channel_id:channel,op:"recover",confirmed:true,proof:q.proof});
    if(live())await productionDesk({preserved:r.preserved})
   });
   return
  }
  const locate=key=>board.scratch.items.find(x=>x.key===key);
  bind("forget",async key=>{
   const x=locate(key);
   if(!confirm(f("فقط این نسخهٔ موقت حذف شود؟ پروژهٔ ذخیره‌شده باقی می‌ماند.","Remove only this working copy? Saved projects stay intact.")))return;
   const r=await api("production_scratch",{channel_id:channel,op:"remove",key,revision:x.revision,confirmed:true});
   board.scratch=r.listing;draw()
  });
  bind("resume",async key=>{
   const x=locate(key);
   await refresh();
   if(board.rescue)return recoveryView();
   const r=await api("production_scratch",{channel_id:channel,op:"load",key,revision:x.revision});
   if(!live())return;
   const project=r.id?await api("production_open",{id:r.id}):null;
   if(board.revision!==r.expected||project&&project.revision!==board.revision)throw Error(f("پروژه تغییر کرده. صفحه را بازخوانی کن.","Project changed. Reload the board."));
   clean();detail=project;editMode=true;restored=r;dirty=true;draw();scroll()
  })
 }
 function scratchBar(){
  const fork=restored?.meta.mode==="fork";
  return `<section class="pdDraft">${bar(`<label class="pdCheck"><input id="pdAuto" type="checkbox">${f("ذخیرهٔ خودکار پیش‌نویس","Autosave draft")}</label>`,act("pdKeep","history",f("ذخیرهٔ پیش‌نویس","Save draft")))}
   <small role="status" id="pdKeepNote">${esc(fork?f("پروژه تغییر کرده. این کپی جداگانه است و برای ذخیره به عنوان متفاوت نیاز دارد.","Project changed. Choose a new title to save separately."):restored?f("نسخهٔ موقت باز شد. پس از بررسی دوباره ذخیره کن.","Working copy loaded. Review before saving."):f("پیش‌نویس فقط متن را نگه می‌دارد. برای ثبت در صف، «ذخیرهٔ پروژه» را بزن. تأیید بازبینی در پیش‌نویس نمی‌ماند.","Drafts keep text locally without approvals. Use Save project to put it on the board."))}</small></section>`
 }
 function rememberDraft(c,values){
  const area=$("#pdKeepNote"),toggle=$("#pdAuto"),button=$("#pdKeep");
  if(board.scratch?.error||board.scratch?.binding){
   toggle.disabled=button.disabled=true;
   area.textContent=f("نگهداری موقت در دسترس نیست. بخش نوشته‌های نیمه‌کاره را در صف بررسی کن. ذخیرهٔ پروژه همچنان ممکن است.","Working copies unavailable. Check the queue for recovery options. You can still save the project.");
   return ()=>{}
  }
  let copy=restored?.meta.mode==="fork"?null:restored?.meta, timer, pending=false,change=0;
  const alive=()=>live()&&area.isConnected;
  const say=s=>{if(alive())area.textContent=s};
  const schedule=()=>{
   clearTimeout(timer);
   if(!toggle.checked||!alive())return;
   timer=setTimeout(()=>{if(alive()&&toggle.checked){if(waiting||pending)schedule();else keep()}},1100)
  };
  const keep=async()=>{
   if(!alive()||pending)return;
   clearTimeout(timer);pending=true;button.disabled=true;
   const start=change,fields=values();
   say(f("در حال نگهداری متن…","Keeping a local copy…"));
   try{
    const r=await api("production_scratch",{op:"save",channel_id:channel,expected:board.revision,id:c.id,
     key:copy?.key,revision:copy?.revision||0,fields});
    if(!alive())return;
    copy=r.current;board.scratch=r.listing;
    say(start!==change?f("تغییر تازه هنوز نگهداری نشده.","Latest change pending."):
     copy.mode==="fork"?f("پروژه تغییر کرده. نوشته جداگانه نگه داشته شد.","Board changed. Kept a separate copy."):
     f("متن نگه داشته شد · ","Working copy saved · ")+fmtTime(copy.at)+f(" · در صف ثبت نشده"," · queue unchanged"));
    if(start!==change)schedule()
   }catch(e){
    toggle.checked=false;
    say(e.message);
    if(copy){copy=null;button.textContent=f("نگهداری جداگانه","Keep separately")}
   }finally{pending=false;button.disabled=false}
  };
  button.onclick=()=>guard(keep);
  toggle.onchange=()=>{if(toggle.checked){say(f("پس از مکث کوتاه در تایپ نگهداری می‌شود.","Will save after a pause in typing."));if(dirty)schedule()}else{clearTimeout(timer);say(f("نگهداری خودکار متوقف شد.","Autosave paused."))}};
  return ()=>{change++;if(toggle.checked)schedule();else say(f("تغییرات تازه هنوز ذخیره نشده‌اند.","New edits have not been saved."))}
 }
 let queueType="any",queueOrder="priority",queueFocus="any";
 const steps=f({overdue:"بررسی موعد گذشته",conflict:"رفع تداخل ساعت",title:"کوتاه کردن عنوان",hook:"نوشتن شروع",script:"تکمیل روایت",summary:"افزودن توضیحات",reviewed:"بازبینی نهایی",readyCheck:"تأیید آمادگی",plan:"انتخاب موعد",scheduled:"آماده و زمان‌دار",linked:"اتصال ثبت شده",archived:"بایگانی"},
  {overdue:"Review past slot",conflict:"Resolve overlap",title:"Shorten title",hook:"Write opening",script:"Finish narration",summary:"Add description",reviewed:"Final review",readyCheck:"Confirm readiness",plan:"Set a time",scheduled:"Ready and scheduled",linked:"Upload linked",archived:"Archived"});
 const needs=f({any:"همه",overdue:"گذشته",conflict:"تداخل",missing:"ناتمام",free:"بدون موعد"},
  {any:"All",overdue:"Overdue",conflict:"Conflicts",missing:"Incomplete",free:"Unscheduled"});
 const queueOrderBy=productionQueueOrder;
 function queueControls(){
  return `<div class="pdQueueTools">
    ${text("pdSearch",f("جست‌وجو در پروژه‌ها","Find projects"),search,"search")}
    ${select("pdFilter",f("مرحله","Stage"),{all:f("فعال","Active"),...stages,any:f("همهٔ مراحل","All stages")},filter)}
    ${select("pdTypeFilter",f("قالب","Format"),{any:format("all"),short:format("short"),long:format("long"),post:format("post")},queueType)}
    ${select("pdOrder",f("ترتیب","Order"),{priority:f("اولویت کار","Work priority"),soon:f("موعد نزدیک‌تر","Earliest slot"),latest:f("آخرین تغییر","Last edit")},queueOrder)}
   </div>
   <div id="pdNeeds" class="pdTools pdFilters">${Object.entries(needs).map(([k,label])=>`<button data-need="${k}">${label}<b></b></button>`).join("")}</div>`
 }
 function audiencePanel(){
  if(!channel||owner==="demo")return "";
  return `<details id="pdAudience" class="pdBox"><summary>${icon("chat",18)}${f("از درخواست مخاطب تا طرح ویدیو","Viewer requests to video outlines")}${chip(f("نظرهای خود کانال","Your channel only"),"mint")}</summary><div id="pdAudienceList" aria-live="polite"></div></details>`
 }
 async function showAudience(){
  const panel=$("#pdAudience"),host=$("#pdAudienceList");if(!host||host.dataset.loading)return;
  host.dataset.loading="1";
  host.innerHTML=note(f("در حال تطبیق با درس‌های ذخیره‌شده…","Matching saved lessons…"));
  let report;
  try{report=await api("production_audience",{channel_id:channel})}
  catch(e){
   if(live()&&host.isConnected){delete host.dataset.loading;host.innerHTML=note(f("این بخش بارگذاری نشد. برای تلاش دوباره آن را ببند و باز کن.","Could not load. Close and reopen to retry."));error(e)}
   return
  }
  if(!live()||!host.isConnected)return;
  if(!report.count){host.innerHTML=empty(f("در نظرهای ذخیره‌شدهٔ کانال هنوز سؤال، درخواست یا مشکل مشخصی پیدا نشد.","No question, request or difficulty found in saved comments on this channel."));return}
  const labels=f({request:"درخواست",difficulty:"مشکل در یادگیری",question:"پرسش"},{request:"Request",difficulty:"Difficulty",question:"Question"});
  const items=report.items;
  host.innerHTML=bar(`<strong>${n(report.count)} ${f("نظر با درخواست، پرسش یا مشکل","comments with a request, question or difficulty")}</strong>`,tiny(f("پس از حذف متن‌های تکراری هر ویدیو","Duplicate text removed per video")))+
   (report.multiple?note(f("هر نظر ممکن است چند موضوع داشته باشد.","A comment can cover several topics.")):"")+
   (items.length?`<div class="pdAskList">${items.map((item,i)=>{
    const y=item.related;
    const where=y?.season&&y.episode?f("فصل ","Season ")+n(y.season)+f(" • قسمت "," • Episode ")+n(y.episode):"";
    const source=y?`<div class="pdAskSource">${upload(y)}${bar(tiny([f("درس مرتبط","Related lesson"),where].filter(Boolean).join(" · ")),y.at?chip(f("اولین اشاره ","First mention ")+y.at,"mint"):"")}</div>`:note(f("در درس‌های ذخیره‌شده شاهد کافی برای توضیح این موضوع نداریم.","Insufficient evidence of a prior explanation in saved lessons."));
    const option=kind=>`<div>${tiny(format(kind))}<bdi>${esc(item[kind].title)}</bdi>${btn("viewer",i+"-"+kind,f("باز کردن طرح ","Open ")+format(kind),"","pen")}</div>`;
    return `<article>${bar(`<h3 dir="auto">${esc(item.name)}</h3>`,`<div class="pdTools">${Object.entries(item.counts).filter(([k,v])=>v).map(([k,v])=>chip(labels[k]+" "+n(v),"gold")).join("")}</div>`)}
      ${source}
      ${item.duplicates?note(n(item.duplicates)+f(" پروژهٔ باز با همین موضوع داری."," open projects on this topic.")):""}
      <div class="pdAskDrafts">${option("long")}${option("short")}</div></article>`
   }).join("")}</div>`:"")+
   (report.continued?bar(chip(n(report.continued)+" "+f("درخواست ادامهٔ دوره","course follow-up requests"),"gold"),tiny(f("موضوع مشخص نشده و به درس خاصی نسبت داده نشده است.","No particular topic was identified or assigned."))):"")+
   (report.unassigned?note(n(report.unassigned)+f(" نظر بدون موضوع مشخص برای بررسی دستی."," comments without an identified topic for manual review.")):"")+
   (report.uncurated?note(n(report.uncurated)+f(" موضوع بیرون از واژه‌نامه. برای این موارد طرح خودکار ساخته نمی‌شود."," topics outside the curated vocabulary. Automatic outlines are off for these.")):"")+
   tiny(f("تطبیق تقریبی است. متن نظرها وارد طرح نمی‌شود. هر طرح ابتدا بدون ذخیره در ویرایشگر باز می‌شود.","Matches are approximate. Outlines open unsaved in the editor and exclude comment text."));
  bind("viewer",value=>{
   const [index,kind]=value.split("-"),draft=items[Number(index)]?.[kind];
   if(!draft||!panel.open||dirty||!host.isConnected)return;
   clean();detail=null;tab="board";previewFields=draft;editMode=true;dirty=true;draw();scroll();
   $("#pd-title")?.focus({preventScroll:true})
  })
 }
 function home(){
  const cards=board.cards.filter(x=>x.stage!=="archived"),planned=board.events.filter(x=>x.stage!=="linked"&&!x.overdue);
  const statsHTML=stats([[f("در صف","In queue"),n(cards.filter(x=>["idea","writing"].includes(x.stage)).length),"blue","pen"],[stages.ready,n(cards.filter(x=>x.stage==="ready").length),"mint","tick"],[f("برنامهٔ آینده","Upcoming"),n(planned.length),"lav","calendar"],[f("موعد گذشته","Overdue"),n(board.events.filter(x=>x.overdue).length),"gold","clock"]]);
  const next=cards.filter(x=>x.queue.active).sort(queueOrderBy("priority"))[0],first=next?.slot;
  const cold=source?!source.ideas.length:!channel,hasStudio=Object.values(source?.draft||data.workspace?.fields||{}).some(v=>typeof v==="string"&&v.trim());
  const guide=act("pdBeginGuide","spark",f("شروع از موضوع خودم","Start with my topic"),cold?"primary":"");
  const hero=`<section class="pdHero"><div>${chip(next?steps[next.queue.next]:f("شروع تولید","Get started"),"mint")}
    <h2>${esc(next?next.title:cold?f("برای اولین طرح، موضوع انتخاب کن","Pick a topic for your first outline"):f("از یک ایده، پنج محتوا بساز","Plan five pieces from one idea"))}</h2>
    ${note(next?(first?fmtTime(first.at)+" · "+board.zone:format(next.format)+" · "+stages[next.stage]):cold?f("از یک موضوع شروع کن، قالب را انتخاب کن و طرح را در ویرایشگر ببین.","Start with a topic, choose a format and preview your outline in the editor."):f("یک ویدیوی بلند، سه شورت و یک پست مرتبط را کنار هم برنامه‌ریزی کن.","Build a long video, three Shorts and one related post together."))}
    <div class="pdTools">${next?btn("open",next.id,f("باز کردن پروژه","Open project"),"primary","pen"):cold?guide:btn("tab","ideas",f("انتخاب از پیشنهادها","Browse ideas"),"primary","spark")}
     ${board.cards.length?go("week",names.week):hasStudio?act("pdImport","history",f("از پیش‌نویس کارگاه","Use studio draft")):cold?"":guide}</div></div>
    <div class="pdArt" aria-hidden="true"><div class="pdFrame"><div></div><i></i><b></b>${icon("play",48)}<small>01 / 05</small></div><div class="pdMini">${icon("play",22)}<i></i><b></b></div></div></section>`;
  const list=board.cards.length?box(heading("layers",f("صف تولید","Production queue"),'<span class="pdChip" id="pdQueueCount" role="status"></span>')+
    queueControls()+'<div id="pdQueue"></div>'):"";
  if(data.blankRehearsal)return workingCopies()+hero+statsHTML+list;
  return workingCopies()+hero+statsHTML+audiencePanel()+list+
   bar(heading("spark",f("پیشنهادهای کانال","Channel ideas")),go("ideas",f("دیدن همه","All ideas")))+
   `<div id="pdFeatured">${featured()}</div>`
 }
 function ideaCard(x,i){
  const rank=priorityOrder&&source.priority?.[x.key],score=rank?rank.score:x.opportunity;
  return `<button class="pdIdea" data-pd-idea="${esc(x.key)}">
    ${bar(chip(x.topic,["mint","blue","lav"][i%3]),icon("next",17))}
    <h3>${esc(x.title)}</h3><div class="pdMeter"><i style="width:${Math.min(100,Math.max(0,score))}%"></i></div>
    ${bar(tiny((rank?f("اولویت تولید ","Production priority "):f("فرصت ","Opportunity "))+n(score)),tiny(f("اطمینان ","Confidence ")+n(x.certainty)))} </button>`
 }
 function norm(s){return String(s||"").toLowerCase().replace(/[۰-۹]/g,c=>"۰۱۲۳۴۵۶۷۸۹".indexOf(c)).replace(/[٠-٩]/g,c=>"٠١٢٣٤٥٦٧٨٩".indexOf(c)).replace(/ك/g,"ک").replace(/ي/g,"ی").replace(/[\s‌]+/g,"")}
 function bindHome(){
  const audience=$("#pdAudience");
  if(audience)audience.ontoggle=()=>{if(audience.open)showAudience()};
  bindWorkingCopies();
  function fill(){
   const scoped=board.cards.filter(x=>(filter==="any"||(filter==="all"?x.queue.active:x.stage===filter))&&
      (queueType==="any"||x.format===queueType)&&[x.title,x.topic,x.thumb].some(v=>choices.matchesText(v,search)));
   const matches=(q,c)=>q==="any"||c.queue.active&&(q==="overdue"?c.queue.overdue:q==="conflict"?c.queue.conflicts:q==="missing"?c.queue.missing.length:!c.slot);
   const list=scoped.filter(c=>matches(queueFocus,c)).sort(queueOrderBy(queueOrder));
   $("#pdQueueCount").textContent=n(list.length)+f(" از "," of ")+n(board.cards.length);
   for(const b of root.querySelectorAll("[data-need]")){
    b.setAttribute("aria-pressed",String(queueFocus===b.dataset.need));
    b.querySelector("b").textContent=n(scoped.filter(c=>matches(b.dataset.need,c)).length)
   }
   $("#pdQueue").innerHTML=list.map(c=>`<button class="pdRow pdAction" data-pd-open="${c.id}">
    <span>${chip(format(c.format),c.format==="short"?"lav":"blue")}${bdi(c.title)}</span>
    <span class="pdNextStep">${tiny(steps[c.queue.next])}${c.slot?tiny(fmtTime(c.slot.at)):""}</span>
    <span>${chip(stages[c.stage],c.queue.overdue||c.queue.conflicts?"gold":c.stage==="ready"?"mint":"")}${icon("next",14)}</span></button>`).join("")||
    empty(f("پروژه‌ای با این فیلترها نیست.","No projects match."))+act("pdClearQueue","refresh",f("نمایش همهٔ پروژه‌ها","Show all projects"));
   on("pdClearQueue",()=>{filter="any";search="";queueType=queueFocus="any";draw();$("#pdSearch").focus()});
   bind("open",open)
  }
  if($("#pdQueue")){
   for(const el of root.querySelectorAll("[data-need]"))el.onclick=()=>{queueFocus=el.dataset.need;fill()};
   $("#pdSearch").oninput=e=>{search=e.target.value;fill()};
   $("#pdFilter").onchange=e=>{filter=e.target.value;queueFocus="any";fill()};
   $("#pdTypeFilter").onchange=e=>{queueType=e.target.value;fill()};
   $("#pdOrder").onchange=e=>{queueOrder=e.target.value;fill()};
   fill()
  }
  bindFeatured();fillFeatured();
  action("pdBeginGuide",()=>{
   clean();detail=null;tab="board";editMode=true;draw();
   $("#pdGuide").open=true;scroll();($("#pick-pdPreset")||$("#pd-topic")).focus({preventScroll:true})
  });
  action("pdImport",()=>{
   const old=source?.draft||data.workspace?.fields||{};
   if(!Object.values(old).some(x=>x))return toast(f("پیش‌نویس کارگاه خالی است.","The studio draft is empty."));
   detail={card:{...old,format:"long"}};editMode=true;draw();scroll()
  })
 }

 const levelLabels=f({several:"چند کانال قابل مقایسه",one:"یک کانال قابل مقایسه",unmeasured:"نمونهٔ مستقیم بدون مبنا",context:"فقط ارتباط جانبی",local:"بدون مرجع بیرونی"},
    {several:"Several comparable channels",one:"One comparable channel",unmeasured:"Direct, no baseline",context:"Context only",local:"No external reference"});
 function supportTag(s){
  if(!s)return "";
  return chip(levelLabels[s.level],s.channels>1?"mint":s.channels?"blue":"gold")
 }
 function reasoning(s){
  if(!s)return "";
  const factors=f({peers:"شواهد رقبا",channel:"عملکرد کانال",course:"تناسب با دوره",audience:"تقاضای مخاطب"},
                  {peers:"Peers",channel:"Channel results",course:"Course fit",audience:"Audience demand"});
  return `<div class="pdFacts">${s.factors.map(v=>`<div>${bar(tiny(factors[v.key]),v.enabled?bdi(n(v.value)):tiny(f("بدون وزن","Unused")))}<div class="pdMeter"><i style="width:${Math.max(0,Math.min(100,v.value))}%"></i></div></div>`).join("")}</div>`+
   tiny(f("اصلاح تکرار ","Repeat adjustment ")+signed(-s.penalty)+f(" · تنظیم بر اساس سابقه "," · History adjustment ")+signed(s.bias)+f(" · مجموع سهم‌ها گرد می‌شود."," · Contributions are rounded."));
 }
 function signalPanel(x){
  const s=x.evidence;if(!s)return "";
  let advice=f("این ایده را با یک نمونهٔ کوچک امتحان کن.","Try this idea with a small pilot.");
  if(!s.direct)advice=f("نمونهٔ مستقیم از رقبا نداریم. اول سؤال مخاطب یا یک تمرین کوتاه را بررسی کن.","No direct peer example. Check an audience question or a short exercise first.");
  else if(!s.measured)advice=f("برای نمونه‌های مستقیم هنوز مبنای مقایسهٔ معتبر نداریم.","Direct examples lack a reliable benchmark.");
  else if(!s.formats.long)advice=f("فقط برای شورت دادهٔ مقایسه‌ای داریم. اول یک شورت را امتحان کن.","Only Shorts have comparable evidence. Try one Short first.");
  else if(!s.formats.short)advice=f("فقط برای ویدیوی بلند دادهٔ مقایسه‌ای داریم.","Only long videos have comparable evidence.");
  return `<div class="pdSignal">${bar(supportTag(s),tiny(n(s.direct)+f(" مستقیم از "," direct of ")+n(x.proof)))}<p>${esc(advice)}</p>
     ${s.measured?tiny(n(s.measured)+f(" ویدیوی قابل سنجش · کانال‌های بالای میانه "," measurable · channels above median ")+n(s.above)+f(" از "," of ")+n(s.channels)):""}
     ${s.channels===1?tiny(f("با کنار گذاشتن همین کانال، نمونهٔ قابل سنجشی نمی‌ماند.","No comparable examples remain without this channel.")):""}</div>`
 }
 function peerBasis(v){
  const q=v.reference;if(!q)return "";
  const sample=(title,m)=>bar(tiny(title+" · "+n(m.n)+f(" نمونه"," peers")),
    m.median==null?tiny(f("کمتر از سه نمونه","Fewer than three peers")):chip(f("میانه ","Median ")+n(m.median)+(m.ratio==null?"":" · "+n(m.ratio)+"×"),m.ratio>1?"mint":"blue"));
  return `<details class="pdBasis pdPeerBasis" ${q.sensitive?"data-sensitive open":""}>
   <summary>${q.sensitive?f("نتیجه به گروه مقایسه حساس است","Result depends on the reference group"):f("آزمون با گروه کوچک‌تر","Check smaller references")}</summary>
   <div class="pdInset">
   ${sample(f("بدون موضوع‌های مشابه","Other topics"),q.other)}
   ${q.age!=null?sample(f("از همین گروه با سن نزدیک","Similar age within this group"),q.near):""}
   ${tiny(f(n(q.removed)+" نمونهٔ مشابه کنار گذاشته شد. ",uiLocale.format("Excluded @1 similar examples. ",n(q.removed)))+(q.age==null?f("سن دقیق نمونه در دسترس نیست.","Age unavailable."):f("سن در زمان ثبت "+n(q.age)+" روز بوده. برای گروه آخر، فاصلهٔ زمانی از انتشار حداکثر ۲۵٪ با این ویدیو تفاوت دارد.",uiLocale.format("Age when read was @1 days. The last group uses exposure durations within 25% of that age.",n(q.age)))))}
   </div></details>`
 }
 function peerCount(){
  const ev=source.evidence;
  if(!ev?.peerMatches||!["measured","sensitive"].includes(evidenceFilter))return "";
  return `<div id="pdPeerCount">${bar(`<b>${f(n(ev.peerMatches)+" تطبیق از "+n(ev.peerClips)+" ویدیوی متفاوت",uiLocale.format("@1 matches from @2 distinct uploads",n(ev.peerMatches),n(ev.peerClips)))}</b>`,chip(n(ev.peerChannels)+f(" کانال"," channels"),"blue"))}
   ${tiny(f("در کل پیشنهادهای قابل سنجش، جایگاه دست‌کم یک ویدیو در "+n(ev.sensitive)+" موضوع با تغییر گروه مقایسه عوض می‌شود. امتیازها تغییر نکرده‌اند.",
    uiLocale.format("Across all measurable suggestions, at least one clip changes position relative to the median in @1 topics. Scores are unchanged.",n(ev.sensitive))))}
   ${evidenceFilter==="sensitive"?btn("checkbasis","",f("دیدن نمونه‌های حساس","Show sensitive examples"),"pdClear","next"):""}</div>`
 }
 function examples(x){
  const s=x.evidence;if(!s)return "";
  const reason=f({small:"کمتر از ۳ مرجع",early:"کمتر از یک روز",format:"قالب نامشخص",missing:"مبنای ناکافی"},
    {small:"Fewer than 3 peers",early:"Under a day",format:"Unconfirmed",missing:"No baseline"});
  const match=f({title:"در عنوان",explained:"توضیح مستقیم",direct:"مستقیم",context:"جانبی"},
    {title:"In title",explained:"Direct explanation",direct:"Direct",context:"Context"});
  const direct=s.examples.map(v=>`<div class="pdSourceRow">${upload(v)}
    <div>${bar(chip(match[v.match],v.match==="context"?"gold":"blue"),tiny(v.channel+" · "+format(v.format)))}
    ${bar(tiny(n(v.views)+f(" بازدید"," views")+(v.reason==="ok"?f(" · میانه "," · median ")+n(v.baseline)+" ("+n(v.n)+")":"")),
     v.reason==="ok"?chip(n(v.ratio)+"×",v.ratio>1?"mint":""):tiny(reason[v.reason]))}
    ${tiny(fmtTime(v.at)+" · "+(v.band==="early"?reason.early:(v.band||"—")+f(" روز"," days")))}${peerBasis(v)}</div></div>`).join("");
  return box(heading("eye",f("پشتوانهٔ این پیشنهاد","Evidence behind this idea"),supportTag(s))+
   `<div class="pdCols"><div>${heading("layers",f("نمونه‌های رقبا","Peer examples"))}
     ${tiny(f("هر ویدیو با ویدیوهای همان کانال، قالب و گروه سنی مقایسه می‌شود. موارد جانبی در شمارش مستقیم دخالت ندارند.","Each reference is compared within its channel, format and age band. Contextual matches do not count as direct."))}
     ${direct||empty(f("نمونه‌ای از رقبا در این گروه نداریم.","No peer examples for this group."))}</div>
    <div>${heading("trend",f("سهم هر عامل از امتیاز","Score contributions"))}${act("pdTopicSearch","search",f("جست‌وجوی موضوع در درس‌ها","Search in lessons"))}${reasoning(s)}
     ${tiny(f("پس از حذف پرنمونه‌ترین کانال، تعداد نمونهٔ مستقیم قابل سنجش ","Comparable examples without the largest contributor ")+n(s.withoutLargest))}
     ${s.bridge?`<div class="pdInset">${tiny(f("درس مرتبط کانال","Related channel lesson"))}${bdi(s.bridge.title)}</div>`:""}
     ${s.prior?.length?`<details><summary>${f("پوشش قبلی در کانال","Previous coverage")}</summary>${s.prior.map(y=>`<div class="pdInset">${bdi(y.title)}</div>`).join("")}</details>`:""}
     ${tiny(f("تعداد نشانه‌های تقاضای مخاطب ","Audience signals ")+n(s.requests)+f(" · امتیاز فرصت، پیش‌بینی تعداد مشترک نیست."," · The opportunity score does not predict subscriber count."))}
    </div></div>`)
 }
 function gapPlan(){
  const data=source.research;
  if(!data?.total||owner==="demo")return "";
  const {groups}=data;
  const reason=f({one:"فقط یک کانال قابل مقایسه",thin:"نمونهٔ قابل مقایسه نداریم",absent:"این قالب در نمونه‌ها نیست"},
    {one:"Only one comparable channel",thin:"No comparable sample",absent:"No examples in this format"});
  const why=f({early:"کمتر از یک روز",value:"بدون شمارنده",thin:"کمتر از سه همتا",baseline:"میانهٔ نامعتبر"},
    {early:"Under one day",value:"Missing count",thin:"Fewer than three peers",baseline:"Invalid median"});
  const metrics=(fmt,g)=>`<div class="pdGapMetric">${bar(`<strong>${esc(format(fmt))}</strong>`,chip(n(g.measured)+f(" قابل مقایسه از "," comparable of ")+n(g.videos),g.measured?"mint":"gold"))}
   <div class="pdMeter"><i style="width:${g.videos?100*g.measured/g.videos:0}%"></i></div>
   ${tiny(n(g.channels)+f(" کانال"," channels")+" · "+n(g.comparableChannels)+f(" با شاهد قابل مقایسه"," with comparable evidence"))}
   ${Object.keys(g.gaps).length?tiny(Object.entries(g.gaps).map(([k,v])=>why[k]+" "+n(v)).join(" · ")):""}</div>`;
  const item=groups[gapFormat];
  const cards=item.suggestions.map((q,i)=>`<article class="pdGapCard">${chip(reason[q.reason],q.reason==="one"?"blue":"gold")}<strong>${bdi(q.term)}</strong>
   ${tiny(n(q.samples)+f(" ویدیوی مرتبط در این قالب"," in this format")+" · "+n(q.sources)+f(" کانال در همهٔ قالب‌ها"," channels across formats"))}
   <div class="pdTools">${btn("scout",i,f("پیش‌نمایش کشف","Preview discovery"),"","search")}${btn("focus",i,f("شواهد موضوع","Evidence"),"pdClear")}</div></article>`).join("");
  return `<details id="pdGaps" class="pdGaps" ${gapOpen?"open":""}><summary>${icon("compass",16)}${f("برای کدام قالب شاهد کم داریم؟","Which formats need more evidence?")}${chip(n(data.total)+f(" ویدیو"," uploads"),"blue")}</summary>
    <div class="pdGapGrid">${Object.entries(groups).map(([k,g])=>metrics(k,g)).join("")}</div>
    ${note(f("همتاها از همان کانال، همان قالب و بازهٔ سنی مشابه‌اند. تعداد ویدیوهای با قالب نامشخص ","Peers share a channel, format and age band. Unverified formats ")+n(data.unknown))}
    ${bar(heading("search",f("جست‌وجوهای پیشنهادی","Suggested searches")),`<div class="pdTools">${Object.keys(groups).map(k=>btn("gap",k,format(k),k===gapFormat?"selected":"")).join("")}</div>`)}
    ${tiny(f("زبان کانال ","Channel language ")+data.language.toUpperCase()+" · "+n(data.recent)+f(" عبارت قبلی کنار گذاشته شد. پیش‌نمایش محلی است و قالب نتیجه را تضمین نمی‌کند."," previous phrases excluded. Local preview only. Results may include other formats."))}
    ${cards?`<div class="pdGapCards">${cards}</div>`:empty(f("فعلاً عبارت تازه‌ای با پشتوانهٔ عمومی برای این قالب نداریم.","No new search backed by public examples for this format."))}
   </details>`
 }
 function bindGapPlan(){
  const panel=$("#pdGaps");
  if(!panel)return;
  panel.ontoggle=()=>{if(panel.isConnected)gapOpen=panel.open};
  bind("gap",k=>{gapFormat=k;gapOpen=true;draw();$("#pdGaps").scrollIntoView({block:"nearest"})});
  const lookup=i=>source.research.groups[gapFormat].suggestions[Number(i)];
  bind("focus",i=>{evidenceFilter="all";selectedIdea=lookup(i).key;gapOpen=false;draw();$("#pdPick").parentElement.scrollIntoView({block:"start"})});
  bind("scout",i=>{
   const term=lookup(i);
   rivalsPage.discovery={owner,channel,term:term.term,language:term.language,back:{owner,tab:"ideas",scope,goal,window:period,key:term.key,gapFormat}};
   page=6;return load()
  })
 }
 function readingLink(x){
  if(!x.pack[0]?.script)return "";
  const query=new URLSearchParams({owner,read:x.key,scope,goal});
  return `<div class="pdReading">
   <div><small>${f("ویدیوی بلند","Long video")}</small><strong>${bdi(x.topic)}</strong></div>
   <button type="button" class="primary" id="pdReadNow" aria-controls="pdMainText">${icon("eye",17)}${f("خواندن متن روایت","Read narration")}</button>
   <a id="pdReadLink" target="_blank" rel="noopener" href="#production?${esc(query.toString())}">${f("باز کردن در برگهٔ جدا","Open in new tab")}${icon("next",15)}</a>
  </div>`
 }
 function readNarration(key){
  const block=root.querySelector("#pdMainText");
  if(!block||selectedIdea!==key){
   $("#pdContent").insertAdjacentHTML("afterbegin",`<div role="status" class="pdEmpty">${f("این روایت در پیشنهادهای فعلی موجود نیست. موضوع دیگری را انتخاب کن.","This narration is unavailable in the current results. Select another topic.")}</div>`);
   return
  }
  const pane=block.querySelector(".pdRead");
  block.open=true;pane.scrollTop=0;pane.focus({preventScroll:true});
  block.closest(".pdPieceWrap").scrollIntoView({block:"start"})
 }
 function piecePreview(k,i,active){
  const words=(k.script?.match(/[\p{Letter}\p{Number}]+/gu)||[]).length;
  const seconds=words?Math.round(words*60/(data.profile.wpm||140)):0;
  const summary=words?f("متن روایت","Narration")+ " · "+n(words)+f(" واژه"," words")+" · "+f("حدود ","about ")+n(seconds)+f(" ثانیه"," sec"):f("پیش‌نمایش متن پست","Preview post");
  return `<div class="pdPieceWrap"><label class="pdPiece">${active?chip(f("در صف","In queue"),"mint"):`<input class="pdChoose" value="${i}" type="checkbox" checked>`}<span>${bdi(k.title)}</span>${tiny(format(k.format))}</label>
    ${k.script||k.description?`<details class="pdNarration" ${i===0&&k.script?'id="pdMainText"':""} data-pd-script="${i}"><summary>${summary}</summary>
     ${i===0&&k.script?`<div class="pdRead" role="region" aria-label="${esc(k.title)}" tabindex="0"><strong>${f("روایت اصلی","Main narration")}</strong><p dir="auto">${esc(k.script)}</p>${k.cta?`<strong>${f("پایان و دعوت","Closing question")}</strong><p dir="auto">${esc(k.cta)}</p>`:""}</div>`:`<p dir="auto">${esc(k.script||k.description)}</p>`}${words?tiny(f("زمان متن بدون مکث و جملهٔ آغازین، بر پایهٔ سرعت خواندن کانال.","Estimate for narration only, excluding pauses and opening line.")):""}
     ${active?btn("open",active.id,f("مشاهدهٔ نسخهٔ در صف","Open queued version"),"pdClear","next"):btn("only",i,f("انتخاب فقط همین مورد","Select only this piece"),"pdClear","tick")}</details>`:""}</div>`
 }
 let pairKind="short",pairOpen=false,pairKey="";
 function compareIdeas(x){
  if(source.ideas.length<2||!source.pairs)return "";
  const others=source.ideas.filter(z=>z.key!==x.key);
  const related=source.pairs[pairKind][x.key]||[];
  const byKey=new Map(related.map(a=>[a.key,a]));
  const keys=[...new Set([...byKey.keys(),...others.map(row=>row.key)])];
  const label=k=>{
   const info=byKey.get(k);
   return others.find(v=>v.key===k).topic+(info?.channels?" · "+n(info.channels)+f(" کانال مشترک"," matched channels"):
    info?.overlap?f(" · نمونهٔ تکراری"," · Shared clip"):f(" · بدون جفت"," · Unmatched"))
  };
  if(!keys.includes(pairKey))pairKey=keys[0];
  return `<details id="pdCompareIdeas" ${pairOpen?"open":""}><summary>${f("مقایسهٔ دو ایده با شواهد مستقل","Compare two ideas with distinct uploads")}</summary>
   <div class="pdInset">
    ${note(f("ایدهٔ اول از انتخاب بالاست. هر گروه فقط ویدیوهای همان کانال، همان قالب و بازهٔ سنی مشابه را دارد. ویدیوی مشترک از هر دو طرف کنار می‌رود.","The first idea is selected above. Each group matches one channel, format and upload age band. Shared clips are excluded on both sides."))}
    ${bar(`<strong>${esc(x.topic)}</strong>`,`<div class="pdTools">${["short","long"].map(k=>btn("duet",k,format(k),k===pairKind?"selected":"")).join("")}</div>`)}
    <div class="pdCompareSelect">
    ${select("pdAgainst",f("ایدهٔ دوم","Second idea"),Object.fromEntries(keys.map(k=>[k,label(k)])),pairKey)}
    ${act("pdCompareRun","trend",f("مقایسه","Compare"),"primary")}</div>
    <div id="pdPaired" role="status">${tiny(n(related.filter(v=>v.channels).length)+f(" انتخاب دارای نمونهٔ همتا برای این قالب"," options with matched uploads in this format"))}</div>
   </div></details>`
 }
 function bindIdeaCompare(){
  const shell=$("#pdCompareIdeas");if(!shell)return;
  shell.ontoggle=()=>{if(shell.isConnected)pairOpen=shell.open};
  bind("duet",k=>{pairOpen=true;pairKind=k;pairKey="";draw();$("#pdCompareIdeas summary")?.focus({preventScroll:true})});
  const target=$("#pdPaired");
  on("pdAgainst",el=>{pairKey=el.value;target.replaceChildren()},"onchange");
  action("pdCompareRun",async()=>{
   const a=source.ideas.find(v=>v.key===selectedIdea),b=source.ideas.find(v=>v.key===pairKey);
   if(!a||!b)return;
   target.textContent=f("در حال تطبیق نمونه‌ها…","Matching saved examples…");
   let out;
   try{out=await api("production_compare",{left:a.key,right:b.key,scope,goal,window:source.window,format:pairKind,digests:[a.digest,b.digest]})}
   catch(e){if(target.isConnected)target.textContent=e.message;return}
   if(!target.isConnected||!live()||val("pdAgainst")!==b.key)return;
   const side=v=>`<div>${bdi(v.topic)}
     ${tiny(f("نمونهٔ مستقیم ","Direct ")+n(v.direct)+f(" · مستقل و قابل سنجش "," · Usable unique ")+n(v.unique)+f(" · دارای همتا "," · Paired ")+n(v.paired))}</div>`;
   function block(group){
    const show=(v,t)=>`<div>${bdi(t)}<strong>${n(v.median)} ${f("بازدید","views")}</strong>${tiny(f("میانه از ","Median of ")+n(v.count)+f(" نمونه"," uploads"))}</div>`;
    return `<article>${bar(bdi(group.channel),chip(group.band+f(" روز"," days"),"blue"))}
     <div class="pdPairedGrid">${show(group.left,a.topic)}${show(group.right,b.topic)}</div>
     <details><summary>${f("نمونه‌های این گروه","Group examples")}</summary>
     ${[group.left,group.right].map((s,i)=>`<strong>${esc(i?b.topic:a.topic)}</strong>`+s.examples.map(z=>bar(bdi(z.title),tiny(n(z.views)))).join("")).join("")}</details></article>`
   }
   const shared=out.shared.length?`<details class="pdOverlap" open><summary>${f("نمونهٔ مشترک کنار گذاشته شد","Excluded shared uploads")} · ${n(out.shared.length)}</summary>${out.shared.map(z=>bar(bdi(z.title),tiny(z.channel))).join("")}</details>`:"";
   const reason=out.channels?f("تعداد بازدید قابل مشاهده است. این مقایسه اثر موضوع یا تعداد مشترک آینده را تعیین نمی‌کند.","These are observed view counts. They cannot establish a topic effect or predict subscriber gains."):
    f("بعد از حذف نمونه‌های مشترک، جفت قابل‌مقایسه‌ای برای این قالب باقی نماند.","No eligible pairs remain for this format after removing shared clips.");
   target.innerHTML=`<div class="pdPairedGrid">${side(out.left)}${side(out.right)}</div>${shared}
    ${heading("users",f("کانال‌های قابل مقایسه","Matched channels"),chip(n(out.channels)))}
    ${out.groups.map(block).join("")}${note(reason)}
    ${act("pdOpenOther","next",f("دیدن پیشنهاد دوم","Show second idea"))}`;
   on("pdOpenOther",()=>{selectedIdea=b.key;pairKey=a.key;pairOpen=false;evidenceFilter="all";draw();$("#pick-pdPick")?.focus()});
   target.scrollIntoView({block:"nearest"})
  })
 }
 function historyBasis(v){
  const q=v.reference;
  const shared=v.also?.length?tiny(f("همین ویدیو برای این موضوع‌ها هم نمونه است","This upload also matches")+" · "+v.also.join(f("، ",", "))):"";
  if(!q)return shared;
  const entry=(label,r)=>{
   const direction=!r.median?f("بدون نسبت","No ratio"):v.mark.views===r.median?f("برابر","Equal"):v.mark.views>r.median?f("بالاتر","Above"):f("پایین‌تر","Below");
   return `<div>${bar(`<b>${label}</b>`,tiny(n(r.n)+f(" نمونه"," peers")))}
     ${bar(tiny(f("میانه ","Median ")+n(r.median)),r.ratio==null?tiny(direction):chip(direction+" · "+n(r.ratio)+"×",v.mark.views>r.median?"mint":"blue"))}</div>`
  };
  return shared+`<details class="pdBasis" ${q.sensitive?"open":""}>
   <summary>${q.sensitive?f("نتیجه با تغییر گروه عوض می‌شود","Conclusion depends on the group"):f("مقایسه با سه گروه نمونه","Check three reference groups")}</summary>
   <div class="pdBasisList">
    ${entry(f("همهٔ نمونه‌های مناسب","All eligible peers"),v.mark)}
    ${q.dated?entry(f("روز اولِ کامل پیش از انتشار","Day one ended before launch"),q.past):tiny(f("زمان انتشار قابل بررسی نیست.","Publication time unavailable."))}
    ${entry(f("دارای متن ذخیره‌شده","Transcript available"),q.speech)}
   </div>
   ${tiny(f("گروه‌ها هم‌پوشانی دارند. گروه دوم بر اساس زمان انتشار است. تاریخ ورود داده به برنامه معلوم نیست. داشتن متن هم می‌تواند نمونه را محدود کند.","Groups overlap. The second uses release dates, without assuming when results were imported. Transcript coverage can bias the third group."))}
  </details>`
 }
 function historyCoverage(){
  const c=source.ownCoverage;
  if(!c?.uploads||evidenceFilter!=="history")return "";
  return `<div id="pdOwnEvidence">${bar(`<b>${n(c.matches)+f(" تطبیق از "," matches from ")+n(c.uploads)+f(" ویدیوی متفاوت"," distinct uploads")}</b>`,chip(n(c.topics)+f(" موضوع"," topics"),"blue"))}
   ${tiny(f(n(c.shared)+" ویدیو بین چند موضوع مشترک‌اند. در "+n(c.sensitive)+" ویدیو با تغییر گروه مقایسه، جایگاه نسبت به میانه تغییر می‌کند.",
    uiLocale.format("@1 uploads match multiple topics. For @2 uploads, changing the group changes the result relative to the median.",n(c.shared),n(c.sensitive))))}
  </div>`
 }
 function historyPanel(x){
  const h=source.history?.[x.key];if(!h)return "";
  const rest=h.videos.filter(v=>!v.direct);
  const row=v=>{
   const mark=v.mark,kind=v.inTitle?v.explained?f("عنوان و متن","Title and speech"):f("عنوان","Title"):v.explained?f("متن","Speech"):f("اشاره","Mention");
   return `<article class="pdRecallItem">${upload(v)}
    ${bar(`<div class="pdTools">${chip(format(v.format),"blue")}${chip(kind)}${v.lines?tiny(n(v.lines)+f(" سطر"," lines")):""}</div>`,
     mark?`<strong>${n(mark.views)} ${f("بازدید","views")}</strong>`:"")}
    ${mark?bar(tiny(mark.source.toUpperCase()+" · "+n(mark.n)+f(" ویدیوی دیگر"," other videos")+(mark.median!=null?f(" · میانهٔ "," · Median ")+n(mark.median):"")),
     mark.ratio==null?tiny(f("مبنای ناکافی","Insufficient baseline")):chip(n(mark.ratio)+"×",mark.ratio>1?"mint":"blue")):
     v.direct?tiny(f("قالب یا آمار دقیق روز اول موجود نیست.","Missing format or exact first-day mark.")):""}${historyBasis(v)}</article>`
  };
  return `<details id="pdRecall"><summary>${f("سابقهٔ این موضوع در کانال","This topic on your channel")} · ${n(h.direct)} ${f("مستقیم","direct")}</summary>
   <div class="pdRecallBody">
    ${h.trials.length?heading("tick",f("آزمون‌های برگرفته از این ایده","Trials originating from this idea"))+
      h.trials.map(t=>`<div class="pdTrialItem">${bar(bdi(t.title),btn("open",t.id,f("پروژه","Open")))}${trialStatus(t)}</div>`).join("")+
      note(f("نتیجهٔ پروژهٔ ثبت‌شده جداگانه است و ممکن است همان ویدیو در آرشیو هم دیده شود.","A project may also appear below as an archive example. Do not count it twice.")):""}
    ${h.direct?heading("pulse",f("بازدید در ۲۴ ساعت اول","First 24 hours"),chip(n(h.measured)+f(" قابل سنجش"," comparable"),"mint"))+
      note(f("برای هر ویدیو حداقل سه نمونهٔ دیگر از همان قالب و منبع لازم است. عنوان‌های منطبق، از جمله عنوان قبلی، و اشاره‌های متنی از مبنا حذف می‌شوند. متن بعضی ویدیوها ناقص است.","Each clip needs three other videos of the same format and source. Matching titles, including earlier ones, and text mentions are excluded from the reference. Transcripts may be incomplete."))+
      h.videos.filter(v=>v.direct).map(row).join(""):note(f("در عنوان یا متن ذخیره‌شده نمونهٔ مستقیم پیدا نشد.","No direct match in the saved titles or speech."))}
    ${rest.length?`<details class="pdMentions"><summary>${f("اشاره‌های فرعی","Passing mentions")} · ${n(rest.length)}</summary>${rest.map(row).join("")}</details>`:""}
    ${tiny(f("این سابقه امتیاز پیشنهاد را تغییر نمی‌دهد. بازدید، معیار جذب مشترک نیست.","This history does not adjust the score. Views cannot establish subscriber gains."))}
   </div></details>`
 }
 let priorityOrder=true;
 function priorityPanel(x,active){
  const rank=source.priority?.[x.key];if(!rank)return "";
  const parts=rank.parts;
  const labels=f({base:"فرصت",peers:"کانال‌های مرجع",own:"سابقهٔ مرتبط",requests:"درخواست مخاطب",queue:"در صف"},
    {base:"Opportunity",peers:"Peer evidence",own:"Own examples",requests:"Viewer requests",queue:"Queued"});
  const score=`<details class="pdRank"><summary>${f("اولویت تولید","Production priority")} <bdi>${n(rank.score)}</bdi> · ${f("اثر شواهد و صف بر رتبه","How evidence and the queue affect rank")}</summary>
   <div class="pdMetrics">${Object.entries(parts).map(([k,v])=>chip(labels[k]+" "+(k==="base"?n(v):signed(v)),v<0?"gold":"")).join("")}</div>
   ${tiny(f("به امتیاز فرصت، برای کانال‌های مرجع در صورت وجود نمونهٔ سنجیده تا ۹، سابقهٔ مستقیم در عنوان تا ۸ و درخواست مخاطب تا ۶ امتیاز اضافه می‌شود. موضوع فعال در صف ۲۵ امتیاز کم می‌کند. این امتیاز احتمال موفقیت نیست.",
   "Opportunity plus up to 9 for channel coverage with measured evidence, 8 for stable title matches and 6 for viewer requests. Active topics lose 25. This score is not a probability."))}</details>`;
  const suggestions=Object.entries(rank.angles).map(([fmt,a])=>{
   const m=a.mark;
   return `<section class="pdAngle">${bar(chip(format(fmt),"blue"),tiny(a.above?f("الگوی بالاتر از میانه","Above median pattern"):f("آزمون رویکرد متفاوت","Try a different approach")))}
    <h3 dir="auto">${esc(a.title)}</h3><p dir="auto">${esc(a.hook)}</p>
    <div class="pdBasis">${tiny(f("۲۴ ساعت اول · ","First 24 hours · ")+n(a.total)+f(" نمونهٔ مرتبط · "," matched uploads · ")+(m.source==="studio"?"Studio":m.source||""))}${bdi(a.sample)}
     ${tiny(n(m.views)+f(" بازدید در برابر میانهٔ "," views vs. median ")+n(m.median)+f(" در گروه "," across ")+n(m.n)+f(" ویدیوی هم‌قالب"," same-format peers"))}</div>
     ${tiny(f("پیشنهاد آزمایشی است. اثر مستقل عنوان و شروع اندازه‌گیری نشده.","A test idea. The effects of title and opening were not isolated."))}
     ${active(a.index)?btn("open",active(a.index).id,f("مشاهدهٔ نسخهٔ در صف","Open queued version"),"pdClear","next"):
     btn("angle",fmt,(a.index===0?f("افزودن ویدیوی بلند با این شروع","Queue long video with this opening"):f("افزودن شورت اول با این شروع","Queue first Short with this opening")),"","plus")}
    </section>`
  }).join("");
  return score+`<div class="pdSuggest">${heading("spark",f("عنوان و شروع پیشنهادی","Title and opening"))}
    ${suggestions||tiny(f("نمونهٔ هم‌قالب با عنوان مرتبط و نتیجهٔ پایدار نداریم. می‌تونی از طرح اولیهٔ بسته استفاده کنی.","No clear first-day direction among same-format title matches. The original bundle is available."))}</div>`
 }
 function ideas(){
  const ev={...source.evidence,history:source.ideas.filter(x=>source.history?.[x.key]?.measured).length};
  const filters=f({all:"همه",direct:"مستقیم",measured:"قابل مقایسه",several:"چند کانال",sensitive:"حساس به مقایسه",long:"مبنای بلند",short:"مبنای شورت",history:"سابقهٔ قابل سنجش"},
    {all:"All",direct:"Direct",measured:"Comparable",several:"Multi-channel",sensitive:"Group sensitive",long:"Long evidence",short:"Shorts evidence",history:"Own history"});
  const items=source.ideas.filter(x=>{
   const s=x.evidence,k=evidenceFilter;
   if(k==="sensitive")return !!s?.examples.some(v=>v.reference?.sensitive);
   if(k==="history")return !!source.history?.[x.key]?.measured;
   return k==="all"||s&&(k==="several"?s.channels>=2:k==="short"||k==="long"?s.formats[k]>0:s[k]>0)
  });
  const sorted=priorityOrder&&source.priority;
  if(sorted)items.sort((a,b)=>source.priority[b.key].score-source.priority[a.key].score);
  const x=items.find(a=>a.key===selectedIdea)||items[0];
  const control=`<div class="pdFields">${select("pdGoal",f("هدف","Goal"),goals,goal)}${select("pdScope",f("گروه مرجع","Peer group"),scopes,scope)}</div>`+
   `<div class="pdTools pdFilters" role="group" aria-label="${f("فیلتر شواهد","Evidence filter")}">${Object.entries(filters).map(([k,title])=>
    `<button type="button" data-pd-evidence="${k}" aria-pressed="${k===evidenceFilter}" class="${k===evidenceFilter?"selected":""}">${title}<b>${n(k==="all"?source.ideas.length:ev[k]||0)}</b></button>`).join("")}</div>`;
  if(!x){gapOpen=true;return box(control+gapPlan()+empty(f("در این گروه هنوز شاهد کافی نداریم. فیلتر دیگری را امتحان کن.","No evidence for this filter. Try a different one.")))}
  selectedIdea=x.key;
  const active=index=>board.cards.find(c=>!["archived","linked"].includes(c.stage)&&
    (c.origin?.plan===x.plan&&c.origin?.index===index||c.format===x.pack[index].format&&norm(c.title)===norm(x.pack[index].title)));
  const remaining=x.pack.filter((k,i)=>!active(i)).length;
  return box(control+historyCoverage()+peerCount()+gapPlan()+`<div class="pdFields pdSort">
   ${select("pdPick",sorted?f("موضوع و اولویت تولید","Topic and priority"):f("موضوع و امتیاز فرصت","Topic and score"),Object.fromEntries(items.map(a=>[a.key,a.topic+" · "+n(sorted?source.priority[a.key].score:a.opportunity)])),x.key)}
   ${source.priority?select("pdRankBy",f("ترتیب پیشنهادها","Order by"),{priority:f("اولویت تولید","Production priority"),original:f("امتیاز فرصت","Opportunity score")},sorted?"priority":"original"):""}</div>`+readingLink(x)+compareIdeas(x))+
   `<div class="pdCols">${box(bar(chip(x.topic,"mint"),bdi((source.window||"").replaceAll("_"," · ")))+
    `<h2 class="pdBig">${esc(x.title)}</h2>${note(x.hook)}<div class="pdMetrics">${chip(f("امتیاز فرصت ","Opportunity ")+n(x.opportunity),"mint")}${chip(f("اطمینان ","Confidence ")+n(x.certainty),"gold")}</div>
    ${priorityPanel(x,active)}${signalPanel(x)}${historyPanel(x)}
    ${x.editorial?`<details><summary>${f("طرح پیشنهادی درس","Suggested lesson plan")}</summary><div class="pdInset">${tiny(f("پیش‌نویس آموزشی محلی است. پیش از تولید مثال‌ها را بررسی کن.","Local editorial draft. Review examples before production."))}${x.notes.split("\n").map(v=>`<p>${esc(v)}</p>`).join("")}</div></details>`:""}
    ${!active(0)&&!x.pack[0].script?`<div class="pdInset">${tiny(f("برای این موضوع متن درس آماده نداریم. می‌تونی با سه نکتهٔ خودت روایت بسازی.","No prepared lesson for this topic. Supply three points to write the narration."))}${act("pdCompose","pen",f("نوشتن روایت با سه نکته","Write from three points"),"primary")}</div>`:""}
    ${active(0)?btn("open",active(0).id,f("باز کردن درس اصلی","Open main project")):act("pdOne","plus",f("فقط پروژهٔ اصلی","Main project only"))}`)}
    ${box(heading("layers",f("بستهٔ پیشنهادی","Proposed bundle"),tiny(f("موردها را انتخاب کن","Select pieces")))+
    x.pack.map((k,i)=>piecePreview(k,i,active(i))).join("")+
    (remaining?`<div class="pdTools pdAdd">${act("pdBundle","plus",f("افزودن به صف","Add to queue"),"primary")}${act("pdSelectAll","layers",f("انتخاب همه","Select all"))}</div>`:note(f("همهٔ موارد در صف هستند.","All pieces are in the queue."))))}</div>`+examples(x)
 }
 function bindIdeas(){
  bindGapPlan();bindIdeaCompare();
  bind("checkbasis",()=>{
   const el=root.querySelector(".pdPeerBasis[data-sensitive]");
   if(el){el.open=true;el.querySelector("summary").focus({preventScroll:true});el.closest(".pdSourceRow").scrollIntoView({block:"start"})}
  });
  bind("evidence",v=>{evidenceFilter=v;gapOpen=false;gapFormat=v==="short"?"short":"long";draw()});
  on("pdRankBy",el=>{priorityOrder=el.value==="priority";selectedIdea=pairKey="";draw()},"onchange");
  on("pdPick",el=>{selectedIdea=el.value;pairKey="";draw()},"onchange");
  for(const id of ["pdGoal","pdScope"])on(id,()=>guard(async()=>{
   const before=[goal,scope,source,selectedIdea];
   goal=val("pdGoal");scope=val("pdScope");resetIdeas();selectedIdea="";
   try{await loadIdeas()}catch(e){[goal,scope,source,selectedIdea]=before;draw();throw e}draw()
  }),"onchange");
  const x=source.ideas.find(v=>v.key===selectedIdea);if(!x)return;
  on("pdReadNow",()=>readNarration(x.key));
  const params={key:x.key,proof:x.digest,scope,goal,window:x.window};
  bind("angle",fmt=>{
   const a=source.priority[x.key].angles[fmt];
   return mutate("pieces",{...params,indices:[a.index],angle:fmt,angleProof:a.proof})
  });
  action("pdCompose",()=>{
   clean();detail=null;tab="board";editMode=true;dirty=true;
   previewFields={topic:x.topic,title:x.title,format:"long",thumb:x.thumb,hook:x.hook};
   draw();$("#pdGuide").open=true;$("#pdPoints").focus()
  });
  action("pdOne",()=>mutate("idea",params));
  const options=Array.from(root.querySelectorAll(".pdChoose"));
  const chosen=()=>options.filter(v=>v.checked).map(v=>Number(v.value));
  if(!options.length)return;
  function show(){
    const count=chosen().length;
    $("#pdBundle").disabled=!count;
    $("#pdBundle").innerHTML=icon("plus",16)+f("افزودن "+n(count)+" مورد به صف",uiLocale.format("Add @1 to queue",n(count)));
    $("#pdSelectAll").textContent=count===options.length?f("لغو انتخاب‌ها","Clear all"):f("انتخاب همه","Select all")
  }
  bind("only",i=>{
   options.forEach(el=>el.checked=el.value===i);show();
   $("#pdBundle").focus({preventScroll:true});$("#pdBundle").scrollIntoView({block:"nearest"})
  });
  options.forEach(el=>el.onchange=show);show();
  on("pdSelectAll",()=>{const all=chosen().length!==options.length;options.forEach(el=>el.checked=all);show()});
  action("pdBundle",()=>mutate(chosen().length===5?"bundle":"pieces",{...params,indices:chosen()}))
 }
 function exampleBox(){
  if(!source?.showdowns?.length)return "";
  return `<details class="pdBox pdExample"><summary>${f("بررسی مثال تگزاس هولدم","Check a Hold’em example")} · ${f("اختیاری","Optional")}</summary>`+
   note(f("نتیجهٔ دو دست فرضی را روی میز کامل بررسی کن. رتبه و خال هر کارت را پشت سر هم بنویس.","Compare two fictional hands on a complete board. Enter rank then suit."))+
   `<div id="pdHandTools">
    <div class="pdTools">${[f("کیکر اول","High kicker"),f("تساوی","Tie"),f("کارت پنجم","Last kicker"),f("استریت","Straight"),f("بازی با میز","Board plays")].map((v,i)=>btn("sample",i,v,"pdClear")).join("")}</div>
    ${text("pdBoardCards",f("پنج کارت میز","Five board cards"),"")}
    <div class="pdFields">${text("pdFirstHand",f("دست اول","First hand"),"")}${text("pdSecondHand",f("دست دوم","Second hand"),"")}</div>
    ${tiny(f("خال‌ها را با ♣ ♦ ♥ ♠ یا C D H S بنویس. مثال  A♣ 9♦ 6♠ 3♣ 2♥","Use ♣ ♦ ♥ ♠ or C D H S. Example  AC 9D 6S 3C 2H"))}
    ${act("pdShow","eye",f("بررسی پنج کارت برتر","Find best five"))}
    <div id="pdOutcome" role="status"></div>
   </div></details>`
 }
 function bindExample(){
  if(!$("#pdHandTools"))return;
  const fields=["pdBoardCards","pdFirstHand","pdSecondHand"],area=$("#pdOutcome");
  const read=()=>({board:val(fields[0]),first:val(fields[1]),second:val(fields[2])});
  for(const id of fields){
   const el=$("#"+id);el.dir="ltr";el.spellcheck=false;el.maxLength=120;el.autocomplete="off";
   el.oninput=()=>area.replaceChildren()
  }
  bind("sample",i=>{
   const s=source.showdowns[Number(i)];
   fields.forEach((key,j)=>$("#"+key).value=[s.board,s.first,s.second][j]);
   area.replaceChildren();$("#pdShow").focus({preventScroll:true})
  });
  const kinds=f({high:"کارت بالا",pair:"یک جفت",two:"دو جفت",trips:"سه‌تایی",straight:"استریت",flush:"فلاش",full:"فول هاوس",quads:"چهارتایی",straightFlush:"استریت فلاش"},
    {high:"High card",pair:"Pair",two:"Two pair",trips:"Three of a kind",straight:"Straight",flush:"Flush",full:"Full house",quads:"Four of a kind",straightFlush:"Straight flush"});
  const player=f({first:"دست اول",second:"دست دوم",tie:"تساوی"},{first:"First hand",second:"Second hand",tie:"Tie"});
  const face=c=>c[0].replace("T","10")+"♣♦♥♠"["CDHS".indexOf(c[1])];
  const tiles=(row,own)=>`<div dir="ltr" class="pdHand">${row.map(c=>`<span class="${/[HD]/.test(c)?"red":""} ${own.includes(c)?"hole":""}">${esc(face(c))}</span>`).join("")}</div>`;
  action("pdShow",async()=>{
   const request=read();area.replaceChildren();
   let x;
   try{x=await api("production_hand",request)}catch(e){if(live())area.textContent=e.message;return}
   if(!live()||!area.isConnected||JSON.stringify(request)!==JSON.stringify(read()))return;
   const verdict=x.winner==="tie"?player.tie:f("برنده ","Winner · ")+player[x.winner];
   const explanation=x.reason==="tie"?(x.left.used+x.right.used?f("رتبهٔ پنج کارت هر دو نفر برابر است. خال برنده را تعیین نمی‌کند.","Both best hands rank equally. Suits do not break a tie."):f("هر دو نفر از همان پنج کارت میز استفاده می‌کنند.","Both players use the five board cards.")):
     x.reason==="kind"?f("درجهٔ ترکیب‌ها متفاوت است.","The hand categories differ."):f("اولین تفاوت در رتبه‌ها به ترتیب دست اول و دوم","First difference, hand one vs hand two");
   const row=(name,o)=>`<div>${bar(bdi(player[name]),chip(kinds[o.kind],x.winner===name?"mint":"blue"))}${tiles(o.cards,x[name])}</div>`;
   area.innerHTML=`<section class="pdShowdown">${heading("tick",verdict)}${tiles(x.board,[])}
    <div class="pdHandPair">${row("first",x.left)}${row("second",x.right)}</div>
    ${tiny(f("خط سبز زیر کارت‌های دست هر بازیکن است.","Green marks cards from that player's hand."))}
    ${bar(bdi(explanation),x.decisive.length?`<bdi dir="ltr">${esc(x.decisive.join(" / "))}</bdi>`:"")}
    ${act("pdCiteHand","plus",f("افزودن مثال به منابع پیش‌نویس","Add example to draft sources"))}</section>`;
   action("pdCiteHand",()=>{
    if(JSON.stringify(request)!==JSON.stringify(read()))return;
    const field=$("#pd-sources"),origin=field.value.trim();
    const line=f("مثال فرضی هولدم · ","Hold’em exercise · ")+x.example+" · "+verdict+" · "+[x.left,x.right].map(o=>kinds[o.kind]+" ("+o.cards.map(face).join(" ")+")").join(" / ");
    if(origin.split("\n").includes(line))return toast(f("مثال قبلاً ثبت شده.","Already added."));
    const updated=[origin,line].filter(Boolean).join("\n");
    if(updated.length>field.maxLength)return toast(f("فضای کافی نیست.","Field full."));
    field.value=updated;field.dispatchEvent(new Event("input",{bubbles:true}));
    toast(f("به پیش‌نویس اضافه شد. هنوز ذخیره نشده.","Added to the unsaved draft."))
   });
   area.scrollIntoView({block:"nearest"})
  })
 }
 function outlineGuide(){
  const topics=board.ownTopics||[];
  const presets=Object.fromEntries([["",f("یکی را انتخاب کن","Choose a topic")],...topics.map((s,i)=>["k"+i,s])]);
  const modes=f({lesson:"آموزش با تمرین",compare:"مقایسهٔ دو انتخاب",story:"داستان",check:"بررسی ادعا"},
                {lesson:"Guided exercise",compare:"Compare two options",story:"Story",check:"Check a claim"});
  return `<details id="pdGuide"><summary>${f("طرح اولیه از موضوع خودم","Outline from my topic")}</summary><div class="pdInset">
   ${tiny(f("موضوع و قالب بالا را وارد کن یا از موضوع‌های پروفایل استفاده کن. این الگوها به آمار نیاز ندارند و امتیاز نمی‌گیرند.","Use the topic and format above or pick a profile topic. These unscored templates work without analytics."))}
   ${topics.length?select("pdPreset",f("موضوع‌های پروفایل","Profile topics"),presets,""):""}
   ${select("pdStoryMode",f("شیوهٔ روایت","Approach"),modes,"lesson")}
   <label class="pdStoryPoints" for="pdPoints">${f("سه نکته برای ساخت روایت (اختیاری)","Three points for narration (optional)")}
    <small id="pdPointsHint"></small>
    <textarea id="pdPoints" dir="auto" rows="4" maxlength="3000" aria-describedby="pdPointsHint"></textarea></label>
   ${bar(act("pdBrief","spark",f("پیش‌نمایش طرح","Preview outline"),"primary"),tiny(f("فقط روی این دستگاه","Local only")))}
   <div id="pdBriefResult" role="status"></div>
  </div></details>`
 }
 function bindGuide(){
  const sheet=$("#pdGuide");if(!sheet)return;
  const topic=$("#pd-topic"),out=$("#pdBriefResult");
  const clear=()=>out.replaceChildren();
  const inputs=()=>({topic:topic.value.trim(),format:val("pd-format"),mode:val("pdStoryMode"),points:val("pdPoints")});
  topic.addEventListener("input",()=>{clear();const preset=$("#pdPreset");if(preset&&preset.value){preset.value="";choices.mount()}});
  $("#pd-format").addEventListener("change",clear);
  const prompts=f({lesson:"گام اول، مثال عملی، نتیجه",story:"شروع ماجرا، نقطهٔ تغییر، پیامد",check:"متن ادعا، شواهد، نتیجه و ابهام‌ها",compare:"انتخاب اول، انتخاب دوم، معیار تصمیم"},
    {lesson:"First step, example, takeaway",story:"Setup, turning point, outcome",check:"Claim, evidence, conclusion and uncertainty",compare:"First choice, second choice, decision rule"});
  function promptPoints(){
   clear();$("#pdPointsHint").textContent=prompts[val("pdStoryMode")]+f(" · هر کدام یک سطر. بدون این سه سطر فقط طرح می‌گیری."," · One per line. Leave empty for an outline only.")
  }
  promptPoints();
  $("#pdPoints").addEventListener("input",()=>{clear();dirty=true});
  $("#pdStoryMode").addEventListener("change",promptPoints);
  on("pdPreset",s=>{
   clear();if(!s.value)return;
   const candidate=board.ownTopics[Number(s.value.slice(1))];
   if(topic.value.trim()&&topic.value!==candidate&&!confirm(f("موضوع فعلی با موضوع انتخابی جایگزین شود؟","Replace the current topic?"))){
    s.value="";choices.mount();return
   }
   topic.value=candidate;topic.dispatchEvent(new Event("change",{bubbles:true}))
  },"onchange");
  action("pdBrief",async()=>{
   const request=inputs();clear();
   if(!request.topic){out.innerHTML=note(f("اول موضوع را وارد کن.","Enter a topic first."));topic.focus();return}
   const r=await api("production_brief",request);
   if(!live()||!sheet.isConnected||JSON.stringify(request)!==JSON.stringify(inputs()))return;
   // Earlier servers may append a second "example" to a finished title.
   if(r.fields.titleB===request.topic+" | تمرین با یک مثال"&&request.topic.includes("مثال"))
    r.fields.titleB=request.topic+" | نوبت تو";
   if(r.fields.titleB===request.topic+" | Try it"&&/\btry it\b/i.test(request.topic))
    r.fields.titleB=request.topic+" | Quiz";
   const allowed=()=>Object.entries(r.fields).filter(([k])=>!val("pd-"+k));
   const possible=allowed();
   const matches=r.total?`<details open><summary>${f("عنوان یا موضوع منطبق","Matching topic or title")} · ${n(r.total)}</summary>
    ${r.matched.map(x=>bar(bdi(x.title),chip(format(x.format)+(x.where==="archive"?f(" · آرشیو"," · Archive"):f(" · میز تولید"," · Projects")),"gold"))).join("")}</details>`:"";
   out.innerHTML=`${matches}
    ${possible.map(([k,t])=>`<div>${tiny(formNames[k])}<p dir="auto">${esc(t)}</p></div>`).join("")}
    ${r.suggestSource?note(f("منبع و تاریخ را در بخش منابع اضافه کن. صحت ادعاها هنوز بررسی نشده.","Add the source and date. Factual claims are still unverified.")):""}
    ${possible.length?act("pdBriefUse","pen",f("پر کردن قسمت‌های خالی","Fill blank fields")):note(f("فیلد خالی مرتبطی باقی نمانده.","No matching blank fields remain."))}
    ${tiny(f("فقط خانه‌های خالی پر می‌شوند. سه نکته بعد از انتقال متن به ویرایشگر در پیش‌نویس قرار می‌گیرند.","Only empty fields are filled. Apply the preview to put the text in your draft."))}`;
   action("pdBriefUse",()=>{
    if(!sheet.isConnected||JSON.stringify(request)!==JSON.stringify(inputs()))return;
    const updated=possible.filter(([k])=>!val("pd-"+k));
    if(!updated.length){clear();return}
    for(const [k,v] of updated)$("#pd-"+k).value=v;
    if(updated.some(([k])=>k==="titleB"||k==="thumbB"))$("#pd-titleB").closest("details").open=true;
    $("#pd-reviewed").checked=false;
    $("#pd-"+updated[0][0]).dispatchEvent(new Event("input",{bubbles:true}));
    clear();sheet.open=false;
    $("#pd-"+updated[0][0]).focus();toast(n(updated.length)+f(" قسمت تکمیل شد. پیش‌نویس هنوز ذخیره نشده."," fields filled. Draft not saved yet."))
   });
   out.scrollIntoView({block:"nearest"})
  })
 }
 function editor(c){
  if(restored)c={...c,...restored.fields};
  if(previewFields)c={...c,...previewFields};
  const field=(k,rows=0)=>rows?area("pd-"+k,formNames[k],c[k]||"",rows):text("pd-"+k,formNames[k],c[k]||"");
  const flag=k=>`<label class="pdCheck"><input id="pd-${k}" type="checkbox" ${c[k]?"checked":""}>${formNames[k]}</label>`;
  const two=(a,b)=>`<div class="pdFields">${a}${b}</div>`;
  return bar(heading("pen",c.id?f("ویرایش پروژه","Edit project"):f("پروژهٔ جدید","New project")),act("pdBack","x",f("بازگشت","Back")))+`<div class="pdMobileSave">${act("pdFastCheck","tick",f("بررسی","Check"))}${act("pdFastSave","tick",f("ذخیرهٔ پروژه","Save project"),"primary")}</div>`+
   scratchBar()+`<div class="pdCols pdEdit"><div>${box(heading("layers",f("۱. موضوع و عنوان","1. Topic & title"))+
    two(field("topic"),select("pd-format",f("قالب","Format"),{long:format("long"),short:format("short"),post:format("post")},c.format||"long"))+
          (c.id?"":outlineGuide())+field("title")+field("thumb")+
    `<details ${c.titleB?"open":""}><summary>${f("نسخهٔ دوم عنوان و تصویر","Alternative title and cover")}</summary><div class="pdInset">${field("titleB")}${field("thumbB")}${act("pdSwap","swap",f("جابه‌جایی دو نسخه","Swap versions"))}</div></details>`)}
   ${box(heading("pen",f("۲. سناریو و روایت","2. Script & narration"))+field("hook",2)+`<div id="pdOpening"><div class="pdTools">${act("pdCheckOpening","play",f("مرور ۳۰ ثانیهٔ اول","Review first 30 seconds"))}<button type="button" id="pdUndoOpening" hidden>${f("برگرداندن روایت قبلی","Restore narration")}</button></div><div id="pdOpeningBody"></div></div>`+field("script",10)+field("cta",2)+field("notes",4))}
   <div id="pdExampleHost">${exampleBox()}</div>
   ${box(heading("cc",f("۳. اطلاعات انتشار","3. Publishing details"))+field("description",5)+field("chapters",3)+tiny(f("مثال  00:00 مقدمه","Example  00:00 Introduction"))+field("tags")+field("sources",3)+act("pdCiteSearch","search",f("یافتن منبع در درس‌ها","Find a lesson to cite"))+`<span id="pdReviewNote" role="status" hidden>${tiny(f("متن تغییر کرده. اول ذخیره کن و نسخهٔ جدید را بازبینی کن.","Copy changed. Save it before review."))}</span>`+flag("captions")+flag("reviewed"))}</div>
   <div class="pdSide">${box(heading("eye",f("۴. بازبینی و ذخیره","4. Review & save"))+
     `<div class="pdCover"><strong id="pdCover"></strong>${icon("play",28)}</div><h3 id="pdCaption" dir="auto"></h3><div id="pdWord"></div>
     ${act("pdCoverTest","eye",f("مقایسهٔ عنوان و تصویر","Compare titles and covers"))}
     <div class="pdTools">${act("pdPreflight","tick",f("بررسی محتوا","Run checks"))}${act("pdSave","tick",f("ذخیرهٔ پروژه","Save project"),"primary")}</div>
     ${tiny(f("نسخهٔ متنی برای ارزیابی خوانایی است. با تغییر متن اصلی، بازبینی باید تکرار شود.","Text mock-up for readability. Recheck after changes to the main copy."))}
     <div id="pdChecks"></div>`)}</div></div>`
 }
 function editorialAudit(k){
  if(!k.audit)return "";
  const a=k.audit;
  const labels=f({placeholder:"جای خالی در متن مانده",length:"عنوان جایگزین بیش از ۱۰۰ نویسه است",same:"دو عنوان تفاوتی ندارند",orphan:"متن تصویر دوم بدون عنوان دوم است",duplicateTag:"برچسب تکراری",outdated:"زیرنویس به روایت قبلی مربوط است",syntax:"زمان یا نام فصل را اصلاح کن",start:"فصل اول باید از صفر شروع شود",order:"زمان فصل باید از قبلی بیشتر باشد",afterTrack:"شروع فصل بعد از آخرین زیرنویس است",afterEstimate:"شروع فصل از زمان تخمینی روایت می‌گذرد",sameChapter:"نام فصل تکرار شده",repeat:"این جمله قبلاً در روایت آمده",missingHook:"جملهٔ شروع در متن روایت نیست. ۳۰ ثانیهٔ اول را مرور کن."},
   {placeholder:"Unfinished placeholder",length:"Alternate title exceeds 100 characters",same:"Both titles are identical",orphan:"Cover B without title B",duplicateTag:"Repeated tag",outdated:"Subtitles belong to an earlier draft",syntax:"Check the time and chapter label",start:"Start the first chapter at zero",order:"Chapter times must increase",afterTrack:"Chapter starts after the last subtitle",afterEstimate:"Chapter exceeds the narration estimate",sameChapter:"Repeated chapter name",repeat:"Repeated sentence in narration",missingHook:"Opening line not found in narration. Review the first 30 seconds."});
  const hint=a.duration?tiny((a.basis==="track"?f("پایان آخرین زیرنویس ","Last subtitle ends at "):f("زمان تخمینی روایت ","Estimated narration "))+n(a.duration)+f(" ثانیه"," seconds")):"";
  if(!a.notices.length)return hint;
  return `<section class="pdAudit">${bar(`<strong>${f("نکات ویرایشی","Editorial notes")}</strong>`,chip(n(a.notices.length),"gold"))}${hint}
     ${a.notices.map(entry=>`<button type="button" class="pdAction" data-pd-fix="${entry.field}" data-line="${entry.line}"><span>${esc(labels[entry.code])}</span>
      <small>${formNames[entry.field]} · ${f("خط ","Line ")}${n(entry.line)} ${icon("pen",13)}</small></button>`).join("")}</section>`
 }
 function focusIssue(key,node){
  const line=Number(node.dataset.line);
  if(!editMode){editMode=true;draw()}
  const field=$("#pd-"+key);
  if(!field)return;
  if(field.closest("details"))field.closest("details").open=true;
  const lines=field.value.split("\n"),before=lines.slice(0,line-1).join("\n");
  field.focus({preventScroll:true});
  field.scrollIntoView({block:"center"});
  const start=before.length+(line>1?1:0);
  field.setSelectionRange(start,start+(lines[line-1]||"").length)
 }
 function checkView(k,editable=true){
  const issues=k.checks.filter(x=>!x.ok),done=k.done,all=k.checks.length;
  return bar(chip(n(done)+f(" از "," of ")+n(all),done===all?"mint":"gold"),tiny(n(k.words)+f(" واژه"," words")+" · "+n(Math.round(k.seconds/6)/10)+f(" دقیقه"," min")))+
    `<div class="pdMeter"><i style="width:${100*done/all}%"></i></div>`+
    (issues.length?issues.map(x=>`<div class="pdRow">${bdi(x.label)}${chip(x.required?f("ضروری","Required"):f("پیشنهاد","Optional"),x.required?"gold":"")}</div>`).join(""):note(f("همهٔ موارد بررسی شده‌اند.","All checks complete.")))+
    (editable?editorialAudit(k):"")+
    (k.hook?note(f("امتیاز ساختار شروع ","Hook structure score ")+n(k.hook.score)+" / "+n(100)):"")+
    k.pairs.map((p,i)=>`<div class="pdInset">${bar(chip(i?"B":"A","blue"),tiny(n(p.characters)+f(" نویسه"," characters")))}<bdi>${esc(p.title)}</bdi>
     ${p.issues.map(note).join("")}
     ${p.duplicates.concat(p.planned).map(z=>note(f("شباهت عنوان ","Title overlap ")+n(z.similarity*100)+"% · "+z.title)).join("")}</div>`).join("")
 }
 function resolveEdit(original,mine,snapshot){
  const current=snapshot.current?.card, editable=current&&!["linked","archived"].includes(current.stage);
  const closed=original.id&&!editable;
  const dialog=$("#pdDiffDialog"), keys=[...Object.keys(board.limits),"format"];
  const fields={reviewed:false,captions:false},conflicts=[],independent=[];
  const normalized=(card,k)=>(card?.[k]||"").replace(/\r\n?/g,"\n").trim();
  for(const key of keys){
   const before=normalized(original,key),local=mine[key],saved=normalized(current,key);
   if(!editable){fields[key]=local;continue}
   if(local===saved){fields[key]=local;continue}
   if(local!==before&&saved!==before){conflicts.push({key,before,local,saved});continue}
   const self=local!==before;
   fields[key]=self?local:saved;
   independent.push({key,self,value:fields[key]})
  }
  const label=k=>k==="format"?f("قالب","Format"):formNames[k];
  const body=(k,v)=>v?esc(k==="format"?format(v):v):f("خالی","Empty");
  const pair=({key,before,local,saved})=>{
   const option=(source,value,title)=>`<div><label class="pdCheck"><input type="radio" name="merge-${key}" value="${source}">${title}</label>
    <div tabindex="0" dir="auto">${body(key,value)}</div></div>`;
   return `<fieldset class="pdCompareField"><legend>${esc(label(key))}</legend>
    <div class="pdFields">${option("local",local,f("نوشتهٔ این پنجره","In this window"))}${option("saved",saved,f("آخرین نسخهٔ ذخیره‌شده","Latest saved"))}</div>
    <details><summary>${f("متن هنگام شروع ویرایش","When editing began")}</summary><div dir="auto" tabindex="0">${body(key,before)}</div></details>
    </fieldset>`
  };
  const message=closed?
    f("پروژه دیگر در صف فعال نیست. فقط یک پیش‌نویس تازه از متن این پنجره می‌توانی بسازی.","This project is no longer active. Only a separate new draft can be opened."):
    editable?f("برای تغییرهای هم‌زمان یک نسخه را انتخاب کن. تغییرهای جداگانه با هم در ویرایشگر باز می‌شوند.","Choose between overlapping changes. Independent changes will be combined in the editor."):
    f("صف در پنجرهٔ دیگری تغییر کرد. متن این پروژه را با فهرست تازه باز کن.","The board changed elsewhere. Reopen this new draft against the latest board.");
  dialog.setAttribute("aria-label",f("بازبینی تغییرهای هم‌زمان","Review concurrent edits"));
  dialog.innerHTML=`<div class="pdDiffTop">${heading("history",f("میز تولید تغییر کرده","Production board changed"),act("pdMergeCancel","x",f("بازگشت","Go back")))}
   ${bar(chip(f("نسخهٔ آغاز ","At start ")+n(board.revision)),chip(f("نسخهٔ فعلی ","Latest ")+n(snapshot.board.revision),"blue"))}
   ${note(message)}
   ${editable?`<p>${bdi(current.title)} · ${stages[current.stage]} · ${current.slot?esc(fmtTime(current.slot.at)):f("بدون موعد","Unscheduled")}</p>`:""}</div>
   <div class="pdDiffBody">
    ${conflicts.map(pair).join("")}
    ${independent.length?`<section class="pdAutoMerge"><strong>${f("تغییرهای بدون تداخل","Independent changes")}</strong>${independent.map(x=>
      `<details class="pdCompareField"><summary>${label(x.key)} · ${x.self?f("این پنجره","This window"):f("ذخیره‌شده","Saved")}</summary><div dir="auto" tabindex="0">${body(x.key,x.value)}</div></details>`).join("")}</section>`:""}
    ${!independent.length&&!conflicts.length&&editable?note(f("در متن و قالب اختلافی نیست. آخرین وضعیت پروژه را بررسی کن.","Text and format agree. Review the current project state.")):""}
    ${note(f("این مرحله چیزی ذخیره نمی‌کند. پس از انتقال، متن و زیرنویس را دوباره بررسی کن. ذخیرهٔ خودکار متن موقت متوقف می‌شود.","Nothing is saved here. Check copy and captions again after transferring. Working-copy autosave will pause."))}
   </div><div class="pdDiffFooter">
    ${act("pdMergeApply","pen",editable?f("مرور نسخهٔ ترکیبی","Review combined draft"):f("باز کردن پیش‌نویس","Open draft"),"primary")}
    ${editable?act("pdMergeFork","plus",f("نوشتهٔ من در پروژه‌ای جدا","My edits in a separate draft")):""}
    <span id="pdMergeStatus" role="status"></span></div>`;
  const chosen=k=>dialog.querySelector('input[name="merge-'+k+'"]:checked')?.value;
  const updateState=()=>{
   const remaining=conflicts.filter(x=>!chosen(x.key)).length;
   $("#pdMergeApply").disabled=!!remaining;
   $("#pdMergeStatus").textContent=remaining?nf(remaining)+f(" انتخاب باقی مانده"," choices left"):""
  };
  for(const input of dialog.querySelectorAll("input"))input.onchange=updateState;
  updateState();on("pdMergeCancel",()=>dialog.close());
  function transfer(fork){
   if(!live()||!dialog.open)return;
   if(!fork)for(const x of conflicts){
    const option=chosen(x.key);if(!option)return;
    fields[x.key]=x[option]
   }
   const next={...(fork?mine:fields),reviewed:false,captions:false};
   dialog.close();clean();
   board=snapshot.board;release=null;archives=null;resetIdeas();
   detail=editable&&!fork?snapshot.current:null;tab="board";editMode=true;previewFields=next;dirty=true;
   draw();scroll();
   $("#pdKeepNote").textContent=detail?
    f("نسخهٔ ترکیبی هنوز ذخیره نشده است. متن را بررسی کن و سپس ذخیره را بزن.","Combined draft is unsaved. Check it before saving."):
    f("این پیش‌نویس جداست. اگر عنوان در صف است، آن را عوض کن.","This draft is separate. Change the title if already in the queue.");
   $("#pd-title").focus({preventScroll:true})
  }
  action("pdMergeApply",()=>transfer(false));action("pdMergeFork",()=>transfer(true));
  dialog.onclose=()=>{dialog.setAttribute("aria-label",f("مقایسهٔ متن","Compare text"));dialog.replaceChildren()};
  dialog.showModal()
 }
 function bindEditor(){
  const c=detail?.card||{};
  function values(){
   const out=Object.fromEntries(Object.keys(board.limits).map(key=>[key,val("pd-"+key)]));
   return {...out,format:val("pd-format"),captions:$("#pd-captions").checked,reviewed:$("#pd-reviewed").checked}
  }
  function preview(){
   const fields=values(),count=(fields.script.normalize("NFKC").replace(/[\u064b-\u065f\u0670\u0640\u200c-\u200f\ufeff]/g,"").match(/[\p{Letter}\p{Number}]+/gu)||[]).length;
   $("#pdCover").textContent=fields.thumb||f("متن تصویر","Cover copy");
   $("#pdCaption").textContent=fields.title||f("عنوان پروژه","Project title");
   $("#pdWord").innerHTML=tiny(n(count)+f(" واژه · حدود "," words · approx. ")+n(Math.round(count*10/(data.profile.wpm||135))/10)+f(" دقیقه"," min"));
   $("#pdChecks").replaceChildren()
  }
  const openingChanged=bindOpening({id:c.id,values,action,api,live,bar,tiny,chip,note,act});
  const track=rememberDraft(c,values);
  const changed=e=>{
   if(e?.target?.id==="pdAuto"||e?.target?.closest("#pdHandTools,#pdGuide"))return;
   dirty=true;track();
   if(!e||["pd-script","pd-hook","pd-format"].includes(e.target?.id))openingChanged();
   if(c.id){
    const changedKey=k=>values()[k].trim()!==(c[k]||"").trim();
    const scriptDiff=changedKey("script")||changedKey("format");
    $("#pd-reviewed").disabled=scriptDiff||["title","hook","thumb","description","chapters","cta","tags","sources"].some(changedKey);
    $("#pd-captions").disabled=scriptDiff;
    for(const k of ["reviewed","captions"])if($("#pd-"+k).disabled)$("#pd-"+k).checked=false;
    $("#pdReviewNote").hidden=!$("#pd-reviewed").disabled
   }
   preview()
  };
  for(const key of Object.keys(board.limits))$("#pd-"+key).maxLength=board.limits[key];
  bindExample();fillExamples();bindGuide();
  const target=$("#pdContent");
  target.oninput=changed;target.onchange=changed;preview();
  if(previewFields&&c.id)changed();
  if(restored&&c.id){const note=$("#pdKeepNote").textContent;changed();$("#pdKeepNote").textContent=note}
  action("pdCoverTest",()=>previewCovers({fields:values(),channel:data.profile.name,edit:key=>{
   const field=$("#pd-"+key);
   if(field.closest("details"))field.closest("details").open=true;
   field.focus();field.scrollIntoView({block:"center"})
  }}));
  action("pdSwap",()=>{
    if(!val("pd-titleB"))return toast(f("ابتدا عنوان دوم را وارد کن.","Enter a second title first."));
    for(const k of ["title","thumb"]){const a=$("#pd-"+k),b=$("#pd-"+k+"B");[a.value,b.value]=[b.value,a.value]}changed()
  });
  action("pdBack",()=>{if(dirty&&!confirm(f("تغییرات کنار گذاشته شود؟","Discard edits?")))return;const wasRestored=!!restored;clean();if(wasRestored||!detail?.card?.id)detail=null;draw()});
  on("pdFastCheck",()=>$("#pdPreflight").click());on("pdFastSave",()=>$("#pdSave").click());
  action("pdPreflight",async()=>{const fields=values();const z=await api("production_preview",{id:c.id,fields});
   if(live()&&JSON.stringify(fields)===JSON.stringify(values())){$("#pdChecks").innerHTML=checkView(z);bind("fix",focusIssue);$("#pdChecks").scrollIntoView({block:"start"})}
  });
  action("pdSave",async()=>{
   const inputs=[...root.querySelectorAll("input:enabled,textarea:enabled,select:enabled")];for(const el of inputs)el.disabled=true;
   const mine=values();
   try{await mutate(c.id?"edit":"new",{id:c.id,fields:mine})}
   catch(e){
    if(!live())return;
    if(!e.review||e.review.channel!==channel||e.review.id!==(c.id??null))throw e;
    resolveEdit(c,mine,e.review)
   }finally{for(const el of inputs)el.disabled=false}
  })
 }
 function trackStats(s){
  const flags=f({overlap:"هم‌پوشانی",brief:"نمایش کوتاه",speed:"خواندن سریع",lines:"بیش از دو خط",wide:"خط بلند"},
    {overlap:"Overlapping",brief:"Brief",speed:"Fast",lines:"More than two lines",wide:"Long line"});
  const compare=s.match;
  return `<div class="pdTrackStats">
    ${bar(chip(s.mode.toUpperCase()+" · "+n(s.count)+f(" بخش"," cues"),"blue"),tiny(f("جابجایی به میلی‌ثانیه ","Offset in ms ")+signed(s.offset)))}
    <bdi dir="ltr">${esc(s.start)} → ${esc(s.end)}</bdi>
    ${compare?(compare.exact?chip(f("ترتیب واژه‌ها یکسان است","Same normalized words"),"mint"):
      chip(f("هم‌پوشانی گروه‌های واژه ","Phrase overlap ")+n(compare.similarity)+"%", "gold")):tiny(f("متن روایت برای مقایسه در دسترس نیست.","No narration to compare."))}
    ${s.changed?note(f("روایت یا قالب تغییر کرده. فایل را با متن تازه دوباره بررسی کن.","Narration or format changed. Preview the file again.")):""}
    ${s.plain?note(f("در نسخهٔ متنی، قالب‌بندی و جای‌گذاری اصلی نمایش داده نمی‌شود.","Formatting and position settings are omitted in the text copy.")):""}
    <div class="pdMetrics">${Object.entries(s.stats).map(([k,v])=>chip(flags[k]+" · "+n(v),"gold")).join("")||chip(f("بدون هشدار خوانایی","No readability alerts"),"mint")}</div>
    ${s.issues.length?`<details><summary>${f("نمونهٔ موارد نیازمند مرور","Items to review")} · ${n(s.issues.length)}</summary>${s.issues.map(v=>`<div class="pdInset">${bar(bdi(v.at),tiny(v.issues.map(k=>flags[k]).join(" · ")))}<p dir="auto">${esc(v.text)}</p></div>`).join("")}</details>`:""}
    ${s.lines.map(q=>`<div class="pdCue"><bdi dir="ltr">${esc(clockMs(q.start))}</bdi><p dir="auto">${esc(q.text)}</p></div>`).join("")}
    </div>`
 }
 function clockMs(ms){
  return [Math.floor(ms/3600000),Math.floor(ms/60000)%60,Math.floor(ms/1000)%60].map(v=>String(v).padStart(2,"0")).join(":")+","+String(ms%1000).padStart(3,"0")
 }
 function mediaPreview(cues,mode,apply){
  const dialog=$("#pdTiming");
  if(!dialog||dialog.open||!cues.length)return;
  const draft=mode==="draft",pending=mode==="preview",shiftAt=pending?Number($("#pdShift").value):0;
  let url="",media=null,frame=0,last=-1,offset=0,position=0,disposed=false;
  const stamp=ms=>{const s=Math.floor(Math.abs(ms)/1000);return (ms<0?"−":"")+[Math.floor(s/3600),Math.floor(s%3600/60),s%60].map(x=>String(x).padStart(2,"0")).join(":")+"."+String(Math.abs(ms)%1000).padStart(3,"0")};
  dialog.innerHTML=`<div class="pdSyncHead">${heading("cc",f("مرور هم‌زمان زیرنویس","Caption timing review"),act("pdCloseTiming","x",f("بستن","Close")))}
    ${bar(chip(draft?f("برآورد از روایت","Estimated timing"):pending?f("پیش از پیوست","Before attaching"):f("زمان فایل پیوست","Attached timing"),draft?"gold":"mint"),tiny(n(cues.length)+f(" بخش"," cues")))}</div>
    <div class="pdSyncBody">
     ${inputFile("pdMediaFile",f("فایل صدا یا ویدیوی روی دستگاه","Local audio or video"),".wav,.mp3,.ogg,.m4a,.mp4,.webm,.mov")}
     ${tiny(f("رسانه داخل مرورگر باز می‌شود. هیچ فایلی از این انتخاب به سرور محلی یا یوتیوب نمی‌رود. پخش با خودت است.","Media stays in this browser. No media file is sent to the local server or YouTube. Start playback manually."))}
     <div id="pdMediaHost"></div><div id="pdSyncText" dir="auto"></div>
     ${bar(`<bdi id="pdSyncClock" dir="ltr"></bdi>`,`<span id="pdSyncIndex"></span>`)}
     <div class="pdTools">${act("pdPrevCue","history",f("بخش قبلی","Previous cue"))}${act("pdNextCue","next",f("بخش بعدی","Next cue"))}
     ${act("pdMinusMs","clock",f("۱۰۰ میلی‌ثانیه زودتر","100 ms earlier"))}${act("pdPlusMs","clock",f("۱۰۰ میلی‌ثانیه دیرتر","100 ms later"))}</div>
     <div id="pdSyncStatus" role="status"></div>
     ${pending?act("pdUseShift","tick",f("انتقال زمان و بررسی دوباره","Apply offset and review again"),"primary"):tiny(f("جابجایی فقط برای این نمایش است. برای تغییر نسخهٔ پیوست، فایل زیرنویس را دوباره بررسی کن.","Offset is temporary. To change the attached track, review its source file again."))}
     ${text("pdCueQuery",f("جست‌وجو در بخش‌ها","Find a cue"),"","search")}
     <div id="pdCueList"></div></div>`;
  const host=$("#pdMediaHost"),file=$("#pdMediaFile"),status=$("#pdSyncStatus"),clock=$("#pdSyncClock");
  const seek=i=>{
   position=Math.max(0,Math.min(cues.length-1,i));
   const ms=Math.max(0,cues[position].start+offset);
   if(media&&media.readyState>=1){media.currentTime=Math.min(media.duration,ms/1000);sync()}
   else paint(position,ms)
  };
  function paint(i,ms){
   clock.textContent=stamp(ms);
   if(last===i&&last!==-1)return;
   last=i;$("#pdSyncText").textContent=i<0?"—":cues[i].text;
   $("#pdSyncIndex").textContent=i<0?f("بین دو بخش","Gap"):n(i+1)+" / "+n(cues.length);
   if(i>=0)position=i;
   $("#pdPrevCue").disabled=position===0&&i!==-1;
   $("#pdNextCue").disabled=position===cues.length-1;
   dialog.querySelector("[aria-current=true]")?.removeAttribute("aria-current");
   dialog.querySelector('[data-pd-cue="'+i+'"]')?.setAttribute("aria-current","true")
  }
  function sync(){
   if(!media||disposed)return;
   const ms=Math.round(media.currentTime*1000),target=ms-offset;
   let lo=0,hi=cues.length;
   while(lo<hi){const mid=(lo+hi)>>1;if(cues[mid].start<=target)lo=mid+1;else hi=mid}
   const i=lo-1;
   position=Math.max(0,i);
   paint(i>=0&&target<cues[i].end?i:-1,ms)
  }
  function tick(){
   cancelAnimationFrame(frame);sync();
   if(media&&!media.paused&&!media.ended&&!disposed)frame=requestAnimationFrame(tick)
  }
  function releaseMedia(){
   cancelAnimationFrame(frame);
   if(media){media.pause();media.removeAttribute("src");media.load();media=null}
   if(url){URL.revokeObjectURL(url);url=""}
   host.replaceChildren()
  }
  function list(){
   const q=norm($("#pdCueQuery").value),take=[];
   for(let i=0;i<cues.length&&take.length<60;i++)if(!q||choices.matchesText(cues[i].text,q))take.push(i);
   const area=$("#pdCueList");
   area.innerHTML=take.map(i=>`<button type="button" class="pdAction" data-pd-cue="${i}" ${last===i?'aria-current="true"':""}><bdi dir="ltr">${stamp(cues[i].start+offset)}</bdi><span dir="auto">${esc(cues[i].text)}</span></button>`).join("")||empty(f("بخشی پیدا نشد.","No matching cues."));
   if(take.length===60)area.insertAdjacentHTML("beforeend",tiny(f("۶۰ نتیجهٔ اول · برای یافتن بخش‌های دیگر عبارت دقیق‌تری وارد کن.","First 60 matches. Narrow your search for more.")));
   area.querySelectorAll("button").forEach(el=>el.onclick=()=>seek(+el.dataset.pdCue))
  }
  function message(){
   const end=cues.at(-1).end+offset,over=media&&Number.isFinite(media.duration)&&end>media.duration*1000+100;
   const invalid=cues[0].start+offset<0||end>86400000||Math.abs(offset+shiftAt)>60000;
   status.innerHTML=bar(chip(f("جابجایی آزمایشی ","Trial shift ")+signed(offset)+f(" میلی‌ثانیه"," ms"),"blue"),bdi(stamp(end)))+
    (invalid?note(f("زمان از محدودهٔ مجاز خارج شده.","Timing outside valid range.")):"")+
    (over?note(f("پایان زیرنویس از مدت رسانه جلوتر رفته.","Last cue extends past the media.")):"");
   if(pending)$("#pdUseShift").disabled=invalid||offset===0
  }
  function shift(step){
   offset+=step;last=-2;list();message();if(media&&media.readyState>=1)sync();else seek(position)
  }
  file.onchange=()=>{
   releaseMedia();const clip=file.files[0];
   if(!clip||!clip.size||!/\.(wav|mp3|ogg|m4a|mp4|webm|mov)$/i.test(clip.name)){
    status.textContent=f("قالب رسانه پشتیبانی نمی‌شود.","Unsupported media format.");return
   }
   const el=document.createElement(/\.(mp4|webm|mov)$/i.test(clip.name)?"video":"audio");
   media=el;url=URL.createObjectURL(clip);el.controls=true;el.preload="metadata";el.playsInline=true;
   el.onloadedmetadata=()=>{if(media===el){message();sync()}};
   el.onplay=tick;el.onseeked=sync;el.ontimeupdate=sync;
   el.onerror=()=>{if(media===el)status.textContent=f("مرورگر نتوانست این فایل را پخش کند.","This browser could not play the file.")};
   el.src=url;host.append(el)
  };
  const dispose=()=>{
   if(disposed)return;disposed=true;observer.disconnect();releaseMedia();dialog.replaceChildren();
   window.removeEventListener("pagehide",dispose)
  };
  const observer=new MutationObserver(()=>{if(!dialog.isConnected)dispose()});
  observer.observe(root,{childList:true});
  window.addEventListener("pagehide",dispose);
  dialog.onclose=dispose;$("#pdCloseTiming").onclick=()=>dialog.close();
  $("#pdMinusMs").onclick=()=>shift(-100);$("#pdPlusMs").onclick=()=>shift(100);
  $("#pdPrevCue").onclick=()=>seek(last<0?position:position-1);
  $("#pdNextCue").onclick=()=>seek(last<0&&position===0&&media&&media.currentTime*1000<cues[0].start+offset?0:position+1);
  $("#pdCueQuery").oninput=list;
  if(pending)$("#pdUseShift").onclick=()=>{dialog.close();apply(offset+shiftAt)};
  dialog.showModal();list();message();seek(0)
 }
 function captionsBox(c,closed){
  const a=detail.track;
  if(c.format==="post"||closed&&!a)return "";
  return box(heading("cc",f("زیرنویس زمان‌دار","Timed captions"),a?chip(f("پیوست محلی","Local copy"),"mint"):"")+
    (a?trackStats(a)+`<div class="pdTools">${a.changed?"":act("pdReviewTimed","play",f("مرور با رسانه","Check with media"))+act("pdTimedSrt","download",f("خروجی SRT","Export SRT"))+act("pdTimedStory","layers",f("نماهای زمان‌دار","Timed shots"))}
    ${closed?"":act("pdDetach","x",f("جدا کردن","Detach"))}</div>`:"")+
    (closed?"":`<details id="pdTrackPanel"><summary>${a?f("بررسی فایل جایگزین","Preview replacement"):f("بررسی فایل SRT یا VTT","Review SRT or VTT")}</summary><div class="pdInset">
    ${tiny(f("فایل UTF-8 را روی این دستگاه انتخاب کن. زمان هر بخش از فایل خوانده می‌شود و متن روایت دست‌نخورده می‌ماند.","Choose a local UTF-8 file. Timings come from the file and your script is preserved."))}
    ${inputFile("pdTrackFile",f("فایل زمان‌دار","Caption file"),".srt,.vtt")}
    ${text("pdShift",f("جابجایی همهٔ بخش‌ها به میلی‌ثانیه","Shift all cues in milliseconds"),"0","number")}
    ${tiny(f("عدد مثبت نمایش را عقب می‌اندازد. برای نیم ثانیه زودتر عدد منفی ۵۰۰ بگذار.","Positive values delay captions. Use −500 to show half a second earlier."))}
    ${act("pdCheckTrack","eye",f("پیش‌نمایش و کنترل زمان","Preview timings"))}
    <div id="pdTrackPreview" aria-live="polite"></div></div></details>`))
 }
 function bindCaptions(c){
  const id=c.id;
  for(const [key,op] of [["pdTimedSrt","timed_srt"],["pdTimedStory","timed_shots"]])
    action(key,async()=>{const doc=await update(op,{id});if(live())displayFile(doc)});
  action("pdDetach",async()=>{if(confirm(f("زیرنویس از این نسخه جدا شود؟ نسخهٔ قبلی در تاریخچه می‌ماند.","Detach local subtitles? A copy remains in project history.")))await mutate("detach_track",{id,confirmed:true})});
  for(const [key,mode] of [["pdReviewDraft","draft"],["pdReviewTimed","timed"]])
   action(key,async()=>{
    const r=await api("production_timing",{id,mode});
    if(!live())return;
    if(r.revision!==board.revision)throw Error(f("پروژه تغییر کرده. دوباره بازش کن.","Project changed. Reopen it."));
    mediaPreview(r.cues,mode)
   });
  if(!$("#pdTrackPanel"))return;
  const file=$("#pdTrackFile"),offset=$("#pdShift"),result=$("#pdTrackPreview");
  const clear=()=>result.replaceChildren();
  file.onchange=clear;offset.oninput=clear;
  offset.min=-60000;offset.max=60000;offset.step=1;
  action("pdCheckTrack",async()=>{
    clear();
    const selected=file.files[0],value=offset.value;
    if(!selected||!selected.size||selected.size>1000000||!/\.(srt|vtt)$/i.test(selected.name))
      return toast(f("فایل SRT یا VTT تا یک مگابایت انتخاب کن.","Choose an SRT or VTT up to 1 MB."));
    if(!value||!offset.checkValidity())return toast(f("جابجایی باید عدد صحیح بین منفی و مثبت ۶۰۰۰۰ باشد.","Use an integer between −60,000 and 60,000."));
    let body;
    try{body=new TextDecoder("utf-8",{fatal:true}).decode(await selected.arrayBuffer())}
    catch{return toast(f("فایل با کدگذاری UTF-8 خوانده نشد.","Could not read UTF-8 text."))}
    const args={id,text:body,offset:Number(value)};
    const a=await api("production_caption_preview",args);
    const valid=()=>live()&&result.isConnected&&file.files[0]===selected&&offset.value===value;
    if(!valid())return;
    const mismatch=a.match&&!a.match.exact;
    result.innerHTML=trackStats(a)+(a.stats.overlap?"":act("pdReviewFile","play",f("تنظیم با صدای نهایی","Align to final media")))+
      tiny(f("آستانه‌های پیشنهادی برای مرور دستی شامل ۱۹ نویسه در ثانیه، ۳۹ نویسه در خط، دو خط و حداقل ۰٫۷ ثانیه است. پیش‌نمایش زمان صدا را بررسی نمی‌کند.","Review hints use 19 characters per second, 39 per line, two lines and at least 0.7 seconds. Audio is not analyzed."))+
      (a.stats.overlap?note(f("ابتدا هم‌پوشانی زمان‌ها را در فایل رفع کن.","Correct overlapping timings in the file first.")):
       (mismatch?`<label class="pdCheck"><input id="pdMismatch" type="checkbox">${f("تفاوت روایت و زیرنویس را دیدم و تأیید می‌کنم.","I reviewed the different wording.")}</label>`:"")+
       act("pdAttach","plus",detail.track?f("جایگزینی نسخهٔ محلی","Replace local copy"):f("پیوست به پروژه","Attach to project"),"primary"));
    action("pdReviewFile",()=>mediaPreview(a.cues,"preview",shift=>{
     if(!valid())return;
     offset.value=String(shift);clear();$("#pdCheckTrack").click()
    }));
    if($("#pdMismatch")){
     $("#pdAttach").disabled=true;
     $("#pdMismatch").onchange=e=>$("#pdAttach").disabled=!e.target.checked
    }
    action("pdAttach",async()=>{
      if(!valid())return;
      file.disabled=true;offset.disabled=true;
      try{await mutate("attach_track",{...args,proof:a.proof,confirmed:true,acknowledged:!!$("#pdMismatch")?.checked})}
      finally{file.disabled=false;offset.disabled=false}
    });
    result.scrollIntoView({block:"nearest"})
  })
 }
 function shotPanel(s){
  if(!s)return "";
  return box(heading("cc",f("سناریوی تصویری","Storyboard"),chip(s.runtime+" · "+n(s.wpm)+f(" واژه در دقیقه"," wpm"),"blue"))+
   bar(chip(n(s.total)+f(" نما"," scenes"),"mint"),tiny(n(s.cues)+f(" بخش زیرنویس"," captions")))+
   tiny(f("زمان‌ها برآوردی‌اند و فقط از متن روایت ساخته شده‌اند. قبل از استفاده با صدای نهایی تطبیق بده.","Estimates use only the narration field. Sync with the final recording before use."))+
   `<details><summary>${f("پیش‌نمایش نماهای آغازین","Preview opening scenes")}</summary>
    ${s.sample.map(v=>`<div class="pdInset"><bdi dir="ltr">${esc(v.time)}</bdi><p dir="auto">${esc(v.text)}</p>${tiny(v.visual)}</div>`).join("")}</details>`+
   (s.wide?note(f("برای خروجی زیرنویس واژه‌های بلندتر از ۳۹ نویسه را کوتاه کن.","Shorten tokens over 39 characters for SRT export.")):"")+
   `<div class="pdTools">${act("pdReviewDraft","play",f("مرور با رسانه","Check with media"))}${act("pdStory","download",f("فهرست نماها","Shot list"))}${s.wide?"":act("pdSrt","cc",f("پیش‌نویس SRT","SRT draft"))}</div>`)
 }
 const criteria=f({day:"بازدید روز اول",week:"بازدید ۷ روز اول",month:"بازدید ۲۸ روز اول",gain:"جذب به‌ازای هزار بازدید",watch:"ساعت تماشا",retention:"میانگین درصد تماشا"},
  {day:"First-day views",week:"First 7 days",month:"First 28 days",gain:"Subscribers per 1,000 views",watch:"Watch hours",retention:"Average percentage viewed"});
 function trialStatus(t){
  const messages=f({unlinked:"منتظر اتصال ویدیوی تازه",format:"قالب ویدیو تأیید نشد",date:"زمان دقیق انتشار موجود نیست",changed:"پیش‌نویس از زمان ثبت تغییر کرده",archived:"پروژه بایگانی شده",historical:"ویدیو تازه‌تر از ثبت معیار نیست",title:"عنوان منتشرشده با عنوان ثبت‌شده فرق دارد",waiting:"موعد سنجش هنوز نرسیده",exact:"در انتظار آمار دقیق در این سن",source:"منبع نمونه با معیار ثبت‌شده فرق دارد",period:"در انتظار گزارش کامل و نمونه‌های هم‌سن"},
   {unlinked:"Waiting for a new upload",format:"Format not verified",date:"Publication time unavailable",changed:"Draft changed after registration",archived:"Archived project",historical:"Not a new upload after registration",title:"Published title differs",waiting:"Checkpoint pending",exact:"Awaiting exact milestone",source:"Reading source differs from the registered target",period:"Awaiting a matching window and peers"});
  const p=t.plan,done=t.state==="graded",label=done?(t.above?f("بالاتر از میانه","Above median"):f("برابر یا کمتر از میانه","At or below median")):messages[t.state];
  const baseline=p.hours?n(p.reference)+f(" بازدید از "," views from ")+n(p.n)+f(" نمونه"," peers")+" · "+(p.source||f("بدون قید منبع","No source lock")):p.source.toUpperCase()+" · "+n(p.days)+f(" روزه"," days");
  return `<div class="pdTrialResult">${bar(`<strong>${esc(criteria[p.key])}</strong>`,chip(label,done?(t.above?"mint":"gold"):"blue"))}
   ${done?`<div class="pdTrialScore"><bdi>${n(t.ratio)}×</bdi><span>${n(t.value)} ${f("در برابر میانهٔ","vs median")} ${n(t.median)} · ${n(t.n)} ${f("نمونه","peers")}</span></div>`:""}
   ${tiny(f("ثبت در ","Registered ")+fmtTime(t.at)+" · "+baseline)}
   ${done?bdi(t.source):t.due?tiny(f("موعد ","Due ")+fmtTime(t.due)):""}</div>`
 }
 function trialPanel(c){
  if(detail.trial)return box(heading("trend",f("معیار ثبت‌شده","Registered target"))+trialStatus(detail.trial)+
   (!c.video&&c.stage!=="archived"?act("pdWithdraw","x",f("لغو معیار","Withdraw target"),"pdClear"):""),"pdTrial");
  if(owner==="demo"||!channel||c.format==="post"||c.video||c.stage!=="ready")return "";
  return box(heading("trend",f("معیار موفقیت","Success target"),chip(f("اختیاری","Optional"),"blue"))+
   note(f("قبل از انتشار یک معیار انتخاب کن. موفقیت یعنی عملکرد بالاتر از میانهٔ ویدیوهای هم‌قالب.","Choose one metric before release. Success means beating the median of same-format uploads."))+
   `<div id="pdTrialTools">${act("pdTrialPlan","layers",f("مقایسهٔ معیارها","Compare targets"))}</div>`,"pdTrial")
 }
 function bindTrial(c){
  const id=c.id;
  action("pdWithdraw",()=>{if(confirm(f("معیار این پروژه لغو شود؟","Withdraw this project’s target?")))return mutate("withdraw_trial",{id,confirmed:true})});
  action("pdTrialPlan",async()=>{
   const preview=await api("production_trial_preview",{id});
   if(!live())return;
   const options=preview.choices.filter(x=>x.eligible),area=$("#pdTrialTools");
   const sample=o=>o.hours?(o.reference>0?f("میانهٔ ","Median ")+n(o.reference):f("نیاز به حداقل ۳ نمونه و میانهٔ مثبت","Needs 3+ peers and a positive median"))+" · "+n(o.n)+f(" نمونه"," peers")+(o.source?" · "+o.source:""):o.source?o.source.toUpperCase()+" · "+n(o.days)+f(" روزه"," days"):f("گزارش کافی نیست","No suitable window");
   area.innerHTML=`<fieldset class="pdMeasures"><legend>${f("انتخاب یک معیار","Choose one target")}</legend>${preview.choices.map(o=>`<label><input type="radio" name="pdMeasure" value="${o.key}" ${!o.eligible?"disabled":o===options[0]?"checked":""}><span>${esc(criteria[o.key])}${tiny(sample(o))}</span></label>`).join("")}</fieldset>`+
     (options.length?`<div id="pdMethod" aria-live="polite"></div>`+note(f("پس از انتشار، ویدیوی تازه را با همین عنوان و قالب وصل کن. تغییر متن، ارزیابی را متوقف می‌کند.","Link a new upload of the same title and format after release. Changes to the draft suspend grading."))+
     act("pdRegister","tick",f("ثبت معیار پیش از انتشار","Register before release"),"primary"):empty(f("فعلاً معیار قابل ثبت نیست.","No targets available yet.")));
   if(options.length){
    const show=()=>{
     const key=area.querySelector("input:checked").value,o=options.find(x=>x.key===key);
     $("#pdMethod").innerHTML=note(o.hours?f("باید از "+n(o.reference)+" بازدید بیشتر شود. فقط آمار دقیق از همان منبع ثبت‌شده پذیرفته می‌شود. منبع بر اساس بیشترین تعداد نمونه انتخاب شد.",uiLocale.format("Beat @1 views. Only exact readings from the registered source count. The source with the largest sample is used.",n(o.reference))):
       f("میانه در اولین گزارش واجد شرایط با همین منبع و طول دوره، از حداقل سه ویدیوی هم‌سن محاسبه می‌شود.","The first eligible window of the same length and source needs at least three age-matched peers.")+
        (key==="gain"?f(" هر ویدیو حداقل ۱۰۰ بازدید لازم دارد."," Each upload needs 100+ views."):""))
    };
    area.onchange=show;show();
    action("pdRegister",()=>mutate("register_trial",{id,measure:area.querySelector("input:checked").value,proof:preview.proof,confirmed:true}))
   }
   area.closest("section").scrollIntoView({block:"start"})
  })
 }
 function project(){
  const c=detail.card,k=detail.check;
  if(editMode)return editor(c);
  const closed=["linked","archived"].includes(c.stage),slot=c.slot||{},origin=c.origin;
  const controls=closed?(c.stage==="linked"?act("pdUnlink","x",f("برداشتن اتصال","Unlink")):btn("stage","writing",f("بازگشت به تولید","Reopen"),"primary","pen")):
    act("pdEdit","pen",f("ویرایش","Edit"),"primary")+(c.stage==="ready"?btn("stage","writing",stages.writing):btn("stage","ready",f("تأیید آمادگی","Mark ready"),"","tick"))+btn("stage","archived",stages.archived);
  const history=detail.versions.map(v=>`<div class="pdRow">${bdi(v.title)}<span>${tiny(fmtTime(v.at))}${btn("restore",v.key,f("مقایسه","Compare"))}</span></div>`).join("");
  const event=board.events.find(x=>x.id===c.id);
  return bar(`<div class="pdTools">${go("board",names.board)}${chip(format(c.format),"blue")}${chip(stages[c.stage],"mint")}</div>`,`<div class="pdTools">${act("pdFiles","layers",f("فایل‌های تدوین","Editing kit"))}${act("pdExport","download",f("ذخیرهٔ بستهٔ تولید","Save production kit"))}</div>`)+
  `<div class="pdCols"><div>
   ${box(`<h2 class="pdBig">${esc(c.title)}</h2><div class="pdTools">${controls}</div>`+
     (origin?.signal?`<details class="pdSignal"><summary>${f("شواهد در زمان انتخاب","Evidence at selection")}</summary><div class="pdInset">${supportTag(origin.signal)}${reasoning(origin.signal)}${tiny(n(origin.signal.measured)+f(" نمونهٔ مستقیم قابل سنجش"," measurable direct examples")+" · "+fmtTime(origin.signal.observed))}</div></details>`:"")+
     (origin?note(goals[origin.goal]+" · "+f("امتیاز اولیه ","Original score ")+n(origin.opportunity)+" · "+f("اطمینان ","Confidence ")+n(origin.certainty)):"")+
     ["titleB","thumb","thumbB","hook","script","cta","description","chapters","tags","sources","notes"].filter(key=>c[key]).map(key=>`<div class="pdText">${tiny(formNames[key])}<p dir="auto">${esc(c[key])}</p></div>`).join(""))}
    ${!closed?box(heading("calendar",f("موعد پروژه · بدون انتشار","Project due date · local only"),event?.conflicts?.length?chip(f("هم‌زمانی","Conflict"),"gold"):"")+
      `<div class="pdFields">${text("pdDay",f("تاریخ","Date"),slot.day||"","date")}${text("pdTime",f("ساعت","Time"),slot.clock||"","time")}</div>`+
      select("pdZone",f("ساعت را به وقت کجا وارد می‌کنی؟","Time zone for this entry"),Object.fromEntries(board.zones.map(k=>[k,k])),slot.zone||board.zone)+
      `<details><summary>${f("ساعت تکراری در پایان تابستان","Repeated daylight-saving hour")}</summary>
       ${select("pdFold",f("نوبت","Occurrence"),{auto:f("خودکار","Automatic"),0:f("اول","First"),1:f("دوم","Second")},slot.fold??"auto")}</details>`+
      (origin?.set?`<label class="pdCheck"><input id="pdBatch" type="checkbox">${f("همهٔ موارد این بسته با فاصلهٔ روزانه","Plan the bundle, one per day")} · ${n(origin.size||5)}</label>`:"")+
      (event?.coincidences?note(f("برای همین روز در برنامه‌ریزی هفتگی نیز برنامه داری.","There is also a day-only plan for this channel date.")):"")+
      (event?`<div dir="ltr" class="pdTimes">${tiny(event.local+" · "+board.zone)}${board.zone===board.channelZone?"":tiny(event.channel+" · "+board.channelZone)}</div>`:"")+
      `<div id="pdPlanPreview" role="status"></div>`+bar(act("pdPlan","calendar",f("ثبت در تقویم","Save plan"),"primary"),event?act("pdClearPlan","x",f("برداشتن موعد","Clear time")):"")):""}
    ${history?box(heading("history",f("نسخه‌های قبلی","Previous versions"))+history):""}
   </div><div>${trialPanel(c)}${captionsBox(c,closed)}${shotPanel(detail.story)}${box(heading("tick",f("آمادگی تولید","Production checks"))+checkView(k,!closed))}
   ${!data.blankRehearsal&&c.format!=="post"&&c.stage!=="archived"?box(heading("pulse",names.review)+note(f("تنها ویدیوی همین کانال با همان قالب قابل اتصال است.","Link an upload of the same format on this channel."))+
     (c.video?btn("outcome",c.video,f("دیدن نتیجه","View outcome")):act("pdLinkList","layers",f("انتخاب ویدیوی منتشرشده","Pick released video")))+`<div id="pdLinkTools"></div>`):""}</div></div>`
 }

 function displayFile(doc){
  const el=$("#pdOutput");
  el.innerHTML=box(heading("tick",f("فایل محلی آماده است","Local file ready"))+`<bdi dir="ltr">${esc(doc.path)}</bdi>`+
   (doc.content?`<details><summary>${f("پیش‌نمایش بسته","Preview kit")}</summary>${pre(doc.content)}</details>`:""));
  el.scrollIntoView({block:"start"})
 }
 function bindEditingKit(id){
  action("pdFiles",async()=>{
   const r=await api("production_files",{id});
   if(!live())return;
   if(r.revision!==board.revision)throw Error(f("پروژه تغییر کرده. دوباره بازش کن.","Project changed. Open again."));
   const dialog=$("#pdFileList");
   const parts=f({copy:"متن و مشخصات اصلی",voice:"روایت خالص",shots:"فهرست نماها",captions:"زیرنویس"},
    {copy:"Main copy and metadata",voice:"Narration only",shots:"Shot list",captions:"Subtitles"});
   const warnings=f({unreviewed:"محتوا هنوز تأیید نشده.",silent:"متن روایت وجود ندارد.",notChecked:"بازبینی نهایی زیرنویس انجام نشده.",stale:"پیوست قبلی به متن فعلی نمی‌خورد و کنار گذاشته شد.",estimate:"زمان نماها و زیرنویس تخمینی است.",invalid:"زیرنویس تخمینی قابل ساخت نبود. متن را بررسی کن."},
    {unreviewed:"Editorial review pending.",silent:"No narration.",notChecked:"Subtitle review pending.",stale:"The old track no longer matches and has been omitted.",estimate:"Shots and captions use estimates.",invalid:"Draft subtitles unavailable. Review narration."});
   const size=value=>n(Math.ceil(value/1024*10)/10)+f(" کیلوبایت"," KB");
   dialog.innerHTML=`<div class="pdSyncHead">${heading("download",f("فایل‌های تدوین","Editing kit"),act("pdExitFiles","x",f("بستن","Close")))}</div>
    <div class="pdSyncBody">${tiny(f("فقط فایل‌های انتخابی با همین متن در ZIP محلی قرار می‌گیرند. یادداشت داخلی، منابع، سابقهٔ پروژه و رسانه‌های انتخابی وارد نمی‌شوند.","Only selected text files enter the local ZIP. Internal notes, sources, version history and media stay out."))}
     ${r.warnings.length?`<div class="pdCounterNote">${esc(r.warnings.map(x=>warnings[x]).join(" "))}</div>`:""}
     ${r.files.map(x=>`<div class="pdFile">${bar(`<label class="pdCheck"><input class="pdPart" type="checkbox" checked value="${esc(x.part)}">${esc(parts[x.part])}</label>`,tiny(size(x.size)))}
       <details><summary><bdi dir="ltr">${esc(x.name)}</bdi> · ${f("مشاهدهٔ متن","View text")}</summary><pre dir="auto">${esc(x.text)}</pre></details></div>`).join("")}
     ${tiny(f("روایت خالص فقط شامل فیلد متن روایت است. جملهٔ شروع و دعوت پایانی در فایل مشخصات هستند.","Narration is the script field alone. The opening and closing lines are in the copy file."))}
     ${bar(act("pdBuildKit","download",f("ذخیرهٔ ZIP روی دستگاه","Save ZIP locally"),"primary"),`<small id="pdKitSize" role="status"></small>`)}
     <div id="pdKitResult" role="status"></div>
    </div>`;
   const picks=[...dialog.querySelectorAll(".pdPart")],selected=()=>picks.filter(x=>x.checked).map(x=>x.value);
   function updateCount(){
    const keys=selected(),total=r.files.filter(x=>keys.includes(x.part)).reduce((acc,x)=>acc+x.size,0);
    $("#pdBuildKit").disabled=!keys.length;
    $("#pdKitSize").textContent=n(keys.length)+f(" فایل · پیش از فشرده‌سازی "," files · before compression ")+size(total)
   }
   for(const el of picks)el.onchange=updateCount;
   updateCount();$("#pdExitFiles").onclick=()=>dialog.close();
   dialog.onclose=()=>dialog.replaceChildren();
   $("#pdBuildKit").onclick=()=>guard(async()=>{
    const parts=selected(),area=$("#pdKitResult");
    if(!parts.length)return;
    const controls=[...picks,$("#pdBuildKit"),$("#pdExitFiles")];
    controls.forEach(x=>x.disabled=true);
    dialog.oncancel=e=>e.preventDefault();
    try{
     const doc=await update("editing_kit",{id,parts,proof:r.proof,confirmed:true});
     if(!live())return;
     area.innerHTML=heading("tick",f("بستهٔ تدوین ذخیره شد","Editing kit saved"),chip(n(doc.count)+f(" فایل"," files"),"mint"))+`<bdi class="pdFolder" dir="ltr">${esc(doc.path)}</bdi>`;
     area.scrollIntoView({block:"nearest"})
    }catch(e){area.textContent=e.message}
    finally{controls.forEach(x=>x.disabled=false);dialog.oncancel=null}
   });
   dialog.showModal()
  })
 }
 function bindSchedule(id){
  const area=$("#pdPlanPreview");if(!area)return;
  let generation=0,timer;
  const args=()=>({id,day:val("pdDay"),clock:val("pdTime"),zone:val("pdZone"),fold:val("pdFold"),batch:!!$("#pdBatch")?.checked});
  const pretty=z=>({"Europe/Stockholm":f("استکهلم","Stockholm"),"Asia/Tehran":f("تهران","Tehran")})[z]||z;
  function show(x,d){
   area.innerHTML=`<section class="pdSchedule">${bar(`<strong>${f("پیش‌نمایش موعد","Schedule preview")}</strong>`,chip(n(x.times.length)+f(" پروژه"," projects"),x.conflicts?"gold":"blue"))}
    ${x.times.map(item=>`<div class="pdSlot">${x.times.length>1?bdi(item.title):""}
      ${item.times.map((v,i)=>`<div class="pdClock">${bdi(pretty(v.zone))}<bdi dir="ltr">${esc(v.day)}</bdi>${v.day.slice(0,10)!==item.times[0].day.slice(0,10)?chip(f("روز متفاوت","Date shift"),"gold"):""}</div>`).join("")}
      ${item.conflicts.length?`<div class="pdCounterNote">${esc(f("فاصله کمتر از یک ساعت با ","Within an hour of ")+item.conflicts.join(" · "))}</div>`:""}
      ${item.dayPlans?tiny(n(item.dayPlans)+f(" برنامهٔ بدون ساعت برای همین روز در منطقهٔ کانال"," day-only plans on this channel date")):""}</div>`).join("")}
    ${x.alternatives.length?tiny(f("زمان‌های بدون تداخل در همان روز به وقت ","Nearby times clear of timed plans in ")+pretty(d.zone))+`<div class="pdTools">${x.alternatives.map((a,i)=>btn("time",i,a.clock,"","clock")).join("")}</div>`:""}
    ${tiny(f("تنها روی این دستگاه ثبت می‌شود. هیچ ویدیویی زمان‌بندی نمی‌شود.","Local plan only. No YouTube schedule is created."))}</section>`;
   area.querySelectorAll("[data-pd-time]").forEach(b=>b.onclick=()=>{
    if(waiting)return;
    const a=x.alternatives[Number(b.dataset.pdTime)];
    $("#pdTime").value=a.clock;
    $("#pdFold").value=a.fold;$("#pdFold").dispatchEvent(new Event("change",{bubbles:true}))
   })
  }
  async function preview(d){
   const current=++generation;
   const valid=()=>current===generation&&live()&&area.isConnected&&JSON.stringify(d)===JSON.stringify(args());
   try{
    const x=await api("production_slot_preview",{channel_id:channel,expected:board.revision,...d});
    if(!valid())return;
    show(x,d);return x
   }catch(e){if(valid())area.innerHTML=`<div class="pdCounterNote">${esc(e.message)}</div>`}
  }
  function queue(){
   ++generation;clearTimeout(timer);area.replaceChildren();
   const d=args();if(!d.day||!d.clock)return;
   timer=setTimeout(()=>{if(live()&&area.isConnected)preview(d)},250)
  }
  for(const key of ["pdDay","pdTime","pdZone","pdFold","pdBatch"]){
   $("#"+key)?.addEventListener("change",queue);
   $("#"+key)?.addEventListener("input",queue)
  }
  action("pdPlan",async()=>{
   clearTimeout(timer);
   const d=args(),x=await preview(d);
   if(!x){area.scrollIntoView({block:"nearest"});return}
   if(x.conflicts||d.batch){
    area.scrollIntoView({block:"nearest"});
    if(!confirm((x.conflicts?f("موعد نزدیک دیگری وجود دارد. ","There are nearby plans. "):"")+f("تعداد پروژه برای ثبت محلی ","Projects to schedule locally ")+n(x.times.length)+f("، ادامه می‌دهی؟",". Continue?")))return
   }
   await mutate("slot",d);week=0
  });
  action("pdClearPlan",()=>{if(confirm(f("موعد این پروژه از تقویم محلی برداشته شود؟","Remove this local time?")))return mutate("slot",{id,day:"",clock:"",zone:board.zone})})
 }
 async function compareRevision(version){
  const c=detail.card,id=c.id,doc=await api("production_revision",{id,version});
  if(!live()||detail?.card?.id!==id)return;
  if(doc.revision!==board.revision)throw Error(f("پروژه تغییر کرده. بازخوانی کن.","The board changed. Reload first."));
  const dialog=$("#pdDiffDialog");
  const names={...formNames,...f({stage:"وضعیت پروژه",format:"قالب",slot:"موعد",trial:"هدف ثبت‌شده",track:"فایل زیرنویس",video:"اتصال به ویدیو"},
   {stage:"Stage",format:"Format",slot:"Calendar slot",trial:"Registered goal",track:"Caption file",video:"Linked upload"})};
  function pair(q){
   const a=Array.from(q.previous),b=Array.from(q.current);
   let from=0,end=0;
   while(from<a.length&&from<b.length&&a[from]===b[from])from++;
   while(end<Math.min(a.length,b.length)-from&&a[a.length-1-end]===b[b.length-1-end])end++;
   const cell=(label,s)=>`<div><small>${label}</small><div dir="auto" tabindex="0">${s.length?esc(s.slice(0,from).join(""))+
    "<mark>"+esc(s.slice(from,s.length-end).join(""))+"</mark>"+esc(s.slice(s.length-end).join("")):f("خالی","Empty")}</div></div>`;
   return `<section class="pdCompareField"><label class="pdCheck">${doc.editable?`<input type="checkbox" value="${esc(q.field)}">`:""}${names[q.field]}</label>
    <div class="pdFields">${cell(f("فعلی","Current"),b)}${cell(f("قبلی","Previous"),a)}</div></section>`
  }
  dialog.innerHTML=`<div class="pdDiffTop">${heading("history",f("مقایسه با نسخهٔ قبلی","Compare revisions"),act("pdDiffClose","x",f("بستن","Close")))}
    ${bar(bdi(fmtTime(doc.at)),chip(stages[doc.stage]+" · "+format(doc.format),"blue"))}
    ${note(f("اول و آخر مشترک دو متن بدون رنگ است. متن قدیمی هر بخش انتخابی را می‌توان در ویرایشگر باز کرد.","Shared beginnings and endings are unmarked. Select past text to open it in the editor."))}
   </div><div class="pdDiffBody">
   ${doc.changes.length?`<div class="pdCounterNote">${esc(f("تغییرهای دیگر در بازیابی کامل","Other changes on full restore")+" · "+doc.changes.map(k=>names[k]).join(" · "))}</div>`:""}
   ${doc.fields.map(pair).join("")||note(f("تفاوت متنی ندارند.","No text changes."))}
   ${doc.editable?"":note(f("برای تغییر متن، ابتدا پروژه را به صف برگردان.","Reopen the project to edit individual fields."))}
   </div>
   <div class="pdDiffFooter">${doc.fields.length&&doc.editable?act("pdDiffUse","pen",f("انتقال انتخاب‌ها به ویرایشگر","Edit selected text"),"primary"):""}
    ${act("pdDiffFull","history",f("بازیابی کل نسخه","Restore entire version"))}</div>`;
  const inputs=[...dialog.querySelectorAll('input[type="checkbox"]')];
  const selected=()=>inputs.filter(b=>b.checked).map(b=>b.value);
  const state=()=>{if($("#pdDiffUse"))$("#pdDiffUse").disabled=!selected().length};
  for(const b of inputs)b.onchange=state;
  state();
  on("pdDiffClose",()=>dialog.close());
  action("pdDiffUse",()=>{
   const keys=selected();if(!keys.length)return;
   const source=Object.fromEntries(doc.fields.filter(q=>keys.includes(q.field)).map(q=>[q.field,q.previous]));
   dialog.close();previewFields=source;editMode=true;dirty=true;draw();
   const field=$("#pd-"+keys[0]);field?.closest("details")?.setAttribute("open","");
   field?.focus();field?.scrollIntoView({block:"center"})
  });
  action("pdDiffFull",async()=>{
   if(!confirm(f("کل پروژه شامل وضعیت، موعد، زیرنویس و اتصال ویدیو به نسخهٔ قبلی برگردد؟ نسخهٔ فعلی در تاریخچه می‌ماند.","Restore all project fields including stage, slot, captions and upload link? Current version stays in history.")))return;
   dialog.close();await mutate("restore",{id,version})
  });
  dialog.onclose=()=>dialog.replaceChildren();
  dialog.showModal();
  for(const mark of dialog.querySelectorAll("mark")){
   const area=mark.parentElement;area.scrollTop=Math.max(0,mark.getBoundingClientRect().top-area.getBoundingClientRect().top-50)
  }
 }
 function bindDetail(){
  const c=detail.card,id=c.id;
  bindCaptions(c);bindTrial(c);bind("fix",focusIssue);
  action("pdEdit",()=>{editMode=true;draw();scroll()});
  bind("stage",stage=>mutate("stage",{id,stage},stage==="archived"));
  bind("restore",compareRevision);
  bindSchedule(id);bindEditingKit(id);
  for(const [key,op] of [["pdExport","export"],["pdStory","story"],["pdSrt","subtitles"]])
    action(key,async()=>{const doc=await update(op,{id});if(live())displayFile(doc)});
  action("pdLinkList",()=>linkPanel(id));
  action("pdUnlink",()=>mutate("link",{id,video:null}));
  bind("outcome",async key=>{await selectTab("review");const target=document.getElementById("release-"+key);if(target){target.open=true;target.scrollIntoView({block:"start"})}})
 }
 function calendarView(){
  const day=new Date(board.today+"T12:00:00Z");
  day.setUTCDate(day.getUTCDate()+7*week);
  const items=[];
  for(let i=0;i<7;i++){
   const stamp=day.toISOString().slice(0,10),events=board.events.filter(x=>x.local.startsWith(stamp));
   const label=day.toLocaleDateString(f("fa-IR-u-ca-gregory","en-GB"),{weekday:"short",day:"numeric",month:"short",timeZone:"UTC"});
   items.push(`<div class="pdDay ${stamp===board.today?"isToday":""}"><small>${esc(label)}</small><strong>${n(events.length)}</strong>${events.map(x=>`<button data-pd-open="${x.id}" title="${esc(x.title)}"><time dir="ltr" title="${esc(board.zone)}">${esc(x.local.slice(11))}</time><span>${esc(x.title)}</span></button>`).join("")}</div>`);
   day.setUTCDate(day.getUTCDate()+1)
  }
  return box(heading("calendar",f("تقویم پروژه‌ها · هفت روز","Project calendar · 7 days"),act("pdCalendarCheck","calendar",f("پیش‌نمایش خروجی تقویم","Preview calendar export")))+
   bar(`<div class="pdTools">${btn("week","-1",f("هفتهٔ قبل","Previous"))}${btn("week","0",f("امروز","Today"))}${btn("week","1",f("هفتهٔ بعد","Next"))}</div>`,chip(f("به وقت دستگاه · ","Device time · ")+board.zone,"mint"))+
   `<div class="pdWeek">${items.join("")}</div>`+tiny(f("در پیش‌نمایش، هفت روز نمایشی انتخاب می‌شود. می‌توانی موعدهای دیگر را هم اضافه کنی. فاصلهٔ زیر یک ساعت علامت می‌خورد.","The preview starts with this seven-day window selected. You can add other dates. Plans within one hour are flagged.")))+
   '<section id="pdCalendarPreview" class="pdBox" hidden></section>'+
   box(heading("clock",f("همهٔ موعدها","All plans"),chip(n(board.events.length)))+
    (board.events.map(x=>`<button data-pd-open="${x.id}" class="pdRow pdAction"><span>${chip(format(x.format),"blue")}${bdi(x.title)}${x.conflicts.length?chip(f("هم‌زمانی","Conflict"),"gold"):""}${x.overdue?chip(f("موعد گذشته","Overdue"),"gold"):""}${x.coincidences?chip(f("روز مشترک","Same date"),"lav"):""}</span><div dir="ltr" class="pdTimes">${tiny(x.local+" · "+board.zone)}${board.zone===board.channelZone?"":tiny(x.channel+" · "+board.channelZone)}</div></button>`).join("")||
      empty(f("تاریخ و ساعت را در صفحهٔ پروژه تعیین کن.","Pick a date and time inside a project.")))+go("board",names.board))+
    (board.packages.length?box(heading("layers",f("بسته‌های بدون ساعت","Day-only packages"),act("pdDayPlans","calendar",f("برنامه‌ریزی هفتگی","Weekly planner")))+
      note(f("تاریخ‌ها بر اساس ساعت کانال هستند و در فایل ICS قرار نمی‌گیرند. «روز مشترک» یعنی هر دو تقویم برای یک روز محتوا دارند.","Dates use the channel time zone and stay out of ICS. Same date means both calendars have a plan for that day.")+" · "+board.channelZone)+
      board.packages.map(x=>`<details><summary>${esc(x.title)} · ${bdi(x.start)}</summary>${productionSlots(x.slots)}</details>`).join("")):"")
 }
 function bindWeek(){
  on("pdDayPlans",()=>$("#nav4").click());
  bind("week",k=>{week=k==="0"?0:week+Number(k);draw()});
  action("pdCalendarCheck",async()=>{
   const preview=await api("production_calendar_preview",{expected:board.revision,channel_id:channel});
   if(!live())return;
   const panel=$("#pdCalendarPreview"),rows=preview.events;
   const start=new Date(board.today+"T12:00:00Z");
   const day=i=>new Date(start.getTime()+(week*7+i)*86400000).toISOString().slice(0,10);
   const within=v=>v.local.slice(0,10)>=day(0)&&v.local.slice(0,10)<=day(6);
   const showTimes=x=>`<div class="pdTimes" dir="ltr">${tiny(x.local+" · "+board.zone)}${board.zone===board.channelZone?"":tiny(x.channel+" · "+board.channelZone)}${tiny(new Date(x.at*1000).toISOString().slice(0,16).replace("T"," ")+" UTC")}</div>`;
   panel.hidden=false;
   panel.innerHTML=heading("calendar",f("انتخاب موعدهای تقویم","Select calendar events"),act("pdCalendarClose","x",f("بستن","Close")))+
    note(f("هر ردیف انتخابی یک رویداد پیشنهادی ۳۰ دقیقه‌ای است. فقط عنوان و زمان وارد تقویم می‌شوند. موعدهای گذشته و متصل به ویدیو کنار گذاشته شدند","Each selection is a tentative 30-minute event with its title and time. Past and linked items omitted")+" · "+n(preview.omitted))+
    (rows.length?`<div class="pdTools">${act("pdThisWeek","calendar",f("هفت روز نمایشی","Visible week")+" · "+n(rows.filter(within).length))}
     ${act("pdAllDates","tick",f("همهٔ آینده","All upcoming")+" · "+n(rows.length))}
     ${act("pdNoDates","x",f("پاک کردن انتخاب","Clear selection"))}</div>
     <div class="pdCalRows">${rows.map((x,i)=>`<label>
      <input type="checkbox" data-row-date="${i}" ${within(x)?"checked":""}>
      <span>${bdi(x.title)} <small>${esc(format(x.format))}</small>${x.conflicts.length?chip(f("فاصله کمتر از یک ساعت","Within one hour"),"gold"):""}</span>
      ${showTimes(x)}</label>`).join("")}</div>
     ${bar('<div id="pdCalCount" role="status"></div>',data.rehearsal?chip(f("تمرین · بدون ذخیرهٔ فایل","Practice · file saving is off"),"blue"):act("pdICS","download",f("ذخیرهٔ انتخاب‌ها در ICS","Save selected ICS"),"primary"))}`:empty(f("هیچ موعد آینده‌ای برای خروجی پیدا نشد.","There are no upcoming plans to export.")));
   on("pdCalendarClose",()=>{panel.replaceChildren();panel.hidden=true;$("#pdCalendarCheck").focus()});
   panel.scrollIntoView({block:"start"});$("#pdCalendarClose").focus({preventScroll:true});
   if(!rows.length)return;
   const picks=[...panel.querySelectorAll("input[data-row-date]")];
   const selected=()=>rows.filter((x,i)=>picks[i].checked);
   function count(){
    const items=selected();
    const ids=new Set(items.map(x=>x.id));
    const conflicts=items.filter(x=>x.conflicts.some(id=>ids.has(id))).length;
    $("#pdCalCount").innerHTML=chip(n(items.length)+f(" انتخاب"," selected"),"mint")+(conflicts?" "+chip(n(conflicts)+f(" موعد نزدیک به هم"," closely spaced events"),"gold"):"");
    if($("#pdICS"))$("#pdICS").disabled=!items.length
   }
   function choose(test){picks.forEach((v,i)=>v.checked=test(rows[i]));count()}
   on("pdThisWeek",()=>choose(within));on("pdAllDates",()=>choose(()=>true));on("pdNoDates",()=>choose(()=>false));
   picks.forEach(v=>v.onchange=count);count();
   if(!data.rehearsal)action("pdICS",async()=>{
    const selection=selected().map(x=>({id:x.id,proof:x.proof}));
    if(!selection.length)return;
    const doc=await update("calendar",{selection});if(live())displayFile(doc)
   })
  })
 }
 const matchLabels=f({exact:"عنوان یکسان",main:"بخش اصلی عنوان یکسان",alternate:"عنوان جایگزین",other:"عنوان متفاوت"},
   {exact:"Same title",main:"Same main title",alternate:"Alternate title",other:"Different title"});
 function recommendedLinks(){
  const groups=release.suggestions||[];
  if(!groups.length)return "";
  const videos=new Map(release.videos.map(x=>[x.id,x]));
  return box(heading("layers",f("اتصال‌های پیشنهادی","Suggested links"),chip(n(groups.length),"blue"))+
   note(f("این ویدیوها بعد از ایجاد پروژه ثبت شده‌اند. عنوان و قالب را بررسی کن. فقط با انتخاب خودت به پروژه وصل می‌شوند.","These uploads follow project creation. Check title and format. No project will be linked automatically."))+
   groups.map((group,i)=>`<div class="pdMatchBlock">${bar(bdi(group.title),group.ambiguous?chip(f("چند تطبیق احتمالی","Ambiguous"),"gold"):"")}
    ${group.matches.map((m,j)=>`<div class="pdRow">${upload(videos.get(m.video))}
      <span>${chip(matchLabels[m.reason],"blue")}${tiny(fmtTime(videos.get(m.video).published))}${btn("suggestion",i+"-"+j,f("بررسی اتصال","Review link"),"","eye")}</span></div>`).join("")}</div>`).join(""))
 }
 async function linkPanel(id,preferred){
   const r=await api("production_link_options",{id});
   if(!live())return;
   if(board.revision!==r.revision)throw Error(f("پروژه تغییر کرده. دوباره بازش کن.","Project changed. Open again."));
   const opts=r.options;
   if(preferred&&!opts.some(x=>x.id===preferred&&x.candidate))throw Error(f("این پیشنهاد تغییر کرده. دوباره فهرست را بررسی کن.","This suggestion changed. Review the list again."));
   const el=$("#pdLinkTools");
   el.innerHTML=opts.length?select("pdVideo",f("ویدیو","Upload"),Object.fromEntries(opts.map(v=>[v.id,v.title])),preferred||opts[0].id)+
     `<div id="pdLinkPreview"></div>`+act("pdLink","tick",f("ثبت اتصال محلی","Link locally"),"primary"):empty(f("ویدیوی قابل اتصال نداریم.","No matching uploads."));
   if(opts.length){
    const show=()=>{
     const v=opts.find(x=>x.id===val("pdVideo"));
     const status=v.state==="old"?f("در آرشیو قبلی یا قبل از ثبت پروژه","Known or older upload"):v.state==="date"?f("زمان انتشار تأیید نشده","Unconfirmed release time"):f("تازه‌تر از ثبت","After registration");
     $("#pdLinkPreview").innerHTML=upload(v)+bar(chip(status,v.state==="new"?"mint":"gold"),chip(matchLabels[v.reason||"other"],v.candidate?"blue":""))+
      bar(bdi(v.id),tiny(fmtTime(v.published)))+
      (v.trial&&(v.state!=="new"||v.reason!=="exact")?note(f("این اتصال شرط زمان یا عنوان معیار ثبت‌شده را ندارد. نتیجه‌ای برای آن محاسبه نمی‌شود.","This upload fails the registered time or title check. It cannot be graded.")):"")+
      tiny(f("شناسه و عنوان را بررسی کن. این اتصال فقط در برنامهٔ محلی ثبت می‌شود.","Check the ID and title. Linking affects only the local workspace."))
    };
    $("#pdVideo").onchange=show;show();
    action("pdLink",()=>mutate("link",{id,video:val("pdVideo")}))
   }
   mount();el.scrollIntoView({block:"nearest"})
 }
 const elapsed=s=>n(Math.floor(s/60))+f(" دقیقه"," min")+(s%60?f(" و "," ")+n(s%60)+f(" ثانیه"," sec"):"");
 function targetList(){
  const rows=release.upcoming||[];
  if(!rows.length)return "";
  const lookup=new Map(release.videos.map(v=>[v.id,v]));
  const day=new Intl.DateTimeFormat(f("fa-IR-u-ca-gregory","en-GB"),{timeZone:board.zone,weekday:"short",day:"numeric",month:"short"});
  const clock=new Intl.DateTimeFormat(f("fa-IR-u-ca-gregory","en-GB"),{timeZone:board.zone,hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
  const byDay=new Map();
  for(const row of rows){
   const key=day.format(row.due*1000);
   if(!byDay.has(key))byDay.set(key,[]);
   byDay.get(key).push(row)
  }
  const first=rows[0];
  return `<details id="pdTargets"><summary>
   <span>${icon("calendar",18)}${f("موعدهای سنجش تا ۷۲ ساعت آینده","Measurements in the next 72 hours")} ${chip(n(rows.length),"mint")}</span>
   <span>${bdi(fmtTime(first.due))} ${icon("down",16)}</span></summary>
   <div class="pdTargetDeck">
    ${note(f("پنجره‌های باز و موعدهای بدون نمونه بر اساس تاریخ انتشار محاسبه شده‌اند. برای دیدن جزئیات، یک ردیف را انتخاب کن. اجرای پایش و زمان ثبت قطعی نیست.","Open windows and unmeasured targets use publication timestamps. Select a row to inspect the upload. Neither monitoring nor collection at that time is guaranteed.")+" · "+board.zone)}
    ${[...byDay.entries()].map(([key,group])=>`<div class="pdTargetDay">
      ${bar(`<strong>${esc(key)}</strong>`,tiny(n(group.length)+f(" موعد"," targets")))}
      ${group.map(t=>{
       const video=lookup.get(t.id);
       const label=t.hours<24||t.hours===48?n(t.hours)+f(" ساعت","h"):n(t.hours/24)+f(" روز","d");
       return `<button type="button" class="pdTargetRow" data-pd-target="${esc(t.id)}" data-age="${t.hours}">
         <time dir="ltr">${clock.format(t.due*1000)}</time>
         <span>${bdi(video.title)}${tiny(format(video.format))}</span>
         ${chip(label,t.state==="open"?"mint":"blue")}
         ${t.state==="open"?chip(f("اکنون باز","Open"),"mint"):icon("next",14)}
        </button>`
      }).join("")}
    </div>`).join("")}
   </div>
  </details>`
 }
 const ages=f({1:"۱ ساعت",6:"۶ ساعت",24:"۲۴ ساعت",48:"۴۸ ساعت",168:"۷ روز",336:"۱۴ روز",672:"۲۸ روز"},{1:"1h",6:"6h",24:"24h",48:"48h",168:"7d",336:"14d",672:"28d"});
 const age=k=>ages[k];
 function choosePair(list){
  if(list.length<2)return "";
  const eligible=list.filter(v=>["long","short"].includes(v.format)&&v.milestones["24"].state==="exact");
  const value=v=>v.measures.find(m=>m.hours===24)?.views||0;
  eligible.sort((a,b)=>value(b)-value(a));
  const sourceOf=v=>v.measures.find(m=>m.hours===24&&!m.approx)?.source;
  const similar=(v,b)=>v.id!==b.id&&v.format===b.format&&sourceOf(v)&&sourceOf(v)===sourceOf(b);
  const first=eligible.find(v=>eligible.some(b=>similar(v,b)))||list[0];
  const second=eligible.find(v=>similar(v,first))||list.find(v=>v.id!==first.id);
  const choices=Object.fromEntries(list.map(v=>[v.id,v.title]));
  return `<details id="pdUploadPair"><summary>${f("مقایسهٔ مستقیم دو ویدیو","Compare two uploads")}</summary>
   <div class="pdInset">
    ${tiny(f("برای شروع، در صورت امکان دو نمونهٔ پربازدید هم‌قالب با عدد دقیق روز اول انتخاب شده‌اند. هر دو انتخاب را می‌توانی عوض کنی.","Where possible, the initial pair uses two high-view uploads in the same format with exact day-one figures. Both selections are editable."))}
    <div class="pdFields">${select("pdPairLeft",f("ویدیوی A","Video A"),choices,first.id)}${select("pdPairRight",f("ویدیوی B","Video B"),choices,second.id)}</div>
    <div class="pdFields">${select("pdPairAge",f("زمان از انتشار","Upload age"),ages,"24")}${act("pdRunPair","trend",f("مقایسهٔ دو ویدیو","Compare uploads"),"primary")}</div>
    <div id="pdPairOptions" aria-live="polite"></div><div id="pdUploadComparison" aria-live="polite"></div></div></details>`
 }
 function results(){
  const list=release.videos;
  return stats([[f("ویدیو","Uploads"),n(list.length),"blue","play"],[f("دارای سنجش","Measured"),n(list.filter(x=>x.measures.length).length),"mint","pulse"],[f("متصل","Linked"),n(list.filter(x=>x.card).length),"lav","layers"],[f("ثبت پیش از انتشار","Planned ahead"),n(list.filter(x=>x.prospect).length),"gold","tick"]])+
   retentionPanel()+flowPanel()+sourcePanel()+(release.sequence?.length?'<details id="pdSequence"></details>':"")+choosePair(list)+targetList()+recommendedLinks()+(release.trials?.length?box(heading("trend",f("معیارهای پیش از انتشار","Pre-release targets"),chip(n(release.trials.length),"blue"))+release.trials.map(t=>`<div class="pdTrialItem">${bar(bdi(t.title),btn("open",t.id,f("مشاهدهٔ پروژه","View project")))}${trialStatus(t)}</div>`).join("")):"")+
   box(heading("pulse",f("عملکرد در سن یکسان","Age-matched views"))+
    note(f("هر ویدیو با حداقل سه ویدیوی دیگر هم‌قالب و با سن، منبع و نوع سنجش یکسان مقایسه می‌شود. علامت ≈ نمونهٔ نزدیک به موعد است. نسبت بالاتر از ۱ یعنی بالاتر از میانه.","Each upload needs three other peers with the same format, milestone, source and sample type. ≈ marks near-time samples. A ratio above 1 beats the median."))+
    `<div class="pdFields">${select("pdAge",f("زمان از انتشار","Time since release"),{1:f("۱ ساعت","1 hour"),6:f("۶ ساعت","6 hours"),24:f("۲۴ ساعت","24 hours"),48:f("۴۸ ساعت","48 hours"),168:f("۷ روز","7 days"),336:f("۱۴ روز","14 days"),672:f("۲۸ روز","28 days")},"24")}
     ${select("pdKind",f("قالب","Format"),{all:f("همه","All"),long:format("long"),short:format("short"),unknown:f("قالب نامشخص","Unknown")},"all")}</div>`+
    `<div id="pdSampleState" aria-live="polite"></div><div id="pdLeaders"></div><div class="pdFields">${text("pdSearchVideo",f("جست‌وجوی عنوان","Search titles"),"","search")}
     ${select("pdSort",f("ترتیب","Order"),{original:f("متصل و تازه‌ترین","Linked & recent"),ratio:f("نسبت به میانه","Relative to peers"),views:f("بازدید در این سن","Views at milestone")},"original")}</div>`+

    `<div id="pdReleases"></div>`)
 }
 function bindResults(){
  bindSourcePanel(period);bindFlowPanel(period);
  bind("suggestion",async key=>{
   const [i,j]=key.split("-").map(Number),group=release.suggestions[i],v=group.matches[j];
   await open(group.id);
   if(live()&&$("#pdLinkTools"))await linkPanel(group.id,v.video)
  });
  pairReview({videos:release.videos,age,fmtTime,format,bdi,bar,chip,tiny,api,action,live,note,upload,signed});
  let filter="all";
  const labels=f({all:"همه",exact:"دقیق",near:"نزدیک به موعد",open:"در بازهٔ سنجش",waiting:"هنوز نرسیده",missing:"بدون ثبت",unknown:"زمان نامشخص",conflict:"ناسازگار"},
   {all:"All",exact:"Exact",near:"Near target",open:"In window",waiting:"Upcoming",missing:"No reading",unknown:"Unknown date",conflict:"Inconsistent"});
  function coverage(lines,hours){
   const state=v=>v.milestones[hours].state;
   const filters=Object.keys(labels).map(key=>({key,count:key==="all"?lines.length:lines.filter(v=>state(v)===key).length})).filter(v=>v.key==="all"||v.count);
   if(!filters.some(o=>o.key===filter))filter="all";
   const timeline=lines.filter(v=>["open","waiting"].includes(state(v))&&(filter==="all"||filter===state(v))).sort((a,b)=>a.milestones[hours].due-b.milestones[hours].due);
   const v=timeline[0],slot=v?.milestones[hours];
   const prompt=slot?`<button id="pdUpcoming" class="pdNextSample" data-pd-reveal="${esc(v.id)}">
    ${bar(chip(slot.state==="open"?f("بازهٔ جاری","In window"):f("موعد بعدی","Next target"),"mint"),bdi(fmtTime(slot.due)))}
    ${bdi(v.title)}
    ${tiny(f("پنجرهٔ نمونه‌گیری تقریبی ","Near-time window ")+fmtTime(slot.start)+f(" تا "," to ")+fmtTime(slot.end)+" · "+board.zone)}
    </button>`:"";
   $("#pdSampleState").innerHTML=bar(heading("history",f("پوشش اندازه‌گیری","Measurement coverage"),chip(age(hours),"blue")),tiny(f("بررسی محلی ","As of ")+fmtTime(release.asOf)))+
    `<div class="pdTools pdFilters">${filters.map(({key,count})=>`<button type="button" data-quality="${key}" aria-pressed="${filter===key}">${esc(labels[key])}<b>${n(count)}</b></button>`).join("")}</div>`+
    (["all","open","waiting"].includes(filter)?prompt:"")+
    tiny(f("موعد از تاریخ انتشار محاسبه می‌شود. ثبت نزدیک به موعد با عدد دقیق فرق دارد. بدون ثبت یعنی در دادهٔ ذخیره‌شده برای آن زمان نمونه‌ای نیست. این صفحه پایش تازه‌ای اجرا نمی‌کند.","Targets use publication time. Near-time readings are approximate. No reading means no sample for this age in local data. This screen does not run the monitor."));
   for(const b of $("#pdSampleState").querySelectorAll("[data-quality]"))b.onclick=()=>{
    filter=b.dataset.quality;fill();
    $("#pdSampleState [aria-pressed=true]")?.focus({preventScroll:true})
   }
  }
  function timing(slot){
   if(slot.state==="conflict")return note(f("زمان یا مقدار نمونه با تاریخ انتشار یا موعد هم‌خوان نیست و از مقایسه کنار گذاشته شد.","Reading time or value conflicts with the expected milestone. Excluded from comparisons."));
   if(!slot.due)return note(f("برای تعیین موعد، زمان انتشار معتبر لازم است.","A valid publication date is needed for the target."));
   const distance=slot.state==="near"?slot.offset===0?f("ثبت شمارنده روی مرز زمانی","Counter read at the target"):
    elapsed(Math.abs(slot.offset))+(slot.offset<0?f(" زودتر"," early"):f(" دیرتر"," late")):null;
   return `<div class="pdTargetInfo">${bar(chip(labels[slot.state],slot.state==="exact"?"mint":"blue"),bdi(f("موعد ","Target ")+fmtTime(slot.due)))}
    ${distance?tiny(distance):slot.state==="exact"?"":tiny(f("بازهٔ ثبت تقریبی ","Observation window ")+fmtTime(slot.start)+f(" تا "," to ")+fmtTime(slot.end)+" · "+board.zone)}</div>`
  }
  const fill=()=>{
   const hours=Number(val("pdAge")),kind=val("pdKind"),order=val("pdSort");
   const selected=x=>x.measures.find(m=>m.hours===hours);
   const filtered=release.videos.filter(x=>kind==="all"||kind===x.format);
   coverage(filtered,hours);
   const cohort=filtered.filter(v=>filter==="all"||v.milestones[hours].state===filter);
   const list=cohort.filter(x=>choices.matchesText(x.title,val("pdSearchVideo")));
   if(order!=="original")list.sort((a,b)=>(selected(b)?.[order]??-1)-(selected(a)?.[order]??-1));
   const candidates=cohort.filter(x=>selected(x)?.ratio!=null&&!selected(x).approx);
   const leaders=["long","short"].map(k=>candidates.filter(v=>v.format===k).sort((a,b)=>selected(b).ratio-selected(a).ratio)[0]).filter(Boolean);
   $("#pdLeaders").innerHTML=!["all","exact"].includes(filter)?"":leaders.length?heading("trend",f("بیشترین نسبت به میانه","Highest relative to peers"),chip(age(hours),"mint"))+
    `<div class="pdFields">${leaders.map(v=>{
      const mark=selected(v);
      return `<button class="pdLeader" data-pd-reveal="${esc(v.id)}">${bar(chip(format(v.format),"blue"),chip(n(mark.ratio)+"×","mint"))}
       ${bdi(v.title)}${tiny(n(mark.views)+f(" بازدید، میانهٔ "," views, median of ")+n(mark.n)+f(" مرجع "," peers ")+n(mark.median))}</button>`
     }).join("")}</div>`+tiny(f("برای این دو جایگاه فقط زمان‌های دقیق و قالب مشخص در نظر گرفته می‌شوند.","Highlights require exact milestones and known formats.")):
      empty(f("برای این موعد دادهٔ دقیق و هم‌قالب کافی نداریم. نمونه‌های موجود را پایین ببین.","Too few exact same-format measurements at this milestone. Available observations are below."));
   $("#pdReleases").innerHTML=list.map(v=>{
    const a=v.period,first=selected(v),slot=v.milestones[hours];
    return `<details class="pdRelease" id="release-${esc(v.id)}"><summary>${upload(v)}
     <span>${first?tiny(age(first.hours)+" · "+(first.approx?"≈ ":"")+n(first.views)):tiny("—")}${chip(first?.ratio!=null?n(first.ratio)+"×":labels[slot.state],first?.ratio>=1?"mint":"")}${icon("down",15)}</span></summary>
     <div class="pdInset">${timing(slot)}${v.format==="unknown"?note(f("قالب هنوز تأیید نشده. فعلاً از مقایسه و اتصال کنار گذاشته شده.","Unconfirmed format. Linking and comparisons are unavailable.")):tiny(format(v.format)+(v.reason==="duration"?f(" · بر پایهٔ مدت ویدیو"," · based on duration"):""))}${v.measures.map(x=>`<div class="pdRow"><span>${chip(age(x.hours),"blue")}${bdi((x.approx?"≈ ":"")+n(x.views)+f(" بازدید"," views"))}${tiny(x.source+" · "+n(x.seconds/3600)+f(" ساعت"," h"))}</span>
      <span>${tiny(f("میانه ","Median ")+n(x.median)+" · "+n(x.n)+f(" مرجع"," peers"))}${chip(x.ratio!=null?n(x.ratio)+"×":"—",x.ratio>=1?"mint":"")}</span></div>`).join("")||note(f("در این سن‌ها نمونه‌ای نداریم.","No checkpoint yet."))}
     ${a?note(a.source.toUpperCase()+" · "+a.start+" — "+a.end+" · "+n(a.gains)+f(" جذب · در هزار بازدید "," gross gains · per 1K ")+n(a.per1k)):""}
     ${v.card?bar(chip(v.prospect?f("ثبت قبل از انتشار","Prospective"):f("مرور گذشته","Retrospective"),"lav"),btn("open",v.card,f("پروژه","Project"))):""}
     <div class="pdTools">${btn("inspect",v.id,f("تحلیل ویدیو","Video insights"),"","pulse")}${btn("transcript",v.id,f("مرور متن","Read captions"),"","cc")}</div></div></details>`
   }).join("")||empty(f("موردی پیدا نشد.","No matches."));
   bind("transcript",id=>openArchive("",id));
   bind("reveal",id=>{
    if(val("pdSearchVideo")||filter!=="all"&&!document.getElementById("release-"+id)){$("#pdSearchVideo").value="";filter="all";fill()}
    const item=document.getElementById("release-"+id);if(item){item.open=true;item.scrollIntoView({block:"start"});item.querySelector("summary").focus({preventScroll:true})}
   });
   bind("open",open);bind("inspect",id=>{performancePage.selected={slug:owner,id};page=7;return load()})
  };
  for(const key of ["pdAge","pdKind","pdSort"])$("#"+key).onchange=()=>{if(key!=="pdSort")filter="all";fill()};
  $("#pdSearchVideo").oninput=fill;fill();
  function reveal(vid,hours){
   filter="all";$("#pdSearchVideo").value="";
   for(const [key,value] of [["pdKind","all"],["pdAge",String(hours)]]){
    const select=$("#"+key);select.value=value;select.dispatchEvent(new Event("change",{bubbles:true}))
   }
   const item=document.getElementById("release-"+vid);
   if(item){item.open=true;item.scrollIntoView({block:"start"});item.querySelector("summary").focus({preventScroll:true})}
  }
  bind("target",(vid,node)=>reveal(vid,node.dataset.age));
  uploadSequence({release,format,age,fmtTime,chip,tiny,bar,upload,reveal})
 }
 let mapOpen=prior?.mapOpen??false,periodChoice=prior?.periodChoice??null,mapState=prior?.mapState??null;
 // Retain the reader's place only within this board and these exact endpoints.
 function rememberMap(x,offset,focus,mode){
  mapState={start:x.start,end:x.end,offset,focus,mode}
 }
 function sessionBounds(){
  if(!log?.since||!log.readings?.length)return null;
  const start_at=log.readings.find(v=>v>=log.since),end_at=log.readings.at(-1);
  return start_at<end_at?{start_at,end_at}:null
 }
 function gridPanel(x){
  const count=x.samples.length,available=count>0&&x.items.length>0;
  const label=f("نقشهٔ تغییر بازدید ویدیوها","Video movement map");
  const hint=available?f(n(count)+" بازه · "+n(x.items.length)+" ویدیوی مشترک",count===1?uiLocale.format("@1 interval · @2 matched videos",n(count),n(x.items.length)):uiLocale.format("@1 intervals · @2 matched videos",n(count),n(x.items.length))):
   log.readings.length<2?f("برای مقایسه دست‌کم دو پایش ثبت‌شده لازم است.","At least two recorded readings are needed."):
   count?f("در ابتدا و انتهای این بازه ویدیوی مشترک نداریم. بازهٔ دیگری انتخاب کن.","No videos match at both ends. Try a different range."):
   f("برای این مدت ثبت کافی نیست. دو نوبت آخر یا یک بازهٔ دلخواه را انتخاب کن.","No suitable readings for this duration. Choose Last two or a custom range.");
  const heading=`<span class="pdMapIcon">${icon("grid",21)}</span><span class="pdMapText">${label}<small>${hint}</small></span>`;
  if(!available)return `<div id="pdMapWaiting" class="pdMapTitle" role="status">${heading}</div>`;
  const bounds=sessionBounds(),more=bounds&&log.readings.filter(v=>v>=bounds.start_at).length>count+1;
  return `<details id="pdGrid" class="pdRuns" ${mapOpen?"open":""}>
   <summary class="pdMapTitle">${heading}<span class="pdMapSwitch"><span>${f("نمایش نقشه","Show map")}</span><span>${f("بستن نقشه","Hide map")}</span>${icon("down",16)}</span></summary>
   ${more?`<div class="pdMapExpand">${tiny(f("برای دیدن روند، نوبت‌های بیشتر را کنار هم بگذار.","Include more readings to see the trend."))}${act("pdMapExpand","history",f("نقشهٔ کل این اجرا","Map this session"))}</div>`:""}
   <div id="pdMatrix" aria-live="polite"></div></details>`
 }
 function bindGrid(){
  const shell=$("#pdGrid"),body=$("#pdMatrix"),x=log.comparison;
  if(mapState&&(!x||x.start!==mapState.start||x.end!==mapState.end))mapState=null;
  if(!shell)return;
  const format=options=>new Intl.DateTimeFormat(f("fa-IR-u-ca-gregory","en-GB"),{timeZone:log.zone,hourCycle:"h23",...options});
  const time=format({hour:"2-digit",minute:"2-digit"});
  const stamp=format({month:"short",day:"numeric",hour:"2-digit",minute:"2-digit",second:"2-digit",timeZoneName:"shortOffset"});
  const label=c=>stamp.format(c.start*1000)+f(" تا "," to ")+stamp.format(c.end*1000);
  let page=null,pending=false,focus=-1,mode="changed";
  async function fetchGrid(offset){
   if(pending||!live())return;
   pending=true;body.setAttribute("aria-busy","true");
   if(!page)body.innerHTML=tiny(f("در حال خواندن ثبت‌های محلی…","Reading local samples…"));
   try{
    const reply=await api("ledger",{grid:true,offset,start_at:x.start,end_at:x.end});
    if(!live()||!body.isConnected)return;
    page=reply.comparison.grid;
    if(!page)throw Error(f("نقشه موجود نیست.","Map unavailable."));
    const resume=mapState?.offset===offset?mapState:null;
    focus=resume&&resume.focus<page.columns.length?resume.focus:page.columns.length===1?0:-1;
    mode=resume?.mode||(page.rows.some(r=>r.values.some(v=>v!=null&&v!==0))?"changed":"all");paint();
   }catch(e){if(live()&&body.isConnected){page=null;body.innerHTML=note(e.message)+act("pdRetryMap","history",f("تلاش دوباره","Retry"));$("#pdRetryMap").onclick=()=>fetchGrid(offset)}}
   finally{pending=false;body.removeAttribute("aria-busy")}
  }
  const restorePage=()=>fetchGrid(mapState?.offset??0);
  shell.ontoggle=()=>{if(!shell.isConnected||!live())return;mapOpen=shell.open;if(mapOpen&&!page)restorePage()};
  if(shell.open)restorePage();
  const desc=f({changed:"دارای تغییر",drops:"دارای کاهش",all:"همه"},{changed:"Changed",drops:"Decreases",all:"All"});
  function paint(){
   rememberMap(x,page.offset,focus,mode);
   const cols=page.columns,last=page.total-page.offset;
   const byId=new Map(x.items.map(row=>[row.id,row.title]));
   const changed=row=>row.values.some(v=>v!=null&&v!==0);
   const drop=row=>row.values.some(v=>v<0);
   const filters={all:page.rows,changed:page.rows.filter(changed),drops:page.rows.filter(drop)};
   const rows=filters[mode].slice();
   if(focus>=0)rows.sort((a,b)=>(b.values[focus]??-Infinity)-(a.values[focus]??-Infinity));
   const peak=page.rows.reduce((max,r)=>Math.max(max,...r.values.map(v=>Math.abs(v||0))),1);
   const shade=(v,i)=>`<td class="${v<0?"pdDecrease":v>0?"pdGain":v==null?"pdBlank":""} ${i===focus?"pdPick":""}" style="--level:${Math.round(9+35*Math.sqrt(Math.abs(v||0)/peak))}%" title="${esc(label(cols[i]))}"><bdi dir="ltr">${esc(signed(v))}</bdi></td>`;
   const range=f("بازه‌های ","Intervals ")+n(last-cols.length+1)+f(" تا "," to ")+n(last)+f(" از "," of ")+n(page.total);
   const controls=`<div class="pdTools pdFilters">${Object.entries(desc).map(([m,title])=>`<button data-grid-mode="${m}" aria-pressed="${mode===m}">${title}<b>${n(filters[m].length)}</b></button>`).join("")}</div>`;
   const nav=`<div class="pdTools">${page.older==null?"":btn("pagegrid",page.older,f("قدیمی‌تر","Older"))}${tiny(range)}${page.newer==null?"":btn("pagegrid",page.newer,f("جدیدتر","Newer"))}</div>`;
   const selection=focus<0?null:cols[focus];
   const shown=c=>c.gap==="failed"?f("وقفه در ثبت","Interrupted"):c.gap==="long"?f("بیش از ۶ ساعت","Over 6 hours"):
     n(c.matched)+f(" ویدیوی قابل مقایسه"," measured videos")+f(" · تغییر خالص "," · net ")+signed(c.net)+f(" · تعداد کاهش‌ها "," · decreases ")+n(c.declines);
   body.innerHTML=bar(controls,nav)+
    note(f("هر خانه تغییر شمارنده در فاصلهٔ دو پایش است. ساعتِ پایان را برای مرتب‌سازی و دیدن جزئیات بازه بزن. روی نام ویدیو بزن تا همهٔ ثبت‌ها را ببینی.","Cells show counter changes between readings. Choose an end time to sort and inspect that interval. Select a title to see its readings."))+
    `<div class="pdGridLead">${selection?bar(bdi(label(selection)),bdi(shown(selection))):bar(bdi(label({start:cols[0].start,end:cols.at(-1).end})),bdi(log.zone))}</div>
    <div class="pdGridScroll" tabindex="0" role="region" aria-label="${f("تغییر بازدید","View changes")}"><table id="pdGridTable">
     <thead><tr><th scope="col">${f("ویدیو","Video")}</th>${cols.map((c,i)=>`<th scope="col" aria-sort="${i===focus?"descending":"none"}"><button title="${esc(label(c))}" aria-label="${esc(label(c))}" data-grid-col="${i}" aria-pressed="${i===focus}">${time.format(c.end*1000)}${i===focus?" ↓":""}</button></th>`).join("")}</tr></thead>
     <tbody>${rows.map(r=>`<tr><th scope="row"><button title="${esc(byId.get(r.id))}" data-pd-maptrace="${esc(r.id)}">${bdi(byId.get(r.id))}</button></th>${r.values.map(shade).join("")}</tr>`).join("")}</tbody>
    </table></div>`+
    (rows.length?"":empty(f("هیچ ویدیویی با این فیلتر در این صفحه نیست.","No matching videos on this page.")))+
    bar(`<div class="pdTools">${chip(f("افزایش +","Gain +"),"mint")}${chip(f("کاهش −","Decrease −"),"gold")}${tiny(f("۰ بدون تغییر · خط تیره یعنی وقفه یا نبود داده","0 unchanged · dash for a gap or missing data"))}</div>`,tiny(f("شدت رنگ نسبت به بیشترین تغییر همین صفحه","Intensity relative to the largest change on this page")))+
    note(f("فقط ویدیوهای حاضر در ابتدا و انتهای بازهٔ اصلی بررسی شده‌اند. بازه‌های زمانی ممکن است هم‌اندازه نباشند. خلاصهٔ هر ستون همهٔ ویدیوهای قابل مقایسه را شامل می‌شود.","Only videos present at both endpoints of the full range are included. Interval lengths may vary. Each interval summary includes all comparable videos regardless of filters."));
   bind("pagegrid",async i=>{
    await fetchGrid(Number(i));
    if(body.isConnected)body.querySelector(".pdGridScroll, #pdRetryMap")?.focus({preventScroll:true})
   });bind("maptrace",showTrace);
   const scroller=body.querySelector(".pdGridScroll");
   function revealColumn(){
    if(!scroller.clientWidth||scroller.scrollWidth<=scroller.clientWidth)return;
    const col=body.querySelector('[data-grid-col="'+(focus<0?cols.length-1:focus)+'"]');
    const sticky=body.querySelector('thead th').getBoundingClientRect();
    const cell=col.getBoundingClientRect(),area=scroller.getBoundingClientRect();
    const rtl=getComputedStyle(scroller).direction==="rtl";
    const left=rtl?area.left:sticky.right,right=rtl?sticky.left:area.right;
    if(cell.left<left)scroller.scrollLeft+=cell.left-left-3;
    else if(cell.right>right)scroller.scrollLeft+=cell.right-right+3
   }
   revealColumn();
   const observer=new ResizeObserver(()=>{
    if(!scroller.isConnected){observer.disconnect();return}
    revealColumn()
   });
   observer.observe(scroller);
   body.querySelectorAll("[data-grid-mode]").forEach(b=>b.onclick=()=>{mode=b.dataset.gridMode;paint();body.querySelector(`[data-grid-mode="${mode}"]`).focus({preventScroll:true})});
   body.querySelectorAll("[data-grid-col]").forEach(b=>b.onclick=()=>{
    const i=+b.dataset.gridCol,scroll=scroller.scrollLeft;
    focus=focus===i?-1:i;paint();
    if(focus===-1)body.querySelector(".pdGridScroll").scrollLeft=scroll;
    body.querySelector(`[data-grid-col="${i}"]`).focus({preventScroll:true})
   })
  }
 }
 function sampleHistory(x,t){
  if(x.samples.length<2)return "";
  const records=x.samples.slice().reverse(),peak=Math.max(1,...records.map(y=>Math.abs(y.views||0)));
  return `<details class="pdRuns"><summary>${f("جزئیات تغییر بین نوبت‌ها","Change by interval")} · ${n(records.length)}</summary>
    <div class="pdInset">${tiny(f("برای مقایسه، به طول بازه و تعداد ویدیوهای مشترک دقت کن. جدیدترین نوبت در بالاست.","Counts depend on interval length and matched uploads. Newest first."))}
     ${records.map(y=>`<div class="pdRun">${bar(bdi(t(y.start)+f(" تا "," to ")+t(y.at)),y.gap?chip(f("فاصلهٔ ناپیوسته","Gap"),"gold"):chip(signed(y.views)+f(" بازدید"," views"),y.views<0?"gold":"mint"))}
       <div class="pdMeter"><i style="width:${Math.abs(y.views||0)*100/peak}%;--shade:var(--${y.views<0?"gold":"green"})"></i></div>
       ${bar(tiny(n(y.matched)+f(" ویدیوی مشترک"," matched uploads")),tiny(signed(y.subscribers)+f(" مشترک"," subs")))}</div>`).join("")}
    </div></details>`
 }
 const moveNames=f({up:"سریع‌تر",level:"تقریباً ثابت",down:"کندتر"},{up:"Faster",level:"Steady",down:"Slower"});
 function pacePanel(x,t){
  const u=x.trend;
  if(!u)return "";
  const notice=x.relation==="flat"?f("جمع بازدید ویدیوهای مشترک بیشتر شده، ولی شمارندهٔ کل کانال هنوز تغییری نکرده. زمان ثبت بعدی را بررسی کن.","Matched views rose while the channel total stayed flat. Check the next reading."):
   x.relation==="different"?f("تغییر شمارندهٔ کل با تغییر ویدیوهای مشترک فرق دارد. زمان به‌روزرسانی و پوشش این دو می‌تواند متفاوت باشد.","Channel and sampled changes differ. Timing and coverage can vary."):"";
  const hint=notice?`<div class="pdCounterNote">${icon("info",16)}<span>${esc(notice)}</span></div>`:"";
  const why=f({partial:"بازه هنوز کامل نیست.",short:"فاصله کمتر از ده دقیقه است.",history:"به یک ثبت قبلی دیگر نیاز داریم.",length:"بازهٔ قبلی با طول مشابه پیدا نشد.",failed:"در این فاصله یک پایش ناموفق بوده.",gap:"بین پایش‌ها فاصلهٔ زیادی افتاده.",missing:"ویدیوی مشترک با شمارندهٔ پیوسته نداریم."},
   {partial:"The selected window is incomplete.",short:"Readings are less than ten minutes apart.",history:"One earlier reading is needed.",length:"No prior window of similar length.",failed:"A release check failed in this interval.",gap:"Large gap between readings.",missing:"No continuous upload counters."});
  if(u.state!=="ok")return hint+note(f("مقایسهٔ سرعت در دسترس نیست. ","Cannot compare pace. ")+why[u.state]);
  const peak=Math.max(1,u.currentRate,u.previousRate);
  const pace=(name,at,end,delta,rate,cls)=>`<div class="pdRate ${cls}">${bar(`<strong>${name}</strong>`,bdi(n(delta)+f(" بازدید"," views")))}${tiny(t(at)+f(" تا "," to ")+t(end))}<div class="pdMeter"><i style="width:${100*rate/peak}%"></i></div>${tiny(n(rate)+f(" بازدید در ساعت"," views per hour"))}</div>`;
  return hint+`<section class="pdPace">${heading("trend",f("سرعت بازدید در دو بازهٔ پشت سر هم","Views across consecutive intervals"),chip(moveNames[u.direction],u.direction==="up"?"mint":u.direction==="down"?"gold":"blue"))}
    <div class="pdRatePair">${pace(f("بازهٔ قبل","Previous"),u.at,x.start,u.before,u.previousRate,"older")}${pace(f("بازهٔ انتخابی","Selected"),x.start,x.end,u.after,u.currentRate,"newer")}</div>
    ${tiny(n(u.common)+f(" ویدیوی مشترک در "," continuous uploads across ")+n(u.readings)+f(" پایش · "," readings · ")+n(u.excluded)+f(" حذف از مقایسه، شامل "," excluded, including ")+n(u.revised)+f(" مورد کاهش شمارنده"," revised counters"))}
    <details><summary>${f("روش محاسبه و محدودیت‌ها","Method and limitations")}</summary>
    ${note(f("بازدید در ساعت از زمان واقعی بین ثبت‌ها محاسبه می‌شود. اختلاف طول دو بازه حداکثر ۱۵٪ و تا یک ساعت است. تفاوت کمتر از نیم بازدید یا ۵٪ را تقریباً ثابت می‌گیریم.","Rates use elapsed time. Durations can differ by up to 15% and at most one hour. Differences below half a view or 5% count as steady."))}
    ${note(f("تغییرهای کوچک ممکن است تصادفی باشند. این مقایسه رشد آینده یا منبع جذب مشترک را مشخص نمی‌کند.","Small changes may be noise. This does not predict future growth or attribute subscribers."))}</details></section>`
 }
 async function showTrace(vid){
  const x=log.comparison,dialog=$("#pdTrace");
  const response=await api("ledger",{video:vid,start_at:x.start,end_at:x.end});
  if(!live()||!dialog.isConnected)return;
  const z=response.comparison.trace;
  const status=f({first:"ابتدا",failed:"پایش ناموفق",missing:"بدون نمونه",resumed:"ازسرگیری",revised:"کاهش شمارنده",flat:"بدون تغییر",gain:"افزایش"},
   {first:"Start",failed:"Read failed",missing:"Missing",resumed:"Resumed",revised:"Decrease",flat:"No change",gain:"Gain"});
  const stamp=new Intl.DateTimeFormat(f("fa-IR-u-ca-gregory","en-GB"),{timeZone:log.zone,day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"});
  const at=v=>stamp.format(new Date(v.at*1000));
  const top=z.fastest==null?null:z.points[z.fastest];
  const unit=f(" بازدید در ساعت"," views/h");
  dialog.innerHTML=`<div class="pdTraceHead">${heading("pulse",f("تغییر شمارندهٔ ویدیو","Video readings"),act("pdTraceClose","x",f("بستن","Close")))}
    ${bar(bdi(z.title),chip(signed(z.delta)+f(" بازدید"," views"),z.delta<0?"gold":"mint"))}
    ${tiny(log.zone+" · "+n(z.points.length)+f(" ثبت · "," readings · ")+n(z.gaps)+f(" وقفه · "," gaps · ")+n(z.revisions)+f(" کاهش"," decreases"))}
    </div><div class="pdTraceInner">
    ${top?`<section class="pdTraceBest">
     ${bar(`<strong>${f("بیشترین نرخ ثبت‌شده","Highest observed rate")}</strong>`,chip(n(top.rate)+unit,"mint"))}
     ${bdi(at(z.points[z.fastest-1])+f(" تا "," to ")+at(top))} · ${signed(top.delta)} ${f("بازدید","views")}
    </section>`:""}
    ${note(f("زمان‌ها مربوط به ثبت شمارنده‌اند. زمان دقیق تماشا مشخص نیست. نرخ فقط برای دو ثبت متوالی با فاصلهٔ ۱۰ دقیقه تا ۶ ساعت و بدون کاهش محاسبه می‌شود.","These are counter readings. Exact viewing times are unknown. Rates use consecutive readings 10 minutes to 6 hours apart with no decrease."))}
    <div class="pdTools pdFilters" id="pdTraceFilter">${Object.entries(f({all:"همه",changes:"تغییرها",issues:"وقفه یا کاهش"},{all:"All",changes:"Changes",issues:"Gaps or decreases"})).map(([k,v])=>`<button data-trace="${k}">${v}</button>`).join("")}</div>
    <div id="pdTraceItems" aria-live="polite"></div></div>`;
  const peak=Math.max(1,...z.points.map(q=>Math.abs(q.delta||0)));
  const controls=Array.from(dialog.querySelectorAll("[data-trace]"));
  function list(k){
   controls.forEach(btn=>btn.setAttribute("aria-pressed",String(btn.dataset.trace===k)));
   const rows=z.points.filter(q=>k==="all"||(k==="changes"?!!q.delta:["failed","missing","revised"].includes(q.state)));
   $("#pdTraceItems").innerHTML=rows.slice().reverse().map(q=>
    `<div class="pdTraceLine">
      <div>${bdi(at(q))}${tiny(f("بازدید کل ","Total ")+n(q.views))}</div>
      <div>${bar(bdi(q.delta==null?status[q.state]:signed(q.delta)),tiny(q.rate==null?"—":n(q.rate)+unit))}
       <div class="pdMeter"><i style="width:${100*Math.abs(q.delta||0)/peak}%;--shade:var(--${q.delta<0?"gold":"green"})"></i></div></div>
    </div>`).join("")||empty(f("نوبتی در این فیلتر نیست.","No readings for this filter."))
  }
  on("pdTraceClose",()=>dialog.close());
  dialog.onclose=()=>dialog.replaceChildren();
  controls.forEach(btn=>btn.onclick=()=>list(btn.dataset.trace));
  list("all");dialog.showModal()
 }
 const cohorts=f({stable:"بدون کاهش",revised:"حداقل یک کاهش",missing:"غایب در میانه"},
  {stable:"No decreases",revised:"At least one drop",missing:"Missing in between"});
 function breakdown(x){
  if(!x.cohorts||!x.matched)return "";
  return `<section class="pdCohorts">${heading("layers",f("تغییر بازدید به تفکیک ویدیوها","Reconciling matched views"),chip(signed(x.views),"blue"))}
   <div class="pdCohortGrid">${Object.entries(x.cohorts).map(([k,y])=>`<button data-pd-cohort="${k}" ${y.n?"":"disabled"}>
    ${bar(esc(cohorts[k]),chip(n(y.n)+f(" ویدیو"," uploads"),k==="revised"?"gold":"blue"))}
    ${bar(`<strong>${bdi(signed(y.net))}</strong>`,tiny(y.n?f("نمایش ویدیوها","Show videos"):f("بدون نمونه","No entries")))}
    </button>`).join("")}</div>
    ${tiny(f("جمع این گروه‌ها تغییر خالص بین ابتدا و انتهاست. ویدیوی غایب در میانه فقط در گروه سوم می‌آید. کاهش در یک نوبت با رشد کل بازه سازگار است.","These net changes add up to the matched difference. Missing readings take precedence over drops. An upload can decline once and still end higher."))}
   </section>`
 }
 function motionList(x){
  const u=x.trend,counts={all:x.items.length,positive:x.increased,negative:x.decreased};
  const tags=f({all:"همه",positive:"افزایش خالص",negative:"کاهش خالص"},{all:"All",positive:"Net gain",negative:"Net drop"});
  for(const [k,v] of Object.entries(x.cohorts||{}))if(v.n){tags[k]=cohorts[k];counts[k]=v.n}
  if(u?.state==="ok")for(const k of ["up","down"]){counts[k]=u.changes[k]||0;tags[k]=moveNames[k]}
  return `<div id="pdMotion" class="pdTools pdFilters">${Object.entries(tags).map(([k,v])=>`<button data-pd-motion="${k}" aria-pressed="${k==="all"}">${esc(v)}<b>${n(counts[k])}</b></button>`).join("")}</div>`+
   tiny(f("سهم هر ویدیو از مجموع افزایش‌هاست. کاهش شمارنده‌ها از این مخرج کم نمی‌شود.","Shares use positive gains only. Negative revisions do not reduce that denominator."))+
   `<div id="pdMovers" class="pdRows" aria-live="polite"></div>`
 }
 function fillMotion(k){
  const x=log.comparison;
  const list=x.items.filter(v=>k==="all"||v.cohort===k||(k==="positive"?v.delta>0:k==="negative"?v.delta<0:v.trend?.state===k));
  root.querySelectorAll("[data-pd-motion]").forEach(b=>b.setAttribute("aria-pressed",String(k===b.dataset.pdMotion)));
  $("#pdMovers").innerHTML=list.map(v=>`<div class="pdRow pdMover">${upload(v)}
    <div>${bar(`<small dir="ltr">${esc(n(v.before))} → ${esc(n(v.views))}</small>`,chip(signed(v.delta),v.delta>0?"mint":v.delta<0?"gold":""))}
     ${v.drops?tiny(f(n(v.drops.count)+" بار کاهش · جمع افت‌ها "+n(v.drops.amount),uiLocale.format("@1 drops · total decreases @2",n(v.drops.count),n(v.drops.amount)))):""}
     ${v.share!=null?tiny(f("سهم از افزایش‌ها ","Share of gains ")+n(v.share)+"%"):""}
     ${v.trend?tiny(moveNames[v.trend.state]+" · "+f("بازهٔ قبل ","Previous ")+n(v.trend.before)+f(" بازدید"," views")):""}</div>
     ${btn("trace",v.id,f("نوبت‌ها","Readings"),"pdTraceOpen","pulse")}</div>`).join("")||empty(f("ویدیویی برای این فیلتر نداریم.","No matching uploads."))
  bind("trace",showTrace)
 }
 function readingPair(x,t){
  if(log.readings.length<2)return "";
  const first=log.readings.find(v=>v>=log.since);
  const recent=log.readings.at(-1),start=x.custom?x.start:first&&first<recent?first:log.readings[0],end=x.custom?x.end:recent;
  const stamp=new Intl.DateTimeFormat(f("fa-IR-u-ca-gregory","en-GB"),{timeZone:log.zone,day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23",timeZoneName:"shortOffset"});
  const opts=Object.fromEntries(log.readings.slice().reverse().map(v=>["t"+v,stamp.format(new Date(v*1000))]));
  return `<details class="pdPair" id="pdPair" ${x.custom&&periodChoice!=="session"?"open":""}><summary>${f("انتخاب دو نوبت دلخواه","Compare specific readings")} · ${n(log.readings.length)}</summary>
    <div class="pdFields">${select("pdStartAt",f("نوبت شروع","Starting reading"),opts,"t"+start)}
    ${select("pdEndAt",f("نوبت پایان","Ending reading"),opts,"t"+end)}</div>
    ${bar(`<span role="status" id="pdPairHint"></span>`,act("pdPairApply","trend",f("مقایسهٔ این دو نوبت","Compare readings"),"primary"))}</details>`
 }
 function continuity(x){
  const u=x.continuity;if(!u)return "";
  const details=f("از "+n(x.matched)+" ویدیوی مشترک در ابتدا و انتها، "+n(u.missing)+" مورد در میانه غایب بوده و "+n(u.revised)+" مورد کاهش شمارنده داشته‌اند.",
    uiLocale.format("Of @1 matched uploads, @2 had gaps between readings and @3 had downward revisions in continuous readings.",n(x.matched),n(u.missing),n(u.revised)));
  return `<div class="pdContinuity">${bar(`<strong>${f("ویدیوهای پیوسته بدون کاهش شمارنده","Continuous counters without decreases")}</strong>`,chip(signed(u.views)+f(" بازدید"," views"),u.stable?"mint":"gold"))}
    ${tiny(f(n(u.stable)+" ویدیو در "+n(u.readings)+" ثبت معتبر",uiLocale.format("@1 uploads across @2 successful readings",n(u.stable),n(u.readings)))+" · "+details)}
    ${x.failures?note(f("در این بازه ثبت ناموفق هم داریم. پیوستگی فقط بین ثبت‌های موفق بررسی شده.","This period contains failures. Continuity only covers successful readings.")):""}</div>`
 }
 let chartMetric=prior?.chartMetric??"subscribers",pointAt=prior?.pointAt;
 const chartLabels=f({subscribers:"تعداد مشترک‌ها",views:"کل بازدید کانال",continuous:"همهٔ ویدیوهای پیوسته",stable:"پیوسته بدون کاهش"},
  {subscribers:"Subscribers",views:"Channel views",continuous:"All continuous uploads",stable:"No decreases"});
 function chartPanel(x){
  if(!x.series?.length)return "";
  return `<section id="pdChart">
   ${heading("trend",f("مسیر شمارنده‌ها","Recorded counters"),chip(n(x.series.length)+f(" ثبت"," readings"),"blue"))}
   <div class="pdTools pdFilters">${Object.entries(chartLabels).map(([k,v])=>btn("chart",k,v,k===chartMetric?"selected":"")).join("")}</div>
   <div id="pdPlot"></div>
  </section>`
 }
 function bindChart(){
  const target=$("#pdPlot"),x=log.comparison;if(!target)return;
  const rows=x.series;
  const time=new Intl.DateTimeFormat(f("fa-IR-u-ca-gregory","en-GB"),{timeZone:log.zone,day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23",timeZoneName:"shortOffset"});
  const at=t=>time.format(t*1000);
  let index=rows.findIndex(s=>s.at===pointAt);if(index<0)index=rows.length-1;
  function paint(key){
   chartMetric=key;
   for(const el of root.querySelectorAll("[data-pd-chart]")){
    el.classList.toggle("selected",el.dataset.pdChart===key);el.setAttribute("aria-pressed",String(el.dataset.pdChart===key))
   }
   const usable=rows.map(row=>row[key]).filter(Number.isFinite);
   if(!usable.length){target.innerHTML=empty(f("برای این شمارنده داده‌ای ثبت نشده.","No observations for this counter."));return}
   const min=Math.min(...usable),max=Math.max(...usable);
   const coords=rows.map(r=>[16+(r.at-x.start)/x.duration*808,!Number.isFinite(r[key])?null:max===min?95:170-(r[key]-min)/(max-min)*150]);
   const path=coords.map(([a,b],i)=>b===null?"":(i===0||rows[i].breakBefore||coords[i-1][1]===null?"M":"L")+a.toFixed(2)+" "+b.toFixed(2)).join(" ");
   const dots=coords.map(([a,b],i)=>b===null?"":(rows.length<150||i===0||i===rows.length-1||rows[i].breakBefore||rows[i+1]?.breakBefore||coords[i-1]?.[1]===null||coords[i+1]?.[1]===null)?`<circle cx="${a}" cy="${b}" r="4"/>`:"").join("");
   const gaps=rows.filter(q=>q.breakBefore).length;
   const tip=key==="continuous"?f("جمع بازدید "+n(x.continuity.continuous)+" ویدیو که در تمام ثبت‌های موفق حاضرند، با احتساب افت‌ها.",uiLocale.format("All @1 consistently observed uploads, including decreases.",n(x.continuity.continuous))):key==="stable"?f("جمع بازدید "+n(x.continuity.stable)+" ویدیویی که در تمام ثبت‌های موفق حاضرند و شمارندهٔ آن‌ها کاهش نداشته است.",uiLocale.format("Sum across @1 videos present without decreases at all successful readings.",n(x.continuity.stable))):
     key==="subscribers"?f("این عدد کل مشترک‌های کانال است. از آن نمی‌توان سهم هر ویدیو را نتیجه گرفت.","Channel subscribers. This cannot identify which upload gained a subscriber."):
     f("شمارندهٔ کانال جدا از بازدیدهای ویدیوهای نمونه دریافت شده است.","The channel counter is separate from view counts on sampled uploads.");
   function moveInfo(s){
    const m=s.moves;if(!m)return "";
    const d=m.decline;
    const value=(t,v,kind)=>`<div>${tiny(t)}<bdi dir="ltr" class="${kind}">${signed(v)}</bdi></div>`;
    const jump=(t,label)=>`<button type="button" data-walk="${t}">${esc(label)} · ${bdi(at(t))}</button>`;
    const change=(v,t)=>v?jump(v.end,t+" "+signed(v.delta)):"";
    const note=key==="subscribers"?f("جمع تغییرهای مثبت و منفی شمارنده را می‌بینی. تعداد جذب و لغو اشتراک از این اختلاف‌ها معلوم نمی‌شود.","These are sums of counter changes. They cannot tell us the number of subscriptions or cancellations."):
      f("تغییرهای بین دو ثبت‌اند. با جمع بازدیدهای گزارش تحلیلی فرق دارند.","These are changes between readings. They differ from analytical report totals.");
    return `<section class="pdSwings">
     <div class="pdCounterTotals">
     ${value(f("جمع افزایش‌ها","Total increases"),m.increases,"up")}
     ${value(f("جمع کاهش‌ها","Total decreases"),m.decreases,"down")}
     ${value(f("خالص فاصله‌های معتبر","Measured net"),m.net,"total")}
     </div>
     ${tiny(note)}
     ${s.unmeasured?tiny(f("فاصله‌های ناپیوسته از جمع و بررسی افت کنار گذاشته شدند.","Sums and declines exclude breaks in the series.")):""}
     ${d?`<section class="pdDecline">
       ${bar(`<strong>${f("بیشترین افت از قله تا کف","Largest peak-to-trough drop")}</strong>`,`<bdi dir="ltr">${n(d.high)} → ${n(d.low)} (${signed(d.delta)})</bdi>`)}
       <div class="pdTools">${jump(d.start,f("قله","Peak"))}${jump(d.end,f("کف","Trough"))}
        ${d.recovered?jump(d.recovered,f("بازگشت به سطح قله","Back at peak level")):""}</div>
        ${!d.recovered?tiny(f("تا انتهای این بخش پیوسته در ","No return to the peak through ")+at(d.through)+f(" بازگشت به سطح قله ثبت نشده است."," in this continuous segment.")):""}
     </section>`:""}
     <div class="pdTools">
      ${change(m.rise,f("بیشترین افزایش در یک فاصله","Largest interval increase"))}
      ${change(m.fall,f("بیشترین کاهش در یک فاصله","Largest interval decrease"))}
     </div>
     ${m.rise||m.fall?tiny(f("اندازهٔ تغییر مقایسه شده است. طول فاصله‌ها می‌تواند متفاوت باشد.","Compared by absolute change. Intervals can have different lengths.")):""}
    </section>`
   }
   function counterInfo(){
    const a=x.counters?.[key];if(!a)return "";
    const last=a.last;
    const total=a.flat+a.up+a.down;
    const summary=last?f("آخرین تغییر مشاهده‌شده","Last observed change"):total?
      f("در فاصله‌های قابل‌سنجش تغییری ثبت نشد","No change across measured intervals"):f("دو ثبت متوالی نداریم","No adjacent readings");
    const lastObserved=rows.findLast(r=>Number.isFinite(r[key]));
    const flag=a.same>1?f("عدد یکسان در ","Identical across ")+n(a.same)+f(" ثبت پیاپی از "," readings since ")+at(a.sameFrom):
      a.same===0?f("در نوبت آخر این شمارنده ثبت نشده.","The last run has no value for this counter."):"";
    const cell=(label,v)=>`<div>${tiny(label)}${bdi(n(v))}</div>`;
    const jump=(t,label)=>`<button type="button" data-stamp="${t}">${esc(label)} · ${bdi(at(t))}</button>`;
    return `<section id="pdCounterInfo">
     ${bar(`<strong>${summary}</strong>`,last?`<bdi dir="ltr">${n(last.before)} → ${n(last.after)} (${signed(last.delta)})</bdi>`:"")}
     <small>${last?esc(at(last.start))+f(" تا "," to ")+esc(at(last.end))+" · ":""}${f("آخرین ثبت در بازه","Last value in range")} · ${bdi(at(lastObserved.at))}</small>
     ${flag?tiny(flag):""}
     <details><summary>${f("بررسی ","Inspect ")}${n(total)} ${f("فاصلهٔ قابل‌سنجش","measured intervals")}</summary>
      <div class="pdCounterTotals">${cell(f("افزایش","Up"),a.up)}${cell(f("کاهش","Down"),a.down)}${cell(f("ثابت","Flat"),a.flat)}${cell(f("ناپیوسته","Gaps"),a.unmeasured)}</div>
      ${tiny(f("عددها تعداد فاصله‌های بین دو ثبت‌اند. ساعت تغییر دقیق و میزان تأخیر یوتیوب را نمی‌توان از این نوبت‌ها تعیین کرد. برای مقادیر تکراری، آخرین ثبت همان مقدار باز می‌شود.","Counts describe intervals between readings. Neither the exact time of a change nor YouTube processing delay can be inferred. For tied values the latest observation opens."))}
      <div class="pdTools">${last?jump(last.end,f("آخرین تغییر","Last change")):""}
       ${a.low!==a.peak?jump(a.peakAt,f("بیشینه ","Peak ")+n(a.peak))+jump(a.lowAt,f("کمینه ","Low ")+n(a.low)):""}
       ${a.same>1?jump(a.sameFrom,f("شروع ثبت‌های برابر","First equal reading")):""}</div>
      ${moveInfo(a)}
     </details></section>`
   }
   target.innerHTML=`${counterInfo()}<div id="pdAtPoint" role="status"></div>
    <div class="pdGraph" dir="ltr">
     <div class="pdGraphScale">${max===min?bdi(n(max)):bdi(n(max))+bdi(n(min))}</div>
     <svg id="pdCounterAxis" tabindex="0" role="slider" aria-label="${esc(chartLabels[key])}" aria-valuemin="1" aria-valuemax="${rows.length}" viewBox="0 0 840 190" preserveAspectRatio="none">
      <path d="M16 20H824 M16 95H824 M16 170H824" class="pdGridLine"/>
      <path d="${path}" class="pdGraphLine"/>
      <g class="pdGraphPoints">${dots}</g><g id="pdPointer"></g>
     </svg>
    </div>
    <div class="pdGraphScaleTime" dir="ltr">${bdi(at(x.start))}${bdi(at(x.end))}</div>
    <div class="pdTools">${act("pdPrevPoint","history",f("ثبت قبلی","Previous"))}
     ${act("pdNextPoint","next",f("ثبت بعدی","Next"))}
     ${act("pdUsePoint","trend",f("مقایسه با ثبت قبلی","Compare to previous"))}
    </div>
    ${tiny(tip)}${tiny(f("زمان از چپ به راست است. برای جابه‌جایی روی نمودار بزن یا از کلیدهای جهت استفاده کن.","Time runs left to right. Select a point or use the arrow keys."))}
    ${gaps||usable.length!==rows.length?note(f("در نبود داده، خطای پایش یا فاصلهٔ بیشتر از شش ساعت، خط نمودار قطع می‌شود.","The line breaks across missing counts, failed readings and gaps over six hours.")):""}`;
   const axis=$("#pdCounterAxis");
   target.querySelectorAll("[data-stamp],[data-walk]").forEach(b=>b.onclick=()=>{
    const i=rows.findIndex(x=>x.at===Number(b.dataset.stamp||b.dataset.walk));if(i<0)return;
    mark(i);axis.focus({preventScroll:true});axis.scrollIntoView({block:"nearest"})
   });
   function mark(i){
    index=Math.max(0,Math.min(rows.length-1,i));
    const r=rows[index],a=r[key],prior=rows[index-1]?.[key],from=rows[0][key];pointAt=r.at;
    const since=Number.isFinite(a)&&Number.isFinite(from)?a-from:null;
    const delta=Number.isFinite(a)&&Number.isFinite(prior)&&!r.breakBefore?a-prior:null;
    const [u,v]=coords[index];
    const label=a==null?f("بدون داده","Not recorded"):n(a);
    axis.setAttribute("aria-valuenow",String(index+1));
    axis.setAttribute("aria-valuetext",at(r.at)+" · "+label);
    $("#pdPointer").innerHTML=`<path d="M${u} 4V186"/>${v==null?"":`<circle cx="${u}" cy="${v}" r="8"/>`}`;
    $("#pdAtPoint").innerHTML=bar(`<div>${tiny(at(r.at))}<strong>${esc(label)}</strong></div>`,
     `<div>${tiny(f("از ابتدای بازه","Since start"))}${bdi(signed(since))}</div><div>${tiny(f("از ثبت قبلی","Since previous"))}${bdi(signed(delta))}</div>`);
    $("#pdPrevPoint").disabled=index===0;$("#pdNextPoint").disabled=index===rows.length-1;
    $("#pdUsePoint").disabled=index===0||!!r.breakBefore;
   }
   axis.onkeydown=e=>{
    const jump={ArrowLeft:index-1,ArrowRight:index+1,ArrowDown:index-1,ArrowUp:index+1,Home:0,End:rows.length-1,PageDown:index-10,PageUp:index+10};
    if(Object.hasOwn(jump,e.key)){e.preventDefault();mark(jump[e.key])}
   };
   axis.onclick=e=>{
    const rect=axis.getBoundingClientRect(),at=(e.clientX-rect.left)*840/rect.width;
    let best=0;
    coords.forEach(([a],i)=>{if(Math.abs(a-at)<Math.abs(coords[best][0]-at))best=i});
    mark(best)
   };
   $("#pdPrevPoint").onclick=()=>mark(index-1);$("#pdNextPoint").onclick=()=>mark(index+1);
   $("#pdUsePoint").onclick=()=>guard(async()=>{
    if(!index)return;
    const chosen=index;
    const updated=await api("ledger",{start_at:rows[chosen-1].at,end_at:rows[chosen].at});
    if(!live()||chosen!==index||chartMetric!==key)return;
    periodChoice={start_at:rows[chosen-1].at,end_at:rows[chosen].at};log=updated;draw();$("#pdCounterAxis")?.focus({preventScroll:true});$("#pdChart")?.scrollIntoView({block:"start"})
   });
   mark(index)
  }
  bind("chart",paint);paint(chartMetric)
 }
 function viewAccounting(x){
  const z=x.reconcile;if(!z)return "";
  const flow=z.moves,full=z.before.channel!=null&&z.after.channel!=null;
  const title=f("اختلاف بازدید کانال و ویدیوها از کجاست؟","Why do channel and video totals differ?");
  const revised=x.items.filter(v=>v.drops).sort((a,b)=>b.drops.amount-a.drops.amount);
  const rows=[
   ["channel",f("کل کانال","Channel total")],
   ["sample",f("جمع ویدیوهای نمونه","Sum of sampled uploads")],
   ["residual",f("اختلاف دو شمارنده","Channel minus sample")],
   ["ids",f("ویدیوهای نمونه","Sample size")],
   ["videos",f("تعداد ویدیوی کانال","Channel video count")]
  ];
  const renderRow=([key,label])=>{
   const a=z.before[key],b=z.after[key];
   return `<tr class="${key==="residual"?"pdCalcFocus":""}"><th scope="row">${label}</th><td>${bdi(n(a))}</td><td>${bdi(n(b))}</td><td>${bdi(signed(a==null||b==null?null:b-a))}</td></tr>`
  };
  return `<details id="pdAccounting" class="pdRuns"><summary>${title}</summary>
   <div class="pdReconcile">
    <table><thead><tr><th scope="col">${f("شمارنده","Counter")}</th><th scope="col">${f("ابتدا","Start")}</th><th scope="col">${f("انتها","End")}</th><th scope="col">${f("تغییر","Change")}</th></tr></thead><tbody>${rows.map(renderRow).join("")}</tbody></table>
    ${note(full?f("شمارندهٔ کانال و جمع ویدیوهای نمونه جدا ثبت می‌شوند. از این اختلاف نمی‌شود زمان به‌روزرسانی یا علت دقیق آن را فهمید.","The counters are collected separately. This difference alone cannot establish the cause or the update time."):f("شمارندهٔ هم‌زمان کانال در یکی از دو سر بازه ثبت نشده. اختلاف محاسبه نمی‌شود.","A synchronized channel reading is missing at an endpoint. The difference remains unknown."))}
    ${x.added||x.absent?`<section class="pdInset">${bar(`<strong>${f("تغییر اعضای نمونه","Sample membership")}</strong>`,chip(signed(z.membership),"gold"))}
      ${bar(esc(f("بازدید ویدیوهای واردشده","Counts on entry")),bdi(n(z.incoming)))}
      ${bar(esc(f("بازدید ویدیوهای خارج‌شده","Counts on exit")),bdi(n(z.outgoing)))}
      ${tiny(f("این اعداد کل بازدیدِ ثبت‌شدهٔ ویدیوها هستند. برای اندازه‌گیری رشد فقط شناسه‌های مشترک را مقایسه کن.","These are cumulative counts of entering or leaving uploads. Compare matched IDs to measure change."))}</section>`:""}
    ${flow?`<section class="pdInset">
     ${bar(`<strong>${f("حرکت شمارنده‌ها در کل بازه","Changes across readings")}</strong>`,chip(n(flow.uploads)+f(" ویدیوی پیوسته"," continuous uploads"),"blue"))}
     <div class="pdBalances">${[[f("جمع افزایش‌ها","Increases"),flow.up],[f("جمع کاهش‌ها","Decreases"),flow.down],[f("تغییر خالص","Net change"),flow.net]].map(([label,v])=>`<div>${tiny(label)}<strong>${bdi(signed(v))}</strong></div>`).join("")}</div>
     ${revised.length?`<details><summary>${f("کدام ویدیوها کاهش داشتند؟","Which counts fell?")}</summary><div class="pdLosses">${revised.map(v=>bar(bdi(v.title),btn("decline",v.id,f("افت ","Down ")+n(v.drops.amount),"","pulse"))).join("")}</div></details>`:""}
     ${tiny(f("کاهش و برگشت یک شمارنده ممکن است هر دو در این جمع باشند. اعداد تعداد بینندهٔ یکتا را نشان نمی‌دهند.","A decrease and a rebound may both be counted. These movements cannot measure unique viewers."))}</section>`:
      tiny(f("برای جمع افزایش و کاهش، ویدیوی پیوسته و ثبت‌های متوالی بدون وقفه لازم است.","Gross movements require continuously observed uploads with no interrupted intervals."))}
    </div></details>`
 }
 function timeline(){
  if(log.empty)return empty(f("کانال متصل را انتخاب کن.","Choose a connected channel."));
  const x=log.comparison,t=s=>s?new Date(s*1000).toLocaleString(f("fa-IR-u-ca-gregory","en-GB"),{timeZone:log.zone,day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"}):"—";
  const spans=f({0:"دو نوبت آخر",1:"۱ ساعت",6:"۶ ساعت",24:"۲۴ ساعت",168:"۷ روز"},{0:"Last two",1:"1 hour",6:"6 hours",24:"24 hours",168:"7 days"});
  const badge=log.status==="running"?chip(f("فعال","Running"),"mint"):chip(f("غیرفعال","Inactive"),"gold");
  const switcher=(id,label,picked)=>`<button type="button" ${id} class="${picked?"selected":""}" aria-pressed="${picked}">${label}</button>`;
  const controls=`<div class="pdTools pdRange" role="group" aria-label="${f("بازهٔ مقایسه","Comparison range")}">
   ${Object.entries(spans).map(([v,s])=>switcher(`data-pd-span="${v}"`,s,!x.custom&&Number(v)===span)).join("")}
   ${sessionBounds()?switcher('id="pdSession"',icon("history",16)+f("از آغاز این اجرا","This monitor session"),periodChoice==="session"):""}
  </div>`;
  const header=bar(heading("pulse",f("نوبت‌های ثبت‌شده","Recorded runs"),badge),act("pdWorker","sliders",f("کنترل پایش","Monitor controls")))+
    note(log.zone+" · "+f("نسخهٔ پایشگر ","Worker version ")+(log.version||"—")+f(" · آخرین فعالیت "," · heartbeat ")+t(log.beat)+f(" · نوبت بعد "," · next ")+(log.status==="running"?t(log.next):"—"));
  return box(header+receiptWarning(log.quality)+stats([[f("نوبت‌های این اجرا","This session"),n(log.sessionRuns),"mint","history"],[f("ویدیوی نمونه","Sampled videos"),n(x.n),"lav","play"],[f("درخواست دادهٔ امروز","Data calls today"),n(log.quota.data),"blue","network"],[f("درخواست تحلیل امروز","Analytics calls"),n(log.quota.analytics),"gold","pulse"]])+
   (Object.keys(log.errors).length?note(f("آخرین خطاها ","Errors ")+Object.values(log.errors).join(" · ")):"")+controls+gridPanel(x)+readingPair(x,t))+
   (x.state==="waiting"?box(heading("clock",f("در انتظار دو نمونهٔ قابل مقایسه","Waiting for two comparable samples"))+
    note(f("فقط پایش‌های ثبت‌شده با ویدیوی مشترک وارد مقایسه می‌شوند. مشاهدات قدیمی‌تر در اینجا به‌عنوان پایش جدید شمرده نمی‌شوند.","Only recorded runs with matched videos contribute. Earlier cached samples are excluded."))+
    (x.current?bar(tiny(t(x.end)),chip(n(x.current.subscribers)+f(" مشترک"," subscribers"),"mint")):"")):
    box(heading("trend",f("تغییر واقعی بین دو ثبت","Change between readings"),chip(elapsed(x.duration),"blue"))+
     bar(tiny(t(x.start)+f(" تا "," to ")+t(x.end)),x.state==="partial"?chip(f("بازه کوتاه‌تر از انتخاب","Shorter coverage"),"gold"):"")+
     stats([[f("تغییر مشترک","Subscriber delta"),signed(x.subscribersDelta),"mint","users"],[f("شمارندهٔ کل","Channel delta"),signed(x.viewsDelta),"blue","eye"],[f("بازدید ویدیوهای مشترک","Matched view delta"),signed(x.views),"lav","trend"],[f("شناسه‌های مشترک","Matched IDs"),n(x.matched),"gold","play"]])+
     note(f("ورود به نمونه ","Added ")+n(x.added)+f(" · خروج از نمونه "," · dropped ")+n(x.absent)+f(" · بررسی ناموفق "," · failed ")+n(x.failures)+f(" · بزرگ‌ترین فاصله "," · largest gap ")+elapsed(x.longestGap))+
     viewAccounting(x)+chartPanel(x)+continuity(x)+breakdown(x)+pacePanel(x,t)+sampleHistory(x,t)+motionList(x)))+
    box(heading("history",f("تاریخچهٔ اخیر","Recent activity"),chip(n(log.total)))+
     (log.recent.map(v=>`<div class="pdRow"><span>${chip(v.manual?f("دستی","Manual"):f("خودکار","Automatic"),"blue")}${bdi(t(v.at))}</span><span>${tiny(n(v.n)+f(" ویدیو"," uploads"))}${chip(Object.keys(v.errors).length?f("ناقص","Partial"):f("موفق","OK"),Object.keys(v.errors).length?"gold":"mint")}</span></div>`).join("")||note(f("نوبتی ثبت نشده.","No runs yet."))))
 }
 function bindLog(){
  bindChart();bindGrid();bind("decline",showTrace);
  const wholeSession=async(openMap=false)=>{
   const bounds=sessionBounds();if(!bounds)return;
   const updated=await api("ledger",bounds);if(!live())return;
   periodChoice="session";log=updated;pointAt=bounds.end_at;mapOpen=openMap||mapOpen;draw();
   const dest=mapOpen?($("#pdGrid")||$("#pdMapWaiting")):$("#pdChart");
   dest?.querySelector("summary,button")?.focus({preventScroll:true});dest?.scrollIntoView({block:"start"})
  };
  action("pdSession",()=>wholeSession());action("pdMapExpand",()=>wholeSession(true));
  if($("#pdMovers")){
   bind("motion",fillMotion);fillMotion("all");
   bind("cohort",k=>{fillMotion(k);$("#pdMotion [aria-pressed=true]")?.focus({preventScroll:true});$("#pdMotion").scrollIntoView({block:"start"})})
  }
  if($("#pdPair")){
   const chosen=()=>[Number(val("pdStartAt").slice(1)),Number(val("pdEndAt").slice(1))];
   function validate(){
    const [a,b]=chosen();
    $("#pdPairApply").disabled=!(b>a);
    $("#pdPairHint").textContent=b>a?f("فاصلهٔ دو ثبت ","Time between readings ")+n((b-a)/60)+f(" دقیقه"," min"):
     f("پایان باید بعد از شروع باشد.","End must be after start.")
   }
   for(const id of ["pdStartAt","pdEndAt"])on(id,validate,"onchange");
   validate();
   action("pdPairApply",async()=>{
    const [start_at,end_at]=chosen();
    if(!(end_at>start_at))return;
    const updated=await api("ledger",{start_at,end_at});
    if(!live()||chosen()[0]!==start_at||chosen()[1]!==end_at)return;
    periodChoice={start_at,end_at};log=updated;draw();$("#pdPair summary")?.focus({preventScroll:true});$("#pdPair")?.scrollIntoView({block:"start"})
   })
  }
  bind("span",async v=>{
   const updated=await api("ledger",{span:Number(v)});if(!live())return;
   span=Number(v);periodChoice=null;log=updated;pointAt=updated.comparison.end;draw();
   root.querySelector(".pdRange .selected")?.focus({preventScroll:true})
  });
  action("pdWorker",()=>{growthDesk.next="worker";page=10;render();window.scrollTo(0,0)})
 }
 function attachBox(q){
  const boardFile=q.kind==="board",label=boardFile?f("پروژه‌های پیش از اتصال","Projects created before connection"):f("نوشته‌های موقت پیش از اتصال","Working copies from before connection");
  return box(heading("shield",label,chip(n(q.count),"mint"))+
   note(f("این فایل با همین پروفایل و بدون شناسهٔ کانال ساخته شده. نام کانال و عنوان‌ها را مرور کن. اگر متعلق به کانال دیگری است، آن را متصل نکن.","This file was created under this profile before a channel ID was set. Check the target and titles. Only proceed for this channel."))+
   `<div class="pdInset">${bar(bdi(q.name),chip(q.slug,"blue"))}<bdi dir="ltr">${esc(q.channel)}</bdi></div>
    <ul>${q.titles.map(t=>`<li>${bdi(t||f("بدون عنوان","Untitled"))}</li>`).join("")}</ul>`+
   tiny(f("تا ۱۰ عنوان نشان داده می‌شود. قبل از ثبت شناسه روی این فایل محلی، نسخهٔ اصلی جداگانه نگه داشته می‌شود. هیچ درخواستی به یوتیوب ارسال نمی‌شود.","Up to 10 titles are shown. The original is retained before recording this ID on the local file. No YouTube request is made."))+
   `<div class="pdTools">${act("pdBindLocal","shield",f("ثبت این شناسه روی فایل محلی","Assign ID to this local file"),"primary")}${act("pdBindReload","refresh",f("بررسی دوباره","Review again"))}</div>`,"pdBinding")
 }
 function attachEvents(q){
  action("pdBindReload",()=>productionDesk());
  action("pdBindLocal",async()=>{
   if(!confirm(f("این فایل محلی متعلق به کانال زیر است؟","Does this local file belong to this channel?")+"\n"+q.name+"\n"+q.channel))return;
   const result=await api("production_bind",{channel_id:channel,kind:q.kind,proof:q.proof,confirmed:true});
   if(!live())return;
   await productionDesk({preserved:result.preserved})
  })
 }
 function offlineCopyInfo(x){
  return x.unassigned?note(f("این پشتیبان پیش از اتصال و بدون شناسهٔ کانال ساخته شده. مقصد بازیابی را بررسی کن.","This backup predates the channel ID. Verify the destination before restoring.")+" "+data.profile.name+" · "+channel):""
 }
 function recoveryView(){
  if(board.binding){
   root.innerHTML=`<div class="pd pdRescue">${attachBox(board.binding)}</div>`;attachEvents(board.binding);return
  }
  const {keys,folder}=board;
  const headingText=f("بازیابی میز تولید","Recover production projects");
  const controls=keys.length?select("pdSafeCopy",f("پشتیبان همین کانال","Channel backup"),Object.fromEntries(keys.map(k=>[k,fmtTime(Number(k.split("-")[0]))+" · "+k.slice(-6)])),keys[0])+
     act("pdSafeCheck","eye",f("بررسی این پشتیبان","Validate backup"),"primary"):empty(f("پشتیبانی پیدا نشد. فایل اصلی دست‌نخورده باقی ماند.","No backups found. Original file left intact."));
  root.innerHTML=`<div class="pd pdRescue">${box(heading("shield",headingText,chip(f("هیچ تغییری ذخیره نشده","Nothing changed"),"gold"))+
   note(f("خواندن فایل پروژه‌ها ممکن نیست. برای جلوگیری از جایگزینی نوشته‌ها، ذخیرهٔ معمولی متوقف شد. یک پشتیبان را بررسی کن.","The project file could not be read. Regular saves are blocked to protect your work. Review a backup below."))+
   `<bdi class="pdFolder" dir="ltr">${esc(folder)}</bdi>`+controls+`<div id="pdSafeReport" role="status"></div>`)}
   ${act("pdRetry","refresh",f("تلاش دوباره برای باز کردن فایل","Retry opening the file"))}</div>`;
  mount();
  action("pdRetry",()=>productionDesk());
  on("pdSafeCopy",()=>$("#pdSafeReport").replaceChildren(),"onchange");
  action("pdSafeCheck",async()=>{
   const area=$("#pdSafeReport"),copy=val("pdSafeCopy");
   area.replaceChildren();
   const rescue=(op,d={})=>api("production_rescue",{copy,channel_id:channel,op,...d});
   const x=await rescue("preview");
   if(!live()||val("pdSafeCopy")!==copy)return;
   area.innerHTML=offlineCopyInfo(x)+stats([[f("پروژه","Projects"),n(x.count),"mint"],[f("موعد","Slots"),n(x.slots),"blue"],[f("اتصال ویدیو","Linked"),n(x.linked),"lav"],[f("زیرنویس","Subtitles"),n(x.tracks),"gold"]])+
    heading("tick",f("ساختار نسخه معتبر است","Backup structure verified"),tiny(fmtTime(x.at)))+
    `<ul>${x.titles.map(t=>`<li>${bdi(t)}</li>`).join("")}</ul>`+
    note(f("حداکثر ۱۰ عنوان نشان داده می‌شود. بازیابی، فایل فعلی را با این نسخه جایگزین می‌کند. ابتدا یک کپی دقیق از فایل فعلی کنار پشتیبان‌ها حفظ می‌شود. نوشته‌های موقت جدا می‌مانند.","Showing up to 10 titles. Recovery replaces the current file after preserving its original bytes beside the backups. Working copies stay separate."))+
    act("pdSafeRestore","history",f("بازیابی نسخهٔ بررسی‌شده","Restore reviewed copy"),"primary");
   action("pdSafeRestore",async()=>{
    if(copy!==val("pdSafeCopy")||!confirm(f("پس از حفظ فایل فعلی، پروژه‌ها از این نسخه بازیابی شوند؟","Keep the original file and restore these projects?")))return;
    const r=await rescue("restore",{proof:x.proof,confirmed:true});
    if(!live())return;
    await productionDesk({preserved:r.preserved,recovered:true})
   })
  })
 }
 function backups(){
  return box(heading("shield",f("پشتیبان‌گیری از میز تولید","Production backups"),act("pdBackup","plus",f("ساخت نسخه","Create backup"),"primary"))+
   note(f("فقط پروژه‌ها، تاریخچهٔ ویرایش و تقویم همین کانال ذخیره می‌شوند. کلیدها، گزارش‌های یوتیوب و فایل‌های ویدیویی در این نسخه نیستند.","Includes this channel’s projects, revisions and calendar. Credentials, YouTube reports and video files are excluded."))+
   `<bdi class="pdFolder" dir="ltr">${esc(archives.folder)}</bdi>`+
   (archives.keys.length?select("pdCopy",f("نسخه‌های ذخیره‌شده","Saved copies"),Object.fromEntries(archives.keys.map(k=>[k,fmtTime(Number(k.split("-")[0]))+" · "+k.slice(-6)])),archives.keys[0])+
    act("pdPreviewCopy","eye",f("مقایسه قبل از بازیابی","Preview changes")):empty(f("هنوز پشتیبانی نساختی.","No backups yet.")))+`<div id="pdDiff"></div>`)
 }
 function copyImpact(x){
  const actions=f({change:"تغییر",drop:"حذف از صف",add:"بازگشت به صف",history:"فقط تاریخچه",same:"بدون تغییر"},
   {change:"Change",drop:"Remove",add:"Add back",history:"History only",same:"Unchanged"});
  const names={...formNames,...f({stage:"وضعیت",format:"قالب",slot:"موعد",trial:"هدف",track:"زیرنویس",video:"اتصال",history:"تاریخچه",origin:"منبع پیشنهاد"},
   {stage:"Stage",format:"Format",slot:"Slot",trial:"Goal",track:"Captions",video:"Upload",history:"History",origin:"Idea evidence"})};
  const item=row=>{
   const a=row.current,b=row.prior;
   return `<div class="pdImpact">${bar(bdi((b||a).title),chip(actions[row.action],row.action==="drop"?"gold":row.action==="change"?"blue":"mint"))}
    ${a&&b&&a.title!==b.title?tiny(f("عنوان فعلی ","Current title ")+a.title):""}
    ${tiny(format((b||a).format)+" · "+stages[(b||a).stage]+(row.keys.length?" · "+row.keys.map(k=>names[k]).join("، "):""))}
   </div>`
  };
  const altered=x.items.filter(a=>a.action!=="same"),saved=x.items.filter(a=>a.prior);
  return `<section class="pdCopyImpact">${heading("history",f("اثر بازیابی روی پروژه‌ها","Restore impact"),chip(n(altered.length)))}
   <div class="pdImpacts">${altered.map(item).join("")||note(f("تغییری در پروژه‌ها یا تاریخچهٔ آن‌ها نیست.","No project or history changes."))}</div>
   ${saved.length?`<div class="pdTakeText">${heading("pen",f("برداشتن متن یک پروژه","Copy one project’s text"))}
    ${note(f("متن به پیش‌نویس ذخیره‌نشده می‌رود. موعد، اتصال ویدیو، فایل زیرنویس، هدف و تأییدهای قبلی منتقل نمی‌شوند.","Start an unsaved draft. Slots, upload links, timed captions, targets and review flags stay behind."))}
    ${select("pdTakeId",f("پروژهٔ داخل پشتیبان","Project in backup"),Object.fromEntries(saved.map(r=>[r.id,r.prior.title+" · "+format(r.prior.format)+" · "+r.id.slice(-5)])),saved[0].id)}
    ${act("pdTakeCopy","pen",f("باز کردن متن در ویرایشگر","Open text in editor"))}</div>`:""}</section>`
 }
 function bindCopies(){
  action("pdBackup",async()=>{await update("backup");await selectTab("copies");toast(f("نسخهٔ محلی ساخته شد.","Local backup created."))});
  on("pdCopy",()=>$("#pdDiff").replaceChildren(),"onchange");
  action("pdPreviewCopy",async()=>{
   const copy=val("pdCopy"),x=await api("production_preview",{copy});if(!live()||val("pdCopy")!==copy)return;
   if(board.revision!==x.revision)throw Error(f("میز تولید تغییر کرده. بازخوانی کن.","Board changed. Reload first."));
   $("#pdDiff").innerHTML=offlineCopyInfo(x)+stats([[f("پروژه‌های نسخه","Projects"),n(x.count),"mint"],[f("افزوده","Added"),n(x.add),"blue"],[f("تغییر","Changed"),n(x.change),"lav"],[f("حذف از صف","Removed"),n(x.drop),"gold"]])+
    copyImpact(x)+note(f("وضعیت فعلی قبل از جایگزینی به‌طور جداگانه ذخیره می‌شود.","A separate snapshot of the current board will be retained."))+
    act("pdRecover","history",f("بازیابی این نسخه","Restore this copy"));
   mount();
   action("pdTakeCopy",async()=>{
    const id=val("pdTakeId");
    const result=await api("production_copy_text",{copy,proof:x.proof,id});
    if(!live()||val("pdCopy")!==copy||!$("#pdTakeId")||val("pdTakeId")!==id)return;
    if(result.revision!==board.revision)throw Error(f("میز تولید تغییر کرده. بازخوانی کن.","Board changed. Reload first."));
    clean();detail={card:result.fields};tab="board";editMode=true;dirty=true;draw();scroll();
    $("#pd-title")?.focus({preventScroll:true})
   });
   action("pdRecover",async()=>{if(copy===val("pdCopy")&&confirm(f("میز تولید با این نسخه جایگزین شود؟","Replace this board with the selected backup?")))await mutate("recover",{copy,proof:x.proof,confirmed:true},true)})
  })
 }
 await guard(async()=>{
  root.innerHTML=`<div class="pd">${empty(f("در حال آماده‌سازی میز تولید…","Preparing production…"))}</div>`;
  await refresh();
  if(!live())return;
  if(board.rescue)return recoveryView();
  if(tab==="ideas"){
   try{await loadIdeas()}catch(e){source={ideas:[],draft:data.workspace?.fields||{}};if(live())error(e)}
  }
  prepareTour();
  if(live()&&radarBrief){
   detail={card:radarBrief};editMode=true;tab="board";draw();
   root.scrollIntoView({block:"start"});$("#pd-title")?.focus({preventScroll:true})
  }else if(live())await selectTab(tab);
  if(jump.read&&live()&&tab==="ideas")readNarration(jump.key);
  if(tour)await openTour();
  if(prior?.mapOpen&&live())$("#pdGrid")?.scrollIntoView({block:"start"});
  if(live()&&receipt?.preserved&&$("#pdOutput")){
   const label=receipt.recovered?f("بازیابی شد. فایل قبلی در این مسیر است","Recovered. Previous file retained here"):f("نسخهٔ اصلی فایل حفظ شد","Original file retained");
   $("#pdOutput").innerHTML=box(heading("tick",label)+`<bdi class="pdFolder" dir="ltr">${esc(receipt.preserved)}</bdi>`);
   $("#pdOutput").scrollIntoView({block:"nearest"})
  }
 })
}
