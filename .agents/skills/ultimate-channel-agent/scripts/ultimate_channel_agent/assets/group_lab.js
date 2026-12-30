"use strict";
// This dialog owns a temporary assignment map per format and preset. Closing discards it.
async function openGroupLab(report,trigger){
 const owner=slug,cid=data.profile.channel_id;
 const send=options=>call("production_groups",{channel_id:cid,window:report.key,expected:report.revision,...options},owner);
 const initial=await send({});
 if(!trigger.isConnected||owner!==slug||cid!==data.profile.channel_id)return;
 const dlg=document.createElement("dialog");dlg.id="groupLab";
 dlg.setAttribute("aria-labelledby","glTitle");
 dlg.innerHTML=`<div class="vrHead"><div><h2 id="glTitle">${f("مقایسهٔ دو گروه ویدیو","Compare video groups")}</h2>
  <small>${esc(initial.source.toUpperCase())} · <bdi dir="ltr">${esc(initial.start)} → ${esc(initial.end)}</bdi></small></div>
  <button type="button" autofocus id="glClose">${f("بستن","Close")} ×</button></div>
  <div id="glStatus" role="status"></div><div id="glBody"></div>`;
 document.body.append(dlg);
 const body=dlg.querySelector("#glBody"),status=dlg.querySelector("#glStatus");
 dlg.querySelector("#glClose").onclick=()=>dlg.close();
 dlg.onclose=()=>{dlg.remove();if(trigger.isConnected)trigger.focus({preventScroll:true})};
 const labels=f({story:"داستان یا روان‌شناسی",question:"علامت سؤال در عنوان",manual:"انتخاب دستی"},
                 {story:"Story or psychology",question:"Question mark in title",manual:"Manual selection"});
 const names=f({a:"الف",b:"ب",out:"کنار بگذار"},{a:"A",b:"B",out:"Omit"});
 const states=f({
   same:"حذف هر ویدیو به‌تنهایی برتری گروه را عوض نکرد.",
   sensitive:"با حذف یک ویدیو ممکن است نتیجه برعکس یا مساوی شود.",
   small:"برای رتبه‌بندی هر دو گروه دادهٔ کافی نداریم.",
   tie:"نتیجهٔ دو گروه با این دقت برابر است.",
   limited:"نمونه برای سنجش اثر حذف یک ویدیو کافی نیست."},
  {same:"Removing any one video leaves the same group ahead.",sensitive:"Removing one video can reverse or tie the result.",
   small:"Not enough data to rank both groups.",tie:"Both groups tie at this precision.",limited:"Too little data to test single-video exclusions."});
 const byPreset=new Map();
 let x=initial,term="",limit=16;
 const id=(fmt,set)=>fmt+"/"+set;
 const groupName=k=>f("گروه ","Group ")+names[k];
 function assignments(){return byPreset.get(id(x.format,x.preset))||{}}
 const describe=(k,manual)=>manual?groupName(k):k==="b"?f("بقیهٔ عنوان‌ها","Other titles"):labels[x.preset];
 const fmtRange=row=>row.range?f("با حذف یک مورد ","Omit one · ")+nf(row.range[0])+f(" تا "," to ")+nf(row.range[1]):"";
 function side(k,title,hint){
  const r=x[k],day=k==="day",max=Math.max(r.a.value||0,r.b.value||0);
  return `<section class="glMetric"><strong>${title}</strong><small>${hint}</small>
   ${["a","b"].map(g=>{
     const v=r[g],pct=max&&v.value!=null?v.value*100/max:0;
     const count=day?v.measured:v.known;
     return `<div class="glMeter ${g}"><div><b>${names[g]}</b><span>${num(v.value)}</span><small>${nf(count)+f(" از "," of ")+nf(v.n)}</small></div>
      <meter min="0" max="100" value="${pct}" aria-label="${groupName(g)}"></meter><small>${fmtRange(v)}</small></div>`
    }).join("")}
    <p>${states[r.state]}</p></section>`
 }
 function tab(k,txt,selected,set){
  return `<button type="button" data-gl-${set}="${esc(k)}" aria-pressed="${selected===k}">${txt}</button>`
 }
 function membership(row,pairs){
  const edited=row.group!==row.suggested;
  const labels=f({psych:"روان‌شناسی",story:"داستان",education:"آموزشی",other:"بدون کلیدواژهٔ دسته‌ها"},
                 {psych:"Psychology",story:"Story",education:"Education",other:"No category keyword"});
  const rule=x.preset==="manual"?"":x.preset==="story"?(labels[row.style]||""):row.suggested==="a"?f("علامت سؤال در عنوان","Question mark"):f("بدون علامت سؤال","No question mark");
  const why=!row.eligible?f("زیر حد بازدید","Below cutoff"):row.group==="out"?f("کنار گذاشته شد","Omitted"):
     !x.matched?"":!row.seconds?f("مدت نامشخص","Duration missing"):!pairs.has(row.id)?f("بدون جفت","No match"):"";
  const length=row.seconds?nf(row.seconds)+f(" ثانیه"," s"):"";
  const info=[rule,edited?f("انتخاب دستی","Manual edit"):"",length].filter(Boolean).join(" · ");
  return `<small class="glMeta">${why?`<b>${why}</b>`:""}${esc(info)}</small>`
 }
 function list(){
  const target=body.querySelector("#glList"),fold=v=>v.toLowerCase().normalize("NFKC").replace(/[۰-۹]/g,c=>"۰۱۲۳۴۵۶۷۸۹".indexOf(c)).replace(/[٠-٩]/g,c=>"٠١٢٣٤٥٦٧٨٩".indexOf(c)).replace(/ي/g,"ی").replace(/ك/g,"ک").replace(/[\s‌]+/g,"");
  const q=fold(term),pairs=new Set(x.pairs.flat());
  const items=x.rows.filter(row=>!q||fold(row.title).includes(q)||fold(row.id).includes(q));
  target.innerHTML=items.slice(0,limit).map(row=>`<article class="glRow" data-key="${esc(row.id)}">
   <div><bdi>${esc(row.title)}</bdi><small>${num(row.views)+f(" بازدید در بازه"," period views")} · ${f("جذب ","Gained ")}${num(row.gained)} · ${f("روز اول ","First day ")}${num(row.first24)}</small>${membership(row,pairs)}</div>
   ${row.eligible?`<div role="group" aria-label="${esc(row.title)}">${["a","b","out"].map(k=>tab(k,names[k],row.group,"group")).join("")}</div>`:""}
   </article>`).join("")||note(f("ردیفی با این عبارت پیدا نشد.","No matches."));
  body.querySelector("#glMore").hidden=items.length<=limit
 }
 async function refresh(next,edits,button){
  if(body.inert)return;
  const start=dlg.scrollTop,previous=button?.closest(".glRow")?.dataset.key;
  const position=button.getBoundingClientRect().top;
  const keep=[...body.querySelectorAll("details[open]")].map(el=>el.id).filter(Boolean);
  const query=previous?`[data-key="${CSS.escape(previous)}"] [data-gl-group="${button.dataset.glGroup}"]`:
    button.id?"#"+button.id:button.dataset.glFormat?`[data-gl-format="${button.dataset.glFormat}"]`:`[data-gl-set="${button.dataset.glSet}"]`;
  body.inert=true;status.textContent=f("در حال محاسبه…","Calculating…");
  try{
   const basis=next.format&&next.format!==x.format?null:x.basis;
   const fresh=await send({format:x.format,preset:x.preset,floor:x.floor,matched:x.matched,basis,...next,assign:edits});
   if(!dlg.open||slug!==owner||!trigger.isConnected)return;
   const switched=fresh.format!==x.format||fresh.preset!==x.preset;
   if(switched){limit=16;term=""}
   x=fresh;
   byPreset.set(id(x.format,x.preset),edits);
   paint();status.textContent="";
   body.inert=false;
   if(!switched)for(const id of keep){
    const details=body.querySelector("#"+id);if(details)details.open=true
   }
   dlg.scrollTop=start;
   const dest=body.querySelector(query);
   if(previous&&dest)dlg.scrollTop+=dest.getBoundingClientRect().top-position;
   if(dest?.disabled)body.querySelector("#glFind").focus({preventScroll:true});
   else dest?.focus({preventScroll:true})
  }catch(err){
   status.textContent=err.message;
   if(button.id==="glMin")button.checked=!!x.floor;
   if(button.id==="glPair")button.checked=x.matched
  }finally{body.inert=false}
 }
 async function inspectPair(btn){
  const pair=x.pairs[Number(btn.dataset.glIntro)];
  if(!pair)return;
  const [left,right]=pair;
  const panel=btn.closest(".glPair").querySelector(".glOpenings");
  if(panel.childElementCount){
   panel.hidden=!panel.hidden;btn.setAttribute("aria-expanded",String(!panel.hidden));return
  }
  btn.disabled=true;btn.setAttribute("aria-expanded","true");
  panel.hidden=false;panel.textContent=f("در حال خواندن زیرنویس‌های همین کانال…","Reading this channel’s saved captions…");
  try{
   const proof=await call("production_pair",{left,right,hours:24,channel_id:cid,excerpt:true},owner);
   if(!btn.isConnected||!dlg.open||slug!==owner||data.profile.channel_id!==cid)return;
   if(!proof.pair.every((v,i)=>v.id===pair[i]))throw Error(f("شناسه‌ها تغییر کردند.","Upload IDs changed."));
   const missing=f("متن زمان‌دار شروع در دسترس نیست.","No timed opening text available.");
   const first=f("اولین جملهٔ پرسشی از ثانیهٔ ","First question starts at " );
   panel.innerHTML=proof.pair.map((v,i)=>{
    const info=v.intro;
    const label=groupName(i?"b":"a");
    if(!info)return `<div><b>${label}</b>${note(missing)}</div>`;
    const q=info.question==null?f("در سطرهای بررسی‌شده نشانهٔ پرسش دیده نشد.","No question mark in the sampled lines."):first+nf(info.question,3)+f(""," s");
    return `<div><b>${label}</b><small>${q}</small>
     <p dir="auto">${esc(info.text)}${info.clipped?"…":""}</p>
     ${info.proof?`<button data-gl-rehearse="${i}">${f("بازنویسی در میز تولید","Rework on board")}</button>`:""}</div>`
   }).join("")+`<small class="glHint">${f("سطرهایی را می‌بینی که پیش از ثانیهٔ ۱۵ شروع شده‌اند. سطر آخر ممکن است طولانی‌تر باشد. با رفتن به میز تولید، گروه‌بندی موقت بسته می‌شود. هیچ پروژه‌ای ذخیره نمی‌شود.","Lines start before second 15. The last line may extend beyond it. Opening the board discards the temporary grouping. It does not save a project.")}</small>`;
   for(const action of panel.querySelectorAll("[data-gl-rehearse]")){
    action.onclick=()=>{
     if(!trigger.isConnected||owner!==slug||data.profile.channel_id!==cid)return;
     const v=proof.pair[Number(action.dataset.glRehearse)];
     const intro={id:v.id,title:v.title,format:v.format,proof:v.intro.proof,end:v.intro.end};
     dlg.close();productionDesk.jump={owner,channel:cid,tab:"board",tour:"groupIntro",intro};
     page=11;render()
    }
   }
   }catch(error){if(btn.isConnected){panel.textContent=error.message;btn.textContent=f("تلاش دوباره","Try again")}}
  finally{if(btn.isConnected)btn.disabled=false}
 }
 function pairing(){
  if(!x.matched)return "";
  if(!x.pairs.length)return note(f("جفت هم‌طول پیدا نشد. هر گروه به ویدیویی با مدت ثبت‌شده نیاز دارد.","No duration pair. Both groups need videos with known lengths."));
  const rows=new Map(x.rows.map(row=>[row.id,row]));
  const alt=x.alternative;
  const both=alt&&[x.rate.a.value,x.rate.b.value,...alt].every(Number.isFinite);
  const dir=(a,b)=>Math.sign(Math.round(a*100)-Math.round(b*100));
  const sensitive=both&&dir(...alt)!==dir(x.rate.a.value,x.rate.b.value);
  const other=both?f("اگر از کوتاه‌ترین‌ها جفت کنیم، نرخ جذب الف ","Pairing shortest first gives A ")+nf(alt[0])+f(" و ب "," and B ")+nf(alt[1])+f(" می‌شود."," per 1,000."):"";
  const method=x.closest?f("با بیشترین تعداد جفت، کمترین مجموع اختلاف طول انتخاب شده است.","The maximum number of pairs was chosen with the smallest total length gap."):f("جفت‌ها از کوتاه‌ترین ویدیوها انتخاب شده‌اند.","Pairs start with the shortest available videos.");
  return `<div id="glPairNote" class="${sensitive?"warning":""}">
   ${sensitive?`<strong>${f("ترتیب نرخ جذب به انتخاب جفت‌ها حساس است.","The gain-rate ranking depends on how videos are paired.")}</strong>`:""}
   ${other?note(other):""}
   <details id="glPairList"><summary>${nf(x.pairs.length)+f(" جفت قابل بررسی"," pairs to inspect")} · ${nf(x.unmatched)+f(" ویدیوی بدون جفت"," unmatched videos")}</summary>
    ${note(method+" "+f("اختلاف حداکثر ۲۵٪ مدت ویدیوی کوتاه‌تر است. هر ویدیو یک بار استفاده شده. برای روز اول هر دو ویدیو باید ثبت دقیق داشته باشند. سنجش حذف تک‌موردی گروه‌های نهایی را ثابت نگه می‌دارد.","The length gap is at most 25% of the shorter video. No repeats. Day one requires both readings. Single exclusions use the fixed final groups."))}
    ${x.pairs.map((pair,index)=>`<div class="glPair">${pair.map((id,i)=>`<span><b>${names[i?"b":"a"]} · ${nf(rows.get(id).seconds)} ${f("ثانیه","s")}</b><bdi>${esc(rows.get(id).title)}</bdi></span>`).join("")}
     <button type="button" data-gl-intro="${index}" aria-expanded="false">${f("شروع ۱۵ ثانیه‌ای دو ویدیو","First 15 seconds of both videos")}</button>
     <div class="glOpenings" hidden></div></div>`).join("")}
   </details></div>`
 }
 function paint(){
  const edits=Object.keys(assignments()).length;
  const manual=edits>0||x.preset==="manual";
  const n=x.rate.a.n+x.rate.b.n;
  const daySource=x.firstSource?x.firstSource.toUpperCase():f("ثبت دقیق موجود نیست","No exact measurement");
  body.innerHTML=`<div class="glOptions">
    <div role="group" aria-label="${f("قالب","Format")}">${x.formats.map(k=>tab(k,format(k),x.format,"format")).join("")}</div>
    <div role="group" aria-label="${f("گروه‌بندی","Group by")}">${Object.entries(labels).map(([k,name])=>tab(k,name,x.preset,"set")).join("")}</div>
    <label><input id="glMin" type="checkbox" ${x.floor?"checked":""}>${f("حداقل ","Minimum ")+nf(x.threshold)+f(" بازدید در بازه"," period views")}</label>
    <label><input id="glPair" type="checkbox" ${x.matched?"checked":""}>${f("فقط جفت‌های هم‌طول","Match by length")} · ${nf(x.pairs.length)}</label>
   </div>
   <div class="glLegend" aria-live="polite">${["a","b"].map(g=>`<div class="${g}"><b>${names[g]}</b><span>${describe(g,manual)} · ${nf(x.rate[g].n)+f(" ویدیو"," videos")}</span></div>`).join("")}</div>
   <div class="glMetrics">
    ${side("day",f("میانهٔ بازدید ۲۴ ساعت اول","Median first 24 h views"),f("فقط ثبت دقیق · ","Exact readings only · ")+daySource)}
    ${side("rate",f("جذب به‌ازای هزار بازدید","Subscribers gained per 1,000 views"),f("آمار همین بازه · ","In this reporting period · ")+esc(x.source.toUpperCase()))}
   </div>
   ${pairing()}
   <div class="glTable">
    ${[["views",f("بازدید دوره","Period views")],["gained",f("جذب منتسب","Attributed gains")],["net",f("خالص منتسب","Attributed net")],["seconds",f("میانهٔ طول ویدیو · ثانیه","Median duration · seconds")],["largest",f("سهم پربازدیدترین ویدیو","Top video's share")]].map(([key,title])=>
     `<div><span>${title}</span>${["a","b"].map(g=>`<span><small>${names[g]}</small> ${num(x.rate[g][key],key==="largest"?"%":"")}</span>`).join("")}</div>`).join("")}
   </div>
   ${note(f("طول ویدیو و فرصت دیده‌شدن در بازه می‌تواند متفاوت باشد. از این مقایسه برای انتخاب یک آزمایش استفاده کن. علت رشد را مشخص نمی‌کند.","Length and time exposed in the period can vary. Use this comparison to choose a test. It cannot establish cause."))}
   <details id="glMethod"><summary>${f("روش محاسبه و موارد کنارگذاشته‌شده","Method and exclusions")}</summary>
    ${note(f("عنوان‌ها با واژه‌های داستان و روان‌شناسی یا وجود نشانهٔ پرسش گروه‌بندی می‌شوند. دسته‌ها را در پایین اصلاح کن. تاریخ ثبت روز اول می‌تواند خارج از بازه باشد. دادهٔ تخمینی یا متناقض در میانه نیامده است.",
     "Rules use story and psychology keywords or a question mark in the title. Edit membership below. First-day readings may come from outside this period. Estimates and conflicting values are excluded."))}
    ${note(f("حداقل سه مشاهده در هر گروه لازم است. نرخ جذب از جمع جذب تقسیم بر جمع بازدید، ضربدر هزار، با حداقل صد بازدید در کل گروه و اطلاعات کامل جذب به دست می‌آید. برای سنجش پایداری، هر بار یک ویدیو را از یک گروه حذف می‌کنیم.",
     "Each group needs three readings. Gains per thousand use total gains divided by total views, with complete gain data and at least 100 group views. Each sensitivity test removes a single video from one side."))}
    ${note(nf(n)+f(" ویدیو در دو گروه · "," videos in groups · ")+nf(x.omitted)+f(" کنارگذاشته‌شده از این قالب · "," omitted in format · ")+nf(x.discarded)+f(" ردیف با شناسهٔ نامعتبر یا تکراری در گزارش"," duplicated or unidentified report rows"))}
   </details>
   <div class="glHead"><h3>${f("ویدیوهای هر گروه","Group membership")}</h3>
   <button id="glTop">${f("دیدن نتیجه ↑","Results ↑")}</button>
   <button id="glReset" ${edits?"":"disabled"}>${f("پاک کردن تغییرات این دسته","Reset this preset")}</button></div>
   ${note(f("هر ویدیو فقط در یک گروه قرار می‌گیرد. انتخاب‌ها با بستن پنجره پاک می‌شوند.","Each video belongs to one group. Closing this window discards the assignments."))}
   <input type="search" id="glFind" placeholder="${f("جست‌وجوی عنوان یا شناسه","Find title or video ID")}" aria-label="${f("جست‌وجوی ویدیو","Find video")}">
   <div id="glList"></div><button hidden id="glMore">${f("بیشتر","Load more")}</button>`;
  const box=body.querySelector("#glFind");
  box.value=term;
  box.oninput=()=>{term=box.value;limit=16;list()};
  body.querySelector("#glPair").onchange=ev=>refresh({matched:ev.target.checked},assignments(),ev.target);
  body.querySelector("#glMin").onchange=ev=>refresh({floor:ev.target.checked?x.threshold:0},assignments(),ev.target);
  list()
 }
 body.onclick=ev=>{
  const b=ev.target.closest("button");
  if(!b||body.inert)return;
  if(b.dataset.glIntro!==undefined){inspectPair(b);return}
  if(b.id==="glMore"){limit+=16;list();return}
  if(b.id==="glTop"){dlg.scrollTop=0;dlg.querySelector("#glClose").focus({preventScroll:true});return}
  if(b.id==="glReset"){refresh({}, {},b);return}
  if(b.dataset.glGroup){
   const key=b.closest(".glRow").dataset.key;
   const edits={...assignments(),[key]:b.dataset.glGroup};
   if(x.rows.find(v=>v.id===key).suggested===b.dataset.glGroup)delete edits[key];
   refresh({},edits,b)
  }else if(b.dataset.glFormat||b.dataset.glSet){
   const format=b.dataset.glFormat||x.format,preset=b.dataset.glSet||x.preset;
   refresh({format,preset},byPreset.get(id(format,preset))||{},b)
  }
 };
 dlg.addEventListener("keydown",ev=>{if(ev.key==="Escape"&&!ev.isComposing){ev.preventDefault();dlg.close()}});
 paint();
 dlg.showModal()
}
