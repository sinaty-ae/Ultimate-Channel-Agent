"use strict";

function priorityCard(a){
 if(a?.priority==null||!a.priorityParts)return "";
 const factors=[["fit",f("شباهت","Fit"),45],["reach",f("بازدید","Reach"),25],
                 ["freshness",f("تازگی","Recency"),20],["consistency",f("استمرار","Consistency"),10]];
 return `<section class="prCard">
   <div><strong>${f("اولویت پایش","Monitoring priority")}</strong><bdi dir="ltr">${nf(a.priority)} / ${nf(100)}</bdi></div>
   <div class="prFactors">${factors.map(([key,label,max])=>`<div><span>${label}</span>
    <div><i style="width:${100*a.priorityParts[key]/max}%"></i></div>
    <bdi dir="ltr">${nf(a.priorityParts[key])} / ${nf(max)}</bdi></div>`).join("")}</div>
   <p>${f("میانهٔ بازدید مرتبط","Median relevant views")} <bdi>${a.typical==null?"—":nf(a.typical)}</bdi> ·
    ${f("انتشار مرتبط در ۳۰ روز","Matches in 30 days")} <bdi>${nf(a.matching30)}</bdi> ·
    ${f("هفته‌های دارای انتشار","Weeks with uploads")} <bdi>${nf(a.weeks)}</bdi></p>
  </section>`
}
// Local topic evidence. A public search can only run from the explicit submit button.
async function radarPage(panel,st,owner,connected,queries,nav){
 let board,locked=false;
 const alive=()=>panel.isConnected&&slug===owner;
 const labels=f({topics:"روند موضوع‌ها",strategy:"استراتژی محتوا",intel:"پروندهٔ رقبا",peers:"کشف دقیق رقبا",scout:"کشف هوشمند",health:"سلامت کشف",history:"تاریخچه",alerts:"هشدارها"},{topics:"Topics",strategy:"Content strategy",intel:"Peer profiles",peers:"Peer discovery",scout:"Smart discovery",health:"Discovery health",history:"History",alerts:"Alerts"});
 const groups=f({all:"همه",direct:"رقیب مستقیم",reference:"مرجع خارجی",practice:"منبع تمرین",inspect:"نیاز به بررسی",quiet:"وقفهٔ بیش از ۳۰ روز",archive:"سابقهٔ مرتبط",ignored:"کنارگذاشته‌شده"},
                {all:"All",direct:"Direct peer",reference:"Other language",practice:"Practice source",inspect:"Review",quiet:"Quiet for 30+ days",archive:"Past relevance",ignored:"Dismissed"});
 const genres=f({lesson:"آموزش",drill:"تمرین پرسشی",fun:"سرگرمی",event:"مسابقات",story:"داستان",quiz:"چالش",ad:"تبلیغات",other:"نامشخص"},
     {lesson:"Education",drill:"Exercise",fun:"Entertainment",event:"Competition",story:"Story",quiz:"Quiz",ad:"Promotion",other:"Unknown"});
 const exercises=f({decision:"تصمیم‌گیری",hand:"مقایسهٔ دست‌ها",odds:"احتمال و شانس",choice:"انتخاب پاسخ"},
                   {decision:"Decisions",hand:"Hand comparisons",odds:"Probability",choice:"Choose an answer"});
 const scopeLabels=f({both:"هر دو زبان",fa:"فقط فارسی",en:"فقط انگلیسی"},{both:"Both languages",fa:"Persian only",en:"English only"});
 const scopeFor=q=>q?.fa&&!q.en?"fa":q?.en&&!q.fa?"en":"both";
 const reasons=f({
  practice:"تمرین‌های متنوع و تازه دارد. شواهد عنوان‌ها برای تأیید آموزش مستمر کافی نیست.",
  same:"هم‌زبان و دارای آموزش مرتبط با انتشار تازه",foreign:"آموزش مرتبط به زبان دیگر",
  historical:"فقط نمونه‌های قدیمی مرتبط پیدا شد",paused:"در ۳۰ روز گذشته انتشار مرتبطی دیده نشد",
  share:"سهم محتوای مرتبط کمتر از ۳۵٪ است",sample:"کمتر از دو ویدیوی مرتبط در ۹۰ روز",
  lessons:"کمتر از دو نشانهٔ آموزشی در ویدیوهای مرتبط",weak:"شاهد آموزشی صریح در عنوان پیدا نشد",
  genre:"بیش از نیمی از نمونه‌ها قالب دیگری دارند",fit:"امتیاز شباهت کمتر از ۳۰ است",
  watch:"از قبل در پایش است",hidden:"قبلاً از فهرست حذف شده",expired:"نمونه دیگر در دسترس نیست",
  blocked:"فیلتر نام یا تبلیغ سایت شرط‌بندی",empty:"ویدیوی عمومی قابل‌بررسی نداشت",
  noMatch:"نمونهٔ معتبر مرتبط پیدا نشد",unavailable:"اطلاعات عمومی کانال دریافت نشد"},{
  practice:"Recent, varied exercises. Titles alone do not establish regular teaching.",
  same:"Recent lessons in the channel language",foreign:"Recent lessons in another language",
  historical:"Only historical matches",paused:"No match in the last 30 days",sample:"Fewer than two matches in 90 days",
  share:"Less than 35% relevant",lessons:"Fewer than two educational matches",weak:"No explicit lesson in the title",
  genre:"Other formats dominate the sample",fit:"Similarity below 30",watch:"Already monitored",hidden:"Previously removed",
  expired:"Sample no longer available",blocked:"Betting name or promotion filter",empty:"No public uploads to review",
  noMatch:"No relevant verified sample",unavailable:"Public data unavailable"});
 reasons.language=f("زبان فارسی در عنوان‌های کانال تأیید نشد","Persian not confirmed by channel titles");
 const explain=x=>(x.reasons||[]).map(k=>reasons[k]||k).join(" · ");
 const groupName=k=>groups[k]||f("فیلترشده","Filtered");
 const states=f({new:"تازه",rising:"رو به رشد",partial:"پوشش ناقص",recurring:"چندکاناله",single:"تک‌کاناله",fading:"رو به کاهش"},
                {new:"Emerging",rising:"Rising",partial:"Partial sample",recurring:"Multiple channels",single:"One channel",fading:"Cooling"});
 const filters=f({all:"همه",gap:"شکاف عنوان",rising:"رو به رشد",broad:"رشد چندمنبعی",pins:"نشان‌شده"},
                 {all:"All",gap:"Gaps",rising:"Rising",broad:"Broad growth",pins:"Saved"});
 const stamp=t=>t?stampLocal(t*1000):"—";
 const count=(n,a,b)=>nf(n)+" "+f(a,b);
 const date=t=>new Date(t*1000).toLocaleDateString(dateLocale(),{day:"numeric",month:"short"});
 const pill=(k,t)=>`<span class="rdPill rd-${k}">${esc(t)}</span>`;
 const title=(i,t)=>`<h2>${icon(i,18)}${t}</h2>`;
 const empty=t=>`<div class="rdEmpty">${icon("info",22)}<p>${esc(t)}</p></div>`;
 const external=(id,t,channel=false)=>data.rehearsal?"<bdi>"+esc(t)+"</bdi>":`<a href="https://www.youtube.com/${channel?"channel/":"watch?v="}${encodeURIComponent(id)}" target="_blank" rel="noopener noreferrer"><bdi>${esc(t)}</bdi>${icon("external",14)}</a>`;
 const segment=(id,opts,val,label)=>`<div role="group" aria-label="${esc(label)}" class="rdSegments" id="${id}">${Object.entries(opts).map(([k,v])=>`<button type="button" aria-pressed="${String(val)===k}" data-value="${k}">${esc(v)}</button>`).join("")}</div>`;
 const search=(key,term,hint)=>`<div class="rdSearch">${icon("search",16)}<input type="search" dir="${document.dir}" autocomplete="off" id="${key}" value="${esc(term)}" aria-label="${hint}" placeholder="${hint}"></div>`;
 const go=key=>{st.view=key;paint();$("#rdTab"+key).focus({preventScroll:true})};
 const current=()=>({days:st.days,format:st.format,market:st.market,transcripts:true});
 const marketNames=f({all:"همهٔ کانال‌ها",fa:"فارسی",global:"جهانی · غیرفارسی"},{all:"All channels",fa:"Persian",global:"Global · non-Persian"});
 function marketBar(){
  if(!board.fresh)return "";
  return `<div class="rdMarkets" id="rdMarket" role="group" aria-label="${f("زبان کانال‌ها","Channel language")}">
   ${Object.entries(marketNames).map(([k,label])=>{
    const v=board.segments[k];
    return `<button type="button" aria-pressed="${st.market===k}" data-value="${k}">
     <span>${icon(k==="all"?"users":k==="fa"?"play":"world",17)}${label}</span>
     <strong>${nf(v.current)} <small>${f("انتشار","uploads")}</small></strong>
     <small>${count(v.active,"فعال","active")} ${f("از","of")} ${count(v.sources,"کانال","channels")} · ${f("دورهٔ قبل","Previous")} ${nf(v.previous)}</small>
    </button>`
   }).join("")}</div>`
 }
 function trackSearch(operation,el){
  let active=true,timer;
  const labels=f({connect:"بررسی اتصال خواندنی",search:"جست‌وجوی عبارت‌ها",channels:"تطبیق کانال‌ها",reviews:"بررسی ویدیوهای کانال‌ها",evidence:"تأیید نمونه‌های قدیمی",ranking:"امتیازدهی و ذخیرهٔ محلی"},
   {connect:"Checking read-only connection",search:"Running searches",channels:"Matching channels",reviews:"Reviewing channel uploads",evidence:"Verifying historical examples",ranking:"Scoring and saving locally"});
  el.innerHTML=`<div class="rdRun"><strong></strong><span></span><progress></progress></div>`;
  const show=x=>{
   if(!labels[x.stage])return;
   el.querySelector("strong").textContent=labels[x.stage];
   el.querySelector("span").textContent=x.total?nf(x.done)+" / "+nf(x.total):"";
   const bar=el.querySelector("progress");
   bar.setAttribute("aria-label",labels[x.stage]);
   if(x.total){bar.max=x.total;bar.value=x.done}else bar.removeAttribute("value")
  };
  show({stage:"connect"});
  const update=async()=>{
   if(!active||!alive())return;
   try{const x=await call("radar_progress",{operation},owner);if(active&&alive())show(x)}
   catch{/* Status polling is optional. The search request reports its own outcome. */}
   if(active&&alive())timer=setTimeout(update,420)
  };
  timer=setTimeout(update,130);
  return ()=>{active=false;clearTimeout(timer)}
 }
 function bind(id,func){
  for(const b of $$("#"+id+" button"))b.onclick=async()=>{
   if(locked)return;
   for(const e of $$("#"+id+" button"))e.setAttribute("aria-pressed",String(e===b));
   try{await func(b.dataset.value)}catch(e){if(alive())error(e)}
  }
 }
 async function request(action="radar",args={},after){
  if(locked)return;
  locked=true;panel.setAttribute("aria-busy","true");
  const online=["radar_expand","radar_next","radar_recover","radar_scout","radar_recheck"].includes(action),pending=online?$("#rdProgress"):$("#rdWorking");
  const stop=online?trackSearch(args.operation,pending):null;
  if(pending&&!online)pending.textContent=action==="radar_observe"?f("در حال خواندن آمار عمومی از یوتیوب…","Reading public YouTube counters…"):f("در حال بررسی داده‌های محلی…","Reading local data…");
  if(online){
   panel.querySelectorAll("input,button").forEach(el=>{if(!el.disabled){el.disabled=true;el.dataset.restore="1"}});
   $("#rdProblem").textContent="";
   pending.scrollIntoView({block:"nearest"})
  }
  try{
   board=await call(action,{...current(),...args},owner);
   if(!alive())return;
   st.days=board.days;st.format=board.format;st.market=board.market;
   if(after)await after();else paint()
  }catch(e){
   if(!alive())return;
   if(board&&action==="radar")paint();
   if(!board)panel.innerHTML=empty(e.message);
   if(online&&$("#rdProblem")){
    $("#rdProblem").textContent=f("جست‌وجو کامل نشد. نتیجهٔ قبلی حفظ شد. ","Search incomplete. Previous results kept. ")+e.message;
    $("#rdProblem").scrollIntoView({block:"nearest"})
   }else error(e)
  }finally{
   stop?.();locked=false;panel.removeAttribute("aria-busy");
   if(pending)pending.textContent="";
   panel.querySelectorAll('[data-restore="1"]').forEach(el=>{el.disabled=false;delete el.dataset.restore})
  }
 }
 function paint(){
  if(!alive())return;
  const topic=st.view==="topics",peers=st.view==="peers",history=st.view==="history",smart=["scout","health","intel","strategy"].includes(st.view);
  const days=Object.fromEntries([7,14,30].map(n=>[n,count(n,"روز","days")]));
  const formats={all:f("همهٔ قالب‌ها","All formats"),long:format("long"),short:f("شورت تأییدشده","Verified Shorts"),unknown:f("قالب نامطمئن","Uncertain format")};
  panel.classList.add("radar");
  panel.innerHTML=`<div class="rdTop">
    <div class="rdModes" role="group" aria-label="${f("بخش‌های رادار ترند","Trend radar views")}">${Object.entries(labels).map(([k,t])=>`<button id="rdTab${k}" aria-pressed="${k===st.view}">${icon(({topics:"trend",strategy:"bulb",intel:"channel",peers:"users",scout:"spark",health:"pulse",history:"history",alerts:"pulse"})[k],17)}${esc(t)}${k==="alerts"&&board.unreviewed?`<b>${nf(board.unreviewed)}</b>`:""}</button>`).join("")}</div>
    ${peers||history||smart?"":`<div class="rdControls">${select("rdFormat",f("قالب ویدیو","Video format"),formats,st.format)}${segment("rdDays",days,st.days,f("بازه","Period"))}</div>`}
   </div>
   <div role="status" id="rdWorking"></div>
   ${peers||history||smart?"":marketBar()}
   ${data.rehearsal&&topic?`<section id="rsPanel" class="rdCard"></section>`:""}
   <div id="rdPanel"></div>`;
  for(const k in labels)on("rdTab"+k,()=>{
   go(k);
   if(k==="scout")$(".rdTop").scrollIntoView({block:"start"})
  });
  if(!peers&&!history&&!smart){
   bind("rdMarket",market=>{st.find="";st.focus="all";return request("radar",{market})});
   bind("rdDays",value=>request("radar",{days:Number(value)}));
   on("rdFormat",node=>request("radar",{format:node.value}),"onchange")
  }
  if(history)historyView();
  else if(st.view==="strategy")strategyDesk({st,owner,stamp,external,go,search,segment,bind});
  else if(st.view==="intel")peerDesk({board,st,owner,connected,request,paint,go,groups,genres,explain,filterWhy,stamp,external,search,segment,bind});
  else if(st.view==="health")healthView();
  else if(smart)scout();
  else if(peers)discovery();
  else if(topic)topics();
  else alerts();
  stability();
  choices.mount()
 }
 function stale(){
  return `<div class="rdCard rdMissing">${empty(board.at?
   f("آخرین پایش بیش از ۳۶ ساعت پیش بوده یا کامل نشده. برای تشخیص روند، یک پایش تازه لازم است.","The last scan is older than 36 hours or incomplete. A fresh scan is needed."):
   f("هنوز پایشی ثبت نشده. ابتدا کانال‌های مرتبط را پیدا کن.","No scan yet. Start by finding relevant channels."))}
   ${act("rdFindFirst","compass",labels.peers)}</div>`
 }
 function coverageView(){
  const audit=board.coverage;
  const partial=board.covered<board.sources;
  const reason=f({inactive:"بدون فعالیت اخیر",blocked:"فیلتر تبلیغاتی",offtopic:"خارج از موضوع",review:"نیاز به بررسی",thin:"نمونهٔ کم",empty:"بدون نمونه",pending:"در انتظار",unavailable:"در دسترس نیست"},
   {inactive:"Inactive",blocked:"Promotion filter",offtopic:"Off topic",review:"Needs review",thin:"Small sample",empty:"No sample",pending:"Pending",unavailable:"Unavailable"});
  const outside=Object.entries(audit.excluded).map(([k,n])=>(reason[k]||f("سایر","Other"))+" "+nf(n));
  const span=c=>!c.aligned?f("نمونهٔ هم‌زمان نداریم","No aligned sample"):c.whole?f("همهٔ ویدیوهای عمومی نمونه","Full public sample"):
   c.oldest?f("قدیمی‌ترین نمونه","Oldest upload")+" "+date(c.oldest):f("تاریخ‌ها نامعلوم","Unknown dates");
  return `<details id="rdCoverage" class="rdAudit" ${partial||!board.current?"open":""}>
   <summary>${f("پوشش دو دوره","Coverage across windows")} · ${nf(board.covered)} ${f("از","of")} ${count(board.sources,"کانال","channels")} <small>${esc(stamp(board.at))}</small></summary>
   <div>
    ${note(f("برای مقایسهٔ دو دوره باید سابقه تا ","Two windows need samples back to ")+date(board.prior)+f(" یا فهرست کامل ویدیوها موجود باشد. اعداد از چپ به راست، انتشارهای مرتبطِ دورهٔ قبل و این دوره‌اند."," or the full catalog. Counts show matching uploads from the previous window to the current one."))}
    ${audit.rows.map(c=>`<div class="rdSample">
     <div><bdi>${esc(c.name)}</bdi><small>${c.status==="quiet"?f("بیش از ۳۰ روز بدون انتشار مرتبط","No match in 30 days"):f("فعال","Active")} · ${span(c)}</small></div>
     <bdi dir="ltr">${c.aligned?nf(c.previous)+" → "+nf(c.current):"—"}</bdi>
     ${pill(c.covered?"recurring":"partial",c.covered?f("کامل","Covered"):f("ناقص","Partial"))}</div>`).join("")}
    ${outside.length?note(f("خارج از مقایسه در این گروه","Excluded in this group")+" · "+outside.join(" · ")):""}
    ${partial&&audit.shorter?act("rdShorter","trend",f("مقایسه با پوشش کامل در "+nf(audit.shorter)+" روز",uiLocale.format("Compare full windows of @1 days",nf(audit.shorter)))):""}
    ${!board.current&&st.market==="fa"?act("rdLocalSearch","compass",f("پیش‌نمایش کشف فارسی","Preview Persian discovery"),"primary"):""}
   </div>
  </details>`
 }
 function bindCoverage(){
  on("rdShorter",()=>{st.find="";st.focus="all";return request("radar",{days:board.coverage.shorter},()=>{
   paint();$("#rdCoverage summary")?.focus()
  })});
  on("rdLocalSearch",()=>{
   const fa=queries?.fa||"";
   Object.assign(st,{spCap:1,spFrom:null,spParent:null,spQuery:{fa},spScope:"fa"});
   openScout(null);$("#spFa")?.focus({preventScroll:true})
  })
 }
 function topics(){
  const area=$("#rdPanel");
  if(!board.fresh){area.innerHTML=stale();on("rdFindFirst",()=>go("peers"));return}
  const summary=[
   ["users",count(board.activeSources,"کانال فعال","active channels")],
   ["play",count(board.current,"ویدیوی این دوره","current uploads")],
   ["trend",count(board.growth,"روند تازه یا صعودی","new or rising")],
   ["bulb",count(board.gaps,"شکاف در عنوان‌ها","title gaps")]];
  if(!board.current){
   const text=!board.sources?f("کانالی برای مقایسه در این گروه نداریم.","There are no comparable channels in this group."):
    f("در این بازه و قالب، انتشار مرتبطی ثبت نشده. این به معنی نبود تقاضا نیست.","No matching uploads for this window and format. Viewer demand is unknown.");
   area.innerHTML=`<section class="rdCard rdMissing"><h2>${marketNames[st.market]}</h2>${empty(text)}${coverageView()}
    ${st.format!=="all"?button("rdReset",f("همهٔ قالب‌ها","All formats")):act("rdToPeers","compass",labels.peers)}</section>`;
   bindCoverage();on("rdReset",()=>request("radar",{format:"all"}));on("rdToPeers",()=>go("peers"));return
  }
  area.innerHTML=`<div class="rdContext">${summary.map(([i,t])=>`<span>${icon(i,15)}${esc(t)}</span>`).join("")}
    <details><summary>${f("روش محاسبه","Method")}</summary>
     ${note(f("تقسیم‌بندی از زبان غالب عنوان‌های عمومی کانال تخمین زده می‌شود و محل زندگی مخاطب را نشان نمی‌دهد. کانال فعال در ۳۰ روز اخیر انتشار مرتبط داشته است.","The market filter estimates channel language from public titles. It cannot infer viewer location. An active channel has a matching upload in 30 days."))}
     ${note(f(
     "این نمودار تعداد ویدیوهای منتشرشده در نمونهٔ پایش است. شمارندهٔ جست‌وجو یا تقاضای کل یوتیوب را اندازه نمی‌گیرد. روند صعودی حداقل ۳ ویدیو در ۲ کانال، رشد ۵۰ درصدی و ۲ ویدیوی بیشتر نسبت به دورهٔ قبل می‌خواهد. با صفر نمونهٔ قبلی برچسب «تازه» می‌گیرد.",
     "Counts are uploads in this sample. They do not measure platform search volume or demand. Rising requires 3 uploads across 2 channels, at least 50% growth and 2 additional uploads. A zero baseline is marked emerging."))}
     ${note(f("پوشش هر دو دوره در ","Both periods covered for ")+nf(board.covered)+f(" از "," of ")+nf(board.sources)+f(" کانال. تعداد ویدیوهای با قالب نامطمئن در دو دوره "," channels. Uncertain formats in both periods ")+nf(board.tentative))}
     ${note(f("شکاف عنوان یعنی موضوعی در دست‌کم دو کانال دیده شده و در عنوان‌های شناخته‌شدهٔ کانال تو تطابقی ندارد. ممکن است در متن ویدیو پوشش داده باشی.","A gap is a topic from two or more channels without a match in your known titles. It may still appear inside a video."))}</details>
   </div>
   ${coverageView()}
   <div class="rdSplit"><section class="rdCard rdIndex">
    <div class="rdTools">${search("rdQuery",st.find,f("جست‌وجوی موضوع یا کانال","Find topic or channel"))}
    ${segment("rdFocus",filters,st.focus,f("فیلتر موضوع","Topic filter"))}</div>
    <div class="rdRows" id="rdRows"></div>
   </section><section class="rdCard rdDetail" id="rdDetail"></section></div>`;
  bindCoverage();bind("rdFocus",v=>{st.focus=v;render()});
  $("#rdQuery").oninput=e=>{st.find=e.target.value;render()};
  function render(){
   const term=choices.compact(st.find);
   const items=board.topics.filter(t=>(st.focus==="all"||st.focus==="gap"&&t.gap&&t.channels>=2||
    st.focus==="rising"&&["rising","new"].includes(t.status)||st.focus==="broad"&&t.spread.verdict==="broad"||st.focus==="pins"&&t.pinned)&&
    (!term||[t.name,...t.evidence.flatMap(x=>[x.channel,x.title])].some(x=>choices.compact(x).includes(term))));
   list(items,"topic",t=>`<div class="rdRowName"><strong>${t.pinned?icon("tick",16):""}${esc(t.name)}</strong>
    <small>${count(t.current,"ویدیو","uploads")} · ${count(t.channels,"کانال","channels")}${board.mentions?.topics[t.id]?f(" · در متن درس‌ها"," · In transcripts"):""}</small></div>
    <div class="rdMini">${bars(t,true)}</div>${pill(t.status,states[t.status])}`,topicDetail)
  }
  render()
 }
 function list(items,key,content,details){
  const rows=$("#rdRows"),detail=$("#rdDetail");
  if(!items.length){
   if(key==="peer"&&!board.peers.length){
    rows.innerHTML=empty(f("هنوز گزینه‌ای با شواهد مرتبط نداریم.","No candidates with relevant evidence yet."));
    detail.innerHTML=empty(f("برای بررسی کانال‌های بیشتر، یک عبارت عمومی در جست‌وجوی گسترده وارد کن یا فهرست کشف کانال را بررسی کن.","Try expanding discovery with a public phrase or reviewing your saved candidates."))+button("rdReviewList",f("رفتن به کشف کانال","Open discovery"));
    on("rdReviewList",nav.discovery);
    return
   }
   rows.innerHTML=empty(f("موردی مطابق این فیلترها پیدا نشد.","No matches for these filters."))+button("rdReset",f("پاک‌کردن فیلترها","Clear filters"));
   detail.innerHTML=empty(key==="peer"?f("جست‌وجوی گسترده را با یک عبارت عمومی امتحان کن.","Try expanding discovery with a public phrase."):f("بازه یا قالب دیگری را بررسی کن.","Try another period or format."));
   on("rdReset",()=>{st.find=st.name="";st.pool=st.focus=st.genre=st.peerLang="all";if(st.format!=="all"&&key==="topic")return request("radar",{format:"all"});paint()});
   return
  }
  const picked=items.find(x=>x.id===st[key])||items[0];
  st[key]=picked.id;
  rows.innerHTML=items.map((x,i)=>`<button class="rdRow" id="rdRow${i}" aria-pressed="${x===picked}" aria-controls="rdDetail">${content(x)}${icon("next",15)}</button>`).join("");
  if(key==="peer"){
   const selected=rows.querySelector('[aria-pressed=true]');
   if(selected&&rows.scrollHeight>rows.clientHeight){
    const y=selected.getBoundingClientRect().top-rows.getBoundingClientRect().top;
    if(y<0||y+selected.offsetHeight>rows.clientHeight)rows.scrollTop+=y-(rows.clientHeight-selected.offsetHeight)/2
   }
  }
  items.forEach((x,i)=>on("rdRow"+i,()=>{
   st[key]=x.id;
   for(const b of $$("#rdRows .rdRow"))b.setAttribute("aria-pressed",String(b.id==="rdRow"+i));
   details(x);
   if(innerWidth<=1000)detail.scrollIntoView({block:"start"})
  }));
  details(picked)
 }
 function bars(t,mini=false){
  const max=Math.max(1,...t.series),span=board.days/board.bins;
  return `<div class="rdBars" dir="ltr" ${mini?'aria-hidden="true"':'role="img" aria-label="'+esc(t.name+" · "+nf(t.previous)+" → "+nf(t.current))+'"'}>
   ${t.series.map((n,i)=>{
    const end=board.prior+(i+1)*span*86400;
    const desc=stamp(end-span*86400)+" – "+stamp(end)+" · "+count(n,"ویدیو","uploads");
    return `<div class="${i<board.bins?"old":"new"}" title="${esc(desc)}"><i class="${n?"filled":"zero"}" style="height:${n/max*100}%"></i>${!mini&&n?`<b style="bottom:${n/max*100}%">${nf(n)}</b>`:""}</div>`
   }).join("")}</div>`
 }
 function spreadPanel(t){
  const s=t.spread;
  const verdict=f({incomplete:"مقایسه ناقص است",single:"فقط یک کانال",watch:"در حد سرنخ",broad:"رشد در چند کانال",sensitive:"رشد وابسته به منبع"},
    {incomplete:"Incomplete baseline",single:"One channel",watch:"Early lead",broad:"Broad growth",sensitive:"Source-sensitive growth"});
  const why={
   incomplete:f("بخشی از سابقه موجود نیست. آزمون حذف کانال انجام نمی‌شود.","Some history is missing. Source removal is unavailable."),
   single:f("برای روند چندکاناله به انتشار از کانال دیگری نیاز داریم.","A second channel needs to publish on this topic."),
   watch:f("تا آستانهٔ رشد در این بازه "+nf(s.missing)+" انتشار فاصله داریم.",uiLocale.format("This window is @1 uploads short of the growth threshold.",nf(s.missing))),
   broad:f("با کنار گذاشتن هر یک از کانال‌ها، رشد انتشار همچنان به حد لازم می‌رسد.","Growth still qualifies after removing any one channel."),
   sensitive:f("با کنار گذاشتن حداقل یک کانال، رشد انتشار به حد لازم نمی‌رسد.","Removing at least one source takes uploads below the growth criteria.")
  };
  const cell=(label,v)=>`<div><small>${label}</small><strong>${v}</strong></div>`;
  const line=c=>`<div class="rdContributor">
    <div><bdi>${esc(c.name)}</bdi><small>${c.market==="fa"?f("فارسی","Persian"):f("غیرفارسی","Non-Persian")} · ${c.covered?f("هر دو دوره","Both windows"):f("پوشش ناقص","Partial")}</small></div>
    <div><bdi dir="ltr">${nf(c.previous)} → ${nf(c.current)}</bdi><span class="rdShare"><i style="width:${100*c.current/t.current}%"></i></span></div>
    ${c.without?`<small>${f("بدون این کانال","Without this channel")} · <bdi dir="ltr">${nf(c.without.previous)} → ${nf(c.without.current)}</bdi> · ${count(c.without.channels,"کانال","channels")} · ${c.without.grows?f("رشد برقرار است","Still qualifies"):f("زیر آستانه","Below threshold")}</small>`:""}</div>`;
  return `<section class="rdSpread" data-verdict="${s.verdict}">
   <div><strong>${f("پشتوانهٔ این موضوع","Topic evidence")}</strong>${pill(s.verdict==="broad"?"rising":"recurring",verdict[s.verdict])}</div>
   <div class="rdMeasures">${cell(f("بیشترین سهم","Top share"),nf(s.leaderShare)+f("٪","%"))}${cell(f("از کانال فارسی","Persian uploads"),nf(s.persian))}${cell(f("قالب نامطمئن","Format unclear"),nf(s.uncertain))}</div>
   <p>${why[s.verdict]}</p>
   <details id="rdSources"><summary>${f("سهم هر کانال در دو دوره","Sources across both periods")}</summary>
    ${note(f("اعداد از چپ به راست، انتشارهای دورهٔ قبل و این دوره را نشان می‌دهند. درصدها از انتشارهای ثبت‌شدهٔ این دوره‌اند.","Counts run left to right from previous to current. Shares use observed uploads in the current window."))}
    ${s.rows.map(line).join("")}</details>
  </section>`
 }
 function archivePanel(t){
  const archive=board.mentions;
  if(!archive)return "";
  if(!archive.available)return note(f("خواندن آرشیو درس‌ها ممکن نبود.","Unable to read the local lesson archive."));
  const data=archive.topics[t.id];
  const scope=f("متن قابل بررسی در "+nf(archive.scanned)+" از "+nf(archive.total)+" ویدیو",uiLocale.format("Text available for @1 of @2 uploads",nf(archive.scanned),nf(archive.total)));
  if(!data)return note(scope+" · "+(archive.scanned?f("عبارت مرتبطی پیدا نشد.","No matching phrase found."):f("متنی برای بررسی نداریم.","No transcripts yet.")));
  return `<section class="rdLessons"><strong>${f("اشاره به موضوع در "+nf(data.videos)+" ویدیو",uiLocale.format("Mentioned in @1 videos",nf(data.videos)))}</strong>
    ${note(scope+" · "+f("برای تشخیص میزان پوشش، نمونه را بخوان.","Read the context before assuming full coverage."))}
    <div class="rdActions">${data.terms.map((v,i)=>act("rdRead"+i,"search",v.phrase+" · "+nf(v.videos))).join("")}</div>
    <div id="rdMentions" aria-live="polite"></div></section>`
 }
 function bindArchive(t){
  const target=$("#rdMentions");
  if(!target)return;
  let requestNo=0;
  board.mentions.topics[t.id].terms.forEach((v,i)=>on("rdRead"+i,async()=>{
   const ticket=++requestNo;
   board.mentions.topics[t.id].terms.forEach((_,k)=>$("#rdRead"+k).setAttribute("aria-pressed",String(k===i)));
   target.textContent=f("در حال خواندن درس‌ها…","Reading local lessons…");
   try{
    const r=await call("production_lookup",{topic:v.phrase,format:"all"},owner);
    if(!alive()||!target.isConnected||requestNo!==ticket)return;
    target.innerHTML=note(f("اولین نمونه از هر ویدیو","First matching cue per video")+" · "+count(r.matches,"تطبیق","matches"))+r.items.map(item=>{
     const h=item.hits[0];
     return `<article><bdi>${esc(item.title)}</bdi>
      <small><bdi dir="ltr">${h.time?esc(h.time):"#"+nf(h.line)}</bdi> · ${count(item.count,"تطبیق","matches")}</small>
      <blockquote>${h.before?`<span>${esc(h.before.text)} </span>`:""}<b>${esc(h.text)}</b>${h.after?`<span> ${esc(h.after.text)}</span>`:""}</blockquote>
     </article>`
    }).join("")+button("rdCloseMentions",f("بستن نمونه‌ها","Hide samples"));
    on("rdCloseMentions",()=>{requestNo++;target.replaceChildren();$("#rdRead"+i).setAttribute("aria-pressed","false");$("#rdRead"+i).focus()});
   }catch(e){if(alive()&&target.isConnected&&requestNo===ticket)target.textContent=e.message}
  }))
 }
 function projectBrief(t){
  const lanes=["short","long","post"];
  return `<details class="rdPlan" id="rdPlan"><summary>${icon("layers",18)}${f("پیش‌نویس در میز تولید","Draft in Production")}</summary>
    ${note(f("قالب را انتخاب کن. خلاصهٔ شواهد و شناسهٔ یک نمونه از هر کانال، تا ۴ کانال، به پیش‌نویس می‌رود. ذخیره با خودت است.","Choose a format. The unsaved draft includes an evidence summary and one public example per channel, up to four."))}
    <div class="rdActions">${lanes.map(k=>act("rdPlan-"+k,"plus",format(k))).join("")}</div></details>`
 }
 function connectBrief(t){
  for(const kind of ["short","long","post"])on("rdPlan-"+kind,async()=>{
   if(locked||!alive())return;
   const unique=new Map();
   for(const v of t.evidence){
    if(unique.size>=4)break;
    if(v.current&&!unique.has(v.cid)&&/^[A-Za-z0-9_-]{11}$/.test(v.id))
     unique.set(v.cid,v.channel.replace(/[\r\n]/g," ")+" · https://www.youtube.com/watch?v="+v.id)
   }
   const a=board.mentions,m=a?.topics[t.id];
   const notes=[
    t.idea,"",
    f("رادار انتشار","Upload radar")+" · "+stamp(board.at)+" · "+marketNames[st.market]+" · "+count(board.days,"روز","days"),
    states[t.status]+" · "+count(t.channels,"کانال","channels")+" · "+f("انتشارهای این دوره ","Current ")+nf(t.current)+" · "+f("دورهٔ قبل ","Previous ")+nf(t.previous),
    f("پوشش دو دوره ","Covered sources ")+nf(board.covered)+" / "+nf(board.sources)+" · "+f("سهم بزرگ‌ترین منبع ","Largest source ")+nf(t.spread.leaderShare)+"% · "+f("از کانال فارسی ","Persian uploads ")+nf(t.spread.persian),
    a?.available?f("اشاره در متن "+nf(m?.videos||0)+" ویدیو از "+nf(a.scanned)+" ویدیوی بررسی‌شده",uiLocale.format("Mentions in @1 of @2 transcripts",nf(m?.videos||0),nf(a.scanned))):"",
    t.status==="partial"?f("بخشی از سابقه ناقص است. نتیجهٔ رشد نامعلوم است.","Partial history. Growth is unknown."):"",
    f("فراوانی انتشار به‌تنهایی برای سنجش تقاضای مخاطب کافی نیست.","Upload frequency alone does not establish audience demand.")
   ].filter(Boolean).join("\n");
   const title=f({short:"یک سؤال دربارهٔ ",long:"آموزش گام‌به‌گام ",post:"نظر شما دربارهٔ "},
    {short:"One question about ",long:"A step-by-step guide to ",post:"What do you think about "})[kind]+t.name+(kind==="post"?f(" چیست؟","?"):"");
   const fields={title:title.slice(0,100),topic:t.name.slice(0,250),format:kind,notes,sources:[...unique.values()].join("\n")};
   const channel=data.profile.channel_id;
   productionDesk.jump={owner,channel,brief:fields,back:{owner,channel,days:st.days,format:st.format,market:st.market,find:st.find,focus:st.focus,topic:t.id}};
   page=11;return load()
  })
 }
 function topicDetail(t){
  const detail=$("#rdDetail"),prior=t.status==="partial";
  const samples=t.evidence.filter(x=>x.current);
  const titleLinks=items=>items.map(v=>`<article class="rdClip"><div>${external(v.id,v.title)}
   <small><bdi>${esc(v.channel)}</bdi> · ${date(v.published)} · ${format(v.origin==="hint"?"unknown":v.format)} · <bdi class="rdMatch">${esc(v.phrase)}</bdi></small></div>
   <span title="${esc(stamp(board.at))}">${num(v.views)}<small>${f("بازدید کل","lifetime views")}</small></span></article>`).join("");
  const countPeriod=(n,caption,tone)=>`<div class="rdNumber ${tone}"><strong>${nf(n)}</strong><small>${caption}</small></div>`;
  const progress=prior?
   f("پوشش کامل "+nf(board.covered)+" از "+nf(board.sources)+" کانال. تا کامل‌شدن داده‌های مقایسه، هشداری برای رشد موضوع صادر نمی‌شود.",
   uiLocale.format("Full coverage for @1 of @2 channels. Topic growth alerts are paused for this incomplete comparison.",nf(board.covered),nf(board.sources))):
   f("معیار رشد در این بازه، حداقل "+nf(t.required)+" ویدیو از ۲ کانال است. این موضوع در "+nf(t.channels)+" کانال دیده شد.",
   t.channels===1?uiLocale.format("Growth requires at least @1 uploads from 2 channels. This topic appeared on @2 channel.",nf(t.required),nf(t.channels)):uiLocale.format("Growth requires at least @1 uploads from 2 channels. This topic appeared on @2 channels.",nf(t.required),nf(t.channels)));
  detail.innerHTML=`<button class="rdBack" id="rdBack">${icon("next",16)}${f("فهرست موضوع‌ها","Back to topics")}</button>
    <div class="rdHeading"><div><h2>${esc(t.name)}</h2><small>${t.origin==="phrase"?f("عبارت مشترک در عنوان‌ها","Repeated phrase"):f("موضوع مشترک در عنوان‌ها","Topic in titles")}</small></div>
    ${act("rdPin",t.pinned?"tick":"plus",t.pinned?f("نشان‌شده","Saved"):f("نشان کردن","Save topic"))}</div>
    <div class="rdChart">
     <div class="rdTotals">${countPeriod(t.current,f("انتشار این دوره","This period"),"now")}${countPeriod(t.previous,f("دورهٔ قبل","Previous"),"then")}
      ${pill(t.status,states[t.status])}</div>
     ${bars(t)}
     <div class="rdAxis" dir="ltr"><span>${date(board.prior)}</span><span>${date(board.start)}</span><span>${date(board.at)}</span></div>
     <div class="rdCriteria ${prior?"partial":""}">${icon("info",15)}${esc(progress)}</div>
    </div>
    ${spreadPanel(t)}
    <div class="rdGap">${icon(t.gap?"bulb":"info",21)}<div>
     <strong>${!board.own?f("فهرست کانال هنوز خالی است","No channel catalog yet"):t.gap?(t.channels>=2?f("شکاف در عنوان‌ها","Title gap"):f("سرنخ از یک کانال","Single-channel lead")):f("موضوع مشابه در کانال تو","Already in your titles")}</strong>
     ${note(t.own.length?t.own.join(" · "):t.gap?f("در "+nf(board.own)+" عنوان شناخته‌شده تطابقی پیدا نشد.", uiLocale.format("No match in @1 known titles.",nf(board.own))):f("برای مقایسه، فهرست کانال را کامل کن.","Add your channel catalog to check overlap."))}
     <p>${esc(t.idea)}</p></div></div>
    ${archivePanel(t)}
    ${projectBrief(t)}
    <div class="rdActions">${act("rdDraft","pen",f("باز کردن در کارگاه","Open in studio"),"primary")}${act("rdSuggest","compass",f("کشف کانال مشابه","Find related peers"))}</div>
    <div class="rdSectionTitle">${title("play",f("نمونه‌های این دوره","Current samples"))}<span>${nf(t.current)}</span></div>
    ${titleLinks(samples.slice(0,4))}
    ${samples.length>4?`<details><summary>${f("نمایش بقیه","Show more")}</summary>${titleLinks(samples.slice(4))}</details>`:""}
    ${t.previous?`<details><summary>${f("نمونه‌های دورهٔ قبل","Previous samples")} · ${nf(t.previous)}</summary>${titleLinks(t.evidence.filter(x=>!x.current))}</details>`:""}`;
  bindArchive(t);connectBrief(t);
  $("#rdPin").setAttribute("aria-pressed",String(t.pinned));
  on("rdPin",()=>request("radar_mark",{mark:"pins",item:t.id,enabled:!t.pinned},()=>{
   paint();
   const selected=$(".rdRow[aria-pressed=true]"),rows=$("#rdRows");
   if(selected)rows.scrollTop+=selected.getBoundingClientRect().top-rows.getBoundingClientRect().top-8;
   ($("#rdPin")||$("#rdReset"))?.focus({preventScroll:true})
  }));
  on("rdDraft",()=>startDraft(t.name,t.idea));
  on("rdSuggest",()=>{st.q=t.queries;st.scope="both";st.extras=[];st.expanding=true;go("peers");$("#rdFa").focus()});
  back()
 }
 function back(){
  on("rdBack",()=>{$(".rdRow[aria-pressed=true]")?.focus();$("#rdRows").scrollIntoView({block:"center"})})
 }

 const phrases=h=>(h.steps?h.steps.map(x=>x.term):[...Object.values(h.queries||{}),...(h.variants||[]).map(x=>x[1])]).map(t=>`<bdi>${esc(t)}</bdi>`).join(" · ");
 const sourceName=f({focused:"موضوع دقیق",pattern:"از درس‌های رقبا",channel:"جست‌وجوی کانال",rising:"کشف مدرس‌های کوچک",successful:"مسیر موفق",own:"کانال شما",peer:"رقبا",previous:"مرحلهٔ قبل",seed:"عبارت اصلی",synonym:"هم‌معنی",finglish:"فینگلیش",related:"موضوع مرتبط"},
                    {focused:"Focused",pattern:"Peer lessons",channel:"Channel search",rising:"Small educators",successful:"Proven query",own:"Your titles",peer:"Peers",previous:"Last stage",seed:"Seed",synonym:"Synonym",finglish:"Finglish",related:"Related"});
 const modeName=f({channel:"نام کانال",rising:"۹۰ روز اخیر",relevance:"مرتبط‌ترین",date:"تازه‌ترین",viewCount:"پربازدید",archive:"پربازدید قدیمی"},
                  {channel:"Channel name",rising:"Last 90 days",relevance:"Relevance",date:"Latest",viewCount:"Most viewed",archive:"Popular archive"});
 const stageText=h=>count(h.phase,"از ۳","of 3");
 const pathLabel=x=>`<span class="spSource sp-${x.source}">${sourceName[x.source]}</span><span>${modeName[x.mode]}</span>`;
 const trail=h=>h?.steps?`<details class="spTrail"><summary>${icon("compass",16)}${f("مسیرهای کشف","Discovery paths")} · ${f("مرحلهٔ ","Stage ")}${stageText(h)}</summary>
  <small>${f("ممکن است یک کانال از چند مسیر پیدا شده باشد. آمار کل، هر کانال را یک بار می‌شمارد.","A channel can appear under multiple paths. Totals count each channel once.")}</small>
  ${h.steps.map(x=>`<details><summary><bdi>${esc(x.term)}</bdi> · ${modeName[x.mode]}${x.page===2?f(" · صفحهٔ دوم"," · Page 2"):""} · ${count(x.found,"کانال","channels")}</summary>
   <div class="spMeta">${pathLabel(x)}<bdi>${esc(x.topic)}</bdi>${x.proof.map(n=>`<bdi>${esc(n)}</bdi>`).join("")}</div>
   <p>${[count(x.unseen,"گزینهٔ تازه","new candidates"),count(x.reviewed,"بررسی موفق","reviewed"),count(x.direct,"مستقیم جدید","new direct")].join(" · ")}</p>
   ${h.outcomes.map(c=>{const route=c.routes?.find(y=>y.step===x.id);return route?`<div class="spLink"><bdi>${esc(c.name)}</bdi>${pill(c.group,groupName(c.group))}${route.video?external(route.video,route.title):""}</div>`:""}).join("")}
  </details>`).join("")}</details>`:"";
 function sourceEvidence(c){
  const h=board.history.find(x=>x.run===c.originRun),row=h?.outcomes?.find(x=>x.id===c.id);
  if(row?.linked)return `<div class="hzOrigin">${icon("network",17)} ${f("معرفی‌شده در توضیحات","Linked in description")} · ${external(row.linked.source,row.linked.name,true)} ${row.linked.video?external(row.linked.video,f("ویدیوی منبع","Source video")):""}</div>`;
  if(!row?.routes?.length)return "";
  return `<details class="spTrail"><summary>${icon("compass",16)}${f("چطور پیدا شد؟","How was this found?")} · ${count(row.routes.length,"مسیر","paths")}</summary>
   ${row.routes.map(r=>{
    const x=h.steps.find(z=>z.id===r.step);
    return x?`<div class="spRoute"><div class="spMeta">${pathLabel(x)}<span>${f("مرحلهٔ ","Stage ")}${nf(h.phase)}</span></div>
    <p><bdi>${esc(x.topic)}</bdi> ${icon("next",14)} <bdi>${esc(x.term)}</bdi></p>
    ${x.proof.length?`<small>${f("عنوان‌های ","Titles by ")}${x.proof.map(n=>`<bdi>${esc(n)}</bdi>`).join(" · ")}</small>`:""}
    ${r.video?external(r.video,r.title):x.mode==="channel"?note(f("پیدا شده با جست‌وجوی مستقیم کانال","Found via a channel search")):note(f("نمونهٔ عمومی تأیید نشد.","No verified public example."))}</div>`:""
   }).join("")}</details>`
 }
 const nextPossible=h=>h?.steps&&!h.pending&&h.phase<board.searchBudget.phases&&h.spent<board.searchBudget.chain&&!board.history.some(x=>x.parent===h.run);
 function openScout(h){
  st.spParent=h?.run||null;
  if(h){st.spQuery={...h.queries};st.spScope=scopeFor(st.spQuery)}
  go("scout");$(".spHero")?.scrollIntoView({block:"start"})
 }
 const filterWhy=f({drift:"انحراف موضوعی",topic:"نامرتبط با موضوع",language:"شاهد فارسی کافی نیست",promotion:"تبلیغات یا نام نامناسب",sample:"فارسی در نمونه تأیید نشد"},
   {drift:"Topic drift",topic:"Off topic",language:"Insufficient Persian evidence",promotion:"Promotional source",sample:"Persian not confirmed"});
 function pulseText(p){
  if(!p)return "";
  const parts=[];
  if(p.new)parts.push(count(p.age,"روز از ساخت کانال","days since creation"));
  if(p.instructor)parts.push(f("آموزشی · ","Educator · ")+count(p.subscribers,"مشترک","subscribers"));
  else if(p.small)parts.push(f("زیر ۱٬۰۰۰ مشترک","Under 1,000 subscribers"));
  if(p.rising)parts.push(f("انتشار رو به رشد","More uploads"));
  return parts.join(" · ")
 }
 function pulseDetail(c){
  const p=c.pulse;
  if(!p||!["direct","practice","reference","inspect"].includes(c.group))return "";
  return `<section class="iqPulse"><strong>${icon("pulse",16)}${pulseText(p)||f("آهنگ انتشار","Publishing activity")}</strong>
    <p>${count(p.current,"ویدیوی مرتبط در ۳۰ روز","related uploads in 30 days")} · ${p.covered?count(p.previous,"در ۳۰ روز قبل","in prior 30 days"):f("دورهٔ قبل ناقص است","Prior window incomplete")}</p>
    <small>${p.age==null?f("تاریخ ساخت در نمونه نیست.","Creation date unavailable."):p.new?"":count(p.age,"روز از ساخت کانال","days since creation")}</small></section>`
 }
 function quality(key,view="overview"){
  if(locked)return;
  const c=board.chains.find(x=>x.chain===key)||board.chains[0],area=$("#rdPanel");
  if(!c&&view!=="versions")view="versions";
  const tabs={...(c?{overview:f("نمای کلی","Overview"),keywords:f("عبارت‌ها","Queries"),channels:f("کانال‌ها","Channels"),audit:f("مسیرها و حذف‌ها","Routes & exclusions")} :{}),versions:f("مقایسهٔ نسخه‌ها","Versions")};
  const field=c?select("iqChain",f("انتخاب مسیر","Select chain"),Object.fromEntries(board.chains.map((x,i)=>[x.chain,stamp(x.at)+" · "+Object.values(x.queries).join(" · ")])),c.chain):"";
  area.innerHTML=`<div class="iqBar">
    <div>${title("pie",f("گزارش کشف هوشمند","Discovery report"))}<small>${f("خواندن گزارش ذخیره‌شده · بدون مصرف API","Saved results · no API calls")}</small></div>
    ${field}${act("iqBack","search",f("بازگشت به جست‌وجو","Back to search"))}</div>
    ${segment("iqTabs",tabs,view,f("بخش گزارش","Report section"))}
    <div id="iqBody"></div>`;
  const body=$("#iqBody");
  const number=n=>n==null?"—":nf(n);
  const metric=(k,n)=>`<div><span>${k}</span><bdi>${number(n)}</bdi></div>`;
  const old=c&&c.stages.some(x=>x.early==null);
  const stage=i=>nf(i);
  const oldVersion=c?.stages[0]?.version||"";
  const reductions=old?c?.screened.reduce((acc,x)=>{if(x.reason&&x.reason!=="sample")acc[x.reason]=(acc[x.reason]||0)+1;return acc},{}):
    c?.stages.reduce((acc,x)=>{for(const [k,v] of Object.entries(x.reasons))acc[k]=(acc[k]||0)+v;return acc},{});
  const simulation=old&&c.full&&c.fresh&&c.stages.every(x=>x.early==null)?`<section class="iqSimulation">
    <strong>${icon("swap",16)}${f("بازپخش همین مسیر","Same-chain simulation")} · <bdi dir="ltr">v${esc(oldVersion)} → v${esc(data.build)}</bdi></strong>
    <div>${f("خواندن فهرست ویدیوها","Playlist reads")} <bdi dir="ltr">${nf(c.fresh)} → ${nf(c.fresh-c.pre)}</bdi>
    <span>${f(nf(Math.round(1000*c.pre/c.fresh)/10)+"٪ کاهش در بازپخش",uiLocale.format("@1% fewer in simulation",nf(Math.round(1000*c.pre/c.fresh)/10)))}</span></div>
    <small>${f("این برآورد روی نمونهٔ قبلی است. صرفه‌جویی واقعی کل API پس از اجرای تازه مشخص می‌شود.","Estimate from the previous sample. Actual API savings require another live run.")}</small>
   </section>`:"";
  const liveEarly=c?.stages.reduce((a,x)=>a+(x.early||0),0),liveLate=c?.stages.reduce((a,x)=>a+x.late,0);
  const early=old?c.pre:liveEarly,late=old?c.post:liveLate;
  let pathId=null;
  function show(k){
   pathId=null;
   for(const b of $$("#iqTabs button"))b.setAttribute("aria-pressed",String(k===b.dataset.value));
   view=k;
   if(k==="audit"){audit();return}
   if(k==="versions"){versions();return}
   if(k==="channels"){channels();return}
   if(k==="keywords"){keywords();return}
   const ok=c.full,after=old?c.covered-early-late:c.fresh-late;
    const max=Math.max(1,old?c.covered:early+c.fresh);
   const line=(n,label,cl)=>`<div class="iqLine"><span>${label}</span><div><i class="${cl}" style="width:${100*n/max}%"></i></div><bdi>${nf(n)}</bdi></div>`;
   const short=c.screened.filter(x=>x.verified&&!x.reason&&["direct","practice","reference"].includes(x.current));
   const newest=c.screened.filter(x=>x.verified&&!x.reason&&pulseText(x.pulse)&&["direct","practice","reference"].includes(x.current));
   const focus=Array.from(new Set([...short,...newest])).sort((a,b)=>(b.current==="direct")-(a.current==="direct")||b.pulse?.current-a.pulse?.current);
   const visit=x=>`<div class="iqContact">${external(x.id,x.name,true)}${pill(x.current,groupName(x.current))}
     <small>${[pulseText(x.pulse),x.pulse?count(x.pulse.current,"ویدیوی مرتبط در ۳۰ روز","related uploads in 30 days"):""].filter(Boolean).join(" · ")}</small></div>`;
   body.innerHTML=`<section class="rdCard iqHero">
    <div class="iqHeadline"><strong>${icon("spark",18)}${f("مسیر کشف","Search chain")} · <bdi>${esc(Object.values(c.queries).join(" · "))}</bdi></strong>
    <span>${c.pending?count(c.pending,"در صف","queued"):f("صف خالی","Queue empty")}</span></div>
    <div class="iqMetrics">${metric(f("جست‌وجو","Searches"),c.calls)}${metric(f("کانال تازهٔ بررسی‌شده","New reviews"),c.fresh)}
    ${metric(f("مستقیم هنگام ثبت","Direct at review"),c.recorded)}${metric(f("مستقیم در بازتحلیل","Direct on replay"),c.active)}</div>
    <small>${ok?f("هر کانال با شناسهٔ یکتای یوتیوب یک بار شمرده شده است.","Distinct channel IDs across stages."):f("پوشش ناقص یا صف باز است. مقایسهٔ نهایی در دسترس نیست.","Partial coverage or pending reviews. Final comparison unavailable.")}</small>
   </section>
   <div class="iqPair"><section class="rdCard iqScreen">
    <div class="rdHeading">${title("shield",old?f("بازپخش فیلتر روی نمونهٔ قبلی","Filter simulation"):f("فیلترهای اجراشده","Actual screening"))}</div>
    <p>${old?f("برآورد محلی از عنوان‌های ذخیره‌شده. تعداد درخواست‌های زنده قابل محاسبه نیست.","Estimate from saved titles. Live request savings are unknown."):f("تعداد کانال‌ها در هر گام بررسی","Channel counts during review")}</p>
    ${line(early,f("حذف پیش از جزئیات","Before details"),"warn")}
    ${Object.keys(reductions).length?`<div class="iqWhy">${Object.entries(reductions).map(([k,v])=>`<span>${nf(v)} ${esc(filterWhy[k]||k)}</span>`).join("")}</div>`:""}
    ${line(late,f("رد زبان پس از بررسی","After language check"),"foreign")}
    ${line(after,f("باقی‌مانده","Retained"),"good")}
    <small>${old?count(c.covered,"نمونهٔ قابل بازپخش","replayable channels"):""} ${old&&ok&&c.active?f(" · "+nf(c.kept)+" از "+nf(c.active)+" رقیب مستقیم باقی ماند.", uiLocale.format(" · @1 of @2 direct peers retained.",nf(c.kept),nf(c.active))):""}
    ${f(" موارد باقی‌مانده می‌توانند غیرفعال یا نیازمند بررسی باشند."," Retained results can include inactive or unqualified channels.")}</small>
    ${button("iqSee",f("بررسی کانال‌ها","Inspect channels"))} ${button("hzAudit",f("چرا حذف شدند؟","Why excluded?"))}
   </section>
   <section class="rdCard iqStages">
    ${title("history",f("نتیجهٔ هر مرحله","Stage breakdown"))}
    ${c.stages.map((s,i)=>`<button type="button" class="iqStage" id="iqStage${i}">
     <b>${stage(s.phase)}</b><span><strong>${count(s.calls,"جست‌وجو","searches")} · ${count(s.new,"کانال تازه","new channels")}</strong>
     <small>${count(s.unique,"یکتا","unique")} · ${count(s.known,"از قبل شناخته‌شده","known")}${s.early!=null?" · "+count(s.early,"حذف اولیه","screened out"):""}</small>
     <small>${esc(stamp(s.at))} · <bdi>v${esc(s.version)}</bdi></small></span>${icon("next",15)}</button>`).join("")}
    ${button("iqRanks",f("امتیاز عبارت‌ها","Query scores"))}
   </section></div>
   <section class="rdCard iqSignals"><div class="rdHeading">${title("pulse",f("کانال‌های قابل پیگیری","Channels to revisit"))}
    <small>${f("رشد انتشار و تغییر مشترکان جدا محاسبه می‌شوند.","Posting activity and subscriber growth are separate.")}</small></div>
    ${focus.length?`<div class="iqCards">${focus.slice(0,6).map(visit).join("")}</div>`:note(f("در این مسیر هنوز رقیب فعال تأییدشده‌ای با این فیلتر نداریم.","No qualifying active peers for this filter yet."))}
    <details><summary>${f("رشد مشترکان در فهرست پایش و روش محاسبه","Watchlist subscriber growth and criteria")}</summary>
     <p>${f("تازه‌کار یعنی کمتر از ۹۰ روز از ساخت کانال و حداقل دو انتشار مرتبط. رشد انتشار به دو دورهٔ کامل ۳۰ روزه، حداقل سه انتشار تازه، دو مورد بیشتر و حداقل ۵۰٪ افزایش یا شروع از صفر نیاز دارد. کوچک بودن به‌تنهایی نشانهٔ تازگی نیست.","New requires age under 90 days and two recent uploads. Rising requires complete 30-day windows, three current uploads, two more than before and at least 50% growth or a zero baseline. Size alone does not establish age.")}</p>
     ${board.subscriberGrowth.length?board.subscriberGrowth.map(x=>`<div>${external(x.id,x.name,true)} · +${count(x.delta,"مشترک","subscribers")} · ${esc(stamp(x.start))} ← ${esc(stamp(x.end))}</div>`).join(""):note(f("هنوز افزایش مشترک با دو شمارش معتبر به فاصلهٔ ۱ تا ۷ روز ثبت نشده است.","No confirmed subscriber increase between readings 1–7 days apart."))}
    </details>
   </section>`;
   on("hzAudit",()=>show("audit"));on("iqSee",()=>show("channels"));on("iqRanks",()=>show("keywords"));
   c.stages.forEach((s,i)=>on("iqStage"+i,()=>{st.compare=s.run;go("history");$(".dxCompare")?.scrollIntoView({block:"start"})}))
  }
  function keywords(){
   const value=x=>x.adjusted??x.score;
   const list=[...c.grades].sort((a,b)=>(value(b)??-1)-(value(a)??-1)||b.fresh-a.fresh);
   body.innerHTML=`<section class="rdCard iqScores">
    <div class="rdHeading">${title("sort",f("بازده عبارت‌ها","Query yield"))}<small>${f("امتیاز از ۱۰۰ · سهم کانال‌های مفید","Score out of 100 · useful leads")}</small></div>
    <p>${f("روی هر عبارت بزن تا کانال‌های همان جست‌وجو را ببینی. یک کانال ممکن است از چند مسیر پیدا شده باشد.","Choose a query to see its channels. Sources may overlap.")}</p>
    <details><summary>${f("روش امتیازدهی و اثر آن بر پیشنهادها","How scoring affects suggestions")}</summary>
     <p>${f("برای هر کانال جدید، رقیب مستقیم ۱۰۰، تمرین ۶۰، مرجع خارجی ۵۰، وقفه ۲۵ و نیازمند بررسی ۱۰ امتیاز دارد. سایر موارد صفرند. میانگین بر همهٔ گزینه‌های تازه با احتساب ردشده‌ها محاسبه می‌شود. در جست‌وجوی فقط فارسی، کانال غیرفارسی امتیازی ندارد. عبارت‌های کم‌بازده تا ۷ روز اولویت کمتری دارند.","Per new candidate, direct scores 100, practice 60, reference 50, quiet 25 and review 10. Others score zero. The average includes rejected candidates. Non-Persian channels get zero in Persian-only mode. Poor performers are deprioritized for seven days.")}</p>
    </details>
    ${list.map((x,i)=>`<button class="iqTerm" id="iqTerm${i}" type="button">
      <span><bdi>${esc(x.term)}</bdi><small>${f("مرحلهٔ ","Stage ")}${nf(x.phase)} · ${modeName[x.mode]}${x.page===2?f(" · صفحهٔ دوم"," · Page 2"):""} · ${sourceName[x.source]}</small></span>
      <span>${count(x.fresh,"گزینهٔ تازه","new candidates")} · ${count(x.reviewed,"بررسی","reviewed")}<small>${count(x.found,"پیدا شده","found")} · ${count(x.early,"حذف اولیه","early exclusions")}</small></span>
      <span class="iqGrade"><bdi>${number(value(x))}</bdi><i><em style="width:${value(x)||0}%"></em></i>
       <small>${x.score==null?f("در انتظار صف","Pending"):x.adjusted!=null&&x.adjusted!==x.score?f("ثبت اولیه ","Recorded ")+number(x.score):f("امتیاز","Score")}</small></span>${icon("next",15)}
     </button>`).join("")}</section>`;
   list.forEach((x,i)=>on("iqTerm"+i,()=>{show("channels");pathId=x.id;$("#iqFind").value=x.term;$("#iqFind").oninput();$("#iqFind").focus()}))
  }
  function channels(){
   const categories=f({all:"همه",small:"مدرس‌های کوچک",keep:"باقی‌مانده",direct:"مستقیم",signal:"تازه و رشد",out:"حذف",unknown:"نامشخص"},{all:"All",small:"Small educators",keep:"Kept",direct:"Direct",signal:"New & rising",out:"Excluded",unknown:"Unknown"});
   let filter="all";
   body.innerHTML=`<section class="rdCard iqList">
    <div class="rdHeading">${title("users",f("کانال‌های همهٔ مراحل","Channels across stages"))}<small id="iqCount" role="status"></small></div>
    <p>${old?f("دلیل حذف، نتیجهٔ بازپخش روی عنوان‌های موجود است. سابقهٔ اصلی تغییر نکرده.","Exclusions are simulated using retained titles. Original records are unchanged."):f("فهرست زیر شامل کانال‌های بررسی‌شده است. برای دیدن دلیل حذف‌های اولیه، «مسیرها و حذف‌ها» را باز کن.","Reviewed channels only. Open Routes & exclusions for early filters.")}</p>
    ${search("iqFind","",f("نام کانال یا عبارت جست‌وجو","Channel or query"))}
    ${segment("iqFilter",categories,"all",f("فیلتر نتیجه","Result filter"))}
    <div id="iqRows"></div></section>`;
   function render(){
    const term=choices.compact(val("iqFind"));
    const list=c.screened.filter(x=>{
      const g=x.current||x.group;
      return (!pathId||x.stepIds.includes(pathId))&&(!term||[x.name,...x.terms].some(t=>choices.compact(t).includes(term)))&&
       (filter==="all"||filter==="unknown"&&!x.verified||filter==="out"&&x.reason||
        x.verified&&!x.reason&&(filter==="keep"||filter==="small"&&x.pulse?.instructor||filter==="direct"&&g==="direct"||
        filter==="signal"&&(x.pulse?.new||x.pulse?.rising)))
    }).sort((a,b)=>Number(!!a.reason)-Number(!!b.reason)||Number(b.current==="direct")-Number(a.current==="direct")||a.phase-b.phase);
    $("#iqCount").textContent=count(list.length,"کانال","channels");
    $("#iqRows").innerHTML=list.map((x,i)=>`<div class="iqResult">
     <span>${external(x.id,x.name,true)}<small>${f("مرحلهٔ ","Stage ")}${nf(x.phase)} ${x.origin?f("· از پیوندهای ","· linked by ")+esc(x.origin.name):""} ${x.terms.map(t=>`<bdi>${esc(t)}</bdi>`).join(" · ")}</small></span>
     <span>${pill(x.current||x.group,groupName(x.current||x.group))}<small>${!x.verified?f("نمونه در دسترس نیست","Evidence unavailable"):x.reason?filterWhy[x.reason]:pulseText(x.pulse)||f("از فیلتر عبور کرد","Passed screening")}</small></span>
     ${board.peers.some(y=>y.id===x.id)?button("iqOpen"+i,f("جزئیات","Details")):""}</div>`).join("")||empty(f("کانالی با این شرایط وجود ندارد.","No channels match these filters."));
    list.forEach((x,i)=>on("iqOpen"+i,()=>{
     st.pool=x.current==="ignored"?"ignored":"all";st.peer=x.id;st.peerLang=st.genre="all";st.name="";go("peers");$("#rdDetail").scrollIntoView({block:"start"})
    }))
   }
   bind("iqFilter",k=>{filter=k;render()});$("#iqFind").oninput=e=>{if(e)pathId=null;render()};render()
  }
  function audit(){
   const runs=c.stages.map(s=>board.history.find(h=>h.run===s.run)).filter(Boolean);
   const saved=h=>h.rejected??(h.outcomes||[]).filter(x=>x.group==="filtered").map(x=>({
    name:x.name,id:x.id,steps:x.routes?.map(r=>r.step),late:true,reason:x.reasons?.[0]==="language"?"sample":x.reasons?.[0]||"noMatch"
   }));
   const rejects=runs.flatMap(h=>saved(h).map(x=>({...x,phase:h.phase,terms:h.steps.filter(s=>x.steps?.includes(s.id)).map(s=>s.term)})));
   const missing=runs.reduce((n,h)=>n+(!h.rejected?h.early||0:0),0);
   const changes=runs.flatMap(h=>h.steps.filter(x=>x.replaced));
   const networks=runs.filter(h=>h.network).map(h=>h.network);
   const links=networks.flatMap(x=>x.links);
   const reads=runs.every(h=>h.reads)?runs.reduce((n,h)=>n+Object.values(h.reads).reduce((a,b)=>a+b,0),0):null;
   const known=runs.reduce((n,h)=>n+(h.known??h.excluded),0);
   const ids=runs.reduce((n,h)=>n+h.unique,0);
   const tallies=runs.flatMap(h=>h.steps);
   const route=(symbol,name,test)=>`<div><i>${icon(symbol,18)}</i>${name}<bdi>${nf(tallies.filter(test).length)}</bdi></div>`;
   body.innerHTML=`<section class="rdCard hzAudit">
    <div class="rdHeading">${title("compass",f("مسیرهای جست‌وجو","Search routes"))}<span class="dxTag">${count(c.calls,"جست‌وجو","searches")}</span></div>
    <div class="hzPaths">
     ${route("users",f("نام کانال","Channels"),x=>x.mode==="channel")}
     ${route("pulse",f("انتشار تازه","Recent videos"),x=>x.mode==="rising")}
     ${route("search",f("سایر ویدیوها","Other videos"),x=>!["channel","rising"].includes(x.mode))}
    </div>
    <div class="hzRepeat"><div><strong>${f("کانال‌های از قبل شناخته‌شده","Previously known channels")} ${ids?"· "+nf(Math.round(1000*known/ids)/10)+f("٪","%"):""}</strong>
       <bdi>${nf(known)} / ${nf(ids)}</bdi></div><progress max="${ids||1}" value="${known}" aria-label="${f("کانال‌های تکراری","Repeat channels")}"></progress>
       <small>${f("جمع شناسه‌های یکتا در هر مرحله. ممکن است یک کانال در چند مرحله دیده شود.","Sum of per-stage unique IDs. A channel can appear in more than one stage.")}</small></div>
    ${reads!=null?`<p>${count(reads,"درخواست خواندن شامل جست‌وجو و جزئیات","data reads including search and details")} · ${f("این عدد معادل واحد سهمیه نیست.","Not a quota-unit count.")}</p>`:""}
    ${changes.length?`<div class="hzChanges"><strong>${f("جایگزینی در همان سقف","Swaps within the cap")}</strong>${changes.map(x=>`<div><small>${x.page===2?f("صفحهٔ دوم","Second page"):f("بازده کم پس از فیلتر","Low yield after screening")} · <bdi>${esc(x.trigger)}</bdi></small>
         <s>${esc(x.replaced)}</s> ${icon("swap",16)} <bdi>${esc(x.term)}</bdi></div>`).join("")}</div>`:""}
    ${networks.length?`<details class="hzLinks" open><summary>${f("پیوندهای رقبا","Peer links")} · ${count(networks.reduce((n,x)=>n+x.references,0),"ارجاع","references")} · ${count(links.length,"کانال از مسیر پیوند","linked candidates")}</summary>
       ${links.map(x=>`<div>${x.origin.root?external(x.origin.root,x.origin.rootName,true)+" "+icon("next",14)+" ":""}${external(x.origin.source,x.origin.name,true)} ${icon("next",14)} ${external(x.id,x.name||x.id,true)} ${x.origin.video?external(x.origin.video,f("ویدیوی منبع","Source video")):""}</div>`).join("")}
       </details>`:""}
   </section>
   <section class="rdCard hzRejects">
     <div class="rdHeading">${title("eye",f("بررسی حذف‌ها","Exclusion log"))}<span id="hzTotal" class="dxTag"></span></div>
     ${missing?note(f("تعداد حذف‌های اولیه بدون نام در نسخهٔ قبلی","Names missing for earlier exclusions")+" · "+nf(missing)):""}
     ${rejects.length?`${search("hzFind","",f("نام کانال، دلیل حذف یا عبارت جست‌وجو","Channel, reason or query"))}
      ${segment("hzFilter",f({all:"همه",early:"پیش از جزئیات",late:"پس از بررسی"},{all:"All",early:"Before review",late:"After review"}),"all",f("زمان حذف","Stage"))}`:""}
     <div id="hzRows"></div></section>`;
   let scope="all";
   const why=x=>filterWhy[x.reason]||reasons[x.reason]||x.reason;
   function render(){
    const term=choices.compact($("#hzFind")?.value||"");
    const list=rejects.filter(x=>(scope==="all"||(scope==="late")===!!x.late)&&
        (!term||[x.name,x.id,why(x),x.sample||"",...x.terms].some(y=>choices.compact(y).includes(term))));
    $("#hzTotal").textContent=count(list.length,"مورد","entries");
    $("#hzRows").innerHTML=list.map(x=>`<div class="hzRejected"><span>${external(x.id,x.name,true)}<small>${f("مرحلهٔ ","Stage ")}${nf(x.phase)} · ${x.late?f("پس از بررسی","After review"):f("پیش از جزئیات","Before review")}</small></span>
       <span>${esc(why(x))}<small>${x.terms.map(t=>`<bdi>${esc(t)}</bdi>`).join(" · ")} ${x.source?esc(x.source.name):""}</small>${x.sample?`<small><bdi>${esc(x.sample)}</bdi></small>`:""}</span></div>`).join("")||
       note(rejects.length?f("موردی پیدا نشد.","No matches."):f("در این مسیر نامی برای نمایش ثبت نشده است.","No exclusion names recorded for this chain."));
   }
   if(rejects.length){bind("hzFilter",k=>{scope=k;render()});$("#hzFind").oninput=render}
   render()
  }
  function benchmarkPanel(){
   const b=board.benchmark;
   if(!b)return "";
   if(b.error)return note(f("خواندن نمونهٔ ثابت این کانال ممکن نیست.","This channel’s fixed sample is unavailable."));
   const ratio=(label,n,a,total)=>`<div class="hzRatio">
      <div style="--pct:${n??0}%"><bdi>${n==null?"—":nf(n)+f("٪","%")}</bdi></div>
      <span>${label}<small>${nf(a)} ${f("از","of")} ${nf(total)}</small></span></div>`;
   const cases=[...b.rows].sort((a,b)=>Number(b.expected!==b.predicted)-Number(a.expected!==a.predicted));
   return `<section class="rdCard hzBench">
    <div class="rdHeading">${title("shield",f("آزمون ثابت تشخیص رقبا","Fixed classification test"))}
     <span class="dxTag"><bdi dir="ltr">v${esc(b.version)}</bdi> · <bdi>${count(b.total,"کانال","channels")}</bdi></span></div>
    <div class="hzGauges">
      ${ratio(f("دقت تشخیص","Precision"),b.precision,b.tp,b.tp+b.fp)}
      ${ratio(f("پوشش رقبا","Recall"),b.recall,b.tp,b.positives)}
      <div class="hzMiss"><b>${nf(b.fp)}</b> ${f("تشخیص اشتباه","false positives")}<b>${nf(b.fn)}</b> ${f("رقیب جامانده","missed peers")}</div>
    </div>
    <p>${f("عنوان‌ها و برچسب‌های ثابت در","Fixed evidence and labels from")} ${esc(stamp(b.at))} · <bdi>${esc(b.key)}</bdi>.
       ${f("این آزمون فقط دسته‌بندی همین نمونه را می‌سنجد. از آن نمی‌شود تعداد رقبای کشف‌نشده در یوتیوب را تخمین زد.","This tests classification on this sample only. It cannot measure undiscovered channels on YouTube.")}</p>
    <details id="hzCases"><summary>${f("مقایسهٔ برچسب‌ها با نتیجهٔ موتور","Compare labels and predictions")}</summary>
    ${cases.map(x=>`<div class="hzCase ${x.expected===x.predicted?"":"miss"}">
     ${external(x.id,x.name,true)}
     <span>${f("مرجع","Label")} · ${x.expected?groups.direct:f("سایر","Other")}</span>
     <span>${f("موتور","Model")} · ${x.predicted?groups.direct:f("سایر","Other")}</span>
     <b>${x.expected===x.predicted?f("درست","Match"):f("خطا","Error")}</b></div>`).join("")}</details></section>`
  }
  function versions(){
   const list=board.versions;
   body.innerHTML=`${benchmarkPanel()}<section class="rdCard iqVersions">
    ${title("trend",f("مقایسهٔ خودکار نسخه‌ها","Version comparison"))}
    ${simulation}
    <p>${f("نتایج ثبت‌شدهٔ هر نسخه در همهٔ اجراهای موجود. تفاوت زبان، عبارت، زمان و تعداد درخواست‌ها روی بازده اثر دارد. این مقایسه دقت تشخیص را اندازه نمی‌گیرد.","All saved runs by version. Scope, timing, terms and volume affect yield. This does not measure classification accuracy.")}</p>
    ${list.map((v,i)=>{
      const prev=list[i+1],delta=v.perCall!=null&&prev?.perCall!=null&&v.scopes.join()===prev.scopes.join()&&!v.pending&&!prev.pending?Math.round((v.perCall-prev.perCall)*100)/100:null;
      const scope=v.scopes.map(k=>k==="fa"?scopeLabels.fa:k==="en"?scopeLabels.en:scopeLabels.both).join(" · ");
      return `<article><div class="rdHeading"><strong><bdi>v${esc(v.version)}</bdi> · ${esc(scope)}</strong><small>${count(v.runs,"اجرا","runs")} · ${v.pending?count(v.pending,"در صف","waiting"):f("صف خالی","No pending reviews")}</small></div>
       <div class="iqMetrics">${metric(f("جست‌وجو","Calls"),v.calls)}${metric(f("بررسی موفق","Reviews"),v.reviewed)}${metric(f("تازه","New"),v.fresh)}${metric(f("مستقیم جدید","New direct"),v.direct)}</div>
       <p>${f("تازه در هر جست‌وجو","New per search")} <bdi>${number(v.perCall)}</bdi> ${v.linksOnly?` · ${count(v.linksOnly,"کانال فقط از پیوندها، خارج از این میانگین","link-only results excluded from this rate")}`:""}
       ${delta!=null?` · <bdi dir="ltr">${delta>0?"+":""}${number(delta)}</bdi> ${f("در مقایسه با ","vs ")}<bdi>v${esc(prev.version)}</bdi>`:!v.complete?f(" · اطلاعات ناقص"," · Partial data"):""}</p></article>`
    }).join("")||empty(f("هنوز اجرایی ذخیره نشده است.","No saved searches yet."))}</section>`;
  }
  on("iqChain",el=>quality(el.value,view),"onchange");
  on("iqBack",()=>openScout(null));
  bind("iqTabs",show);show(view);choices.mount();
  $(".iqBar")?.scrollIntoView({block:"start"})
 }
 const localSlot=at=>at?new Date(at*1000).toLocaleString(dateLocale(),{
  timeZone:displayZone(),month:"short",day:"numeric",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"
 }):f("همین حالا","Now");
 const retryReason=f({filtered:"حذف همهٔ موارد تازه",repeat:"خالی یا تکراری",weak:"عبور حداکثر ۲۰٪"},
  {filtered:"All new results filtered",repeat:"Empty or repeated",weak:"At most 20% passed"});
 const meter111=(b)=>`<div class="dhSlots" aria-hidden="true">${Array.from({length:b.limit},(_,i)=>`<i class="${i<b.used?"busy":"free"}"></i>`).join("")}</div>`;
 function budgetCard(){
  const b=board.searchBudget;
  return `<section class="rdCard dhBudget">
    <div class="rdHeading">${title("history",f("بودجهٔ جست‌وجو","Search allowance"))}${act("dhRefresh","refresh",f("بازخوانی محلی","Refresh locally"))}</div>
    <div class="dhBalance"><bdi>${nf(b.free)} / ${nf(b.limit)}</bdi> ${f("نوبت آزاد","available")}</div>
    ${meter111(b)}
    <small>${f("هر جست‌وجو دقیقاً ۲۴ ساعت بعد آزاد می‌شود.","Each search expires after 24 hours.")} · <bdi>${esc(displayZone())}</bdi></small>
    <div class="dhWindows">${b.windows.map(x=>`<div><span>${count(x.size,"جست‌وجو","searches")}</span><bdi>${esc(localSlot(x.at))}</bdi></div>`).join("")}</div>
    ${b.releases.length?`<details><summary>${f("زمان‌بندی همهٔ نوبت‌ها","All release times")}</summary>
    ${b.releases.map(x=>`<div class="dhWhen"><bdi>${esc(localSlot(x.at))}</bdi><bdi dir="ltr">+${nf(x.amount)}</bdi></div>`).join("")}</details>`:""}
    <small>${f("سقف محلی هر مرحله ۶ و هر مسیر ۱۲ جست‌وجوست. آزاد شدن نوبت، جست‌وجو را اجرا نمی‌کند.","Local caps are 6 per stage and 12 per chain. No searches start automatically.")}</small>
   </section>`
 }
 function healthView(){
  const {runs,leads,rechecks}=board.health,area=$("#rdPanel");
  const x=runs.find(v=>v.run===st.dhRun)||runs[0];
  const choose=x?select("dhRun",f("انتخاب اجرا","Choose run"),Object.fromEntries(runs.map(r=>[r.run,stamp(r.at)+" · v"+r.version+" · "+count(r.calls,"جست‌وجو","searches")])),x.run):"";
  const legacy=x?.routes.some(r=>r.legacy);
  const number=(n,t)=>`<div><bdi>${nf(n)}</bdi><small>${t}</small></div>`;
  const summary=x?`<section class="rdCard dhHero">
   <div class="dhKicker">${icon("pulse",18)} ${f("نتیجهٔ ثبت‌شده","Recorded result")} <bdi>v${esc(x.version)}</bdi>${legacy?`<small>${f("· ارزیابی محلی","· Local estimate")}</small>`:""}
     <span>${x.pending?count(x.pending,"در صف","queued"):f("صف خالی","Queue clear")}</span></div>
   <h2>${x.pending?f("بررسی هنوز کامل نشده","Reviews pending"):x.direct?count(x.direct,"رقیب مستقیم جدید","new direct peers"):
       f("رقیب مستقیم تازه‌ای تأیید نشد","No new direct peer confirmed")}</h2>
   <p>${x.early==null?f("این اجرا پیش از اضافه شدن فیلتر اولیه ثبت شده است.","This run predates first-pass screening."):x.failed?f("از "+nf(x.calls)+" جست‌وجو، "+nf(x.failed)+" مورد بازده کمی پس از فیلتر داشتند.",uiLocale.format("@1 of @2 searches had low yield after screening.",nf(x.failed),nf(x.calls))):f("هیچ مسیر کم‌بازده‌ای در فیلتر اولیه ثبت نشد.","No low-yield route flagged during the first screen.")}</p>
   <div class="dhNumbers">${number(x.total,f("کانال یکتا","Unique"))}${number(x.known,f("تکراری","Known"))}${number(x.fresh,f("شناسهٔ تازه","New IDs"))}${number(x.reviewed,f("بررسی کامل","Reviewed"))}</div>
   <div class="dhFlow" aria-hidden="true">${[x.known,x.early||0,Math.max(0,x.fresh-(x.early||0))].map(n=>n?`<span style="flex:${n}"></span>`:`<span hidden></span>`).join("")}</div>
   <div class="dhLegend"><span>${f("شناخته‌شده","Known")} · ${x.duplicate==null?"—":nf(x.duplicate)+f("٪","%")}</span>
    <span>${f("حذف اولیه","Early exclusions")} · ${x.early==null?"—":nf(x.early)}</span><span>${f("عبور از فیلتر اولیه","Passed initial filter")} · ${x.early==null?"—":nf(x.fresh-x.early)}</span></div>
   <div class="dhMini">${act("dhAudit","eye",f("مسیرها و حذف‌ها","Routes & exclusions"))}
    <small>${[x.swaps?count(x.swaps,"جایگزینی","redirects"):"",x.pages?count(x.pages,"صفحهٔ دوم","second pages"):"",x.drift?count(x.drift,"خارج از موضوع","off topic"):"",x.network?count(x.network.references,"ارجاع عمومی","public references"):"",x.reads?count(Object.values(x.reads).reduce((a,b)=>a+b,0),"درخواست خواندن","reads"):""].filter(Boolean).join(" · ")}</small></div>
   </section>`:empty(f("هنوز گزارشی از کشف هوشمند نداریم.","No smart discovery runs yet."));
  area.innerHTML=`<section class="dhView">
   <header class="dhTop"><div>${title("pulse",f("سلامت کشف","Discovery health"))}<small>${f("گزارش محلی · بدون مصرف سهمیه","Local diagnostics · No API calls")}</small></div>
      ${choose}${act("dhScout","search",f("کشف هوشمند","Smart discovery"))}</header>
   <div class="dhPair">${summary}${budgetCard()}</div>
   ${leads.length||rechecks.length?`<section class="rdCard dhReview">
    <div class="rdHeading">${title("eye",f("حذف‌های مشکوک","Flagged exclusions"))}
      <span class="dxTag">${count(leads.length,"در انتظار بررسی","awaiting review")}</span></div>
    <small>${f("همهٔ اجراها · شباهت نام فقط دلیل بازبینی است. بررسی با شناسه، اطلاعات عمومی را می‌خواند و از نوبت جست‌وجو کم نمی‌کند.","All runs · A name match only flags a lead. Review reads public data by ID without spending a search slot.")}</small>
    ${leads.map((r,i)=>`<div class="dhLead"><div>${external(r.id,r.name,true)}<small>${f("نشانهٔ موضوع در نام کانال","Topic in channel name")} · <bdi>${esc(r.term)}</bdi> · ${esc(stamp(r.at))}</small></div>
       <button type="button" class="act" id="dhCheck${i}" ${connected?"":"disabled"}>${icon("refresh",16)}${connected?f("بازبینی با یوتیوب","Review on YouTube"):f("نیاز به اتصال خواندنی","Read connection required")}</button></div>`).join("")}
    <div id="rdProgress" role="status"></div><div id="rdProblem" role="alert"></div>
    ${rechecks.slice(0,5).map(r=>`<div class="dhLead"><div>${external(r.id,r.name,true)}<small>${esc(stamp(r.at))} · ${esc(explain(r))}</small></div>${pill(r.group,groupName(r.group))}</div>`).join("")}</section>`:""}
   ${x?`<section class="rdCard dhRoutes"><div class="rdHeading">${title("sort",f("کیفیت مسیرها","Route quality"))}
    ${segment("dhFilter",f({all:"همه",low:"کم‌بازده",changed:"تغییرکرده"},{all:"All",low:"Low yield",changed:"Redirected"}),"all",f("وضعیت مسیر","Route status"))}</div>
    <p>${legacy?f("ارزیابی محلی با شمارش‌های ذخیره‌شده است. اجرای قبلی تغییری نکرده.","Local assessment of recorded counts. The original run is unchanged."):f("تصمیم هر مسیر هنگام دریافت نتیجه و قبل از بررسی ویدیوها ثبت شده است.","Each decision is recorded after first-pass screening, before upload reviews.")}</p>
    <div id="dhRows"></div>
    <details><summary>${f("روش تصمیم‌گیری و محدودیت‌ها","Rules and limits")}</summary>
     <p>${f("جست‌وجوی بدون شناسهٔ تازه یا بدون مورد قابل بررسی، کم‌بازده است. اگر حداقل ۵ شناسهٔ تازه وجود داشته باشد و حداکثر ۲۰٪ عبور کنند، همین قاعده برقرار است. جایگزینی به عبارت ذخیره و نوبت عادی باقی‌مانده در همان زبان نیاز دارد.","Low yield means no new IDs, no eligible IDs, or at most 20% eligible out of five or more. A swap requires a backup and a remaining ordinary slot in the same language.")}</p>
     <small>${f("عبور از فیلتر، تأیید رقیب نیست. هر کانال ممکن است از چند مسیر پیدا شود.","Passing a filter does not confirm a peer. Paths may overlap.")}</small>
    </details></section>`:""}
  </section>`;
  function rows(scope){
   const displayed=x.routes.filter(r=>scope==="all"||(scope==="low"?r.cause:r.replaced||r.action));
   $("#dhRows").innerHTML=displayed.map(r=>{
    const n=r.fresh,passed=r.passed;
    return `<div class="dhRoute ${r.cause?"weak":""}"><div><bdi>${esc(r.term)}</bdi>
      <small>${modeName[r.mode]}${r.page===2?f(" · صفحهٔ دوم"," · Page 2"):""} · ${count(r.found,"نتیجه","results")} · ${count(r.reviewed,"بررسی","reviewed")}</small>
      ${r.replaced?`<small>${f("جایگزین","Replaced")} <s>${esc(r.replaced)}</s></small>`:""}</div>
      <div class="dhTrack"><span>${x.early==null?f("شناسه‌های تازه","New IDs"):f("عبور اولیه","Passed")} <bdi dir="ltr">${x.early==null?nf(n):n?nf(passed)+" / "+nf(n):"—"}</bdi></span>
       <div><i style="width:${Math.min(100,100*passed/Math.max(1,n))}%"></i></div></div>
      <div><strong>${r.cause?retryReason[r.cause]:x.early==null?f("بدون فیلتر اولیه","No early screen"):f("قابل بررسی","Eligible")}</strong><small>${r.action==="backup"?f("عبارت جایگزین شد","Backup used"):r.action==="page"?f("صفحهٔ دوم خوانده شد","Page 2 used"):r.legacy&&r.cause?f("پیشنهاد بازبینی عبارت","Consider revising"):count(r.direct,"رقیب تازه","new peers")}</small></div></div>`
   }).join("")||note(f("در این فیلتر موردی وجود ندارد.","No matching routes."))
  }
  if(x){
   rows("all");bind("dhFilter",rows);
   on("dhRun",el=>{st.dhRun=el.value;healthView();choices.mount()},"onchange");
   on("dhAudit",()=>{const h=board.history.find(h=>h.run===x.run);st.view="scout";paint();quality(h.chain,"audit")});
  }
  on("dhScout",()=>openScout(null));
  on("dhRefresh",()=>request());
  leads.forEach((v,i)=>on("dhCheck"+i,()=>request("radar_recheck",{online:true,operation:crypto.randomUUID(),peer:v.id,cursor:v.run},()=>{
    paint();$(".dhReview")?.scrollIntoView({block:"center"});toast(f("بازبینی ذخیره شد","Review saved"))
  })));
 }
 function smartHistory(){
  const stats=board.discoveryStats;
  if(!stats.length)return "";
  return `<section class="rdCard spHistory">
    <div class="rdHeading">${title("trend",f("بازده کشف","Discovery yield"))}<small>${f("بر اساس نتیجهٔ ثبت‌شده","As recorded")}</small></div>
    <div class="spSnapshot">${stats.slice(0,5).map((x,i)=>{
      const h=board.history[i],n=x.rate==null?"—":nf(x.rate)+"%";
      return `<button type="button" class="spStat" id="spHistory${i}"><span><bdi>v${esc(x.version)}</bdi> <small>${esc(stamp(x.at))}</small></span>
       <bdi>${esc(Object.values(h.queries).join(" · "))}</bdi>
       <span>${count(x.calls,"جست‌وجو","searches")} · ${count(x.saved,"بررسی","reviewed")} · ${count(x.new,"تازه","new")}</span>
       <span><strong>${x.direct==null?"—":nf(x.direct)} ${f("مستقیم جدید","new direct")}</strong> <bdi>${n}</bdi> ${icon("next",15)}</span>
       ${x.pending?`<small>${count(x.pending,"در صف","waiting")}</small>`:""}</button>`
    }).join("")}</div>
    <small>${f("بازده هر جست‌وجو سهم رقبای مستقیم جدید از بررسی‌های موفق آن است. تغییر زبان، عبارت یا حجم نمونه روی بازده اثر دارد.","Yield is new direct peers divided by successful reviews in that run. Language, phrases and sample size affect it.")}</small>
   </section>`
 }
 function scout(){
  const area=$("#rdPanel"),limits=board.searchBudget;
  const previous=board.history.find(h=>h.run===st.spParent&&nextPossible(h));
  if(!previous)st.spParent=null;
  const latest=board.history.find(nextPossible);
  const input=st.spQuery||board.expanded?.queries||queries||{};
  st.spScope??=scopeFor(input);st.spCap??=3;
  const q={fa:input.fa||"",en:input.en||""};
  const intro=previous?f("گام بعدی بر اساس نتیجهٔ مرحلهٔ قبل ساخته می‌شود.","The prior results shape this stage."):f("موضوع و سقف جست‌وجو را انتخاب کن. پیشنهادها خودکار آماده می‌شوند.","Choose a topic and search limit. Suggestions update automatically.");
  const phase=previous?previous.phase+1:1;
  area.innerHTML=`<div id="spFlow"><section class="rdCard spHero">
   <div class="spHead"><div><div class="spKicker">${icon("spark",17)}${f("کشف هوشمند","Smart discovery")}
      ${act("spHealth","pulse",f("سلامت کشف","Discovery health"))}${board.history.length?act("iqReport","pie",board.chains.length?f("گزارش همهٔ مراحل","View chain report"):f("مقایسهٔ نسخه‌ها","Compare versions")):""}</div>
     ${st.spFrom?act("spReturnIdeas","layers",f("بازگشت به شواهد تولید","Back to production evidence")):""}
     <h2>${f("پیدا کردن کانال‌های تازه","Find new channels")}</h2><p>${intro}</p></div>
    <div class="spLimit"><div><strong>${nf(limits.used)} / ${nf(limits.limit)}</strong><small>${f("جست‌وجوی هوشمند در ۲۴ ساعت","smart searches in 24h")}</small></div>
     <progress value="${limits.used}" max="${limits.limit}" aria-label="${f("بودجهٔ مصرف‌شده","Search attempts")}"></progress></div></div>
   <div id="dhAvailability" aria-live="polite"></div>
   <div class="spSteps">${[1,2,3].map((n,i)=>`<span class="${n===phase?"now":n<phase?"done":""}" ${n===phase?'aria-current="step"':""}><b>${n<phase?icon("tick",14):nf(n)}</b>${f(["کشف اولیه","گسترش نتایج","تکمیل جست‌وجو"],["Explore","Expand","Refine"])[i]}</span>`).join("")}</div>
   ${previous?`<div class="spNext"><div>${f("ادامهٔ جست‌وجو","Continue search")} · ${esc(stamp(previous.at))} <bdi>${esc(Object.values(q).filter(Boolean).join(" · "))}</bdi></div>${button("spFresh",f("شروع مسیر جدید","Start over"))}</div>`:
    `${latest?`<div class="spNext"><div>${f("آخرین مسیر قابل ادامه","Latest resumable search")} · ${esc(stamp(latest.at))}</div>${button("spContinue",f("پیش‌نمایش گام بعد","Preview next stage"))}</div>`:""}
     <div class="spScope">${segment("spScope",scopeLabels,st.spScope,f("زبان عبارت‌ها","Query language"))}
     <span>${icon("shield",15)}${f("محلی · فقط خواندنی","Local · Read only")}</span></div>
     <small class="spScopeNote" id="iqScope"></small>
     <div class="spFields">${grid(text("spFa",f("موضوع فارسی","Persian topic"),q.fa),text("spEn",f("موضوع انگلیسی","English topic"),q.en))}
      ${act("spBuild","refresh",f("تازه‌سازی پیشنهادها","Refresh suggestions"))}</div>`}
  </section>
  <div class="spLaunch">
   <div class="spControls"><strong>${f("سقف این مرحله","Stage limit")}</strong>
    ${segment("spCap",Object.fromEntries([1,3,6].map(n=>[n,nf(n)])),st.spCap,f("سقف جست‌وجوی این مرحله","Search cap for this stage"))}
   </div>
   <div id="spSubmit"></div>
   <small id="spStatus" role="status"></small>
  </div>
  <div id="dxQueue"></div><div id="rdProgress" role="status"></div><div id="rdProblem" role="alert"></div>
  <div id="spPlan"></div></div>${smartHistory()}`;
  showQueues();
  on("spHealth",()=>go("health"));
  on("iqReport",()=>quality());
  on("spContinue",()=>openScout(latest));on("spFresh",()=>openScout(null));
  board.discoveryStats.slice(0,5).forEach((x,i)=>on("spHistory"+i,()=>{
   st.compare=x.run;go("history");$("#spLog"+i)?.scrollIntoView({block:"start"})
  }));
  let sequence=0,debounce,budgetTimer;
  const box=$("#spPlan"),submit=$("#spSubmit"),status=$("#spStatus");
  function pending(message){
   submit.innerHTML=`<button type="button" class="act primary" disabled>${icon("search",18)}${f("اجرای مرحله در یوتیوب","Run stage on YouTube")}</button>`;
   status.textContent=message;
   box.innerHTML=""
  }
  function reset(){
   sequence++;clearTimeout(debounce);
   pending(f("در حال آماده‌سازی پیشنهادها…","Preparing suggestions…"));
   debounce=setTimeout(preview,420)
  }
  function scope(){
   if(previous)return;
   $("#iqScope").textContent=st.spScope==="fa"?f("دو بررسی برای فارسی بودن · عنوان نتیجه و نمونهٔ ویدیوهای کانال. فینگلیش هم بررسی می‌شود.","Persian is checked in search results and upload titles, including Finglish."):f("زبان عبارت‌ها و ارتباط موضوعی بررسی می‌شود. زبان نتیجه ممکن است متفاوت باشد.","Query language and topic matching. Result language may vary.");
   for(const [lang,id] of [["fa","spFa"],["en","spEn"]]){
    const node=$("#"+id);
    node.closest("label").hidden=st.spScope!=="both"&&st.spScope!==lang;
    node.maxLength=90;
    node.oninput=()=>{st.spQuery={fa:val("spFa"),en:val("spEn")};reset()};
    node.onkeydown=e=>{if(e.key==="Enter"&&!e.isComposing){e.preventDefault();preview()}}
   }
   $(".spFields .fields").classList.toggle("dxSingle",st.spScope!=="both")
  }
  async function preview(){
   clearTimeout(debounce);
   if(!box.isConnected||panel.getAttribute("aria-busy")==="true"&&$("#rdProgress")?.textContent)return;
   const seq=++sequence,params={budget:st.spCap};
   if(previous)params.parent=previous.run;
   else{
    st.spQuery={fa:val("spFa"),en:val("spEn")};
    for(const k of ["fa","en"])if(st.spScope==="both"||k===st.spScope)params[k]=st.spQuery[k];
    if(!params.fa&&!params.en){pending(f("یک موضوع عمومی وارد کن.","Enter a public topic."));return}
   }
   pending(f("در حال بررسی عنوان‌های ذخیره‌شده…","Reading saved titles…"));
   try{
    const plan=await call("radar_plan",params,owner);
    if(seq===sequence&&box.isConnected)display(plan,params)
   }catch(e){if(seq===sequence&&box.isConnected)pending(e.message)}
  }
  bind("spCap",async k=>{
   st.spCap=Number(k);
   await preview();
   if(!box.isConnected)return;
   const bar=$(".spLaunch"),bottom=$("nav")?.getBoundingClientRect();
   const edge=bottom&&getComputedStyle($("nav")).position==="fixed"?bottom.top:innerHeight;
   if(bar.getBoundingClientRect().bottom>edge)bar.scrollIntoView({block:"center"})
  });
  bind("spScope",k=>{st.spScope=k;scope();return preview()});
  on("spReturnIdeas",()=>{if(st.spFrom?.owner===slug){productionDesk.jump=st.spFrom;page=11;return load()}});
  on("spBuild",preview);scope();preview();
  function display(z,params){
   const meter=$(".spLimit");
   meter.querySelector("strong").textContent=nf(z.used)+" / "+nf(z.limit);
   meter.querySelector("progress").value=z.used;
   const b=z.availability;
   Object.assign(board.searchBudget,b,{used:z.used});
   const until=b.windows.find(x=>x.size===z.cap)?.at;
   const next=until?localSlot(until):"";
   const timeBox=$("#dhAvailability");
   clearTimeout(budgetTimer);
   timeBox.innerHTML=until?`<div class="dhNotice">${icon("history",18)}<div>
     <strong>${b.free?count(b.free,"جست‌وجو فعلاً آزاد است","searches available now"):f("سقف ۲۴ساعته پر شده","24-hour limit reached")}</strong>
     <small>${f("زمان دسترسی به "+nf(z.cap)+" جست‌وجو",uiLocale.format("Available for @1 searches",nf(z.cap)))} · <bdi>${esc(next)}</bdi> · <bdi>${esc(displayZone())}</bdi></small></div>
     ${button("dhTimes",f("جزئیات بودجه","View allowance"))}</div>`:"";
   on("dhTimes",()=>{go("health");$(".dhBudget")?.scrollIntoView({block:"center"})});
   if(!b.free&&b.next&&b.next*1000>Date.now()){
    budgetTimer=setTimeout(()=>{if(box.isConnected&&!locked)preview()},Math.min(86401000,b.next*1000-Date.now()+1200))
   }
   const selected=new Set(z.selected);
   submit.innerHTML=`<button type="button" id="spRun" class="act primary" aria-describedby="spStatus">${icon("search",18)}<span></span></button>
    <button type="button" id="spReview">${icon("sliders",16)}<span></span></button>`;
   function reviewSelection(){
    $(".spBasket").scrollIntoView({block:"start"});
    ($("#spDrop0")||$("#spAuto")).focus({preventScroll:true})
   }
   let category="all",expanded=false;
   const backups=(z.reserves||[]).map(id=>z.steps.find(x=>x.id===id)).filter(Boolean);
   const toggler=(id,symbol,label,sub,active)=>`<label class="hzSwitch">
    <i>${icon(symbol,18)}</i><span>${label}<small>${sub}</small></span><input id="${id}" type="checkbox" role="switch" ${active?"checked":""}></label>`;
   const network=z.sources?.length?toggler("hzLinks","network",f("پیوندهای رقبا","Peer links"),
    count(z.sources.length,"کانال مرجع","source channels")+f(" · دو مرحله"," · Two hops"),st.hzLinks??z.cap>=6):"";
   const auto=backups.length?toggler("hzAdaptive","swap",f("جایگزینی خودکار","Automatic fallback"),
    f("پس از فیلتر، در همین سقف","After screening, within the cap"),st.hzAdaptive??true):"";
   const deep=toggler("dhDeep","compass",f("صفحهٔ دوم","Second page"),
    f("برای یک مسیر پربازده","One productive route"),st.dhDeep??z.cap>=6);
   const options=network||auto||deep?`<section class="hzOptions">
      <div>${network}${auto}${deep}</div>
      <details id="hzMore"><summary>${f("منابع و عبارت‌های جایگزین","Sources and backup queries")}</summary>
       ${network?`<p>${f("فقط لینک‌های یوتیوب از این کانال‌ها، حداکثر ۳۲ ویدیوی عمومی و توضیحات حداکثر ۳ کانال مرتبط بررسی می‌شوند. خواندن جزئیات درخواست جداگانه دارد.","YouTube references only, from up to 32 public uploads and 3 related channel descriptions. Details use separate reads.")}</p>
         <div class="hzChips">${z.sources.map(x=>external(x.id,x.name,true)).join("")}</div>`:""}
       <p>${f("صفحهٔ دوم فقط وقتی قابل استفاده است که حداقل دو کانال تازه از فیلتر عبور کنند و یک نوبت عادی هم‌زبان باقی مانده باشد. جست‌وجوی اضافه انجام نمی‌شود.","A second page requires two fresh passes and a remaining ordinary slot in the same language. It stays within the limit.")}</p>
       ${auto?`<p>${f("در صورت تکرار، حذف کامل یا عبور حداکثر ۲۰٪ از دست‌کم ۵ مورد تازه، یک نوبت عادی بعدی می‌تواند به این عبارت‌ها برسد. نوبت کانال و انتشار تازه حفظ می‌شود.","If repeated, wholly filtered or at most 20% of five or more new IDs pass, an ordinary slot may switch to one of these backups. Channel and recent upload slots stay protected.")}</p>
         <div class="hzChips">${backups.map(x=>`<bdi>${esc(x.term)}</bdi>`).join("")}</div>`:""}
      </details></section>`:"";
   const opts={all:f("همه","All"),channel:f("کانال","Channels"),rising:f("تازه","Recent"),successful:f("موفق","Proven"),peer:f("از رقبا","Peers"),finglish:f("فینگلیش","Finglish"),archive:f("قدیمی","Archive"),synonym:f("هم‌معنی","Synonyms")};
   const matches=(x,k)=>k==="all"||k==="archive"&&x.mode==="archive"||k==="peer"&&["previous","peer","pattern"].includes(x.source)||k===x.source;
   const categories=Object.fromEntries(Object.entries(opts).filter(([k])=>k==="all"||z.steps.some(x=>matches(x,k))));
   const proven=z.learned.filter(t=>t.proof.length);
   const desc=!z.steps.length?f("همهٔ مسیرها برای این موضوع قبلاً امتحان شده‌اند. موضوع دیگری را انتخاب کن.","All paths for this topic have been tried. Choose another topic."):z.strategy==="broaden"?f("در مرحلهٔ قبل رقیب فعالی پیدا نشد. این بار از عبارت‌های مرتبط و نگارش‌های دیگر شروع می‌کنیم.","No qualifying peers last time. Trying related terms and alternate spellings."):
    z.strategy==="deepen"?f("موضوع‌های کانال‌های تازه در اولویت هستند.","Topics from newly discovered channels take priority."):
    f("کانال‌های شناخته‌شده پیش از بررسی ویدیوها حذف می‌شوند.","Known channels are skipped before video review.");
   box.innerHTML=`${options}${forecast112(z,modeName,sourceName)}<div class="spWorkspace"><section class="rdCard spPicker">
    <div class="rdHeading">${title("compass",f("عبارت‌های پیشنهادی","Suggested searches"))}<span class="dxTag">${count(z.steps.length,"گزینه","options")}</span></div>
    <p>${desc}</p>
    ${z.quality?.history?`<div class="iqLearn">${icon("spark",15)}${count(z.quality.history,"جست‌وجوی قبلی بررسی شد","prior searches assessed")} · ${count(z.quality.demoted,"گزینه با اولویت کمتر","options deprioritized")}</div>`:""}
    <div class="spSummary"><span>${count(z.total,"ترکیب ساخته شد","combinations")}</span><span>${count(z.skipped,"تکراری کنار رفت","repeats skipped")}</span><span>${count(proven.length,"موضوع از رقبا","peer topics")}</span>${z.quality?.repeat?`<span>${count(z.quality.repeat,"مسیر پرتکرار","repeat-heavy options")}</span>`:""}</div>
    ${search("spFind","",f("جست‌وجو در عبارت‌ها و منابع","Search phrases or sources"))}
    ${segment("spFilter",categories,"all",f("نوع پیشنهاد","Suggestion type"))}
    <div id="spOptions"></div><button id="spMore" type="button"></button>
    <button type="button" class="spJump" id="spToCart">${icon("sliders",16)}${f("بازگشت به برنامهٔ جست‌وجو","Review search plan")} <bdi></bdi></button>
    ${proven.length?`<details class="spIntel"><summary>${icon("users",16)}${f("موضوع‌های استخراج‌شده از رقبا","Topics from peer titles")}</summary>${proven.map(t=>`<div><strong>${esc((st.spScope==="en"?t.en:t.fa)||t.fa||t.en)}</strong><small>${t.proof.map(name=>`<bdi>${esc(name)}</bdi>`).join(" · ")}</small></div>`).join("")}</details>`:""}
   </section>
   <aside class="rdCard spBasket">
    <div class="rdHeading">${title("sliders",f("برنامهٔ جست‌وجو","Search plan"))}<bdi id="spCount"></bdi></div>
    <div id="spCart"></div>
    <button type="button" class="spJump" id="spToPicks">${icon("compass",16)}${f("انتخاب از عبارت‌های پیشنهادی","Browse suggestions")}</button>
    <div class="spButtons">${button("spAuto",f("انتخاب پیشنهادی","Suggested"))}${button("spClear",f("پاک کردن","Clear"))}</div>
    <div class="spAllowance">${count(z.remaining,"جست‌وجو تا سقف این مسیر","searches left in chain")} · ${count(Math.max(0,z.limit-z.used),"تا سقف ۲۴ ساعت","left in 24h")}</div>
    <p id="spHint" role="status"></p>
    <small>${f("هر نوبت یک جست‌وجوست. گزینهٔ جایگزین از همین سقف استفاده می‌کند. خواندن پیوندها و جزئیات جدا حساب می‌شود.","Backups share the selected search limit. Link and detail lookups are counted separately.")}</small>
   </aside></div>`;
   $("#dhDeep").onchange=e=>{st.dhDeep=e.target.checked;render()};
   if($("#hzLinks"))$("#hzLinks").onchange=e=>{st.hzLinks=e.target.checked;render()};
   if($("#hzAdaptive"))$("#hzAdaptive").onchange=e=>{st.hzAdaptive=e.target.checked;render()};
   function render(){
    const term=choices.compact(val("spFind"));
    const options=z.steps.filter(x=>matches(x,category)&&(!term||[x.term,x.topic,...x.proof].some(v=>choices.compact(v).includes(term))));
    const shown=options.slice(0,expanded?options.length:7),max=selected.size>=z.budget;
    $("#spOptions").innerHTML=shown.map(x=>{
     const picked=selected.has(x.id);
     return `<button type="button" class="spOption" id="spPick${x.id}" aria-pressed="${picked}" ${!z.budget?"disabled":!picked&&max?'data-change="true"':""}>
      <i>${icon(picked?"tick":max?"swap":"plus",15)}</i><div><bdi>${esc(x.term)}</bdi><div class="spMeta">${pathLabel(x)}
      ${x.source==="successful"?`<bdi>${esc(x.topic)}</bdi>`:""}${x.proof.length?`<bdi>${esc(x.proof.join(" · "))}</bdi>`:""}${x.repeat!=null?`<span>${nf(x.repeat)}${f("٪ تکرار قبلی","% past repeats")}</span>`:""}${x.priorScore!=null?`<span>${f("امتیاز قبلی ","Prior score ")}${nf(x.priorScore)}</span>`:""}${x.low||x.coldTerm||x.familyScore<10?`<span>${f("بازده کم","Low yield")}</span>`:""}</div></div>
     </button>`
    }).join("")||empty(f("گزینه‌ای برای این فیلتر باقی نمانده.","No matching steps left."));
    $("#spMore").hidden=options.length<=7;
    $("#spMore").textContent=expanded?f("نمایش کمتر","Show less"):count(options.length-7,"گزینهٔ دیگر","more options");
    $("#spToCart bdi").textContent=$("#spCount").textContent=nf(selected.size)+" / "+nf(z.budget);
    const chosen=Array.from(selected,id=>z.steps.find(x=>x.id===id));
    $("#spCart").innerHTML=chosen.map((x,i)=>`<div><b>${nf(i+1)}</b><div><bdi>${esc(x.term)}</bdi><small>${x.source==="pattern"?esc(x.proof.join(" · "))+" · ":""}${modeName[x.mode]}${x.before?" · "+f("قبل از ","before ")+esc(x.before.slice(0,10)):""}</small></div>
       <button id="spDrop${i}" aria-label="${esc(f("حذف ","Remove ")+x.term)}">×</button></div>`).join("")||note(z.budget?f("از فهرست پیشنهادها انتخاب کن.","Select a phrase to begin."):f("پس از آزاد شدن نوبت، می‌توانی عبارت‌ها را انتخاب کنی.","Select queries when a slot opens."));
    $("#spHint").textContent=!z.budget?(z.remaining?f("سقف ۲۴ساعته پر شده است. بعداً پیش‌نمایش را تازه کن.","24-hour cap reached. Refresh your preview later."):f("جست‌وجوی این مسیر تمام شد.","Chain complete.")):!connected?f("اتصال خواندنی لازم است.","A read-only connection is needed."):max?f("برای جایگزینی، روی یک پیشنهاد دیگر بزن.","Choose another suggestion to replace a selection."):count(selected.size,"جست‌وجو انتخاب شده","searches selected");
    const n=selected.size;
    $("#spReview span").textContent=b.free?f("مرور انتخاب‌ها","Review selections"):f("زمان آزاد شدن نوبت‌ها","View release times");
    $("#spReview").onclick=b.free?reviewSelection:()=>$("#dhTimes")?.click();
    $("#spRun span").textContent=n?f("اجرای "+nf(n)+" جست‌وجو در یوتیوب",n===1?uiLocale.format("Run @1 search on YouTube",nf(n)):uiLocale.format("Run @1 searches on YouTube",nf(n))):f("اجرای مرحله در یوتیوب","Run stage on YouTube");
    $("#spRun").disabled=!connected||!n;
    if(!b.free)$("#spRun span").textContent=f("فعلاً نوبتی آزاد نیست","No searches available");
    $("#dhDeep").disabled=n<2;
    if($("#hzAdaptive"))$("#hzAdaptive").disabled=n<2;
    if($("#hzLinks"))$("#hzLinks").disabled=!n;
    status.textContent=(!b.free?f("دسترسی به "+nf(z.cap)+" جست‌وجو",uiLocale.format("@1 searches available",nf(z.cap)))+" · "+next:!z.steps.length?desc:!z.budget||!connected?$("#spHint").textContent:!n?f("برای اجرا حداقل یک عبارت انتخاب کن.","Select at least one search."):
      f(nf(n)+" از "+nf(z.cap)+" انتخاب شده · یوتیوب فقط خواندنی",uiLocale.format("@1 of @2 selected · Read-only YouTube",nf(n),nf(z.cap))));
    shown.forEach(x=>on("spPick"+x.id,()=>{
      if(selected.has(x.id))selected.delete(x.id);
      else if(selected.size<z.budget)selected.add(x.id);
      else{
       const anchor=$("#spPick"+x.id),prev=$("#spSwap");
       const open=prev?.previousElementSibling===anchor;
       prev?.remove();
       if(open)return;
       anchor.insertAdjacentHTML("afterend",`<div id="spSwap" role="group" aria-labelledby="spSwapTitle">
        <div><strong id="spSwapTitle">${f("جای کدام عبارت قرار بگیرد؟","Replace which search?")}</strong>
         <button id="spCancel" type="button">${f("انصراف","Cancel")}</button></div>
        ${chosen.map((y,i)=>`<button type="button" id="spSwitch${i}"><bdi>${esc(y.term)}</bdi><small>${modeName[y.mode]}</small></button>`).join("")}</div>`);
       const close=()=>{$("#spSwap")?.remove();anchor.focus({preventScroll:true})};
       on("spCancel",close);
       $("#spSwap").onkeydown=e=>{if(e.key==="Escape")close()};
       chosen.forEach((y,i)=>on("spSwitch"+i,()=>{
        selected.clear();chosen.forEach((v,j)=>selected.add(i===j?x.id:v.id));
        render();$("#spPick"+x.id)?.focus()
       }));
       $("#spSwitch0").focus({preventScroll:true});
       $("#spSwap").scrollIntoView({block:"nearest"});
       return
      }
      render();$("#spPick"+x.id)?.focus({preventScroll:true})
    }));
    chosen.forEach((x,i)=>on("spDrop"+i,()=>{selected.delete(x.id);render();($("#spDrop"+Math.min(i,selected.size-1))||$("#spAuto")).focus({preventScroll:true})}))
   }
   on("spToPicks",()=>{$(".spPicker").scrollIntoView({block:"start"});$("#spFind").focus({preventScroll:true})});
   on("spToCart",reviewSelection);
   bind("spFilter",k=>{category=k;expanded=false;render()});
   $("#spFind").oninput=()=>{expanded=false;render()};
   on("spMore",()=>{expanded=!expanded;render();if(!expanded)$("#spFind").scrollIntoView({block:"center"})});
   on("spClear",()=>{selected.clear();render()});
   on("spAuto",()=>{selected.clear();z.selected.forEach(i=>selected.add(i));render()});
   on("spRun",async()=>{
    if(!selected.size||!connected||locked)return;
    status.textContent=f("جست‌وجو در حال اجراست…","Search in progress…");
    await runSearch("radar_scout",{...params,plan_id:z.planId,step:[...selected],adaptive:!!$("#hzAdaptive")?.checked&&selected.size>1,read_links:!!$("#hzLinks")?.checked,extend_links:!!$("#hzLinks")?.checked,deep:!!$("#dhDeep")?.checked&&selected.size>1});
    if(box.isConnected){
     await preview();
     if(box.isConnected&&$("#spClear")){
      $("#spClear").click();
      $("#spHint").textContent=f("انتخاب‌ها را دوباره بررسی کن. تلاش‌های قبلی در سقف روزانه حساب شده‌اند.","Check the options again. Prior attempts count toward the daily limit.")
     }
    }
   });
   render()
  }
 }
 function historyView(){
  const logs=board.history,area=$("#rdPanel");
  if(!logs.length){
   area.innerHTML=`<div class="rdCard rdMissing">${empty(f("پس از اولین جست‌وجو، نتایج و نسخهٔ تحلیل اینجا ثبت می‌شوند.","After your first search, the results and version will appear here."))}${button("rdFindFirst",labels.peers)}</div>`;
   on("rdFindFirst",()=>go("peers"));return
  }
  const last=logs.find(h=>h.run===st.compare)||logs[0],r=board.comparisons[last.run];
  const comparisonPicker=logs.length>1?`<div class="dxComparePick"><span>${f("انتخاب جست‌وجو برای بازتحلیل","Select a search to re-evaluate")}</span>
   ${select("dxCompareRun",f("جست‌وجوی ذخیره‌شده","Saved search"),Object.fromEntries(logs.map((h,i)=>[h.run,nf(logs.length-i)+" · "+stamp(h.at)+" · v"+h.version+" · "+Object.values(h.queries||{})[0]])),last.run)}</div>`:"";
  const full=r.total>0&&r.covered===r.total&&last.newGroups;
  const stat=(n,label)=>`<div><strong>${n==null?"—":nf(n)}</strong><small>${label}</small></div>`;
  const baseline=last.legacy?last.newGroups: Object.fromEntries(Object.keys(groups).map(k=>[k,(last.outcomes||[]).filter(x=>last.new.includes(x.id)&&x.autoGroup===k).length]));
  const moreGroups=full?["archive","filtered"].map(k=>{
   const a=k==="filtered"?last.newFiltered:baseline[k]||0,b=r.groups[k]||0;
   return `<span>${groupName(k)} <b>${a==null?"—":nf(a)}</b> ${icon("next",13)} <strong>${nf(b)}</strong></span>`
  }).join(""):"";
  const changed=full&&!last.legacy?r.rows.flatMap(x=>{
   const before=last.outcomes?.find(y=>y.id===x.id);
   return before&&before.autoGroup!==x.autoGroup?[{...x,before:before.autoGroup}]:[]
  }):[];
  const compare=full?`<section class="rdCard dxCompare">
    <div class="rdHeading">${title("trend",f("بازتحلیل یک نمونه","Same-sample review"))}<span class="dxTag">${count(r.total,"کانال جدید","new channels")}</span></div>
    ${note(f("همان کانال‌ها با قواعد فعلی، پیش از اصلاح‌های دستی. با گذر زمان، وضعیت فعالیت هم ممکن است تغییر کند.","Same channels under current rules, before manual adjustments. Activity may change over time."))}
    <div class="dxLabels"><span>${f("هنگام جست‌وجو","At search")} <bdi>v${esc(last.version)}</bdi></span><span>${f("ارزیابی امروز","Today")} <bdi>v${esc(data.build)}</bdi></span></div>
    <div class="dxPairs">${["direct","reference","practice","inspect","quiet"].map(k=>{
      const a=baseline[k]||0,b=r.groups[k]||0;
      return `<article><b>${groups[k]}</b><div><span>${nf(a)}</span><i><em style="width:${100*a/r.total}%"></em></i></div><div><strong>${nf(b)}</strong><i><em style="width:${100*b/r.total}%"></em></i></div></article>`
    }).join("")}</div>
    <div class="dxRemaining">${moreGroups}</div>
    ${changed.length?`<details class="dxChanges" open><summary>${count(changed.length,"تغییر دسته‌بندی","classification changes")}</summary>
     ${changed.map((x,j)=>`<button type="button" id="dxChange${j}" ${board.peers.some(y=>y.id===x.id)?"":"disabled"}><bdi>${esc(x.name)}</bdi><span>${pill(x.before||"filtered",groupName(x.before))}${icon("next",14)}${pill(x.autoGroup||"filtered",groupName(x.autoGroup))}</span></button>`).join("")}</details>`:""}</section>`:note(f("برای مقایسه، دادهٔ تازهٔ همهٔ کانال‌های جدید یک جست‌وجو لازم است.","A comparison requires fresh evidence for every new channel in a run."));
  area.innerHTML=`${comparisonPicker}${compare}<div class="rdHeading dxHeading">${title("history",labels.history)}<small>${count(logs.length,"جست‌وجوی ذخیره‌شده","saved searches")}</small></div>
    <div class="dxLogs">${logs.map((h,i)=>{
     const rows=h.outcomes||board.comparisons[h.run].rows;
     const direct=h.newGroups?h.newGroups.direct||0:null;
     return `<section class="rdCard dxLog" id="spLog${i}">
      <div class="rdHeading"><div><strong>${esc(stamp(h.at))}</strong> <bdi class="dxTag">v${esc(h.version)}</bdi></div>${act("dxReuse"+i,"search",h.steps?f("استفاده از موضوع","Reuse topic"):f("استفاده از عبارت‌ها","Reuse phrases"))}</div>
      <p>${phrases(h)}</p>
      ${trail(h)}
      ${nextPossible(h)?button("spResume"+i,f("پیش‌نمایش مرحلهٔ بعد","Preview next stage")):""}
      <div class="rdResultMetrics">${stat(h.unique,f("کانال یکتا","Unique"))}${stat(h.saved,f("بررسی موفق","Reviewed"))}${stat(h.new?.length,f("کانال جدید","New"))}${stat(direct,f("مستقیم جدید","New direct"))}</div>
      <small>${[count(h.calls,"جست‌وجو","search calls"),count(h.excluded||0,"کنار گذاشته شد","excluded"),count(h.checked-h.saved,"ناموفق","unavailable"),h.skipped?count(h.skipped,"دیگر واجد شرایط نبود","skipped"):"",h.pending?count(h.pending,"در صف","waiting"):"",h.missing?count(h.missing,"شناسه ذخیره نشده","IDs missing"):"",h.batches?count(h.batches,"مرحله","batches"):"",h.lastAt!==h.at?stamp(h.lastAt):""].filter(Boolean).join(" · ")}</small>
      ${rows.length?`<details ${i===0?"open":""}><summary>${h.legacy?f("نتیجهٔ بازتحلیل امروز","Current re-evaluation"):f("نتیجه هنگام بررسی","Results at review time")}</summary>
       <div class="dxAudit">${rows.map((x,j)=>`<div><span><bdi>${esc(x.name)}</bdi><small>${x.feedback&&x.feedback!=="auto"?f("اصلاح دستی · ","Manual · "):""}${esc(explain(x))}</small></span>${pill(x.group,groupName(x.group))}
       ${board.peers.some(y=>y.id===x.id)?button("dxView"+i+"_"+j,f("جزئیات","Details")):""}</div>`).join("")}</div>
      </details>`:""}</section>`
    }).join("")}</div>`;
  changed.forEach((x,j)=>on("dxChange"+j,()=>$("#dxView"+logs.indexOf(last)+"_"+last.outcomes.findIndex(y=>y.id===x.id))?.click()));
  on("dxCompareRun",e=>{st.compare=e.value;historyView();choices.mount()},"onchange");
  logs.forEach((h,i)=>{
   on("spResume"+i,()=>openScout(h));
   on("dxReuse"+i,()=>{if(h.steps){st.spQuery={...h.queries};st.spScope=scopeFor(st.spQuery);openScout(null);return}st.q={...h.queries};st.scope=scopeFor(st.q);st.extras=[...(h.variants||[])];st.expanding=!!st.extras.length;go("peers");$(st.scope==="en"?"#rdEn":"#rdFa").focus()});
   (h.outcomes||board.comparisons[h.run].rows).forEach((x,j)=>on("dxView"+i+"_"+j,()=>{
     st.pool=board.peers.find(y=>y.id===x.id)?.group==="ignored"?"ignored":"all";st.name="";st.peer=x.id;st.genre=st.peerLang="all";go("peers");$("#rdDetail").scrollIntoView({block:"start"})
   }))
  })
 }
 function showQueues(){
  const legacy=board.history.find(h=>h.missing&&!board.history.some(n=>n.recoveryOf===h.run));
  const jobs=board.queues;
  const area=$("#dxQueue");
  area.innerHTML=jobs.map((x,i)=>{
   const h=board.history.find(y=>y.run===x.run),total=h.checked+x.remaining;
   return `<div class="dxQueue"><div>${icon("clock",19)}<strong>${count(x.remaining,"کانال در صف","channels waiting")}</strong><small>${nf(h.checked)} / ${nf(total)} · ${esc(stamp(x.at))}</small></div>
    <progress max="${total}" value="${h.checked}" aria-label="${f("پیشرفت بررسی","Review progress")}"></progress>
    <span>${phrases(h)}</span>${act("dxNext"+i,"next",f("بررسی "+nf(Math.min(12,x.remaining))+" کانال بعدی",uiLocale.format("Review next @1",nf(Math.min(12,x.remaining)))),"primary")}
    <small>${f("خواندن اطلاعات عمومی از یوتیوب، بدون تکرار جست‌وجو","Public YouTube reads without repeating the search")}</small></div>`
  }).join("")+(legacy?`<div class="dxResume">
    ${icon("history",18)}<div><strong>${count(legacy.missing,"کانال بررسی‌نشده از نسخهٔ قبلی","unreviewed channels from the previous version")}</strong>
    <small>${f("شناسه‌ها ذخیره نشده‌اند. عبارت‌های قبلی دوباره جست‌وجو می‌شوند و موارد بررسی‌شده کنار می‌روند. نتایج ممکن است تغییر کنند.","IDs were not saved. Repeat the previous phrases and exclude already reviewed IDs. Results may differ.")}</small>
    <details><summary>${count(legacy.calls,"درخواست جست‌وجو با عبارت‌های قبلی","search calls using previous phrases")}</summary><p>${phrases(legacy)}</p></details></div>
    ${act("dxRecover","refresh",f("بازسازی صف با یوتیوب","Rebuild via YouTube"))}</div>`:"");
  const connect=(id,action,cursor)=>{
   $("#"+id).disabled=!connected;
   on(id,()=>runSearch(action,{cursor}))
  };
  if(legacy)connect("dxRecover","radar_recover",legacy.run);
  jobs.forEach((x,i)=>connect("dxNext"+i,"radar_next",x.cursor))
 }
 function runSearch(action,params){
  return request(action,{...params,online:true,operation:crypto.randomUUID()},()=>{
   const h=board.expanded;
   st.view="peers";st.spParent=null;
   st.compare=h.run;st.q={...h.queries};st.scope=scopeFor(st.q);st.peerLang="all";st.extras=[...(h.variants||[])];st.name="";st.peer=null;st.genre="all";st.expanding=false;st.pool="recent";
   paint();$(".rdReceipt").scrollIntoView({block:"nearest"});
   toast(count(h.saved,"بررسی موفق","reviewed")+" · "+count(h.newGroups.direct||0,"رقیب مستقیم جدید","new direct peers"))
  })
 }
 function publicationRhythm(target,report){
  const area=document.createElement("section");target.append(area);
  if(!report.at){area.innerHTML=empty(f("نمونهٔ معتبر موجود نیست.","No valid samples."));return}
  function directionCard(a){
   const t=a.direction;
   if(!t)return "";
   const signed=n=>`<bdi dir="ltr">${n>0?"+":""}${nf(n)}</bdi>`;
   const top=t.trials[0],name=`<bdi>${esc(top.name)}</bdi>`;
   const headline=t.reversed?f("با حذف یک کانال، جهت تغییر برعکس می‌شود","Removing a channel reverses the direction"):
    t.changed?f("نتیجه به ترکیب کانال‌ها بستگی دارد","The direction depends on the channels included"):
    f("با کنار گذاشتن هر کانال، جهت تغییر ثابت است","The direction holds when any one channel is left out");
   const subtitle=t.changed?
    f("بدون ","Without ")+name+f(" تغییر از "," the change goes from ")+signed(a.delta)+f(" به "," to ")+signed(top.delta)+f(" می‌رسد.","." ):
    f("کمترین و بیشترین تغییر پس از حذف یک کانال","Range after omitting a channel")+` · ${signed(t.low)} ${f("تا","to")} ${signed(t.high)}`;
   return `<details id="raStability" class="raSurface ${t.changed?"raSensitive":""}">
    <summary><span><strong>${headline}</strong><small>${subtitle}</small></span><span>${f("جزئیات","Details")}</span></summary>
    <p>${f("در هر ردیف، همان کانال از هر دو دورهٔ برابر حذف شده است. این آزمون فقط تعداد انتشارهای مرتبط را مقایسه می‌کند.","Each row leaves the named channel out of both equal periods. Only matching publication counts are compared.")}</p>
    <div class="raExclude"><div><span>${f("کانال حذف‌شده","Left out")}</span><span>${f("قبل","Prior")}</span><span>${f("اکنون","Current")}</span><span>${f("تغییر","Change")}</span></div>
    ${t.trials.map(x=>`<div><span><bdi>${esc(x.name)}</bdi>${x.changed?`<small>${x.reversed?f("جهت معکوس","Reversal"):f("تغییر جهت","Shift")}</small>`:""}</span><span>${nf(x.previous)}</span><span>${nf(x.current)}</span><span>${signed(x.delta)}</span></div>`).join("")}</div></details>`
  }
  let length=st.activityDays||14,channel="",key="",which="current",comparable=false,earlier=false;
  function show(){
   st.activityDays=length;
   const original=report.periods.find(v=>v.days===length);
   const a=comparable&&original.comparable?original.comparable:original;
   const participants=new Set(a.channels.map(c=>c.id));
   const earlierList=a.earlier||[];
   const visibleTopics=earlier?earlierList:a.signals;
   const covered=a.channels.filter(c=>c.covered).length,active=a.channels.filter(c=>c.current).length;
   const max=Math.max(1,...a.channels.flatMap(c=>[c.current,c.previous]));
   const diff=a.delta==null?"—":(a.delta>0?"+":"")+nf(a.delta);
   const verdict=f({partial:"نمونه ناقص",single:"تک‌کاناله",shared:"چندکاناله",up:"افزایش انتشار"},
     {partial:"Partial",single:"One channel",shared:"Shared",up:"More uploads"});
   const countCell=(n,txt)=>`<div><small>${txt}</small><bdi dir="ltr">${n}</bdi></div>`;
   const meter=(v,old)=>`<span class="raMeter ${old?"raOld":""}"><i aria-hidden="true" style="width:${v*100/max}%"></i><b>${nf(v)}</b></span>`;
   const clipped=original.channels.filter(c=>!c.covered);
   const shorter=report.periods.filter(x=>x.days<a.days&&x.complete).at(-1);
   const titleOf=k=>visibleTopics.find(v=>v.key===k)?.name;
   const rising=a.signals.filter(t=>t.status==="up");
   area.innerHTML=`<div class="raToolbar">
    ${segment("raLength",Object.fromEntries(report.periods.map(p=>[p.days,count(p.days,"روز","days")])),length,f("طول هر دوره","Period length"))}
    <small>${f("تا اولین زمان مشترک نمونه‌ها","Through the earliest review")} · ${esc(stamp(report.at))}</small></div>
    ${original.comparable?`<div id="raCohort" class="raSurface">
     ${segment("raScope",{all:f("کل گروه","All peers")+" · "+nf(original.channels.length),matched:f("با پوشش کامل","Full coverage")+" · "+nf(original.comparable.channels.length)},comparable?"matched":"all",f("کانال‌های مقایسه","Comparison group"))}
     <small>${comparable?f("فقط کانال‌هایی که هر دو دوره را پوشش می‌دهند. کنار گذاشته شد","Only channels covering both periods. Excluded")+" · "+clipped.map(c=>"<bdi>"+esc(c.name)+"</bdi>").join(f("، ",", ")):f("برای مقایسه در همین بازه «با پوشش کامل» را انتخاب کن.","Select Full coverage to compare the same periods on a subset.")}</small></div>`:""}
    <div class="raTotals">
     ${countCell(nf(a.current),f("انتشار مرتبط","Matching uploads"))}
     ${countCell(nf(a.previous),f("مشاهده در دورهٔ قبل","Previous observations"))}
     ${countCell(diff,f("تغییر تعداد","Change in uploads"))}
     ${countCell(nf(active)+" / "+nf(a.channels.length),f("دارای انتشار مرتبط","Channels posting"))}
    </div>
    ${!a.complete?`<div class="raWarning"><div><strong>${f("هر دو دوره فقط برای ","Both periods spanned by ")}${nf(covered)} ${f("از","of")} ${count(a.channels.length,"کانال پوشش دارند","channels")}</strong>
     <p>${clipped.map(c=>"<bdi>"+esc(c.name)+"</bdi>").join(f("، ",", "))} · ${f("پوشش کافی نیست. اعداد فقط موارد دیده‌شده‌اند. تغییر و روند محاسبه نشده‌اند.","Partial coverage. Counts are observed only. Changes and trends are unavailable.")}</p></div>
     ${shorter?act("raShort","history",f("مقایسهٔ ","Compare ")+count(shorter.days,"روزه","days")):""}</div>`:""}
    ${directionCard(a)}
    <div class="raColumns"><section class="raSurface">
     <div class="rdHeading"><h3>${f("انتشار به تفکیک کانال","Uploads by channel")}</h3>
      <small><i></i> ${f("این دوره","Current")} <i class="raPrior"></i> ${f("دورهٔ قبل","Previous")}</small></div>
     ${a.channels.map((c,i)=>`<button class="raChannel" id="raCh${i}" aria-pressed="${c.id===channel}">
      <span><bdi>${esc(c.name)}</bdi><small>${c.covered?count(c.sample,"ویدیو در نمونه","videos sampled"):f("پوشش ناقص","Partial coverage")}</small></span>
      <span>${meter(c.current,false)}${meter(c.previous,true)}</span></button>`).join("")}
    </section><section class="raSurface">
     ${earlierList.length?segment("raTopicPeriod",{observed:f("این دوره","Current"),earlier:f("فقط در نمونهٔ قبل","Earlier only")+" · "+nf(earlierList.length)},earlier?"earlier":"observed",f("فهرست موضوع‌ها","Topic list")):`<h3>${f("موضوع‌های این دوره","Topics in this period")}</h3>`}
     ${earlier?`<p>${f("این موضوع‌ها فقط در عنوان‌های دورهٔ قبل دیده شدند. این تفاوت نشان نمی‌دهد که تقاضا کمتر شده.","These topics appeared only in the prior sample of titles. This does not establish a decline in demand.")}</p>`:
      a.complete&&!rising.length?`<p>${f("افزایش چندکاناله به حد نصاب نرسید.","No multi-channel increase reached the threshold.")}</p>`:""}
     ${visibleTopics.map((v,i)=>`<button class="raTopic" id="raTopic${i}" aria-pressed="${v.key===key}">
      <span><bdi>${esc(v.name)}</bdi><small>${earlier?f("دورهٔ قبل","Previous"):verdict[v.status]} · ${count(v.channels,"کانال","channels")}</small></span>
      <span>${count(earlier?v.previous:v.current,"ویدیو","videos")}${earlier?"":`<small>${f("قبل","Previous")} ${nf(v.previous)}</small>`}</span></button>`).join("")||empty(f("موضوعی از عنوان‌های این دوره استخراج نشد.","No matching topic in this period."))}
     ${!earlier&&a.untitled?`<small>${count(a.untitled,"ویدیو بدون موضوع شناسایی‌شده","uploads without a detected topic")}</small>`:""}
    </section></div>
    <section id="raEvidence" class="raSurface" tabindex="-1">
     <div class="raToolbar"><h3>${f("ویدیوها","Uploads")} · <bdi>${esc(a.channels.find(c=>c.id===channel)?.name||titleOf(key)||(comparable?f("کانال‌های با پوشش کامل","Full coverage only"):f("همهٔ رقبا","All peers")))}</bdi></h3>
      ${key||channel?act("raClear","x",f("حذف فیلتر","Clear filter")):""}
      ${segment("raRange",{current:f("این دوره","Current"),previous:f("دورهٔ قبل","Previous")},which,f("نمایش شواهد","Show evidence"))}</div>
     <div id="raList"></div>
    </section>
    <details class="rsFold"><summary>${f("بازه‌ها و محدودیت نمونه","Intervals and sample limits")}</summary>
     <p>${f("دورهٔ قبل","Previous")} · ${esc(stamp(a.prior))} — ${esc(stamp(a.start))}</p>
     <p>${f("این دوره","Current")} · ${esc(stamp(a.start))} — ${esc(stamp(report.at))}</p>
     <p>${f("ابتدای هر بازه باز و انتهای آن بسته است. فقط نمونهٔ اخیر رقبای مستقیم خودکار در بخش کشف بررسی می‌شود. تعداد ویدیوی منتشرشده معیار تقاضا یا بازدید نیست. یک ویدیو ممکن است چند موضوع داشته باشد. افزایش انتشار برای موضوعی با حداقل دو کانال و دست‌کم ۳ انتشار، ۲ ویدیو و ۵۰٪ بیشتر از دورهٔ قبل نمایش داده می‌شود.","Intervals exclude the start and include the end. Only latest samples from currently discovered automatic direct peers are used. Upload counts cannot establish demand or view growth. Topics can overlap. An increase needs two channels, at least three uploads, at least two more than before and at least 50% more.")}</p>
     ${a.channels.map(c=>`<div class="raDates"><bdi>${esc(c.name)}</bdi>
       <small>${f("بررسی","Checked")} · ${esc(stamp(c.at))} · ${f("قدیمی‌ترین نمونه","Oldest upload")} · ${esc(stamp(c.oldest))}</small></div>`).join("")}
    </details>`;
   const open=()=>{show();$("#raEvidence").focus({preventScroll:true});$("#raEvidence").scrollIntoView({block:"nearest"})};
   function reset(){channel=key="";earlier=false;which="current"}
   bind("raScope",v=>{comparable=v==="matched";reset();show();$("#raScope [aria-pressed=true]").focus({preventScroll:true})});
   bind("raTopicPeriod",v=>{reset();earlier=v==="earlier";if(earlier)which="previous";show();$("#raTopicPeriod [aria-pressed=true]").focus({preventScroll:true})});
   const periods=n=>{length=Number(n);comparable=false;reset();show();$("#raLength [aria-pressed=true]").focus()};
   bind("raLength",periods);on("raShort",()=>periods(shorter.days));
   a.channels.forEach((c,i)=>on("raCh"+i,()=>{channel=channel===c.id?"":c.id;key="";which=!c.current&&c.previous?"previous":"current";open()}));
   visibleTopics.forEach((v,i)=>on("raTopic"+i,()=>{key=key===v.key?"":v.key;channel="";which=earlier?"previous":"current";open()}));
   on("raClear",()=>{channel=key="";open()});
   function clips(){
    const items=report.clips.filter(v=>participants.has(v.cid)&&(which==="current"?v.published>a.start:v.published>a.prior&&v.published<=a.start)&&
      (!channel||v.cid===channel)&&(!key||v.topics.includes(key)));
    $("#raList").innerHTML=items.map(v=>`<div class="raClip"><div>${external(v.id,v.title)}<small><bdi>${esc(v.channel)}</bdi> · ${esc(stamp(v.published))}</small></div></div>`).join("")||
     empty(f("در نمونهٔ این بازه ویدیویی با این فیلتر پیدا نشد.","No matching uploads in this sample and interval."))
   }
   bind("raRange",v=>{which=v;clips()});clips()
  }
  show()
 }
 function stability(){
  const target=$("#rsPanel");if(!target)return;
  const eligible=board.peers.filter(c=>c.autoGroup==="direct"&&c.group==="direct").length;
  const headline=f("اگر یک ویدیو را کنار بگذاریم، باز هم رقیب است؟","Does one upload change the peer label?");
  if(!eligible&&!board.stability&&!board.activity){
   target.innerHTML=`<small>${f("برای آزمون پایداری، به رقیب مستقیم با تشخیص خودکار و نمونهٔ معتبر نیاز داریم.","This test needs a current, automatically identified direct peer.")}</small>`;return
  }
  const audit=board.stability, rhythm=board.activity;
  const heading=rhythm?f("انتشار رقبای کشف‌شده","Discovered peers’ uploads"):audit?headline:
    f("بررسی ","Explore ")+count(eligible,"رقیب مستقیم","direct peers");
  const hint=rhythm?f("آرشیو کشف رقبا جدا از فهرست پایش است. همهٔ قالب‌ها با هم شمرده شده‌اند.","Discovery samples are separate from the watchlist. All video formats are counted together."):
    audit?f("هر بار یک ویدیو از نمونهٔ ۹۰روزه کنار گذاشته می‌شود.","One upload is left out of the 90-day sample at a time."):
    f("فقط اطلاعات محلی، بدون جست‌وجو یا تغییر فهرست پایش","Saved data only. No search or watchlist changes.");
  target.innerHTML=`<div class="rsBanner"><div>${title("layers",heading)}
   <small>${hint}</small></div>
   <div class="rdActions">${rhythm?"":act("raRun","trend",f("روند انتشار","Upload activity"))}
   ${audit?"":act("rsRun","pulse",f("پایداری تشخیص","Test stability"),rhythm?"":"primary")}
   ${audit||rhythm?act("rsClose","x",f("بستن","Close")):""}</div></div>`;
  async function check(field){
   await request("radar",{[field]:true});
   const box=$("#rsPanel");if(!box||!board[field])return;
   $("#rsClose")?.focus({preventScroll:true});box.scrollIntoView({block:"start"})
  }
  on("rsRun",()=>check("stability"));on("raRun",()=>check("activity"));
  on("rsClose",()=>{delete board.stability;delete board.activity;stability();$(rhythm?"#raRun":"#rsRun")?.focus({preventScroll:true})});
  if(rhythm){publicationRhythm(target,rhythm);return}
  if(!audit)return;
  const names=f({single:"وابسته به یک ویدیو",repeat:"وابسته به عنوان تکراری",held:"پایدار در نمونه",insufficient:"دادهٔ ناکافی"},
                {single:"One upload matters",repeat:"Repeated title matters",held:"Held in this sample",insufficient:"Insufficient data"});
  const signals=Object.keys(names);
  const marker=(stage,label)=>stage?`<span>${label} · <bdi>v${esc(stage.version||"—")}</bdi>${stage.group?" · "+esc(groupName(stage.group)):""} · ${esc(stamp(stage.at))}</span>`:"";
  const evidence=(v,repeated=false)=>`<div class="rsRow ${v.group==="direct"?"":"rsChange"}">
    <div>${repeated?"<bdi>"+esc(v.title)+"</bdi>":external(v.id,v.title)}
    <small>${repeated?count(v.ids.length,"عنوان مشابه","similar titles"):esc(stamp(v.published))+" · "+(v.match?f("مرتبط","Matched"):f("سایر عنوان‌ها","Other titles"))}</small></div>
    <div><strong>${esc(groupName(v.group))}</strong><small>${esc(explain(v))}</small></div></div>`;
  function card(c){
   const rows=c.rows||[], other=rows.filter(v=>v.group==="direct");
   const facts=`<div class="rsFacts">${marker(c.first,f("اولین حضور ثبت‌شده","Earliest saved appearance"))}
    ${marker(c.rated,f("اولین تشخیص ثبت‌شده","Earliest recorded label"))}
    <span>${f("آخرین بررسی","Sample checked")} · ${esc(stamp(c.checked))}</span>
    ${c.until?`<span>${f("سررسید بازبینی نمونه","First sample expires")} · ${esc(stamp(c.until))}</span>
    <span>${f("آخرین تطابق فعلی تا این زمان داخل ۳۰ روز است","Newest known match stays in the 30-day window through")} · ${esc(stamp(c.lastActive))}</span>`:""}
   </div>`;
   return `<article class="rsCard rs-${c.status}">
    <div class="rdHeading"><h3>${external(c.id,c.name,true)}</h3><span class="rsTag">${names[c.status]}</span></div>
    <small>${count(c.matching30,"تطابق در ۳۰ روز","matches in 30 days")} · ${count(c.teaching,"عنوان آموزشی در ۹۰ روز","lesson titles in 90 days")}</small>
    ${rows.length?`<div class="rsScore"><bdi dir="ltr">${nf(other.length)} / ${nf(rows.length)}</bdi> ${f("آزمون با حفظ برچسب رقیب مستقیم","tests kept the direct label")}</div>
     <div class="rsStrip" aria-hidden="true">${rows.map(v=>`<i class="${v.group==="direct"?"":"rsAlert"}"></i>`).join("")}</div>
     ${rows.length<5?`<small class="rsCaution">${f("نمونه کوچک است. با انتشارهای بعدی دوباره بررسی کن.","Small sample. Recheck after further uploads.")}</small>`:""}
     ${c.flips?`<p>${f("اگر این ویدیوها را یکی‌یکی کنار بگذاریم","When each of these is left out")}</p>${rows.filter(v=>v.group!=="direct").map(v=>evidence(v)).join("")}`:""}
     ${c.repeats.length?`<p>${f("کنار گذاشتن همهٔ نسخه‌های یک عنوان","Excluding all copies of a title")}</p>${c.repeats.map(v=>evidence(v,true)).join("")}`:""}
     ${c.lastActive<c.until?`<p class="rsCaution">${f("پنجرهٔ فعالیت زودتر از اعتبار نمونه تمام می‌شود. بدون انتشار تازه احتمال تغییر برچسب هست.","The latest match ages out before the review expires. Check for newer uploads.")}</p>`:""}`
    :note(f("نمونهٔ اولیه را نتوانستیم دقیقاً بازسازی کنیم.","Unable to reproduce the original sample exactly."))}
    <details class="rsFold"><summary>${f("تاریخچه و شواهد","History and evidence")}</summary>${facts}
    ${other.length?`<p>${f("بدون هرکدام از این ویدیوها برچسب ثابت ماند","The label held without each of these uploads")}</p>${other.map(v=>evidence(v)).join("")}`:""}</details>
   </article>`
  }
  const ordered=[...audit.peers].sort((a,b)=>signals.indexOf(a.status)-signals.indexOf(b.status)||(a.lastActive||Infinity)-(b.lastActive||Infinity));
  target.insertAdjacentHTML("beforeend",`<div class="rsOverview">
   <strong>${count(audit.trials,"آزمون تک‌ویدیویی","single-upload tests")}</strong>
   <span>${count(ordered.filter(c=>c.status==="held").length,"پایدار","held")}</span>
   <span>${count(ordered.filter(c=>["single","repeat"].includes(c.status)).length,"حساس","sensitive")}</span>
   ${audit.manual?`<span>${count(audit.manual,"انتخاب دستی خارج از آزمون","manual additions excluded")}</span>`:""}
   <small>${esc(stamp(audit.at))}</small></div>
   <div class="rsGrid">${ordered.map(card).join("")}</div>
   <p class="rsNote">${f("هر خانه یک ویدیو است، به ترتیب از تازه به قدیمی. رنگ کهربایی یعنی کنار گذاشتن همان ویدیو، تشخیص خودکار را تغییر داد. عنوان‌های یکسان پیش از هشتگ را یک‌بار هم با هم کنار گذاشتیم. این آزمون، وابستگی به نمونه را می‌سنجد و دقت واقعی یا زبان گفتار را تعیین نمی‌کند.","Each segment represents one upload, newest first. Amber marks a changed automatic label when that upload is left out. Matching titles before hashtags also get a separate group test. This measures sample sensitivity and cannot verify classification accuracy or spoken language.")}</p>`)
 }
 function discovery(){
  const summary=board.expanded, q=st.q||summary?.queries||queries||{};
  st.scope??=summary?scopeFor(q):"both";
  st.peerLang??="all";
  const last=new Set(summary?.reviewed||[]),fresh=new Set(summary?.new||[]);
  const inside=(c,k)=>k==="all"?c.group!=="ignored":k==="edited"?c.feedback!=="auto":k==="exercises"?c.group!=="ignored"&&c.practiceCount>0:c.group===k||k==="recent"&&last.has(c.id)||k==="new"&&fresh.has(c.id);
  const genreOptions={all:f("همهٔ قالب‌های محتوا","All content types"),...genres};
  if(!genreOptions[st.genre])st.genre="all";
  const recent=board.peers.filter(c=>inside(c,"recent")).length;

  const pools=summary?{...groups,recent:f("آخرین جست‌وجو","Last search"),new:f("جدید در جست‌وجوی آخر","New in last search")}:{...groups};
  pools.exercises=f("همهٔ کانال‌های دارای تمرین","Any channel with exercises");
  pools.edited=f("اصلاح‌شده توسط من","My edits");
  if(!pools[st.pool])st.pool="all";
  const stat=(v,t)=>`<div><strong>${nf(v)}</strong><small>${t}</small></div>`;
  function receipt(){
   if(!summary)return `<div class="rdNoSearch">${icon("history",16)}${f("هنوز جست‌وجوی گسترده‌ای ثبت نشده. فهرست پایین از بررسی‌های قبلی است.","No expanded search saved yet. The list below comes from prior reviews.")}</div>`;
   const groups=summary.newGroups||{},freshCount=fresh.size-(summary.newFiltered||0);
   const r=board.replay,comparable=r.total&&r.covered===r.total&&summary.newGroups;
   const update=comparable&&summary.legacy;
   const lang=board.languages||{},fa=lang.fa||0,global=lang.global||0,unknown=lang.unknown||0,known=fa+global;
   const direct=update?r.groups.direct||0:groups.direct||0;
   return `<div class="rdReceipt">
    <div class="rdReceiptHead"><strong>${icon("tick",16)}${f("آخرین جست‌وجوی ثبت‌شده","Last saved search")}</strong><small>${esc(stamp(summary.lastAt))} · <bdi>v${esc(summary.version)}</bdi></small>
     ${recent?button("rdLast",f("نمایش نتایج","View results")):""}</div>
    <div class="rdResultMetrics">
     ${stat(summary.unique,f("کانال یکتا","Unique channels"))}
     ${stat(summary.saved,f("بررسی موفق","Reviewed"))}
     ${summary.new?stat(fresh.size,f("کانال جدید","New channels"))+stat(direct,update?f("مستقیم در بازتحلیل","Direct on replay"):f("رقیب مستقیم جدید","New direct peers")):stat(recent,f("در فهرست","On list"))}
    </div>
    ${known+unknown?`<div class="dxCoverage">
     <strong>${f("زبان عنوان‌ها","Title language")}</strong>
     <div aria-hidden="true">${[fa,global,unknown].map((n,i)=>`<i style="flex:${n}" class="dc${i}"></i>`).join("")}</div>
     <span class="dc0">${count(fa,"فارسی","Persian")}</span><span class="dc1">${count(global,"غیرفارسی","non-Persian")}</span>
     ${unknown?`<span class="dc2">${count(unknown,"نامشخص","unknown")}</span>`:""}
    </div>`:""}
    ${comparable&&!summary.legacy&&summary.version!==data.build?`<button class="dxReplay" id="dxReplay">${icon("trend",16)}${f("مقایسهٔ دسته‌بندی‌ها با نسخهٔ فعلی","Compare classifications with this version")}${icon("next",14)}</button>`:""}
    ${update?`<button class="dxReplay" id="dxReplay">${icon("trend",16)}${f("در جست‌وجوی قبلی "+nf(groups.direct||0)+" رقیب مستقیم ثبت شده بود. مقایسه با نسخهٔ فعلی",uiLocale.format("Previously @1 direct peers. Compare versions",nf(groups.direct||0)))}${icon("next",14)}</button>`:""}
    ${summary.steps?`<div class="iqReceipt">${act("iqReceipt","pie",f("گزارش همهٔ مراحل","View chain report"))}${act("hzReceipt","eye",f("مسیرها و حذف‌ها","Routes & exclusions"))}<small>${summary.precision?count(summary.early,"حذف پیش از جزئیات","early exclusions")+" · "+count(summary.late,"رد زبان","language exclusions"):f("بازپخش محلی فیلترهای جدید","Local filter simulation")}</small></div>`:""}
    ${trail(summary)}
    ${nextPossible(summary)?act("spNext","spark",f("پیش‌نمایش مرحلهٔ بعد","Preview next stage")):""}
    ${summary.steps&&summary.unique&&summary.excluded===summary.unique?
      `<p class="spKnown">${icon("tick",16)}${f("هر "+nf(summary.unique)+" کانال از قبل شناخته‌شده، در صف یا کنار گذاشته شده بود. اطلاعاتشان دوباره دریافت نشد.",
        uiLocale.format("All @1 channels were known, queued or excluded. No repeat metadata requests.",nf(summary.unique)))}</p>`:
      recent?"":note(f("از این جست‌وجو کانالی برای نمایش در فهرست فعلی نداریم.","No channels from this search are available in the current list."))}
    <details><summary>${f("جزئیات هنگام ثبت جست‌وجو","Original search details")}</summary>
     <p>${phrases(summary)}</p>
     ${note([count(summary.calls,"درخواست جست‌وجو","search calls"),count(summary.checked,"کانال برای بررسی","channels checked"),
       count(summary.checked-summary.saved,"بررسی ناموفق","unavailable"),count(recent,"مورد در فهرست فعلی","on list now")].join(" · "))}
     ${summary.new?note([count(summary.excluded,"تکراری یا کنارگذاشته‌شده","excluded before review"),
      count(summary.pending||summary.missing||0,summary.legacy?"بدون شناسهٔ ذخیره‌شده":"در صف",summary.legacy?"missing IDs":"waiting"),
      count(summary.saved-fresh.size,"بررسی مجدد","rechecked"),count(freshCount,"تازه در فهرست","new on list"),count(summary.newFiltered,"جدید بدون شواهد کافی","new without sufficient evidence")].join(" · ")):""}
     ${summary.new?note([count(groups.reference||0,"مرجع خارجی جدید","new references"),count(groups.practice||0,"منبع تمرین جدید","new practice sources"),count(groups.inspect||0,"نیازمند بررسی","for review"),
      count((groups.quiet||0)+(groups.archive||0),"کم‌فعال یا تاریخی","quiet or historical")].join(" · ")):""}
    </details>
   </div>`
  }
  $("#rdPanel").innerHTML=`<section class="rdCard rdSearchLab">
    <div class="rdHeading">${title("compass",f("جست‌وجوی گسترده","Expanded search"))}
     <span>${icon("shield",15)}${f("فقط خواندنی","Read only")}</span></div>
    <div class="dxScope">${segment("rdScope",{...scopeLabels,fa:f("عبارت فارسی","Persian queries")},st.scope,f("زبان عبارت‌های جست‌وجو","Language of search phrases"))}<small id="dxPriority" aria-live="polite"></small></div>
    <div class="rdQueryLine">
      ${grid(text("rdFa",f("عبارت فارسی","Persian phrase"),q.fa||""),text("rdEn",f("عبارت انگلیسی","English phrase"),q.en||""))}
      ${act("rdExpandRun","search",f("جست‌وجو در یوتیوب","Search YouTube"),"primary")}
    </div>
    <div class="rdBudget">
     ${act("rdMore","sliders",f("افزودن عبارت‌های پیشنهادی","Add suggested phrases"))}
     ${act("spOpen","spark",f("کشف هوشمند","Smart discovery"))}
     <small id="rdCost"></small>
    </div>
    <div id="rdExpand" ${st.expanding?"":"hidden"}>
      <p>${f("برای هر زبان تا دو عبارت تکمیلی انتخاب کن. عبارت‌های اصلی با سه ترتیب و موارد تکمیلی فقط بر اساس ارتباط جست‌وجو می‌شوند.","Choose up to two extras per language. Main phrases use three search orders. Extras run by relevance only.")}</p>
      ${board.suggestions.fa.length+board.suggestions.en.length?`<small class="dxLegend">${icon("spark",15)}${f("عدد کنار پیشنهاد، تعداد عنوان‌های عمومی کانال تو با همین موضوع است.","Counts show how many public titles on your channel match the topic.")}</small>`:""}
      <div id="rdExtras"></div>
    </div>
    <div id="rdChosen"></div>
    ${connected?"":note(f("برای جست‌وجو، اتصال خواندنی یوتیوب نیاز است.","Connect YouTube in read-only mode to search."))}
    <div id="dxQueue"></div>
    <div id="rdProgress" role="status"></div>
    <div id="rdProblem" role="alert"></div>
    ${receipt()}
   </section>
   <section id="rsPanel" class="rdCard"></section>
   <div class="dxChips" role="group" aria-label="${f("مرور رقبا","Browse peers")}">
    ${["all","direct","reference","practice","inspect","quiet"].map(k=>`<button type="button" data-pool="${k}" aria-pressed="${st.pool===k}">${groups[k]} <b>${nf(board.peers.filter(c=>inside(c,k)).length)}</b></button>`).join("")}
    <small>${icon("users",16)}${count(board.available,"جای خالی در پایش","free watchlist slots")}</small>
   </div>
   <div class="rdSplit"><section class="rdCard rdIndex"><div class="rdTools">
    <div class="dxLangRow" id="dxLangRow"></div>
    ${search("rdName",st.name,f("جست‌وجوی نام یا عنوان","Search names or titles"))}
    <div class="dxFilters">${select("rdPool",f("دستهٔ کانال","Channel category"),Object.fromEntries(Object.entries(pools).map(([k,v])=>[k,v+" · "+nf(board.peers.filter(x=>inside(x,k)).length)])),st.pool)}
    ${select("dxGenre",f("قالب غالب محتوا","Main content type"),genreOptions,st.genre)}</div>
   </div><div class="rdRows" id="rdRows"></div></section><section class="rdCard rdDetail" id="rdDetail"></section></div>`;
  showQueues();
  on("hzReceipt",()=>{st.view="scout";paint();quality(summary.chain,"audit")});
  on("iqReceipt",()=>{st.view="scout";paint();quality(summary.chain)});
  on("spNext",()=>openScout(summary));
  on("spOpen",()=>{st.spQuery=inputs();st.spScope=st.scope;openScout(null)});
  on("dxReplay",()=>{st.compare=summary.run;go("history")});
  for(const chip of $$(".dxChips button"))chip.onclick=()=>{st.pool=chip.dataset.pool;st.name="";st.genre="all";st.peer=null;paint();$(".dxChips [aria-pressed=true]").focus({preventScroll:true})};
  on("dxGenre",e=>{st.genre=e.value;render()},"onchange");
  const inputs=()=>({fa:val("rdFa"),en:val("rdEn")});
  const fields=()=>({fa:st.scope==="en"?"":val("rdFa"),en:st.scope==="fa"?"":val("rdEn")});
  bind("rdScope",scope=>{st.q=inputs();st.scope=scope;suggest()});
  st.extras??=[];
  function suggest(){
   const base=fields(),options=[];
   for(const [key,id] of [["fa","rdFa"],["en","rdEn"]]){
    const field=$("#"+id),hidden=st.scope!=="both"&&st.scope!==key;
    field.closest("label").hidden=hidden;field.disabled=hidden
   }
   $(".rdQueryLine .fields").classList.toggle("dxSingle",st.scope!=="both");
   const priority=base.fa&&base.en?board.preferredLanguage:base.en?"en":base.fa?"fa":st.scope;
   $("#dxPriority").textContent=priority==="fa"?f("عنوان‌های فارسی اولویت دارند. برای محدود کردن نتایج به فارسی از «کشف هوشمند» استفاده کن.","Persian titles are prioritised. Use Smart discovery to screen out other languages."):
     priority==="en"?f("اولویت بررسی با عنوان‌های غیرفارسی است. زبان از نمونهٔ ویدیوها برآورد می‌شود.","Non-Persian titles first. Language is estimated from sampled uploads."):"";
   for(const k of ["fa","en"]){
    if(!base[k])continue;
    const fa=k==="fa",root=base[k];
    const poker=board.poker&&/پوکر|هولدم|poker|hold.?em/i.test(root);
    const variants=poker?(fa?["آموزش پوکر از صفر","تحلیل دست پوکر فارسی","اشتباهات رایج پوکر","روانشناسی پوکر فارسی"]:
       ["Texas Holdem for beginners","Poker hand analysis","Common poker mistakes","Poker psychology"]):
      (fa?[root+" برای مبتدیان","آموزش "+root,"اشتباهات رایج "+root,"بررسی "+root]:
          [root+" for beginners",root+" tutorial",root+" common mistakes",root+" explained"]);
    const mine=board.suggestions[k]||[];
    const terms=[...mine.map(row=>row.text),...variants.slice(0,Math.max(0,4-mine.length)),...st.extras.filter(x=>x[0]===k).map(x=>x[1])];
    for(const term of new Set(terms))if(term.length<=90&&choices.compact(term)!==choices.compact(root))options.push([k,term])
   }
   const key=pair=>pair.join("|");
   st.extras=st.extras.filter(x=>options.some(y=>key(y)===key(x)));
   const selected=x=>st.extras.some(y=>key(y)===key(x));
   const suggestions=options.map(([k,t],i)=>{
    const checked=selected([k,t]),limit=st.extras.filter(x=>x[0]===k).length>=2;
    const matched=board.suggestions[k].find(row=>row.text===t);
    return `<button type="button" class="${matched?"dxMined":""}" aria-pressed="${checked}" id="rdExtra${i}" ${!checked&&limit?"disabled":""}>${icon(checked?"tick":"plus",15)}<bdi>${esc(t)}</bdi>${matched?`<small>${icon("spark",13)}${nf(matched.count)}</small>`:""}</button>`
   });
   $("#rdExtras").innerHTML=["fa","en"].map(k=>{
    const rows=suggestions.filter((_,i)=>options[i][0]===k);
    if(!rows.length)return "";
    return `<section><div><strong>${k==="fa"?f("فارسی","Persian"):f("انگلیسی","English")}</strong><bdi dir="ltr">${nf(st.extras.filter(x=>x[0]===k).length)} / ${nf(2)}</bdi></div>${rows.join("")}</section>`
   }).join("")||note(f("ابتدا عبارت کوتاهی وارد کن.","Enter a shorter main phrase first."));
   $("#rdChosen").innerHTML=$("#rdExpand").hidden?st.extras.map(([k,t],i)=>`<button id="rdRemove${i}" aria-label="${esc(f("حذف ","Remove ")+t)}"><bdi>${esc(t)}</bdi> ×</button>`).join(""):"";
   options.forEach((pair,i)=>on("rdExtra"+i,()=>{
    if(selected(pair))st.extras=st.extras.filter(x=>key(x)!==key(pair));
    else if(st.extras.filter(x=>x[0]===pair[0]).length<2)st.extras.push(pair);
    suggest();$("#rdExtra"+i)?.focus({preventScroll:true})
   }));
   st.extras.forEach((pair,i)=>on("rdRemove"+i,()=>{st.extras.splice(i,1);suggest()}));
   const calls=Object.values(base).filter(Boolean).length*3+st.extras.length;
   $("#rdCost").textContent=count(calls,"درخواست جست‌وجو","search calls")+" · "+f("بررسی حداکثر ۱۲ کانال · بدون افزودن خودکار","Up to 12 reviews · No automatic additions");
   $("#rdExpandRun").disabled=!connected||!calls
  }
  $("#rdMore").setAttribute("aria-controls","rdExpand");
  $("#rdMore").setAttribute("aria-expanded",String(!!st.expanding));
  on("rdMore",el=>{st.expanding=!st.expanding;$("#rdExpand").hidden=!st.expanding;el.setAttribute("aria-expanded",String(st.expanding));suggest()});
  for(const field of [$("#rdFa"),$("#rdEn")]){
   field.maxLength=90;
   field.oninput=()=>{st.q=inputs();st.extras=st.extras.filter(x=>x[0]!== (field.id==="rdFa"?"fa":"en"));suggest()}
  }
  suggest();
  on("rdLast",()=>{st.pool="recent";st.genre=st.peerLang="all";st.name="";st.peer=null;paint();$("#rdRows").scrollIntoView({block:"center"})});
  on("rdExpandRun",()=>{
   const q=fields();
   if(!q.fa&&!q.en)throw Error(f("یک عبارت عمومی بنویس.","Enter a public search phrase."));
   const variants=k=>st.extras.filter(x=>x[0]===k).map(x=>x[1]);
   return runSearch("radar_expand",{...q,variant_fa:variants("fa"),variant_en:variants("en")})
  });
  $("#rdName").oninput=e=>{st.name=e.target.value;render()};
  on("rdPool",e=>{st.pool=e.value;render();for(const b of $$(".dxChips button"))b.setAttribute("aria-pressed",String(b.dataset.pool===st.pool))},"onchange");
  function render(){
   const term=choices.compact(st.name);
   const items=board.peers.filter(c=>inside(c,st.pool)&&(st.genre==="all"||c.dominant===st.genre)&&(!term||[c.name,c.id,...c.examples.map(v=>v.title),...c.practiceExamples.map(v=>v.title)].some(x=>choices.compact(x).includes(term))));
   const matches=(c,l)=>l==="all"||c.lang==="fa"&&l==="fa"||c.lang==="en"&&l==="global"||!c.lang&&l==="unknown";
   const languages={all:f("همه","All"),fa:f("فارسی","Persian"),global:f("غیرفارسی","Other")};
   if(st.peerLang==="unknown"||items.some(v=>!v.lang))languages.unknown=f("نامشخص","Unknown");
   const names=Object.fromEntries(Object.entries(languages).map(([k,v])=>[k,v+" "+nf(items.filter(c=>matches(c,k)).length)]));
   $("#dxLangRow").innerHTML=segment("dxLang",names,st.peerLang,f("فیلتر زبان عنوان‌ها","Filter by title language"));
   bind("dxLang",k=>{st.peerLang=k;render();$('#dxLang [aria-pressed=true]').focus({preventScroll:true})});
   const peers=items.filter(c=>matches(c,st.peerLang));
   list(peers,"peer",c=>`<span class="rdAvatar" aria-hidden="true">${esc(Array.from(c.name)[0]?.toUpperCase())}</span><div class="rdRowName"><strong><bdi>${esc(c.name)}</bdi></strong>
    <small>${groups[c.group]}${c.group==="practice"&&c.practiceCount?" · "+count(c.practiceCount,"تمرین","exercises"):c.active&&c.dominant!=="other"?" · "+genres[c.dominant]:""}${c.feedback!=="auto"?" · "+f("دستی","Edited"):""}${fresh.has(c.id)?` <em>${f("جدید","New")}</em>`:""}</small></div><b class="rdScore">${c.score==null?icon("history",17):nf(c.score)}</b>`,peerDetail)
  }
  render()
 }
 function peerDetail(c){
  const qualified=["direct","reference","practice"].includes(c.group),manual=c.feedback!=="auto";
  const sources=f({discovery:"کشف کانال",archive:"نمونهٔ ذخیره‌شده",expanded:"جست‌وجوی گسترده"},{discovery:"Discovery",archive:"Saved sample",expanded:"Expanded search"});
  const scoreRow=(name,value)=>`<div><span>${name}</span><strong>${value}</strong></div>`;
  const colors=Object.entries(c.mix).sort((a,b)=>b[1]-a[1]);
  const decision={auto:f("تشخیص خودکار","Automatic")};
  if(c.matching30)for(const k of ["direct","reference","practice","inspect"])decision[k]=groups[k];
  decision.ignored=groups.ignored;
  const extraExamples=c.examples.filter(x=>!c.practiceExamples.some(y=>y.id===x.id));
  const evidence=c.practiceCount?`<section class="dxPractice">
   <div class="rdHeading"><strong>${icon("spark",17)}${f("تمرین در عنوان‌ها","Exercises in titles")}</strong>
    <small>${count(c.practice30,"مورد در ۳۰ روز","in 30 days")}</small></div>
   <div class="dxRatio"><bdi>${nf(c.practiceCount)} / ${nf(c.active)}</bdi><div aria-hidden="true">${Object.entries(c.practiceTypes).map(([k,n])=>`<i class="p-${k}" style="width:${100*n/c.active}%"></i>`).join("")}</div></div>
   ${c.practiceExamples.map(v=>`<article class="p-${v.practice}">
    <div><span>${exercises[v.practice]} <b>${nf(c.practiceTypes[v.practice])}</b></span>
    <small>${v.guided?f("نشانهٔ آموزش · ","Teaching cue · "):""}<bdi>${esc(v.practiceCue)}</bdi></small></div>
    ${external(v.id,v.title)}</article>`).join("")}
   <small>${f("هر ردیف یک نمونه از همان نوع تمرین است. تمرین می‌تواند بخشی از یک درس باشد. محتوای ویدیو بررسی نشده.","One example per type. A lesson can include an exercise. Only titles were assessed.")}</small>
  </section>`:"";
  const feedback=`<details class="dxFeedback" ${manual?"open":""}>
   <summary>${icon("sliders",16)}${f("اصلاح دسته‌بندی","Change classification")}</summary>
   <div>${select("dxDecision",f("نظر من دربارهٔ کانال","My classification"),decision,manual&&decision[c.feedback]?c.feedback:"auto")}
    ${button("dxSave",f("ذخیرهٔ محلی","Save locally"))}
    ${manual?button("dxUndo",f("بازگشت به خودکار","Reset")):""}</div>
   <small>${f("برای همین کانال در این پروفایل باقی می‌ماند. اثر بر اولویت از ۱۰۰ امتیاز، مستقیم ۸+، مرجع ۴+، بررسی ۸− است. مورد کنارگذاشته‌شده از فهرست اصلی خارج می‌شود.","For this channel in this profile. Direct +8, reference +4, review −8, dismissed hidden from the main list.")}</small>
  </details>`;
  const rationale=`<div class="dxWhy ${qualified?"pass":""}">
      ${icon(qualified?"tick":"info",18)}<div><strong>${manual?f("انتخاب شما","Your decision")+" · "+groups[c.feedback]:f("دلیل دسته‌بندی","Why this classification")}</strong>
      <p>${manual?f("تشخیص خودکار","Automatic")+" · "+groups[c.autoGroup]+" · ":""}${esc(explain(c))}</p>
      ${manual?`<small>${c.feedback!==c.group?f("تا ثبت شواهد تازه، اصلاح دستی معلق است.","Manual decision paused pending fresh evidence."):f("تغییر اولویت","Priority adjustment")+" "+(c.adjustment>0?"+":"")+nf(c.adjustment)}</small>`:""}</div></div>`;
  $("#rdDetail").innerHTML=`<button class="rdBack" id="rdBack">${icon("next",16)}${labels.peers}</button>
   <div class="rdHeading"><div><h2>${external(c.id,c.name,true)}</h2><small>${[...c.sources.map(x=>sources[x]),c.lang==="fa"?f("عنوان‌های فارسی","Persian titles"):c.lang?f("عنوان‌های غیرفارسی","Non-Persian titles"):f("زبان نامشخص","Language unknown")].join(" · ")}</small></div>${pill(c.group,groups[c.group])}</div>
   ${c.active?`<div class="rdPeerStats">
     ${scoreRow(f("مرتبط در نمونه","Matched"),nf(c.matches)+" / "+nf(c.active))}
     ${scoreRow(f("آموزشی و مرتبط","Relevant lessons"),nf(c.teaching))}
     ${scoreRow(f("اولویت پایش","Priority"),c.score==null?"—":nf(c.score)+" / "+nf(100))}</div>`:""}
   ${act("ixOpen","channel",f("مشاهدهٔ پرونده و مقایسه","Full profile and comparison"),"ixPrimary")}
   ${rationale}
   ${pulseDetail(c)}
   ${sourceEvidence(c)}
   ${evidence}
   ${colors.length?`<section class="dxMix"><div class="rdHeading"><strong>${f("ترکیب محتوا","Content mix")}</strong><small>${count(c.active,"ویدیو در نمونهٔ ۹۰ روزه","videos sampled in 90 days")}</small></div>
    <div class="dxRibbon" aria-hidden="true">${colors.map(([k,n])=>`<i class="dx-${k}" style="flex:${n}"></i>`).join("")}</div>
    <div class="dxKey">${colors.map(([k,n])=>`<span class="dx-${k}">${genres[k]} <b>${nf(n)}</b></span>`).join("")}</div></section>`:""}
   ${c.active?`<details class="dxExplain"><summary>${f("چرا این امتیاز؟","Why this score?")}</summary>${priorityCard(c)}
     ${c.practiceCount?note(f("برای منبع تمرین، دست‌کم دو عنوان تمرینی متفاوت، سهم ۳۵٪ از نمونه و یک تمرین در ۳۰ روز اخیر لازم است. اگر شواهد کافی برای آموزش باشد، دستهٔ آموزشی اولویت دارد.","A practice source needs two distinct exercise titles, at least 35% of the sample and one exercise in 30 days. Sufficient teaching evidence takes precedence.")):""}
     ${note(f("برای پیشنهاد خودکارِ رقیب یا مرجع، حداقل دو تطابق، دو نشانهٔ آموزشی با یک شاهد صریح، سهم ۳۵٪، شباهت ۳۰ و یک تطابق در ۳۰ روز لازم است. غلبهٔ قالب‌های دیگر مانع پیشنهاد است.","Requires two matches, two teaching cues with one explicit title, 35% relevance, 30 similarity and one match in 30 days. Other genres must not dominate."))}
     ${note(f("سهم مرتبط","Share")+" "+nf(c.share)+"% · "+f("شباهت","Similarity")+" "+(c.similarity==null?"—":nf(c.similarity))+" · "+f("شواهد صریح آموزشی","Explicit lessons")+" "+nf(c.explicit)+" · "+f("هم‌زبانی","Same language")+" "+(c.same?f("بله","Yes"):f("خیر","No")))}</details>`:""}
   ${feedback}
   <div class="dxFooter">${c.newest?`<small>${f("آخرین انتشار مرتبط","Last relevant upload")} · ${esc(stamp(c.newest))}</small>`:""}
   ${qualified?(board.available?act("rdFollow","plus",c.group==="practice"?f("افزودن به پایش غیرمستقیم","Watch as indirect"):f("افزودن به پایش","Add to watchlist"),"primary"):note(f("فهرست ۲۴ کاناله پر است.","All 24 slots are full."))):""}</div>
   ${extraExamples.length?`<div class="rdSectionTitle">${title("play",f("نمونه و دلیل تشخیص","Examples and evidence"))}</div>`:""}
   ${extraExamples.map(v=>`<article class="rdClip dxExample"><div>${external(v.id,v.title)}<small>${esc(stamp(v.published))}${v.views==null?"":" · "+count(v.views,"بازدید","views")}${v.extra?" · "+f("خارج از امتیاز فعالیت","Outside activity score"):""}</small></div>
   <span class="dx-${v.kind}">${genres[v.kind]}${v.cue?`<small><bdi>${esc(v.cue)}</bdi></small>`:v.indirect?`<small>${f("نشانهٔ کمکی","Indirect cue")}</small>`:""}</span></article>`).join("")}`;
  on("ixOpen",()=>{st.dossier={id:c.id,view:"profiles",scope:"all",group:"all",order:"power",query:"",tab:"summary"};go("intel");$("#ixDetail").scrollIntoView({block:"start"})});
  const save=choice=>request("radar_feedback",{peer:c.id,choice},()=>{
    st.pool="edited";if(choice==="auto")st.pool="all";
    st.genre=st.peerLang="all";st.name="";st.peer=c.id;paint();
    $("#rdDetail").scrollIntoView({block:"nearest"});
    toast(f("دسته‌بندی محلی به‌روز شد.","Local decision updated."))
  });
  on("dxSave",()=>save(val("dxDecision")));
  on("dxUndo",()=>save("auto"));
  on("rdFollow",()=>request("radar_follow",{peer:c.id},async()=>{await nav.list();toast(f("کانال به فهرست محلی اضافه شد.","Added to the local watchlist."))}));
  back()
 }
 function alerts(){
  if(!board.fresh){$("#rdPanel").innerHTML=stale();on("rdFindFirst",()=>go("peers"));return}
  const kinds=f({topic:"رشد انتشار موضوع",velocity:"افزایش سرعت بازدید",breakout:"جهش تأییدشدهٔ قالب"},
                {topic:"Topic momentum",velocity:"View acceleration",breakout:"Format-checked breakout"});
  $("#rdPanel").innerHTML=`<section class="rdCard rdAlerts">
   <div class="rdHeading">${title("pulse",labels.alerts)}${pill("new",count(board.unreviewed,"خوانده‌نشده","unread"))}</div>
   ${note(f("افزایش سرعت به سه مشاهده و دو فاصلهٔ زمانی مشابه نیاز دارد. هشدار جهش ۴۸ ساعت اول فقط برای قالب‌های تأییدشده نمایش داده می‌شود.","Acceleration requires three observations over comparable intervals. Early breakouts require verified formats within 48 hours."))}
   ${board.alerts.map((a,i)=>{
    const description=a.kind==="topic"?f(nf(a.current)+" انتشار در "+nf(a.channels)+" کانال، دورهٔ قبل "+nf(a.previous),uiLocale.format("@1 uploads on @2 channels, previously @3",nf(a.current),nf(a.channels),nf(a.previous))):
     a.kind==="velocity"?f("از "+nf(a.speed.previous)+" به "+nf(a.speed.current)+" بازدید در ساعت طی "+nf(a.speed.hours)+" ساعت",uiLocale.format("From @1 to @2 views/h in @3 h",nf(a.speed.previous),nf(a.speed.current),nf(a.speed.hours))):
     nf(a.multiple)+"× "+f("میانه از "+nf(a.peers)+" ویدیو",uiLocale.format("median of @1 videos",nf(a.peers)));
    return `<article class="rdAlert ${a.read?"read":""}"><div>${pill("rising",kinds[a.kind])}<h3><bdi>${esc(a.title)}</bdi></h3><p>${a.channel?`<bdi>${esc(a.channel)}</bdi> · `:""}${esc(description)}</p></div>
     <div class="rdActions">${button("rdEvidence"+i,f("مشاهدهٔ شواهد","View evidence"))}${act("rdRead"+i,a.read?"history":"tick",a.read?f("خوانده‌نشده","Mark unread"):f("خواندم","Mark read"))}</div></article>`
   }).join("")||empty(f("در این بازه هشداری با شواهد کافی نداریم.","No alerts met the evidence requirements for this period."))}
  </section>`;
  board.alerts.forEach((a,i)=>{
   on("rdRead"+i,()=>request("radar_mark",{mark:"read",item:a.id,enabled:!a.read}));
   on("rdEvidence"+i,()=>{
    if(a.topic){st.topic=a.topic;st.focus="all";st.find="";go("topics");$("#rdDetail").scrollIntoView({block:"start"})}
    else nav.velocity(a.video)
   })
  })
 }
 panel.innerHTML=`<div class="rdLoading" role="status">${f("در حال محاسبه از داده‌های محلی…","Analyzing saved observations…")}</div>`;
 const audit=st.audit;delete st.audit;
 await request("radar",["activity","stability"].includes(audit)?{[audit]:true}:{});
 if(audit&&alive()&&board?.[audit]){
  $("#rsClose")?.focus({preventScroll:true});$("#rsPanel")?.scrollIntoView({block:"start"})
 }
 if(st.fromProduction&&alive()){
  delete st.fromProduction;
  const target=$("#rdDetail")||$("#rdCoverage");
  if(target){target.setAttribute("tabindex","-1");target.focus({preventScroll:true});target.scrollIntoView({block:"start"})}
 }
}
