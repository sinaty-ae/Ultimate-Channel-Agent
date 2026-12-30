"use strict";

async function dataCenter(){
 const owner=slug,channel=data.profile.channel_id,root=$("#view");
 const alive=()=>root.isConnected&&page===9&&owner===slug;
 const scopes=f({direct:"رقبای مستقیم",reference:"منابع زبان دیگر",watch:"فهرست پایش"},{direct:"Direct peers",reference:"Other languages",watch:"Watchlist"});
 const tabs=f({start:"نمای مرکز",archive:"آرشیو",needs:"صدای مخاطب",trends:"ترندها",visual:"تامبنیل‌ها",checks:"اعتبار پیشنهادها",track:"پس از انتشار",accuracy:"سنجش دقت",health:"سلامت داده‌ها",pulse:"یادگیری"},
              {start:"Overview",archive:"Archive",needs:"Audience",trends:"Trends",visual:"Thumbnails",checks:"Validation",track:"Releases",accuracy:"Accuracy",health:"Data health",pulse:"Learning"});
 const icons=["grid","search","chat","trend","eye","shield","clock","pulse","pie","network"];
 const groups=f({all:"کانال من و رقبا",peers:"فقط رقبا",own:"فقط کانال من"},{all:"My channel & peers",peers:"Peers only",own:"My channel only"});
 const goals=f({subscribers:"جذب مشترک",views:"افزایش بازدید",watch:"زمان تماشا",course:"تکمیل دوره",balanced:"رشد متعادل"},
   {subscribers:"Subscribers",views:"Reach",watch:"Watch time",course:"Course coverage",balanced:"Balanced growth"});
 const pill=(s,c="")=>`<span class="icTag ${c}">${esc(s)}</span>`;
 const hd=(k,t)=>`<h2>${icon(k,19)}${esc(t)}</h2>`;
 const stamp=s=>s?stampLocal(s*1000):"—";
 const count=x=>x==null?"—":nf(x);
 const empty=(text,action="")=>`<div class="icEmpty">${icon("info",22)}<p>${esc(text)}</p>${action}</div>`;
 const link=(v,label)=>`<button class="icText" data-vid="${esc(v.id)}"><bdi>${esc(label||v.title)}</bdi> ${icon("next",14)}</button>`;
 const fill=()=>act("icBack","network",f("رفتن به تکمیل اطلاعات","Open enrichment"));
 const norm=s=>String(s||"").normalize("NFKC").toLowerCase().replace(/[يى]/g,"ی").replace(/ك/g,"ک").replace(/[\s\u200c\u064b-\u065f]/g,"");
 const entry=dataCenter.next?.owner===owner?dataCenter.next:null;
 dataCenter.next=null;
 let focus=entry?.key||"";
 const journal={filter:"all",limit:5};
 let r,section=entry?.tab||(location.hash==="#pulse"?"pulse":location.hash==="#health"?"health":location.hash==="#accuracy"?"accuracy":"start"),token=0,busy=false,query="",filter="all",visible=12,selected="",message="";
 let opts={scope:entry?.scope||"direct",window:entry?.window||"",goal:entry?.goal||"",limit:5,targets:"all",images:true,refresh:false};
 dataCenter.restoreAccuracy=()=>{
  if(alive()&&r&&["accuracy","health","pulse"].includes(section))dataCenter.next={owner,scope:r.scope,window:r.window,goal:r.goal,key:focus,tab:section}
 };
 const body=()=>$("#icBody");
 function jump(id,tab="",key="",project=""){
  todayDesk.jump={owner,id,key,project,scope:r.scope,goal:r.goal,window:r.window};
  todayDesk.next=tab||(id?"sources":"picks");$("#nav8").click()
 }
 function switchTo(key){
  if(busy)return;
  section=key;query="";visible=12;filter="all";selected="";
  render();$("#icNav").scrollIntoView({block:"nearest"})
 }
 function bindItems(){
  on("icBack",()=>switchTo("start"));
  root.querySelectorAll("[data-vid]").forEach(b=>b.onclick=()=>{
   if(busy)return;
   section="archive";selected=b.dataset.vid;filter="all";query="";render();
   $("#icFound details[open]")?.scrollIntoView({block:"nearest"})
  });
  root.querySelectorAll("[data-source]").forEach(b=>b.onclick=()=>jump(b.dataset.source))
 }
 async function request(action="hub",extra={}){
  if(busy)return;
  busy=true;
  const n=++token,operation=String(Date.now())+"-"+n;
  const status=f({videos:"دریافت مشخصات",comments:"خواندن نظرات",images:"ذخیرهٔ تصاویر",vision:"بررسی تصویر"},
                 {videos:"Reading metadata",comments:"Reading comments",images:"Saving images",vision:"Analyzing thumbnails"});
  const label=action==="hub"?f("در حال بررسی داده‌های محلی…","Reading local records…"):f("در حال پردازش…","Processing…");
  if(!r)root.innerHTML=`<div class="icEmpty">${icon("pulse",24)}${label}</div>`;
  root.setAttribute("aria-busy","true");
  root.querySelector(".ic")?.setAttribute("inert","");
  const destination=action==="pulse_update"?({ack:"pcAlerts",capture:"pcBook",link:"pcMatches",unlink:"pcMatches",skip:"pcMatches",regrade:"pcMatches"})[extra.op]:null;
  const statusEl=$("#icStatus");
  if(statusEl){statusEl.textContent=label;if(!destination)statusEl.scrollIntoView({block:"nearest"})}
  const tick=["hub_sync","hub_inspect"].includes(action)?setInterval(async()=>{
   try{const x=await call("radar_progress",{operation},owner);
       if(alive()&&n===token&&busy&&statusEl&&x.stage)statusEl.textContent=status[x.stage]+" · "+nf(x.done)+" / "+nf(x.total)}catch{}
  },950):null;
  try{
   const next=await call(action,{...opts,operation,channel_id:channel,key:r?.plan.key,...extra},owner);
   if(!alive()||n!==token)return;
   r=next;
   if(r.demo){root.innerHTML=empty(f("یک کانال واقعی با شناسهٔ یوتیوب انتخاب کن.","Select a channel with a YouTube ID."));return}
   opts.window=r.window;opts.goal=r.goal;if(r.access==="missing")opts.limit=0;
   message=action==="pulse_update"&&extra.op==="refresh"&&["releases","analytics","local"].some(k=>next.pulse?.runtime?.[k+"Error"])?f("بخشی از بررسی کامل نشد. هشدارها را ببین.","Check incomplete. Review local alerts."):extra.notice|| (action==="hub_sync"?f("دریافت تمام شد. نتیجه در گزارش زیر ثبت شد.","Read finished. See the summary below."):
      action==="hub_inspect"?nf(r.analysis.done)+f(" تصویر تازه تحلیل شد. خطا "," new images analyzed. Failed ")+nf(r.analysis.failed):"");
   render();
   if(destination&&section==="pulse"){
    const target=$("#"+destination);
    if(target){
     target.prepend($("#icStatus"));
     target.scrollIntoView({block:"start"})
    }
   }
  }catch(e){
   if(alive()){
    if(r){opts.scope=r.scope;opts.window=r.window;opts.goal=r.goal;message=e.message;render();$("#icStatus")?.scrollIntoView({block:"nearest"})}
    else {root.innerHTML=empty(e.message,act("icRetry","refresh",f("تلاش دوباره","Retry")));on("icRetry",()=>request())}
   }
  }finally{clearInterval(tick);busy=false;root.removeAttribute("aria-busy");root.querySelector(".ic")?.removeAttribute("inert")}
 }
 function render(){
  choices.close(false);
  const q=r.quality;
  root.innerHTML=`<div class="ic">
   <div class="icTop"><div><h1>${f("مرکز داده","Data & intelligence")}</h1>
   <div class="icCaption">${nf(q.own)} ${f("ویدیوی شما","of yours")} <i></i> ${nf(q.total-q.own)} ${f("ویدیو از","videos from")} ${nf(q.channels)} ${f("کانال","channels")}</div></div>
   <div class="icFilters">${select("icScope",f("منبع مقایسه","Compare with"),scopes,r.scope)}
   ${r.windows.length?select("icWindow",f("گزارش کانال","Channel report"),Object.fromEntries(r.windows.map(w=>[w.key,w.source.toUpperCase()+" · "+w.start+" → "+(w.start.slice(0,4)===w.end.slice(0,4)?w.end.slice(5):w.end)])),r.window):""}
   ${act("icReload","refresh",f("بازخوانی محلی","Reload local data"))}</div></div>
   <div id="icNav">${[f("محتوا و منابع","Content & sources"),f("ارزیابی و کیفیت","Quality & results")].map((label,group)=>
    `<div class="icGroup" role="group" aria-label="${label}"><strong>${label}</strong>${Object.entries(tabs).slice(group*5,group*5+5).map(([k,s],i)=>
     `<button data-ic="${k}" aria-pressed="${section===k}">${icon(icons[group*5+i],16)}${s}</button>`).join("")}</div>`).join("")}</div>
   <div id="icStatus" role="status">${esc(message)}</div>
   <div id="icBody"></div></div>`;
  message="";
  root.querySelectorAll("[data-ic]").forEach(b=>b.onclick=()=>switchTo(b.dataset.ic));
  on("icScope",e=>{opts.scope=e.value;selected="";return request()},"onchange");
  on("icWindow",e=>{opts.window=e.value;return request()},"onchange");
  on("icReload",()=>request());
  ({start,archive,needs,trends,visual,checks,track,accuracy,health,pulse})[section]();
  bindItems();choices.mount();
  const nav=$("#icNav"),active=nav.querySelector('[aria-pressed=true]');
  if(active&&nav.scrollWidth>nav.clientWidth)nav.scrollLeft+=active.getBoundingClientRect().left-nav.getBoundingClientRect().left-(nav.clientWidth-active.offsetWidth)/2
 }
 function pulse(){
  pulseDesk({r,journal,body:body(),goals,scopes,profile:data.profile,connected:data.connection?.connected,
   changeGoal:g=>{opts.goal=g;return request()},jump:key=>jump("","picks",key),next:switchTo,
   update:(op,extra={},notice="")=>request("pulse_update",{op,expected:r.pulse.revision,notice,...extra})})
 }
 function health(){
  learningDesk({r,body:body(),owner,channel,goals,alive:()=>alive()&&section==="health",
    next:(which,key)=>{focus=key||"";switchTo(which)},
    show:vid=>{section="archive";selected=vid;query="";filter="all";render();$("#icFound details[open]")?.scrollIntoView({block:"nearest"})},
    changeGoal:v=>{opts.goal=v;return request()},
    saved:message=>request("hub",{notice:message})})
 }
 function accuracy(){
  accuracyDesk({r,body:body(),goals,focus,changeFocus:key=>{
    focus=key;accuracy();choices.mount();
    const selectedButton=root.querySelector('.axRow[aria-pressed="true"]');
    selectedButton?.focus({preventScroll:true});
    if(innerWidth<=1030)root.querySelector(".axDetail")?.scrollIntoView({block:"nearest"})
  },setGoal:value=>{opts.goal=value;focus="";return request()},open:key=>jump("","picks",key),track:project=>jump("","track",focus,project),
    save:async x=>{
      if(busy)return;
      busy=true;root.setAttribute("aria-busy","true");
      try{
        await call("decision_update",{window:r.window,scope:r.scope,goal:r.goal,channel_id:channel,expected:r.revision,op:"save",key:x.key,
            preview:{rank:x.rank,opportunity:x.opportunity,title:x.title,support:x.support}},owner);
        focus=x.key
      }finally{busy=false;root.removeAttribute("aria-busy")}
      if(alive())await request("hub",{notice:f("پیش‌بینی روی این دستگاه ثبت شد. بعد از انتشار، ویدیو را متصل کن.","Forecast saved locally. Link the video after publication.")})
    }})
 }
 function start(){
  const q=r.quality,summary=r.last;
  const metrics=[
   ["metadata",f("مشخصات یوتیوب","YouTube metadata")],["formats",f("قالب مشخص","Known format")],
   ["images",f("تصویر ذخیره‌شده","Cached covers")],["visual",f("تصویر تحلیل‌شده","Analyzed covers")],
   ["comments",f("بررسی نظرات","Comments checked")],["transcript",f("متن مجاز","Authorized scripts")]];
  const budgets=Object.fromEntries([0,5,10,20,50].map(n=>[n,n?nf(n)+f(" ویدیو"," videos"):f("بدون نظر","Skip comments")]));
  const n=q.total,pc=x=>n?Math.round(x*100/n):0;
  body().innerHTML=`<div class="icLayout">
   <section class="icCard icHero">
    <div class="icRow">${hd("spark",f("تکمیل هوشمند اطلاعات","Smart enrichment"))}${pill(f("فقط خواندنی","Read only"),"ok")}</div>
    ${note(f("مشخصات، آمار عمومی و نظرهای ویدیوهای شناخته‌شده را از یوتیوب بگیر.","Read public details, counts and comments for known videos."))}
    <div class="icPair">${select("icTargets",f("ویدیوهای هدف","Video group"),groups,opts.targets)}${select("icLimit",f("سقف بررسی نظرات","Comment budget"),budgets,String(opts.limit))}</div>
    <div class="icToggles"><label><input id="icImages" type="checkbox" ${opts.images?"checked":""}>${f("دریافت و تحلیل تصاویر جدید","Fetch & analyze new covers")}</label>
    <label><input id="icRefresh" type="checkbox" ${opts.refresh?"checked":""}>${f("تازه‌سازی داده‌های ۲۴ ساعت اخیر","Include fresh records (<24 h)")}</label></div>
    <div id="icQuote" aria-live="polite"></div>
    ${publicKeyBox(r)}
   </section>
   <section class="icCard icQuality">${hd("pulse",f("پوشش داده‌ها","Coverage"))}
    <div class="icOverview"><div class="icRing" style="--pct:${pc(q.images)}%"><b>${nf(pc(q.images))}${f("٪","%")}</b></div>
    <div><strong>${nf(q.images)} ${f("از","of")} ${nf(n)} ${f("تصویر","covers")}</strong>${note(nf(q.fresh)+f(" ویدیو با مشخصات به‌روز در ۲۴ ساعت اخیر"," videos refreshed within 24 hours"))}</div></div>
    <div class="icMeters">${metrics.map(([k,t])=>`<div><div class="icRow"><span>${t}</span><bdi dir="ltr">${nf(q[k])} / ${nf(n)}</bdi></div><div class="icMeter"><i style="width:${pc(q[k])}%"></i></div></div>`).join("")}</div>
   </section></div>
   ${summary?`<section class="icCard icReport">${hd("history",f("آخرین دریافت","Last read"))} <bdi>${stamp(summary.at)}</bdi>
    ${[["requests",f("درخواست","requests")],["received",f("ویدیو","videos")],["comments",f("نظر","comments")],["images",f("تصویر","covers")],["failed",f("ناموفق","failed")]].map(([k,l])=>pill(nf(summary[k])+" "+l)).join("")}
    ${summary.quota?pill(f("توقف به دلیل سهمیه","Quota reached"),"warn"):""}</section>`:""}
   ${readErrors(r)}
   <div class="icLinks">${[
     ["visual","eye",nf(q.visual)+f(" تامبنیل تحلیل شده"," thumbnails analyzed"),f("مقایسهٔ طرح‌ها","Compare designs")],
     ["trends","trend",nf(r.trends.filter(v=>v.state==="emerging").length)+f(" موضوع رو به رشد"," emerging topics"),nf(r.trends.length)+f(" موضوع بررسی شده"," topics reviewed")],
     ["checks","shield",nf(r.checks.filter(x=>x.issues.includes("fragile")).length)+f(" پیشنهاد حساس"," fragile picks"),f("آزمون حذف ویدیوی برتر","Remove the strongest video")]
   ].map(([k,i,title,sub])=>`<button data-goto="${k}">${k==="visual"&&q.images>=3?`<span class="icStack" aria-hidden="true">${r.archive.filter(v=>v.active&&v.image).slice(0,3).reverse().map(v=>videoThumbnail(v.id,"long")).join("")}</span>`:icon(i,23)}<div><strong>${title}</strong><small>${sub}</small></div>${icon("next",18)}</button>`).join("")}</div>`;
  root.querySelectorAll("[data-goto]").forEach(b=>b.onclick=()=>switchTo(b.dataset.goto));
  quote();
  if(r.access==="missing"){
   $("#icLimit").disabled=true;
   $("#icLimit").closest(".pickField").innerHTML=act("axSetup","shield",f("تنظیم دسترسی نظرات","Set up comments"));
   on("axSetup",()=>{$("#axKeyBox").open=true;$("#axKey")?.focus();$("#axKeyBox").scrollIntoView({block:"nearest"})})
  }
  async function setup(forget){
   const el=$("#axKey"),value=forget?"":el.value.trim();
   if(el)el.value="";
   const out=await call("hub_comments_key",{channel_id:channel,forget,value},owner);
   if(alive()){opts.limit=out.access==="missing"?0:5;await request("hub",{notice:f("تنظیمات نظرات روی همین دستگاه تغییر کرد.","Local comment settings updated.")})}
  }
  on("axStore",()=>setup(false));
  on("axForget",()=>{if(confirm(f("کلید محلی نظرات برای همهٔ پروفایل‌ها حذف شود؟","Forget the local comments key for all profiles?")))return setup(true)});
  for(const [id,k] of [["icImages","images"],["icRefresh","refresh"],["icTargets","targets"],["icLimit","limit"]]){
   on(id,async e=>{
    if(busy)return;
    const seq=++token;
    opts[k]=e.type==="checkbox"?e.checked:k==="limit"?Number(e.value):e.value;
    $("#icQuote").textContent=f("برآورد درخواست‌ها…","Estimating requests…");
    try{
     const plan=await call("hub_plan",opts,owner);
     if(seq===token&&alive()){r.plan=plan;if(section==="start")quote()}
    }catch(err){
     if(seq===token&&alive()&&section==="start")$("#icQuote").textContent=err.message;
    }
   },"onchange")
  }
 }
 function quote(){
  const p=r.plan,ready=p.units+p.images.length>0,can=ready&&(!p.units||data.connection?.connected);
  $("#icQuote").innerHTML=`<div class="icNumbers">
   ${[[p.metadata.length,f("ویدیو","Videos")],[p.threads.length,f("بخش نظرات","Comment pages")],[p.images.length,f("تصویر","Covers")],[p.units,f("واحد تخمینی","Est. units")]].map(([n,s])=>`<div><b>${nf(n)}</b><small>${s}</small></div>`).join("")}
   </div><div class="icRun">${act("icRun","download",ready?f("تکمیل هوشمند اطلاعات","Run enrichment"):f("اطلاعات به‌روز است","Up to date"),"primary")}
   <span>${nf(p.units)} ${f("درخواست API","API requests")} · ${f("بدون جست‌وجو","No search")}</span></div>
   ${ready&&!can?note(f("اتصال خواندنی را در «کانال و تنظیمات» فعال کن.","Connect read-only access in Channel settings.")):""}
   <details><summary>${f("جزئیات برآورد و حریم خصوصی","Estimate & privacy")}</summary>
   ${note(f("تأیید کانال","Account check")+" "+nf(p.units?1:0)+" · "+f("بستهٔ مشخصات","Metadata batches")+" "+nf(p.batches)+" · "+f("نظرات","Comments")+" "+nf(p.threads.length))}
   ${note(f("حداکثر ۱۰۰ نظر سطح اول برای هر ویدیو، بدون نام کاربر. دریافت تصویر و تمدید دسترسی جدا از برآورد API هستند. این عدد سهمیهٔ باقی‌مانده نیست.","Up to 100 top-level comments per video, no author names. Image downloads and token refresh are separate. Remaining quota is unknown."))}</details>`;
  $("#icRun").disabled=!can;
  on("icRun",()=>request("hub_sync",{online:true}))
 }
 function archive(){
  const filters={...groups,unknown:f("قالب نامشخص","Unknown format"),likely:f("نشانهٔ شورت","Likely Short"),possible:f("فقط مدت کوتاه","Short duration only"),review:f("نیاز به بازبینی قالب","Review format"),text:f("دارای متن","With transcript"),unseen:f("بدون تصویر","Missing cover"),past:f("سوابق قبلی","Past records")};
  body().innerHTML=`<section class="icCard"><div class="icSearch"><div><label for="icQuery">${f("جست‌وجو در آرشیو","Search archive")}</label>
   <input id="icQuery" type="search" dir="auto" value="${esc(query)}" placeholder="${f("عنوان، کانال، هشتگ، نظر، متن یا شناسه…","Title, channel, hashtag, comment, text or ID…")}"></div>
   ${select("icFilter",f("نمایش","Show"),filters,filter)}</div><p id="icTotal" class="muted" role="status"></p><div id="icFound"></div></section>`;
  $("#icQuery").oninput=e=>{query=e.target.value;selected="";visible=12;results()};
  on("icFilter",el=>{filter=el.value;selected="";visible=12;results()},"onchange");
  results()
 }
 function results(){
  const needle=norm(query);
  const rows=r.archive.filter(v=>(selected?v.id===selected:({all:true,peers:!v.own,own:v.own,unknown:v.format==="unknown",likely:v.signal?.label==="likelyShort",possible:v.signal?.label==="possibleShort",review:!v.own&&v.signal?.label==="unknown",text:!!v.transcript,unseen:!v.image,past:!v.active})[filter])&&
   (!needle||norm([v.title,v.channel,v.id,v.description,v.manual,v.transcript,v.comments,v.manualComments,v.hashtags,v.topics,v.visual?.text].join(" ")).includes(needle)));
  $("#icTotal").textContent=nf(rows.length)+f(" ویدیو"," videos");
  $("#icFound").innerHTML=(selected?act("icAll","grid",f("همهٔ ویدیوها","Show all")):"")+(rows.length?rows.slice(0,visible).map(v=>{
    const cs=[...v.comments,...v.manualComments];
    return `<details class="icVideo" ${selected?"open":""}><summary>${videoThumbnail(v.id,v.format)}
     <div><strong dir="auto">${esc(v.title)}</strong><small>${esc(v.channel)} · ${signalName(v)} ${v.duration?" · "+nf(v.duration)+f(" ثانیه"," s"):""}</small></div>
     ${pill(v.unavailable?f("در دسترس نیست","Unavailable"):v.active?v.own?f("کانال شما","Yours"):f("رقیب","Peer"):f("سابقه","History"),v.own?"ok":"")}${icon("down",16)}</summary>
     <div class="icDetail">${v.blockedAt?pill(f("نظرات غیرفعال است","Comments disabled"),"warn"):""}<bdi>${esc(v.id)}</bdi> · ${f("زمان مشاهده","Observed")} ${stamp(v.at)} · ${f("انتشار","Published")} ${typeof v.published==="number"?stamp(v.published):esc(v.published||"—")}
      <p>${f("بازدید عمومی","Public views")} ${count(v.views)} · ${f("پسند","Likes")} ${count(v.likes)} · ${f("کل نظرات","Comments")} ${count(v.commentCount)}</p>
      ${(v.primary||v.topics||[]).map(t=>pill(t,"ok")).join(" ")} ${v.secondary?.length?note(f("اشاره‌های فرعی","Incidental mentions")+" · "+v.secondary.join("، ")):""} ${(v.hashtags||[]).map(t=>pill("#"+t)).join(" ")}
      ${[v.description,v.manual].filter(Boolean).map(t=>`<p dir="auto">${esc(t)}</p>`).join("")}
      ${v.transcript?`<details><summary>${f("متن مجاز","Authorized transcript")}</summary><p dir="auto">${esc(v.transcript)}</p></details>`:""}
      ${cs.length?`<details><summary>${nf(cs.length)} ${f("نظر ذخیره‌شده","saved comments")}</summary>${cs.map(t=>`<p dir="auto">${esc(t)}</p>`).join("")}</details>`:""}
      ${v.samples?.length?`<details><summary>${f("تاریخچهٔ بازدید","View history")}</summary>${v.samples.map(([t,n])=>`<p>${stamp(t)} · ${count(n)}</p>`).join("")}</details>`:""}
      ${v.active?`<button data-source="${esc(v.id)}">${icon("pen",16)}${f("ویرایش شواهد محلی","Edit local evidence")}</button>`:""}</div></details>`
   }).join(""):empty(f("نتیجه‌ای پیدا نشد.","No matches.")))+(rows.length>visible?act("icMore","plus",f("نمایش بیشتر","Show more")):"");
  on("icAll",()=>{selected="";results()});
  on("icMore",()=>{visible+=12;results()});bindItems()
 }
 function needs(){
  const a=r.needs,labels=f({question:"پرسش",difficulty:"مشکل",request:"درخواست",interest:"علاقه",other:"سایر"},
                 {question:"Questions",difficulty:"Difficulties",request:"Requests",interest:"Interest",other:"Other"});
  body().innerHTML=`<section class="icCard">${hd("chat",tabs.needs)}
   ${note(nf(a.total)+f(" نظر پس از پالایش"," comments after filtering"))}
   ${Object.entries(a.types).map(([k,n])=>pill(labels[k]+" "+nf(n))).join(" ")}
   ${a.topics.length?a.topics.map(x=>`<details class="icLine"><summary>${esc(x.name)} ${pill(nf(x.count)+f(" نظر"," comments"))} ${pill(nf(x.videos)+f(" ویدیو"," videos"))}</summary>
    ${note(f("از کانال شما","From your channel")+" "+nf(x.own)+" · "+f("از رقبا","From peers")+" "+nf(x.peer))}
    ${x.examples.map(v=>`<p>${pill(labels[v.kind])} ${link(v,v.text)}</p>`).join("")}</details>`).join(""):empty(f("در نمای مرکز، دسترسی نظرات و سقف بررسی را تنظیم کن یا در «ویدیو و شواهد» نظرهای مجاز را وارد کن.","Choose a comment budget on Overview, then run enrichment."),fill())}</section>`
 }
 function trends(){
  const names=f({thin:"شواهد ناکافی",observing:"در حال پایش",emerging:"رو به رشد",crowded:"احتمال اشباع",steady:"بدون جهت روشن",fading:"رو به افت"},
                {thin:"Insufficient data",observing:"Observing",emerging:"Emerging",crowded:"Possible saturation",steady:"Mixed or stable",fading:"Fading"});
  body().innerHTML=`<section class="icCard">${hd("trend",tabs.trends+" · "+scopes[r.scope])}
   ${note(f("برای تشخیص جهت رشد، ۳ شمارش با فاصلهٔ حداقل یک ساعت از دست‌کم ۲ کانال مستقل لازم است. تازه‌ترین شمارش باید در ۴۸ ساعت اخیر باشد.","Direction needs 3 counts at least an hour apart on at least 2 independent channels. Latest count must be within 48 hours."))}
   ${r.trends.length?r.trends.map(t=>`<details class="icLine"><summary><strong>${esc(t.name)}</strong>${pill(names[t.state],t.state==="emerging"?"ok":t.state==="fading"?"warn":"")}
     <small>${nf(t.measured)} / ${nf(t.channels)} ${f("کانال با سرعت مشخص","channels measured")}</small><bdi>${count(t.speed)} ${f("بازدید در روز","views/day")}</bdi></summary>
     ${note(f("انتشار این هفته / هفته قبل","New this week / last week")+" · "+nf(t.recent)+" / "+nf(t.previous)+" · "+f("تغییر سرعت روزانه","Change in daily rate")+" "+count(t.change))}
     ${t.proof.map(v=>`<p>${link(v)} · ${esc(v.channel)} · ${count(v.speed)} ${f("بازدید در روز","views/day")} ${v.at?" · "+stamp(v.at):""}</p>`).join("")}</details>`).join(""):empty(f("در این منبع موضوعی پیدا نشد.","No topics in this source."))}
   </section>`
 }
 function checks(){
  const reasons=f({channel:"حساس به حذف کانال",single:"منبع مستقل دوم لازم است",fresh:"شاهد تازه لازم است",format:"قالب یا مبنای مقایسه ناقص است",fragile:"وابسته به یک ویدیو",window:"بازه‌های مستقل نداریم",shift:"رتبه بین بازه‌ها متفاوت است"},
   {channel:"Sensitive to one channel",single:"Needs a second source",fresh:"Needs fresh evidence",format:"Needs format or baseline",fragile:"Depends on one video",window:"No independent period",shift:"Rank varies across periods"});
  body().innerHTML=`<section class="icCard"><div class="icRow">${hd("shield",tabs.checks)}${select("icGoal",f("هدف","Goal"),goals,r.goal)}</div>
   ${note(f("رتبه‌ها بعد از کنار گذاشتن قوی‌ترین ویدیوی هر پیشنهاد از نو محاسبه شده‌اند. بازه‌های هم‌پوشان شاهد مستقل محسوب نمی‌شوند.","Each rank is recalculated without that topic’s strongest video. Overlapping periods are not independent evidence."))}
   ${r.checks.length?r.checks.map(x=>`<details class="icLine"><summary><strong>${nf(x.rank)}. ${esc(x.name)}</strong>
    ${pill(!x.removed?f("بدون شاهد ویدیویی","No peer evidence"):x.after?f("رتبهٔ جدید ","New rank ")+nf(x.after):f("حذف از فهرست","Drops out"),x.issues.includes("fragile")?"warn":"ok")}
    <small>${nf(x.fresh)} ${f("منبع تازه","fresh sources")}</small>${x.after&&x.after!==x.rank?pill(nf(Math.abs(x.rank-x.after))+" "+(x.after>x.rank?f("رتبه افت","places down"):f("رتبه صعود","places up"))):""}</summary>
    ${x.removed?`<p>${f("ویدیوی حذف‌شده در آزمون","Excluded in test")} · <bdi>${esc(x.removed)}</bdi></p>`:""}
    ${x.issues.map(t=>pill(reasons[t])).join(" ")}
    ${x.windows.map(w=>`<p><bdi>${esc(w.window)}</bdi> · ${nf(w.overlap)} ${f("روز هم‌پوشانی","overlapping days")} · ${f("رتبه","rank")} ${count(w.rank)}</p>`).join("")}
    </details>`).join(""):empty(f("پیشنهادی برای اعتبارسنجی نداریم.","No suggestions to validate."))}
    ${act("icToday","spark",f("مشاهدهٔ پیشنهادها","View recommendations"))}</section>`;
  on("icGoal",e=>{opts.goal=e.value;return request()},"onchange");on("icToday",()=>jump(""))
 }
 function visual(){
  const analyzed=r.archive.filter(v=>v.visual&&v.active);
  const fields=f({contrast:"کنتراست",clutter:"تراکم لبه‌ها ٪",faces:"دارای چهره ٪",words:"واژه‌های OCR"},{contrast:"Contrast",clutter:"Edge density %",faces:"With faces %",words:"OCR words"});
  const cues=f({contrast:"کنتراست پایین",busy:"زمینهٔ شلوغ",length:"واژه‌های زیاد"},{contrast:"Low contrast",busy:"Busy background",length:"Many words"});
  const persian=analyzed.filter(v=>v.visual.languages.some(k=>k.startsWith("fa"))).length;
  body().innerHTML=`<section class="icCard">
    <div class="icRow">${hd("eye",nf(analyzed.length)+f(" تصویر تحلیل‌شده"," analyzed covers"))}${act("icInspect","pulse",f("تحلیل محلی تصاویر","Analyze local covers"),"primary")}</div>
    ${note(f("چهره و متن به‌صورت تخمینی شناسایی می‌شوند. کنتراست کلی و تراکم لبه‌ها فقط نشانه‌هایی از خوانایی‌اند.","Face and text detection are estimates. Contrast and edge density are indirect readability cues."))}
    ${pill(f("تصویر با OCR فارسی ","Persian OCR coverage ")+nf(persian)+f(" از "," of ")+nf(analyzed.length),persian?"ok":"warn")}
    ${!persian?note(f("برای خواندن متن فارسی، یک‌بار tools/optional/Install-Local-OCR.cmd را اجرا و دوباره تحلیل کن. شمارش واژه‌ها فقط برای زبان‌های فعال است.","For Persian, run tools/optional/Install-Local-OCR.cmd once, then analyze again. Counts reflect available languages only.")):""}
    ${r.comparison.length?`<div class="icCompare">${r.comparison.map(c=>`<div><small>${groups[c.source==="own"?"own":"peers"]} · ${format(c.format)}</small><strong>${fields[c.metric]}</strong>
    <div class="icRow"><span>${f("برتر","Above")} (${nf(c.nHigh)})</span><b>${nf(c.high)}</b></div>
    <div class="icRow"><span>${f("معمولی","Typical")} (${nf(c.nTypical)})</span><b>${nf(c.typical)}</b></div></div>`).join("")}</div>
     ${note(f("فقط نمونه‌های هم‌قالب و قابل مقایسه با حداقل ۳ ویدیو در هر گروه. این تفاوت‌ها رابطهٔ علّی را نشان نمی‌دهند.","Matched groups with at least 3 videos on each side. Associations do not establish cause."))}`:note(f("برای مقایسه، حداقل ۳ نمونهٔ برتر و ۳ نمونهٔ معمولی هم‌قالب لازم است.","Comparison needs at least 3 above-baseline and 3 typical videos."))}
    </section>
    <div class="icGallery">${analyzed.map(v=>{const z=v.visual;
      return `<article>${videoThumbnail(v.id,"long")}<div>${link(v)}
       <div class="icRow"><div class="icColors">${z.palette.map(c=>`<i title="${esc(c.hex)} · ${nf(c.share)}%" style="background:${/^#[\da-f]{6}$/i.test(c.hex)?c.hex:"transparent"}"></i>`).join("")}</div>
       <small>${nf(z.contrast)} ${fields.contrast}</small></div>
       <small>${f("چهره","Faces")} ${count(z.faces)} · ${f("واژه","Words")} ${count(z.words)} · ${f("تراکم","Density")} ${nf(z.clutter)}%</small>
       <div class="icRead">${z.review==null?pill(f("خوانایی نامشخص","Readability unknown")):z.review.length?z.review.map(k=>pill(cues[k],"warn")).join(" "):pill(f("بدون هشدار خوانایی","No readability flags"),"ok")}</div>
       <details><summary>OCR · ${esc(z.languages.join(" + ")||"—")}</summary><p dir="auto">${esc(z.text||"—")}</p></details></div></article>`}).join("")}</div>`;
  on("icInspect",()=>request("hub_inspect"));$("#icInspect").disabled=!r.quality.images
 }
 function track(){
  const labels=f({near:"نزدیک به هدف",exact:"ثبت دقیق",unknown:"زمان انتشار نامشخص",pending:"در انتظار",missing:"از دست رفته"},
      {near:"Nearby count",exact:"Exact",unknown:"Unknown publication time",pending:"Pending",missing:"Missed"});
  const opt=r.tracking,titles=f(["۱ ساعت","۶ ساعت","۲۴ ساعت","۴۸ ساعت","۷ روز","۱۴ روز","۲۸ روز"],["1 h","6 h","24 h","48 h","7 d","14 d","28 d"]);
  body().innerHTML=`<section class="icCard"><div class="icRow">${hd("clock",tabs.track)}
   ${act("icWatch",opt.enabled?"power":"pulse",opt.enabled?f("توقف پایش","Stop tracking"):f("فعال‌سازی پایش","Enable tracking"),opt.enabled?"":"primary")}</div>
   ${note(f("پایش اختیاری فقط هنگام اجرای سرور مرکز داده یا سرور اصلی کار می‌کند. حدود هر ۳۰ دقیقه و نزدیک موعد هدف، حداکثر ۳ درخواست خواندنی برای ۵۰ انتشار اخیر. زمان‌های از دست‌رفته بازسازی نمی‌شوند.","Optional while the data center or main server runs. Up to 3 read requests per check for 50 recent uploads, about every 30 minutes and near targets. Missed counts are never backfilled."))}
   ${r.pulse?.status==="running"?pill(f("نوبت بعدی پایش مستقل ","Next background check ")+stamp(r.pulse.runtime.releasesNext),"ok"):opt.enabled?pill(f("نوبت بعدی ","Next check ")+stamp(opt.next),"ok"):pill(f("پایش خاموش","Tracking off"))}
   ${opt.error?pill(opt.error==="quota"?f("محدودیت سهمیه","Quota reached"):f("خطای اتصال","Connection error"),"warn"):""}
   ${note(f("≈ ثبت تقریبی · — زمان نامعلوم · × ثبت نشده · … در انتظار. روی هر عدد برو تا زمان ثبت را ببینی.","≈ approximate · — unknown · × missed · … pending. Hover for timing."))}
   <div class="scroll"><table class="icSlots"><thead><tr><th>${f("عنوان ویدیو","Video")}</th>${titles.map(t=>`<th>${t}</th>`).join("")}</tr></thead>
    <tbody>${r.checkpoints.map(v=>`<tr><td>${link(v)}</td>${v.cells.map(c=>`<td title="${esc(labels[c.state]+(c.at?" · "+stamp(c.at):""))}">${c.views!=null?`<bdi>${c.approximate?"≈ ":""}${nf(c.views)}</bdi>`:({pending:"…",unknown:"—",missing:"×"})[c.state]}</td>`).join("")}</tr>`).join("")}</tbody></table></div></section>`;
  on("icWatch",()=>request("hub_tracking",{online:!opt.enabled,enabled:!opt.enabled}));
  $("#icWatch").disabled=!opt.enabled&&!data.connection?.connected;
  if(r.pulse?.status==="running"){$("#icWatch").disabled=true;$("#icWatch").textContent=f("پایش مستقل فعال است","Background tracking on")}
 }
 await request();
 if(alive()&&section==="pulse"){
  if(entry?.setup)$("#pcSetup")?.click();
  if(entry?.alerts)$("#pcAlerts")?.scrollIntoView({block:"start"})
 }
}
