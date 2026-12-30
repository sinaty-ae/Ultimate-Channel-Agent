"use strict";

// Decode only same-origin cached covers. Never request a missing image from YouTube.
function coverSignals(pixels){
 let sum=0,squares=0,saturation=0,warm=0,cool=0;
 const n=pixels.length/4;
 for(let i=0;i<pixels.length;i+=4){
  const r=pixels[i],g=pixels[i+1],b=pixels[i+2];
  const y=(2126*r+7152*g+722*b)/10000,max=Math.max(r,g,b);
  sum+=y;squares+=y*y;saturation+=max?(max-Math.min(r,g,b))/max:0;
  if(r-b>32)warm++;
  if(b-r>32)cool++
 }
 const light=sum/n;
 return {light:Math.round(light),contrast:Math.round(Math.sqrt(Math.max(0,squares/n-light*light))),
         saturation:Math.round(saturation*100/n),tone:warm-cool>.12*n?"warm":cool-warm>.12*n?"cool":"neutral"}
}
async function inspectCover(owner,id){
 if(!/^[a-zA-Z0-9_-]{11}$/.test(id))return null;
 try{
  const img=new Image();
  img.src="/thumb/"+encodeURIComponent(owner)+"/"+id;
  await img.decode();
  const canvas=document.createElement("canvas");
  canvas.width=48;canvas.height=27;
  const ctx=canvas.getContext("2d",{willReadFrequently:true});
  ctx.drawImage(img,0,0,48,27);
  return coverSignals(ctx.getImageData(0,0,48,27).data)
 }catch{return null}
}

async function strategyDesk({st,owner,stamp,external,go,search,segment,bind}){
 const root=$("#rdPanel");
 const live=()=>root.isConnected&&slug===owner&&st.view==="strategy";
 const s=st.editorial??={tab:"ideas",scope:"direct",window:"",key:"",filter:"all",term:"",side:"peers",show:"all",query:"",limit:12,peer:"all"};
 const sources=f({direct:"رقبای مستقیم",watch:"فهرست پایش مستقیم",reference:"منابع زبان دیگر"},
                 {direct:"Direct peers",watch:"Direct watchlist",reference:"Other languages"});
 const labels=f({ideas:"ایده‌های محتوا",videos:"عملکرد ویدیوها",patterns:"عنوان و تامبنیل",compare:"مقایسهٔ موضوع‌ها"},
                {ideas:"Ideas",videos:"Video performance",patterns:"Titles & covers",compare:"Topic comparison"});
 const kinds=f({all:"همه",gap:"جای خالی",more:"ادامهٔ درس"},{all:"All",gap:"Gaps",more:"Follow-ups"});
 const flags=f({all:"همهٔ ویدیوها",above:"بالاتر از معمول",outlier:"بازدید غیرعادی",thin:"دادهٔ ناکافی",usual:"سایر ویدیوها"},
               {all:"All videos",above:"Above typical",outlier:"Outlier",thin:"Insufficient data",usual:"Other videos"});
 const ratio=n=>n==null?"—":`<bdi dir="ltr">${nf(n)}×</bdi>`;
 const heading=(k,t)=>`<h3>${icon(k,17)}${t}</h3>`;
 const nothing=(a,b)=>`<div class="sxEmpty">${icon("info",22)}<p>${f(a,b)}</p></div>`;
 const label=x=>x.gap===null?f("پوشش نامعلوم","Unknown coverage"):x.gap?kinds.gap:kinds.more;
 const norm=t=>t.toLocaleLowerCase().normalize("NFKC").replace(/[يى]/g,"ی").replace(/ك/g,"ک").replace(/[\u064b-\u065f\u200c\s]/g,"");
 let t,byId,images=new Map(),seq=0;
 const sideOptions=()=>({peers:sources[t.scope],own:f("کانال من","My channel")});
 const sideBar=()=>segment("sxSide",sideOptions(),s.side,f("فهرست ویدیو","Video source"));
 const evidence=(n,c)=>nf(n)+" "+f("ویدیو","videos")+" · "+nf(c)+" "+f("کانال","channels");
 const clipLink=v=>/^[\w-]{11}$/.test(v.id||"")?external(v.id,v.title):`<bdi>${esc(v.title)}</bdi>`;
 const thumb=v=>v.image?videoThumbnail(v.id,v.format):`<span class="sxFallback">${icon("play",20)}</span>`;
 const basis=v=>v.metric==="first24"?f("۲۴ ساعت اول","First 24 hours"):v.own?f("بازهٔ گزارش","Report window"):f("بازدید عمومی","Public views");
 const warn=f("قالب نامشخص","Unknown format");
 function clip(v){
  const what=v.own?format(v.format):v.channel;
  const type=v.tentative?warn:format(v.format);
  return `<article class="sxClip"><div class="sxRow">${thumb(v)}
    <div><small>${esc(what)} · ${v.own?basis(v):nf(v.age)+f(" روزه"," days old")}</small>
     <div>${clipLink(v)}</div></div>
    <div class="sxIndex ${v.ratio>=1.25?"sxUp":""}"><strong>${ratio(v.ratio)}</strong>
     <small>${v.value==null?"—":nf(v.value)+" "+f("بازدید","views")}</small></div></div>
    <details><summary>${v.flag==="outlier"?flags.outlier:v.flag==="thin"?flags.thin:f("مبنای مقایسه","Comparison basis")} · ${v.own?basis(v):type}</summary>
     <p>${basis(v)} · ${v.value==null?"—":nf(v.value)} · ${f("میانهٔ","Median of")} ${nf(v.n)} ${f("ویدیوی دیگر","other videos")} · ${v.baseline==null?"—":nf(v.baseline)}</p>
     ${v.own?`<p>${f("کل بازدید در بازه","Total window views")} ${num(v.views)} · CTR ${num(v.ctr,"%")} · ${f("جذب در هزار بازدید","Subscribers per 1K views")} ${num(v.per1k)}</p>`:
      `<p>${f("انتشار","Published")} ${stamp(v.published)} · ${f("ثبت","Observed")} ${stamp(v.at)} · ${v.band==="early"?f("کمتر از یک روز","Under one day"):`<bdi>${esc(v.band)}</bdi> ${f("روز","days")}`}</p>`}
     ${v.ratio==null?note(f("برای محاسبه، مقدار معتبر و دست‌کم سه نمونهٔ دیگر با میانهٔ مثبت لازم است.","Requires a valid value and three other samples with a positive median.")):""}
     ${v.tentative?note(f("قالب‌ها ممکن است متفاوت باشند. این ضریب فقط نشانه‌ای برای بررسی است.","Formats may differ. Use this ratio only for exploration.")):""}
    </details></article>`
 }
 function intro(){
  const stats=[[t.channels,"users",f("کانال","Channels")],[t.peers.length,"play",f("ویدیوی مرتبط","Matching videos")],
               [t.peers.filter(v=>v.flag==="outlier").length,"trend",flags.outlier],[t.gaps,"bulb",f("جای خالی احتمالی","Possible gaps")]];
  const options=Object.fromEntries(t.windows.map(w=>[w.key,w.source.toUpperCase()+" · "+w.start+" → "+w.end]));
  return `<div class="sxHead">
   <div><h2>${f("استراتژی محتوا","Content strategy")}</h2><p>${icon("shield",15)} ${f("تحلیل محلی","Local analysis")} · ${f("آخرین نمونه","Latest sample")} ${stamp(t.observed)}</p></div>
   ${select("sxScope",f("منبع تحلیل","Source"),sources,t.scope)}
   ${t.windows.length?select("sxWindow",f("گزارش کانال من","My report"),options,t.window):""}
  </div>
  <div class="sxStats">${stats.map(([n,i,text],index)=>`<button type="button" id="sxStat${index}" ${n?"":"disabled"}>${icon(i,19)}<strong>${nf(n)}</strong><span>${text}</span></button>`).join("")}</div>
  <div class="sxNav sectionTabs" role="group" aria-label="${f("نمای تحلیل","Analysis view")}">${Object.entries(labels).map(([k,v],i)=>`<button type="button" aria-pressed="${s.tab===k}" id="sxTab-${k}">${icon(["bulb","play","grid","channel"][i],17)}${v}</button>`).join("")}</div>
  <div id="sxBody"></div>
  <details class="sxHow"><summary>${f("منبع داده و روش محاسبه","Data sources & method")}</summary>
   <p>${f("نمونه‌های عمومی ۹۰ روز گذشته با ثبت کمتر از ۸ روز. کشف مستقیم، فهرست پایش و منابع زبان دیگر جدا هستند. هر بار فقط یک گزارش از کانال شما استفاده می‌شود.","Public uploads from the past 90 days sampled within 8 days. Direct discovery, direct watchlist and other languages are separate. One own report at a time.")}</p>
   <p>${f("ضریب هر ویدیو از تقسیم بازدید بر میانهٔ دست‌کم سه ویدیوی دیگر همان کانال و قالب به دست می‌آید. برای رقبا، سن هنگام ثبت در گروه‌های ۱ تا ۷، ۸ تا ۳۰ و ۳۱ تا ۹۰ روز جداست. قالب نامشخص فقط با نامشخص مقایسه می‌شود.","Each ratio divides views by the median of at least three other videos in the same channel and format. Peer age buckets are 1–7, 8–30 and 31–90 days at observation. Unknown formats form an exploratory group.")}</p>
   <p>${f("عملکرد غیرعادی به دست‌کم ۴ نمونهٔ دیگر، ضریب ۲ یا بالاتر و اختلاف حداقل ۱۰ بازدید و سه برابر میانهٔ انحراف مطلق نیاز دارد. این عدد سرعت رشد نیست.","Outliers require four other videos, at least 2× the median and an excess of at least 10 views and three median absolute deviations. This measures relative views, not growth speed.")}</p>
   <p>${f("اگر برای دست‌کم ۴ ویدیو و ۷۵٪ یک قالب، بازدید روز اول موجود باشد همان معیار به کار می‌رود. در غیر این صورت بازدید در بازه ملاک است. ضریب ۱ یعنی هم‌سطح میانه.","First-day views are used if at least four and 75% of videos in a format have them. Otherwise window views apply. 1× indicates median performance.")}</p>
  </details>`
 }
 function frame(){
  if(!live())return;
  root.innerHTML=`<section class="sxDesk">${intro()}</section>`;
  on("sxScope",el=>load(el.value,t.window),"onchange");
  on("sxWindow",el=>load(t.scope,el.value),"onchange");
  for(let i=0;i<4;i++)on("sxStat"+i,()=>{
   if(i===3)Object.assign(s,{filter:"gap",term:"",key:""});
   else Object.assign(s,{show:i===2?"outlier":"all",side:"peers",query:"",peer:"all",limit:12});
   $("#sxTab-"+(i===3?"ideas":"videos")).click();
   $(".sxNav").scrollIntoView({block:"start"});
   if(i===0)$("#pick-sxPeer")?.click()
  });
  for(const k in labels)on("sxTab-"+k,()=>{
   s.tab=k;for(const e of $$(".sxNav button"))e.setAttribute("aria-pressed",String(e.id==="sxTab-"+k));
   draw()
  });
  choices.mount();draw()
 }
 async function load(scope,window){
  const token=++seq;
  root.innerHTML=`<div class="sxLoading" role="status">${icon("pulse")} ${f("در حال تحلیل داده‌های همین دستگاه…","Analysing saved data…")}</div>`;
  try{
   const result=await call("strategy",{scope,window},owner);
   if(!live()||token!==seq)return;
   t=result;
   if(s.scope!==scope){Object.assign(s,{scope,peer:"all",term:"",query:"",key:"",filter:"all",show:"all",side:"peers",slice:"all",limit:12})}
   s.window=t.window;byId=new Map([...t.own,...t.peers].map(v=>[v.id,v]));
   frame()
  }catch(e){
   if(!live()||token!==seq)return;
   root.innerHTML=note(e.message)+act("sxRetry","refresh",f("بازخوانی محلی","Read local data again"));
   on("sxRetry",()=>load(scope,""))
  }
 }
 function draw(){
  const body=$("#sxBody");
  if(s.tab==="ideas")ideas(body);
  else if(s.tab==="videos")videos(body);
  else if(s.tab==="compare")compare(body);
  else patterns(body);
  choices.mount()
 }
 function ideas(body){
  if(!t.ideas.length){
   body.innerHTML=nothing("از این منبع هنوز موضوع مشترک یا قابل‌تشخیصی نداریم. منبع را تغییر بده یا پرونده‌ها را ببین.","No matching topics in this source yet. Switch sources or review profiles.")+act("sxProfiles","users",f("پروندهٔ رقبا","Peer profiles"));
   on("sxProfiles",()=>go("intel"));return
  }
  body.innerHTML=`<div class="sxSplit"><aside class="sxList">
   <div class="sxBetween">${heading("sort",f("اولویت تولید","Production queue"))}<b id="sxCount"></b></div>
   ${search("sxFind",s.term,f("جست‌وجوی موضوع یا عنوان","Search topics or titles"))}
   ${segment("sxFilter",kinds,s.filter,f("پوشش موضوع","Coverage"))}
   <div id="sxChoices"></div></aside><div id="sxDetail"></div></div>`;
  function show(){
   const list=t.ideas.filter(x=>(s.filter==="all"||x.gap===(s.filter==="gap"))&&norm(x.name+x.title).includes(norm(s.term)));
   $("#sxCount").textContent=nf(list.length);
   const active=list.find(x=>x.key===s.key)||list[0];
   $("#sxChoices").innerHTML=list.map(x=>`<button type="button" class="sxChoice" aria-pressed="${x===active}">
    <span><strong>${esc(x.name)}</strong><small>${label(x)} · ${evidence(x.videos.length,x.channels)}</small></span><b>${nf(x.score)}</b></button>`).join("");
   if(!active){
    $("#sxDetail").innerHTML=nothing("موضوعی با این فیلتر پیدا نشد.","No topics match these filters.")+act("sxReset","refresh",f("پاک‌کردن فیلتر","Reset filter"));
    on("sxReset",()=>{s.term="";s.filter="all";ideas(body)});return
   }
   function pick(x,jump){
    s.key=x.key;
    $$(".sxChoice").forEach((el,i)=>el.setAttribute("aria-pressed",String(list[i]===x)));
    detail(x);
    if(jump&&matchMedia("(max-width:760px)").matches)$("#sxDetail").scrollIntoView({block:"start"})
   }
   $$(".sxChoice").forEach((el,i)=>el.onclick=()=>pick(list[i],true));
   pick(active,false)
  }
  $("#sxFind").oninput=e=>{s.term=e.target.value;show()};
  bind("sxFilter",v=>{s.filter=v;show()});show()
 }
 function detail(x){
  const why=f({breadth:"تعداد کانال",depth:"تعداد ویدیو",lift:"عملکرد نسبی",fresh:"تازگی انتشار",gap:"جای خالی",fit:"برنامهٔ کانال"},
              {breadth:"Channels",depth:"Videos",lift:"Relative views",fresh:"Freshness",gap:"Gap",fit:"Channel plan"});
  const maxima={breadth:30,depth:15,lift:20,fresh:15,gap:10,fit:10};
  const confidence=f({limited:"شواهد محدود",mixed:"نتایج متفاوت",explore:"قالب نامشخص",corroborated:"چند منبع مستقل"},
                     {limited:"Limited evidence",mixed:"Mixed results",explore:"Unverified format",corroborated:"Multiple sources"});
  const related=x.bridge?[x.bridge]:x.covered;
  const proof=x.videos.map(id=>byId.get(id));
  const indices=proof.map(v=>v.ratio).filter(n=>n!=null);
  const assessment=x.confidence==="mixed"?
   f("بازدید نسبی بین "+nf(Math.min(...indices))+" و "+nf(Math.max(...indices))+" برابر بوده. اول با یک مثال کوتاه امتحانش کن.",
     uiLocale.format("Relative views range from @1× to @2×. Test a short example first.",nf(Math.min(...indices)),nf(Math.max(...indices)))):
   x.confidence==="limited"?f("هنوز دو کانال با نمونهٔ قابل‌سنجش نداریم. این ایده را آزمایشی در نظر بگیر.","Fewer than two channels have measurable samples. Treat this as a test idea."):
   x.confidence==="explore"?f("قالب بعضی ویدیوها مشخص نیست. نمونه‌ها را قبل از انتخاب بررسی کن.","Some formats are unknown. Review the examples before choosing."):
   f("برای این موضوع حداقل دو کانال نمونهٔ قابل‌سنجش دارند.","At least two channels have measurable examples.");
  $("#sxDetail").innerHTML=`
   <article class="sxHero">
    <div class="sxLead"><div>
     <div class="sxTags"><b>${icon("spark",15)} ${esc(x.name)}</b><span>${label(x)}</span><span>${confidence[x.confidence]}</span></div>
     <h2>${esc(x.title)}</h2><p>${esc(x.hook)}</p></div>
     <div class="sxScore"><div style="--score:${x.score}%"><strong>${nf(x.score)}</strong></div><small>${f("اولویت از ۱۰۰","Priority / 100")}</small></div>
    </div>
    <div class="sxButtons">${act("sxStudio","pen",f("انتقال به کارگاه","Use in studio"),"primary")}
     ${act("sxPlan","grid",f("طرح ویدیو","Video outline"))}
     ${act("sxWhy","pie",f("چرا این امتیاز؟","Why this score?"))}</div>
    <div id="sxBreakdown" hidden>${Object.keys(why).map(k=>`<div><span>${why[k]}</span><bdi dir="ltr">${nf(x.parts[k])} / ${nf(maxima[k])}</bdi>
       <div class="sxTrack"><i style="width:${x.parts[k]*100/maxima[k]}%"></i></div></div>`).join("")}
     <p>${nf(x.measuredChannels)} ${f("کانال با دادهٔ کافی","channels with measurable views")} · ${f("تازه‌ترین نمونه","Newest upload")} ${nf(x.recent)} ${f("روز پیش","days ago")}</p>
     <p>${f("امتیاز جمع این شش عامل است. ضریب بازدید برای تک‌منبع‌ها و عنوان‌های چندموضوعی وزن کمتری دارد. این عدد احتمال موفقیت نیست.","The six scores add up. Relative views get less weight for one measured channel or only multi-topic evidence. This is an editorial priority.")}</p></div>
    <div id="sxOutline" hidden><ol>${x.outline.map(a=>`<li>${esc(a)}</li>`).join("")}</ol>
    <small>${f("دو متن پیشنهادی برای تامبنیل","Two cover copy options")}</small>
    <div class="sxTags">${x.cover.map(a=>`<b>${esc(a)}</b>`).join("")}</div></div>
   </article>
   <div class="sxPaper">
    <div class="sxBetween">${heading("network",f("شواهد این پیشنهاد","Evidence for this idea"))}<small>${evidence(x.videos.length,x.channels)}</small></div>
    <p>${x.gap===true?f("در عنوان‌ها و نام‌های قبلیِ "+nf(t.library)+" ویدیوی محلی تطابقی پیدا نشد. ممکن است داخل درس‌ها مطرح شده باشد.",uiLocale.format("No title or alias match in @1 local videos. The topic may still appear inside a lesson.",nf(t.library))):x.gap===false?f("این موضوع قبلاً در عنوان‌های کانال دیده شده. برای ادامه، مثال تازه‌ای انتخاب کن.","Already present in your titles. Use a new example for a follow-up."):f("برای تشخیص جای خالی هنوز عنوانی از کانال نداریم.","No own titles available to assess gaps.")}</p>
    ${related.length?`<div class="sxBridge">${icon("cc",17)}<div><small>${x.bridge?f("درس مرتبط از کانال شما","Connect to this lesson"):f("پوشش قبلی","Earlier coverage")}</small>${related.slice(0,2).map(v=>`<div>${clipLink(v)}</div>`).join("")}</div></div>`:""}
    <p class="sxReason">${icon("info",16)}${esc(assessment)}</p>
    <div class="sxBetween sxCaption"><strong>${sources[t.scope]}</strong><small>${nf(x.measured)} ${f("ویدیوی قابل‌سنجش","measurable videos")}</small></div>
    ${proof.slice(0,4).map(clip).join("")}
    ${proof.length>4?`<details><summary>${f("نمایش بقیه","Remaining examples")} · ${nf(proof.length-4)}</summary>${proof.slice(4).map(clip).join("")}</details>`:""}
   </div>`;
  for(const [id,panel] of [["sxPlan","sxOutline"],["sxWhy","sxBreakdown"]]){
   const btn=$("#"+id),el=$("#"+panel);
   btn.setAttribute("aria-controls",panel);btn.setAttribute("aria-expanded","false");
   on(id,()=>{el.hidden=!el.hidden;btn.setAttribute("aria-expanded",String(!el.hidden))})
  }
  on("sxStudio",()=>startDraft(x.name,x.outline.join("\n"),{title:x.title,hook:x.hook,thumb:x.cover[0]}))
 }
 function videos(body){
  const rows=t[s.side],opts={all:f("همهٔ کانال‌ها","All channels"),...Object.fromEntries(rows.map(v=>[v.cid,v.channel]))};
  body.innerHTML=`<section class="sxPaper"><div class="sxBetween">${heading("trend",f("بازدید نسبت به معمول کانال","Views vs channel norm"))}${sideBar()}</div>
   <p>${f("۱× یعنی بازدید برابر میانهٔ گروه مشابه. ضریب‌های قالب نامشخص تقریبی‌اند. ردیف را برای دیدن مبنا باز کن.","1× means the median of similar videos. Ratios for unknown formats are exploratory. Expand a row to see its baseline.")}</p>
   <div class="sxTools">${search("sxVideoSearch",s.query,f("عنوان یا نام کانال","Title or channel"))}
   ${s.side==="peers"?select("sxPeer",f("کانال","Channel"),opts,s.peer):""}
   ${select("sxShow",f("عملکرد","Result"),flags,s.show)}</div>
   <div id="sxResults"></div></section>`;
  const show=()=>{
   const list=rows.filter(v=>(s.show==="all"||v.flag===s.show||(s.show==="above"&&v.flag==="outlier"))&&
    (s.side==="own"||s.peer==="all"||s.peer===v.cid)&&norm(v.title+v.channel).includes(norm(s.query)));
   $("#sxResults").innerHTML=list.length?`<small>${nf(list.length)} ${f("ویدیو به ترتیب ضریب بازدید","videos ranked by relative views")}</small>
     <div class="sxGrid">${list.slice(0,s.limit).map(clip).join("")}</div>
     ${list.length>s.limit?act("sxMore","plus",f("نمایش بیشتر","Show more")):""}`:
     nothing("ویدیویی با این شرایط موجود نیست.","No videos match the current filters.");
   on("sxMore",()=>{s.limit+=12;show()})
  };
  $("#sxVideoSearch").oninput=e=>{s.query=e.target.value;s.limit=12;show()};
  for(const [id,key] of [["sxPeer","peer"],["sxShow","show"]])on(id,el=>{s[key]=el.value;s.limit=12;show()},"onchange");
  bind("sxSide",v=>{s.side=v;s.limit=12;s.query="";s.show="all";s.peer="all";draw()});
  show()
 }
 const track=(n,max,color="")=>`<div class="sxTrack ${color}"><i style="width:${Math.min(100,100*(n||0)/max)}%"></i></div>`;
 function compare(body){
  const shared=t.ideas.filter(x=>x.gap===false);
  body.innerHTML=`<section class="sxPaper">
    ${heading("channel",f("عملکرد موضوع‌های مشترک","Shared topic performance"))}
    <p>${f("هر ستون میانهٔ ضریب بازدید نسبت به معمول همان کانال است. دوره و قالب‌ها متفاوت‌اند. با این اعداد دربارهٔ برنده یا تعداد بازدید بیشتر نتیجه‌گیری نکن.","Each side shows median relative views within its own baselines. Different periods and formats prevent a direct ranking by reach.")}</p>
    <div class="sxCompare sxNames"><span>${f("موضوع","Topic")}</span><b>${sideOptions().own}</b><b>${sideOptions().peers}</b></div>
    ${shared.length?shared.map((x,i)=>{
      const max=Math.max(1,x.ownIndex||0,x.peerIndex||0);
      return `<button class="sxCompare" type="button" data-i="${i}"><strong>${esc(x.name)} ${icon("next",14)}</strong>
       ${[[x.ownIndex,x.ownMeasured],[x.peerIndex,x.measured]].map(([index,n],j)=>`<div><div class="sxBetween"><b>${ratio(index)}</b><small>${nf(n)} ${f("نمونه","samples")}</small></div>${track(index,max,j?"sxBlue":"")}</div>`).join("")}</button>`
     }).join(""):nothing("موضوع مشترک با عنوان‌های کانال پیدا نشد.","No matching topics in your local library.")}
    <p>${f("خط تیره یعنی نمونهٔ قابل‌سنجش موجود نیست. برای دیدن ویدیوها روی موضوع بزن. مقیاس هر ردیف جداست.","Dashes indicate no measurable samples. Select a topic to inspect the videos. Each row has its own scale.")}</p>
    <div id="sxPair"></div></section>`;
  $$(".sxCompare[data-i]").forEach((el,i)=>el.onclick=()=>{
   const x=shared[i];
   $$(".sxCompare[data-i]").forEach(b=>b.setAttribute("aria-pressed",String(el===b)));
   $("#sxPair").innerHTML=`<h3>${esc(x.name)}</h3><div class="sxGrid">${[["own",x.ownVideos],["peers",x.videos]].map(([key,ids])=>`<div><strong>${sideOptions()[key]}</strong>${ids.length?ids.map(id=>clip(byId.get(id))).join(""):note(f("در این بازه نمونه نداریم.","No sample in this window."))}</div>`).join("")}</div>`;
   $("#sxPair").scrollIntoView({block:"nearest"})
  })
 }
 function finding(items){
  // Surface one testable pattern, not a causal recommendation.
  const possible=items.filter(x=>x.ready&&x.withIndex>=1&&x.withIndex-x.withoutIndex>=.15)
    .sort((a,b)=>(b.withIndex-b.withoutIndex)-(a.withIndex-a.withoutIndex));
  const lead=possible[0];
  const msg=lead?f("برای تست بعدی «"+lead.name+"» را بررسی کن. میانه با این ویژگی "+nf(lead.withIndex)+" و بدون آن "+nf(lead.withoutIndex)+" برابر بود.",
                   uiLocale.format("Consider testing “@1”. Median views with this feature were @2× versus @3× without it.",lead.name,nf(lead.withIndex),nf(lead.withoutIndex))):
    items.some(x=>x.ready)?f("هیچ ویژگی در این نمونه برتری روشنی برای پیشنهاد تست نداشت.","No feature met the threshold for a suggested test."):
    f("برای نتیجه‌گیری به نمونه‌های بیشتری از هر دو گروه نیاز داریم.","More measurable samples are needed on both sides.");
  return `<div class="sxFinding">${icon("info",16)}${esc(msg)}</div>`
 }
 function feature(name,x){
  const max=Math.max(1,x.withIndex||0,x.withoutIndex||0);
  return `<details class="sxFeature"><summary><span>${name}<small>${x.ready?f("با ویژگی / بدون ویژگی","With / without"):f("نمونهٔ ناکافی","Small sample")}</small></span>
   ${[[x.withIndex,x.count],[x.withoutIndex,x.other]].map(([m,n],i)=>`<span><b>${ratio(x.ready?m:null)}</b> · ${nf(n)} ${f("نمونه","samples")}${track(x.ready?m:0,max,i?"sxBlue":"")}</span>`).join("")}</summary>
   ${x.examples.map(id=>clip(byId.get(id))).join("")||note(f("نمونه‌ای با این ویژگی نداریم.","No examples with this feature."))}</details>`
 }
 function patterns(body){
  const names=f({question:"پرسشی",number:"دارای عدد",compact:"تا ۴۵ نویسه",contrast:"مقایسه یا انتخاب",lesson:"نشانهٔ آموزشی"},
                {question:"Question",number:"Has digits",compact:"Up to 45 characters",contrast:"Choice or contrast",lesson:"Lesson cue"});
  const side=s.side,own=side==="own";
  const slices=own?{all:f("هر دو قالب","Both formats"),short:format("short"),long:format("long")}:
    {all:f("همهٔ کانال‌ها","All channels"),...Object.fromEntries(t.peers.map(v=>[v.cid,v.channel]))};
  const key=Object.hasOwn(slices,s.slice)?s.slice:"all";
  const rows=key==="all"?t[side]:t[side].filter(v=>(own?v.format:v.cid)===key);
  const titleStats=key==="all"?t.patterns[side]:t.patterns.slices[key];
  body.innerHTML=`<section class="sxPaper"><div class="sxBetween">${heading("grid",f("آزمایش عنوان و تصویر","Packaging research"))}<div class="sxButtons sxSubset">${sideBar()}${select("sxSlice",own?f("قالب","Format"):f("کانال","Channel"),slices,key)}</div></div>
    <p>${f("هر ویژگی را با نبود آن مقایسه کن. ضریب فقط با حداقل سه ویدیوی قابل‌سنجش در هر طرف نمایش داده می‌شود. نمونه‌ها انتخابی‌اند و رابطهٔ علت و معلولی را ثابت نمی‌کنند.","Compare median relative views with and without each feature. Both groups need at least three measurable videos. These selected samples cannot establish causation.")}</p>
    <div class="sxLegend"><span>${f("دارای ویژگی","With feature")}</span><span>${f("بدون ویژگی","Without")}</span></div>
    <div class="sxPatterns"><div>${heading("pen",f("ساختار عنوان","Title structure"))}
     ${finding(titleStats.map(x=>({...x,name:names[x.key]})))}
     ${titleStats.map(x=>feature(names[x.key],x)).join("")}
     <p>${f("هشتگ‌ها کنار گذاشته می‌شوند. هر ردیف را برای دیدن نمونه‌ها باز کن.","Hashtags are excluded. Open any row for examples.")}</p></div>
    <div>${heading("eye",f("ویژگی تامبنیل","Thumbnail features"))}<div id="sxVisual" role="status">${f("بررسی تصاویر محلی…","Reading local covers…")}</div></div></div>
    <div id="sxGallery"></div></section>`;
  bind("sxSide",v=>{s.side=v;s.peer="all";s.slice="all";draw()});
  on("sxSlice",el=>{s.slice=el.value;draw()},"onchange");
  visual($("#sxVisual"),rows)
 }
 async function visual(node,rows){
  const pending=rows.filter(v=>v.image),decoded=[];
  for(let i=0;i<pending.length;i+=5){
   if(!node.isConnected)return;
   await Promise.all(pending.slice(i,i+5).map(async v=>{
    if(!images.has(v.id))images.set(v.id,inspectCover(owner,v.id));
    const a=await images.get(v.id);
    if(a)decoded.push({...v,a})
   }))
  }
  if(!node.isConnected||!live())return;
  decoded.sort((a,b)=>rows.indexOf(byId.get(a.id))-rows.indexOf(byId.get(b.id)));
  const measurable=decoded.filter(v=>v.ratio!=null);
  const mid=list=>{
   const a=list.map(v=>v.ratio).sort((a,b)=>a-b),i=Math.floor(a.length/2);
   return !a.length?null:a.length%2?a[i]:(a[i-1]+a[i])/2
  };
  const features=[[f("روشن","Bright"),a=>a.light>=120],[f("کنتراست بالا","High contrast"),a=>a.contrast>=60],
    [f("رنگ اشباع","Vivid"),a=>a.saturation>=45],[f("رنگ گرم","Warm"),a=>a.tone==="warm"]];
  const tones=f({warm:"گرم",cool:"سرد",neutral:"خنثی"},{warm:"Warm",cool:"Cool",neutral:"Neutral"});
  const metrics=features.map(([name,test])=>{
    const yes=measurable.filter(v=>test(v.a)),no=measurable.filter(v=>!test(v.a));
    return {name,count:yes.length,other:no.length,withIndex:mid(yes),withoutIndex:mid(no),
           ready:Math.min(yes.length,no.length)>=3,examples:yes.slice(0,2).map(v=>v.id)}
  });
  node.innerHTML=`<p>${nf(decoded.length)} ${f("تصویر محلی از","local covers of")} ${nf(rows.length)} · ${nf(measurable.length)} ${f("قابل‌سنجش","measurable")}</p>`+
   (decoded.length?finding(metrics)+metrics.map(x=>feature(x.name,x)).join("")+note(f("حد روشنایی ۱۲۰، کنتراست ۶۰ و اشباع ۴۵٪ است. به نرخ کلیک رقبا دسترسی نداریم.","Mean brightness ≥120, deviation ≥60, saturation ≥45%. No peer click-through data.")):
   nothing("تصویر خوانا برای این مجموعه روی دستگاه نیست. عنوان‌ها همچنان قابل بررسی‌اند.","No readable covers on this device for this group. Title research remains available."));
  $("#sxGallery").innerHTML=decoded.length?heading("grid",f("نمونه‌های ذخیره‌شده","Saved covers"))+`<div class="sxGallery">${decoded.map(v=>`<article>
    ${thumb(v)}<div class="sxBetween"><strong>${ratio(v.ratio)}</strong><small>${tones[v.a.tone]} · ${f("کنتراست","Contrast")} ${nf(v.a.contrast)}</small></div>
    ${clipLink(v)}</article>`).join("")}</div>`:""
 }
 await load(s.scope,s.window)
}
