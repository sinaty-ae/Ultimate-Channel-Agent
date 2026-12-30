"use strict";
// This screen only reads stored channel data and writes the local experiment log.
async function performancePage(){
 const root=$("#view"),who=slug,r=data.report;
 const alive=()=>root.isConnected&&page===7&&slug===who;
 const label=f("تحلیل ویدیو","Video insights");
 if(!r){
  root.innerHTML=card(label,note(f("برای شروع، یک بازهٔ آماری به این کانال اضافه کن.","Add a report for this channel first."))+button("vpImport",f("کانال و تنظیمات","Channel settings")));
  on("vpImport",()=>{page=5;render()});return
 }
 root.classList.add("vp");
 root.innerHTML=note(f("در حال بررسی داده‌های محلی…","Reading saved observations…"));
 let report=await call("performance",{window:r.key},who);
 if(!alive())return;
 const prev=performancePage.selected;
 let subject=report.items.find(v=>prev?.slug===who&&prev.id&&v.id===prev.id)||report.items[0];
 let mode="summary",group=subject?.format,order="per1k",busy=false;
 const labels=f({views:"بازدید",per1k:"جذب در هزار بازدید",avg_pct:"میانگین درصد تماشا",hours:"ساعت تماشا",ctr:"نرخ کلیک تصویر",impressions:"نمایش تصویر"},
                {views:"Views",per1k:"Subscribers per 1K",avg_pct:"Average viewed",hours:"Watch hours",ctr:"Thumbnail CTR",impressions:"Impressions"});
 const statuses=f({strong:"پربازدید",weak:"نیاز به بررسی",potential:"فرصت بهبود",steady:"در محدودهٔ معمول",sample:"نمونهٔ محدود",unrated:"بدون مقایسه"},
                  {strong:"High reach",weak:"Review",potential:"Opportunity",steady:"Typical",sample:"Small sample",unrated:"Unrated"});
 const tabs=f({summary:"عملکرد ویدیو",ranking:"رتبه‌بندی",trials:"آزمایش‌ها"},{summary:"Performance",ranking:"Rankings",trials:"Experiments"});
 const sources={hub:f("مرکز داده","Data center"),api:"YouTube API",studio:"YouTube Studio",monitor:f("پایش","Monitor"),csv:"CSV",demo:f("آزمایشی","Demo")};
 const pct=k=>k==="ctr"||k==="avg_pct";
 const show=(k,x)=>num(x,pct(k)?"%":"");
 const dateSpan=(a,b)=>`<bdi dir="ltr">${esc(a)} – ${esc(b)}</bdi>`;
 const title=v=>`<bdi>${esc(v.title)}</bdi>`;
 function verdict(v){
  if(v.state!=="potential")return statuses[v.state];
  const b=v.bench?.[v.metric];
  if(!b||b.n<report.min_peers||b.ratio==null||b.ratio===1||!labels[v.metric])return statuses[v.state];
  return labels[v.metric]+(b.ratio>1?f(" بالاتر از میانه"," above median"):f(" پایین‌تر از میانه"," below median"))
 }
 const tag=v=>`<span class="vpTag ${v.state}">${esc(verdict(v))}</span>`;
 const shortTime=s=>{
  const ms=Math.round(s*1000),rest=ms%1000,whole=Math.floor(ms/1000)%60;
  const time=Math.floor(ms/60000)+":"+String(whole).padStart(2,"0")+(rest?f("٫",".")+String(rest).padStart(3,"0").replace(/0+$/,""):"");
  return '<bdi dir="ltr">'+time.replace(/\d/g,d=>nf(+d))+'</bdi>'
 };
 const changeList=c=>[...(c.sustained?[c.sustained]:[]),...c.drops.slice(0,c.sustained?1:2),...c.spikes.slice(0,1)];
 const titleOf=(i,t)=>`<h2>${icon(i,19)}${t}</h2>`;
 const active=v=>report.experiments.find(t=>t.video===v?.id&&!t.closed);
 const rotate=async(w)=>{
  const updated=await call("dashboard",{window:w},who);
  if(!alive())return;
  const missing=subject?.id&&!updated.report.groups.all.items.some(v=>v.id===subject.id&&v.format!=="post");
  win=w;data=updated;fmt="all";render();
  if(missing)toast(f("ویدیوی قبلی در این بازه موجود نیست. ویدیوی دیگری انتخاب شد.","The previous video is missing from this report. Selection changed."))
 };
 function paint(){
  if(!alive())return;
  if(chartResize){chartResize.disconnect();chartResize=null}
  if(subject)performancePage.selected={slug:who,id:subject.id};
  const openCount=report.experiments.filter(t=>!t.closed).length;
  root.innerHTML=`<div class="vpTop"><h1>${label}</h1>
   ${select("perfWindow",f("بازهٔ گزارش","Report period"),Object.fromEntries(r.windows.map(w=>[w,intervalTitle(w)])),r.key)}</div>
   <div role="group" aria-label="${label}" class="vpTabs sectionTabs">${Object.entries(tabs).map(([k,v])=>`<button type="button" aria-pressed="${mode===k}" id="vpTab-${k}">${icon(({summary:"pulse",ranking:"channel",trials:"sliders"})[k],17)}${v}${k==="trials"&&openCount?`<small>${nf(openCount)}</small>`:""}</button>`).join("")}</div>
   <div id="vpMain"></div>`;
  on("perfWindow",el=>rotate(el.value),"onchange");
  for(const k of Object.keys(tabs))on("vpTab-"+k,()=>{
   mode=k;paint();$("#vpTab-"+k).focus({preventScroll:true})
  });
  const panel=$("#vpMain");
  if(mode==="ranking")ranking(panel);
  else if(mode==="trials")trials(panel);
  else if(subject)summary(panel,subject);
  else panel.innerHTML=card(label,note(f("این بازه ویدیویی ندارد. بازهٔ دیگری را انتخاب کن.","No videos in this window. Try another one.")));
  choices.mount()
 }
 function choose(v){
  subject=v;group=v.format;mode="summary";paint()
 }
 function heads(v){
  return `<div class="vpIdentity">${select("perfVideo",f("انتخاب ویدیو","Choose video"),Object.fromEntries(report.items.map(x=>["v"+x.position,x.title])),"v"+v.position)}
   <div class="vpMeta"><span>${icon("play",15)}${format(v.format)}</span>${tag(v)}</div></div>`
 }
 function bindPicker(){
  const s=$("#perfVideo");
  if(!s)return;
  for(const [i,opt] of Array.from(s.options).entries())opt.videoItem=report.items[i];
  on("perfVideo",el=>{subject=el.selectedOptions[0].videoItem;group=subject.format;paint();$("#pick-perfVideo").focus({preventScroll:true})},"onchange")
 }
 function summary(panel,v){
  const kpis=[["views","eye"],["hours","clock"],["per1k","users"],["avg_pct","pie"]];
  const reference=(k)=>{
   const b=v.bench[k];
   if(k==="per1k")return v.gained==null?f("آمار جذب موجود نیست","Gains unavailable"):nf(v.gained)+f(" مشترک جذب‌شده"," gained subscribers");
   if(!b||b.n<report.min_peers)return f("دادهٔ مقایسه محدود است","Limited comparison data");
   return f("میانهٔ گروه ","Peer median ")+show(k,b.median)
  };
  panel.innerHTML=heads(v)+`<div class="vpKPIs">${kpis.map(([k,g])=>`<article class="vpTile">
    <span>${icon(g,18)}${labels[k]}</span><strong>${show(k,v[k])}</strong><small>${reference(k)}</small></article>`).join("")}</div>
   ${recommendation(v)}
   <div class="vpPair">${comparison(v)}<div class="vpStack">${launch(v)}</div></div>
   ${curve(v)}`;
  bindPicker();
  on("vpNew",()=>{mode="trials";paint();$("#vpHypothesis")?.focus()});
  on("vpRanking",()=>{mode="ranking";group=v.format;paint();$("#vpTab-ranking").focus()});
  on("vpSrt",()=>{selectedCurve=v.curve?.id||"";page=2;render();window.scrollTo(0,0)});
  if(v.curve)bindPlot(v.curve);
  on("vpJump",()=>{$("#vpChange0").click();$("#vpGraph").scrollIntoView({block:"center"})});
  on("vpStudio",async()=>{const key=alternate(v);if(key)await rotate(key)});
 }
 function alternate(v){
  return v?.studio_window
 }
 function comparison(v){
  const label=f("مقایسه با ویدیوهای هم‌قالب","Same-format comparison");
  const legend=f(["این ویدیو","میانه","میانگین"],["This video","Median","Mean"]);
  const rows=["views","hours","per1k","avg_pct","impressions","ctr"].map(k=>{
   const b=v.bench[k],valid=b?.n>=report.min_peers,vals=[v[k],valid?b.median:null,valid?b.mean:null];
   const peak=Math.max(1,...vals.map(x=>x||0));
   return `<tr><th scope="row">${labels[k]}${b?.n?`<small>n = ${nf(b.n)}</small>`:""}</th>
    <td class="vpBars"><div aria-hidden="true">${vals.map((x,i)=>x==null?"":`<i class="c${i}" style="width:${100*x/peak}%"></i>`).join("")}</div></td>
    ${vals.map((x,i)=>`<td class="c${i}">${show(k,x)}</td>`).join("")}</tr>`
  }).join("");
  return `<section class="vpBox vpCompare"><div class="vpBoxHead">${titleOf("channel",label)}${act("vpRanking","next",tabs.ranking)}</div>
   <table aria-label="${label}"><thead><tr><th>${f("شاخص","Metric")}</th><th class="vpBars"></th>${legend.map((t,i)=>`<th class="c${i}"><i></i>${t}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table>
   <div class="vpFoot">${note(f("n تعداد ویدیوهای دیگرِ همین قالب است. از ۳ نمونه به بالا مقایسه می‌کنیم. زمان حضور هر ویدیو در بازه می‌تواند متفاوت باشد. برای مقایسهٔ جذب ۱۰۰ بازدید لازم است.","n counts other videos in the same format. Comparisons need three peers. Exposure time can differ. Yield comparisons require 100 views."))}
   ${v.ctr==null?note(f("نرخ کلیک با داده‌های این گزارش قابل محاسبه نیست.","CTR is unavailable in this report.")):""}
   ${v.ctr==null&&alternate(v)?button("vpStudio",f("تغییر بازه به گزارش استودیو","Switch to Studio period")):""}</div></section>`
 }
 function recommendation(v){
  const k=v.metric;
  const proof=[...new Set(["views",k])].map(key=>{
   const stat=v.bench[key];
   if(v.state==="sample"||v.state==="unrated"||!stat||stat.n<report.min_peers||stat.ratio==null||!labels[key])return "";
   return `<span>${labels[key]} <bdi dir="ltr">${nf(stat.ratio)}×</bdi> ${f("میانهٔ گروه","peer median")}</span>`
  }).join("");
  return `<section class="vpBox vpIdea"><div class="vpBoxHead">${titleOf("bulb",f("پیشنهاد برای آزمایش","Suggested test"))}${proof}</div>
   <p>${esc(uiLocale.text(v.action))}</p>
   ${v.curve?.sustained?`<button class="vpJump" id="vpJump">${icon("pulse",16)}${f("افت در چند نمونه","Multi-point drop")} <bdi dir="ltr">${shortTime(v.curve.sustained.first)} – ${shortTime(v.curve.sustained.last)}</bdi> ${signed(v.curve.sustained.pp)}</button>`:""}
   ${!v.ambiguous&&v.format!=="unknown"?act("vpNew",active(v)?"pulse":"plus",active(v)?f("پیگیری آزمایش","Track experiment"):f("طراحی آزمایش","Plan experiment")):""}</section>`
 }
 function launch(v){
  const names=f(["۱ ساعت","۶ ساعت","۲۴ ساعت","۴۸ ساعت","۷ روز","۱۴ روز","۲۸ روز"],["1 hour","6 hours","24 hours","48 hours","7 days","14 days","28 days"]);
  const steps=["1","6","24","48","168","336","672"];
  const cells=steps.map((key,i)=>{
   const z=v.launch[key],b=z?.bench;
   const source=z?.approximate?nf(z.seconds/3600)+f(" ساعت"," hours"):esc(sources[z?.source]||"");
   return `<div class="vpCheckpoint ${z?"filled":""}">
    <small>${names[i]}</small><b>${z?.approximate?"≈ ":""}${num(z?.views)}</b>
    <small>${source}</small>${b?.n>=report.min_peers&&b.ratio!=null?`<strong><bdi>${nf(b.ratio)}×</bdi> ${f("میانه","median")}</strong>`:""}</div>`
  }).join("");
  return `<section class="vpBox vpLaunch">${titleOf("clock",f("بازدید از زمان انتشار","Views since release"))}
   <div class="vpSteps">${cells}</div>
   <details><summary>${f("منبع و زمان ثبت","Sources and timing")}</summary>${note(f("خط تیره یعنی عددی برای آن زمان نداریم. شمارندهٔ نزدیک به زمان هدف با ≈ مشخص است و فقط با نمونه‌های مشابه مقایسه می‌شود.","Dashes indicate missing counts. Nearby observations use ≈ and are compared only with other estimates."))}
   ${steps.map((h,i)=>{const a=v.launch[h];return a?note(names[i]+" · "+sources[a.source]+" · "+(a.approximate?stampLocal(a.at*1000):intervalTitle(a.window))+" · n = "+nf(a.bench?.n||0)):""}).join("")}</details></section>`
 }

 function curve(v){
  const c=v.curve;
  const heading=titleOf("pulse",f("حفظ مخاطب","Viewer retention"));
  if(!c)return `<section class="vpBox vpEmpty"><div>${heading}${note(v.other_curves?
   f("برای این ویدیو نموداری از بازه‌ای دیگر ذخیره شده. داده‌های دو بازه جدا نگه داشته شده‌اند.","A saved curve belongs to another period. It is kept separate."):
   f("برای این ویدیو در این بازه نمودار قابل استفاده‌ای ذخیره نشده.","No usable curve saved for this video and period."))}</div>${button("vpSrt",f("ابزار تحلیل ریزش","Retention tools"))}</section>`;
  const changes=changeList(c);
  return `<section class="vpBox vpCurve">
   <div class="vpBoxHead">${heading}${act("vpSrt","cc",f("تطبیق با زیرنویس","Match subtitles"))}</div>
   <div class="vpCurveLayout"><div class="vpChart">
    <div class="vpReadout"><output dir="ltr" id="vpCross"></output>
     <div>${Object.entries(c.markers).map(([s,y])=>`<span>${nf(+s)}${f(" ثانیه","s")} <bdi>${nf(y)}%</bdi></span>`).join("")}</div></div>
    <svg id="vpGraph" role="slider" aria-label="${f("درصد تماشا در هر لحظه","Retention by playback time")}" aria-valuemin="1" aria-valuemax="${c.points.length}" tabindex="0" dir="ltr"></svg>
   </div><div class="vpChanges"><h3>${f("نقاط تغییر","Notable changes")}</h3>
    ${changes.map((d,i)=>`<button type="button" id="vpChange${i}" class="${d.pp<0?"drop":"rise"}"><span>${d.points?f("چندنقطه‌ای","Multi-point"):d.pp<0?f("افت","Drop"):f("افزایش","Rise")}</span><bdi dir="ltr">${esc(d.start)} – ${esc(d.end)}</bdi>${signed(d.pp)}</button>`).join("")}
    ${note(f("تغییرها بر حسب واحد درصد هستند. نمودار به‌تنهایی علت افت را مشخص نمی‌کند.","Changes are in percentage points. The curve alone cannot establish cause."))}</div></div></section>`
 }
 function bindPlot(c){
  const svg=$("#vpGraph"),pts=c.points,last=pts.at(-1)[0],ceiling=Math.ceil(Math.max(100,...pts.map(p=>p[1]))/20)*20;
  let index=0;
  let width,coord;
  function showPoint(i){
   index=Math.min(pts.length-1,Math.max(0,i));
   const [x,y]=coord(pts[index]),[seconds,ratio]=pts[index];
   $("#vpDot").setAttribute("cx",x);$("#vpDot").setAttribute("cy",y);
   $("#vpLine").setAttribute("x1",x);$("#vpLine").setAttribute("x2",x);
   $("#vpCross").innerHTML=shortTime(seconds)+" · "+num(ratio,"%");
   svg.setAttribute("aria-valuenow",index+1);svg.setAttribute("aria-valuetext",$("#vpCross").textContent)
  }
  function draw(){
   width=Math.max(svg.clientWidth,200);
   const inner=width-55;
   coord=([t,y])=>[43+inner*t/last,173-y/ceiling*157];
   const coords=pts.map(p=>coord(p).join(",")).join(" ");
   const ticks=width<400?2:4;
   svg.setAttribute("viewBox","0 0 "+width+" 209");
   svg.innerHTML=`<defs><linearGradient id="vpFill" x2="0" y2="1"><stop stop-color="var(--green)" stop-opacity=".23"/><stop offset="1" stop-color="var(--green)" stop-opacity="0"/></linearGradient></defs>
    ${[0,.25,.5,.75,1].map(fraction=>{const y=173-157*fraction;return `<text x="0" y="${y+4}">${nf(fraction*ceiling)}%</text><path d="M43 ${y}h${inner}" stroke="var(--line)"/>`}).join("")}
    ${Array.from({length:ticks+1},(_,i)=>`<text text-anchor="${i===0?"start":i===ticks?"end":"middle"}" x="${43+inner*i/ticks}" y="198">${Math.floor(last*i/ticks/60)}:${String(Math.floor(last*i/ticks%60)).padStart(2,"0")}</text>`).join("")}
    ${c.sustained?`<rect x="${coord([c.sustained.first,0])[0]}" y="15" width="${inner*(c.sustained.last-c.sustained.first)/last}" height="158" fill="var(--danger)" opacity=".12"/>`:""}
    <polygon points="${coord(pts[0])[0]},173 ${coords} ${inner+43},173" fill="url(#vpFill)"/>
    <polyline points="${coords}" fill="none" stroke="var(--green)" stroke-width="2.4" stroke-linejoin="round"/>
    <line id="vpLine" y1="8" y2="173" stroke="var(--dim)" stroke-dasharray="4 4"/>
    <circle id="vpDot" r="5" fill="var(--green)" stroke="var(--panel)" stroke-width="2"/>`;
   showPoint(index)
  }
  draw();
  if(last>=30)seek(30);
  chartResize=new ResizeObserver(()=>{if(alive()&&svg.isConnected&&svg.clientWidth!==width)draw()});
  chartResize.observe(svg);
  function seek(t){showPoint(pts.reduce((a,p,i)=>Math.abs(p[0]-t)<Math.abs(pts[a][0]-t)?i:a,0))}
  svg.onpointerdown=svg.onpointermove=e=>seek((e.clientX-svg.getBoundingClientRect().left-43)*last/(width-55));
  svg.onkeydown=e=>{
   const i=({ArrowLeft:index-1,ArrowRight:index+1,Home:0,End:pts.length-1})[e.key];
   if(i!=null){e.preventDefault();showPoint(i)}
  };
  changeList(c).forEach((z,i)=>on("vpChange"+i,()=>{
   seek(z.end.split(":").reduce((n,x)=>60*n+Number(x),0));svg.focus({preventScroll:true})
  }))
 }
 function ranking(panel){
  const formats=Object.fromEntries(["long","short","live"].filter(k=>report.items.some(v=>v.format===k)).map(k=>[k,format(k)]));
  if(!formats[group])group=Object.keys(formats)[0];
  if(!group){panel.innerHTML=note(f("ویدیوی دارای قالب مشخص در این بازه موجود نیست.","No classified videos available."));return}
  const eligible=report.items.filter(v=>v.format===group&&!v.ambiguous);
  const items=eligible.filter(v=>v.bench[order]).sort((a,b)=>a.bench[order].rank-b.bench[order].rank);
  const max=Math.max(1,...items.map(x=>x[order]));
  panel.innerHTML=`<section class="vpBox vpList"><div class="vpBoxHead">${titleOf("channel",f("مقایسهٔ ویدیوها","Compare videos"))}<div class="vpListFilters">${select("vpGroup",f("قالب","Format"),formats,group)}${select("vpOrder",f("رتبه‌بندی بر اساس","Rank by"),labels,order)}</div></div>
   ${note(nf(items.length)+f(" از "," of ")+nf(eligible.length)+" · "+(order==="per1k"?f("مشترک جذب‌شده ÷ بازدید × ۱۰۰۰، با حداقل ۱۰۰ بازدید","Subscribers gained ÷ views × 1,000, minimum 100 views"):f("فقط ویدیوهای دارای این شاخص در بازهٔ انتخابی","Only videos with a value in this window")))}
   ${items.map((v,i)=>`<button class="vpListRow" id="vpRow${i}" type="button">
    <b>${nf(v.bench[order].rank)}</b>${/^[\w-]{11}$/.test(v.id)?videoThumbnail(v.id,v.format):icon("play")}
    <span>${title(v)}<small>${num(v.views)} ${labels.views} · ${num(v.gained)} ${f("مشترک جذب‌شده","gained")}</small></span>
    <span class="vpMeter"><i style="width:${100*v[order]/max}%"></i></span>
    <strong>${show(order,v[order])}</strong>${icon("next",17)}</button>`).join("")||note(f("برای این شاخص هنوز نمونه‌ای نداریم.","No eligible observations yet."))}
   </section>`;
  on("vpGroup",s=>{group=s.value;paint();$("#pick-vpGroup").focus({preventScroll:true})},"onchange");
  on("vpOrder",s=>{order=s.value;paint();$("#pick-vpOrder").focus({preventScroll:true})},"onchange");
  items.forEach((v,i)=>on("vpRow"+i,()=>{choose(v);$("#pick-perfVideo").focus();window.scrollTo(0,0)}))
 }

 function trials(panel){
  const v=subject;
  const options=v?Object.fromEntries(v.available.map(k=>[k,labels[k]])):{};
  const metric=options[v?.metric]?v.metric:v?.available[0];
  const reason=!v||v.ambiguous||v.format==="unknown"?f("ویدیویی با شناسه و قالب مشخص انتخاب کن.","Choose a video with a unique ID and a known format."):
   active(v)?f("یک آزمایش برای این ویدیو باز است.","This video already has an open experiment."):
   !report.can_start?f("برای تعیین مبنا بازه‌ای پایان‌یافته با پوشش کامل روزها انتخاب کن.","Choose a finished baseline with full daily coverage."):"";
  const editor=reason?note(reason)+(!report.can_start&&alternate(v)?button("vpTrialSource",f("بررسی دورهٔ استودیو","Review Studio period")):""):`<div class="vpExperimentForm">${area("vpHypothesis",f("چه چیزی را روی همین ویدیو تغییر می‌دهی؟","What will you change on this video?"),"",2)}
    <div>${select("vpMetric",f("شاخص موفقیت","Success metric"),options,metric)}
     ${text("vpTarget",f("هدف جدید","Target value"))}</div>
    <div class="vpBoxHead"><span id="vpBase"></span>${act("vpStart","plus",f("ثبت آزمایش","Log test"),"primary")}</div></div>`;
  const log=report.experiments.map((t,i)=>{
   const outcome=t.result||t.candidate;
   const state=t.result?(outcome.reached?f("به هدف رسید","Goal met"):f("زیر هدف","Below target")):
    t.closed?f("لغوشده","Cancelled"):outcome?f("آمادهٔ بررسی","Ready for review"):f("در انتظار داده","Pending data");
   return `<article class="vpEntry"><div class="vpBoxHead"><h3>${title(t)}</h3><span class="vpTag ${t.closed?"":"potential"}">${state}</span></div>
    <p dir="auto">${esc(t.hypothesis)}</p>
    <div class="vpTestNums"><span>${labels[t.metric]}</span><span>${f("مبنا","Baseline")} ${show(t.metric,t.baseline)}</span>
    <span>${f("هدف","Target")} ${show(t.metric,t.target)}</span>
    ${outcome?`<span>${f("نتیجه","Result")} ${show(t.metric,outcome.value)} (${signed(outcome.delta)})</span>`:""}</div>
    <small>${esc(sources[t.source])} · ${dateSpan(t.start,t.end)}</small>
    ${t.closed&&!outcome?"":`<small>${outcome?f("بازهٔ مقایسه","Comparison"):f("اولین بازهٔ مناسب","First eligible period")} · ${dateSpan(outcome?.start||t.earliest,outcome?.end||t.through)}</small>`}
    ${t.closed?"":`<div class="vpTestActions">${outcome?act("vpFinish"+i,"tick",f("ثبت نتیجه","Record result"),"primary"):""}
      <button id="vpCancel${i}">${f("لغو آزمایش","Cancel test")}</button></div>`}</article>`
  }).join("");
  panel.innerHTML=(v?heads(v):"")+`<div class="vpTestLayout"><section class="vpBox">${titleOf("sliders",f("آزمایش جدید","New experiment"))}
   ${editor}${note(f("ثبت فقط روی همین دستگاه است. اسکیل چیزی را در یوتیوب تغییر نمی‌دهد. نتیجه از اولین دورهٔ کامل و هم‌اندازه بعد از ثبت، با همان منبع و قالب محاسبه می‌شود.","Local log only. YouTube stays unchanged. Results use the first equally long complete period after logging, with the same source and format."))}</section>
   <section class="vpBox vpJournal">${titleOf("history",f("سابقهٔ آزمایش‌های کانال","Channel experiment history"))}${log||note(f("هنوز آزمایشی ثبت نشده. یک تغییر را با یک شاخص بسنج.","No experiments yet. Try one change and track one metric."))}</section></div>`;
  bindPicker();
  on("vpTrialSource",()=>rotate(alternate(v)));
  if(!reason){
   const help=()=>{$("#vpBase").innerHTML=f("مبنای فعلی ","Baseline ")+show(val("vpMetric"),v[val("vpMetric")])+" · "+nf(report.days)+f(" روز"," days")};
   $("#vpHypothesis").placeholder=f("مثلاً فقط متن روی تصویر را کوتاه می‌کنم","For example, shorten just the text on the cover");
   $("#vpHypothesis").maxLength=400;$("#vpTarget").inputMode="decimal";help();
   on("vpMetric",()=>{$("#vpTarget").value="";help()},"onchange");
   on("vpStart",()=>save("experiment_start",{video:v.id,metric:val("vpMetric"),target:val("vpTarget"),hypothesis:val("vpHypothesis")}))
  }
  report.experiments.forEach((t,i)=>{
   on("vpFinish"+i,()=>save("experiment_finish",{trial:t.id}));
   on("vpCancel"+i,el=>{
    const row=el.parentElement;
    row.innerHTML=note(f("آزمایش بدون ثبت نتیجه بسته شود؟","Close without a result?"))+button("vpKeep"+i,f("برگشت","Back"))+button("vpClose"+i,f("بستن آزمایش","Close experiment"));
    on("vpKeep"+i,()=>{paint();$("#vpCancel"+i)?.focus()});
    on("vpClose"+i,()=>save("experiment_cancel",{trial:t.id}));
    $("#vpKeep"+i).focus()
   })
  })
 }
 async function save(action,details){
  if(busy)return;
  busy=true;
  const target=subject?.id;
  try{
   const next=await call(action,{window:report.window,expected:report.expected,...details},who);
   if(!alive())return;
   report=next;subject=report.items.find(v=>v.id===target)||report.items[0];
   paint();toast(f("سابقهٔ محلی به‌روز شد","Local log updated"))
  }finally{busy=false}
 }
 paint()
}
