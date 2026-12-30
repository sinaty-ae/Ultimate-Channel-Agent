"use strict";
// Local profile view. Avoid fetching remote media when a dossier is opened.
function peerDesk({board,st,owner,connected,request,paint,go,groups,genres,explain,filterWhy,stamp,external,search,segment,bind}){
 const {cards,lab,weights,own}=board.insight;
 const area=$("#rdPanel");
 const labels={...groups,watch:f("تحت پایش","Watched"),filtered:f("حذف‌شده","Excluded"),past:f("سابقه","History")};
 const name=k=>labels[k]||f("نامشخص","Unknown");
 const num=v=>v==null?"—":nf(v,1),pct=v=>v==null?"—":num(v)+f("٪","%");
 const date=t=>t?esc(stamp(t)):"—";
 const grade=c=>c.score?.value;
 const state=st.dossier??={id:null,view:"profiles",scope:"all",group:"all",order:"power",query:"",tab:"summary"};
 const title=(i,t)=>`<h3>${icon(i,17)}${t}</h3>`;
 const summary=(key,k,n,i)=>`<button data-index="${key}" aria-pressed="${state.scope===key&&state.view!=="lab"}"><i>${icon(i,17)}</i><span>${k}</span><b>${nf(n)}</b></button>`;
 const modes={all:()=>true,direct:c=>c.group==="direct",emerging:c=>c.emerging,changed:c=>c.changed};
 const direct=cards.filter(modes.direct);
 const why=(r)=>r.reasons?.map(k=>filterWhy[k]||explain({reasons:[k]})||k).join(" · ")||"";
 area.innerHTML=`<section class="ixDesk">
  <header class="ixTop"><div><h2>${f("پروندهٔ رقبا","Peer profiles")}</h2><small>${f("بر اساس آخرین شواهد ذخیره‌شده روی این دستگاه","Based on the latest evidence saved on this device")}</small></div>
  <div>${act("ixScout","compass",f("برنامهٔ جست‌وجو","Search plan"))}
  ${state.view==="lab"?act("ixLab","users",f("بازگشت به پرونده‌ها","Back to profiles")):act("ixLab","shield",f("آزمایشگاه","Test lab")+(lab?.total?" · "+nf(lab.total):""),"ixPrimary")}</div></header>
  <div class="ixFilters">${summary("all",f("همهٔ پرونده‌ها","All profiles"),cards.length,"grid")}
  ${summary("direct",f("رقیب مستقیم","Direct peers"),direct.length,"users")}
  ${summary("emerging",f("نوظهور","Emerging"),cards.filter(modes.emerging).length,"trend")}
  ${summary("changed",f("تغییر وضعیت","Reclassified"),cards.filter(modes.changed).length,"history")}</div>
  <div id="ixContent"></div></section>`;
 const content=$("#ixContent");
 function reset(k="all"){
  Object.assign(state,{query:"",view:"profiles",id:null,scope:k,group:"all",tab:"summary"});
  paint()
 }
 for(const el of area.querySelectorAll("[data-index]"))el.onclick=()=>reset(el.dataset.index);
 on("ixScout",()=>{st.spCap=6;st.spParent=null;go("scout");$(".spHero")?.scrollIntoView({block:"start"})});
 on("ixLab",()=>{state.view=state.view==="lab"?"profiles":"lab";paint()});
 if(state.view==="lab"){showLab();return}
 const options=Object.fromEntries(Object.entries(labels).filter(([k])=>k==="all"||cards.some(c=>c.group===k)));
 options.all=f("همهٔ گروه‌ها","All groups");
 const orders=f({power:"قدرت رقابتی",rank:"پیشنهاد شخصی",time:"تازه‌ترین بررسی",size:"تعداد مشترک"},{power:"Direct first, then strength",rank:"Personalized",time:"Latest review",size:"Subscribers"});
 content.innerHTML=`<div class="ixGrid"><aside class="ixList rdCard">
 ${search("ixFind",state.query,f("نام، شناسه یا عبارت کشف","Name, ID or query"))}
 <div class="ixPicks">${select("ixGroup",f("گروه","Group"),options,state.group)}${select("ixOrder",f("ترتیب","Order"),orders,state.order)}</div>
 <div class="ixLine"><small id="ixCount" role="status"></small><button type="button" id="ixClear">${f("پاک‌کردن فیلترها","Clear filters")}</button></div>
 <div id="ixRows"></div></aside><div id="ixDetail" tabindex="-1"></div></div>`;
 const avatar=c=>{
  const initials=c.name.trim().split(/\s+/).slice(0,2).map(s=>Array.from(s)[0]).join("").toUpperCase();
  const color=["green","blue","violet","accent"][c.id.charCodeAt(c.id.length-1)%4];
  return `<i class="ixAvatar" style="--av:var(--${color})"><bdi>${esc(initials)}</bdi><img alt="" loading="lazy" src="/portrait/${encodeURIComponent(owner)}/${encodeURIComponent(c.id)}"></i>`
 };
 const detail=$("#ixDetail");
 const rows=$("#ixRows");
 let filtered=[],limit=20;
 function list(preserve=false){
  const q=choices.compact(state.query);
  filtered=cards.filter(c=>modes[state.scope](c)&&(state.group==="all"||c.group===state.group)&&
    (!q||[c.id,c.name,...c.terms].some(t=>choices.compact(t).includes(q))));
  const field=c=>state.order==="rank"?-cards.indexOf(c):state.order==="power"?(grade(c)??-1)+(c.group==="direct"?101:0):state.order==="size"?c.subs??-1:c.checked||0;
  filtered.sort((a,b)=>field(b)-field(a)||a.name.localeCompare(b.name));
  if(!preserve){limit=20;rows.scrollTop=0}
  let idx=filtered.findIndex(c=>c.id===state.id);
  if(idx<0)idx=0;
  limit=Math.max(limit,idx+1);
  const c=filtered[idx];
  state.id=c?.id;
  $("#ixCount").textContent=nf(filtered.length)+f(" کانال"," channels");
  rows.innerHTML=filtered.slice(0,limit).map((v,i)=>`<button class="ixRow" type="button" data-row="${i}" aria-pressed="${v.id===c.id}">
   ${avatar(v)}<span><bdi>${esc(v.name)}</bdi><small>${name(v.group)} · <bdi dir="ltr">…${esc(v.id.slice(-6))}</bdi>${v.learned?" "+icon("spark",12):""}</small></span><strong>${num(grade(v))}</strong></button>`).join("")+
   (limit<filtered.length?`<button id="ixMore" type="button">${f("نمایش بیشتر","Show more")} · ${nf(filtered.length-limit)}</button>`:"");
  on("ixMore",()=>{limit+=20;list(true)});
  if(!c){
   detail.innerHTML=`<div class="rdCard ixEmpty">${icon("compass",30)}<h3>${state.scope==="emerging"?f("هنوز رشد هم‌زمان در دو شاخص دیده نشده","Not enough growth evidence yet"):f("پرونده‌ای در این انتخاب نیست","No matching profiles")}</h3>
   <p>${state.scope==="emerging"?f("برای تشخیص، دست‌کم دو نشانه و حداقل یک شاهد رشد مشترک یا برتری بازدید لازم است. کانال باید هم‌زبان و دارای محتوای آموزشی تازه باشد.","Requires two signals, including subscriber gains or a view lift, plus recent same-language teaching."):f("عبارت یا فیلتر را تغییر بده.","Change the query or reset your filters.")}</p>${act("ixReset","refresh",f("همهٔ پرونده‌ها","All profiles"))}</div>`;
   on("ixReset",()=>reset());return
  }
  show(c);
  if(!preserve&&idx>=5)rows.scrollTop=Math.max(0,rows.children[idx].offsetTop-80)
 }
 rows.onclick=e=>{
  const el=e.target.closest("[data-row]");
  if(!el)return;
  state.tab="summary";
  const c=filtered[+el.dataset.row];state.id=c.id;
  for(const other of rows.querySelectorAll("[data-row]"))other.setAttribute("aria-pressed",String(other===el));
  show(c);
  if(matchMedia("(max-width:900px)").matches){detail.focus({preventScroll:true});detail.scrollIntoView({block:"start"})}
 };
 $("#ixFind").oninput=e=>{state.query=e.target.value;list()};
 on("ixClear",()=>reset());
 on("ixGroup",e=>{state.group=e.value;list()},"onchange");
 on("ixOrder",e=>{state.order=e.value;list()},"onchange");
 function show(c){
  const a=c.activity,g=c.score;
  const certainty=f({low:"کم",medium:"متوسط",high:"زیاد"},{low:"Low",medium:"Medium",high:"High"});
  const datum=(v,t)=>`<div><small>${t}</small><strong dir="ltr">${num(v)}</strong></div>`;
  detail.innerHTML=`<button class="ixReturn" id="ixReturn">${icon("next",15)}${f("فهرست کانال‌ها","Channel list")}</button>
   <section class="rdCard ixHero">
   <div class="ixHeroTop"><div class="ixIdentity">${avatar(c)}<div>
   <div class="ixTags"><span>${name(c.group)}</span>${c.emerging?`<span>${f("نوظهور","Emerging")}</span>`:""}${c.changed?`<span>${f("تغییر وضعیت","Reclassified")}</span>`:""}</div>
   <h2>${external(c.id,c.name,true)}</h2><small><bdi dir="ltr">${esc(c.id)}</bdi></small></div></div>
   <div class="ixStrength"><div class="ixRing" style="--amt:${grade(c)||0}%"><b>${num(grade(c))}</b></div>
   <div>${f("قدرت رقابتی","Competitive strength")}<small>${g&&g.value!=null?f("اطمینان ","Confidence ")+certainty[g.confidence]:f("شواهد ناکافی","Insufficient evidence")}</small></div></div></div>
   <div class="ixFigures">${datum(c.subs,f("مشترک","Subscribers"))}${datum(c.views,f("بازدید کل","Total views"))}${datum(c.videos,f("ویدیو","Uploads"))}${datum(c.recent,f("مرتبط در ۳۰ روز","Relevant in 30d"))}</div>
   <div class="ixFoot"><small>${icon("clock",14)} ${f("آخرین بررسی","Last check")} · ${date(c.checked)}${c.checked&&!a.fresh?f(" · قدیمی"," · stale"):""}</small>
   ${c.first?`<small>${f("اولین مشاهدهٔ ثبت‌شده","First recorded")} · ${date(c.first)}</small>`:""}</div></section>
   ${segment("ixTabs",f({summary:"تحلیل",compare:"مقایسه",videos:"ویدیوها",history:"تاریخچه"},{summary:"Analysis",compare:"Compare",videos:"Videos",history:"History"}),state.tab,f("جزئیات کانال","Profile details"))}
   <div id="ixPane"></div>`;
  on("ixReturn",()=>{$(".ixList").scrollIntoView({block:"start"});$("#ixFind").focus({preventScroll:true})});
  const pane=$("#ixPane");
  function section(tab){
   state.tab=tab;
   if(tab==="history")return timeline(c,pane);
   if(tab==="videos")return clips(c,pane);
   if(tab==="compare")return comparison(c,pane);
   const desc=f({topic:"ارتباط موضوعی",language:"هم‌زبانی عنوان‌ها",regularity:"استمرار انتشار",views:"میانهٔ بازدید",growth:"رشد مشترک",education:"سهم آموزش"},
    {topic:"Topic fit",language:"Title language fit",regularity:"Consistency",views:"Median views",growth:"Subscriber growth",education:"Teaching share"});
   const shift=f({away:"فاصله گرفتن از موضوع",toward:"تمرکز بیشتر بر موضوع",decline:"کاهش سهم موضوع",steady:"تمرکز پایدار",return:"بازگشت به موضوع",mixed:"ترکیب متغیر",insufficient:"دادهٔ ناکافی برای تشخیص تغییر"},
      {away:"Moving off topic",toward:"Increasing focus",decline:"Declining topic share",steady:"Sustained focus",return:"Back on topic",mixed:"Mixed focus",insufficient:"Not enough evidence for a shift"});
   const signals=f({subs:"افزایش مشترک",reach:"بازدید بالاتر",pace:"انتشار سریع‌تر",focus:"افزایش تمرکز"},{subs:"Subscriber gains",reach:"View lift",pace:"Faster publishing",focus:"More focused"});
   const parts=Object.entries(c.mix).sort((a,b)=>b[1]-a[1]),total=parts.reduce((n,[k,v])=>n+v,0);
   const colors=["green","blue","violet","accent","danger","muted","dim","text"];
   const limit=Math.max(1,...a.periods.map(p=>p.total));
   pane.innerHTML=`<div class="ixReason">${icon("info",16)}<div><b>${c.feedback!=="auto"?f("انتخاب شما","Your decision")+" · "+name(c.feedback):f("دلیل دسته‌بندی","Classification evidence")}</b>
   <span>${c.feedback!=="auto"?f("تشخیص خودکار","Automatic")+" · "+name(c.auto)+" · ":""}${esc(why(c))}</span></div>
   ${c.editable?act("ixEdit","pen",f("اصلاح","Edit")):""}</div><div id="ixChoice"></div>
   ${c.learned?`<small class="ixLearned">${icon("spark",16)}${f("تغییر اولویت پیشنهاد بر اساس رأی به کانال‌های مشابه","Priority change from similar channel votes")} · <bdi dir="ltr">${num(c.learned.delta)}</bdi> · ${esc(c.learned.words.join(" · "))}</small>`:""}
   ${!c.checked?`<div class="rdCard ixEmpty">${icon("history",24)}<p>${f("برای این شناسه فقط سابقهٔ کشف موجود است و نمونه‌ای از ویدیوهایش ذخیره نشده.","Only a discovery record is available. There are no sampled uploads.")}</p>${act("ixSeeHistory","history",f("مشاهدهٔ تاریخچه","See history"))}</div>`:`<div class="ixPair"><section class="rdCard ixPanel">${title("sliders",f("جزئیات امتیاز","Score breakdown"))}
   ${Object.entries(weights).map(([k,w])=>{const v=g?.factors[k];return `<div class="ixFactor"><div><span>${desc[k]} <small>· ${pct(w)}</small></span><b>${num(v)}</b></div>
    <div class="ixBar"><i style="width:${v||0}%"></i></div></div>`}).join("")}
    <details><summary>${f("پوشش داده","Evidence coverage")} · ${pct(g?.coverage)}</summary><small>${f("امتیاز از ۱۰۰ و بر اساس وزن‌های موجود است. هم‌زبانی از عنوان‌ها برآورد می‌شود. بدون دو شمارش مشترک با فاصلهٔ ۱ تا ۳۰ روز، رشد در امتیاز نمی‌آید. اطمینان به حجم نمونه و پوشش بستگی دارد.","Score out of 100 using available weights only. Language is estimated from titles. Subscriber growth requires two observations 1–30 days apart. Confidence reflects sample size and coverage.")}</small></details>
    </section>
    <section class="rdCard ixPanel">${title("trend",f("تغییر مسیر محتوا","Content trajectory"))}
    <strong class="ixShift">${shift[a.shift]}</strong>
    <div class="ixPeriods">${a.periods.map((v,i)=>`<div><span>${[f("۳۰ روز آخر","Last 30d"),f("۳۱ تا ۶۰","31–60d"),f("۶۱ تا ۹۰","61–90d")][i]}</span><div class="ixRange"><i style="width:${100*v.total/limit}%"><b style="width:${v.share||0}%"></b></i></div><bdi dir="ltr">${v.total?num(v.matched)+" / "+num(v.total):"—"}${v.complete?"":" *"}</bdi></div>`).join("")}</div>
    <small>${f("مرتبط از کل نمونه تا تاریخ بررسی · * پوشش ناقص","Relevant / sampled as of review · * partial coverage")}</small>
    ${a.signals.length?`<div class="ixTags">${a.signals.map(k=>`<span>${signals[k]}</span>`).join("")}</div>`:""}
    ${total?`<div class="ixMix"><b>${f("ترکیب محتوای ۹۰ روزه","90-day mix")}</b><div>${parts.map(([k,v],i)=>`<i style="flex:${v};background:var(--${colors[i]})"></i>`).join("")}</div>
    ${parts.map(([k,v],i)=>`<span style="--color:var(--${colors[i]})">${genres[k]||esc(k)} · ${nf(v)}</span>`).join("")}</div>`:""}
    </section></div>`}`;
   on("ixSeeHistory",()=>$('#ixTabs [data-value="history"]').click());
   on("ixEdit",()=>edit(c))
  }
  bind("ixTabs",section);section(state.tab)
 }

 function edit(c){
  const opts={auto:f("تشخیص خودکار","Automatic")};
  if(c.recent)for(const k of ["direct","reference","practice","inspect"])opts[k]=name(k);
  opts.ignored=name("ignored");
  $("#ixChoice").innerHTML=`<section class="ixEdit rdCard"><div>${select("ixDecision",f("تصمیم شما","Your decision"),opts,c.feedback)}${act("ixSave","tick",f("ذخیرهٔ محلی","Save locally"),"primary")}${act("ixUndo","refresh",f("بازگشت به خودکار","Restore auto"))}</div><small>${f("تأیید یا رد دو کانال متفاوت از مسیرهای مشابه می‌تواند رتبهٔ عبارت‌ها را تغییر دهد. بازگشت به خودکار اثر این رأی را حذف می‌کند.","Confirming or dismissing two different peers from similar routes can affect query priority. Restore automatic to remove the vote.")}</small></section>`;
  choices.mount();
  const save=choice=>request("radar_feedback",{peer:c.id,choice},()=>{
    Object.assign(state,{id:c.id,scope:"all",group:"all"});paint();
    toast(f("تصمیم محلی ذخیره شد","Local decision saved"))
  });
  on("ixSave",()=>save($("#ixDecision").value));on("ixUndo",()=>save("auto"))
 }
 function timeline(c,pane){
  const labels=f({manual:"تصمیم شما",analysis:"ارزیابی خودکار",search:"کشف",seen:"مشاهدهٔ اولیه",sample:"نمونهٔ عمومی",recheck:"بازبینی"},{manual:"Your decision",analysis:"Automatic assessment",search:"Discovery",seen:"First seen",sample:"Public sample",recheck:"Recheck"});
  pane.innerHTML=`<section class="rdCard ixPanel">${title("history",f("مسیر شناسایی","Discovery timeline"))}
   ${c.changed?`<p class="ixChanged">${c.auto==="direct"&&c.events.some(e=>e.group==="quiet")?f("قبلاً انتشار مرتبطِ تازه تشخیص داده نشده بود. معیار فعلی در همان پرونده شواهد فعالیت و آموزش پیدا کرده است.","The earlier review found no recent matches. This assessment finds recent activity and teaching."):f("نتیجهٔ فعلی را با دلیل ثبت‌شده در هر مرحله مقایسه کن.","Compare current evidence with the recorded decisions.")} ${c.recent!=null?f("مرتبط در ۳۰ روز","Relevant uploads in 30 days")+" · "+nf(c.recent):""}</p>`:""}
   <div class="ixTimeline"><article><b>${f("ارزیابی فعلی","Current assessment")} · ${name(c.auto)}</b><small>${esc(why(c))}</small></article>
    ${[...c.events].reverse().map(e=>`<article><div><b>${labels[e.type]} ${e.group?"· "+(e.group==="auto"?f("خودکار","Automatic"):name(e.group)):""}</b>
    <small>${date(e.at)} ${e.version?" · v"+esc(e.version):""}</small></div>
    ${e.terms?.length?`<p>${e.terms.map(t=>`<bdi>${esc(t)}</bdi>`).join(" · ")}</p>`:""}<small>${esc(why(e))}</small></article>`).join("")}</div>
    <small>${f("تغییر ارزیابی ممکن است از تغییر معیارها ناشی شود. تاریخچهٔ قبلی بازنویسی نشده است.","A new assessment may reflect different criteria. Older decisions are preserved.")}</small></section>`
 }
 function clips(c,pane){
  pane.innerHTML=`<section class="rdCard ixPanel"><div class="ixLine">${title("play",f("نمونه‌های شاخص","Featured uploads"))}${connected&&c.clips.length?act("ixMedia","download",f("دریافت تصاویر از یوتیوب","Get images from YouTube")):""}</div>
   <small id="ixMediaNote" role="status">${f("فقط تصاویر محلی نمایش داده می‌شوند. دریافت اختیاری تصویر کانال و حداکثر ۳ تامبنیل، خواندنی است.","Local images only. Optionally read the avatar and up to 3 thumbnails.")}</small>
   ${c.clips.map((v,i)=>`<div class="ixClip"><div><b>${nf(i+1)}</b>${videoThumbnail(v.id,"long")}</div>
   <div>${external(v.id,v.title)}<small>${date(v.published)} · ${num(v.views)} ${f("بازدید","views")} · ${v.related?f("مرتبط","Relevant"):f("نمونهٔ عمومی","Public sample")}</small></div></div>`).join("")||`<p>${f("ویدیوی ذخیره‌شده‌ای برای این کانال نداریم.","No saved uploads for this channel.")}</p>`}</section>`;
  on("ixMedia",async()=>{
   const note=$("#ixMediaNote");
   note.textContent=f("در حال دریافت تصاویر…","Loading images…");
   try{
    const out=await call("radar_images",{online:true,peer:c.id},owner);
    if(!note.isConnected)return;
    for(const img of $$(".ixDesk img"))if(img.getAttribute("src"))img.src=img.getAttribute("src");
    clips(c,pane);$("#ixMediaNote").textContent=f("تصویر ذخیره‌شده","Images saved")+" · "+nf(out.saved)+" / "+nf(out.requested)
   }catch(e){if(note.isConnected)note.textContent=e.message}
  })
 }
 function comparison(c,pane){
  const stats=f({subs:"مشترک",views:"کل بازدید",videos:"تعداد ویدیو"},{subs:"Subscribers",views:"Total views",videos:"Uploads"});
  const delta=v=>v?(v.delta>0?"+":"")+num(v.delta):"—";
  const trend=(i,t)=>{
   const data=c.points.filter(r=>Number.isFinite(r[i]));
   if(data.length<2)return "";
   const low=Math.min(...data.map(x=>x[i])),high=Math.max(...data.map(x=>x[i]));
   const points=data.map(x=>[5+310*(x[0]-data[0][0])/Math.max(1,data.at(-1)[0]-data[0][0]),high===low?40:76-68*(x[i]-low)/(high-low)]);
   return `<section><b>${t}</b><svg viewBox="0 0 320 84" role="img" aria-label="${esc(t+" "+num(data[0][i])+" → "+num(data.at(-1)[i]))}"><polyline points="${points.join(" ")}" fill="none" stroke="currentColor" stroke-width="2.5"/>${points.map(([x,y],j)=>`<circle cx="${x}" cy="${y}" r="3" fill="currentColor"><title>${date(data[j][0])} · ${num(data[j][i])}</title></circle>`).join("")}</svg>
    <div class="ixLine" dir="ltr"><small>${num(data[0][i])}</small><small>${num(data.at(-1)[i])}</small></div></section>`
  };
  const charts=trend(2,stats.subs)+trend(1,stats.views);
  pane.innerHTML=`<section class="rdCard ixPanel">${title("swap",f("مقایسه با کانال شما","Compare with your channel"))}
   <div class="ixMatrix"><div><b>${f("شاخص","Metric")}</b><bdi>${esc(c.name)}</bdi><bdi>${esc(own.name)}</bdi></div>
    ${Object.entries(stats).map(([k,t])=>`<div><span>${t}</span><bdi>${num(c[k])}</bdi><bdi>${num(own[k])}</bdi></div>`).join("")}
    <div><span>${f("تاریخ شمارش","Observed")}</span><small>${date(c.checked)}</small><small>${date(own.at)}</small></div></div>
   <p>${f("زمان ثبت دو کانال ممکن است متفاوت باشد.","Channel snapshots can have different dates.")}</p>
   ${title("pulse",f("روند شمارنده‌های این کانال","Peer counter history"))}
   ${charts?`<div class="ixPair ixCharts">${charts}</div><small>${date(c.points[0][0])} · ${date(c.points.at(-1)[0])}</small>`:`<p>${f("برای رسم نمودار هنوز دو شمارش معتبر نداریم.","Two observations are required to draw this chart.")}</p>`}
   ${["subs","views"].map(k=>c.growth[k]?`<div class="ixLine"><span>${stats[k]} · <bdi dir="ltr">${delta(c.growth[k])}</bdi></span><small>${date(c.growth[k].start)} · ${date(c.growth[k].end)}</small></div>`:"").join("")}
   <small>${f("رشد با دو شمارش به فاصلهٔ ۱ تا ۳۰ روز سنجیده می‌شود.","Growth uses counters observed 1–30 days apart.")}</small>
   ${c.refreshable&&connected?`<div class="ixObserve">${act("ixObserve","refresh",f("بازخوانی از یوتیوب","Refresh from YouTube"))}<small>${f("فقط همین کانال و نمونهٔ ویدیوهای عمومی · بدون جست‌وجو","Only this channel and its public uploads · no search")}</small></div>`:""}</section>`;
  on("ixObserve",()=>request("radar_observe",{peer:c.id,online:true,observed:c.checked},()=>{
   Object.assign(state,{id:c.id,scope:"all",group:"all",query:""});paint();
   toast(f("بررسی جدید ذخیره شد","New observation saved"))
  }))
 }
 function showLab(){
  if(!lab||lab.error){content.innerHTML=`<section class="rdCard ixPanel">${f("مجموعهٔ ارزیابی معتبر در این پروفایل موجود نیست.","No valid fixed cohort on this profile.")}</section>`;return}
  const bad=lab.fp+lab.fn;
  const basis=f({fixed:"مرجع قبلی",inactive:"غیرفعال",language:"زبان دیگر",mixed:"ترکیبی",gaming:"گیمینگ",other:"موضوع دیگر",label:"مرجع"},{fixed:"Original",inactive:"Inactive",language:"Other language",mixed:"Mixed",gaming:"Gaming",other:"Other topic",label:"Reference"});
  content.innerHTML=`<section class="rdCard ixPanel ixLab">
   <div class="ixLine">${title("shield",f("آزمایشگاه ارزیابی","Evaluation lab"))}<small>${date(lab.at)} · <bdi>${esc(lab.key)}</bdi></small></div>
   <h2>${nf(lab.total-bad)} ${f("تشخیص درست از","correct out of")} ${nf(lab.total)}</h2>
   <p>${f("مقایسهٔ تشخیص رقیب مستقیم روی نمونه‌های یکسان پس از بررسی ویدیوها. این آزمون، توان پیدا کردن کانال‌های جدید را اندازه نمی‌گیرد.","Identical saved uploads after review. This measures direct-peer classification only. It cannot measure new discoveries.")}</p>
   <div class="ixPair">${[lab.prior,lab].map((x,i)=>`<section class="ixVersion"><bdi>v${esc(x.version)}</bdi><small>${i?f("فعلی","Current"):f("مبنا","Baseline")}</small>
   <div class="ixLine"><b>${f("دقت مثبت","Precision")} ${pct(x.precision)}</b><b>${f("بازیابی","Recall")} ${pct(x.recall)}</b></div>
   <small>${f("رقیب درست","True peers")} ${nf(x.tp)} · ${f("رد درست","Correct exclusions")} ${nf(x.tn)} · ${f("خطا","Errors")} ${nf(x.fp+x.fn)}</small></section>`).join("")}</div>
   <div class="ixLine ixLabSearch">${search("ixCase","",f("نام یا شناسهٔ کانال","Channel name or ID"))}
   ${segment("ixScope",f({all:"همه",bad:"خطاها",diff:"تغییرات"},{all:"All",bad:"Errors",diff:"Changes"}),"all",f("فیلتر نمونه","Case filter"))}</div><div id="ixCases"></div></section>`;
  let scope="all";
  function showCases(){
   const q=choices.compact($("#ixCase").value);
   const list=lab.rows.filter(r=>(scope==="all"||(scope==="bad"?r.expected!==r.predicted:r.predicted!==r.prior))&&choices.compact(r.name+" "+r.id).includes(q));
   $("#ixCases").innerHTML=list.map(r=>`<div class="ixCase ${r.expected!==r.predicted?"miss":""}"><span>${external(r.id,r.name,true)}<small><bdi>${esc(r.id)}</bdi></small></span><small>${basis[r.basis]||""}</small>
    <span>${r.expected?f("رقیب مستقیم","Direct"):f("غیررقیب","Other")}</span><b>${r.expected===r.predicted?f("درست","Correct"):f("خطا","Error")}</b></div>`).join("")||`<p>${f("موردی در این فیلتر نیست.","No matching cases.")}</p>`
  }
  bind("ixScope",k=>{scope=k;showCases()});$("#ixCase").oninput=showCases;showCases()
 }
 list()
}

function forecast112(z,modeName,sourceName){
 const m=z.forecast;
 if(!m?.ids.length)return "";
 const draft=m.ids.map(id=>z.steps.find(x=>x.id===id)).filter(Boolean);
 const reason=x=>[modeName[x.mode],sourceName[x.source],x.untested?f("موضوع تازه در سابقه","New to this history"):"",
  x.historical!=null?f("میانگین وزنی قبلی ","Weighted yield ")+nf(x.historical):"",
  x.learning?f("اثر رأی‌ها ","Feedback ")+nf(x.learning)+" · "+x.signals.join("، "):""].filter(Boolean).map(esc).join(" · ");
 return `<details id="ixForecast" class="rdCard ixPlan" ${z.budget?"":"open"}><summary>${f("پیش‌نویس جست‌وجوی بعدی","Next search draft")} · ${nf(draft.length)}</summary>
  <p>${nf(m.runs)} ${f("اجرای هم‌موضوع در ۳۰ روز اخیر بررسی شد. هنگام آزاد شدن نوبت‌ها، برنامه دوباره محاسبه می‌شود و بدون اقدام تو اجرا نمی‌شود.","comparable runs in 30 days. The plan is recalculated when slots open. Only an explicit action starts a search.")}</p>
  <div>${draft.map((x,i)=>`<div><b>${nf(i+1)}</b><div><bdi>${esc(x.term)}</bdi><small>${reason(x)}</small></div></div>`).join("")}</div>
  ${m.gaps.length?`<p>${f("موضوع‌های امتحان‌نشده در این سابقه","Untested in this history")} · ${esc(m.gaps.join(" · "))}</p>`:""}
  ${m.overlap.map(v=>`<small>${f("هم‌پوشانی در شناسه‌های ذخیره‌شده","Saved ID overlap")} · ${esc(v.a)} / ${esc(v.b)} · ${nf(v.percent)}%</small>`).join("")}</details>`
}
document.addEventListener("load",e=>{if(e.target.matches?.(".ixAvatar img"))e.target.parentElement.classList.add("ready")},true);
document.addEventListener("error",e=>{if(e.target.matches?.(".ixAvatar img"))e.target.parentElement.classList.remove("ready")},true);
