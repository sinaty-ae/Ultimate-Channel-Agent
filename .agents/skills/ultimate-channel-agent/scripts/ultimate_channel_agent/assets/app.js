"use strict";
const $=q=>document.querySelector(q), $$=q=>[...document.querySelectorAll(q)];
const esc=v=>String(v??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");
const deskMode=$("meta[name=desk]")?.content;
const deskQuery=new URLSearchParams(location.hash.startsWith("#production?")?location.hash.slice("#production?".length):"");
const deskOwner=deskQuery.get("owner");
let lang=uiLocale.base, slug="demo", data, profiles=[], page=deskOwner||location.hash==="#production"?11:location.hash==="#growth"?10:["#hub","#accuracy","#health","#pulse"].includes(location.hash)?9:location.hash==="#today"?8:["#rivals","#radar","#profiles","#strategy"].includes(location.hash)?6:location.hash==="#performance"?7:0, fmt="all", win="", timer;
const f=uiLocale.pair;
const num=(n,s="")=>n==null?"—":"<bdi>"+Number(n).toLocaleString(uiLocale.numberLocale,{maximumFractionDigits:2})+s+"</bdi>";
const format=k=>({all:f("همه","All"),long:f("ویدیوی بلند","Long"),short:f("شورت","Shorts"),live:f("زنده","Live"),post:f("پست","Post"),unknown:f("نامشخص","Unknown")})[k];
const button=(id,label,primary=false)=>'<button type="button" id="'+id+'" class="'+(primary?"primary":"")+'">'+label+'</button>';
const card=(title,s)=>'<div class="card"><h2>'+title+'</h2>'+s+'</div>';
const text=(id,label,value="",type="text")=>'<label>'+label+'<input id="'+id+'" dir="auto" type="'+type+'" value="'+esc(value)+'"></label>';
const area=(id,label,value="",n=3)=>'<label>'+label+'<textarea id="'+id+'" dir="auto" rows="'+n+'">'+esc(value)+'</textarea></label>';
const inputFile=(id,label,accept=".csv,.tsv,.json,.txt")=>'<label>'+label+'<input id="'+id+'" type="file" accept="'+accept+'"></label>';
const select=(id,label,opts,value)=>'<div class="pickField"><label for="pick-'+id+'">'+esc(label)+'</label><select aria-label="'+esc(label)+'" id="'+id+'">'+Object.entries(opts).map(([v,s])=>'<option value="'+esc(v)+'" '+(v===value?"selected":"")+'>'+esc(s)+'</option>').join("")+'</select></div>';
const grid=(a,b)=>'<div class="fields">'+a+b+'</div>';
const note=t=>'<p class="muted">'+esc(t)+'</p>';
const head=(t,sub="")=>'<div class="row"><div><h1>'+esc(t)+'</h1>'+note(sub)+'</div></div>';
const table=(heads,rows)=>'<div class="scroll"><table><thead><tr>'+heads.map(h=>'<th>'+h+'</th>').join("")+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+v+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>';
const pre=t=>'<pre dir="auto">'+esc(t)+'</pre>';
const val=id=>$("#"+id).value.trim();
async function file(id,required=true){
 const ft=$("#"+id).files[0]; if(!ft){if(required)throw Error(f("فایل را انتخاب کن","Select a file"));return ""}
 if(ft.size>7500000)throw Error("Max 7.5 MB");
 const txt=await ft.text(); if(txt.includes("\ufffd"))throw Error("UTF-8 required");return txt
}
function error(e){$("#notice").textContent=uiLocale.message(e.message);$("#notice").scrollIntoView({block:"start"})}
function toast(s){clearTimeout(timer);$("#toast").textContent=uiLocale.message(s);$("#toast").style.display="block";timer=setTimeout(()=>$("#toast").style.display="none",3200)}
function on(id,fn,ev="onclick"){
 const el=$("#"+id);if(!el)return;
 el[ev]=async()=>{el.disabled=true;$("#notice").textContent="";try{await fn(el)}catch(e){error(e)}finally{el.disabled=false}}
}
async function call(action,fields={},name=slug){
 const content=action.startsWith("content_")||["draft","assist_script","assist_reply","assist_narration"].includes(action);
 const language=content?profiles.find(p=>p.slug===name)?.lang||lang:lang;
 const res=await fetch(deskMode==="practice"?"/practice/api":"/api",{method:"POST",keepalive:action==="save_draft"&&JSON.stringify(fields).length<14000,headers:{"Content-Type":"application/json","X-Local":$('meta[name=local]').content},body:JSON.stringify({slug:name,action,data:{lang:language,window:win,...fields}})});
 const result=await res.json();
 if(!res.ok){
  const fault=Error(uiLocale.message(result.error||"Request rejected"));
  fault.original=result.error;
  if(res.status===409&&["production_update","profile"].includes(action))fault.review=result.review;
  throw fault
 }
 return result
}
function result(html){$("#result").innerHTML=html;$("#result").scrollIntoView({block:"nearest"})}
// A slow local analysis must not render in a different page, channel or request.
let analysisTurn=0;
function localResult(id,work){
 on(id,async button=>{
  const slot=$("#result"),owner=slug,channel=data.profile.channel_id,ticket=++analysisTurn;
  const current=()=>ticket===analysisTurn&&slot.isConnected&&button.isConnected&&owner===slug&&channel===data.profile.channel_id;
  const publish=html=>{if(current())result(html)};
  const read=(name,fields={})=>{
   if(!current())throw Error("Stale view");
   return call(name,fields,owner)
  };
  slot.replaceChildren();slot.dataset.working=f("در حال بررسی روی همین دستگاه…","Checking local data…");slot.setAttribute("aria-busy","true");
  try{await work(publish,current,read)}
  catch(e){if(current())throw e}
  finally{if(current())slot.removeAttribute("aria-busy")}
 })
}
function invalidateAnalysis(){
 ++analysisTurn;
 const slot=$("#result");
 slot?.removeAttribute("aria-busy");
 slot?.replaceChildren()
}
// Retain only these working inputs in tab memory. Never cache connection or settings forms.
const workingInputs=new Map();
function retainInputs(fields){
 const host=$("#view"),key=JSON.stringify([slug,data.profile.channel_id,page]);
 const values=workingInputs.get(key)||new Map();
 const status=document.createElement("aside");
 status.className="workMemory";status.id="workMemory";
 status.innerHTML='<small>'+f("ورودی‌ها تا بازخوانی یا بستن این تب، فقط در حافظهٔ همین صفحه می‌مانند.","Inputs stay in this tab until you reload or close it.")+'</small>'+button("resetInputs",f("پاک کردن ورودی‌ها","Clear inputs"));
 host.querySelector(".row")?.after(status);
 function sync(){
  status.hidden=!values.size;
  if(values.size)workingInputs.set(key,values);else workingInputs.delete(key)
 }
 for(const id of fields){
  const node=host.querySelector("#"+id);if(!node)continue;
  const value=()=>node.type==="file"?node.files[0]:node.type==="checkbox"?node.checked:node.value;
  const initial=value();
  if(values.has(id)){
   const saved=values.get(id);
   if(node.type==="file"){
    const transfer=new DataTransfer();transfer.items.add(saved);node.files=transfer.files
   }else if(node.type==="checkbox")node.checked=saved;
   else if(node.tagName!=="SELECT"||[...node.options].some(o=>o.value===saved))node.value=saved;
   else values.delete(id)
  }
  function change(){
   if(!host.isConnected)return;
   const val=value();
   if(val===initial)values.delete(id);else values.set(id,val);
   sync();invalidateAnalysis()
  }
  node.addEventListener(node.type==="file"||node.tagName==="SELECT"?"change":"input",change)
 }
 sync();
 on("resetInputs",()=>{
  if(!confirm(f("ورودی‌های این بخش از حافظهٔ تب پاک شوند؟ فایل‌های اصلی تغییری نمی‌کنند.","Clear this section’s inputs? Your original files will not change.")))return;
  workingInputs.delete(key);
  if(page===2)selectedCurve="";
  render()
 })
}
let skippedProfiles=[];
function periodNotice(){
 const info=data?.periods;
 if(!info||!info.unavailable?.length&&!info.selection_missing)return;
 const reasons=f(
  {folder:"پوشهٔ گزارش‌ها در دسترس نیست",path:"مسیر نامعتبر",unreadable:"خواندن فایل ممکن نیست",shape:"ساختار نامعتبر",channel:"شناسهٔ کانال متفاوت",source:"منبع نامعتبر",dates:"تاریخ نامعتبر",totals:"آمار کل نامعتبر",rows:"مشکل در ردیف‌های محتوا",daily:"ساختار روزانه نامعتبر",duplicate:"چند فایل برای یک بازه و منبع"},
  {folder:"Report folder unavailable",path:"Invalid path",unreadable:"Unreadable file",shape:"Invalid structure",channel:"Channel ID mismatch",source:"Unknown source",dates:"Invalid dates",totals:"Invalid totals",rows:"Invalid content rows",daily:"Invalid daily structure",duplicate:"Conflicting period keys"}
 );
 const current=info.selection_missing?f("بازهٔ انتخاب‌شده در دسترس نیست. ","Selected period unavailable. "):"";
 const caption=f(nf(info.available)+" گزارش قابل استفاده و "+nf(info.unavailable.length)+" مورد نیازمند بررسی",uiLocale.format("@1 usable reports · @2 need review",nf(info.available),nf(info.unavailable.length)));
 $("#profileNotice").insertAdjacentHTML("beforeend",`<details id="periodNotice" ${info.selection_missing||!info.available?"open":""}>
  <summary>${current}${caption}</summary>
  ${info.selection_missing&&data.report?`<p>${f("بازهٔ نمایش‌داده‌شده","Now showing")} <bdi>${esc(data.report.start)} → ${esc(data.report.end)} · ${esc(data.report.source.toUpperCase())}</bdi></p>`:""}
  ${info.unavailable.length?`<ul>${info.unavailable.map(o=>`<li><bdi dir="ltr">${esc(o.file)}</bdi> · ${esc(reasons[o.reason]||reasons.shape)}</li>`).join("")}</ul>
  <p>${f("این موارد از محاسبه کنار گذاشته شدند و فایل‌ها تغییر نکردند. پوشهٔ windows همین کانال را با یک نسخهٔ سالم مقایسه کن. بعد از مرور، صفحه را دوباره باز کن.","These files are excluded and unchanged. Check this channel’s windows folder against a known good copy, then reopen the dashboard.")}</p>`:""}
 </details>`)
}
function profileNotice(none=false){
 let el=$("#profileNotice");
 if(!el){el=document.createElement("section");el.id="profileNotice";$("#content").before(el)}
 el.replaceChildren();
 if(!skippedProfiles.length)return;
 const reasons={
  missing:f("فایل پروفایل موجود نیست","Profile file missing"),
  path:f("مسیر فایل با پوشهٔ محلی یکسان نیست","File outside profile directory"),
  unreadable:f("خواندن فایل ممکن نیست","File could not be read"),
  invalid:f("اطلاعات پروفایل ناقص یا نامعتبر است","Invalid or incomplete profile")
 };
 el.innerHTML=`<details ${none?"open":""}><summary>${f("کانال‌های محلی در دسترس نیستند","Unavailable local channels")} · ${num(skippedProfiles.length)}</summary>
 <ul>${skippedProfiles.map(x=>`<li><bdi dir="ltr">${esc(x.slug)}</bdi> · ${esc(reasons[x.reason]||reasons.invalid)}</li>`).join("")}</ul>
 <p>${f("فایل‌های این پوشه‌ها تغییر نکردند. پوشهٔ قبلی را نگه دار، فایل profile.json همان کانال را از نسخهٔ سالم بررسی کن و بعد صفحه را دوباره باز کن. برای کانال جدید شناسهٔ دیگری انتخاب کن.","These folders are unchanged. Keep each folder and check profile.json against a known good copy from the same channel, then reload. Use a different ID for a new channel.")}</p></details>`
}
function noProfiles(){
 $("#shNew")?.remove();
 uiLocale.apply();
 data={today:new Date().toISOString().slice(0,10)};
 $(".channelBar").hidden=true;
 menuUtilities();navigation.clear();
 $("#content").innerHTML=`<div id="view">${card(f("کانال قابل‌استفاده‌ای پیدا نشد","No accessible profiles"),
  note(f("اگر فقط می‌خواهی نوشتن را امتحان کنی، tools/optional/Start-Review.cmd را اجرا کن.","Use tools/optional/Start-Review.cmd to practice writing without saving a profile."))+
  '<div class="tags">'+button("relist",f("بررسی دوباره","Check again"),true)+button("newProfile",f("ساخت کانال با شناسهٔ تازه","Create with a new ID"))+'</div>')}</div>`;
 on("relist",()=>load());
 on("newProfile",()=>{settings(true);choices.mount();on("new",()=>{if(leaveSettings())noProfiles()})});
 profileNotice(true)
}
// Stage both reads. No channel, locale or report changes until the latest request succeeds.
let loadTicket=0,blockingLoad=0,counterTicket=0;
async function load(reset=false,options={}){
 const ticket=++loadTicket,owner=options.owner??slug,requested=options.window??win;
 const userRequest=!options.guard;
 const valid=()=>ticket===loadTicket&&(!options.guard||options.guard());
 if(userRequest){
  blockingLoad=ticket;
  ++counterTicket;
  $("#content").setAttribute("aria-busy","true")
 }
 try{
  const inventory=await call("list",{inventory:true},owner);
  if(!valid())return false;
  // Keep earlier local servers usable during a dashboard upgrade.
  const next=Array.isArray(inventory)?inventory:inventory.profiles;
  const listed=next.find(p=>p.slug===owner);
  if(!listed&&(data?.profile||options.owner)){
   skippedProfiles=inventory.unavailable||[];
   profileNotice(true);
   throw Error(f("کانال انتخابی در دسترس نیست. متن‌های ذخیره‌نشده را قبل از باز کردن دوباره نگه دار.","Selected channel unavailable. Keep unsaved work before reopening."))
  }
  if(!next.length){
   if(options.language)uiLocale.activate(options.language);
   lang=uiLocale.base;profiles=next;skippedProfiles=inventory.unavailable||[];noProfiles();return true
  }
  const firstView=!data?.profile&&!options.owner&&!options.guard;
  const preferReal=firstView&&next.length===2&&next.some(p=>p.slug==="demo");
  const target=preferReal?next.find(p=>p.slug!=="demo"):listed||next[0];
  const locale=options.language?(options.language.tag==="fa"?"fa":"en"):uiLocale.base;
  let period=requested;
  const read=(fallback=false)=>call("dashboard",{lang:locale,window:period,...(fallback?{allow_fallback:true}:{})},target.slug);
  let snapshot=await read(true);
  if(!valid())return false;
  const missing=snapshot.periods?.selection_missing;
  if(missing)period=snapshot.report?.key||"";
  const synced=snapshot.connection?.window;
  if(!period&&synced&&snapshot.connection.connected&&snapshot.report?.windows.includes(synced)){
   period=synced;
   if(snapshot.report.key!==period)snapshot=await read()
  }
  if(!valid())return false;
  if(snapshot.profile.slug!==target.slug||snapshot.profile.channel_id!==target.channel_id)
   throw Error(f("شناسهٔ کانال در این فاصله تغییر کرد. صفحه را دوباره باز کن.","Channel identity changed. Reopen this page."));
  if(options.home){selectedCurve="";page=0}
  if(missing||options.resetChart){fmt="all";chartKey="views"}
  profiles=next;skippedProfiles=inventory.unavailable||[];
  if(options.language)uiLocale.activate(options.language);
  // The report renderer echoes its output language. Keep the saved channel language for drafts.
  snapshot.profile.lang=target.lang;
  slug=target.slug;lang=locale;win=period;data=snapshot;
  if(options.read&&options.owner===slug&&page===11){
   productionDesk.jump={owner:slug,channel:data.profile.channel_id,tab:"ideas",key:options.read,
    read:true,goal:deskQuery.get("goal")||"",scope:deskQuery.get("scope")||"direct"}
  }
  if(options.resume?.owner===slug&&options.resume.channel===data.profile.channel_id&&page===11)productionDesk.jump=options.resume;
  $(".channelBar").hidden=false;
  render();
  if(firstView&&page===0&&!data.rehearsal&&deskMode==="main")
   window.firstDraft?.start(next,skippedProfiles);
  return true
 }catch(err){
  if(valid())throw err;
  return false
 }finally{
  if(blockingLoad===ticket){
   blockingLoad=0;
   $("#content").removeAttribute("aria-busy")
  }
 }
}
const tourProgress=new Map();
function rehearsalGuide(){
 const key=JSON.stringify([slug,data.profile.channel_id]);
 if(!tourProgress.has(key))tourProgress.set(key,{open:false,done:new Set(),current:null});
 const state=tourProgress.get(key);
 function syncGuide(info){
  if(info&&info.revision>=(state.revision||0)){
   state.done=new Set(info.done);state.revision=info.revision
  }
 }
 syncGuide(data.guide);
 const basic=data.blankRehearsal||slug==="demo"||!data.profile.channel_id;
 const baseSteps=basic?[
  ["write","board","pen",f("اولین متن","First draft"),f("موضوعی وارد کن و طرح اولیه را به ویرایشگر ببر. یک عنوان و چند خط روایت کافی است.","Enter a topic and bring an outline into the editor. Add a title and a few lines of narration.")],
  ["board","board","layers",f("ادامهٔ کار","Resume work"),f("بعد از ذخیرهٔ تمرینی، پروژه یا نوشتهٔ موقت را از صف باز کن.","After a practice save, reopen your project or working copy from the queue.")],
  ["agenda","week","calendar",f("تقویم تمرینی","Practice calendar"),f("برای یک پروژه زمان بگذار و جای آن را در هفته ببین. زمان‌ها فقط در این تمرین می‌مانند.","Assign a time to a project and inspect its place in the week. Times remain in this session.")]
 ]:[
  ["peers","ideas","trend",f("مقایسهٔ دو ایده","Compare ideas"),f("اولین جفت با بیشترین کانال‌های همتا را ببین. نمونه‌های مشترک را جدا بررسی کن.","Inspect the pair with the most matched channels. Check excluded uploads.")],
  ["recall","ideas","history",f("سابقهٔ کانال","Past uploads"),f("نمونه‌های مستقیم روز اول و اشاره‌های کوتاه را کنار هم ببین.","Check exact first-day examples and passing mentions.")],
  ["clip","board","cc",f("شورت از آرشیو","Transcript excerpt"),f("عبارتی را در متن خودت پیدا کن و مرزهای پیش‌نویس شورت را تنظیم کن.","Find a phrase in your captions and adjust the Short excerpt.")],
  ["write","board","pen",f("ساخت پروژه","Start a project"),f("یک موضوع را انتخاب کن. طرح اولیه را ببین و در صورت تمایل روی میز تمرین ذخیره کن.","Pick a topic, preview its outline and optionally save to the practice board.")],
  ["agenda","week","calendar",f("تقویم پروژه‌ها","Project calendar"),f("موعدهای تمرینی را بررسی کن. برای ساخت موعد اول پروژه‌ای را روی میز تمرین ذخیره کن.","Inspect practice times. To add a slot, save a rehearsal project first.")],
  ["results","review","pulse",f("ارزیابی ویدیو","Outcomes"),f("نتیجهٔ ویدیوهای هم‌سن را جدا برای هر قالب ببین و به علامت تقریبی دقت کن.","Compare same-age results within each format. Check for approximate observations.")],
  ["session","ledger","layers",f("نوبت‌های پایش","Monitor readings"),f("از آغاز این اجرا تغییرات را ببین. بین شمارندهٔ کل و ویدیوهای پیوسته جابه‌جا شو.","Inspect this session. Switch between channel counters and continuously observed videos.")]
 ];
 const supplemental=[
  ["totals","home","grid",f("آمار فعلی و دوره‌ای","Current and period totals"),f("ساعت ثبت و منبع شمارنده را با بازهٔ گزارش مقایسه کن. برای دیدن اختلاف دو دریافت روی مقایسه بزن.","Compare the reading time with the report dates. Preview changes between snapshots if available.")],
  ["retention","review","pulse",f("شروع و ماندگاری","Opening and retention"),f("اگر نمودار داری، به اولین سؤال برو و شروع را با متن ویدیو تمرین کن. ویدیوهای هم‌طول را جداگانه هم می‌توانی ببینی.","With a saved curve, inspect the first question and try the opening. Similar-length peers work separately.")],
  ["flows","review","users",f("جذب و ریزش","Gains and losses"),f("بیشترین جابه‌جایی را با بیشترین خالص مقایسه کن و به تعداد روزهای ثبت‌شده دقت کن.","Compare peak activity with peak net gains. Check how many days are present.")],
  ["sources","review","swap",f("تطبیق گزارش‌ها","Check saved reports"),f("اگر برای تاریخ یکسان دو منبع داری، یک شاخص را انتخاب کن و فقط ردیف‌های متفاوت را ببین.","For matching dates, select one metric and inspect only the rows that differ.")],
  ["audience","board","chat",f("درخواست‌های مخاطب","Viewer requests"),f("درخواست‌های مشخص را از درخواست ادامهٔ دوره جدا کن. یکی از دو قالب را در ویرایشگر باز کن.","Separate specific questions from course follow-ups. Open an outline in either format.")],
  ["accounting","ledger","layers",f("اختلاف بازدیدها","Counter differences"),f("جمع نمونه‌ها و شمارندهٔ کل را در ابتدا و انتهای این اجرا کنار هم ببین.","Compare sampled sums with the channel total at both ends of this session.")],
  ["matrix","ledger","grid",f("نقشهٔ تغییرات","Movement map"),f("یک نوبت را انتخاب کن و ببین تغییر آن از کدام ویدیوها آمده.","Inspect one interval and follow the contributing uploads.")],
  ["series","review","pulse",f("دو گروه انتشار","Release groups"),f("تعداد ویدیوهای هر گروه را عوض کن و ببین نتیجه چقدر پایدار است.","Change group size and check whether the direction holds.")],
  ["compareUploads","review","swap",f("دو ویدیوی هم‌سن","Same-age pair"),f("میانهٔ مشترک و بازهٔ آن را پس از حذف تک‌تک نمونه‌ها ببین.","Check how much the shared reference changes when one upload is left out.")],
  ["targets","review","clock",f("موعدهای سنجش","Measurement schedule"),f("ثبت‌های مورد انتظار سه روز آینده را با آمار قطعی اشتباه نگیر.","Inspect upcoming 72-hour checkpoints separately from recorded results.")]
 ];
 const paths={main:[f("مرور کلی","Overview"),baseSteps.map(row=>row[0])],
  writing:[f("تمرین تولید","Practice writing"),["audience","retention","clip","write","agenda"]],
  counts:[f("تحلیل آمار","Analyze results"),["accounting","matrix","compareUploads","series","targets"]],
  verify:[f("تطبیق اعداد","Check totals"),["totals","sources","flows","accounting"]]};
 if(!data.rehearsal){
  const help={
   write:f("طرح را پیش‌نمایش کن. ذخیره روی میز اصلی دائمی است.","Preview your outline. Saving here changes your real local board."),
   agenda:f("زمان‌های ثبت‌شدهٔ کانال را بررسی کن. تغییر زمان در تقویم اصلی ثبت می‌شود.","Review channel deadlines. Edits affect your local calendar."),
   board:f("نوشته‌های قبلی را در صف محلی ببین.","Find your saved drafts in the local queue.")};
  for(const row of baseSteps)if(help[row[0]]){
   row[4]=help[row[0]];if(row[0]==="agenda")row[3]=f("تقویم پروژه‌ها","Project calendar")
  }
 }
 const route=basic?"main":state.route||"main";
 const steps=paths[route][1].map(id=>[...baseSteps,...supplemental].find(row=>row[0]===id));
 const options=basic?"":`<div class="rvOptions" role="group" aria-label="${f("مسیر مرور","Review path")}">${Object.entries(paths).map(([k,[label,ids]])=>`<button id="rvPath-${k}" aria-pressed="${k===route}">${label} <small>${nf(ids.filter(id=>state.done.has(id)).length)} / ${nf(ids.length)}</small></button>`).join("")}</div>`;
 const host=document.createElement("details");host.id="rvGuide";host.open=state.open;
 host.innerHTML=`<summary>${basic?f("راهنمای شروع · ۳ گام","Getting started · 3 steps"):f("مرور قدم‌به‌قدم","Guided review")} <span role="status" id="rvDone"></span></summary>
 ${options}<div id="rvSteps">${steps.map(([id,tab,ic,label,hint],i)=>`<div class="rvStep" data-rv-stage="${id}">
   <label><input type="checkbox" aria-label="${esc(f("مرور شد ","Reviewed ")+label)}" ${state.done.has(id)?"checked":""}>
   <span><strong>${nf(i+1)} · ${esc(label)}</strong><small>${esc(hint)}</small></span></label>
   ${act("rvGo-"+id,ic,f("باز کن","Open"))}</div>`).join("")}</div>
  <div class="rvFoot"><small>${!data.rehearsal?f("علامت‌ها در همین برگه می‌مانند. ویرایش پروژه در میز اصلی ذخیره می‌شود.","Checkmarks last for this tab. Project edits affect your local board."):f("علامت‌ها در همین اجرای تمرینی می‌مانند و با توقف برنامه پاک می‌شوند.","Checkmarks last through reloads until this practice server stops.")}</small>${act("rvNext","next",f("اولین مورد باقی‌مانده","Next unchecked step"),"primary")}</div>`;
 $(".rvBar").append(host);
 host.ontoggle=()=>{if(host.isConnected)state.open=host.open};
 function tally(){
  const done=steps.filter(s=>state.done.has(s[0])).length;
  $("#rvDone").textContent=nf(done)+f(" از "," of ")+nf(steps.length);
  for(const [k,[,ids]] of Object.entries(paths)){
   const count=host.querySelector("#rvPath-"+k+" small");
   if(count)count.textContent=nf(ids.filter(id=>state.done.has(id)).length)+" / "+nf(ids.length)
  }
  for(const row of host.querySelectorAll(".rvStep")){
   const k=row.dataset.rvStage;row.classList.toggle("rvCurrent",k===state.current);
   row.classList.toggle("rvChecked",state.done.has(k));const input=row.querySelector("input");if(!input.disabled)input.checked=state.done.has(k)
  }
  $("#rvNext").hidden=done===steps.length
 }
 async function start(row){
  if(!row||!host.isConnected||(page===11&&!productionDesk.leave()))return;
  const [id,tab]=row;
  state.current=id;state.open=true;
  if(tab==="home"){
   page=0;
   if(await load())($("#currentPanel")||$("#periodPanel")||$("#view")).scrollIntoView({block:"start"});
   return
  }
  page=11;
  productionDesk.jump={owner:slug,channel:data.profile.channel_id,tab,tour:id};
  await load()
 }
 for(const row of steps){
  const [id]=row,button=$("#rvGo-"+id);
  button.setAttribute("aria-label",f("باز کن · ","Open · ")+row[3]);
  const check=button.closest(".rvStep").querySelector("input");
  check.onchange=async()=>{
   check.disabled=true;
   try{
    if(!data.rehearsal){if(check.checked)state.done.add(id);else state.done.delete(id);return}
    const updated=await call("review_guide",{step:id,done:check.checked,channel_id:data.profile.channel_id});
    syncGuide(updated)
   }catch(e){if(host.isConnected)error(e)}
   finally{check.disabled=false;if(host.isConnected)tally();else if(key===JSON.stringify([slug,data.profile?.channel_id]))state.sync?.()}
  };
  on(button.id,()=>start(row))
 }
 state.sync=()=>{if(host.isConnected)tally()};
 for(const k of Object.keys(paths))on("rvPath-"+k,()=>{
  state.route=k;state.open=true;host.remove();rehearsalGuide();
  $("#rvPath-"+k)?.focus({preventScroll:true})
 });
 on("rvNext",()=>start(steps.find(s=>!state.done.has(s[0]))));tally()
}
function deskLink(practice){
 const target=(practice?"/practice/":"/")+"#production?owner="+encodeURIComponent(slug);
 const label=practice?f("ورود به تمرین","Open practice"):f("باز کردن میز اصلی","Open main board");
 return `<a id="deskSwitch" target="_blank" rel="noopener" href="${esc(target)}">${icon("swap",16)}${label}${icon("next",14)}</a>`
}
function mainDeskBar(){
 const text=f("محیط اصلی","Main workspace");
 $("#content").insertAdjacentHTML("afterbegin",`<section class="rvBar mainDesk" aria-label="${text}">
  <div>${icon("shield",17)}<strong>${text}</strong><small>${f("ذخیره روی دستگاه · تمرین در برگهٔ جدا","Saved locally · Practice opens separately")}</small>${deskLink(true)}</div>
 </section>`);
 if(page===11)rehearsalGuide()
}
function rehearsalBar(){
 const text=data.blankRehearsal?f("آشنایی با میز تولید","Explore the production board"):f("تمرین با دادهٔ ذخیره‌شده","Rehearsal with saved data");
 $("#state").textContent=f("آفلاین · تمرین","Offline · rehearsal");
 storageStatus(true);
 document.title=f("تمرین","Rehearsal")+" · Ultimate Channel Agent";
 const nav=page===6?"radar":page===0?"overview":null;
 $("#content").insertAdjacentHTML("afterbegin",`<section class="rvBar" aria-label="${text}">
  <div>${icon("shield",19)}<strong>${text}</strong>${deskMode==="practice"&&!data.temporaryProfile?deskLink(false):""}</div>
  <p>${data.temporaryProfile?f("کانال محلی قابل‌استفاده‌ای پیدا نشد. این میز موقت است و با توقف برنامه پاک می‌شود. برای ساخت کانال دائمی بعداً Start.cmd را اجرا کن.","No available local profile. This practice board disappears when the server stops. Use Start.cmd later to create a permanent channel."):data.blankRehearsal?f("تمرین نوشتن و زمان‌بندی برای این پروفایل فعال است. برای مرور رقبا و پایش‌ها، کانالی با شناسهٔ یوتیوب و دادهٔ ذخیره‌شده را انتخاب کن. تمرین با توقف برنامه پاک می‌شود.","Practice writing and scheduling here. Choose a channel with a YouTube ID and saved data to explore peers and monitoring. Practice work disappears when the server stops."):f("این میز جداست. با توقف این اجرا، پروژه‌ها و ویرایش‌های تمرینی پاک می‌شوند. جست‌وجوی آنلاین و خروجی فایل غیرفعال است.","This board is separate. Stopping this server clears all practice edits. Online searches and file exports are off.")}</p>
  <div class="rvPath">${(data.blankRehearsal?[["board","layers",f("صف تمرینی","Practice board")],["week","calendar",f("تقویم","Calendar")]]:[["overview","grid",f("آمار کانال","Channel totals")],["radar","trend",f("روند موضوع‌ها","Topics")],["ideas","bulb",f("پیشنهادها","Ideas")],["board","layers",f("صف تمرینی","Practice board")],["ledger","pulse",f("پایش‌های ثبت‌شده","Readings")]]).map(([k,ic,name])=>act("rv-"+k,ic,name,k===nav?"primary":"")).join("")}</div></section>`);
 rehearsalGuide();
 for(const key of (data.blankRehearsal?["board","week"]:["overview","radar","ideas","board","ledger"]))on("rv-"+key,async()=>{
  if(page===11&&!productionDesk.leave())return;
  if(key==="radar")page=6;
  else if(key==="overview")page=0;
  else{page=11;productionDesk.jump={owner:slug,tab:key}}
  await load();window.scrollTo(0,0)
 })
}
function rehearsalTopics(){
 const panel=$("#view");
 const params={days:7,format:"all",market:"all",view:"topics",language:lang,topic:null,peer:null,focus:"all",pool:"all",find:"",name:""};
 const back=rivalsPage.returnTopic;
 rivalsPage.returnTopic=null;
 const destination=radarDestination();
 if(destination)params.audit=destination.audit;
 else if(back?.owner===slug&&back.channel===data.profile.channel_id)Object.assign(params,back,{fromProduction:true});
 return radarPage(panel,params,slug,false,{},{}).catch(error)
}
function render(){
 choices.close(false);
 document.documentElement.classList.toggle("rehearsal",!!data.rehearsal);
 document.documentElement.classList.toggle("rvBlank",!!data.blankRehearsal);
 if(data.blankRehearsal)page=11;
 if(data.rehearsal&&![0,6,11].includes(page))page=11;
 uiLocale.apply();
 $("#notice").textContent="";
 if(chartResize){chartResize.disconnect();chartResize=null}
 $("#channel").innerHTML=profiles.map(p=>'<option value="'+esc(p.slug)+'">'+esc(p.name)+'</option>').join("");
 $("#channel").value=slug;
 shell();profileNotice();periodNotice();
 $("#ucaSkip")?.remove();delete $("#content").dataset.ucaPage;
 $("#content").innerHTML=(slug==="demo"?'<div class="banner">'+f("این کانال نمونه است و آمارش ساختگی است. برای شروع، در «کانال و تنظیمات» گزینهٔ «افزودن کانال» را انتخاب کن.","Sample channel with simulated data. Choose Add channel in Channel settings to get started.")+'</div>':"")+'<div class="stack" id="view"></div><div class="stack" style="margin-top:16px" id="result"></div>';
 if(data.rehearsal)rehearsalBar();
 else if(deskMode==="main"&&[0,6,11].includes(page))mainDeskBar();
 if(!data.rehearsal&&data.assistant_v2)window.channelAssistant?.mount();
 if(deskMode==="practice")$("#stop").hidden=true;
 if(!data.build){
  $("#view").innerHTML=card("Ultimate Channel Agent 1.2",note(f("برای استفاده از نسخهٔ جدید سرور را با دکمهٔ خاموش کردن ببند و Start.cmd را اجرا کن.","Stop the old server and run Start.cmd to use version 1.2.")));return
 }
 [overview,studio,media,research,calendar,settings,data.rehearsal?rehearsalTopics:rivalsPage,()=>{
  if(typeof performancePage==="function"&&data.build!=="1.2.0")performancePage().catch(error);
  else $("#view").innerHTML=card("Ultimate Channel Agent 1.3",note(f("برای فعال‌شدن تحلیل ویدیو، سرور قبلی را با دکمهٔ خاموش‌کردن ببند و Start.cmd را اجرا کن.","Stop the old dashboard and run Start.cmd to enable video performance.")))
 },()=>todayDesk().catch(error),()=>dataCenter().catch(error),()=>growthDesk().catch(error),()=>productionDesk().catch(error)][page]();if(!data.rehearsal)mountYoutube();
 if(page===0&&!data.rehearsal)window.smartHome?.mount();
 if(page===0&&!data.rehearsal&&deskMode==="main")window.firstDraft?.mount();
 choices.mount()
}
function reviewBody(body){
 const lines=body.split(/\r?\n/), out=[];
 // Render only headings, paragraphs and pipe tables. Treat all report text as plain text.
 const cells=line=>line.replace(/^\||\|$/g,"").split(" | ").map(x=>esc(x.trim()));
 for(let i=0;i<lines.length;i++){
  const line=lines[i].trim();if(!line)continue;
  if(line.startsWith("# ")){out.push("<h2>"+esc(line.slice(2))+"</h2>");continue}
  if(line.startsWith("## ")){out.push("<h2>"+esc(line.slice(3))+"</h2>");continue}
  if(line.startsWith("### ")){out.push("<h3>"+esc(line.slice(4))+"</h3>");continue}
  if(line.includes(" | ")&&/^[-: |]+$/.test(lines[i+1]||"")){
   const heads=cells(line), rows=[];i++;
   while(lines[i+1]?.includes(" | "))rows.push(cells(lines[++i]));
   out.push(table(heads,rows));continue
  }
  out.push('<p dir="auto">'+esc(line)+'</p>')
 }
 return out.join("")
}
async function showReview(name){
 const ticket=++analysisTurn,slot=$("#result");
 const body=await call("read_report",{name});
 if(ticket!==analysisTurn||!slot.isConnected)return;
 slot.removeAttribute("aria-busy");
 $("#result").innerHTML='<div class="card review">'+button("backOverview",f("بازگشت به نمای کلی","Back to overview"))+reviewBody(body)+'</div>';
 on("backOverview",()=>{$("#result").innerHTML="";$("#view").scrollIntoView({block:"start"})});
 $("#result").scrollIntoView({block:"start"})
}
function reports(){
 const list=data.reports.map((name,i)=>'<button id="rep'+i+'"><bdi>'+esc(name)+'</bdi></button>').join("");
 return '<div class="tags">'+button("audit",f("بررسی کانال","Channel audit"))+list+'</div>'
}
function attachReports(){
 data.reports.forEach((name,i)=>{
  if(name===data.report?.analysis_file||name.startsWith("Analysis-"))on("rep"+i,()=>showReview(name));
  else localResult("rep"+i,async(result,current,read)=>result(card(esc(name),pre(await read("read_report",{name})))))
 });
 localResult("audit",async(result,current,read)=>{const r=await read("audit");result(card(f("اولویت پیشنهادی","Recommended priority"),'<p>'+esc(r.priority)+'</p>'+note(r.limits)+
   r.similar.map(v=>note(v.join(" ≈ "))).join("")+r.title_reviews.map(v=>note(v.item+" · "+v.issues.join(" / "))).join("")))})
}
function dailyCard(d){
 if(!d)return "";
 const e=d.evidence;
 const why=e?f("ارتباط موضوعی با ","Related to ")+e[0]+" · "+format(e[1])+" · "+e[3]+(e[2]==="per1k"?f(" جذب در هزار بازدید"," subscribers per 1k"):"×"):
 f("برگزیده از فهرست موضوعات کانال. داده‌ای برای ارزیابی محبوبیت آن در دست نیست.","Selected from your topic list. No popularity signal available.");
 return card(f("ایدهٔ امروز","Today's idea"),'<div class="row"><strong>'+esc(d.topic)+'</strong>'+button("useDaily",f("ساخت پیش‌نویس","Start drafting"))+'</div>'+note(why)+(d.unverified_age?note(f("سن نمونه‌ها قابل تأیید نیست.","Sample ages could not be verified.")):""))
}
function attachDaily(d){
 on("useDaily",()=>{startDraft(d.topic)})
}
// Load the local typefaces without an external font service or a new server route.
for(const face of $$("template[data-vazir]")){
 const bytes=Uint8Array.from(atob(face.content.textContent),c=>c.charCodeAt(0));
 const font=new FontFace("Vazirmatn",bytes,{weight:face.dataset.vazir,style:"normal",display:"swap"});
 document.fonts.add(font);
 face.remove();
}
const icons={
 performance:'M3 19.5h18 M5.5 15.5v-4 M12 15.5V4 M18.5 15.5V8',
 growth:'M3 16l6-6 4 4 8-9M14.5 5H21v6.5M3 20h18',
 peers:'M19.5 8A9 9 0 1 1 16 4M16.8 11a5 5 0 1 1-4-4M12 12l8.6-8.6',
 panel:'M5 3.5h14A2.5 2.5 0 0 1 21.5 6v12a2.5 2.5 0 0 1-2.5 2.5H5A2.5 2.5 0 0 1 2.5 18V6A2.5 2.5 0 0 1 5 3.5z M15 4v16 M8 9l3 3-3 3',
 home:'M3.3 9.4 11 3a1.6 1.6 0 0 1 2 0l7.7 6.4a1.5 1.5 0 0 1 .5 1.1v8.4a2 2 0 0 1-2 2h-4.8V15a2.4 2.4 0 0 0-4.8 0v5.9H4.8a2 2 0 0 1-2-2v-8.4a1.5 1.5 0 0 1 .5-1.1z',
 studio:'M4 10h16a1 1 0 0 1 1 1v7.5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V11a1 1 0 0 1 1-1zM3 10 2.4 6.8A1.7 1.7 0 0 1 3.8 5L18 2.7a1.7 1.7 0 0 1 2 1.4l.5 2.9L3 10M8 4.4l3.3 4.3M14 3.4l3.4 4.1M10.5 13.2l3.5 2.1-3.5 2.1z',
 radar:'M20 8a9 9 0 1 1-4-4M16.8 11a5 5 0 1 1-4-4M12 12l9-9M13.2 12a1.2 1.2 0 1 1-2.4 0 1.2 1.2 0 0 1 2.4 0',
 database:'M20 6c0 1.8-3.6 3.2-8 3.2S4 7.8 4 6s3.6-3.2 8-3.2S20 4.2 20 6zM4 6v12c0 1.8 3.6 3.2 8 3.2s8-1.4 8-3.2V6M4 12c0 1.8 3.6 3.2 8 3.2s8-1.4 8-3.2',
 more:'M3 5a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z M14 5a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-3a2 2 0 0 1-2-2z M3 16a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z M14 17.5h7M17.5 14v7',
 bell:'M4 17h16l-2-3V9a6 6 0 0 0-12 0v5l-2 3M10 20a2 2 0 0 0 4 0M12 2v1',
 tune:'M3 7h3m4 0h11M3 17h11m4 0h3M10 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M18 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 layers:'M2 7l10-5 10 5-10 5L2 7M2 12l10 5 10-5M2 17l10 5 10-5',
 network:'M9 5a3 3 0 1 1 6 0 3 3 0 0 1-6 0M2 18a3 3 0 1 1 6 0 3 3 0 0 1-6 0M16 18a3 3 0 1 1 6 0 3 3 0 0 1-6 0M12 8v4M5 15v-3h14v3',
 history:'M3 11a9 9 0 1 1 2.6 7.4 M3 5v6h6 M12 7v5l3 2',
 bulb:'M8.6 17c0-3.5-3.6-4.1-3.6-9a7 7 0 0 1 14 0c0 4.9-3.6 5.5-3.6 9z M9 20h6 M11 22h2 M12 17v-6l-2-2m2 2 2-2',
 compass:'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0 M16.2 7.8l-2.6 5.8-5.8 2.6 2.6-5.8z',
 next:'M9 5l7 7-7 7',
 switchType:'M4 8h16l-4-4M20 16H4l4 4',
 trash:'M3 6h18M9 6V3h6v3m-10 0 1.3 14c.05.6.6 1 1.2 1h9c.6 0 1.15-.4 1.2-1L19 6M10 10v7m4-7v7',
 external:'M13 4h7v7M20 4l-10 10M9 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
 sort:'M8 20V4L4 8M16 4v16l4-4',
 plus:'M4 12h16M12 4v16',
 sun:'M16.5 12a4.5 4.5 0 1 1-9 0 4.5 4.5 0 1 1 9 0 M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42',
 moon:'M20.9 13.35A9 9 0 1 1 10.65 3.1a7 7 0 0 0 10.25 10.25z',
 search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0 M16 16l5 5',
 tick:'M4.5 12.5l5 5L20 6.5',
 x:'M6 6l12 12M6 18L18 6',
 grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 pen:'M4 20l4.6-.9L20 7.7a2.6 2.6 0 0 0-3.7-3.7L4.9 15.4 4 20z M14 6.3l3.7 3.7 M4 4v5 M1.5 6.5h5 M17 15v6 M14 18h6',
 cc:'M5 4h14a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3z M6 12h2 M12 12h6 M6 16h7 M16 16h2',
 chat:'M21 11a8.8 8.8 0 0 1-9 9 10 10 0 0 1-4.1-.9L3 21l1.5-5A9 9 0 1 1 21 11 M8 10h8 M8 14h4',
 calendar:'M6 5h12a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3z M7 3v4 M17 3v4 M3 10h18 M7 14h.1 M12 14h.1 M17 14h.1 M7 17h.1 M12 17h.1',
 channel:'M3 20V4 M3 20h18 M8 16v-5 M13 16V4 M18 16V8',
 sliders:'M3 7h3 M10 7h11 M3 17h11 M18 17h3 M10 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M18 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 down:'M6 9l6 6 6-6',
 power:'M12 3v9 M6.2 5.8a9 9 0 1 0 11.6 0',
 world:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M2 12h20 M12 2c-5.8 5-5.8 15 0 20 5.8-5 5.8-15 0-20',
 shield:'M12 2l8.4 3.3v6C20.4 17 16 20 12 22c-4-2-8.4-5-8.4-10.7v-6z M8.7 11.8l2.2 2.3 4.7-4.8',
 swap:'M3 7h17l-4-4 M21 17H4l4 4',
 refresh:'M21 5v6h-6 M3 19v-6h6 M4.3 8a8.7 8.7 0 0 1 14.3-2.2L21 11 M3 13l2.4 5.2A8.7 8.7 0 0 0 20 16',
 pulse:'M2 12h5l3-9 4.5 18 2.8-9H22',
 users:'M14 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M2.5 20v-1.5c0-2.7 2.3-4.5 5-4.5h5c2.7 0 5 1.8 5 4.5V20 M17 4.4a4 4 0 0 1 0 7.2 M21.5 20v-1.5a4.3 4.3 0 0 0-3-4.1',
 eye:'M1.8 12s3.7-7.5 10.2-7.5S22.2 12 22.2 12 18.5 19.5 12 19.5 1.8 12 1.8 12z M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
 play:'M6 4.5h12a4 4 0 0 1 4 4v7a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4v-7a4 4 0 0 1 4-4z M10 9l5 3-5 3z',
 clock:'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0 M12 6.5v6l4 2.2',
 download:'M12 3v12 M7 10l5 5 5-5 M4 15v3a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-3',
 spark:'M10 3c1.6 6.3 2.8 7.5 9 9-6.2 1.5-7.4 2.7-9 9-1.5-6.3-2.7-7.5-9-9 6.3-1.5 7.5-2.7 9-9z M19 2v5 M16.5 4.5h5 M20 17v4 M18 19h4',
 pie:'M10 3a9 9 0 1 0 11 11H10z M14 2v8h8a9 9 0 0 0-8-8z',
 trend:'M3 17l6-6 4 4 8-9 M14 6h7v7',
 thumbs:'M7 10H3v11h4zm0 0 4-7c.5-1 3-.8 3 2l-.5 4H19a2 2 0 0 1 2 2.4l-1.5 7.4A3 3 0 0 1 16.6 21H7',
 info:'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0 M12 11v5 M12 7.5v.1'
};
function icon(k,size=19,tone=""){
 const shade=tone?'<path class="iconTone" fill="currentColor" stroke="none" d="'+tone+'"/>':"";
 return '<svg aria-hidden="true" class="i" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+shade+'<path d="'+icons[k]+'"/></svg>'
}
const act=(id,k,label,cls="")=>'<button type="button" class="act '+cls+'" id="'+id+'" title="'+esc(label)+'" aria-label="'+esc(label)+'">'+icon(k,18)+'<span>'+esc(label)+'</span></button>';
// The server remembers appearance across launches, including a change of port.
const rootPage=document.documentElement;
const hasMediaCache=["dark","light"].includes(rootPage.dataset.theme);
const themeKey="ultimate-channel-agent.theme";
if(!hasMediaCache){
 rootPage.dataset.theme="dark";
 try{if((localStorage.getItem(themeKey)??localStorage.getItem("pya.theme"))==="light")rootPage.dataset.theme="light"}catch{}
}
function setTheme(theme){
 rootPage.dataset.theme=theme;
 const light=theme==="light",btn=$("#theme");
 btn.title=light?f("تغییر به حالت تاریک","Switch to dark mode"):f("تغییر به حالت روشن","Switch to light mode");
 btn.setAttribute("aria-label",btn.title);
 btn.innerHTML=icon(light?"moon":"sun",19)
}
$("#theme").onclick=async()=>{
 const theme=rootPage.dataset.theme==="light"?"dark":"light";
 setTheme(theme);
 if(!data||data.rehearsal)return;
 try{localStorage.setItem(themeKey,theme)}catch{}
 if(hasMediaCache){
  try{await call("appearance",{theme})}
  catch{toast(f("تغییر ظاهر برای اجرای بعدی ذخیره نشد.","Could not save this theme for the next launch."))}
 }
};
window.addEventListener("storage",e=>{
 if(e.key===themeKey&&["dark","light"].includes(e.newValue))setTheme(e.newValue)
});
// A tab opened before this update still has the previous Python server.
// It can read the local images in the browser until the next normal launch.
// No selected file is posted to the app or any remote destination.
const localCovers=new Map();
function coverKey(id){return "ultimate-channel-agent.cover."+data.profile.channel_id+"."+id}
function tabCover(id){
 const key=coverKey(id);
 let src=localCovers.get(key);
 if(!src)try{src=sessionStorage.getItem(key)??sessionStorage.getItem("pya.cover."+data.profile.channel_id+"."+id)}catch{}
 return /^data:image\/(?:avif|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/.test(src||"")?src:""
}
function attachLocalCovers(){
 const field=$("#coverFiles");
 if(!field)return;
 const ids=Array.from($("#ytVideo").options,opt=>opt.value);
 const missing=()=>ids.some(id=>!tabCover(id));
 if(!missing()){field.parentElement.remove();return}
 const cid=data.profile.channel_id;
 field.onchange=async()=>{
  const files=Array.from(field.files);
  field.value="";
  function videoId(name){
   if(/^[a-f0-9]{22}\.img$/.test(name))return name.slice(0,22).replace(/../g,pair=>String.fromCharCode(parseInt(pair,16)));
   return name.replace(/\.(jpe?g|avif|webp)$/i,"")
  }
  for(const file of files){
   const id=videoId(file.name);
   if(!/^[A-Za-z0-9_-]{11}$/.test(id)||file.size>384*1024)continue;
   const bytes=new Uint8Array(await file.arrayBuffer());
   const tag=String.fromCharCode(...bytes.slice(0,12));
   const type=tag.slice(4)==="ftypavif"?"avif":tag.endsWith("WEBP")?"webp":bytes[0]===255&&bytes[1]===216?"jpeg":"";
   if(!type||!field.isConnected||data.profile.channel_id!==cid)continue;
   let buffer="";
   for(let start=0;start<bytes.length;start+=8192)buffer+=String.fromCharCode(...bytes.subarray(start,start+8192));
   const src="data:image/"+type+";base64,"+btoa(buffer);
   localCovers.set(coverKey(id),src);
   try{sessionStorage.setItem(coverKey(id),src)}catch{}
  }
  if(!field.isConnected)return;
  const current=$("#pick-ytVideo");
  delete current.dataset.video;
  choices.mount();
  if(!missing())field.parentElement.remove()
 }
}
function videoThumbnail(id,format){
 const portrait=format==="short";
 const src=hasMediaCache?"/thumb/"+encodeURIComponent(slug)+"/"+id:tabCover(id);
 return '<span class="videoThumb'+(portrait?" portrait":"")+'" aria-hidden="true">'+icon("play",19)+
  (src?'<img alt="" draggable="false" loading="lazy" decoding="async" src="'+esc(src)+'">':"")+'</span>'
}
// Keep a stable play symbol if the image is missing, offline or still being cached.
document.addEventListener("load",e=>{
 const img=e.target;
 if(!img.matches?.(".videoThumb img"))return;
 const frame=img.parentElement;
 frame.classList.add("ready");
 if(frame.classList.contains("portrait"))frame.style.setProperty("--backdrop",'url("'+img.getAttribute("src")+'")')
},true);
document.addEventListener("error",e=>{
 if(e.target.matches?.(".videoThumb img"))e.target.remove()
},true);
async function navigateDesk({i,tab=null,task="",itemId=""}){
 if(!leaveSettings())return;
 if(page===11&&!productionDesk.leave())return;
 if(page===8&&todayDesk.canLeave&&!todayDesk.canLeave())return;
 if(page===1)await flushDraft();
 const monitor=page===6;
 if(i===11&&tab)productionDesk.jump={owner:slug,channel:data.profile.channel_id,tab,tour:task,itemId};
 if(i===9&&tab)dataCenter.next={owner:slug,tab};
 if(i===6&&tab)rivalsPage.finder={owner:slug,channel:data.profile.channel_id,view:tab,audit:task};
 page=i;
 if(monitor)await load();else render();
 window.scrollTo(0,0)
}
function radarDestination(){
 const chosen=rivalsPage.finder;
 rivalsPage.finder=null;
 return chosen?.owner===slug&&chosen.channel===data.profile.channel_id?chosen:null
}
// Use a single set of route buttons; resizing never rebuilds an open editor.
const navigation=(()=>{
 const rail=$("#rail"),nav=$("#sections"),toggle=$("#railToggle"),sheet=$("#morePanel"),
       extra=$("#moreList"),tip=$("#railTip"),mobile=matchMedia("(max-width:900px)");
 const keys=["home","pen","cc","chat","calendar","sliders","peers","performance","bulb","database","growth","studio"];
 // The secondary shape stays inside its outline at small sizes.
 const tones={
  home:icons.home,pen:icons.pen,cc:"M3 5h18v5H3z",chat:icons.chat,
  calendar:"M3 6h18v4H3zM6 13h8v5H6z",sliders:"M3 5h18v4H3zM3 15h18v4H3z",
  peers:"M12 12V3a9 9 0 1 0 9 9z",performance:"M3.3 10H8v8H3.3zM9.6 3h4.8v15H9.6zM16 7h4.7v11H16z",
  bulb:"M8.6 17c0-3.5-3.6-4.1-3.6-9a7 7 0 0 1 14 0c0 4.9-3.6 5.5-3.6 9z",database:"M20 6c0 1.8-3.6 3.2-8 3.2S4 7.8 4 6s3.6-3.2 8-3.2S20 4.2 20 6zM4 13q8 5 16 0v5q-8 6-16 0z",
  growth:"M3 16l6-6 4 4 8-9v15H3z",studio:"M3 10h18v9H3z",more:icons.more
 };
 const mark=$("#ultimateMark");
 if(mark)$("link[rel=icon]").href="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(mark.outerHTML);
 let names,items,compact=false;
 const layoutKey="uca.rail.compact";
 try{compact=localStorage.getItem(layoutKey)==="1"}catch{}
 const hideTip=()=>{tip.hidden=true};
 const close=()=>{if(sheet.open)sheet.close();$("#navMore")?.setAttribute("aria-expanded","false")};
 function section(caption,ids,where,shortcuts=false){
  const group=document.createElement("div");
  group.className=shortcuts?"routeGroup shortcuts":"routeGroup";group.setAttribute("role","group");group.setAttribute("aria-label",caption);
  if(!shortcuts&&ids.length>1){
   const label=document.createElement("div");
   label.className="routeTitle";label.textContent=caption;label.setAttribute("aria-hidden","true");group.append(label)
  }
  for(const id of ids)group.append(items[id]);
  where.append(group)
 }
 function reveal(){
  if(mobile.matches)return;
  const current=nav.querySelector(".active");
  if(current&&nav.scrollHeight>nav.clientHeight){
   const a=current.getBoundingClientRect(),b=nav.getBoundingClientRect();
   if(a.top<b.top)nav.scrollTop-=b.top-a.top+6;
   if(a.bottom>b.bottom)nav.scrollTop+=a.bottom-b.bottom+6
  }
 }
 function sizeRail(){
  const narrow=!mobile.matches&&compact;
  rootPage.classList.toggle("compactRail",narrow);
  toggle.hidden=mobile.matches;
  toggle.setAttribute("aria-expanded",String(!narrow));
  toggle.setAttribute("aria-label",narrow?f("باز کردن منو","Expand sidebar"):f("جمع کردن منو","Collapse sidebar"));
  toggle.title=toggle.getAttribute("aria-label");
  toggle.innerHTML=icon("panel",18);
  hideTip();requestAnimationFrame(reveal)
 }
 function layout(){
  if(!names)return;
  const small=mobile.matches;
  close();
  const search=$("#quickOpen");
  if(small)$("#syncSpot").before(search);
  else $("#railSearch").append(search);
  const old=nav.scrollTop;
  for(const [i,el] of items.entries()){
   const full=names[i],short=el.querySelector(".smallNav").textContent;
   el.querySelector(".fullNav").textContent=full;
   el.setAttribute("aria-label",small&&!full.startsWith(short)?short+" · "+full:full)
  }
  nav.replaceChildren();extra.replaceChildren();
  nav.setAttribute("aria-label",f("بخش‌های برنامه","Main navigation"));
  const smart=window.smartHome&&data.assistant_v2&&!data.rehearsal;
  const quick=smart?[0,11,7]:[0,8,11,7];
  const sections=where=>{
   if(smart){
    section(f("تولید محتوا","Create"),[8,1,2,4],where);
    section(f("تحلیل و رشد","Analytics & growth"),[10,6,3],where);
    section(f("مدیریت","Manage"),[9,5],where);return
   }
   section(f("تولید محتوا","Create"),[1,2,3,4],where);
   section(f("کانال و رشد","Channel & growth"),[10,6,9,5],where)
  };
  const rehearsal=data.blankRehearsal?[11]:[0,11,6];
  if(small){
   for(const i of data.rehearsal?rehearsal:quick)nav.append(items[i]);
   if(smart)nav.append(smartHome.assistantLink());
   if(!data.rehearsal){
    const more=document.createElement("button"),selected=!quick.includes(page);
    more.id="navMore";more.type="button";more.className="route"+(selected?" active":"");
    more.setAttribute("aria-haspopup","dialog");more.setAttribute("aria-controls","morePanel");
    more.setAttribute("aria-expanded","false");
    const text=f("بیشتر","More");
    more.setAttribute("aria-label",text+(selected?" · "+names[page]:""));
    more.innerHTML=icon("more",21,tones.more)+`<span class="smallNav">${text}</span>`;
    nav.append(more);
    $("#moreTitle").textContent=f("بخش‌های بیشتر","More tools");
    $("#moreClose").setAttribute("aria-label",f("بستن منو","Close menu"));
    $("#moreClose").innerHTML=icon("x",20);
    sections(extra);
    more.onclick=()=>{
     choices.close(false);more.setAttribute("aria-expanded","true");
     sheet.showModal();sheet.scrollTop=0;extra.scrollTop=0
    }
   }
   nav.style.setProperty("--slots",nav.children.length)
  }else if(data.rehearsal){
   section(f("محیط تمرینی","Practice"),rehearsal,nav,true)
  }else{
   if(smart)smartHome.rail(nav,items,section);
   else{
    section(f("میان‌برها","Shortcuts"),quick,nav,true);
    sections(nav)
   }
  }
  nav.scrollTop=old;
  sizeRail()
 }
 function mount(labels){
  names=labels;
  const short=f(["خانه","محتوا","زیرنویس","تحقیق","تقویم","کانال","رقبا","تحلیل","امروز","داده","رشد","تولید"],
    ["Home","Studio","Captions","Research","Calendar","Channel","Peers","Insights","Today","Data","Growth","Create"]);
  items=labels.map((v,i)=>{
   const el=document.createElement("button");
   el.type="button";el.id="nav"+i;el.className="route";el.setAttribute("aria-label",v);
   if(i===page){el.classList.add("active");el.setAttribute("aria-current","page")}
   el.innerHTML=icon(keys[i],22,tones[keys[i]])+`<span class="fullNav">${esc(v)}</span><span class="smallNav">${esc(short[i])}</span>`;
   el.onclick=async()=>{
    if(el.disabled)return;
    const keyboard=el.matches(":focus-visible");
    hideTip();close();el.disabled=true;$("#notice").textContent="";
    try{
     await navigateDesk({i});
     if(keyboard&&page===i){
      const active=nav.querySelector(".active");
      active?.focus({preventScroll:true})
     }
    }catch(e){error(e)}finally{el.disabled=false}
   };
   return el
  });
  layout()
 }
 toggle.onclick=()=>{
  compact=!compact;
  if(!data?.rehearsal)try{localStorage.setItem(layoutKey,compact?"1":"0")}catch{}
  sizeRail()
 };
 function showTip(e){
  const el=e.target.closest("button");
  if(!el||el===toggle||(!rootPage.classList.contains("compactRail")&&!el.closest(".shExtras")))return;
  const label=el.getAttribute("aria-label")||el.title;
  if(!label)return;
  tip.textContent=label;tip.hidden=false;
  const pos=el.getBoundingClientRect();
  tip.style.top=Math.max(6,Math.min(innerHeight-tip.offsetHeight-6,pos.top+(pos.height-tip.offsetHeight)/2))+"px";
  tip.style.insetInlineStart=rail.offsetWidth+9+"px"
 }
 rail.addEventListener("pointerover",showTip);
 rail.addEventListener("focusin",showTip);
 rail.addEventListener("pointerout",hideTip);
 rail.addEventListener("focusout",hideTip);
 rail.addEventListener("keydown",e=>{if(e.key==="Escape")hideTip()});
 nav.addEventListener("scroll",hideTip);
 mobile.addEventListener("change",layout);
 $("#moreClose").onclick=close;
 sheet.addEventListener("cancel",e=>{e.preventDefault();close()});
 sheet.addEventListener("close",()=>{if(!sheet.open)$("#navMore")?.setAttribute("aria-expanded","false")});
 sheet.addEventListener("click",e=>{
  if(e.target!==sheet)return;
  const b=sheet.getBoundingClientRect();
  if(e.clientY<b.top||e.clientY>b.bottom||e.clientX<b.left||e.clientX>b.right)close()
 });
 function clear(){
  close();hideTip();names=items=null;
  rootPage.classList.remove("compactRail");
  toggle.hidden=true;nav.replaceChildren();extra.replaceChildren();
  $("#storage").replaceChildren();$("#syncSpot").before($("#quickOpen"))
 }
 return {mount,clear}
})();
function storageStatus(temporary){
 const label=temporary?f("حافظهٔ موقت","In memory"):f("ذخیره‌سازی محلی","Local storage");
 const where=temporary?f("تا پایان تمرین","Until practice ends"):f("روی همین دستگاه","On this device");
 const status=$("#storage");
 status.title=label+" · "+where+" · "+data.build;
 status.setAttribute("role","note");status.setAttribute("aria-label",status.title);
 status.innerHTML=icon("shield",21,icons.shield)+'<div>'+label+'<small>'+where+'</small></div><bdi dir="ltr">'+esc(data.build)+'</bdi>'
}
function menuUtilities(){
 setTheme(rootPage.dataset.theme);
 const localized=uiLocale.label+" · "+uiLocale.name;
 $("#lang").setAttribute("aria-haspopup","dialog");
 $("#lang").innerHTML=icon("world",17)+"<span>"+esc(uiLocale.name)+"</span>";
 $("#lang").setAttribute("aria-label",localized);
 $("#lang").title=localized;
 $("#stop").title=f("توقف برنامه","Stop server");
 $("#stop").setAttribute("aria-label",$("#stop").title);
 $("#stop").innerHTML=icon("power",19)
}
function shell(){
 $("#shNew")?.remove();
 menuUtilities();
 const p=data.profile, title=p.name;
 $("#avatar").textContent=(title.match(/[A-Z]/g)?.slice(0,2).join("")||Array.from(title)[0]||"").toUpperCase();
 $("#channel").setAttribute("aria-label",f("انتخاب کانال","Choose channel"));
 storageStatus(false);
 $("#state").textContent=data.connection?.connected?f("متصل به یوتیوب","YouTube connected"):slug==="demo"?f("کانال آزمایشی","Demo channel"):f("حالت محلی","Local mode");
 $("#state").className=data.connection?.connected?"connected":"";
 if(data.connection?.connected)$("#state").innerHTML+='<span class="readonly">'+f("فقط خواندنی","Read only")+'</span>';
 $("#syncSpot").replaceChildren();
 const nav=finder.pageTitles();
 finder.mount(nav);
 navigation.mount(nav);
}
const nf=(value,n=2)=>Number(value).toLocaleString(uiLocale.numberLocale,{maximumFractionDigits:n});
const dateLocale=()=>uiLocale.dateLocale;
// Observation timestamps and freshness follow the device. Slots follow the channel calendar.
const displayZone=()=>Intl.DateTimeFormat().resolvedOptions().timeZone||"UTC";
const stampLocal=s=>s?new Date(s).toLocaleString(dateLocale(),{timeZone:displayZone(),day:"numeric",month:"long",year:"numeric",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}):"—";
const dayNumber=d=>Date.parse(d+"T00:00:00Z")/86400000;
function localDay(t=new Date()){return dayNumber(t.toLocaleDateString("sv-SE",{timeZone:displayZone()}))}
function dayLabel(d,year=false,month=true){
 return new Date(d+"T00:00:00Z").toLocaleDateString(dateLocale(),{timeZone:"UTC",day:"numeric",month:month?"long":undefined,year:year?"numeric":undefined})
}
const signed=v=>v==null?"—":'<bdi dir="ltr">'+(v>0?"+":"")+nf(v)+'</bdi>';
function intervalTitle(w){
 const [a,b,t]=w.split("_");
 const suffix=({api:" · API",studio:" · Studio",csv:" · CSV",demo:"",legacy:" · API (legacy)"})[t||data.report?.sources?.[w]]||"";
 if(lang==="en"){
  if(uiLocale.tag!=="en"&&Intl.DateTimeFormat.prototype.formatRange){
   const range=new Intl.DateTimeFormat(dateLocale(),{timeZone:"UTC",day:"numeric",month:"short",year:"numeric"});
   return range.formatRange(new Date(a+"T00:00:00Z"),new Date(b+"T00:00:00Z"))+suffix
  }
  const short=d=>new Date(d+"T00:00:00Z").toLocaleDateString(dateLocale(),{timeZone:"UTC",day:"numeric",month:"short"});
  return short(a)+(a.slice(0,4)!==b.slice(0,4)?" "+a.slice(0,4):"")+" – "+short(b)+" "+b.slice(0,4)+suffix
 }
 return dayLabel(a,a.slice(0,4)!==b.slice(0,4),a.slice(0,7)!==b.slice(0,7))+f(" تا "," – ")+dayLabel(b,true)+suffix
}
function ageText(end,live){
 const d=localDay()-dayNumber(end);
 if(d<0)return f("بازهٔ آینده","Future period");
 if(d===0)return f("تا امروز","Through today");
 if(!live&&lang!=="fa")return new Intl.RelativeTimeFormat(uiLocale.numberLocale).format(-d,"day");
 return live?nf(d)+f(" روز تأخیر",d===1?" day behind":" days behind"):nf(d)+f(" روز فاصله تا امروز",d===1?" day ago":" days ago")
}
function dateBadge(end,live){
 return '<span class="lag" data-through="'+esc(end)+'" data-rolling="'+Number(live)+'" title="'+f("فاصلهٔ تقویمی تا امروز به وقت ","Calendar days to today in ")+esc(displayZone())+'">'+icon("clock",15)+'<span>'+ageText(end,live)+'</span></span>'
}
function updateAges(){
 reportStamp();
 for(const el of $$("[data-since]"))el.textContent=relativeAge(el.dataset.since);
 for(const el of $$("[data-through]"))el.querySelector("span").textContent=ageText(el.dataset.through,el.dataset.rolling==="1");
}
setInterval(updateAges,60000);
document.addEventListener("visibilitychange",updateAges);
function fetched(t){
 if(!t)return "";
 const zone=displayZone();
 return '<time datetime="'+esc(t)+'" title="'+esc(zone)+'">'+esc(stampLocal(t))+" · "+esc(zone)+'</time>'
}
// Decorative contours have no axes or implied historical observations.
function contour(n){
 let lines="";
 for(let i=0;i<33;i++){
  const t=i/32;
  const paths=[
   "M-15 "+(55+85*t)+" C52 "+(-34+145*t)+" 60 "+(161-44*t)+" 132 "+(87-21*t)+" S205 "+(28+88*t)+" 252 "+(72+72*t),
   "M-20 "+(104+50*t)+" C38 "+(100-79*t)+" 52 "+(22+42*t)+" 105 "+(58+34*t)+" S200 "+(155-160*t)+" 242 "+(50-15*t),
   "M-12 "+(22+83*t)+" C47 "+(111+74*t)+" 83 "+(-33+115*t)+" 126 "+(42+31*t)+" S193 "+(162-145*t)+" 248 "+(54-32*t)
  ];
  lines+='<path d="'+paths[n]+'" opacity="'+(.83-.55*t)+'"/>'
 }
 return '<svg class="contour" aria-hidden="true" viewBox="0 0 240 144" preserveAspectRatio="none" fill="none" stroke="currentColor" stroke-width="1">'+lines+'</svg>'
}
function readContext(){
 const model=data,view=$("#view"),ticket=++counterTicket,owner=slug,cid=model.profile.channel_id;
 return {owner,valid:latest=>ticket===counterTicket&&!syncBusy&&!blockingLoad&&page===0&&view?.isConnected&&
   slug===owner&&data===model&&data.profile.channel_id===cid&&(!latest?.channel_id||latest.channel_id===cid)}
}
function applyReading(latest,manual=false){
 const panel=$("#currentPanel"),status=$("#counterReadStatus"),c=data.rehearsal?data.review_totals:data.connection;
 if(!latest.current){
  if(status)status.textContent=f("فعلاً ثبت معتبری در دسترس نیست. ساعت آخرین ثبت نمایش‌داده‌شده را بررسی کن.","No usable reading now. Check the time of the displayed snapshot.");
  return
 }
 const changed=JSON.stringify(latest.current)!==JSON.stringify(c.current);
 const sourcesChanged=JSON.stringify(latest.observations)!==JSON.stringify(c.observations);
 if(changed||sourcesChanged||!panel){
  c.current=latest.current;c.observations=latest.observations;
  const html=currentBlock(c);
  if(!panel){
   $(".ytStatus").insertAdjacentHTML("afterend",html);bindLocalCounters()
  }else{
   // Leave the disclosure, summary, live region and reload button in place.
   const copy=document.createElement("template");
   copy.innerHTML=html;
   const fresh=copy.content;
   for(const selector of [".sectionLine",".totals","#currentSources summary span",".sourceBody"])
    panel.querySelector(selector).replaceChildren(...fresh.querySelector(selector).childNodes)
  }
 }
 if(changed||sourcesChanged||manual){
  $("#counterReadStatus").textContent=changed?f("آخرین ثبت محلی نمایش داده شد.","Latest local reading loaded."):
   sourcesChanged?f("فهرست منابع به‌روز شد.","Source list updated."):f("همین ثبت، تازه‌ترین دادهٔ محلی است.","Already showing the latest local reading.")
 }
}
function bindLocalCounters(){
 on("refreshLocalCounters",async el=>{
  const ctx=readContext();
  try{
   const latest=await call(data.rehearsal?"review_counters":"yt_status",{channel_id:data.profile.channel_id},ctx.owner);
   if(!ctx.valid(latest))return;
   applyReading(latest,true)
  }catch(err){if(ctx.valid())throw err}
  finally{
   if(el.isConnected&&document.activeElement===document.body&&$("#currentSources")?.open){
    el.disabled=false;el.focus({preventScroll:true})
   }
  }
 })
}
function currentBlock(c){
 const v=c.current;
 if(!v)return "";
 const source=k=>k==="worker"?f("پایشگر مستقل","Independent monitor"):k==="monitor"?f("پایش رقبا","Peer scan"):f("دریافت آمار کانال","Channel refresh");
 const readings=(c.observations||[]).length?c.observations:[v];
 const tie=readings.some(o=>o.at===v.at&&["views","subscribers","videos"].some(k=>o[k]!==v[k]));
 const proof=`<details id="currentSources"><summary>${f("این عددها از کجا آمده‌اند؟","Where are these numbers from?")}<span>${source(v.source)} · ${num(readings.length)} ${f("منبع محلی","local sources")}</span></summary>
  <div class="sourceBody"><div class="currentProof">${readings.map((row,i)=>`<article>
    <div><strong>${source(row.source)}</strong>${i===0?`<small class="chosenSource">${f("نمایش فعلی","Displayed")}</small>`:""}<small>${fetched(row.at)}</small></div>
    ${["subscribers","views","videos"].map((k,j)=>`<div><small>${f(["مشترک","بازدید","ویدیوها"],["Subscribers","Views","Uploads"])[j]}</small><bdi>${num(row[k])}</bdi></div>`).join("")}
  </article>`).join("")}</div>
  ${note(f("از هر منبع آخرین ثبت معتبر را می‌بینی. هر سه عدد بالا از یک ثبت هستند. ممکن است آمار تحلیلی پایین صفحه مربوط به روزهای قبلی باشد.","Only the latest usable reading from each source is shown. The three totals come from one reading. The report below may cover earlier dates."))}
  ${tie?note(f("دو ثبت هم‌زمان متفاوت‌اند. اولویت با دریافت آمار کانال و سپس پایش رقباست.","Simultaneous readings disagree. A channel refresh takes precedence, then the peer scan.")):""}
  </div><div class="tags">${button("refreshLocalCounters",f("بازخوانی از روی دستگاه","Reload from device"))}
   <small id="counterReadStatus" role="status">${f("بدون درخواست به یوتیوب","No YouTube request")}</small></div>
 </details>`;
 const metric=(k,id,label,i)=>'<div class="total color'+i+'">'+contour(i)+'<div class="totalLabel"><span>'+icon(id,21)+'</span>'+label+'</div><strong>'+num(v[k])+'</strong></div>';
 return '<section id="currentPanel"><div class="sectionLine"><h2>'+icon("pulse",23)+(c.connected?f("آمار فعلی کانال","Current channel totals"):f("آخرین آمار ذخیره‌شده","Last saved channel totals"))+'</h2>'+
  '<div class="fetched">'+icon("clock",15)+f("آخرین به‌روزرسانی","Last updated")+' '+fetched(v.at)+" · "+source(v.source)+'<span class="since" data-since="'+esc(v.at)+'">'+esc(relativeAge(v.at))+'</span></div></div>'+
  '<div class="totals">'+metric("subscribers","users",f("کل مشترک‌ها","Total subscribers"),0)+metric("views","eye",f("کل بازدیدها","Total views"),1)+metric("videos","play",f("ویدیوهای عمومی","Public videos"),2)+'</div>'+proof+'</section>'
}
const chartKeys={
 views:["eye","بازدیدها","Views",d=>d.views],
 hours:["clock","ساعت تماشا","Watch hours",d=>Number.isFinite(d.estimatedMinutesWatched)?d.estimatedMinutesWatched/60:NaN],
 net:["users","مشترک خالص دوره","Net subscribers",d=>Number.isFinite(d.subscribersGained)&&Number.isFinite(d.subscribersLost)?d.subscribersGained-d.subscribersLost:NaN],
 gained:["users","جذب مشترک","Subscribers gained",d=>d.subscribersGained],
 likes:["thumbs","پسندها","Likes",d=>d.likes],
 ctr:["pulse","نرخ کلیک تصویر","Impressions CTR",null]
};
const metricName=k=>f(chartKeys[k][1],chartKeys[k][2]);
let chartKey="views", chartResize;
function spark(rows,k){
 if(rows.length<2)return "";
 const vals=rows.map(chartKeys[k][3]),lo=Math.min(0,...vals),hi=Math.max(0,...vals);
 const left=dayNumber(rows[0].day),span=dayNumber(rows.at(-1).day)-left;
 if(!span||lo===hi)return "";
 const height=v=>33-30*(v-lo)/(hi-lo);
 let paths="";
 const segments=[];
 rows.forEach((d,i)=>{
  const t=dayNumber(d.day);
  if(!i||t!==segments.at(-1).at(-1).t+1)segments.push([]);
  segments.at(-1).push({x:2+100*(t-left)/span,y:height(vals[i]),t})
 });
 for(const group of segments){
  const line=pathFor(group);
  const last=group.at(-1);
  paths+='<path d="'+line+' L'+last.x+' '+height(0)+' L'+group[0].x+' '+height(0)+' Z" fill="url(#mini-'+k+')"/><path d="'+line+'" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><circle cx="'+last.x+'" cy="'+last.y+'" r="2" fill="currentColor"/>'
 }
 return '<svg class="spark" aria-hidden="true" viewBox="0 0 106 36"><defs><linearGradient id="mini-'+k+'" x1="0" x2="0" y1="0" y2="1"><stop stop-color="currentColor" stop-opacity=".24"/><stop offset="1" stop-color="currentColor" stop-opacity=".005"/></linearGradient></defs>'+paths+'</svg>'
}
function relativeAge(t){
 const mins=Math.floor((Date.now()-Date.parse(t))/60000);
 if(mins<0||!Number.isFinite(mins))return "";
 if(mins<1)return f("همین الان","Just now");
 const [val,unit]=mins<60?[mins,"minute"]:mins<1440?[Math.floor(mins/60),"hour"]:[Math.floor(mins/1440),"day"];
 return new Intl.RelativeTimeFormat(uiLocale.numberLocale,{numeric:"always"}).format(-val,unit)
}
function reportStamp(){
 const when=$(".when .observed time");
 if(!when)return;
 const badge=$(".when [data-rolling]");
 if(badge&&localDay(new Date(when.dateTime))!==localDay())badge.dataset.rolling="0"
}
function statGrid(r,g,s){
 const keys=["views","hours",s.net!=null||s.gained==null?"net":"gained",s.ctr==null&&s.likes!=null?"likes":"ctr"];
 const chartable=k=>r.daily?.length>0&&chartKeys[k][3]&&r.daily.every(d=>Number.isFinite(chartKeys[k][3](d)));
 if(!keys.includes(chartKey)||!chartable(chartKey))chartKey=keys.find(chartable)||"views";
 return '<div class="stats">'+keys.map((k,i)=>{
  const prior=g.previous?.[k],v=s[k],dt=(v==null||prior==null)?null:Math.round((v-prior)*100)/100;
  const delta=dt==null?'':'<span class="change '+(dt>=0?'positive':'negative')+'" title="'+f("تغییر نسبت به دورهٔ قبل","Change from the previous period")+'">'+signed(dt)+'</span>';
  const enabled=chartable(k);
  return '<'+(enabled?'button type="button" aria-controls="dailyChart" data-metric="'+k+'" aria-pressed="'+(k===chartKey)+'"':'div')+' class="stat color'+i+'"><span class="statLabel">'+icon(chartKeys[k][0],18)+metricName(k)+'</span><span class="statNumber"><b>'+(k==="net"?signed(v):num(v,k==="ctr"?"%":""))+'</b>'+delta+(enabled?spark(r.daily,k):"")+'</span></'+(enabled?'button':'div')+'>'
 }).join("")+'</div>'
}
// Interpolate successive days monotonically. Break the line across unknown dates.
function pathFor(points){
 let d="M"+points[0].x+","+points[0].y;
 const slopes=points.slice(1).map((p,i)=>(p.y-points[i].y)/(p.x-points[i].x));
 const deriv=points.map((_,i)=>{
  if(i===0)return slopes[0];
  if(i===points.length-1)return slopes[i-1];
  const a=slopes[i-1],b=slopes[i];
  return a*b<=0?0:2*a*b/(a+b)
 });
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i],dx=(b.x-a.x)/3;
  d+=" C"+(a.x+dx)+" "+(a.y+dx*deriv[i-1])+" "+(b.x-dx)+" "+(b.y-dx*deriv[i])+" "+b.x+" "+b.y
 }
 return d
}
function dailyChart(r){
 const root=$("#dailyChart");
 if(!root)return;
 const key=chartKey,rows=r.daily, total=rows.length;
 const points=rows.map(d=>({day:d.day,t:dayNumber(d.day),v:chartKeys[key][3](d)}));
 const max=Math.max(0,...points.map(d=>d.v)),min=Math.min(0,...points.map(d=>d.v));
 const rough=(max-min||1)/4,scale=Math.pow(10,Math.floor(Math.log10(rough)));
 const tick=[1,1.25,1.5,2,2.5,3,4,5,6,8,10].find(i=>i>=rough/scale)*scale;
 const step=key==="hours"?tick:Math.max(1,Math.ceil(tick));
 const upper=Math.ceil(max/step),lower=Math.floor(min/step),ticks=upper-lower||1;
 const w=Math.max(170,root.clientWidth),h=root.clientHeight;
 const L=w<430?41:52,R=w-28,T=33,B=h-34;
 const x=t=>total===1?(L+R)/2:L+(R-L)*(t-points[0].t)/(points.at(-1).t-points[0].t);
 const y=v=>B-(B-T)*(v/step-lower)/ticks;
 let svg='<svg aria-hidden="true" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'"><defs><linearGradient id="wash" x1="0" x2="0" y1="0" y2="1"><stop stop-color="currentColor" stop-opacity=".33"/><stop offset="1" stop-color="currentColor" stop-opacity=".015"/></linearGradient></defs>';
 const label=(x,y,t,align="middle")=>'<text x="'+x+'" y="'+y+'" text-anchor="'+align+'">'+esc(t)+'</text>';
 for(let i=0;i<=ticks;i++){
  const value=(i+lower)*step,yy=y(value);
  svg+='<path d="M'+L+' '+yy+' H'+R+'" stroke="var(--line)" stroke-dasharray="'+(i+lower?'4 5':'none')+'"/>'+label(L-9,yy+4,nf(value),"end")
 }
 const segments=[];
 for(const p of points){
  p.x=x(p.t);p.y=y(p.v);
  if(!segments.length||segments.at(-1).at(-1).t+1!==p.t)segments.push([]);
  segments.at(-1).push(p)
 }
 for(const group of segments){
  const line=pathFor(group);
  svg+='<path d="'+line+' L'+group.at(-1).x+' '+y(0)+' L'+group[0].x+' '+y(0)+' Z" fill="url(#wash)"/><path d="'+line+'" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>'
 }
 let lastX=-100;
 for(const [i,p] of points.entries()){
  if(total<35||segments.some(g=>g.length===1&&g[0]===p))svg+='<circle cx="'+p.x+'" cy="'+p.y+'" r="3.6" stroke="currentColor" stroke-width="2" fill="var(--panel)"/>';
  const space=Math.min(65,Math.max(58,(R-L)/(total-1)));
  if(i===total-1||i===0||(p.x-lastX>=space&&R-p.x>=space)){
   svg+=label(p.x,h-7,plotDate(p.day));lastX=p.x
  }
 }
 root.innerHTML=svg+'<path id="guide" stroke="currentColor" opacity=".58" stroke-dasharray="4 4"/><circle id="halo" r="10" fill="currentColor" opacity=".16"/><circle id="pin" r="4.8" fill="currentColor" stroke="var(--panel)" stroke-width="2"/></svg><div class="plotTip"></div>';
 const peak=points.reduce((best,d,i)=>points[best].v<d.v?i:best,0);
 let selected=peak;
 const tip=root.querySelector(".plotTip");
 root.setAttribute("aria-label",metricName(key));
 root.setAttribute("aria-valuemax",total-1);
 function show(i,compact=false){
  selected=i;
  const p=points[i];
  const value=key==="net"?signed(p.v):num(p.v);
  root.querySelector("#guide").setAttribute("d","M"+p.x+" "+p.y+"V"+B);
  for(const dot of root.querySelectorAll("#halo,#pin")){dot.setAttribute("cx",p.x);dot.setAttribute("cy",p.y)}
  tip.innerHTML=(compact?"":'<span>'+dayLabel(p.day)+'</span>')+value;
  tip.classList.toggle("compact",compact);
  tip.style.left=Math.max(0,Math.min(w-tip.offsetWidth,p.x-tip.offsetWidth/2))+"px";
  tip.style.top=Math.max(0,p.y-tip.offsetHeight-10)+"px";
  root.setAttribute("aria-valuenow",i);
  root.setAttribute("aria-valuetext",dayLabel(p.day,true)+" · "+nf(p.v))
 }
 show(peak,true);
 root.onpointermove=root.onpointerdown=e=>{
  const mouse=e.clientX-root.getBoundingClientRect().left;
  show(points.reduce((best,d,i)=>Math.abs(d.x-mouse)<Math.abs(points[best].x-mouse)?i:best,0))
 };
 root.onpointerleave=root.onblur=()=>show(peak,true);
 root.onfocus=()=>show(selected);
 root.onkeydown=e=>{
  const keys={ArrowLeft:selected-1,ArrowRight:selected+1,Home:0,End:points.length-1};
  if(e.key in keys){e.preventDefault();show(Math.max(0,Math.min(total-1,keys[e.key])))}
 }
}
function bindChart(r){
 const root=$("#dailyChart");
 if(!root)return;
 const paint=()=>{
  for(const el of $$("[data-metric]"))el.setAttribute("aria-pressed",el.dataset.metric===chartKey);
  root.dataset.key=chartKey;
  $("#trendName").textContent=f("روند ","Daily ")+metricName(chartKey);
  dailyChart(r)
 };
 for(const el of $$("[data-metric]"))el.onclick=()=>{chartKey=el.dataset.metric;paint()};
 paint();
 chartResize=new ResizeObserver(()=>{if(root.isConnected)paint()});
 chartResize.observe(root)
}
const sourceNames={SHORTS:["فید شورت‌ها","Shorts feed"],YT_CHANNEL:["صفحات کانال","Channel pages"],YT_SEARCH:["جستجوی یوتیوب","YouTube search"],SUBSCRIBER:["ویژگی‌های مرور","Browse features"],EXT_URL:["منابع خارجی","External"],YT_OTHER_PAGE:["سایر صفحات یوتیوب","Other YouTube pages"],RELATED_VIDEO:["ویدیوهای پیشنهادی","Suggested videos"],PLAYLIST:["فهرست پخش","Playlists"],NO_LINK_OTHER:["مستقیم یا نامشخص","Direct or unknown"],NOTIFICATION:["اعلان‌ها","Notifications"]};
function bindTraffic(){
 const ring=$(".ring");
 if(!ring)return;
 const arcs=$$(".ring circle"),rows=$$(".source");
 const middle=ring.querySelector("b"),caption=ring.querySelector("small");
 const total=middle.textContent,label=caption.textContent;
 let locked=-1;
 function show(active){
  const row=rows[active];
  middle.textContent=row?nf(row.dataset.views):total;
  caption.textContent=row?row.querySelector("span").textContent:label;
  arcs.forEach((arc,i)=>arc.classList.toggle("faint",!!row&&i!==active));
  rows.forEach((button,i)=>{
   button.classList.toggle("highlight",active===i);
   button.setAttribute("aria-pressed",locked===i)
  })
 }
 rows.forEach((row,i)=>{
  const toggle=()=>{locked=locked===i?-1:i;show(locked)};
  for(const el of [row,arcs[i]]){
   el.onpointerenter=()=>show(i);
   el.onpointerleave=()=>show(locked);
   el.onclick=toggle
  }
  row.onfocus=()=>show(i);
  row.onblur=()=>show(locked)
 })
}
function plotDate(day){
 if(lang==="fa")return dayLabel(day);
 return new Date(day+"T00:00:00Z").toLocaleDateString(dateLocale(),{day:"numeric",month:"short",timeZone:"UTC"})
}
function traffic(r){
 const list=r.breakdowns?.traffic||[],total=r.channel_stats.views;
 if(!list.length||!total)return "";
 const top=list.slice(0,4).map(i=>({title:sourceNames[i.label]?f(...sourceNames[i.label]):i.label,v:i.views}));
 const rest=total-top.reduce((t,v)=>t+v.v,0);
 if(rest<0)return "";
 if(rest)top.push({title:f("سایر منابع","Other sources"),v:rest});
 let circles="",legend="",offset=0;
 for(const [i,item] of top.entries()){
  const pct=100*item.v/total;
  const gap=Math.min(.62,pct*.15);
  circles+='<circle class="color'+i+'" cx="80" cy="80" r="65" pathLength="100" fill="none" stroke="var(--tint)" stroke-width="16" stroke-dasharray="'+(pct-gap)+' '+(100-pct+gap)+'" stroke-dashoffset="'+(-offset)+'" transform="rotate(-90 80 80)"/>';
  legend+='<button type="button" class="source color'+i+'" aria-pressed="false" data-views="'+Number(item.v)+'" title="'+nf(item.v)+' '+f("بازدید","views")+'"><span>'+esc(item.title)+'</span><bdi>'+nf(pct,1)+f("٪","%")+'</bdi></button>';
  offset+=pct
 }
 return '<section class="card traffic"><h3>'+icon("pie")+' '+f("منابع بازدید","Traffic sources")+'</h3><div class="ringBox"><div class="ring"><svg viewBox="0 0 160 160" aria-hidden="true">'+circles+'</svg><div><b>'+num(total)+'</b><small>'+f("بازدید","views")+'</small></div></div><div class="legend">'+legend+'</div></div></section>'
}
function localFiles(r){
 const c=data.catalog;
 const rows=Object.fromEntries(c.items.map((row,i)=>[String(i),row.title+" · "+row.id]));
 const index='<details class="card coverage libraryPanel"><summary>'+f("فهرست ویدیوهای کانال","Channel video catalog")+" · "+nf(c.count)+'</summary>'+
  note(f("شامل عنوان‌های فعلی و سابق از دریافت‌های محلی است. تعداد آن ممکن است با ویدیوهای عمومی امروز فرق داشته باشد.","Includes current and historical records. This count can differ from public uploads today."))+
  (c.at?note(nf(c.checked)+f(" ویدیوی عمومی در آخرین بررسی کامل"," public uploads at last complete check")+" · "+stampLocal(c.at*1000)):"")+
  (c.count?select("catalogItem",f("جست‌وجوی عنوان یا شناسه","Find title or ID"),rows,"0")+'<div id="catalogDetail"></div>':"")+
  (data.connection?.connected?button("catalogRefresh",f("بررسی همهٔ ویدیوهای عمومی با یوتیوب","Read all public uploads from YouTube")):"")+'</details>';
 if(!r)return index;
 const versions=Object.fromEntries(r.versions.map(v=>[v.id,stampLocal(v.at||v.saved)+" · "+(v.views==null?"—":nf(v.views))+f(" بازدید"," views")+" · "+nf(v.items)+f(" ردیف"," rows")+(v.days!=null?" · "+nf(v.days)+f(" روز"," days"):"")+" · "+v.id.slice(0,8)]));
 const history='<details id="periodVersions" class="card coverage libraryPanel"><summary>'+f("نسخه‌های قبلی این بازه","Previous versions of this period")+" · "+nf(r.versions.length)+'</summary>'+
   note(f("شناسهٔ نسخهٔ فعلی","Current revision")+" · "+r.revision.slice(0,12))+
   (r.version_issues?note(nf(r.version_issues)+f(" مورد از بایگانی قابل تأیید نیست. برای بازیابی نمایش داده نشد. فایل‌ها تغییر نکردند."," archive entries could not be verified and are hidden from restore. Files unchanged.")):"")+
   (r.versions.length?select("pastVersion",f("انتخاب دریافت قبلی","Select earlier observation"),versions,r.versions[0].id)+'<div class="tags">'+button("compareRevision",f("مقایسه با نسخهٔ فعال","Compare to active"),true)+(data.rehearsal?"":button("restore",f("بازیابی این نسخه","Restore version")))+'</div>':note(f("پس از جایگزینی آمار این بازه، نسخهٔ قبلی اینجا در دسترس خواهد بود.","The next replacement will put the previous version here.")))+
   (!data.rehearsal&&r.analysis_versions?.length?select("pastReview",f("نسخه‌های بایگانی‌شدهٔ تحلیل","Archived analysis"),Object.fromEntries(r.analysis_versions.map(x=>[x.id,stampLocal(x.at)+" · "+x.id.slice(0,8)])),r.analysis_versions[0].id)+button("readPast",f("مشاهدهٔ تحلیل قبلی","View previous analysis")):"")+'</details>';
 return '<div class="grid revisionGrid">'+index+history+'</div>'
}
function attachLocal(r){
 const item=()=>{
  const row=data.catalog.items[Number(val("catalogItem"))];
  $("#catalogDetail").innerHTML=note(row.title)+note([row.id,row.published&&/T\d\d:/.test(row.published)?stampLocal(row.published)+" · "+displayZone():row.published,format(row.format),row.sources.join(" / ")].filter(Boolean).join(" · "))
 };
 if($("#catalogItem")){item();on("catalogItem",item,"onchange")}
 on("catalogRefresh",async()=>{
  const z=await call("catalog_refresh",{online:true});await load();toast(nf(z.checked)+f(" ویدیوی عمومی بررسی شد"," public uploads checked"))
 });
 on("showGroups",trigger=>openGroupLab(r,trigger));
 on("showVersions",()=>{
  const panel=$("#periodVersions");panel.open=true;
  panel.scrollIntoView({block:"center"});
  $("#compareRevision")?.focus({preventScroll:true})
 });
 on("compareRevision",async trigger=>{
  const owner=slug,version=val("pastVersion"),channel_id=data.profile.channel_id;
  const stillHere=()=>trigger.isConnected&&slug===owner&&channel_id===data.profile.channel_id&&version===val("pastVersion");
  try{
   const info=await call("compare_revision",{channel_id,window:r.key,version,expected:r.revision},owner);
   if(stillHere())compareReceipt(info,trigger)
  }catch(err){if(stillHere())throw err}
 });
 on("restore",async()=>{
  if(!confirm(f("دریافت انتخاب‌شده جایگزین شود؟ نسخهٔ فعلی هم برای بازگشت حفظ می‌شود.","Restore this observation? The active version will also be kept.")))return;
  await call("restore",{window:r.key,version:val("pastVersion"),expected:r.revision});win=r.key;await load();toast(f("نسخه بازیابی شد","Version restored"))
 });
 localResult("readPast",async(result,current,read)=>result(card(f("تحلیل بایگانی‌شده","Archived analysis"),reviewBody(await read("past_analysis",{window:r.key,version:val("pastReview")})))))
}
function periodPanel(r,reviewFile){
 const key=r.key, c=data.connection, a=r.groups.all, s={...a.stats,...r.channel_stats};
 const api=!!r.api_version,live=api&&key===c?.window&&r.requested_end&&r.observed&&localDay()===localDay(new Date(r.observed))&&Math.abs(localDay(new Date(r.observed))-dayNumber(r.requested_end))<=2;
 const source=api?"YouTube API":r.source==="studio"?"YouTube Studio":r.source==="demo"?f("آزمایشی","Demo"):"CSV";
 const windowPicker='<div class="periodPicker"><select id="window" aria-label="'+f("بازهٔ گزارش ذخیره‌شده","Saved report period")+'">'+r.windows.map(w=>'<option '+(key===w?'selected':'')+' value="'+esc(w)+'">'+esc(intervalTitle(w))+'</option>').join("")+'</select></div>';
 const review=data.reports.includes(reviewFile)?act("review","spark",r.analysis_state==="stale"?f("تحلیل قبلی","Previous analysis"):r.analysis_state==="current"?f("تحلیل ذخیره‌شده","Saved analysis"):f("گزارش بایگانی","Archived report")):"";
 const tools=data.rehearsal?windowPicker:windowPicker+review+act("export","download",f("ذخیره گزارش","Save report"),"square");
 const lag=slug!=="demo"?dateBadge(r.end,live):"";
 const asof='<span class="through">'+f("داده‌ها تا ","Through ")+dayLabel(r.end,true)+'</span>';
 const timing=r.observed?'<span class="observed">'+f("دریافت گزارش","Retrieved")+' '+fetched(r.observed)+'</span>':"";
 const header='<div class="sectionLine periodLine"><h2>'+icon("channel",22)+f("عملکرد دوره‌ای","Period analytics")+'</h2><div class="periodActions">'+tools+'</div></div>'+
  '<div class="when"><span dir="ltr" class="src">'+source+'</span>'+asof+lag+timing+'</div>';
 const stats=statGrid(r,a,s);
 let graphs="";
 if(api&&r.daily?.length&&chartKeys[chartKey][3]&&r.daily.every(d=>Number.isFinite(chartKeys[chartKey][3](d)))){
  const origin=traffic(r);
  const scope=r.daily.length<r.calendar_days?nf(r.daily.length)+f(" روز داده از "," reported days of ")+nf(r.calendar_days)+f(" روز",""):nf(r.daily.length)+f(" روز"," days");
  graphs='<div class="charts'+(origin?'':' solo')+'"><section class="card trend"><div class="row"><h3>'+icon("trend")+'<span id="trendName"></span></h3><span class="small">'+scope+'</span></div><div id="dailyChart" dir="ltr" role="slider" tabindex="0" aria-valuemin="0"></div></section>'+origin+'</div>'
 }
 let subs="";
 if(s.gained!=null&&s.lost!=null){
  const share=s.gained+s.lost?100*s.gained/(s.gained+s.lost):0;
  subs='<div class="subscriberRow"><div class="subHead">'+icon("users",18)+f("تغییر مشترک‌ها","Subscriber change")+'</div><div class="movement"><span class="positive">＋</span>'+f("جذب","Gained")+' <b>'+num(s.gained)+'</b></div><div class="movement"><span class="negative">−</span>'+f("ریزش","Lost")+' <b>'+num(s.lost)+'</b></div><div class="balance" aria-hidden="true"><div style="width:'+share+'%"></div></div><div class="movement">'+f("خالص دوره","Period net")+' <b class="'+(s.net>=0?'positive':'negative')+'">'+signed(s.net)+'</b></div></div>'
 }
 return '<section id="periodPanel">'+header+(r.analysis_state==="stale"?'<div class="banner" id="staleReview">'+f("تحلیل ذخیره‌شده با نسخهٔ فعلی تطبیق ندارد. بازسازی از داده‌های محلی انجام می‌شود.","Saved analysis is out of date or unverified. Rebuild from local data.")+'</div>':"")+stats+graphs+subs+'</section>'
}
function overview(){
 const r=data.report;
 const counts=data.rehearsal&&data.review_totals?.current?currentBlock(data.review_totals):"";
 if(data.rehearsal&&!r){
  $("#view").innerHTML=counts+card(f("گزارش دوره‌ای","Period report"),note(f("برای این پروفایل هنوز گزارش دوره‌ای ذخیره نشده است. می‌توانی به صف تمرینی یا پایش‌های ثبت‌شده برگردی.","No period report is stored for this profile yet. You can still explore the practice queue and saved readings.")));
  bindLocalCounters();return
 }
 if(!r){
  $("#view").innerHTML=card(f("شروع تحلیل کانال","Start analyzing"),note(f("برای دیدن عملکرد کانال، فایل آمار YouTube Studio را وارد کن. برای نوشتن پیش‌نویس به آمار نیاز نداری.","Import a YouTube Studio report to see performance. You can start drafting without a report."))+'<div class="tags">'+button("getData",f("ورود آمار","Import data"),true)+button("goStudio",f("کارگاه محتوا","Content studio"))+'</div>')+localFiles(null)+dailyCard(data.daily)+reports();attachLocal(null);
  attachReports();attachDaily(data.daily);on("getData",()=>{page=5;render();$("#metrics")?.closest(".card")?.scrollIntoView({block:"start"});$("#metrics")?.focus({preventScroll:true})});on("goStudio",()=>{page=1;render()});return
 }
 if(!r.groups[fmt])fmt="all";
 const g=r.groups[fmt],s=g.stats;
 const reviewFile=r.analysis_state==="none"?r.analysis_file:"Analysis-"+r.key+"-"+lang+".md";
 const groupTool=data.profile.channel_id&&slug!=="demo"&&r.channel_id===data.profile.channel_id&&r.groups.all.items.some(v=>["short","long","live"].includes(v.format))?
   button("showGroups",icon("users",16)+f("مقایسهٔ دو گروه ویدیو","Compare video groups")):"";
 const archiveTool=r.versions.length?button("showVersions",icon("clock",16)+f("مقایسه با دریافت قبلی این بازه","Compare a saved snapshot")):"";
 let top=counts+periodPanel(r,reviewFile)+(groupTool||archiveTool?'<div class="vrLink">'+groupTool+archiveTool+'</div>':"")+flowPanel()+sourcePanel();
 const tags='<div class="tags filters">'+Object.keys(r.groups).map(k=>'<button id="filter'+k+'" class="'+(fmt===k?'active':'')+'" aria-pressed="'+(fmt===k)+'">'+format(k)+'</button>').join("")+'</div>';
 let formatStats="";
 if(fmt!=="all"){
  formatStats='<div class="formatStats"><strong>'+format(fmt)+'</strong>'+["views","hours","gained","net","ctr"].filter(k=>s[k]!=null).map(k=>'<span>'+metricName(k)+' <b>'+(k==="net"?signed(s[k]):num(s[k],k==="ctr"?"%":""))+'</b></span>').join("")+'</div>'
 }
 top+='<section id="contentPanel"><div class="sectionLine"><h2>'+icon("play",22)+f("عملکرد محتوا","Content performance")+'</h2>'+tags+'</div>'+formatStats;
 const chart='<div class="ranking">'+g.items.slice(0,6).map((i,n)=>'<div class="rank"><small>'+nf(n+1)+'</small><div><span dir="auto" title="'+esc(i.title)+'">'+esc(i.title)+'</span><meter aria-label="'+esc(i.title)+'" min="0" max="'+Math.max(1,g.items[0].views)+'" value="'+i.views+'"></meter></div><b>'+num(i.views)+'</b></div>').join("")+'</div>';
 const focus=fmt==="all"?Object.entries(r.groups).filter(([k])=>k!=="all"&&k!=="post").map(([k,v])=>[k,v.advice[0]]):g.advice.map(a=>[fmt,a]);
 const localAdvice=a=>{
  const title=a?.match(/“(.*)”/s);
  if(!title)return uiLocale.text(a);
  return uiLocale.format(a.replace(title[0],"“@1”"),title[1])
 };
 const notes=focus.map(([k,a])=>'<div class="advice"><span class="badge '+k+'">'+format(k)+'</span><p>'+esc(localAdvice(a))+'</p></div>').join("");
 const best=g.timing[0];
 if(g.items.length){
  top+='<div class="split">'+card(f("پربازدیدترین محتوا","Most viewed this period"),chart)+card(f("آزمایش بعدی","What to test next"),notes+
   (best?'<p class="label">'+f("زمان پیشنهادی برای تست","Test slot")+" · "+esc(best.day)+' <bdi>'+best.hour+':00 '+esc(r.zone)+'</bdi> · n='+best.n+'</p>':note(fmt==="all"?f("برای مقایسهٔ ساعت‌های انتشار یک قالب را انتخاب کن.","Select one format for timing."):f("برای مقایسهٔ زمان انتشار، حداقل دو زمان متفاوت با سه ویدیو و بازدید ۲۴ ساعت اول لازم است.","Timing needs two slots with three first-day samples each."))))+'</div>';
  top+=card(f("همهٔ محتوا","All content")+' <small>('+nf(g.items.length)+')</small>',
   table(f(["عنوان","قالب","بازدید","نرخ کلیک","تماشای میانگین","جذب","خالص","جذب / هزار"],["Title","Format","Views","CTR","Avg viewed","Gained","Net","Per 1k"]),g.items.map(v=>['<bdi>'+esc(v.title)+'</bdi>','<span class="badge '+v.format+'">'+format(v.format)+'</span>',num(v.views),num(v.ctr,"%"),num(v.avg_pct,"%"),num(v.gained),signed(v.net),num(v.per1k)]))+note(f("جذب به هزار بازدید از مشترکان جدید محاسبه می‌شود. خط تیره یعنی داده موجود نیست.","Subscriber yield uses gains per 1,000 views. Dashes indicate missing data.")))
 }
 top+='</section>';
 const ch=r.channel_stats;
 let notesHtml=r.warnings.map(note).join("")+note(nf(r.timed_count)+f(" ویدیو دارای زمان دقیق و بازدید روز اول است. زمان‌ها با شناسهٔ یکسان تطبیق داده شده‌اند."," videos have both an exact time and first-day views. Times are matched by video ID."));
 if(r.listed_views!=null)notesHtml+=note(f("جمع کانال ","Channel total ")+nf(ch.views)+f(" · جمع ردیف‌ها "," · Listed views ")+nf(r.listed_views));
 if(ch&&r.attributed_net!=null)notesHtml+=note(f("خالص منتسب به محتوا ","Net from content ")+nf(r.attributed_net)+f("، باقیماندهٔ خالص کانال "," · Remaining channel net ")+nf(ch.net-r.attributed_net));
 if(r.missing_views)notesHtml+=note(nf(r.missing_views)+f(" بازدید فقط در جمع کانال آمده است."," views are only in the channel total."));
 top+='<div id="insights"></div>';
 if(notesHtml)top+='<details class="card coverage"><summary>'+icon("info",17)+f("پوشش داده‌ها و نحوهٔ محاسبه","Coverage and calculation notes")+'</summary>'+notesHtml+'</details>';
 $("#view").innerHTML=top+localFiles(r)+(data.rehearsal?"":dailyCard(data.daily)+'<div class="card archive">'+reports()+'</div>');
 if(data.rehearsal)bindLocalCounters();
 else{attachReports();attachDaily(data.daily)}
 attachLocal(r);bindChart(r);bindTraffic();bindSourcePanel(r.key,true);bindFlowPanel(r.key);
 on("review",async()=>showReview(reviewFile));
 on("window",async e=>{
  try{await load(false,{window:e.value,resetChart:true})}
  finally{if(e.isConnected){e.value=data.report?.key||win;choices.mount()}}
 },"onchange");
 for(const k of Object.keys(r.groups))on("filter"+k,()=>{
  const offset=$("#contentPanel").getBoundingClientRect().top;
  fmt=k;render();
  window.scrollBy(0,$("#contentPanel").getBoundingClientRect().top-offset);
  $("#filter"+k).focus({preventScroll:true})
 });
 on("export",async()=>{const z=await call("export");await load();result(card(f("گزارش ذخیره شد","Report saved"),note(z.path)+pre(z.report)))})
}
const draftKeys=["topic","notes","hook","title","thumb"];
const editors=new Map();
function editState(){
 const channel=data.profile.channel_id,key=JSON.stringify([slug,channel]),row=data.workspace;
 let st=editors.get(key);
 if(!st||(!st.busy&&!st.dirty&&row.revision>st.rev)){
  st={profile:slug,channel,rev:row.revision,fields:{...row.fields},at:row.at};
  editors.set(key,st)
 }
 return st
}
function draftStatus(st){
 const el=$("#draftStatus");
 if(!el||st!==editState())return;
 el.textContent=st.failure?st.failure:st.dirty||st.busy?f("در حال ذخیره…","Saving…"):st.at?f("ذخیرهٔ محلی","Saved locally")+" · "+stampLocal(st.at):f("ذخیرهٔ خودکار روی همین دستگاه","Autosaves on this device")
}
function flushDraft(st=data?.workspace&&editState()){
 if(!st)return;
 clearTimeout(st.timer);
 if(st.busy)return st.busy;
 if(!st.dirty)return;
 st.busy=(async()=>{
  while(st.dirty){
   st.dirty=false;
   try{
    const row=await call("save_draft",{expected:st.rev,channel_id:st.channel,fields:{...st.fields}},st.profile);
    st.rev=row.revision;st.at=row.at;st.failure="";
    if(data?.profile.slug===st.profile&&data.profile.channel_id===st.channel)data.workspace=row
   }catch(e){st.dirty=true;st.failure=e.message;throw e}
  }
 })().finally(()=>{st.busy=null;draftStatus(st)});
 return st.busy
}
function recordEdit(st,fields){
 st.fields=fields;st.dirty=true;st.failure="";
 clearTimeout(st.timer);
 st.timer=setTimeout(()=>flushDraft(st)?.catch(error),260);
 draftStatus(st)
}
window.addEventListener("pagehide",()=>flushDraft()?.catch(()=>{}));
document.addEventListener("visibilitychange",()=>{if(document.hidden)flushDraft()?.catch(error)});
function startDraft(topic,notes="",copy={}){
 const st=editState();
 if(Object.values(st.fields).some(Boolean)&&!confirm(f("متن فعلی کارگاه با این ایده جایگزین شود؟","Replace the current draft with this idea?")))return;
 recordEdit(st,{topic,notes,hook:copy.hook||"",title:copy.title||"",thumb:copy.thumb||""});page=1;render();$("#topic").focus()
}
function duplicateCard(list){
 const labels=f({upload:"سابقهٔ انتشار",report:"گزارش کانال",idea:"ایدهٔ ثبت‌شده"},{upload:"Upload history",report:"Channel report",idea:"Saved idea"});
 return list?.length?card(f("احتمال تکرار","Similar earlier topics"),list.map(v=>note([labels[v.source],v.title,v.id].filter(Boolean).join(" · "))).join("")):""
}
function studio(){
 $("#view").innerHTML=head(f("کارگاه محتوا","Content studio"),f("شروع ویدیو، عنوان و متن تصویر را کنار هم بررسی کن.","Test the opening, title and thumbnail together."))+
 '<div class="grid">'+card(f("موضوع و متن","Topic and script"),text("topic",f("موضوع","Topic"))+area("notes",f("هر نکتهٔ تأییدشده را در یک خط بنویس","One verified speaking point per line"),"",5)+'<div class="tags">'+button("draft",f("ساخت پیش‌نویس","Draft"),true)+button("remember",f("ثبت در سابقه","Save topic"))+'</div>')+
 card(f("بازبینی مستقل","Quick check"),text("hook",f("جملهٔ شروع","Opening line"))+text("title",f("عنوان","Title"))+text("thumb",f("متن تامبنیل","Thumbnail text"))+button("check",f("بررسی متن","Check copy")) )+'</div>'+note(f("امتیاز شروع صرفاً یک معیار ویرایشی است. سناریوی آفلاین از متن خودت و قالب‌های آماده ساخته می‌شود.","Scores are editorial checks. Offline drafts combine templates with your own notes."));
 const st=editState();
 $("#view").insertAdjacentHTML("beforeend",'<div class="row"><small id="draftStatus" role="status"></small>'+button("clearDraft",f("پاک‌کردن پیش‌نویس","Clear draft"))+'</div>');
 draftStatus(st);
 for(const key of draftKeys){
  const node=$("#"+key);node.value=st.fields[key]||"";
  node.oninput=()=>{invalidateAnalysis();recordEdit(st,Object.fromEntries(draftKeys.map(k=>[k,$("#"+k).value])))};
 }
 on("clearDraft",async()=>{
  if(!confirm(f("همهٔ فیلدهای کارگاه این کانال پاک شوند؟","Clear this channel’s draft fields?")))return;
  recordEdit(st,Object.fromEntries(draftKeys.map(k=>[k,""])));await flushDraft(st);render()
 });
 const pair=v=>[esc(v.title),esc(v.thumb),esc(v.issues.join(" · ")||"✓")];
 const heads=f(["عنوان","متن تصویر","بررسی"],["Title","Thumbnail","Review"]);
 const hooks=vs=>table(f(["جمله","تعداد واژه","امتیاز / ۱۰۰"],["Opening","Words","Score / 100"]),vs.map(h=>[esc(h.text),num(h.words),num(h.score)]));
 const values=()=>Object.fromEntries(["topic","notes","hook","title","thumb"].map(k=>[k,val(k)]));
 localResult("check",async(result,current,read)=>{const d=await read("check",values());if(!d.hook&&!d.pair)throw Error(f("شروع یا عنوان را بنویس","Enter a hook or title"));result(duplicateCard(d.duplicates)+card(f("نتیجه","Review"),(d.hook?hooks([d.hook]):"")+(d.pair?table(heads,[pair(d.pair)]):"")))});
 on("remember",async()=>{await call("remember",values());toast(f("موضوع ذخیره شد","Topic saved"))});
 localResult("draft",async(result,current,read)=>{const d=await read("draft",values());result(duplicateCard(d.duplicates)+
 card(f("شروع‌های پیشنهادی","Possible openings"),hooks(d.hooks))+card(f("عنوان و تامبنیل","Title & thumbnail"),table(heads,d.pairs.map(pair)))+
 card(f("پیش‌نویس گفتار و تصویر","Narration & visuals"),note(d.needs_facts?f("بدون نکات مستند، فقط شروع و پایان آماده شده.","Add facts for the body. Only the opening and closing are ready."):f("زمان تقریبی گفتار","Estimated speech")+" · "+d.spoken_seconds+"s")+
 table(f(["گفتار","تصویر"],["Narration","On screen"]),d.script.map(b=>[esc(b.say),esc(b.show)])))+card(f("توضیحات و عبارت‌های جست‌وجو","Description & search queries"),pre(d.seo.description)+note(d.seo.queries.join("  •  "))))})
}
let selectedCurve="";
const transcriptSources=new WeakMap();
function media(){
 const saved=data.curves.find(x=>x.id===selectedCurve);
 const sources=Object.fromEntries(data.curves.map(c=>[c.id,c.title+" · "+c.start+" – "+c.end+" · "+c.count]));
 const choose=data.curves.length?select("savedCurve",f("منبع نمودار","Curve source"),{"":f("فایل CSV یا JSON","CSV or JSON file"),...sources},saved?.id||""):"";
 $("#view").innerHTML=head(f("زیرنویس و حفظ مخاطب","Transcript & retention"),f("فقط تحلیل و پیشنهاد برش انجام می‌شود. فایل اصلی دست‌نخورده می‌ماند.","Editing suggestions only. Your media stays intact."))+
 '<div class="grid">'+card(f("انتخاب شورت و فصل‌بندی","Shorts and chapters"),inputFile("srt",f("فایل زیرنویس · SRT یا VTT","Subtitle file · SRT or VTT"),".srt,.vtt")+grid(text("min",f("حداقل ثانیه","Min seconds"),20,"number"),text("max",f("حداکثر ثانیه","Max seconds"),55,"number"))+note(f("برای نمایش متن روی نمودار، گزینهٔ زیرنویس را در بخش حفظ مخاطب بررسی کن.","Check the transcript option under audience retention to see text alongside the chart."))+button("cuts",f("تحلیل زیرنویس","Analyze transcript"),true))+
 card(f("نمودار حفظ مخاطب","Audience retention"),choose+'<div id="curveManual">'+inputFile("csv",f("فایل حفظ مخاطب · CSV یا JSON","Retention file · CSV or JSON"))+grid(text("duration",f("مدت ویدیو به ثانیه یا 00:00","Length, seconds or mm:ss")),select("axis",f("محور زمان فایل","File time axis"),{auto:f("خودکار","Auto"),seconds:f("ثانیه","Seconds"),percent:"0–100%",ratio:"0–1"}))+
 select("unit",f("مقیاس حفظ مخاطب","Retention units"),{auto:f("خودکار","Auto"),percent:"0–100%+",ratio:"0–1+"})+'</div><div id="curveInfo"></div>'+
 '<div id="transcriptChoice" hidden><label><input id="useTranscript" type="checkbox"> '+f("نمایش متن این زیرنویس روی نمودار","Show this transcript on the chart")+' · <bdi id="transcriptName"></bdi></label>'+
 '<small id="transcriptMismatch" role="status" hidden>'+f("نمودار عوض شده. اگر زیرنویس مربوط به همین ویدیوست، گزینه را فعال کن.","The chart changed. Enable this only if the transcript matches this video.")+'</small></div>'+button("curve",f("یافتن نقاط افت","Find dips"),true))+'</div>';
 function source(){
  const item=data.curves.find(x=>x.id===$("#savedCurve")?.value);
  selectedCurve=item?.id||"";
  pairTranscript();
  $("#curveManual").hidden=!!item?.duration;
  $("#curveInfo").innerHTML=item?note(item.title+" · "+(item.duration?nf(item.duration)+f(" ثانیه"," sec")+" · ":"")+nf(item.count)+f(" نقطهٔ محلی"," local points")):"";
  $("#result").innerHTML=""
 }
 retainInputs(["srt","min","max","csv","duration","axis","unit"]);
 const subtitle=$("#srt"),manual=$("#csv"),include=$("#useTranscript");
 const curveSource=()=>selectedCurve||manual.files[0]||null;
 function pairTranscript(){
  const srt=subtitle.files[0],source=curveSource();
  const pair=srt&&transcriptSources.get(srt);
  $("#transcriptChoice").hidden=!srt;
  include.checked=false;
  if(!srt)return;
  // A transcript can be picked before the first graph. Never silently reuse it on a different one.
  if(!pair||pair.source===null)transcriptSources.set(srt,{source,use:pair?.use??true});
  const current=transcriptSources.get(srt);
  include.checked=current.source===source&&current.use;
  $("#transcriptName").textContent=srt.name;
  $("#transcriptMismatch").hidden=!source||current.source===source
 }
 subtitle.addEventListener("change",pairTranscript);
 manual.addEventListener("change",pairTranscript);
 include.addEventListener("change",()=>{
  const srt=subtitle.files[0];
  if(srt)transcriptSources.set(srt,{source:curveSource(),use:include.checked});
  invalidateAnalysis();pairTranscript()
 });
 source();on("savedCurve",()=>{invalidateAnalysis();source()},"onchange");
 localResult("cuts",async(result,current,read)=>{const min=val("min"),max=val("max");const r=await read("transcript",{text:await file("srt"),min,max});result(
 card(f("برش‌های پیشنهادی برای شورت","Candidate Shorts"),note(r.note)+(r.clips.map(i=>'<details><summary><bdi>'+i.start+" → "+i.end+'</bdi> · '+esc(i.hook)+'</summary>'+pre(i.text)+note(f('متن روی تصویر','Overlay')+' · '+i.overlay)+'</details>').join("")||note(f("بازه‌ای پیدا نشد.","No spans in range."))))+
 card(f("پیش‌نویس فصل‌ها","Chapter draft"),note(r.chapter_ready?f("قبل از استفاده نام هر فصل را ویرایش کن.","Review each label before use."):f("تعداد یا طول فصل‌ها کافی نیست.","Too short or too few chapters."))+pre(r.chapters.join("\n")))+
 card(f("موارد بازبینی تدوین","Edit review"),table(f(["متن","شروع","پایان","نوع"],["Context","Start","End","Type"]),r.cuts.map(v=>[esc(v.text),v.time,v.end,f({pause:"مکث",repeat:"تکرار",filler:"واژهٔ پرکننده"}[v.kind],v.kind)]))))});
 localResult("curve",async(result,current,read)=>{
  const params={curve_id:selectedCurve,axis:val("axis"),unit:val("unit"),duration:val("duration")};
  const [text,subtitles]=await Promise.all([selectedCurve?"":file("csv"),include.checked?file("srt",false):""]);
  const r=await read("retention",{...params,text,subtitles});
  if(current())result(retentionCard(r))
 })
}
function retentionCard(r,extra=""){
 const end=r.points.at(-1)[0],peak=Math.max(100,...r.points.map(a=>a[1]));
 const points=r.points.map(([t,v])=>(t/end*990+5)+","+(136-v/peak*128)).join(" ");
 const path='<svg class="trace" dir="ltr" viewBox="0 0 1000 140" preserveAspectRatio="none"><polyline points="'+points+'" fill="none" stroke="var(--green)" stroke-width="3" vector-effect="non-scaling-stroke"/></svg>';
 return card(f("حفظ مخاطب در ثانیهٔ ۳۰","Retention at 30s")+" · "+num(r.at30,"%"),extra+path+note(f("افت می‌تواند عبور از بخشی از ویدیو یا ترک آن باشد. مقادیر تغییر بر حسب واحد درصد هستند.","Dips may mean skips or exits. Changes are in percentage points."))+
 table(f(["متن هم‌زمان","از","تا","تغییر"],["Transcript","From","To","Change"]),[...r.drops,...r.spikes].map(i=>[esc(i.text||"—"),i.start,i.end,num(i.pp)])))
}
function research(){
 $("#view").innerHTML=head(f("نظرات و تحقیق","Comments & research"),f("برای پیش‌نویس پاسخ، نظرها را وارد کن. برای مقایسهٔ ویدیوها، جدول آمار را انتخاب کن.","Paste comments to draft replies or select a table of videos to compare."))+'<div class="grid">'+
 card(f("ویدیوهای بالاتر از معمول","Outliers"),note(f("حداقل ۴ ویدیو از هر کانال در یک قالب و با سن مشابه وارد کن. آستانه، دو برابر میانهٔ بازدید است.","Use 4+ videos per channel and format with comparable ages. Threshold is twice the median."))+inputFile("peers","channel, title, views, format, published")+button("find",f("مقایسهٔ ویدیوها","Compare videos"),true))+
 card(f("اولویت‌بندی کامنت‌ها","Comment triage"),area("comments",f("هر نظر در یک خط · پاسخ‌ها ارسال نمی‌شوند","One comment per line · no replies are posted"),"",4)+button("sort",f("پیش‌نویس پاسخ‌ها","Draft replies"),true))+'</div>';
 retainInputs(["peers","comments"]);
 localResult("find",async(result,current,read)=>{const text=await file("peers");const r=await read("competitors",{text});const suggestion=await read("daily",{text});if(!current())return;result(dailyCard(suggestion)+card(f("نتیجهٔ مقایسه","Comparison"),
 table(f(["عنوان","کانال","قالب","بازدید","میانه","ضریب"],["Title","Channel","Format","Views","Median","Ratio"]),r.outliers.map(i=>[esc(i.title),esc(i.channel),format(i.format),num(i.views),num(i.median),num(i.multiple,"×")]))+
 (r.undated?note(nf(r.undated)+f(" ویدیوی بدون تاریخ، مقایسهٔ سنی تأیید نشده است."," undated uploads, age matching unverified.")):"")+
 note(f("گروه‌های حذف‌شده به علت کمبود نمونهٔ هم‌سن یا میانه صفر","Skipped groups with few similar-age samples or zero median")+" · "+r.skipped.map(i=>i.channel+" ("+i.count+")").join(", "))));attachDaily(suggestion)});
 localResult("sort",async(result,current,read)=>{const text=val("comments");
  if(!text)throw Error(f("حداقل یک نظر وارد کن.","Enter at least one comment."));
  const r=await read("comments",{text}); result(card(f("پیش‌نویس‌ها برای بازبینی","Review drafts"),table(f(["دیدگاه","دسته","پیشنهاد"],["Comment","Group","Suggestion"]),r.map(i=>[esc(i.text),f({question:"پرسش",feedback:"بازخورد",review:"بازبینی",other:"سایر"}[i.category],i.category),esc(i.draft||"—")]))))})
}
function calendar(){
 const activeView=$("#view");
 $("#view").innerHTML=head(f("برنامه‌ریزی هفتگی","Weekly planner"),f("به وقت کانال · ","Channel time · ")+data.profile.zone)+card(f("بودجه و موضوعات","Budget and topics"),
 grid(text("start",f("شروع هفته","Start date"),data.today,"date"),text("hours",f("ساعت‌های آزاد","Hours available"),8,"number"))+
 area("ideas",f("هر ایده در یک خط","One topic per line"),data.profile.topics.join("\n"),6)+'<label class="inline"><input type="checkbox" id="allowRepeat"> '+f("موضوع قبلی برای قسمت تازه مجاز باشد","Allow follow-ups to earlier topics")+'</label>'+button("build",f("برنامه‌ریزی","Build week"),true));
 retainInputs(["start","hours","ideas","allowRepeat"]);
 localResult("build",async(result,current,read)=>{const r=await read("plan",{text:val("ideas"),allow_repeat:$("#allowRepeat").checked,start:val("start"),hours:val("hours")});result(card(f("برنامهٔ پیشنهادی","Suggested plan"),note(r.note)+table(f(["موضوع","تاریخ","روز","ساعت","قالب","زمان کار"],["Topic","Date","Day","Time","Format","Effort"]),r.slots.map(i=>[esc(i.topic),i.date,i.day,i.time||"—",format(i.format),num(i.hours,"h")]))+
 note(f("ایده‌های مشابه حذف‌شده","Skipped similar topics")+" · "+r.skipped.map(v=>v.topic+" ≈ "+v.match).join("، "))))})
 if(typeof productionCalendar==="function")productionCalendar(activeView,slug).catch(error)
}
function reviewImport(summary,filename,params,owner,trigger){
 const r=summary,previous=r.previous;
 const modal=document.createElement("dialog");
 modal.id="importReview";modal.setAttribute("aria-labelledby","impHeading");
 const allowed=!previous||params.replace;
 const amount=v=>v==null?"—":`<bdi>${nf(v)}</bdi>`;
 const labels=f({count:"تعداد ردیف",views:"بازدید",gained:"جذب",lost:"ریزش",net:"خالص"},{count:"Rows",views:"Views",gained:"Gained",lost:"Lost",net:"Net"});
 modal.innerHTML=`<small>${f("پیش‌نمایش ورود محلی","Local import preview")}</small>
 <h2 id="impHeading">${esc(r.name)}</h2>
 <div class="impDates"><bdi>${esc(r.start)} → ${esc(r.end)}</bdi><bdi dir="auto">${esc(filename)}</bdi></div>
 <div class="impStats ${previous?"impPrior":""}">
 <span></span>${previous?`<small>${f("فایل قبلی","Previous")}</small>`:""}<small>${f("فایل جدید","New file")}</small>
 ${Object.entries(labels).map(([k,label])=>`<span>${label}</span>${previous?`<span>${amount(previous[k])}</span>`:""}<strong>${amount(r.summary[k])}</strong>`).join("")}</div>
 <div class="tags">${Object.entries(r.summary.formats).map(([fmt,n])=>`<span>${esc(format(fmt))} · ${nf(n)}</span>`).join("")}</div>
 <p>${f("جمع ردیف‌های فایل است. خط تیره یعنی مقدار کامل نداریم.","Totals cover file rows only. A dash indicates missing values.")}</p>
 <details><summary>${f("نمونهٔ عنوان‌ها","Sample titles")}</summary><ol>${r.sample.map(t=>`<li dir="auto">${esc(t)}</li>`).join("")}</ol></details>
 ${r.matched<r.summary.count?`<p class="impHint">${f("شناسهٔ کانال در "+nf(r.summary.count-r.matched)+" ردیف قابل تطبیق نیست. نام کانال و تاریخ‌ها را بررسی کن.",uiLocale.format("Channel ID unverified on @1 rows. Check the destination and dates.",nf(r.summary.count-r.matched)))}</p>`:""}
 ${previous?`<p class="impHint">${allowed?f("آمار قبلی فایل جایگزین و نسخهٔ قبلی در تاریخچه نگهداری می‌شود.","Replaces the imported period and keeps the previous version in history."):f("برای این بازه قبلاً فایل وارد شده است. برای تغییر، به فرم برگرد و جایگزینی را فعال کن.","This period already has an import. Go back and enable replacement to proceed.")}</p>`:""}
 <div id="impError" role="alert"></div><div class="profActions">
 ${button("impClose",f("برگشت به فرم","Back to form"))}${allowed?button("impApply",previous?f("جایگزینی این فایل","Replace import"):f("ذخیرهٔ محلی","Save locally"),true):""}</div>`;
 $("#view").append(modal);
 modal.onclose=()=>{modal.remove();if(trigger.isConnected)trigger.focus()};
 modal.showModal();
 $("#impClose").onclick=()=>modal.close();
 if(!allowed)return;
 $("#impApply").onclick=async ev=>{
  if(!trigger.isConnected||slug!==owner)return;
  ev.currentTarget.disabled=true;
  const close=$("#impClose");
  close.disabled=true;modal.oncancel=e=>e.preventDefault();
  try{
   const next=await call("import_checked",{...params,proof:r.proof},owner);
   if(!trigger.isConnected||slug!==owner)return;
   modal.close();
   data=next;win=next.report.key;page=0;fmt="all";render()
  }catch(e){
   if(modal.isConnected){
    close.disabled=false;modal.oncancel=null;
    modal.querySelector("#impError").textContent=e.message;close.focus()
   }
  }
 }
}

function profileChanges(before,current,mine,apply){
 const names=f({name:"نام کانال",lang:"زبان کانال",zone:"منطقهٔ زمانی",channel_id:"شناسهٔ کانال",wpm:"کلمه در دقیقه",audience:"مخاطب",brand:"هویت بصری",voice:"لحن روایت",avoid:"محدودیت‌های محتوا",topics:"موضوعات تقویم"},
 {name:"Channel name",lang:"Channel language",zone:"Time zone",channel_id:"Channel ID",wpm:"Words per minute",audience:"Audience",brand:"Visual identity",voice:"Voice and delivery",avoid:"Editorial limits",topics:"Calendar ideas"});
 const clean=(k,x)=>k==="topics"?(Array.isArray(x)?x:String(x).split(/[\n,،]+/)).map(t=>t.trim()).filter(Boolean).join("\n"):String(x??"").trim();
 const show=v=>v?`<bdi dir="auto">${esc(v)}</bdi>`:`<em>${f("خالی","Empty")}</em>`;
 const result={...mine},conflicts=[];
 const changes=[];
 const same=current.channel_id===before.channel_id;
 for(const k of Object.keys(names)){
  const a=clean(k,before[k]),b=clean(k,current[k]),c=clean(k,mine[k]);
  if(a===b||b===c)continue;
  if(a===c||!same){
   result[k]=b;
   changes.push(`<div><small>${names[k]}</small>${show(b)}</div>`)
  }else conflicts.push(k)
 }
 const modal=document.createElement("dialog");modal.id="profileChanges";modal.setAttribute("aria-labelledby","profileHeading");
 const option=(k,source,label,value)=>`<label><input type="radio" name="prof-${k}" value="${source}"><span><small>${label}</small>${show(value)}</span></label>`;
 modal.innerHTML=`<h2 id="profileHeading">${f("تنظیمات کانال تغییر کرده","Channel settings changed")}</h2>
  ${note(same?f("اطلاعات جدیدتر را مرور کن. انتخاب‌ها فقط وارد فرم می‌شوند و برای ثبت باید دوباره ذخیره کنی.","Review the latest settings. Choices are applied to this form. Save again to confirm."):
   f("شناسهٔ کانال عوض شده است. برای جلوگیری از جابه‌جایی داده، فرم قبلی را خودکار ترکیب نمی‌کنیم. تغییرات لازم را یادداشت کن و سپس اطلاعات تازه را باز کن.","The channel ID changed. This form cannot be merged across identities. Keep any needed edits before loading current settings."))}
  ${same?`<div class="profList">${conflicts.map(k=>`<fieldset><legend>${names[k]}</legend><div class="profOptions">${option(k,"disk",f("ذخیره‌شده","Saved"),clean(k,current[k]))}${option(k,"mine",f("این پنجره","This window"),clean(k,mine[k]))}</div></fieldset>`).join("")}</div>`:""}
  ${changes.length?`<h3>${same?f("تغییرات ذخیره‌شدهٔ دیگر","Other saved changes"):f("مشخصات فعلی","Current settings")}</h3><div class="profSaved">${changes.join("")}</div>`:""}
  <div class="profActions">${button("profBack",f("برگشت به فرم","Back to form"))}${button("profApply",same?f("اعمال در فرم","Apply to form"):f("بازخوانی مشخصات","Load saved profile"),true)}</div>`;
 $("#view").append(modal);
 modal.onclose=()=>modal.remove();
 const done=()=>conflicts.every(k=>modal.querySelector('input[name="prof-'+k+'"]:checked'));
 const check=()=>{$("#profApply").disabled=!done()};
 modal.onchange=check;check();modal.showModal();
 $("#profBack").onclick=()=>modal.close();
 $("#profApply").onclick=async()=>{
  if(!done()||current.slug!==slug)return;
  if(!same){
   if(!confirm(f("تغییرهای این فرم کنار گذاشته شود؟","Discard edits to this form?")))return;
   modal.close();try{await load(true)}catch(e){error(e)}
   return
  }
  for(const k of conflicts)if(modal.querySelector('input[name="prof-'+k+'"]:checked').value==="disk")result[k]=clean(k,current[k]);
  modal.close();apply(result)
 }
}

function receiptWarning(q){
 if(!q||q.state==="ok")return "";
 const tags=f({invalid:"بدون زمان معتبر",future:"ثبت آینده",repeated:"نسخهٔ تکراری",partial:"ثبت ناقص",conflict:"زمان با ثبت متناقض"},
              {invalid:"Invalid timestamp",future:"Future",repeated:"Duplicate",partial:"Incomplete",conflict:"Conflicting time"});
 const title=q.state==="channel"?f("تاریخچه به این شناسهٔ کانال تعلق ندارد","Channel identity mismatch"):
  q.state==="review"?f("فقط ثبت‌های معتبر در محاسبه آمده‌اند","Calculations use valid readings only"):
  f("فایل تاریخچهٔ پایش قابل خواندن نیست","The monitor journal could not be read");
 const rows=Object.entries(tags).filter(([k])=>q[k]).map(([k,t])=>`<span>${t} · ${nf(q[k])}</span>`);
 if(q.reordered)rows.push(`<span>${f("ترتیب زمان اصلاح شد","Sorted by time")}</span>`);
 const msg=q.state==="review"?f("نسخه‌های یکسان یک‌بار شمرده می‌شوند. در زمان‌های متناقض، تغییر پیاپی محاسبه نمی‌شود.","Exact copies count once. Conflicting readings interrupt consecutive changes."):
  f("محاسبهٔ تغییرات متوقف است. شناسهٔ کانال و فایل ذخیره‌شده را بررسی کن.","Comparisons are unavailable. Check the channel ID and the saved journal.");
 return `<aside class="runWarning" role="status"><strong>${title}</strong><div>${rows.join("")}</div><small>${msg} ${f("بررسی، فایل اصلی را تغییر نمی‌دهد.","This check leaves the original unchanged.")}</small></aside>`
}

function leaveSettings(){
 return !settings.changed?.()||confirm(f("تغییرهای تنظیمات کانال هنوز ذخیره نشده‌اند. کنار گذاشته شوند؟","Discard unsaved channel settings?"))
}
window.addEventListener("beforeunload",e=>{
 if(settings.changed?.()){e.preventDefault();e.returnValue=""}
});
function settings(create=false){
 const p=create?{name:"",slug:"",lang,zone:Intl.DateTimeFormat().resolvedOptions().timeZone,wpm:140,topics:[]}:profiles.find(p=>p.slug===slug);
 let original=p;
 const iso=d=>d.toISOString().slice(0,10),y=new Date(data.today+"T00:00:00Z");
 const start=iso(new Date(y-7*864e5)),end=iso(new Date(y-864e5));
 $("#view").innerHTML=head(f("کانال و تنظیمات","Channel settings"),f("اطلاعات هر کانال جداگانه روی همین کامپیوتر نگهداری می‌شود.","Each channel has its own files on this computer."))+
 '<div class="grid">'+card(create?f("کانال جدید","New channel"):f("تنظیمات کانال","Channel profile"),
 (create?text("slug",f("شناسهٔ محلی به انگلیسی، مثل studio-1","Local profile ID, e.g. studio-1")):"")+
 grid(text("name",f("نام کانال","Channel name"),p.name),select("plang",f("زبان کانال","Channel language"),{fa:"فارسی",en:"English"},p.lang))+
 grid(text("zone",f("منطقه زمانی","Time zone"),p.zone),text("wpm",f("کلمه در دقیقه","Words per minute"),p.wpm,"number"))+
 text("channel_id",f("شناسهٔ یوتیوب (UC) · فقط برای اتصال مستقیم","YouTube channel ID (UC) · for direct access"),p.channel_id)+
 '<details class="uxVoice"'+(create||slug==="demo"?"":" open")+'><summary>'+f("مخاطب، لحن و هویت بصری","Audience, voice & brand")+'</summary>'+
 text("audience",f("مخاطب","Audience"),p.audience)+
 area("voice",f("لحن و سبک روایت","Voice and delivery"),p.voice,2)+text("brand",f("هویت بصری","Visual identity"),p.brand)+
 text("avoid",f("محدودیت‌های محتوا","Editorial limits"),p.avoid)+area("topics",f("موضوعات تقویم","Calendar ideas"),p.topics.join("\n"))+'</details>'+
 '<div id="profilePending" hidden><span role="status">'+f("تغییرات ذخیره نشده","Unsaved settings")+'</span>'+button("profileUndo",f("برگرداندن مقادیر","Reset changes"))+'</div>'+
 '<div class="tags">'+button("save",create?f("ساخت کانال محلی","Create local profile"):f("ذخیره","Save"),true)+(create?button("new",f("انصراف","Cancel")):"")+'</div>')+
 (create?card(f("انتخاب شناسه","Profile ID"),note(f("این شناسه فقط برای پوشهٔ محلی کانال است. با حرف انگلیسی کوچک شروع کن. فقط حروف کوچک، عدد، خط فاصله و زیرخط مجاز است.","Start with a lowercase ASCII letter. Use lowercase letters, digits, hyphens or underscores."))):
 card(f("ورود آمار برای ","Import for ")+esc(p.name),
 note(f("فایل جدول ویدیوها از YouTube Studio را انتخاب کن. تاریخ‌ها باید دقیقاً با بازهٔ گزارش یکسان باشند.","Use the video table from YouTube Studio. Match the report dates exactly."))+
 inputFile("metrics","CSV / JSON · UTF-8")+grid(text("from",f("از","From"),start,"date"),text("to",f("تا","To"),end,"date"))+
 select("fallback",f("اگر ستون نوع محتوا وجود ندارد","If content type is missing"),Object.fromEntries(["unknown","long","short","live","post"].map(k=>[k,format(k)])))+
 '<label><input id="replace" type="checkbox"> '+f("جایگزینی آمار قبلی همین بازه","Replace existing data for this interval")+'</label>'+
 button("import",f("پیش‌نمایش ورود آمار","Preview import"),true)+note(f("نمونه ستون‌ها","Example fields"))+pre("title,format,views,gained,lost,impressions,ctr,hours,avg_pct,published,first24")+
 note(f("شناسه یا عنوان و بازدید لازم است. برای ساعت پیشنهادی، زمان انتشار و بازدید ۲۴ ساعت اول را وارد کن. برای مقایسهٔ ویدیوهای هم‌طول، ستون‌های duration و avd را به ثانیه یا دقیقه و ثانیه وارد کن.","Title or ID and views are required. Supply published time and first24 for slot comparisons. Use duration and avd in seconds or mm:ss for similar-length comparisons."))))+'</div>';
 const heading=$("#view h1").closest(".row");
 heading.classList.add("uxSettings");
 if(!create)heading.insertAdjacentHTML("beforeend",act("new","plus",f("افزودن کانال","Add channel"),"primary"));
 const editor=$("#save").closest(".card"),status=$("#profilePending");
 const controls=Array.from(editor.querySelectorAll("input,textarea,select"));
 let baseline=new Map(controls.map(el=>[el,el.value]));
 const changed=()=>editor.isConnected&&controls.some(el=>baseline.get(el)!==el.value);
 const display=()=>{
  const edited=changed();status.hidden=!edited;
  for(const el of controls){
   const label=el.closest("label,.pickField");
   if(label)label.classList.toggle("profileEdited",baseline.get(el)!==el.value)
  }
 };
 editor.addEventListener("input",display);editor.addEventListener("change",display);
 settings.changed=changed;
 on("profileUndo",()=>{
  if(!leaveSettings())return;
  for(const el of controls)el.value=baseline.get(el);
  choices.mount();display();$("#name").focus()
 });
 on("new",()=>{if(!leaveSettings())return;settings(!create);choices.mount();$(create?"#new":"#slug")?.focus()});
 on("save",async saveButton=>{const id=create?val("slug"):slug;
 const fields=Object.fromEntries(["name","zone","channel_id","wpm","audience","brand","voice","avoid","topics"].map(k=>[k,val(k)]));
 fields.lang=val("plang");
 const form=editor.parentElement;
 form.inert=heading.inert=true;
 try{
 try{
  await call(create?"create":"profile",create?fields:{...fields,expected_profile:original},id)
 }catch(e){
  if(!saveButton.isConnected)return;
  if(!create&&e.review&&e.review.slug===slug){
   profileChanges(original,e.review,fields,merged=>{
    original=e.review;
    baseline=new Map(controls.map(el=>{
     const v=original[el.id==="plang"?"lang":el.id];
     return [el,Array.isArray(v)?v.join("\n"):String(v??"")]
    }));
    for(const [k,value] of Object.entries(merged))$("#"+(k==="lang"?"plang":k)).value=value;
    choices.mount();display();$("#save").focus();
    toast(f("فرم آماده است. هنوز ذخیره نشده.","Form updated. Still unsaved."))
   });
   return
  }
  throw e
 }
 if(!saveButton.isConnected)return;
 baseline=new Map(controls.map(el=>[el,el.value]));display();
 if(await load(true,{owner:id,window:"",resetChart:true}))toast(f("ذخیره شد","Saved"))
 }finally{form.inert=heading.inert=false}
 });
 on("import",async trigger=>{
  if(!leaveSettings())return;
  const owner=slug,source=$("#metrics").files[0],form=editor.parentElement;
  const params={start:val("from"),end:val("to"),format:val("fallback"),replace:$("#replace").checked,channel_id:p.channel_id};
  form.inert=heading.inert=true;
  try{
   params.text=await file("metrics");
   if(!trigger.isConnected||owner!==slug)return;
   const review=await call("import_preview",params,owner);
   if(trigger.isConnected&&owner===slug)reviewImport(review,source.name,params,owner,trigger)
  }catch(e){if(trigger.isConnected&&owner===slug)throw e}
  finally{form.inert=heading.inert=false}
 })
}
on("channel",async el=>{
 const owner=el.value;
 try{
  if(!leaveSettings()||page===11&&!productionDesk.leave()||page===8&&todayDesk.canLeave&&!todayDesk.canLeave())return;
  await flushDraft();
  await load(true,{owner,home:true,window:"",resetChart:true})
 }finally{if(el.value!==slug){el.value=slug;choices.mount()}}
},"onchange");
async function changeInterface(){
 const choice=await uiLocale.choose();
 if(!choice||choice===uiLocale.choice)return false;
 if(!leaveSettings())return;
 if(page===11&&!productionDesk.leave())return;
 if(page===8&&todayDesk.canLeave&&!todayDesk.canLeave())return;
 const view=page===11?$("#view"):null;
 if(view){view.setAttribute("aria-busy","true");view.inert=true}
 try{
  await flushDraft();
  const language=await uiLocale.prepare(choice);
  if(page===9)dataCenter.restoreAccuracy?.();
  if(!await load(false,{language,resume:page===11?productionDesk.monitorView?.():null}))return false;
  if(deskMode==="main")await call("interface_language",{locale:choice});
  else try{sessionStorage.setItem("uca-interface",choice)}catch{}
  return true
 }finally{if(view?.isConnected){view.removeAttribute("aria-busy");view.inert=false}}
}
on("lang",changeInterface);
on("stop",async()=>{if(!leaveSettings())return;if(page===11&&!productionDesk.leave())return;if(confirm(data.rehearsal?f("تمرین پایان یابد؟ همهٔ نوشته‌های تمرینی از حافظه پاک می‌شوند.","End rehearsal and discard all temporary work?"):deskMode==="main"?f("برنامه متوقف شود؟ تمرین‌های موقت این اجرا هم پاک می‌شوند.","Stop the app and discard this session’s temporary practice work?"):f("برنامه متوقف شود؟","Stop the local server?"))){await flushDraft();await call("stop");document.body.innerHTML='<main>'+f("برنامه متوقف شد. می‌توانی این پنجره را ببندی.","Stopped. You can close this tab.")+'</main>'}});
let syncBusy=false;
const ytWords=()=>f({views:"بازدید",hours:"ساعت تماشا",net:"مشترک خالص",gained:"جذب",lost:"ریزش",comments:"نظر",shares:"اشتراک‌گذاری",likes:"پسند",per1k:"جذب در هزار",ctr:"نرخ کلیک ٪",countries:"کشورها",traffic:"مسیر ورود",audience:"وضعیت اشتراک",devices:"دستگاه‌ها"},{views:"Views",hours:"Hours",net:"Net subscribers",gained:"Gained",lost:"Lost",comments:"Comments",shares:"Shares",likes:"Likes",per1k:"Gained per 1k",ctr:"CTR %",countries:"Countries",traffic:"Traffic",audience:"Subscriber status",devices:"Devices"});
function mountYoutube(){
 if(slug==="demo"||![0,5].includes(page))return;
 const c=data.connection,r=data.report;
 if(!c){
  $("#view").insertAdjacentHTML("afterbegin",note(f("برای اتصال مستقیم، نسخهٔ جدید را از Start.cmd اجرا کن.","Launch Start.cmd to use the updated connection service.")));return
 }
 const id=data.profile.channel_id;
 const durationChoices=f({"7":"۷ روز","28":"۲۸ روز","90":"۹۰ روز",custom:"تاریخ دلخواه"},{"7":"7 days","28":"28 days","90":"90 days",custom:"Custom range"});
 const active=c.connected;
 const fetchDays=r?.api_version&&[7,28,90].includes(r.calendar_days)&&r.key===c.window?r.calendar_days:c.days;
 const connect=act("ytConnect","play",c.linked?f("تأیید مجدد","Reconnect"):f("اتصال به یوتیوب","Connect YouTube"),active?"":"primary");
 const choose=inputFile("ytClient",f("فایل محلی Desktop app گوگل","Local Google Desktop app JSON"),".json");
 const client=!c.configured?choose:'<details><summary>'+f("استفاده از فایل اتصال دیگر","Use another local client file")+'</summary>'+choose+'</details>';
 let tools="",config="",notice="";
 if(active){
  tools+=act("ytRefresh","refresh",f("تازه‌سازی آمار","Refresh data"),"primary");
  tools+='<div class="periodPicker fetchDays" title="'+f("مدت گزارش جدید","Period for the next refresh")+'"><select id="ytPeriod" aria-label="'+f("مدت گزارش جدید","Refresh period")+'">'+Object.entries(durationChoices).map(([v,s])=>'<option value="'+v+'" '+(String(fetchDays)===v?'selected':'')+'>'+s+'</option>').join("")+'</select></div>';
  config+='<label class="prior"><input id="ytPrior" type="checkbox" checked> '+f("دریافت دورهٔ قبلی برای مقایسه","Include preceding period")+'</label>';
  config+='<div class="fields">'+select("ytInterval",f("تازه‌سازی خودکار","Auto sync"),f({0:"خاموش",60:"هر ساعت",360:"هر ۶ ساعت",1440:"روزانه"},{0:"Off",60:"Hourly",360:"Every 6 hours",1440:"Daily"}),String(c.interval))+
   select("ytDays",f("دورهٔ خودکار","Auto period"),Object.fromEntries(Object.entries(durationChoices).filter(([k])=>k!=="custom")),String(c.days))+'</div>'+button("ytSchedule",f("ثبت تنظیمات","Apply schedule"),true);
  config+=note(f("به‌روزرسانی خودکار فقط در زمان اجرای برنامه فعال است. بستن تب، برنامه را متوقف نمی‌کند.","Automatic updates run while this app is running, even if its tab is closed."));
  if(c.next)config+=note(f("نوبت بعدی","Next run")+" · "+stampLocal(1000*c.next));
  config+=client
 }else if(id){
  if(c.configured)tools+=connect;
  else notice+='<div class="card">'+client+connect+'</div>';
  if(!c.error)notice+=note(f("با تأیید مجوز خواندن در گوگل، آمار کانال را دریافت کن. فایل و مجوز روی همین کامپیوتر می‌ماند.","Authorize read-only access to fetch channel data. Credentials stay on this computer."))
 }else notice+=note(f("فقط برای اتصال مستقیم به یوتیوب، شناسهٔ کانال (UC) را در «کانال و تنظیمات» ذخیره کن.","Only a direct YouTube connection requires the channel ID (UC) in Channel settings."));
 if(active||c.linked){
  config+='<div class="tags">'+(active?connect:"")+button("ytRemove",f("قطع اتصال محلی","Disconnect locally"))+'</div>'+
    note(f("گزارش‌ها محفوظ می‌مانند. برای لغو مجوز در حساب گوگل، برنامه را در بخش اتصال‌های حساب حذف کن.","Reports are retained. For Google-side revocation, remove the app in Google Account connections."));
  if(!active&&c.configured)config+=client;
  const title=f("تنظیمات اتصال و همگام‌سازی","Connection and automatic updates");
  tools+='<details class="setup"><summary aria-label="'+title+'" title="'+title+'">'+icon("sliders")+'</summary><div class="card config"><h3>'+title+'</h3><bdi class="small">'+esc(id)+'</bdi>'+config+'</div></details>'
 }
 if(c.error)notice+='<div class="banner">'+(c.error==="reconnect"?f("مجوز گوگل منقضی یا لغو شده. دوباره وصل شو.","Authorization expired. Reconnect."):f("آخرین دریافت کامل نشد. آخرین آمار ذخیره‌شده را می‌بینی.","Refresh incomplete. Showing your last saved data."))+(c.detail?" · "+esc(c.detail):"")+'</div>';
 $("#syncSpot").innerHTML='<div class="ytPanel">'+tools+'</div>';
 let controls="";
 if(active)controls='<div id="ytDates" hidden>'+grid(text("ytFrom",f("از","From"),r?.start||"","date"),text("ytTo",f("تا","To"),r?.end||"","date"))+'</div>';
 if(r){
  const options=Object.fromEntries(r.windows.filter(k=>{
   const [a,b,t]=k.split("_");
   return k!==r.key&&r.sources[k]===r.source&&(t==="api")===!!r.api_version&&dayNumber(b)-dayNumber(a)===dayNumber(r.end)-dayNumber(r.start)&&(b<r.start||a>r.end)
  }).map(k=>[k,intervalTitle(k)]));
  const compare=Object.keys(options).length?'<div class="compareControls">'+select("ytOther",f("مقایسهٔ بازه با","Compare period with"),options,r.prior_key)+button("ytCompare",f("مقایسه","Compare periods"))+'</div>':"";
  const analysis=act("ytAnalysis","spark",r.analysis_state==="stale"?f("به‌روزرسانی تحلیل محلی","Update local analysis"):f("اجرای تحلیل کامل","Run full analysis"));
  if(page===0){
   if(!$("#review"))$(".periodActions").insertAdjacentHTML("beforeend",analysis);
   if(compare||$("#review"))$("#periodPanel").insertAdjacentHTML("beforeend",'<div class="analysisControls">'+compare+($("#review")?analysis:"")+'</div>')
  }else controls+='<div class="analysisControls">'+compare+analysis+'</div>'
 }
 const bar='<div id="ytMessage" role="status" aria-live="polite"></div>';
 ($("#view .uxSettings")||$("#view")).insertAdjacentHTML($("#view .uxSettings")?"afterend":"afterbegin",'<div class="ytStatus">'+bar+controls+notice+'</div>'+(c.current&&page===0?currentBlock(c):""));
 if(c.current&&page===0)bindLocalCounters();
 if(r&&page===0){
  let extra="";
  if(r.api_version){
   const s=r.channel_stats;
   extra+='<div class="tags">'+["likes","comments","shares"].map(k=>ytWords()[k]+" "+num(s[k])).join(" · ")+'</div>';
   for(const [k,rows] of Object.entries(r.breakdowns||{})){
    extra+='<details><summary>'+esc(ytWords()[k])+'</summary>'+(rows.length?table(f(["گروه","بازدید","ساعت تماشا"],["Group","Views","Hours"]),rows.slice(0,20).map(i=>[esc(i.label),num(i.views),num(i.hours)])):note(f("داده در دسترس نبود.","No data.")))+'</details>';
   }
  }
  if(r.api_version&&r.daily?.length)extra+='<details><summary>'+f("روند روزانه","Daily results")+'</summary>'+table(f(["روز","بازدید","دقیقه تماشا","جذب","ریزش","خالص"],["Day","Views","Minutes","Gained","Lost","Net"]),r.daily.map(d=>['<bdi>'+esc(d.day)+'</bdi>',num(d.views),num(d.estimatedMinutesWatched),num(d.subscribersGained),num(d.subscribersLost),num(d.subscribersGained-d.subscribersLost)]))+'</details>';
  if(r.api_version&&r.groups.all.items.length)extra+='<details><summary>'+f("شمارنده‌های کل عمر ویدیوها هنگام دریافت","Video lifetime counts at retrieval")+'</summary>'+table(f(["عنوان","بازدید","پسند","نظر"],["Title","Views","Likes","Comments"]),r.groups.all.items.map(i=>[esc(i.title),num(i.lifetime?.viewCount),num(i.lifetime?.likeCount),num(i.lifetime?.commentCount)]))+'</details>';
  const opts=Object.fromEntries(r.groups.all.items.filter(v=>v.format!=="post"&&/^[\w-]{11}$/.test(v.id)).map(v=>[v.id,v.title]));
  if(active&&Object.keys(opts).length)extra+=select("ytVideo",f("بررسی ویدیو","Video detail"),opts)+'<div class="tags">'+act("openPerformance","pulse",f("تحلیل این ویدیو","Analyze video"),"primary")+button("ytCurve",f("دریافت ماندگاری","Fetch retention"))+button("ytComments",f("خواندن نظرات اخیر","Read recent comments"))+(data.assistant_v2?button("ytThreads",f("نظرها و پاسخ‌ها","Threads and replies")):"")+'</div>';
  if(active&&!hasMediaCache&&Object.keys(opts).length)extra+='<label class="coverImport">'+f("برای نمایش خودکار تصاویر، برنامه را یک بار با Start.cmd باز کن. برای همین تب هم می‌توانی تصویرهای محلی را انتخاب کنی.","Restart with Start.cmd for automatic thumbnails, or choose local images for this tab.")+'<input id="coverFiles" type="file" multiple accept=".img,.jpg,.jpeg,.webp,.avif"></label>';
  if(extra)$("#insights").insertAdjacentHTML("beforeend",card(f("جزئیات یوتیوب","YouTube details"),extra));
  if(!hasMediaCache)attachLocalCovers();
 }
 const guard=fn=>async()=>{
  if(syncBusy||!leaveSettings())return;
  syncBusy=true;
  const oldSlug=slug, node=$("#ytMessage");
  const controls=$$(".ytPanel button, .ytPanel select, #ytCurve, #ytComments, #channel, #lang, nav button, #moreList button, #window, #view button, #view textarea, #view input, #stop");
  const prev=controls.map(el=>el.disabled);
  controls.forEach(el=>el.disabled=true);
  try{
   node.textContent=f("در حال پردازش…","Working…");await fn(node);
   if(slug===oldSlug)node.textContent=""
  }catch(e){
   node.textContent=e.message;
   if(slug===oldSlug){
    const c=await call("yt_status").catch(()=>null);
    if(c&&(data.connection.connected!==c.connected||data.connection.error!==c.error||data.connection.attempt!==c.attempt)){data.connection=c;render()}
   }
   throw e
  }finally{controls.forEach((el,i)=>el.disabled=prev[i]);syncBusy=false}
 };
 const refresh=async(node,initial=false)=>{
   const period=initial?"28":val("ytPeriod");
   const fields={online:true,days:period==="custom"?28:Number(period),compare:initial||$("#ytPrior").checked};
   if(period==="custom"){fields.start=val("ytFrom");fields.end=val("ytTo");if(!fields.start||!fields.end)throw Error(f("هر دو تاریخ لازم است.","Both dates are required."))}
   node.textContent=f("در حال دریافت آمار فقط‌خواندنی از گوگل…","Fetching read-only data…");
   const rec=await call("yt_refresh",fields);
   win=rec.window;chartKey="views";fmt="all";page=0;await load();
   toast(f("آخرین روز گزارش  ","Available through ")+rec.as_of)
 };
 on("ytPeriod",el=>{$("#ytDates").hidden=el.value!=="custom";if(!$("#ytDates").hidden)$("#ytFrom").focus()},"onchange");
 on("ytConnect",guard(async node=>{
   const fields={online:true};
   if($("#ytClient")?.files.length){
    try{fields.client=JSON.parse(await file("ytClient"))}catch{throw Error(f("فایل JSON کلاینت دسکتاپ را بررسی کن.","Check the Desktop app JSON."))}
    $("#ytClient").value=""
   }else if(!c.configured)throw Error(f("فایل اتصال دسکتاپ را انتخاب کن.","Select the Desktop app JSON."));
   node.textContent=f("در پنجرهٔ گوگل کانال درست و دو مجوز خواندن را تأیید کن.","Select the right channel and allow both read permissions in Google.");
   await call("yt_connect",fields);
   try{await refresh(node,true)}catch(e){await load();throw e}
 }));
 on("ytRefresh",guard(refresh));
 on("ytRemove",guard(async()=>{
  if(!confirm(f("مجوز محلی این کانال پاک و همگام‌سازی متوقف شود؟","Remove this local grant and stop sync?")))return;
  await call("yt_disconnect");await load()
 }));
 on("ytSchedule",guard(async()=>{await call("yt_schedule",{minutes:Number(val("ytInterval")),days:Number(val("ytDays"))});await load();toast(f("تنظیمات ذخیره شد","Settings saved"))}));
 on("ytAnalysis",guard(async()=>{const z=await call("analyze",{window:r.key});await load();await showReview(z.name)}));
 on("ytCompare",guard(async()=>{
  const z=await call("compare",{window:r.key,other:val("ytOther")});
  result(card(f("مقایسهٔ دوره‌ها","Period comparison"),note(intervalTitle(z.first)+" / "+intervalTitle(z.second))+table(f(["قالب","شاخص","انتخابی","مقایسه","تفاوت"],["Format","Metric","Current","Other","Change"]),z.rows.map(i=>[format(i.format),esc(ytWords()[i.metric]),num(i.value),num(i.prior),num(i.change)]))))
 }));
 on("openPerformance",()=>{if(typeof performancePage==="function")performancePage.selected={slug,id:val("ytVideo")};page=7;render();window.scrollTo(0,0)});
 on("ytThreads",guard(async()=>{
  if(!confirm(f("حداکثر ۲۰ درخواست عمومی برای نظرها و پاسخ‌ها، به‌علاوهٔ بررسی مالکیت ویدیو. ادامه می‌دهی؟","Up to 20 public comment requests plus video ownership checks. Continue?")))return;
  const owner=slug,video=val("ytVideo");
  const batch=await call("yt_detail",{window:r.key,online:true,mode:"conversations",video});
  if(owner===slug&&data.report?.key===r.key)await window.channelAssistant.open("comments",batch);
 }));
 for(const [id,mode] of [["ytComments","comments"],["ytCurve","retention"]])on(id,guard(async()=>{
  const z=await call("yt_detail",{window:r.key,online:true,mode,video:val("ytVideo")});
  if(z.comments){
   result(card(f("تا ۱۰۰ نظر اخیر","Up to 100 recent top-level comments"),z.comments.map(t=>'<p dir="auto">'+esc(t)+'</p>').join("")||note(f("نظری موجود نیست.","No comments.")))+(z.comments.length?act("tdUseComments","chat",f("بررسی محلی نظرها","Review locally")):""));
   const fromVideo=val("ytVideo");
   on("tdUseComments",()=>{todayDesk.comments={owner:slug,video:fromVideo,text:z.comments.map(t=>t.replace(/\s+/g," ")).join("\n")};todayDesk.next="sources";$("#nav8").click()});return
  }
  const id="curve-"+z.video+"-"+z.start+"-"+z.end+".json";
  const item={id,video:z.video,title:r.groups.all.items.find(t=>t.id===z.video)?.title||z.title||z.video,duration:z.duration,start:z.start,end:z.end,count:z.curve.length};
  data.curves=[item,...data.curves.filter(t=>t.id!==id)];
  const open=button("linkCurve",f("تطبیق با زیرنویس","Match with subtitles"));
  const samples=table(f(["درصد پیشرفت","ثانیه","تماشای نسبی"],["Playback","Seconds","Watch ratio"]),z.curve.filter((v,i)=>i===0||i%5===4||i===z.curve.length-1).map(([x,y])=>[num(100*x,"%"),num(z.duration?z.duration*x:null),num(100*y,"%")]));
  const analysis=z.duration&&z.curve.length>=2?retentionCard(await call("retention",{curve_id:id}),open):open+note(f("برای تحلیل، مدت و حداقل دو نقطه لازم است.","Analysis needs a duration and two observations."));
  result(analysis+card(f("نمونه‌های نمودار","Curve samples"),samples));
  on("linkCurve",()=>{selectedCurve=id;page=2;render()})
 }))
}
// Refresh counts independently. An open source, result, picker or form is not an
// excuse to lose an edit, reset a chart or stop showing new local readings.
let autoRead=null,interaction=0;
for(const event of ["pointerdown","keydown","input","change","wheel","touchstart"])
 document.addEventListener(event,()=>{++interaction},{capture:true,passive:true});
function freeOverview(){
 return !$("#quickDialog").open&&!choices.active()&&!$(".setup[open]")&&$("#ytPeriod")?.value!=="custom"&&
  !$("#result")?.innerHTML&&!$("#view details[open]")&&!$("#view :focus")&&!$("dialog[open]")&&
  !$("#ytClient")?.files?.length&&scrollY<90
}
async function checkLocalOverview(){
 if(syncBusy||blockingLoad||page!==0||!data?.connection||document.hidden||autoRead===$("#view")||$("#refreshLocalCounters")?.disabled)return;
 const view=autoRead=$("#view"),ctx=readContext(),before=interaction;
 try{
  const c=await call("yt_status",{},ctx.owner);
  if(!ctx.valid(c)||document.hidden)return;
  applyReading(c);
  const old=data.connection;
  if(c.last===old.last&&c.error===old.error&&c.connected===old.connected){$("#localPending")?.remove();return}
  const changed=c.last!==old.last;
  const target=changed&&(!win||win===old.window)?c.window||win:win;
  const safe=()=>ctx.valid(c)&&!document.hidden&&interaction===before&&freeOverview();
  if(safe()&&await load(false,{window:target,guard:safe}))return;
  if(!ctx.valid(c))return;
  let el=$("#localPending");
  if(!el){
   $(".ytStatus").insertAdjacentHTML("afterend",'<div id="localPending" class="tags" role="status"><span></span>'+button("localReportOpen",f("بازخوانی صفحه","Reload dashboard"))+'</div>');
   el=$("#localPending")
  }
  el.querySelector("span").textContent=changed?f("گزارش تازه روی دستگاه آماده است. بازخوانی، انتخاب‌های موقت این صفحه را می‌بندد.","New report on device. Reloading clears temporary selections on this page."):f("وضعیت اتصال تغییر کرده است.","Connection status changed.");
  on("localReportOpen",async()=>{if(!syncBusy&&!blockingLoad&&view.isConnected)await load(false,{window:target})})
 }catch{
  if(ctx.valid()&&$("#counterReadStatus"))$("#counterReadStatus").textContent=f("بازخوانی ممکن نشد. آخرین ثبت قبلی را می‌بینی.","Cannot reload. Showing the previous reading.")
 }finally{if(autoRead===view)autoRead=null}
}
setInterval(checkLocalOverview,45000);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)checkLocalOverview()});

document.addEventListener("pointerdown",e=>{
 const panel=$(".setup[open]");
 if(panel&&!panel.contains(e.target)&&!e.target.closest(".choiceBox,.choiceVeil"))panel.open=false
});
document.addEventListener("keydown",e=>{
 const panel=$(".setup[open]");
 if(e.key==="Escape"&&panel){panel.open=false;panel.querySelector("summary").focus()}
});
// One searchable, keyboard-accessible picker for every form and dynamic report.
// Native selects retain the value, option order and original change handlers.
const choices=(()=>{
 let open=null,serial=0;
 const toggles=new WeakMap();
 const fold=value=>String(value??"").normalize("NFKC").toLowerCase()
  .replace(/[يى]/g,"ی").replace(/ك/g,"ک").replace(/[أإآٱ]/g,"ا").replace(/[ةۀ]/g,"ه")
  .replace(/[\u064B-\u065F\u0670\u0640\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g,"")
  .replace(/[۰-۹٠-٩]/g,d=>String(d.charCodeAt(0)&15)).replace(/[–—−]/g,"-").replace(/٪/g,"%");
 const compact=s=>fold(s).replace(/\s/g,"");
 // Persian keywords start at a word boundary. Keep joined spellings and ZWNJ variants.
 const matchesText=(value,query)=>{
  const raw=String(value??""),parts=fold(query).trim().split(/\s+/).filter(Boolean);
  if(!parts.length)return true;
  const joined=compact(raw);
  let words;
  return parts.every(q=>{
   if(!/\p{Script=Arabic}/u.test(q))return joined.includes(q);
   words??=fold(raw.replace(/\u200c/g," ")).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
   const needle=q.replace(/[^\p{L}\p{N}]/gu,"");
   return needle&&words.some((w,i)=>{
    if(w.startsWith(needle))return true;
    if(!needle.startsWith(w))return false;
    for(let j=i+1;j<words.length&&w.length<needle.length;j++)w+=words[j];
    return w.startsWith(needle)
   })
  })
 };
 const isPeriod=id=>id==="window"||id==="ytOther"||id==="perfWindow";
 const videoPick=id=>id==="simVideo"||id==="pdPairLeft"||id==="pdPairRight"||id==="pdVideo"||id==="ytVideo"||id==="perfVideo"||id==="tdVideo"||id==="lhVideo"||id.startsWith("tdLink");
 const label=s=>s.getAttribute("aria-label")||s.labels?.[0]?.firstChild?.textContent?.trim()||f("انتخاب گزینه","Choose an option");
 const initials=s=>(s.match(/[A-Z]/g)?.slice(0,2).join("")||Array.from(s)[0]||"").toUpperCase();
 function describe(s,option,items){
  const key=s.id,v=option.value,name=option.watchCurve?.title||option.label;
  let sub="",alias=v,art="";
  if(key==="channel"){
   art='<span class="choiceAvatar" dir="auto">'+esc(initials(name))+'</span>';
   sub=v==="demo"?f("کانال آزمایشی","Demo channel"):v;
  }else if(key==="watchChoice"&&option.watchCurve){
   const curve=option.watchCurve;
   art=videoThumbnail(curve.id,curve.format);
   sub=format(curve.format)+" · \u2066"+curve.start+" → "+curve.end+"\u2069";
   alias=curve.id+" "+curve.format;
  }else if(videoPick(key)){
   const item=key==="perfVideo"||key==="simVideo"?option.videoItem:items.get(v);
   const id=item?.id||v;
   art=/^[\w-]{11}$/.test(id)?videoThumbnail(id,item?.format):icon("play");
   if(item)sub=format(item.format)+" · "+nf(item.views)+" "+f("بازدید","views");
   if(option.pairHint)sub=option.pairHint.sub;
   alias=(option.pairHint?.format||item?.format||"")+" "+id;
  }else if(isPeriod(key)){
   const [start,end]=v.split("_");
   art=icon("calendar",18);
   sub=nf(dayNumber(end)-dayNumber(start)+1)+f(" روز"," days")+" · \u2066"+start+" – "+end+"\u2069";
  }else if(key==="ytPeriod"||key==="ytDays"){
   art=icon(v==="custom"?"pen":"calendar",18);
   if(v!=="custom")alias=v+" days روز";
  }else if(key==="ytInterval"){
   art=icon("clock",18);
   alias=v==="0"?"خاموش off":v+" min "+Number(v)/60+" hours ساعت";
  }else if(key==="plang"){
   art=icon("world",18);
   alias=v==="fa"?"fa فارسی persian farsi":"en english انگلیسی";
  }else if(key==="fallback")art=icon("play",18);
  const fields=[name,sub,alias];
  return {option,name,sub,art,fields}
 }
 function sync(s){
  const b=toggles.get(s);
  if(!b)return;
  const text=s.selectedOptions[0]?.label||f("انتخاب کن","Select");
  b.disabled=s.disabled||!s.options.length;
  b.setAttribute("aria-label",label(s)+f("، ",", ")+text);
  b.querySelector(".choiceValue").textContent=text;
  if(videoPick(s.id)&&b.dataset.video!==s.value){
   b.dataset.video=s.value;
   b.querySelector(".videoThumb")?.remove();
   const item=s.id==="perfVideo"?s.selectedOptions[0]?.videoItem:data.report?.groups.all.items.find(v=>v.id===s.value);
   const id=item?.id||s.value;
   if(/^[\w-]{11}$/.test(id))b.insertAdjacentHTML("afterbegin",videoThumbnail(id,item?.format))
  }
  if(open?.s===s&&b.disabled)close(false)
 }
 function upgrade(s){
  // Body-level choice popups are inert behind the open assistant dialog.
  if(s.id==="caVoiceVideo"||s.closest("#firstDraft,#aiHub,#contentStudio"))return;
  if(toggles.has(s)){sync(s);return}
  if(!s.id)s.id="choice-"+(++serial);
  const b=document.createElement("button");
  b.type="button";b.id="pick-"+s.id;
  b.className="choiceButton";b.dataset.for=s.id;
  b.setAttribute("aria-haspopup","dialog");
  b.setAttribute("aria-expanded","false");
  b.innerHTML=(s.id==="window"?icon("calendar",17):"")+'<span class="choiceValue" dir="auto"></span>'+icon("down",16);
  if(s.id==="channel"){
   b.querySelector(".choiceValue").id="channelName"
  }
  s.hidden=true;
  s.after(b);
  toggles.set(s,b);sync(s);
  s.addEventListener("change",()=>sync(s));
  b.addEventListener("click",()=>open?.s===s?close(true):show(s,b));
  b.addEventListener("keydown",e=>{
   if(e.ctrlKey||e.metaKey||e.altKey||e.isComposing)return;
   if(e.key==="ArrowDown"||e.key==="ArrowUp"){
    e.preventDefault();show(s,b)
   }else if(e.key.length===1&&e.key!==" "){
    e.preventDefault();show(s,b,e.key)
   }
  })
 }
 function close(restore=true){
  if(!open)return;
  const {b,box,veil,events}=open;
  open=null;
  events.abort();
  b.setAttribute("aria-expanded","false");
  b.removeAttribute("aria-controls");
  box.remove();veil.remove();
  document.documentElement.classList.remove("choiceSheet");
  if(restore&&b.isConnected&&!b.disabled)b.focus({preventScroll:true})
 }
 function commit(entry){
  if(!open||!entry||entry.option.disabled)return;
  const {s,b}=open;
  const next=entry.option.index;
  close();
  if(s.disabled||next<0||next===s.selectedIndex)return;
  s.selectedIndex=next;sync(s);
  s.dispatchEvent(new Event("input",{bubbles:true}));
  s.dispatchEvent(new Event("change",{bubbles:true}));
  requestAnimationFrame(()=>{
   if(document.activeElement===document.body)document.getElementById(b.id)?.focus({preventScroll:true})
  })
 }
 function place(){
  if(!open)return;
  const {box,b,veil,total}=open;
  if(!b.isConnected||!b.getClientRects().length){close(false);return}
  const v=window.visualViewport;
  const w=v?.width||document.documentElement.clientWidth,h=v?.height||innerHeight;
  const x=v?.offsetLeft||0,y=v?.offsetTop||0;
  const a=b.getBoundingClientRect();
  const sheet=w<=600||h<340;
  document.documentElement.classList.toggle("choiceSheet",sheet);
  veil.hidden=!sheet;box.classList.toggle("sheet",sheet);
  const wide=videoPick(open.s.id),dates=isPeriod(open.s.id);
  const width=sheet?w:Math.min(w-24,Math.max(wide?510:dates?354:300,Math.min(wide?736:440,a.width)));
  let left=x,top;
  box.style.width=width+"px";
  // Keep the search field still while a bottom sheet or upward menu filters.
  function size(maxHeight,anchored){
   box.style.maxHeight=maxHeight+"px";
   box.style.minHeight="0";
   if(!anchored)return;
   if(open.rows.length===total||!open.fullHeight)open.fullHeight=box.offsetHeight;
   else box.style.minHeight=Math.min(maxHeight,open.fullHeight)+"px"
  }
  if(sheet){
   size(Math.min(570,h-12),true);
   top=y+h-box.offsetHeight
  }else{
   if(a.bottom<y||a.top>y+h){close(false);return}
   const below=y+h-a.bottom-20,above=a.top-y-20;
   const needed=Math.min(393,103+total*(wide||dates||open.s.id==="channel"?67:45));
   const up=below<needed&&above>below;
   size(Math.min(wide?536:454,Math.max(145,up?above:below)),up);
   left=Math.max(x+12,Math.min(x+w-width-12,document.dir==="rtl"?a.right-width:a.left));
   top=up?a.top-box.offsetHeight-8:a.bottom+8;
   top=Math.max(y+8,Math.min(y+h-box.offsetHeight-8,top))
  }
  box.style.left=left+"px";box.style.top=top+"px"
 }
 function highlight(text,query){
  if(!query)return esc(text);
  // Mark the matching span without ever treating an option title as markup.
  const needle=compact(query);
  const start=compact(text).indexOf(needle);
  if(start<0||!needle)return esc(text);
  let length=0,from=-1,to=text.length,offset=0;
  for(const char of text){
   const count=compact(char).length;
   if(length===start&&count)from=offset;
   length+=count;offset+=char.length;
   if(length>=start+needle.length){to=offset;break}
  }
  return from<0?esc(text):esc(text.slice(0,from))+"<mark>"+esc(text.slice(from,to))+"</mark>"+esc(text.slice(to))
 }
 function show(s,b,initial=""){
  close(false);
  if(s.disabled||b.disabled)return;
  const events=new AbortController(),{signal}=events;
  const box=document.createElement("section"),veil=document.createElement("div");
  box.className="choiceBox";box.id="choiceBox";box.dir=document.dir;
  if(videoPick(s.id))box.classList.add("videoChoices");
  box.setAttribute("role","dialog");box.setAttribute("aria-label",label(s));
  veil.className="choiceVeil";veil.hidden=true;
  const items=new Map((s.id==="ytVideo"?data.report?.groups.all.items||[]:[]).map(v=>[v.id,v]));
  const entries=Array.from(s.options).filter(o=>!o.hidden).map(o=>describe(s,o,items));
  const placeholder=videoPick(s.id)?f("جستجو در عنوان ویدیوها","Search video titles"):
   s.id==="channel"?f("جستجوی کانال","Search channels"):
   isPeriod(s.id)?f("جستجوی تاریخ یا بازه","Search dates or periods"):f("جستجو در گزینه‌ها","Search options");
  const empty=f("گزینه‌ای پیدا نشد","No matching options");
  box.innerHTML='<div class="choiceTop"><strong>'+esc(label(s))+'</strong><span class="choiceCount" role="status" aria-live="polite"></span><button type="button" class="dismissChoice" aria-label="'+f("بستن","Close")+'">'+icon("x",18)+'</button></div>'+
   '<div class="choiceSearch">'+icon("search",19)+'<input type="text" role="combobox" autocomplete="off" autocapitalize="off" spellcheck="false" dir="auto" aria-expanded="true" aria-controls="choiceList" aria-autocomplete="list" aria-label="'+placeholder+'" placeholder="'+placeholder+'…"><button type="button" class="clearChoice" aria-label="'+f("پاک کردن جستجو","Clear search")+'" hidden>'+icon("x",16)+'</button></div>'+
   '<div id="choiceList" role="listbox" aria-label="'+esc(label(s))+'"></div><div class="choiceEmpty" hidden>'+icon("search",24)+'<strong>'+empty+'</strong><span>'+f("کلمهٔ دیگری را امتحان کن.","Try a different search.")+'</span></div>';
  document.body.append(veil,box);
  const input=box.querySelector("input"),list=box.querySelector("#choiceList"),clear=box.querySelector(".clearChoice");
  const state={s,b,box,veil,events,total:entries.length,rows:[],index:-1};
  open=state;
  b.setAttribute("aria-expanded","true");b.setAttribute("aria-controls",box.id);
  function focusRow(index,scroll=true){
   const old=list.children[state.index];
   if(old)old.classList.remove("current");
   state.index=index;
   const node=list.children[index];
   if(!node){input.removeAttribute("aria-activedescendant");return}
   node.classList.add("current");input.setAttribute("aria-activedescendant",node.id);
   if(scroll){
    const row=node.getBoundingClientRect(),area=list.getBoundingClientRect();
    if(row.top<area.top+5)list.scrollTop-=area.top+5-row.top;
    else if(row.bottom>area.bottom-5)list.scrollTop+=row.bottom-area.bottom+5
   }
  }
  function filter(){
   const q=input.value.trim(),parts=fold(q).split(/\s+/).filter(Boolean);
   state.rows=entries.filter(item=>parts.every(word=>item.fields.some(field=>matchesText(field,word))||
    (s.id==="ytVideo"&&word.length>=4&&compact(item.option.value).includes(word))));
   const rows=state.rows;
   clear.hidden=!input.value;
   box.querySelector(".choiceCount").textContent=nf(rows.length)+(q?" / "+nf(entries.length):"");
   box.querySelector(".choiceEmpty").hidden=!!rows.length;
   list.hidden=!rows.length;
   list.innerHTML=rows.map(({option,name,sub,art},i)=>
    '<div id="choice-row-'+i+'" role="option" aria-selected="'+option.selected+'" aria-disabled="'+option.disabled+'" data-row="'+i+'" class="choiceRow">'+
      (art?'<span class="choiceArt">'+art+'</span>':"")+'<span class="choiceCopy"><bdi>'+highlight(name,q)+'</bdi>'+
      (sub?'<small dir="auto">'+esc(sub)+'</small>':"")+'</span>'+(option.selected?icon("tick",18):"")+'</div>').join("");
   list.scrollTop=0;place();
   let index=q?-1:rows.findIndex(row=>row.option.selected&&!row.option.disabled);
   if(index===-1)index=rows.findIndex(row=>!row.option.disabled);
   focusRow(index)
  }
  function step(dir){
   const len=state.rows.length;
   for(let i=1;i<=len;i++){
    const next=(state.index+i*dir+len)%len;
    if(!state.rows[next].option.disabled){focusRow(next);break}
   }
  }
  function clearSearch(){input.value="";filter();input.focus({preventScroll:true})}
  clear.onclick=clearSearch;
  box.querySelector(".dismissChoice").onclick=()=>close();
  veil.addEventListener("click",()=>close(),{signal});
  list.onpointermove=e=>{
   if(e.pointerType==="touch")return;
   const node=e.target.closest("[data-row]");
   if(node&&node.getAttribute("aria-disabled")!=="true")focusRow(+node.dataset.row,false)
  };
  list.onmousedown=e=>{if(e.target.closest("[data-row]"))e.preventDefault()};
  list.onclick=e=>{
   const node=e.target.closest("[data-row]");
   if(node)commit(state.rows[+node.dataset.row])
  };
  input.oninput=filter;
  box.onkeydown=e=>{
   if(e.isComposing)return;
   if(e.key==="Escape"){e.preventDefault();e.stopPropagation();close();return}
   if(e.key==="Tab"){close();return}
   if(e.target!==input)return;
   if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();step(e.key==="ArrowDown"?1:-1)}
   if(e.key==="Enter"){e.preventDefault();commit(state.rows[state.index])}
   if((e.key==="Home"||e.key==="End")&&(!input.value||e.ctrlKey)){
    e.preventDefault();
    const enabled=row=>!row.option.disabled;
    focusRow(e.key==="Home"?state.rows.findIndex(enabled):state.rows.findLastIndex(enabled))
   }
  };
  document.addEventListener("pointerdown",e=>{
   if(e.target!==veil&&!box.contains(e.target)&&!b.contains(e.target))close(false)
  },{signal,capture:true});
  document.addEventListener("focusin",e=>{
   if(!box.contains(e.target)&&!b.contains(e.target))close(false)
  },{signal});
  let pending=false;
  const reposition=()=>{
   if(!pending){
    pending=true;
    requestAnimationFrame(()=>{pending=false;if(open===state){place();focusRow(state.index)}})
   }
  };
  window.addEventListener("resize",reposition,{signal});
  window.addEventListener("scroll",e=>{if(!(e.target instanceof Node)||!box.contains(e.target))reposition()},{signal,capture:true,passive:true});
  window.visualViewport?.addEventListener("resize",reposition,{signal});
  window.visualViewport?.addEventListener("scroll",reposition,{signal});
  input.value=initial;filter();input.focus({preventScroll:true});
  if(initial)input.setSelectionRange(initial.length,initial.length)
 }
 function mount(){
  if(open&&!open.b.isConnected)close(false);
  for(const s of $$("select"))upgrade(s)
 }
 // Support controls added by report actions and dialogs after the initial render.
 new MutationObserver(records=>{
  for(const r of records){
   if(r.target instanceof HTMLSelectElement){upgrade(r.target);continue}
   for(const node of r.addedNodes){
    if(node instanceof HTMLSelectElement)upgrade(node);
    else if(node.nodeType===1)node.querySelectorAll("select").forEach(upgrade)
   }
  }
  if(open&&(!open.s.isConnected||!open.b.isConnected))close(false)
 }).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:["disabled"]});
 return {mount,close,compact,matchesText,active:()=>!!open}
})();
uiLocale.boot().then(()=>{
 lang=uiLocale.base;
 return load(true,deskOwner?{owner:deskOwner,read:deskQuery.get("read")}:{})
}).catch(error);

// Competitor monitor. Rendering this page and filtering never touch Google.
async function rivalsPage(){
 const root=$("#view"), profile=slug,destination=radarDestination();
 if(slug==="demo"||!data.profile.channel_id){
  root.innerHTML=card(f("پایش رقبا","Competitors"),note(f("برای پایش، یک پروفایل با شناسهٔ کانال یوتیوب انتخاب کن.","Select a profile with a YouTube channel ID."))+button("rSettings",f("کانال و تنظیمات","Channel settings")));
  on("rSettings",()=>{page=5;render()});return
 }
 const current=()=>root.isConnected&&profile===slug;
 let r,busy=false,tab="list",period="day",filter="all",channel="all",limit=20;
 let query="",group="all",order="similarity",ascending=false;
 const connectionReady=()=>!!data.connection?.connected;
 const when=t=>t?stampLocal(t*1000):"—";
 const kind=k=>k==="direct"?f("مستقیم","Direct"):k==="indirect"?f("غیرمستقیم","Indirect"):f("کانال شما","Your channel");
 const kinds={direct:kind("direct"),indirect:kind("indirect")};
 const link=(x,video=false)=>'<a target="_blank" rel="noopener noreferrer" href="https://www.youtube.com/'+(video?"watch?v=":"channel/")+encodeURIComponent(x.id)+'"><bdi>'+esc(video?x.title:x.name)+'</bdi> ↗</a>';
 const badge=(s,c="")=>'<span class="rBadge '+c+'">'+esc(s)+'</span>';
 const none=s=>'<div class="rNone">'+icon("info")+esc(s)+'</div>';
 try{r=await call("rivals")}catch(e){if(current())error(e);return}
 if(!current())return;
 if(!r.review){
  root.innerHTML=none(f("برای نمایش امتیازها، سرور قبلی را با دکمهٔ خاموش‌کردن ببند و فایل راه‌انداز را دوباره اجرا کن.","Restart the local server with the launcher to enable channel reviews."));return
 }
 const labels=f({eligible:"فعال و مرتبط",quiet:"وقفهٔ بیش از ۳۰ روز",thin:"نمونهٔ کم",review:"نیاز به بررسی",inactive:"بدون انتشار در ۹۰ روز",blocked:"فیلتر شرط‌بندی",pending:"منتظر بررسی",empty:"بدون ویدیوی عمومی",unavailable:"داده در دسترس نیست",offtopic:"ارتباط کم در نمونهٔ اخیر"},
  {eligible:"Active match",quiet:"Quiet for 30+ days",thin:"Small sample",review:"Needs review",inactive:"No uploads in 90 days",blocked:"Betting filter",pending:"Pending review",empty:"No public video",unavailable:"Unavailable",offtopic:"Low recent relevance"});
 const omit=a=>["blocked","inactive","empty","offtopic","unavailable"].includes(a?.status);
 const quality=a=>badge(labels[a.status],a.status==="eligible"?"direct":a.status==="blocked"?"alert":"");
 const batch=()=>{
   if(!r.review.batch)return nf(r.review.total)+" "+f("پیشنهاد در انتظار بررسی عمیق","suggestions awaiting full review");
   const msg=nf(r.review.batch)+" "+f("کانال در آخرین بررسی","channels checked")+" · "+nf(r.review.sampled)+" "+f("ویدیوی عمومی","public videos");
   return msg+(r.review.unavailable?" · "+nf(r.review.unavailable)+" "+f("بدون دسترسی","unavailable"):"")
 };
 const score=a=>a.priority==null?"":'<div class="rvScore">'+f("اولویت","Priority")+' <bdi>'+nf(a.priority)+' / '+nf(100)+'</bdi><span><i style="width:'+Number(a.priority)+'%"></i></span></div>';
 const proof=a=>{
  const details=[a.active!=null?nf(a.active)+" "+f("انتشار در ۹۰ روز","uploads in 90 days"):"",a.sample?nf(a.teaching)+" "+f("نشانهٔ آموزشی از","teaching cues out of")+" "+nf(a.evidence):"",a.newest?f("آخرین انتشار","Latest")+" "+when(a.newest):""].filter(Boolean);
  return details.length?note(details.join(" · ")):""
 };
 const back=rivalsPage.returnTopic;
 rivalsPage.returnTopic=null;
 const gapRequest=rivalsPage.discovery;
 rivalsPage.discovery=null;
 const radarState={days:7,format:"all",market:"all",view:location.hash==="#strategy"?"strategy":location.hash==="#profiles"?"intel":"topics",language:lang,topic:null,peer:null,focus:"all",pool:"all",find:"",name:""};
 if(destination){
  radarState.view=destination.view;radarState.audit=destination.audit;tab="radar"
 }else if(back?.owner===profile&&back.channel===data.profile.channel_id){
  Object.assign(radarState,back,{view:"topics",fromProduction:true});
  tab="radar"
 }else if(gapRequest?.owner===profile&&gapRequest.channel===data.profile.channel_id){
  Object.assign(radarState,{view:"scout",spQuery:{[gapRequest.language]:gapRequest.term},spScope:gapRequest.language,spCap:1,spFrom:gapRequest.back});
  tab="radar"
 }else if(["#radar","#profiles","#strategy"].includes(location.hash))tab="radar";else if(!r.total)tab="discover";else if(!r.scanned&&r.references)tab="ideas";
 const move=(t)=>{
  tab=t;draw();
  const target=$("#rt"+t);
  target?.focus({preventScroll:true});
  if(target?.getBoundingClientRect().top<0)target.scrollIntoView({block:"start"})
 };
 async function execute(action,d={},next=tab){
  if(busy)return;
  busy=true;
  const msg=$("#rMessage");
  msg.textContent=["rival_review","rival_start","rival_discover"].includes(action)?f("در حال خواندن نمونه‌های عمومی کانال‌ها از یوتیوب…","Reviewing public channel uploads on YouTube…"):d.online?f("در حال خواندن از یوتیوب…","Reading YouTube…"):action==="rivals"?f("در حال خواندن داده‌های محلی…","Loading saved data…"):f("در حال ذخیره…","Saving…");
  root.setAttribute("aria-busy","true");
  for(const button of $$(".rActions button"))button.disabled=true;
  try{
   const fresh=await call(action,d,profile);
   if(!current())return;
   r=fresh;
   if(!r.channels.some(c=>c.id===channel&&!omit(c.review)))channel="all";
   if(action==="rival_start"||action==="rival_add"){query="";group="all"}
   move(action==="rival_start"&&!r.total?"discover":next);
   const message=action==="rivals"?f("داده‌های ذخیره‌شده بارگذاری شد","Saved data loaded"):
    action==="rival_remove"?f("کانال از پایش حذف شد","Channel removed from monitoring"):
    action==="rival_follow"?f("کانال در گروه "+kind(d.kind)+" قرار گرفت",uiLocale.format("Channel marked as @1",kind(d.kind).toLowerCase())):
    f("داده‌های محلی به‌روز شد","Local data updated");
   toast(message)
  }finally{
   busy=false;root.removeAttribute("aria-busy");msg.textContent="";
   if(current())for(const button of $$(".rActions button"))button.disabled=button.id==="rScan"&&!connectionReady()
  }
 }
 function draw(){
  if(!current())return;
  const menu={
   list:["channel",f("مقایسهٔ رشد","Growth")],
   radar:["pulse",f("رادار ترند","Trend radar")],
   videos:["play",f("سرعت ویدیوها","Video velocity")],
   ideas:["bulb",f("ایده‌های محتوا","Content ideas")],
   discover:["compass",f("کشف کانال","Discovery")],
   partners:["users",f("فرصت‌های همکاری","Collaborations")],
   schedule:["calendar",f("زمان‌بندی","Schedule")]
  };
  const stamp=t=>{
   if(!t)return f("ثبت نشده","Not recorded");
   const date=new Date(t*1000),days=localDay(date)-localDay();
   const label=({"-1":f("دیروز","Yesterday"),0:f("امروز","Today"),1:f("فردا","Tomorrow")})[days]||date.toLocaleDateString(dateLocale(),{day:"numeric",month:"short",year:date.getFullYear()===new Date().getFullYear()?undefined:"numeric"});
   return `<time title="${esc(when(t)+" · "+displayZone())}" datetime="${date.toISOString()}">${esc(label)} <bdi dir="ltr">${date.toLocaleTimeString(dateLocale(),{hour:"2-digit",minute:"2-digit",hourCycle:"h23"})}</bdi></time>`
  };
  const stat=(k,label,n,unit,glyph)=>`<button class="rStat rK-${k}" id="rk${k}" type="button" aria-controls="rPanel">
    <span>${esc(label)}</span><strong>${num(n)} <small>${esc(unit)}</small></strong>
    <i aria-hidden="true">${icon(glyph,28)}</i></button>`;
  root.classList.add("monitor");
  $("#syncSpot").innerHTML=`<div class="rActions">${act("rReload","history",f("بازخوانی محلی","Reload saved data"))}${r.total?act("rScan","refresh",f("پایش اکنون","Scan now"),"primary"):""}</div>`;
  root.innerHTML=`<header class="monitorHeading">
    <h1>${f("پایش رقبا","Competitor monitor")}</h1>
    <div class="scanTimes">
     <span>${icon("clock",16)}${f("آخرین پایش","Last scan")} ${stamp(r.scanned)}</span>
     <button id="rNext" type="button" title="${f("تنظیم زمان‌بندی","Edit schedule")}">${icon("calendar",16)}${r.interval?f("پایش بعدی","Next scan")+" "+stamp(r.next):f("پایش خودکار خاموش","Auto scan off")}</button>
    </div>
   </header>
   <div id="rMessage" role="status"></div>
   ${r.error?none(f("آخرین پایش خودکار کامل نشد. زمان ثبت داده‌ها را بررسی کن.","Last scheduled read was incomplete. Check observation times.")):""}
   ${!data.connection?.connected?none(f("برای دریافت تازه، اتصال یوتیوب را از «کانال و تنظیمات» برقرار کن.","Connect YouTube under Channel settings to get fresh results.")):""}
   <div class="rStats">
    ${stat("list",f("رقبای فعال و مرتبط","Active matches"),r.review.tracked.eligible||0,f("از "+nf(r.total)+" کانال",uiLocale.format("of @1 tracked",nf(r.total))),"users")}
    ${stat("early",f("تازه‌های ۴۸ ساعت","New in 48 hours"),r.scanned?r.early:null,f("ویدیو","videos"),"play")}
    ${stat("signals",f("رشد غیرعادی","Breakouts"),r.scanned?r.signals:null,f("ویدیو","videos"),"trend")}
    ${stat("ideas",f("پیشنهادهای محتوا","Content ideas"),r.ideas.length,f("موضوع","topics"),"bulb")}
   </div>
   ${r.earlySignals?'<button id="rAlert" class="rAlert">'+icon("trend")+esc(f(nf(r.earlySignals)+" ویدیوی تازه با رشد غیرعادی در ۴۸ ساعت اول · بررسی شواهد",uiLocale.format("@1 possible breakouts within 48 hours · Review evidence",nf(r.earlySignals))))+'</button>':""}
   <div class="rMenu sectionTabs" role="group" aria-label="${f("بخش‌های پایش رقبا","Monitor sections")}">
    ${Object.entries(menu).map(([k,[glyph,label]])=>`<button type="button" id="rt${k}" aria-controls="rPanel" aria-pressed="${k===tab}">${icon(glyph,17)}<span>${esc(label)}</span>${k==="partners"&&r.partners?.leads.length?"<small>"+nf(r.partners.leads.length)+"</small>":""}</button>`).join("")}
   </div><div class="stack" id="rPanel" role="region" aria-labelledby="rt${tab}"></div>`;
  on("rNext",()=>move("schedule"));
  for(const k of Object.keys(menu))on("rt"+k,()=>{filter="all";channel="all";limit=20;move(k)});
  for(const k of ["early","signals","ideas","list"])on("rk"+k,()=>{if(k==="list"){query="";group="all"}filter=k;channel="all";limit=20;move(["early","signals"].includes(k)?"videos":k)});
  on("rAlert",()=>{channel="all";filter="rising";limit=20;move("videos")});
  on("rScan",()=>execute("rival_scan",{online:true}));
  on("rReload",()=>execute("rivals"));
  if(!connectionReady()&&$("#rScan")){$("#rScan").classList.add("offline");$("#rScan").disabled=true;$("#rScan").title=f("اتصال یوتیوب لازم است","Connect YouTube to scan")}
  root.classList.toggle("radarOpen",tab==="radar");
  ({list:watchlist,radar:openRadar,discover:discovery,partners:partnership,videos:velocity,ideas:gaps,schedule:settingsPanel})[tab]();
  choices.mount()
 }
 function openRadar(){
  if(typeof radarPage!=="function"||["1.2.0","1.3.0","1.4.0","1.5.0","1.6.0","1.7.0","1.8.0","1.8.1","1.9.0","1.10.0","1.11.0","1.12.0"].includes(data.build)){
   $("#rPanel").innerHTML=note(f("برای فعال‌شدن رادار ترند، سرور قبلی را ببند و Start.cmd را اجرا کن.","Restart with Start.cmd to enable the trend radar."));return
  }
  radarPage($("#rPanel"),radarState,profile,connectionReady(),r.queries,{
   list:()=>execute("rivals",{},"list"),
   velocity:id=>{channel="all";filter="all";limit=20;move("videos");const field=$("#rTerm");if(field){field.value=id;field.dispatchEvent(new Event("input"));field.focus()}},
   discovery:()=>move("discover")
  }).catch(error)
 }
 function manual(){
  return '<details class="card rAdd"><summary>'+f("افزودن با نام کاربری یا شناسهٔ کانال","Add by handle or channel ID")+'</summary><div class="fields">'+text("rHandle",f("نام کاربری یا لینک کانال","Channel handle or URL"))+select("rKind",f("نوع رقیب","Competitor type"),kinds,"direct")+'</div>'+button("rAdd",f("بررسی و افزودن","Verify & add"))+'</details>'
 }
 function wireManual(){
  on("rAdd",()=>execute("rival_add",{online:true,peer:val("rHandle"),kind:val("rKind")},"list"))
 }
 function partnership(){
  const panel=$("#rPanel"), saved=r.partners;
  if(!saved){
   const report=data.reports.find(name=>name.startsWith("Analysis-Collaboration-"));
   panel.innerHTML=none(f("برای جست‌وجوی تازه، سرور قبلی را با دکمهٔ خاموش‌کردن ببند و راه‌انداز را دوباره اجرا کن.","Restart the local dashboard with its launcher to enable new searches."))+'<div id="rOldReport"></div>';
   const old=$("#rOldReport");
   if(report)call("read_report",{name:report},profile).then(body=>{
    if(old.isConnected)old.innerHTML='<div class="card review">'+reviewBody(body)+'</div>'
   }).catch(error);
   return
  }
  if(saved.error){panel.innerHTML=none(f("فهرست همکاری با کانال فعلی سازگار نیست.","Could not load the collaboration list for this channel."));return}
  const issues=f({changed:"نام کاربری به کانال دیگری می‌رسد",missing:"آخرین بررسی بی‌نتیجه بود",blocked:"فیلتر تبلیغ شرط‌بندی"},
                 {changed:"Handle now points to a different channel",missing:"Last lookup unsuccessful",blocked:"Betting filter"});
  const sample=v=>'<div class="rpVideo"><div>'+link(v,true)+
   note(v.published?f("انتشار","Published")+" · "+when(v.published):f("فقط عنوان در جست‌وجو پیدا شده","Title found in search only"))+
   '</div><div class="rpCount">'+(v.views==null?badge(f("بازدید نامشخص","Views unknown")):
    '<strong>'+num(v.views)+'</strong>'+note(f("بازدید تا","Views as of")+" "+when(v.at)))+'</div></div>';
  function row(c,i){
   const blocked=c.issue==="blocked";
   const handle=c.handle?'<bdi dir="ltr">'+esc(c.handle)+'</bdi>':"";
   const channelName=c.id?link(c):blocked?esc(c.name):'<a target="_blank" rel="noopener noreferrer" href="https://www.youtube.com/@'+encodeURIComponent(c.handle.slice(1))+'"><bdi>'+esc(c.name)+'</bdi> ↗</a>';
   const info=[c.subs!=null?nf(c.subs)+" "+f("مشترک","subscribers"):"",c.count!=null?nf(c.count)+" "+f("عنوان مرتبط در نمونه","matching titles sampled"):"",
    c.active!=null?nf(c.active)+" "+f("انتشار با هر موضوع در ۹۰ روز","uploads on any topic in 90 days"):"",
    c.at?f("تاریخ نمونه","Sampled")+" "+when(c.at):""].filter(Boolean);
   const tag=c.issue?badge(issues[c.issue],"alert"):c.best?badge(f("نمونه با آمار","Measured sample"),"direct"):c.hit?badge(f("سرنخ از عنوان","Title clue"),"indirect"):
    c.verified?badge(f("بدون عنوان مرتبط در نمونه","No matching title sampled")):badge(f("در انتظار بررسی","Pending check"),"alert");
   const controls=c.handle&&!blocked?button("rpCheck"+i,f("بررسی این کانال","Check channel")):"";
   return '<article class="rpLead"><div class="row"><div class="controls">'+channelName+handle+tag+(c.tracked?badge(f("در پایش","Tracked"),"indirect"):"")+'</div>'+controls+'</div>'+
    (info.length?note(info.join(" · ")):"")+
    (c.handle&&!c.verified&&!blocked?note(c.id?f("نمونه از جست‌وجوی قبلی است. نام کاربری هنوز جداگانه بررسی نشده.","Sample from previous discovery. Handle not checked independently."):f("پیشنهاد دستی، هنوز آماری برای این کانال نداریم.","Manual lead with no data yet.")):"")+
    (c.hit?sample(c.hit):"")+(c.best&&c.best.id!==c.hit?.id?sample(c.best):"")+'</article>'
  }
  panel.innerHTML=card(f("فرصت‌های همکاری","Collaboration leads"),
   note(f("نمونه‌های آموزشی قدیمی هم دیده می‌شوند. اعداد، بازدید تجمعی ویدیو تا تاریخ ثبت هستند. برای سنجش بازدید امروز یا نتیجهٔ همکاری کافی نیستند.","Includes older educational examples. Lifetime views as of the sampling date do not establish current reach or likely results."))+
   '<div class="row">'+text("rpFilter",f("جست‌وجو در نام، شناسه و عنوان ویدیو","Filter names, handles and titles"))+
   (saved.leads.length?act("rpCheckAll","refresh",f("بررسی فهرست با یوتیوب","Check saved handles")):"")+'</div>'+
   (saved.checked?note(f("آخرین بررسی فهرست","Last handle check")+" · "+when(saved.checked)):"")+
   '<div id="rpSaved"></div>')+
   card(f("یافتن کانال‌های بیشتر","Find more channels"),
    '<div class="fields"><div>'+text("rpHandle",f("افزودن به فهرست همکاری با نام کاربری","Add to collaboration list by handle"))+
    button("rpAdd",f("بررسی و ذخیره","Check & save"))+'</div><div>'+text("rpTopic",f("عبارت عمومی برای جست‌وجوی پربازدیدها","Public query for popular videos"),saved.query)+
    button("rpSearch",f("جست‌وجو بر اساس بازدید","Search by views"))+'</div></div>'+
    note(f("بررسی نام کاربری حداکثر ۴۸ آپلود و نمونه‌های شناخته‌شده را می‌خواند. جست‌وجو تا ۴۰ ویدیو را با عبارت بالا از یوتیوب می‌گیرد. فهرست رقبا و زمان‌بندی تغییر نمی‌کنند.","Checks up to 48 uploads plus known examples per handle. Search reads up to 40 videos for this public query. Competitors and schedules stay unchanged."))+
    (saved.searched?note(f("آخرین جست‌وجوی پربازدیدها","Last search by views")+" · "+when(saved.searched)):""))+
   card(f("سابقهٔ آموزشی در نتایج جست‌وجو و پایش","Teaching examples from search and monitoring"),
    note(f("این سرنخ‌ها از عنوان‌های هم‌زبان کانال به‌دست آمده‌اند. موضوع ویدیو و تناسب مخاطب را قبل از همکاری بررسی کن.","These are title-based leads in your channel’s language. Check content and audience fit before outreach."))+
    '<div id="rpExtra"></div>');
  const check=peer=>execute("rival_partner_check",{online:true,peer});
  on("rpCheckAll",()=>check(""));
  on("rpAdd",()=>{const handle=val("rpHandle");if(!handle)throw Error(f("نام کاربری وارد کن.","Enter a handle."));return check(handle)});
  on("rpSearch",()=>execute("rival_partner_search",{online:true,topic:val("rpTopic")}));
  function show(){
   const term=val("rpFilter").toLowerCase();
   const matches=c=>[c.name,c.handle,c.hit?.title,c.best?.title].join(" ").toLowerCase().includes(term);
   const drawRows=rows=>rows.map((c,i)=>matches(c)?row(c,i):"").join("")||none(f("موردی پیدا نشد.","No matches."));
   $("#rpSaved").innerHTML=drawRows(saved.leads);
   $("#rpExtra").innerHTML=drawRows(saved.more);
   saved.leads.forEach((c,i)=>on("rpCheck"+i,()=>check(c.handle)))
  }
  $("#rpFilter").oninput=show;show()
 }
 function discovery(){
  $("#rPanel").innerHTML=card(f("جست‌وجو در یوتیوب","Find channels on YouTube"),
   grid(text("rFa",f("عبارت فارسی","Persian query"),r.queries.fa),text("rEn",f("عبارت انگلیسی","English query"),r.queries.en))+
   '<div class="controls">'+act("rDiscover","eye",f("پیدا کردن کانال‌ها","Find channels"),"primary")+button("rStart",f("کشف و پایش خودکار","Discover & scan top matches"))+'</div>'+
   note(f("برای هر پیشنهاد، حداکثر ۲۴ آپلود اخیر بررسی می‌شود. انتخاب خودکار تا سه کانال فعال و مرتبط در هر دسته اضافه می‌کند. جست‌وجو فقط از عبارت‌های بالا استفاده می‌کند.","Reviews up to 24 uploads per candidate. Auto selection fills up to three active matches per category. Only the public terms above are used for search.")))+manual()+
   '<div class="rvSummary">'+note(f("رتبه‌بندی رقبا بر فعالیت اخیر تمرکز دارد. برای دیدن آموزش‌های قدیمی و کانال‌های چندموضوعی به فرصت‌های همکاری برو.","Competitor ranking focuses on recent activity. Explore older tutorials and mixed-topic channels under Collaborations."))+button("rToPartners",f("فرصت‌های همکاری","Collaborations"))+'</div>'+
   (r.searched?card(f("بررسی پیشنهادها","Candidate review")+' · '+num(r.candidates.length),
    '<div class="row"><div>'+note(batch()+(r.review.at?" · "+when(r.review.at):""))+
    note(Object.entries(r.review.states).map(([k,n])=>labels[k]+" "+nf(n)).join(" · "))+'</div>'+
    (r.candidates.length?act("rReview","refresh",f("بررسی عمیق همین فهرست","Review saved list")):"")+'</div>'+
    grid(text("rSearch",f("جست‌وجو در نتیجه‌ها","Filter matches")),select("rStatus",f("وضعیت","Status"),
     {visible:f("پیشنهادهای قابل بررسی","Reviewable matches"),...Object.fromEntries(Object.keys(r.review.states).map(k=>[k,labels[k]])),all:f("همه با فیلترشده‌ها","All including filtered")},"visible"))+
    note(f("امتیاز شباهت از ۱۰۰ بر اساس ارتباط موضوعی (۴۰)، آموزشی بودن (۲۵)، زبان (۲۰) و واژه‌های مشترک (۱۵) محاسبه می‌شود. اولویت پایش، شباهت را با بازدید و تازگی و استمرار انتشار مرتبط ترکیب می‌کند. فعالیت به انتشار مرتبط در ۳۰ روز اخیر نیاز دارد.","Similarity out of 100 combines subject fit (40), educational cues (25), language (20) and shared vocabulary (15). Priority combines similarity with views, recency and consistency. Active requires a related upload in 30 days."))+
    '<div class="rCandidates"></div>'):"");
  $("#rPanel").insertAdjacentHTML("afterbegin",'<div class="watchDiscovery"><div>'+icon("pulse",20)+note(f("کانال‌های فعال و نمونه‌های آموزشی قدیمی را جداگانه بررسی کن.","See active matches and historical lessons separately."))+'</div>'+act("rToRadar","next",f("کشف دقیق","Explore peers"))+'</div>');
  on("rToRadar",()=>{radarState.view="peers";move("radar")});
  on("rToPartners",()=>move("partners"));
  on("rReview",()=>execute("rival_review",{online:true}));
  const q=()=>({online:true,fa:val("rFa"),en:val("rEn")});
  on("rDiscover",()=>execute("rival_discover",q()));
  on("rStart",()=>execute("rival_start",q(),"list"));
  wireManual();
  if(!r.searched)return;
  function show(){
   const term=val("rSearch").toLowerCase();
   $(".rCandidates").innerHTML=r.candidates.map((c,i)=>{
    const a=c.review,mode=val("rStatus");
    if(mode==="visible"&&a.feedback==="ignored")return "";
    if(mode==="visible"?(omit(a)&&(!term||a.status==="blocked")):mode!=="all"&&a.status!==mode)return "";
    const partner=r.partners?.leads.find(x=>x.id===c.id);
    if(![c.name,c.example,c.query,partner?.handle,...a.shared].join(" ").toLowerCase().includes(term))return "";
    const detail=a.similarity==null?"":'<details><summary>'+f("دلیل امتیاز و نمونه‌ها","Score and examples")+'</summary>'+
     priorityCard(a)+(a.feedback?note(f("نظر شما در رادار اعمال شده. امتیاز پیش از اصلاح","Radar feedback applied. Original priority")+" "+nf(a.originalPriority)):"")+note(f("شباهت","Similarity")+" "+nf(a.similarity))+
     note([f("موضوع","Topic"),f("آموزش","Teaching"),f("زبان","Language"),f("واژه‌ها","Overlap")].map((k,j)=>k+" "+nf(Object.values(a.parts)[j])).join(" · "))+
     (a.shared.length?note(a.shared.join(" · ")):"")+a.examples.map(x=>'<div>'+link(x,true)+'</div>').join("")+'</details>';
    return '<article class="rItem"><div><div class="controls">'+(a.status==="blocked"?esc(c.name):link(c))+badge(kind(c.kind),c.kind)+quality(a)+'</div>'+
     (a.status==="blocked"?"":proof(a)+(c.video&&c.example?'<div class="rSource">'+f("نمونهٔ جست‌وجو","Search result")+" · "+link({id:c.video,title:c.example},true)+'</div>':"")+detail)+
     '</div><div class="rvRank">'+score(a)+(a.status==="blocked"?"":button("rc"+i,f("افزودن","Add")))+'</div></article>'
   }).join("")||none(f("پیشنهاد تازه‌ای پیدا نشد.","No new matches."));
   r.candidates.forEach((c,i)=>on("rc"+i,()=>execute("rival_follow",{peer:c.id,kind:c.kind})))
  }
  $("#rSearch").oninput=show;$("#rStatus").onchange=show;show()
 }
 function watchlist(){
  if(!r.total){$("#rPanel").innerHTML=card(f("فهرست خالی است","No competitors yet"),button("rBegin",f("کشف کانال","Find channels"),true))+manual();wireManual();on("rBegin",()=>move("discover"));return}
  const visible=[],excluded=[];
  r.channels.forEach((c,i)=>(omit(c.review)?excluded:visible).push({c,i}));
  const mine=visible.find(x=>!x.c.kind);
  const peers=visible.filter(x=>x.c.kind);
  const periods={day:f("۲۴ ساعت","24 hours"),week:f("۷ روز","7 days")};
  const segments=(id,options,value,label)=>`<div role="group" aria-label="${esc(label)}" class="watchSwitch" id="${id}">${Object.entries(options).map(([k,name],i)=>`<button type="button" aria-pressed="${k===value}" data-value="${k}" id="${id==="rPeriod"?"rp"+i:"rGroup"+i}">${esc(name)}</button>`).join("")}</div>`;
  const searchLabel=f("جست‌وجوی کانال","Find a channel");
  const help=f("جزئیات کانال","Channel details");
  const types={all:f("همه","All"),...kinds};
  const panel=$("#rPanel");
  panel.innerHTML=`<section class="watchPanel" aria-labelledby="watchTitle">
    <div class="watchTools">
     <h2 id="watchTitle">${f("مقایسهٔ کانال‌ها","Compare channels")}</h2>
     <div class="watchSearch">${icon("search",17)}<input id="rFind" type="search" dir="${f("rtl","ltr")}" autocomplete="off" aria-label="${searchLabel}" placeholder="${searchLabel}" value="${esc(query)}">
      <button id="rClear" aria-label="${f("پاک‌کردن جست‌وجو","Clear search")}" hidden>${icon("x",16)}</button></div>
     <div class="watchMobileSort"></div>
     ${segments("rGroup",types,group,f("نوع رقیب","Competitor type"))}
     ${segments("rPeriod",periods,period,f("بازهٔ مقایسه","Comparison period"))}
    </div>
    <div id="rCoverage" role="status"></div>
    <div id="rGrid"></div>
    <div class="watchFoot">
     <span id="rCount" aria-live="polite"></span>
     ${excluded.length?`<button id="rExcluded" aria-haspopup="dialog">${f("کنار گذاشته‌شده‌ها","Set aside")} <bdi>${nf(excluded.length)}</bdi>${icon("next",14)}</button>`:""}
    </div>
   </section>
   ${r.candidates.length?`<div class="watchDiscovery">
    <div>${icon("compass",20)} <span>${esc(batch())}</span></div>
    <button id="rToDiscovery">${f("بررسی پیشنهادها","Review matches")}${icon("next",15)}</button>
   </div>`:""}
   ${manual()}
   <dialog id="rSheet" aria-labelledby="rSheetTitle"></dialog>`;
  on("rToDiscovery",()=>move("discover"));
  wireManual();
  const growth=c=>c.error?null:c[period];
  const fields={name:f("کانال","Channel"),similarity:f("اولویت","Priority"),subs:f("مشترک","Subscribers"),views:f("کل بازدید","Total views"),videos:f("ویدیو","Videos"),perDay:f("بازدید در روز","Views/day")};
  const value=(c,k)=>k==="similarity"?c.review?.priority:k==="perDay"?growth(c)?.perDay:c[k];
  function compare(a,b){
   const x=value(a.c,order),y=value(b.c,order);
   if(x==null||y==null)return Number(x==null)-Number(y==null)||a.i-b.i;
   const difference=order==="name"?x.localeCompare(y,uiLocale.tag,{numeric:true,sensitivity:"base"}):x-y;
   return (ascending?difference:-difference)||a.i-b.i
  }
  function avatar(c){
   const shortName=c.name.split(/[|｜]/)[0].trim();
   const letters=shortName.match(/[\p{L}\d]+/gu)||[];
   const upper=shortName.match(/[A-Z]/g)||[];
   const initials=(!c.kind?$("#avatar").textContent:upper.length>1?upper.slice(0,2).join(""):letters.length>1?letters.slice(0,2).map(s=>s[0]).join(""):Array.from(letters[0]||"").slice(0,2).join("")).toUpperCase();
   const hue=Array.from(c.id).reduce((a,s)=>a+s.charCodeAt(0),0)%6;
   return `<span aria-hidden="true" dir="auto" class="watchAvatar hue${c.kind?hue:"Own"}">${esc(initials)}</span>`
  }
  function scoreBar(c){
   const v=c.review?.priority;
   if(!c.kind)return `<span class="watchBase">${f("مبنا","Baseline")}</span>`;
   if(v==null)return "—";
   const n=Math.max(0,Math.min(100,v));
   return `<span data-label="${f("اولویت","Priority")}" class="matchBar ${n>=75?"high":n>=50?"medium":"low"}" title="${nf(n)+f(" از ۱۰۰"," out of 100")}"><bdi>${nf(n)}</bdi><span aria-hidden="true"><i style="width:${n}%"></i></span></span>`
  }
  function delta(n,percent){
   if(n==null)return "";
   return `<span class="watchDelta ${n>0?"gain":n<0?"loss":""}">${signed(n)}${percent==null?"":" · "+signed(percent)+f("٪","%")}</span>`
  }
  function trend(m){
   if(m?.perDay==null)return "—";
   const pace=`<span class="pace" title="${nf(m.hours)+" "+f("ساعت","hours")}">${signed(m.perDay)}</span>`;
   const points=m.series||[];
   if(points.length<3||points.at(-1)[0]<=points[0][0])return pace;
   const lo=Math.min(...points.map(p=>p[1])), hi=Math.max(...points.map(p=>p[1]));
   const xy=points.map(([t,v])=>[1+74*(t-points[0][0])/(points.at(-1)[0]-points[0][0]),hi===lo?12:22-20*(v-lo)/(hi-lo)].join(","));
   return pace+'<svg viewBox="0 0 76 24" class="rTrend" aria-hidden="true"><polyline fill="none" stroke="currentColor" stroke-width="1.8" points="'+xy.join(" ")+'"/></svg>'
  }
  function renderRows(){
   const term=choices.compact(query.trim().replace(/^@/,""));
   const list=peers.filter(({c})=>(group==="all"||group===c.kind)&&(!term||[c.name,c.id].some(s=>choices.compact(s).includes(term))));
   const rows=mine?[mine,...list]:list;
   const measured=rows.filter(({c})=>growth(c)?.perDay!=null||growth(c)?.subs!=null);
   const anyPace=measured.some(({c})=>growth(c).perDay!=null);
   if(!anyPace&&order==="perDay"){order="similarity";ascending=false}
   list.sort(compare);
   const columns=Object.keys(fields).filter(k=>k!=="perDay"||anyPace);
   const sortBy=f("مرتب‌سازی","Sort by");
   const mobileOrder=Object.fromEntries(columns.flatMap(k=>["desc","asc"].map(dir=>[k+"-"+dir,fields[k]+(dir==="asc"?" ↑":" ↓")])));
   const changes=JSON.stringify(mobileOrder)+order+ascending;
   if($(".watchMobileSort").dataset.key!==changes){
    $(".watchMobileSort").innerHTML=select("rOrder",sortBy,mobileOrder,order+(ascending?"-asc":"-desc"));
    $(".watchMobileSort").dataset.key=changes;
    on("rOrder",node=>{const [key,dir]=node.value.split("-");order=key;ascending=dir==="asc";renderRows();$("#pick-rOrder")?.focus({preventScroll:true})},"onchange");
    choices.mount()
   }
   const tableTitle=f("مقایسهٔ کانال‌ها","Channel comparison");
   const hasGap=measured.length<rows.length;
   let hint=measured.length?f("تغییرات زیر هر عدد، نسبت به پایش قبلی در بازهٔ انتخابی است.","Changes below each total use the matching earlier observation."):f("برای نمایش رشد، دو پایش با فاصلهٔ حدود "+(period==="day"?"۲۴ ساعت":"۷ روز")+" لازم است.",uiLocale.format("Growth needs two observations about @1 apart.",periods[period]));
   if(measured.length&&hasGap)hint+=f(" برخی کانال‌ها هنوز نمونهٔ کافی ندارند."," Some channels are awaiting a second sample.");
   $("#rCoverage").innerHTML=`${icon(measured.length?"trend":"clock",16)}<span>${hint}</span>`;
   $("#rClear").hidden=!query;
   $("#rCount").textContent=f(nf(list.length)+" از "+nf(peers.length)+" رقیب",uiLocale.format("@1 of @2 competitors",nf(list.length),nf(peers.length)));
   const heading=k=>`<th scope="col" aria-sort="${order===k?ascending?"ascending":"descending":"none"}">
    <button data-sort="${k}" type="button" title="${f("مرتب‌سازی بر اساس ","Sort by ")+fields[k]}">${fields[k]}${icon(order===k?"down":"sort",14)}</button></th>`;
   const row=({c,i})=>{
    const m=growth(c),a=c.review;
    const state=c.error?f("دریافت ناموفق","Read failed"):!c.at?f("در انتظار پایش","Awaiting scan"):a&&a.status!=="eligible"?labels[a.status]:"";
    const cell=(k,content)=>`<td class="wc-${k}" data-label="${fields[k]}">${content}</td>`;
    const title=`<div class="rName">${avatar(c)}<span class="watchId">
      <button type="button" id="rOpen${i}" aria-label="${esc(help+" · "+c.name)}" aria-haspopup="dialog" title="${esc(c.name)}"><bdi>${esc(c.name)}</bdi></button>
      <span class="watchType ${c.kind||"own"}">${kind(c.kind)}${state?`<small> · ${esc(state)}</small>`:""}</span>
     </span></div>`;
    return `<tr data-row="${i}" class="${!c.kind?"mine":""}">${cell("name",title)}${cell("similarity",scoreBar(c))}${cell("subs",num(c.subs)+delta(m?.subs))}${cell("views",num(c.views)+delta(m?.views,m?.percent))}${cell("videos",num(c.videos))}${anyPace?cell("perDay",trend(m)):""}<td class="watchMore">${icon("next",17)}</td></tr>`
   };
   const empty=`<div class="watchEmpty">${icon("search",20)}${f("رقیبی با این مشخصات پیدا نشد.","No matching competitors.")}<button id="rReset">${f("پاک کردن فیلترها","Clear filters")}</button></div>`;
   $("#rGrid").innerHTML=`<table class="watchTable ${anyPace?"hasPace":""}" aria-label="${tableTitle}"><thead><tr>${columns.map(heading).join("")}<th aria-label="${help}"></th></tr></thead>
    <tbody>${(mine?row(mine):"")+list.map(row).join("")}</tbody></table>${list.length?"":empty}`;
   on("rReset",()=>{query="";group="all";watchlist();$("#rFind").focus()})
  }
  function switchButtons(id,apply){
   for(const b of $$("#"+id+" button"))b.onclick=()=>{
    for(const button of $$("#"+id+" button"))button.setAttribute("aria-pressed",String(button===b));
    apply(b.dataset.value);renderRows()
   }
  }
  switchButtons("rGroup",v=>group=v);
  switchButtons("rPeriod",v=>period=v);
  $("#rFind").oninput=e=>{query=e.target.value;renderRows()};
  $("#rFind").onkeydown=e=>{if(e.key==="Escape"&&query){e.preventDefault();$("#rClear").click()}};
  on("rClear",()=>{query="";$("#rFind").value="";renderRows();$("#rFind").focus()});
  $("#rGrid").onclick=e=>{
   const sort=e.target.closest("[data-sort]"),row=e.target.closest("[data-row]");
   if(sort){
    const key=sort.dataset.sort;
    ascending=order===key?!ascending:key==="name";
    order=key;renderRows();$('[data-sort="'+key+'"]').focus({preventScroll:true})
   }else if(row&&(!window.getSelection()?.toString()||e.target.closest("button"))){
    $("#rOpen"+row.dataset.row).focus({preventScroll:true});showChannel(Number(row.dataset.row))
   }
  };
  renderRows();
  const modal=$("#rSheet");
  function sheet(title,body,back=false){
   modal.innerHTML=`<div class="sheetHead">
    ${back?act("rBack","next",f("بازگشت","Back"),"square"):""}<h2 id="rSheetTitle">${esc(title)}</h2>
    ${act("rClose","x",f("بستن","Close"),"square")}</div><div class="sheetBody">${body}</div>`;
   if(!modal.open)modal.showModal();
   modal.scrollTop=0;$("#rClose").focus({preventScroll:true});
   on("rClose",()=>modal.close());
   if(back)on("rBack",showExcluded)
  }
  modal.onclick=e=>{
   if(e.target!==modal)return;
   const box=modal.getBoundingClientRect();
   if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)modal.close()
  };
  function showExcluded(){
   sheet(f("کانال‌های کنار گذاشته‌شده","Channels set aside"),
    note(f("سابقهٔ این کانال‌ها حفظ شده و در جدول مقایسه نمایش داده نمی‌شوند.","History is retained. These channels are outside the comparison."))+
    excluded.map(({c,i})=>`<button type="button" class="withheldRow" id="rOut${i}">${avatar(c)}<span><bdi>${esc(c.name)}</bdi><small>${esc(labels[c.review.status])}</small></span>${icon("next",17)}</button>`).join(""));
   excluded.forEach(({i})=>on("rOut"+i,()=>showChannel(i,true)))
  }
  on("rExcluded",showExcluded);
  function showChannel(i,back=false){
   const c=r.channels[i],a=c.review,m=growth(c);
   const name=`<bdi>${esc(c.name)}</bdi>`;
   const head=`<div class="sheetIdentity">${avatar(c)}<div><h3>${name}</h3><div>${badge(kind(c.kind),c.kind||"own")} ${a?quality(a):""}</div></div></div>`;
   const metric=(label,content)=>`<div><small>${label}</small><strong>${content}</strong></div>`;
   const counters=`<div class="sheetMetrics">${["subs","views","videos"].map(k=>metric(fields[k],num(c[k]))).join("")}</div>`;
   const times=note((c.error?f("آخرین دریافت ناموفق بود. ","Last scan failed. "):"")+f("آخرین ثبت","Last observation")+" · "+when(c.at)+" · "+displayZone());
   const progress=`<section><h3>${f("تغییرات","Changes")} · ${periods[period]}</h3>${m?
    `<div class="sheetMetrics">${metric(fields.subs,signed(m.subs))}${metric(f("بازدید","Views"),signed(m.views))}${metric(fields.perDay,signed(m.perDay))}</div>${note(f("فاصلهٔ دو پایش ","Interval ")+nf(m.hours)+f(" ساعت"," hours")+(m.percent==null?"":" · "+f("تغییر بازدید ","Views change ")+nf(m.percent)+"%"))}`:
    note(f("برای این بازه هنوز دو پایش قابل مقایسه نداریم.","Two comparable observations are not available yet."))}</section>`;
   const criteria=[
    ["topic",f("موضوع","Topic"),40],["teaching",f("آموزشی بودن","Teaching"),25],
    ["language",f("زبان","Language"),20],["overlap",f("واژه‌های مشترک","Overlap"),15]
   ];
   const parts=a?.similarity!=null&&a.parts?`<div class="scoreParts">${criteria.map(([key,label,max])=>
    `<div><span>${label}</span><meter min="0" max="${max}" value="${Number(a.parts[key])}" aria-label="${label}"></meter><bdi dir="ltr">${nf(a.parts[key])} / ${nf(max)}</bdi></div>`).join("")}</div>`:"";
   const examples=a?.examples?.length&&a.status!=="blocked"?`<details class="sheetLinks"><summary>${f("نمونه ویدیوها","Sample videos")} · ${nf(a.examples.length)}</summary>${a.examples.slice(0,3).map(x=>link(x,true)).join("")}</details>`:"";
   const evidence=a?`<section>${priorityCard(a)}<div class="sheetScore"><h3>${f("شباهت به کانال شما","Similarity to your channel")}</h3>${a.similarity!=null?`<strong><bdi dir="ltr">${nf(a.similarity)} / ${nf(100)}</bdi></strong>`:""}</div>
    ${parts}${proof(a)}${examples}</section>`:"";
   const videos=c.kind&&!back&&r.videos.some(x=>x.cid===c.id)?act("rByChannel","play",f("ویدیوهای این کانال","View channel videos"),"primary"):"";
   const youtube=a?.status==="blocked"?"":`<a href="https://www.youtube.com/channel/${encodeURIComponent(c.id)}" rel="noopener noreferrer" target="_blank">${icon("external",17)}${f("مشاهده در یوتیوب","Open on YouTube")}</a>`;
   const nextKind=c.kind==="direct"?"indirect":"direct";
   const actions=c.kind?`<section class="sheetManage">
     ${back?"":act("re"+i,"switchType",f("تغییر به رقیب "+kind(nextKind),uiLocale.format("Mark as @1",kind(nextKind).toLowerCase())))}
     ${act("rd"+i,"trash",f("حذف از پایش","Remove from monitor"))}</section>`:"";
   sheet(help,head+(c.at?counters+times+progress:note(f("هنوز آمار این کانال دریافت نشده است.","No observation yet.")))+evidence+`<div class="sheetActions">${videos}${youtube}</div>`+actions,back);
   on("rByChannel",()=>{modal.close();channel=c.id;filter="all";limit=20;move("videos")});
   on("re"+i,async()=>{
    modal.close();
    await execute("rival_follow",{peer:c.id,kind:nextKind});
    if(current()){
     const index=r.channels.findIndex(peer=>peer.id===c.id);
     ($("#rOpen"+index)||$("#rFind"))?.focus({preventScroll:true})
    }
   });
   on("rd"+i,()=>{
    sheet(f("حذف از پایش","Remove from monitor"),head+
     note(f("این کانال و سابقهٔ پایش آن از همین دستگاه حذف می‌شوند. این کار قابل بازگشت نیست.","This permanently removes this channel and its local monitoring history from this device."))+
     `<div class="sheetActions">${button("rCancel",f("انصراف","Cancel"))}${act("rConfirm","trash",f("حذف کانال و سابقه","Remove and delete history"))}</div>`);
    $("#rCancel").focus();
    on("rCancel",()=>showChannel(i,back));
    on("rConfirm",async()=>{modal.close();await execute("rival_remove",{peer:c.id});if(current())$("#rFind")?.focus({preventScroll:true})})
   })
  }
 }
 function velocity(){
  const opts={all:f("همهٔ ویدیوها","All videos"),rising:f("رشد غیرعادی در ۴۸ ساعت اول","Early breakouts"),early:f("۴۸ ساعت اول","First 48 hours"),signals:f("رشد غیرعادی","Breakouts"),confirmed:f("قالب‌های تأییدشده","Format-checked signals"),long:format("long"),short:f("شورت و شورت احتمالی","Shorts and likely Shorts"),unknown:format("unknown")};
  const peers={all:f("همهٔ رقبا","All peers"),...Object.fromEntries(r.channels.filter(c=>c.kind&&!omit(c.review)).map(c=>[c.id,c.name]))};
  $("#rPanel").innerHTML=card(f("سرعت جذب بازدید","View velocity"),
   grid(select("rFilter",f("نمایش","Show"),opts,filter),select("rChannel",f("کانال","Channel"),peers,channel))+
   text("rTerm",f("جست‌وجوی عنوان","Search titles"))+
   note(f("حداقل ۱۰۰ بازدید و ۴ ویدیوی هم‌گروه از همان کانال لازم است. آستانه از ۲ برابر میانه شروع می‌شود و با کمبود نمونه، نامشخص بودن قالب یا پراکندگی زیاد بالا می‌رود. برچسب شورت احتمالی را دستی بررسی کن.","At least 100 views and 4 comparable uploads from the same channel. The threshold starts at 2× median pace and rises for small, provisional or noisy groups. Check likely Shorts manually."))+
   '<div id="rRows"></div>')+withheld();
  function withheld(){
   const rows=r.excludedVideos||[];
   if(!rows.length)return "";
   const reasons=f({music:"موسیقی",other:"بازی دیگر",promotion:"تبلیغ",uncertain:"ارتباط نامشخص"},{music:"Music",other:"Other game",promotion:"Promotion",uncertain:"Unclear relevance"});
   return '<details class="card coverage"><summary>'+f("خارج از محاسبه و پیشنهادها","Excluded from comparisons and ideas")+" · "+nf(rows.length)+'</summary>'+table(f(["ویدیو","کانال","علت"],["Video","Channel","Reason"]),rows.map(x=>[esc(x.title),esc(x.channel),esc(reasons[x.reason])]))+'</details>'
  }
  function show(){
   const term=val("rTerm").toLowerCase();
   const list=r.videos.filter(v=>(channel==="all"||channel===v.cid)&&(v.title.toLowerCase().includes(term)||v.id.toLowerCase()===term)&&
    (filter==="rising"?v.early&&v.signal:filter==="early"?v.early:filter==="confirmed"?v.signal&&v.confirmed:filter==="signals"?v.signal:filter==="all"||v.format===filter))
    .sort((a,b)=>filter==="early"?b.rate-a.rate:b.signal-a.signal||b.multiple-a.multiple||b.published-a.published);
   const html=list.slice(0,limit).map((v,i)=>{
    const source={manual:f("تأیید دستی","Manual"),duration:f("بلند با توجه به مدت","Long by runtime"),hint:f("شورت احتمالی","Likely Short"),unknown:f("قالب نامشخص","Format unknown"),live:format("live")};
    const label=v.signal?badge(({limited:f("نمونهٔ کم","Limited sample"),provisional:f("تقریبی","Provisional"),supported:f("رشد بالا","Breakout")}[v.confidence])+" · "+nf(v.multiple)+"×","alert"):"";
    const tag=v.early?badge(f("تازه","New"),"direct"):"";
    const meta=[v.channel,f("نشانهٔ موضوعی ","Title cue ")+v.topic_cue,f("انتشار ","Published ")+when(v.published),f("اندازه‌گیری ","Observed ")+when(v.observed),nf(v.views)+" "+f("بازدید","views"),v.duration?nf(v.duration)+" "+f("ثانیه","sec"):""].filter(Boolean);
    return '<article class="rItem"><div><div class="controls">'+label+tag+badge(source[v.origin])+link(v,true)+'</div>'+note(meta.join(" · "))+
     note(f("میانگین در ساعت","Avg/h")+"  "+(v.rate==null?"—":nf(v.rate))+"    /    "+f("آخرین فاصله در ساعت","Recent/h")+"  "+(v.recent==null?"—":nf(v.recent))+"   /   "+f("میانه","Median")+"  "+(v.baseline==null?"—":nf(v.baseline))+"   ·   "+nf(v.n)+" "+f("نمونه","samples")+(v.threshold!=null?" · "+f("آستانه","Threshold")+" "+nf(v.threshold)+"×":"")+(v.reason==="stale"?" · "+f("آمار قدیمی","Stale"):""))+'</div>'+
     (v.format==="live"?badge(format("live")):'<div class="rType">'+select("rf"+i,f("تأیید قالب","Label format"),{unknown:f("خودکار","Automatic"),short:format("short"),long:format("long")},v.manual?v.format:"unknown")+'</div>')+'</article>'
   }).join("");
   $("#rRows").innerHTML=(html||none(f("ویدیویی با این شرایط ثبت نشده.","No observations match.")))+(list.length>limit?button("rMore",f("نمایش بیشتر","Show more")):"");
   list.slice(0,limit).forEach((v,i)=>on("rf"+i,el=>execute("rival_format",{peer:v.cid,video:v.id,format:el.value}),"onchange"));
   on("rMore",()=>{limit+=20;show()});choices.mount()
  }
  $("#rTerm").oninput=show;
  $("#rFilter").onchange=el=>{filter=el.target.value;limit=20;show()};
  $("#rChannel").onchange=el=>{channel=el.target.value;limit=20;show()};show()
 }
 function gaps(){
  $("#rPanel").innerHTML=(r.references?none(f(nf(r.references)+" عنوان از فهرست محلی برای پیشنهاد موضوع استفاده شده. این عنوان‌ها در آمار سرعت و رشد وارد نمی‌شوند.",uiLocale.format("@1 saved references inform ideas only. They are excluded from growth and velocity.",nf(r.references)))):"")+note(f("عنوان‌های عمومی ۹۰ روز اخیر رقبا با "+nf(r.ownTitles)+" عنوان ثبت‌شدهٔ کانالت مقایسه می‌شوند. نبود عبارت در عنوان به معنی نبود درس در خود ویدیو نیست.",uiLocale.format("Recent public titles (90 days) compared with @1 saved titles. A missing title match does not prove a topic was never covered.",nf(r.ownTitles))))+
   ('<div class="rIdeas">'+(r.ideas.map((i,n)=>card(esc(i.topic),
    '<p>'+esc(i.idea)+'</p>'+note([nf(i.channels)+" "+f("کانال","channels"),nf(i.count)+" "+f("ویدیو","videos"),...(i.signals?[nf(i.signals)+" "+f("رشد غیرعادی","breakouts"),nf(i.confirmed)+" "+f("با قالب تأییدشده","format verified")]:[])].join(" · "))+
    '<div class="rSource">'+(i.source.reference?badge(f("عنوان عمومی","Saved title"))+" ":"")+esc(i.source.channel)+' · '+link(i.source,true)+'</div>'+button("ri"+n,f("باز کردن در کارگاه","Open in studio")))).join("")||
    none(f("هنوز موضوع تازه‌ای با شواهد کافی پیدا نشده.","No new topics with enough evidence yet.")))+'</div>')+
   '<details class="card rAdd"><summary>'+f("استفاده از عنوان‌های آفلاین","Use offline titles")+'</summary>'+
   note(f("برای کانال‌های فهرست که هنوز پایش نشده‌اند. ورود فایل جدید جایگزین فهرست عنوان‌های آفلاین قبلی می‌شود. تاریخ انتشار میلادی باشد.","For tracked channels awaiting their first scan. This replaces the previous offline title list. Use ISO dates."))+
   inputFile("rSourceFile","channel_id, video_id, title, published (YYYY-MM-DD)",".csv,.json")+button("rSourceLoad",f("خواندن فایل","Import titles"))+'</details>';
  on("rSourceLoad",async()=>execute("rival_sources",{text:await file("rSourceFile")}));
  r.ideas.forEach((i,n)=>on("ri"+n,()=>{startDraft(i.topic,i.idea)}))
 }
 function settingsPanel(){
  $("#rPanel").innerHTML=card(f("پایش خودکار","Automatic checks"),
   select("rInterval",f("فاصلهٔ بررسی","Check interval"),{0:f("خاموش","Off"),60:f("هر ساعت","Hourly"),360:f("هر ۶ ساعت","Every 6 hours"),1440:f("روزانه","Daily")},String(r.interval))+
   (r.searched?'<label class="prior"><input id="rWeekly" type="checkbox" '+(r.weekly?"checked":"")+'>'+f("هر هفته پیشنهادهای جست‌وجوی قبلی را تازه کن","Refresh discovery results weekly")+'</label>':"")+
   note(f("فقط هنگام اجرای برنامه. روزانه برای مقایسهٔ رشد و ساعتی برای شناسایی زودتر ویدیوها مناسب است. حداکثر ۲۴ کانال و ۵۰ مورد از آخرین آپلودها در هر کانال. این زمان‌بندی مستقل از دریافت آمار خود کانال است.","Runs while the local app is open. Use daily checks for growth and hourly for earlier detection. Up to 24 channels and 50 latest uploads each. Independent of your own analytics sync."))+
   button("rSave",f("ثبت زمان‌بندی","Save schedule"),true))
  on("rSave",()=>execute("rival_schedule",{minutes:Number(val("rInterval")),weekly:!!$("#rWeekly")?.checked,online:val("rInterval")!=="0"}))
 }
 draw();
 // Refresh the local view after a scheduled check. Leave open forms, searches and selectors alone.
 const poll=setInterval(async()=>{
  if(!current()){clearInterval(poll);return}
  const idle=()=>current()&&!busy&&!document.hidden&&!$("#quickDialog").open&&!choices.active()&&!root.querySelector("#rPanel[aria-busy=true]")&&
   !["schedule","discover"].includes(tab)&&!root.querySelector("details[open],dialog[open],input:focus,textarea:focus,[aria-expanded=true]")&&!$("#rTerm")?.value;
  if(!r.next||Date.now()<r.next*1000||!idle())return;
  const before=r;
  try{
   const fresh=await call("rivals",{},profile);
   if(idle()&&before===r&&(fresh.next!==r.next||fresh.scanned!==r.scanned)){r=fresh;draw()}
  }catch{ /* Previously saved rows remain available. */ }
 },45000)
}
