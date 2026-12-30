// Local audience-watch curve and start-only transcript cues.
function retentionPanel(){
 if(slug==="demo"||!data.profile.channel_id)return "";
 return `<details class="sourceReview" id="watchReview"><summary>${icon("pulse",18)}${f("ماندگاری و متن ویدیو","Retention and transcript")}<small>${f("از افت تا جملهٔ آغازین","Inspect the opening")}</small></summary><div class="scTabs watchModes"><button data-watch-tab="curve" aria-pressed="true">${f("نمودار و متن","Curve and text")}</button><button data-watch-tab="similar" aria-pressed="false">${f("ویدیوهای هم‌طول","Similar durations")}</button></div><div id="watchLab"></div><div id="watchSimilar" hidden></div></details>`
}
function bindRetentionPanel(open,period){
 const details=$("#watchReview"),box=$("#watchLab");
 if(!details)return;
 const owner=slug,cid=data.profile.channel_id;
 const compare=bindSimilarDuration(details,owner,cid,period);
 let ticket=0;
 const sec=t=>nf(t,3)+f(" ثانیه"," s");
 const pct=y=>nf(y,3)+f("٪","%");
 const bidi=s=>`<bdi>${esc(s)}</bdi>`;
 async function render(key=""){
  const turn=++ticket;
  box.innerHTML=note(f("در حال خواندن نمودار…","Reading saved curve…"));
  let report;
  try{report=await call("production_retention",{curve_id:key,channel_id:cid},owner)}
  catch(e){if(box.isConnected&&turn===ticket){delete details.dataset.loaded;box.innerHTML=note(f("برای تلاش دوباره، بخش را ببند و باز کن.","Close and reopen to retry."));error(e)}return}
  if(!box.isConnected||turn!==ticket||slug!==owner||cid!==data.profile.channel_id)return;
  const {choices:list,selected:video,view:r}=report;
  if(!video){
   box.innerHTML=note(f("برای ویدیوهای این کانال نموداری ذخیره نشده است. در نمای کلی می‌توانی یک ویدیو را انتخاب و ماندگاری آن را جداگانه دریافت کنی.","No saved curve for this channel. Select an upload under Overview to request retention separately."));
   return
  }
  box.innerHTML=select("watchChoice",f("ویدیو و بازهٔ نمودار","Video and curve dates"),Object.fromEntries(list.map(v=>[v.key,v.title+" · \u2066"+v.start+" → "+v.end+"\u2069"])),video.key);
  Array.from($("#watchChoice").options).forEach((opt,i)=>opt.watchCurve=list[i]);
  choices.mount();on("watchChoice",el=>render(el.value),"onchange");
  if(!r){
   box.insertAdjacentHTML("beforeend",note(f("نمودار قابل خواندن نیست یا با گزارش‌های این کانال تطبیق ندارد.","The curve cannot be read or verified against this channel’s reports.")));
   return
  }
  const {points:p,drop,stops,breaks,cues}=r;
  const intro=cues.filter(c=>c.at<30);
  const allowLead=intro.length>=2&&intro.length<=80&&intro[0].at<=5;
  const windows=report.windows||[];
  const limit=Math.max(100,Math.ceil(Math.max(...p.map(v=>v[1]))/10)*10);
  const x=t=>1000*t/r.duration,y=a=>200-185*a/limit;
  const curve=p.map(([t,h],i)=>(i===0||breaks.includes(i)?"M":"L")+x(t)+" "+y(h)).join(" ");
  const jumps=stops.map(s=>`<button data-wpoint="${s.index}" data-what="${s.key}">${s.key==="question"?f("اولین سؤال","First question"):f("نزدیک ","Near ")+sec(s.at)}</button>`).join("");
  const opening=drop?`<div class="watchDrop"><div><small>${f("بیشترین افت پایدار در نمونه‌ها","Largest sustained drop in the sample")}</small>
   <strong>${bidi(nf(drop.pp))} ${f("واحد درصد","percentage points")}</strong></div>
   <div><small>${f("از ","From ")}${sec(drop.first)} ${f("تا ","to ")}${sec(drop.last)}</small><strong>${bidi(pct(p[drop.left][1])+" → "+pct(p[drop.right][1]))}</strong></div>
   <button id="watchDropBtn">${f("دیدن محدودهٔ افت","Inspect drop")}</button></div>`:note(f("داده برای تشخیص افت پایدار کافی نیست یا افتی با این شرایط ثبت نشده.","No sustained drop met the sampling requirements."));
  box.insertAdjacentHTML("beforeend",`
   <div class="flowDaysHead"><strong>${nf(p.length)} ${f("نقطهٔ ثبت‌شده","observations")} · ${sec(r.duration)}</strong>
   <small>${report.legacy?f("فایل قدیمی، تطبیق شناسهٔ ویدیو و تاریخ گزارش","Legacy curve matched by video ID and report dates"):f("شناسهٔ کانال یکسان","Channel ID matched")}</small></div>
   <div class="watchActions">
    ${windows.length?`<button id="watchSame">${icon("swap",16)}${f("هم‌طول‌ها در همین بازه","Same period and similar length")}</button>`:""}
    ${allowLead?`<button id="watchLead">${icon("pen",16)}${f("تمرین شروع با متن این ویدیو","Rehearse this opening")}</button>`:""}
   </div>
   ${opening}
   <div class="watchPlot" dir="ltr">
    <div class="watchGrid"><span>${pct(limit)}</span><span>${pct(limit/2)}</span><span>${pct(0)}</span></div>
    <div class="watchAxis">
     <svg viewBox="0 0 1000 210" preserveAspectRatio="none" aria-hidden="true">
      ${[limit,limit/2,0].map(t=>`<path d="M0 ${y(t)} H1000" stroke="var(--line)"/>`).join("")}
      ${drop?`<rect x="${x(drop.first)}" y="0" width="${x(drop.last-drop.first)}" height="200" fill="var(--accent)" opacity=".15"/>`:""}
      <path d="${curve}" stroke="var(--green)" stroke-width="2.5" vector-effect="non-scaling-stroke" fill="none"/>
      ${p.length<180?p.map(([t,v])=>`<circle cx="${x(t)}" cy="${y(v)}" r="2" fill="var(--green)"/>`).join(""):""}
      <path id="watchLine" stroke="var(--text)" stroke-width="1" vector-effect="non-scaling-stroke" stroke-dasharray="4 4"/>
     </svg>
     <i id="watchDot"></i>
     <div class="watchTimes">${[0,r.duration/2,r.duration].map(t=>`<bdi>${sec(t)}</bdi>`).join("")}</div>
    </div>
   </div>
   <div class="watchControl" dir="ltr"><button id="watchPrev" aria-label="${f("نمونهٔ قبل","Previous sample")}">←</button><input id="watchRange" type="range" min="0" max="${p.length-1}" step="1" aria-label="${f("نقطهٔ نمودار","Curve sample")}"><button id="watchNext" aria-label="${f("نمونهٔ بعد","Next sample")}">→</button></div>
   <div class="scTabs" id="watchJumps">${jumps}</div>
   <div id="watchResult" aria-live="polite" aria-atomic="true"></div>
   ${note(f("زمان متن نشان‌دهندهٔ شروع هر سطر است. زمانِ نمونهٔ نمودار ممکن است کمی متفاوت باشد. همراهی افت با یک جمله دلیل افت را مشخص نمی‌کند.","Times mark cue starts. A nearby sample can have a different timestamp. A drop near a line does not establish a cause."))}
   ${r.over?note(f("مقادیر بالاتر از ۱۰۰٪ همان اعداد ثبت‌شده‌اند. این شاخص را درصد افراد یکتا در نظر نگیر.","Values above 100% are retained as recorded. This ratio does not measure unique people.")):""}
   ${breaks.length?note(f("بین نمونه‌های دور از هم خطی رسم نشده است.","Wide sampling gaps are disconnected.")):""}`);
  const slider=$("#watchRange"),view=$("#watchResult"),axis=box.querySelector(".watchAxis");
  const actions=Array.from(box.querySelectorAll("[data-wpoint]"));
  function pick(index,kind=""){
   const i=Math.max(0,Math.min(p.length-1,index)),[t,h]=p[i];
   slider.value=String(i);slider.setAttribute("aria-valuetext",sec(t)+" · "+pct(h));
   $("#watchPrev").disabled=i===0;$("#watchNext").disabled=i===p.length-1;
   $("#watchLine").setAttribute("d","M"+x(t)+" 0 V200");
   const pin=$("#watchDot");pin.style.left=x(t)/10+"%";pin.style.top=y(h)/2.1+"%";
   for(const b of actions)b.setAttribute("aria-pressed",String(b.dataset.what===kind));
   const span=kind==="drop"&&drop;
   const at=kind==="question"?r.question:t;
   let j=cues.findLastIndex(c=>c.at<=at);
   const nearby=span?cues.filter(c=>c.at>=drop.first&&c.at<=drop.last):cues.slice(Math.max(0,j-1),j+2);
   if(span){
    const before=cues.findLast(c=>c.at<drop.first);if(before)nearby.unshift(before);
    const after=cues.find(c=>c.at>drop.last);if(after)nearby.push(after)
   }
   const lines=nearby.slice(0,12);
   view.innerHTML=`<div class="watchReading"><div><small>${f("زمان نمونه","Sample time")}</small><strong>${sec(t)}</strong></div>
    <div><small>${f("نسبت تماشا","Watch ratio")}</small><strong>${pct(h)}</strong></div></div>
    <div class="watchText"><strong>${span?f("شروع سطرهای نزدیک به افت","Cue starts around the drop"):f("متن نزدیک به زمان انتخابی","Nearby cue starts")}</strong>
    ${lines.map(c=>`<div class="watchCue ${(span?c.at>=span.first&&c.at<=span.last:c===cues[j])?"watchActive":""}"><small>${sec(c.at)}</small>
    <span dir="auto">${esc(c.text)}</span><button data-wline="${c.id}" aria-label="${f("برداشت از سطر ","Excerpt from line ")+nf(c.id)}">${f("برداشت متن","Excerpt")}</button></div>`).join("")||note(f("متن زمان‌دار سازگار با این ویدیو در آرشیو نیست.","No compatible timed transcript in the archive."))}
    ${nearby.length>12?note(f("۱۲ سطر نخست نشان داده شده است.","Showing the first 12 cues.")):""}</div>`;
   for(const b of view.querySelectorAll("[data-wline]"))b.onclick=()=>open({...video,proof:r.proof},Number(b.dataset.wline),b)
  }
  slider.oninput=()=>pick(Number(slider.value));
  $("#watchPrev").onclick=()=>pick(Number(slider.value)-1);
  $("#watchNext").onclick=()=>pick(Number(slider.value)+1);
  axis.onclick=e=>{
   const rect=axis.getBoundingClientRect(),at=(e.clientX-rect.left)*r.duration/rect.width;
   pick(p.reduce((a,v,i)=>Math.abs(v[0]-at)<Math.abs(p[a][0]-at)?i:a,0))
  };
  if(windows.length)$("#watchSame").onclick=()=>compare(windows.includes(period)?period:windows[0],video.id);
  if(allowLead)$("#watchLead").onclick=ev=>open({...video,proof:r.proof},1,ev.currentTarget,intro.at(-1).id);
  if(drop)$("#watchDropBtn").onclick=()=>pick(drop.right,"drop");
  for(const b of actions)b.onclick=()=>pick(Number(b.dataset.wpoint),b.dataset.what);
  pick(drop?.right||0,drop?"drop":"")
 }
 details.ontoggle=()=>{
  if(details.open&&!details.dataset.loaded){details.dataset.loaded="1";render()}
 }
}

function bindSimilarDuration(details,owner,cid,firstWindow){
 const box=$("#watchSimilar"),curve=$("#watchLab");
 let turn=0,mode="curve",visible=false;
 function toggle(next){
  mode=next;
  box.hidden=mode!=="similar";curve.hidden=mode!=="curve";
  for(const el of details.querySelectorAll("[data-watch-tab]"))el.setAttribute("aria-pressed",String(el.dataset.watchTab===mode));
  if(!visible&&mode==="similar"){visible=true;load(firstWindow||"","",25)}
 }
 for(const el of details.querySelectorAll("[data-watch-tab]"))el.onclick=()=>toggle(el.dataset.watchTab);
 const seconds=v=>v==null?"—":nf(v)+f(" ثانیه"," s");
 const pct=v=>v==null?"—":nf(v)+f("٪","%");
 const cell=(label,v)=>`<div><small>${label}</small><strong>${v}</strong></div>`;
 const help=()=>note(f("طول واقعی، بازدید و میانگین درصد تماشا برای ویدیوهای بلند و شورت لازم است. بازه یا منبع دیگری را امتحان کن.","Long videos and Shorts require a duration, views and average percentage viewed. Try a different period or source."));
 async function load(key,id,band,focus=""){
  const task=++turn;
  box.setAttribute("aria-busy","true");
  let report;
  try{report=await call("production_watch",{window:key,video:id,band,channel_id:cid},owner)}
  catch(e){if(box.isConnected&&task===turn){box.innerHTML=note(f("مشکل در خواندن گزارش. دوباره این بخش را باز کن.","Cannot load this report. Reopen this tab."));visible=false;error(e)}return}
  finally{if(box.isConnected&&task===turn)box.removeAttribute("aria-busy")}
  if(!box.isConnected||task!==turn||slug!==owner||cid!==data.profile.channel_id)return;
  const {focus:v,videos,comparison:x,choices:periods}=report;
  const windows=Object.fromEntries(periods.map(d=>[d.key,"\u2066"+d.start+" → "+d.end+" · "+d.source.toUpperCase()+"\u2069"]));
  if(!report.key)windows[""]=f("بازه را انتخاب کن","Select a period");
  const opts=Object.fromEntries(videos.map(i=>[i.id,i.title]));
  if(!v)opts[""]=f("ویدیو را انتخاب کن","Choose an upload");
  box.innerHTML=`<div class="fields">
    ${select("simWindow",f("منبع و بازه","Source and period"),windows,report.key)}
    ${videos.length?select("simVideo",f("ویدیوی مبنا","Focus upload"),opts,v?.id||""):""}
    </div>`;
  if(videos.length)for(const opt of $("#simVideo").options)opt.videoItem=videos.find(i=>i.id===opt.value);
  choices.mount();
  on("simWindow",node=>load(node.value,"",band,"pick-simWindow"),"onchange");
  on("simVideo",node=>load(report.key,node.value,band,"pick-simVideo"),"onchange");
  if(!x){
   box.insertAdjacentHTML("beforeend",id?note(f("برای این ویدیو در این بازه دادهٔ کافی وجود ندارد. ویدیوی دیگری انتخاب کن.","Missing data for this upload and period. Choose another video.")):help());return
  }
  const section=(label,stats,main=false)=>{
   const m=stats.pct,a=stats.avd;
   return `<section ${main?'class="simMain"':""}>
    <strong>${label}</strong>
    <div>${cell(f("میانهٔ درصد تماشا","Median % viewed")+" · "+nf(m.n),pct(m.median))}
    ${cell(f("میانهٔ زمان تماشا","Median watch duration")+" · "+nf(a.n),seconds(a.median))}</div>
    ${main?`<p>${m.delta==null?(x.eligible?f("نمونه برای مقایسه کافی نیست.","Too few comparable uploads."):f("بازدید ویدیوی مبنا کم است.","The focus upload has too few views.")):f("اختلاف با میانه ","Difference from median ")+`<bdi dir="ltr">${m.delta>0?"+":""}${nf(m.delta)}</bdi>`+f(" واحد درصد"," pp")+(a.delta==null?"":` · <bdi dir="ltr">${a.delta>0?"+":""}${nf(a.delta)}</bdi> ${f("ثانیه","s")}`)}</p>`:""}</section>`
  };
  box.insertAdjacentHTML("beforeend",`
   <div class="simFocus">${cell(f("طول ویدیو","Length"),seconds(v.seconds))}
    ${cell(f("بازدید","Views"),nf(v.views))}
    ${cell(f("میانگین تماشا","Average viewed"),pct(v.pct))}
    ${cell(f("میانگین زمان تماشا","Average watch duration"),seconds(v.avd))}</div>
   <div class="flowDaysHead"><strong>${f("تفاوت مجاز طول","Length tolerance")}</strong>
    <div class="scTabs">${[10,25,50].map(n=>`<button id="sim${n}" data-band="${n}" aria-pressed="${n===band}"><bdi dir="ltr">±${pct(n)}</bdi></button>`).join("")}</div></div>
   <div aria-live="polite" id="simStats">
   ${note(f("در بازهٔ "+seconds(x.low)+" تا "+seconds(x.high)+"، "+nf(x.peers.length)+" نمونهٔ دیگر از "+nf(x.format_count)+" ویدیوی هم‌قالب پیدا شد.",uiLocale.format("Found @1 of @2 other same-format uploads between @3 and @4.",nf(x.peers.length),nf(x.format_count),seconds(x.low),seconds(x.high))))}
   <div class="simGroups">
    ${section(f("ویدیوهای هم‌طول","Similar duration"),x.stats.matching,true)}
    ${section(f("همهٔ طول‌ها","Any duration"),x.stats.all)}
    ${x.over?section(f("هم‌طول، بدون موارد بالای ۱۰۰٪","Similar, excluding values above 100%"),x.stats.under):""}
   </div></div>
   ${x.over?note(f(nf(x.over)+" نمونهٔ هم‌طول بالای ۱۰۰٪ گزارش شده است. ستون آخر حساسیت میانه به این نمونه‌ها را نشان می‌دهد.",uiLocale.format("@1 peers exceed 100% viewed. The last group checks how these readings affect the median.",nf(x.over)))):""}
   ${note(f("هر ویدیو حداقل "+nf(report.minimum)+" بازدید و هر میانه حداقل "+nf(report.required)+" نمونهٔ دیگر لازم دارد. زمان هر ویدیو در این بازه ممکن است متفاوت باشد. زمان تماشا از ستون مستقل گزارش آمده است.",uiLocale.format("At least @1 views per upload and @2 peers per median. Time available in this period can differ across uploads. Watch duration comes from a separate report field.",nf(report.minimum),nf(report.required))))}
   ${report.missing?note(nf(report.missing)+f(" ردیف فاقد شرایط ورود به این مقایسه بود."," rows did not meet comparison requirements.")):""}
   ${x.peers.length?`<details class="simPeers"><summary>${f("ویدیوهای مبنای مقایسه","Comparison uploads")} · ${nf(x.peers.length)}</summary>
      ${x.peers.map((item,i)=>`<button data-peer-at="${i}">${videoThumbnail(item.id,item.format)}<span><bdi>${esc(item.title)}</bdi><small>${seconds(item.seconds)+" · "+nf(item.views)+f(" بازدید"," views")}</small></span><strong>${pct(item.pct)}</strong><span>${seconds(item.avd)}</span></button>`).join("")}
     </details>`:""}`);
  for(const b of box.querySelectorAll("[data-band]"))b.onclick=()=>load(report.key,v.id,+b.dataset.band,b.id);
  for(const b of box.querySelectorAll("[data-peer-at]"))b.onclick=()=>load(report.key,x.peers[b.dataset.peerAt].id,band,"pick-simVideo");
  if(focus&&mode==="similar")$("#"+focus)?.focus({preventScroll:focus!=="pick-simVideo"})
 }
 return (key,id)=>{
  visible=true;toggle("similar");
  load(key,id,25,"pick-simVideo")
 }
}
