"use strict";
// Navigation only. No button IDs, URLs, functions or API actions come from search text.
const finder=(()=>{
 const routes=[
  [11,"board","","layers","صف پروژه‌های تولید","Production projects","میز تولید وضعیت پروژه پیش نویس queue drafts"],
  [11,"ideas","","bulb","پیشنهادهای محتوایی","Content ideas","ایده انتخاب هدف پیشنهاد ساخت ویدیو ideas goals"],
  [11,"board","write","pen","ساخت پروژه از موضوع خودم","Start a project from a topic","نویسندگی طرح اولیه سناریو درس ساخت ویدیو بریف script brief"],
  [11,"board","audience","chat","از درخواست مخاطب تا طرح ویدیو","Viewer requests to video outlines","نیاز مخاطبان نظرها نظرات پرسش سوال کامنت تقاضا comments question audience"],
  [11,"board","clip","cc","جست‌وجو در درس‌ها و ساخت شورت","Search transcripts and draft Shorts","ریلز متن زیرنویس شورت از آرشیو کلیپ برش archive shorts captions"],
  [11,"ideas","peers","trend","مقایسهٔ دو ایده","Compare two ideas","مقایسه عنوان شورت ویدیو بلند شواهد pairs topic comparison"],
  [11,"ideas","recall","history","سابقهٔ روز اول موضوع","First-day topic history","عملکرد قبلی ۲۴ ساعت بازدید آمار 24 hours recall"],
  [11,"week","","calendar","تقویم پروژه‌ها و زمان‌بندی","Project calendar","تقویم تولید موعد تداخل ساعت زمانبندی schedule timezone production calendar"],
  [11,"review","","pulse","ارزیابی ویدیوهای منتشرشده","Review published videos","نتیجه آزمون موفقیت ساعت ۲۴ روز ۷ ۲۸ performance outcomes"],
  [11,"ledger","session","history","مقایسهٔ پایش‌های ثبت‌شده","Compare saved readings","تعداد مشترک سابسکرایبر بازدید تغییر نمودار پایشگر مانیتور subscribers views counters monitor comparison"],
  [11,"ledger","matrix","grid","نقشهٔ تغییر بازدید ویدیوها","Video movement map","مقایسه نوبت افزایش افت جدول ساعت heatmap hourly grid changes"],
  [11,"copies","","shield","نسخه‌های پشتیبان میز تولید","Production backups","بازیابی نسخه قبلی restore recovery"],
  [6,"topics","","trend","روند موضوع‌ها در پایش","Watchlist topics","ترند رقبا پوشش موضوعات رادار trends radar"],
  [6,"peers","activity","calendar","روند انتشار رقبا","Peer upload activity","مقایسه انتشار رقبا ۱۴ روز ۳۰ روز ریتم frequency rhythm"],
  [6,"peers","stability","layers","پایداری تشخیص رقیب","Peer label stability","آزمون حساسیت رقیب واقعی مستقیم رقبا وابستگی sensitivity competition"],
  [6,"scout","","spark","کشف هوشمند رقبا","Smart discovery","اجرای مرحله در یوتیوب جستجوی فارسی جست وجو سهمیه کانال بودجه search youtube quota"],
  [6,"peers","","users","کشف دقیق رقبا","Peer discovery","جستجوی گسترده کانال فهرست همزبان مستقیم رقیب peers"],
  [6,"intel","","channel","پروندهٔ رقبا","Peer profiles","مقایسه کانال آزمایشگاه ارزیابی رقبا profile lab competitors"],
  [6,"strategy","","bulb","استراتژی محتوا","Content strategy","تحلیل موضوعات فرصت ایده رقبا opportunities"],
  [6,"health","","pulse","سلامت کشف","Discovery health","جستجوهای قبلی سهمیه برنامه آزاد شدن quota searches"],
  [6,"history","","history","تاریخچهٔ جست‌وجوها","Discovery history","تاریخچه کشف رقبا نتایج قبلی searches history"],
  [6,"alerts","","pulse","هشدارهای رقبا","Competitor alerts","جهش بازدید رقبا رشد غیرعادی ویدیو breakout"],
  [9,"archive","","layers","آرشیو کانال و رقبا","Video archive","مرکز داده آرشیو ویدیو clips library"],
  [9,"needs","","chat","صدای مخاطب و تحلیل نظرات","Audience needs and comments","کامنت ها تحلیل سوالات نیاز مخاطب comments feedback"],
  [9,"trends","","trend","ترندهای محتوا","Content trends","موضوع ها روندها trends"],
  [9,"visual","","eye","مقایسهٔ تامبنیل‌ها","Compare thumbnails","کاور تصویر بندانگشتی تامنیل تامبنیل cover visual"],
  [9,"checks","","shield","اعتبار پیشنهادها","Validate suggestions","کنترل کیفیت پیشنهادها شواهد validation"],
  [9,"track","","clock","پیگیری پس از انتشار","Release tracking","انتشار ویدیو پیگیری track"],
  [9,"accuracy","","pulse","سنجش دقت","Accuracy","پیش بینی پیشبینی اعتبار پیشنهادها forecast"],
  [9,"health","","pie","سلامت داده‌ها","Data health","کیفیت منابع خطا health"],
  [9,"pulse","","network","دفتر یادگیری","Learning journal","بازخورد ثبت نتیجه آزمایش feedback learning"],
  [11,"review","series","trend","عملکرد ویدیوهای جدیدتر","Recent upload batches","سه پنج ده سن یکسان میانه شروع روز اول cohorts recent uploads median"],
  [11,"review","compareUploads","play","مقایسهٔ مستقیم دو ویدیو","Compare two uploads","روز اول بازدید معیار مبنا دقیق هم‌سن video pair baseline"],
  [11,"review","targets","clock","موعدهای سنجش تا ۷۲ ساعت","Upcoming measurements","زمان پایش 72 موعد بعدی targets checkpoints"],
  [11,"review","retention","pulse","ماندگاری و متن ویدیو","Retention and transcript","افت نمودار نسبت تماشا سوال زیرنویس cue drop audience curve"],
  [11,"review","flows","users","جذب و ریزش مشترک‌ها","Subscriber gains and losses","عضویت از دست رفته سابسکرایبر خالص جابجایی subscribers churn attribution"],
  [11,"review","sources","swap","تطبیق دو گزارش هم‌تاریخ","Compare same-period reports","اختلاف استودیو یوتیوب آمار بازدید Studio API discrepancy"],
  [11,"ledger","accounting","layers","اختلاف بازدید کانال و ویدیوها","Channel and sample totals","شمارنده کل جمع ویدیوها پایش مقایسه تغییر counter reconciliation"],
 ];
 const pageFa=["نمای کلی","کارگاه محتوا","زیرنویس و حفظ مخاطب","نظرات و تحقیق","برنامه‌ریزی هفتگی","کانال و تنظیمات","پایش رقبا","تحلیل ویدیو","امروز چی بسازم؟","مرکز داده","رشد کانال","میز تولید"];
 const pageEn=["Overview","Content studio","Transcript & retention","Comments & research","Weekly planner","Channel settings","Competitors","Video insights","What to make","Data & intelligence","Channel growth","Production"];
 const terms=[
  "مشترک سابسکرایبر بازدید واچ تایم آمار فعلی تازه سازی دوره گزارش dashboard watch time subscribers",
  "سناریو عنوان کپشن توضیحات توضیح هشتگ تگ تامبنیل سئو قلاب script title seo",
  "زیرنویس و ریزش زیر نویس ماندگاری srt vtt transcript retention",
  "تحقیق و نظرات پژوهش جستجو نظرات کامنت تحقیق keywords comments research & comments",
  "برنامه هفتگی تقویم محتوا تقویم انتشار بودجه هفتگی content calendar",
  "کانال و آمار افزودن کانال اتصال به یوتیوب وصل کردن کانال به یوتیوب پروفایل آمار فایل ورود گزارش تنظیمات وارد کردن آمار بارگذاری آمار دریافت آمار connect to youtube import data import analytics channel settings channels & data",
  "لیست رقیب زمان بندی پایش competitor monitor watchlist",
  "تحلیل و رشد آنالیز عملکرد ویدیو شورت performance analytics",
  "تصمیم ایده امروز پیشنهاد امروز پیشنهادهای امروز پیشنهادات امروز پیشنهادهای روزانه برنامه محتوا daily recommendations today’s suggestion today suggestions what to make today",
  "داده تکمیل هوشمند اطلاعات مرکز هوش enrichment hub",
  "رشد آزمایش سابسکرایب پیشنهاد اقدام growth experiment",
  "تولید محتوا میز تولید پروژه ها production"
 ];
 let list=[],active=0,labels=[],owner,initial;
 const dialog=document.querySelector("#quickDialog");
 const mayOpen=()=>data&&data.build&&!document.querySelector("dialog[open],#view[inert]")&&!choices.active();
 function available(){
  const pages=labels.map((v,i)=>[i,null,"",["grid","pen","cc","chat","calendar","channel","trend","pulse","bulb","network","compass","layers"][i],pageFa[i],pageEn[i],terms[i]]);
  // These are shortcuts to the current shell controls, never a new command or an API call.
  const shortcuts=[
   ["shNew","plus","پروژهٔ جدید","New project","پروژه جدید ساخت پروژه new project"],
   ["shAssistant","spark","دستیار هوشمند","AI assistant","دستیار کانال هوش مصنوعی پرسش ai chat channel assistant"],
   window.aiHub?["shModels","database","مرکز هوش مصنوعی","AI Hub","پردازش محلی مدل محلی سلامت پشتیبان local processing ollama qwen whisper gpt openai claude gemini"]:
    ["shModels","database","پردازش محلی","Local processing","مدل محلی سلامت پشتیبان ollama qwen whisper"]
  ].filter(([id])=>!data.rehearsal&&(id==="shNew"||data.assistant_v2))
   .map(([shortcut,ic,fa,en,keys])=>({shortcut,ic,raw:[fa,en,"",keys,f(fa,en)],label:f(fa,en),index:[fa,en,"",keys].map(choices.compact)}));
  return [...routes,...pages].filter(([i,tab,task])=>{
   const linked=slug!=="demo"&&!!data.profile.channel_id;
   if(!linked&&(tab==="review"&&task||task==="audience"))return false;
   if(data.blankRehearsal)return i===11&&(tab==="board"&&!["clip","audience"].includes(task)||tab==="week");
   if(data.rehearsal)return i===0||(i===11&&tab&&tab!=="copies")||(linked&&i===6&&(tab==="topics"||task));
   if(i===6&&tab&&!linked)return false;
   if(i===9&&tab&&!linked)return false;
   return true
  }).map(([i,tab,task,ic,fa,en,keys])=>({i,tab,task,ic,label:f(fa,en),group:labels[i],
    raw:[fa,en,labels[i],keys,f(fa,en)],index:[fa,en,labels[i],keys].map(choices.compact)})).concat(shortcuts)
 }
 function open(){
  if(!mayOpen())return;
  owner=slug;initial=$("#view");
  let mode="tools",loading=false,round=0;
  const cache=new Map([["tools",available()]]);
  const category={tools:f("بخش‌ها","Tools"),uploads:f("ویدیوهای کانال","Uploads"),projects:f(data.rehearsal?"پروژه‌های تمرینی":"پروژه‌ها",data.rehearsal?"Practice projects":"Projects")};
  const modes=Object.keys(category).filter(k=>k!=="uploads"||(data.profile.channel_id&&slug!=="demo"));
  let opts=cache.get(mode);
  const channel=data.profile.channel_id;
  const stage=f({idea:"ایده",writing:"در تولید",ready:"آماده",linked:"متصل",archived:"بایگانی"},
   {idea:"Idea",writing:"In production",ready:"Ready",linked:"Linked",archived:"Archived"});
  function toRoute(item,part){
   const video=part==="uploads";
   const status=video?f("ارزیابی ویدیو","Outcomes"):stage[item.stage];
   const group=[format(item.format),status].filter(Boolean).join(" · ");
   const label=item.title||f("بدون عنوان","Untitled");
   return {itemId:item.id,i:11,tab:video?"review":"board",task:video?"upload":"project",
    ic:video?"play":"layers",label,group,media:video?item.format:null,raw:[label,group,item.id],index:[label,label,group,item.id].map(choices.compact)}
  }
  const heading=f("کجا می‌خواهی بروی؟","Where would you like to go?");
  dialog.innerHTML=`<div class="qfHead"><h2 id="qfTitle">${heading}</h2>${act("qfClose","x",f("بستن","Close"))}</div>
   <div class="qfModes" role="group" aria-label="${f("جست‌وجو در","Search in")}">${modes.map(k=>`<button type="button" aria-pressed="${k===mode}" data-qf-mode="${k}">${category[k]}</button>`).join("")}</div>
   <div class="qfSearch">${icon("search")}<input type="text" dir="auto" id="qfText" role="combobox" aria-controls="qfItems" aria-autocomplete="list" aria-expanded="true" autocomplete="off" spellcheck="false" maxlength="96" aria-label="${f("جست‌وجوی بخش‌ها","Find a tool")}" placeholder="${f("مثلاً شورت، پایش یا مقایسه…","Try Shorts, monitoring or comparison…")}"></div>
   <div class="qfMeta"><span id="qfCount" role="status"></span> <bdi>${esc(data.profile.name)}</bdi></div>
   <div role="listbox" aria-labelledby="qfTitle" id="qfItems"></div>
   <div class="qfFoot"><span>${f("فقط باز کردن بخش‌ها","Navigation only")}</span><kbd>↑ ↓</kbd> <kbd>Enter</kbd> <kbd>Esc</kbd></div>`;
  const input=$("#qfText"),items=$("#qfItems");
  function mark(index){
   if(!list.length){input.removeAttribute("aria-activedescendant");return}
   active=(index+list.length)%list.length;
   if(active>=items.childElementCount)appendThrough(active);
   for(const row of items.children)row.setAttribute("aria-selected",String(row===items.children[active]));
   const focused=items.children[active];
   input.setAttribute("aria-activedescendant",focused.id);
   focused.scrollIntoView({block:"nearest"})
  }
  function appendThrough(to){
   if(!dialog.open||!list.length)return;
   const start=items.childElementCount;
   items.insertAdjacentHTML("beforeend",list.slice(start,Math.max(to+1,start+60)).map((v,j)=>`<div role="option" aria-selected="false" aria-posinset="${start+j+1}" aria-setsize="${list.length}" id="qfOpt${start+j}" data-index="${start+j}">${v.media?videoThumbnail(v.itemId,v.media):icon(v.ic,18)}
     <span><bdi>${esc(v.label)}</bdi><small>${v.tab?esc(v.group)+(v.media?` · <bdi dir="ltr">${esc(v.itemId)}</bdi>`:""):f("صفحهٔ اصلی بخش","Section home")}</small></span>${icon("next",16)}</div>`).join(""))
  }
  items.onscroll=()=>{
   if(items.childElementCount<list.length&&items.scrollTop+items.clientHeight>=items.scrollHeight-180)appendThrough(items.childElementCount)
  };
  function search(){
   if(loading){
    list=[];active=0;input.removeAttribute("aria-activedescendant");items.replaceChildren();
    $("#qfCount").textContent=f("در حال خواندن فهرست محلی…","Reading local titles…");return
   }
   const term=choices.compact(input.value),tokens=input.value.trim().split(/\s+/).map(choices.compact).filter(Boolean);
   list=opts.map(row=>{
    const [fa,en,group,keys]=row.index;
    if(!tokens.every(token=>row.raw.some(v=>choices.matchesText(v,token))))return null;
    const visible=choices.compact(row.label);
    const rank=!term?0:row.shortcut&&[fa,en,visible].includes(term)?-1:[fa,en,visible].includes(term)?0:[fa,en,visible].some(s=>s.startsWith(term))?1:
       fa.includes(term)||en.includes(term)||visible.includes(term)?2:keys.includes(term)?(row.tab?3:2):4;
    return {row,rank}
   }).filter(Boolean).sort((a,b)=>a.rank-b.rank).map(x=>x.row);
   $("#qfCount").textContent=nf(list.length)+(mode==="tools"?f(" مقصد"," destinations"):f(" مورد"," results"));
   items.replaceChildren();
   if(list.length)appendThrough(0);
   else items.innerHTML=`<p>${!opts.length&&mode!=="tools"?f("هنوز موردی در این فهرست نیست.","No saved items here yet."):f("نتیجه‌ای نبود. یک واژهٔ کوتاه‌تر را امتحان کن.","No results. Try a shorter word.")}</p>`;
   items.scrollTop=0;mark(0)
  }
  let observer=null;
  function cancelWait(){
   observer?.disconnect();observer=null;
   input.removeAttribute("aria-busy")
  }
  dialog.addEventListener("close",cancelWait,{once:true});
  async function visit(index){
   const route=list[index];if(!route)return;
   cancelWait();
   const screen=initial;
   if(owner!==slug||screen!==$("#view")){dialog.close();return}
   const busy=()=>screen.matches('[aria-busy="true"]')||screen.querySelector('#rPanel[aria-busy="true"]');
   if(busy()){
    mark(index);
    $("#qfCount").textContent=f("پس از پایان پردازش باز می‌شود. لغو با Esc","Opening when ready. Esc to cancel");
    input.setAttribute("aria-busy","true");
    observer=new MutationObserver(()=>{
     if(!dialog.open||!input.isConnected||!screen.isConnected){cancelWait();return}
     if(!busy())visit(index)
    });
    observer.observe(screen,{attributes:true,subtree:true,childList:true,attributeFilter:["aria-busy"]});
    return
   }
   dialog.close();
   if(route.shortcut&&route.shortcut!=="shNew"){
    channelAssistant.open(route.shortcut==="shAssistant"?"ask":"operations");return
   }
   const pending=$$("#view textarea,#view input[type=file]").some(el=>el.type==="file"?el.files.length:el.value!==el.defaultValue);
   if(pending&&!settings.changed?.()&&![1,8,11].includes(page)&&!confirm(f("ممکن است متن یا فایل انتخاب‌شده از این صفحه پاک شود. ادامه می‌دهی؟","Leave this page and discard its text or file selection?")))return;
   try{await navigateDesk(route.shortcut==="shNew"?{i:11,tab:"board",task:"new"}:route)}catch(err){error(err)}
  }
  async function switchMode(next){
   cancelWait();mode=next;const ticket=++round;
   for(const el of dialog.querySelectorAll("[data-qf-mode]"))el.setAttribute("aria-pressed",String(el.dataset.qfMode===next));
   input.placeholder=next==="tools"?f("مثلاً شورت، پایش یا مقایسه…","Try Shorts, monitoring or comparison…"):f("عنوان یا شناسه را بنویس…","Type a title or ID…");
   input.setAttribute("aria-label",category[next]);input.focus({preventScroll:true});input.select();
   if(cache.has(next)){loading=false;opts=cache.get(next);search();return}
   loading=true;opts=[];search();
   const local=()=>ticket===round&&dialog.open&&input.isConnected&&next===mode&&owner===slug&&channel===data.profile.channel_id&&initial===$("#view");
   try{
    const rows=await call("production_index",{channel_id:channel,section:next},owner);
    if(!local())return;
    loading=false;
    opts=rows.map(item=>toRoute(item,next));cache.set(next,opts);search()
   }catch(e){
    if(!local())return;
    loading=false;
    search();items.innerHTML=`<p role="alert">${esc(e.message)}</p>`
   }
  }
  for(const el of dialog.querySelectorAll("[data-qf-mode]"))el.onclick=()=>switchMode(el.dataset.qfMode);
  input.oninput=()=>{cancelWait();search()};
  input.onkeydown=e=>{
   if(e.isComposing)return;
   if(e.key==="Enter"){e.preventDefault();visit(active)}
   if(e.altKey&&["1","2","3"].includes(e.key)&&modes[Number(e.key)-1]){e.preventDefault();switchMode(modes[Number(e.key)-1])}
   if(e.key==="ArrowUp"||e.key==="ArrowDown"){e.preventDefault();if(observer){cancelWait();$("#qfCount").textContent=nf(list.length)+(mode==="tools"?f(" مقصد"," destinations"):f(" مورد"," results"))}mark(active+(e.key==="ArrowUp"?-1:1))}
  };
  items.onclick=e=>{const el=e.target.closest("[data-index]");if(el)visit(Number(el.dataset.index))};
  $("#qfClose").onclick=()=>dialog.close();
  dialog.showModal();input.focus();search()
 }
 function mount(nav){
  labels=nav;
  const trigger=$("#quickOpen"),label=f("جست‌وجوی محلی","Local search");
  trigger.setAttribute("aria-label",label);trigger.title=label+" (Ctrl + K)";
  trigger.innerHTML=icon("search",17)+"<span>"+label+'</span><kbd dir="ltr">Ctrl K</kbd>';
  trigger.onclick=open
 }
 dialog.addEventListener("close",()=>{if(!dialog.open){dialog.replaceChildren();list=[];initial=null}});
 dialog.addEventListener("keydown",e=>e.stopPropagation());
 document.addEventListener("keydown",e=>{
  if((e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&e.code==="KeyK"&&!e.isComposing&&mayOpen()){
   e.preventDefault();open()
  }
 });
 return {mount,pageTitles:()=>f(pageFa,pageEn)}
})();
