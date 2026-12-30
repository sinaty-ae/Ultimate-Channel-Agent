"use strict";
// Main desktop window only. Credentials and remote calls never go directly to a provider here.
window.aiHub=(()=>{
 let settings={providers:[],routes:{},cases:{}},local=[],active;
 const t=(fa,en)=>f(fa,en), e=v=>esc(v);
 const cloud=m=>typeof m==="string"&&m.startsWith("@");
 const options=()=>settings.providers.filter(p=>p.configured).map(p=>"@"+p.id);
 const brands={openai:"OpenAI",anthropic:"Anthropic",gemini:"Google",local:"Qwen"};
 const mark=id=>'<span aria-hidden="true" class="ahMark '+id+'">'+icon(({local:"database",openai:"spark",anthropic:"pen",gemini:"compass"})[id]||"database",22)+'</span>';
 const localLabel=m=>m.replace(/^qwen([\d.]+)-local:(\d+)b$/i,"Qwen $1 · $2B");
 const modelLabel=(p,m=p.model)=>p.id==="local"?localLabel(m):p.models[m]||m;
 const label=m=>{
  const p=settings.providers.find(v=>"@"+v.id===m);
  return p?modelLabel(p):m
 };
 const preferred=task=>{
  const m=settings.routes[task];
  const choice=(!m||m==="auto")?settings.routes.default:m;
  return choice==="local"?local[0]||null:options().includes(choice)?choice:null
 };
 async function refresh(withLocal=false){
  const next=await call("ai_catalog");
  settings=next;
  if(withLocal||Object.values(next.routes).includes("local"))local=await call("welcome_models").then(r=>r.names).catch(()=>[]);
  return settings
 }
 const errorText=(err,tr=t)=>{
  const errors={
   AI_KEY:["کلید و سرویس انتخابی رو بررسی کن. کلید ذخیره‌شده فقط برای همین حساب ویندوز قابل استفاده است.","Check the key, provider and Windows account."],
   AI_AUTH:["سرویس دسترسی رو نپذیرفت. کلید و مجوز مدل رو بررسی کن.","Access denied. Check the key and model access."],
   AI_MODEL:["شناسه یا دسترسی مدل رو بررسی کن.","Check the model ID and availability."],
   AI_LIMIT:["سقف مصرف، اعتبار یا ظرفیت سرویس رو بررسی کن.","Check quota, balance or provider capacity."],
   AI_RATE:["نرخ هر یک میلیون توکن رو بررسی کن.","Check the rates per million tokens."],
   AI_REQUEST:["سرویس درخواست رو نپذیرفت. تنظیمات مدل رو بررسی کن.","Provider rejected the request. Check model settings."],
   AI_NETWORK:["ارتباط با سرویس برقرار نشد یا پاسخ دیر رسید.","Connection failed or timed out."],
   AI_SERVICE:["سرویس فعلاً پاسخ نداد. کمی بعد همین مدل رو دوباره امتحان کن.","Provider unavailable. Retry this model later."],
   "پاسخ مدل کامل نبود. / Incomplete model response.":["متن یا سه نمای مجزا کامل نبود. دوباره فقط همین مدل رو امتحان کن.","Incomplete script or three distinct shots missing. Retry this model."],
   "مدل در حال پردازش است. / Local model busy":["مدل محلی مشغوله. بعد از پایان پردازش دوباره امتحان کن.","Local model busy. Retry when the current request finishes."],
   "مدل محلی آماده نیست. ابزارهای آفلاین همچنان کار می‌کنند. / Local model unavailable. Offline tools still work.":["مدل محلی در دسترس نیست. Ollama و مدل نصب‌شده رو بررسی کن.","Local model unavailable. Check Ollama and the installed model."],
   AI_EXPIRED:["درخواست تغییر کرده یا مهلت تأیید گذشته. دوباره بررسی کن.","Request changed or confirmation expired. Review again."],
   AI_INCOMPLETE:["سرویس پاسخ کامل و قابل استفاده نداد.","The service did not return usable text."],
   "Check unsupported figures in generated draft":["مدل عدد یا پیوندی خارج از نکته‌های تأییدشده نوشته. نکته‌ها رو بررسی کن.","The draft included unsupported figures or links. Check the source notes."],
   "Check local model sentence formatting":["مدل جمله‌های سناریو رو در خط‌های جدا ننوشته. نکته‌ها حفظ شدن.","Invalid script format. Your source notes are intact."],
   "پیش‌نویس حاوی عدد یا ارجاع تأییدنشده بود. دوباره تلاش کن.":["عدد یا ارجاع نامعتبر بود. پاسخ نمایش داده نشد.","Draft withheld due to an unverified number or reference."],
   "Unverified number or reference in draft. Try again.":["عدد یا ارجاع نامعتبر بود. پاسخ نمایش داده نشد.","Draft withheld due to an unverified number or reference."],
   AI_STORAGE:["ذخیره‌سازی محلی ممکن نشد. حساب ویندوز و پوشهٔ خصوصی رو بررسی کن.","Local storage unavailable. Check your Windows account and private folder."],
   AI_CANCEL:["ارسال لغو شد.","Sending cancelled."],
   AI_SIZE:["ورودی طولانی است. متن کوتاه‌تری انتخاب کن.","Input too large. Shorten it and retry."],
   UNSOURCED_QUANTITY:["پاسخ شامل مقدار تأییدنشده بود.","The draft included an unsupported quantity."]
  };
  return tr(...(errors[err.message]||["درخواست کامل نشد. مدل و ورودی رو بررسی کن.","Request could not be completed. Check the model and inputs."]))
 };
 function confirmSend(reviews,tr=t){
  return new Promise(resolve=>{
   const d=document.createElement("dialog");d.className="ahDialog ahReview";
   d.dir=tr("rtl","ltr");d.setAttribute("aria-labelledby","ahReviewTitle");
   d.innerHTML=`<h2 id="ahReviewTitle">${tr("بازبینی قبل از ارسال","Review before sending")}</h2>
   <p>${tr("فقط متن زیر به سرویس مشخص‌شده می‌ره. ممکنه هزینه داشته باشه. اگر متن خصوصی یا نامناسبه، انصراف بده.","Only the text below will go to the listed provider. Charges may apply. Cancel if it includes anything private.")}</p>
   <div class="ahPayload">${reviews.map(v=>`<section><bdi>${e(v.model)} · ${e(v.host)}</bdi>
    <pre dir="auto">${e(v.input)}</pre><details><summary>${tr("دستور کامل مدل","Full model instructions")}</summary><pre dir="auto">${e(v.instructions)}</pre></details></section>`).join("")}</div>
   <footer><button autofocus data-cancel>${tr("انصراف","Cancel")}</button><button class="ahPrimary" data-send>${tr("ارسال","Send")} · ${reviews.length} ${tr("درخواست","request(s)")}</button></footer>`;
   document.body.append(d);
   d.querySelector("[data-cancel]").onclick=()=>d.close("cancel");
   d.querySelector("[data-send]").onclick=()=>d.close("send");
   d.onclose=()=>{d.remove();resolve(d.returnValue==="send")};
   d.showModal()
  })
 }
 async function request(action,fields,owner=slug,tr=t,stillCurrent=()=>true){
  if(!cloud(fields.model))return call(action,fields,owner);
  const review=await call(action,fields,owner);
  if(!review.ai_review)return review;
  if(!stillCurrent()||!await confirmSend([review.ai_review],tr)||!stillCurrent())throw Error("AI_CANCEL");
  return call(action,{...fields,ai_ticket:review.ai_review.ticket},owner)
 }
 const select=(id,caption,choices,current)=>`<label>${caption}<select id="${id}">${Object.entries(choices).map(([v,s])=>`<option value="${e(v)}" ${current===v?"selected":""}>${e(s)}</option>`).join("")}</select></label>`;
 const btn=(k,s,main=false,disabled=false)=>`<button type="button" class="${main?"ahPrimary":""}" data-ah="${e(k)}" ${disabled?"disabled":""}>${e(s)}</button>`;
 function open(locale=lang,fromRail=false){
  if(active?.open)return;
  const tr=uiLocale.pair;
  let page="models",edit="",pending=false,caseKey="product",routesSaved=false;
  const results={},tested=new Set(),d=document.createElement("dialog");active=d;
  const q=s=>d.querySelector(s),field=id=>q("#"+id).value.trim();
  const tabs={models:tr("اتصال مدل‌ها","Connections"),routing:tr("انتخاب مدل","Routing"),compare:tr("مقایسهٔ خروجی","Compare"),usage:tr("مصرف و هزینه","Usage")};
  uiLocale.apply(d);d.className="ahDialog";d.id="aiHub";d.setAttribute("aria-labelledby","ahTitle");
  d.innerHTML=`<header><div><h2 id="ahTitle">${icon("spark",22)} ${tr("مرکز هوش مصنوعی","AI Hub")}</h2><p>${tr("تنظیمات این دستگاه برای همهٔ کانال‌ها","Device settings for all channels")}</p></div>${btn("close",tr("بستن","Close"))}</header>
  <nav aria-label="AI Hub"></nav><div id="ahStatus" role="status" tabindex="-1"></div><div class="ahContent"></div>`;
  document.body.append(d);d.showModal();
  const status=(s="",err=false)=>{q("#ahStatus").textContent=s;q("#ahStatus").classList.toggle("ahError",err)};
  const row=p=>{
   const form=edit===p.id;
   const preset=p.models[p.model]?p.model:"custom";
   const state=tested.has(p.id)?tr("اتصال تأیید شد","Test passed"):p.configured?tr("کلید تنظیم شده","Key set"):tr("بدون کلید","No key");
   return `<section class="ahCard"><div class="ahRow">${mark(p.id)}
    <div><h3><bdi>${brands[p.id]}</bdi></h3><small><bdi>${e(modelLabel(p))}</bdi></small></div>
    <span class="ahState ${p.configured?"ok":""}">${state}</span>
    ${btn("edit-"+p.id,form?tr("بازگشت","Back"):p.configured?tr("تنظیمات","Settings"):tr("اتصال","Connect"))}</div>
    ${form?`<div class="ahForm">
     <p>${tr("کلید API رو از","Get your API key from")} <bdi>${({openai:"OpenAI Platform",anthropic:"Claude Console",gemini:"Google AI Studio"})[p.id]}</bdi> ${tr("بگیر. با رمز حساب چت وارد نشو. ویندوز کلید رو رمزگذاری می‌کنه. مقصد ارسال پس از تأییدت","and keep your chat password private. Windows encrypts the key. After approval, your request goes to")} <bdi>${p.host}</bdi></p>
     <div class="ahPair"><label>${tr("کلید API","API key")}<input type="password" dir="ltr" id="ahKey" autocomplete="new-password" maxlength="1024" spellcheck="false" placeholder="${p.configured?tr("خالی یعنی بدون تغییر","Leave blank to keep"):tr("کلید شخصی","Your key")}"></label>
     ${select("ahPreset",tr("مدل","Model"),{...p.models,custom:tr("شناسهٔ دلخواه","Custom model ID")},preset)}</div>
     <label id="ahCustom" ${preset==="custom"?"":"hidden"}>${tr("شناسهٔ مدل","Model ID")}<input dir="ltr" id="ahModel" maxlength="101" value="${e(p.model)}" spellcheck="false"></label>
     <small id="ahHint">${tr("دسترسی و هزینه به مدل و حساب API بستگی داره.","Access and cost depend on your API account and model.")} <bdi>${e(p.model)}</bdi></small>
     ${p.env?`<label class="ahCheck"><input type="checkbox" id="ahEnv" ${p.source==="environment"?"checked":""}>${tr("استفاده از متغیر محیطی","Use environment variable")} <bdi>${p.variable}</bdi></label>`:""}
     <details><summary>${tr("نرخ دلاری به ازای یک میلیون توکن · اختیاری","USD per million tokens · optional")}</summary>
      <div class="ahPair">${p.rates.map((v,i)=>`<label>${i?tr("خروجی","Output"):tr("ورودی","Input")}<input dir="ltr" id="ahRate${i}" value="${v??""}" type="number" step="any" min="0"></label>`).join("")}</div></details>
     <footer>${btn("save",tr("ذخیرهٔ تنظیمات","Save settings"),true)}
      ${p.configured?btn("probe",tr("تست اتصال ذخیره‌شده","Test saved connection"))+btn("remove",tr("حذف اتصال","Remove connection")):""}</footer>
    </div>`:""}</section>`
  };
  function connections(){
   return `<section class="ahCard ahLocal"><div class="ahRow">${mark(local.some(m=>/qwen/i.test(m))?"local":"device")}<div><h3>${tr("مدل روی دستگاه","On this device")}</h3>
    <small title="${e(local.join(" · "))}">${local.length?local.map(m=>`<bdi>${e(localLabel(m))}</bdi>`).join(" · "):tr("Ollama و مدل نصب‌شده رو بررسی کن.","Check Ollama and the installed model.")}</small></div>
    <span class="ahState ${local.length?"ok":""}">${local.length?tr("محلی","Local"):tr("یافت نشد","Not found")}</span>${fromRail?btn("operations",tr("پردازش محلی","Local processing")):""}${btn("reload",tr("بررسی دوباره","Recheck"))}</div></section>`+
    `<p>${tr("اتصال ابری اختیاریه. قبل از هر ارسال می‌تونی متن و مقصدش رو بررسی کنی.","Cloud connections are optional. Review the content and destination before every send.")}</p>`+settings.providers.map(row).join("")
  }
  function routing(){
   const names={default:tr("مدل پیش‌فرض","Default model"),guide:tr("شروع گام‌به‌گام","Guided start"),craft:tr("سناریونویسی","Scripts"),ask:tr("پرسش و تحلیل گزارش","Report Q&A"),comments:tr("پیش‌نویس پاسخ به نظر","Comment replies")};
   const available=Object.fromEntries(options().map(k=>[k,label(k)]));
   return `<p>${tr("تنظیم اولیه، Qwen رو در راهنمای شروع در اولویت می‌ذاره. در دستیار می‌تونی مدل رو دستی انتخاب کنی.","The original setup prioritizes Qwen in the guide. Assistant tools start with manual selection.")}</p>
    <section class="ahCard ahGrid">${Object.entries(names).map(([k,name])=>select("ah-"+k,name,{
      auto:k==="default"?tr("تنظیم اولیه","Original setup"):tr("پیش‌فرض","Use default"),
      local:local.length?localLabel(local[0]):tr("فقط محلی","Local only"),...available},settings.routes[k]||"auto")).join("")}</section>
    <footer>${btn("routes",tr("ذخیرهٔ انتخاب‌ها","Save choices"),true)}</footer>`
  }
  function usage(){
   return `<p>${tr("مصرف پاسخ‌های ابری این دستگاه از زمان فعال‌سازی، برای همهٔ کانال‌ها. هزینه با نرخ‌هایی که در تنظیمات وارد کردی برآورد می‌شه. صورت‌حساب واقعی ممکنه متفاوت باشه.","Cloud responses on this device across channels. Estimates use the rates you enter in connection settings. Your invoice may differ.")}</p>`+
   settings.providers.map(p=>{
    const u=p.usage;
    return `<section class="ahCard"><h3>${p.name}</h3><div class="ahGrid">${[[tr("پاسخ","Responses"),u.requests||0],[tr("توکن ورودی","Input tokens"),u.input||0],[tr("توکن خروجی","Output tokens"),u.output||0],[tr("برآورد دلاری","Est. USD"),u.requests>u.unpriced?u.usd.toFixed(5):"—"]].map(([k,v])=>`<div><small>${k}</small><b dir="ltr">${v}</b></div>`).join("")}</div>
     ${u.unpriced?`<small>${u.unpriced} ${tr("پاسخ بدون برآورد هزینه","responses without a cost estimate")}</small>`:""}</section>`
   }).join("")
  }
  function candidates(){
   const qwen=local.find(m=>/qwen/i.test(m));
   return [{id:"local",name:"Qwen",model:qwen||"",configured:!!qwen},...settings.providers]
  }
  function comparison(){
   const c=settings.cases[caseKey];
   return select("ahCase",tr("موضوع ثابت آزمون","Shared test brief"),Object.fromEntries(Object.entries(settings.cases).map(([k,v])=>[k,v.topic])),caseKey)+
    `<p>${tr("این آزمون فقط از مثال‌های عمومی استفاده می‌کنه. برای هر مدل انتخابی یک درخواست جدا انجام می‌شه.","Only these public examples are used. One request per selected model.")}</p>
    <details><summary>${tr("نمایش ورودی یکسان","See shared inputs")}</summary><pre dir="auto">${e(JSON.stringify(c,null,2))}</pre></details>
    <div class="ahChecks">${candidates().map(p=>`<label class="ahCheck"><input data-pid="${p.id}" type="checkbox" ${p.configured?(!results[caseKey]?.[p.id]?.draft?"checked":""):"disabled"}>${p.name}</label>`).join("")}</div>
    <footer>${btn("run",tr("اجرای مقایسه","Run comparison"),true,!candidates().some(p=>p.configured))}</footer>
    <p>${tr("نتیجه‌ها تا بستن پنجره می‌مونن. ارتباط با موضوع، دقت، لحن، نماها و پایان رو کنار هم بررسی کن.","Results stay until you close this window. Compare relevance, accuracy, tone, shots and the ending.")}</p>
    <div class="ahGrid">${candidates().map(p=>{
     const r=results[caseKey]?.[p.id],v=r?.draft;
     return `<section class="ahCard"><div class="ahRow">${mark(p.id)}<div><h3>${p.name}</h3><small><bdi>${e(modelLabel(p,r?.ai_receipt?.model||r?.model||p.model))}</bdi></small></div></div>
      ${v?`<p>${r.seconds} ${tr("ثانیه","s")} · ${r.words} ${tr("کلمه","words")} · ${r.closing?tr("پایان مطابق درخواست","Closing matches"):tr("پایان متفاوت","Closing differs")}</p>
       <b dir="auto">${e(v.title)}</b>${[v.hook,v.body,v.ending].map((s,i)=>`<p dir="auto">${e(s)}</p><small dir="auto">${e(v.shots[i])}</small>`).join("")}`:
       `<p>${e(r?.error||(!p.configured?tr("نیاز به اتصال","Not connected"):tr("هنوز اجرا نشده","Not run")))}</p>`}</section>`
    }).join("")}</div>`
  }
  function render(){
   q("nav").innerHTML=Object.entries(tabs).map(([k,s])=>`<button class="ahTab" data-ah="tab-${k}" aria-pressed="${k===page}">${s}</button>`).join("");
   q(".ahContent").innerHTML=({models:connections,routing,compare:comparison,usage})[page]();
   if(edit)q("#ahModel")?.closest("section")?.scrollIntoView({block:"nearest"})
  }
  async function benchmark(){
   const selected=[...d.querySelectorAll("[data-pid]:checked")].map(x=>x.dataset.pid);
   if(!selected.length)return status(tr("یک مدل انتخاب کن.","Select a model."),true);
   const responses=results[caseKey]??={};
   const queue=[];
   for(const p of candidates().filter(p=>selected.includes(p.id)&&p.configured)){
    const fields={case:caseKey,model:p.id==="local"?p.model:"@"+p.id};
    try{
     const review=p.id==="local"?null:(await call("ai_sample",fields)).ai_review;
     if(p.id!=="local"&&!review)throw Error();
     queue.push({p,fields,review})
    }catch(err){responses[p.id]={error:errorText(err,tr)}}
   }
   const reviews=queue.map(r=>r.review).filter(Boolean);
   if(reviews.length&&!await confirmSend(reviews,tr))return status(tr("ارسال لغو شد.","Cancelled."));
   for(const {p,fields,review} of queue.sort((a,b)=>Number(!a.review)-Number(!b.review))){
    status(tr("در حال تولید متن با ","Writing with ")+p.name+" …");
    try{
     const r=await call("ai_sample",{...fields,ai_ticket:review?.ticket});
     if(!r.draft)throw Error();
     responses[p.id]=r
    }catch(err){responses[p.id]={error:errorText(err,tr)}}
    render()
   }
   render();
   const failed=selected.filter(id=>!responses[id]?.draft).length;
   for(const box of d.querySelectorAll("[data-pid]"))box.checked=selected.includes(box.dataset.pid)&&!responses[box.dataset.pid]?.draft;
   status(failed?tr(`از ${selected.length} درخواست، ${failed} مورد بی‌نتیجه موند. فقط همون مدل‌ها برای تلاش دوباره انتخاب شدن.`,
      uiLocale.format("@1 of @2 requests failed. Only unsuccessful models are selected for retry.",failed,selected.length)):
      tr("آزمون تمام شد. فقط خروجی‌های دریافت‌شده نمایش داده می‌شن.","Test finished. Only returned drafts are shown."),!!failed)
  }
  async function handle(key){
   if(key==="close"){d.close();return}
   if(key==="operations"){d.close("operations");return}
   if(key.startsWith("tab-")){edit="";page=key.slice(4);if(page==="usage")await refresh()}
   if(key.startsWith("edit-"))edit=edit===key.slice(5)?"":key.slice(5);
   if(key==="reload")await refresh(true);
   if(key==="save"){
    if(!q("#ahRate0").checkValidity()||!q("#ahRate1").checkValidity())throw Error("AI_RATE");
    const rate=id=>field(id)===""?null:Number(field(id));
    const input=q("#ahKey"),env=!!q("#ahEnv")?.checked;
    if(env&&input.value)throw Error("AI_KEY");
    const save=call("ai_configure",{provider:edit,key:input.value.trim(),model:field("ahModel"),environment:env,
       inputRate:rate("ahRate0"),outputRate:rate("ahRate1")});
    input.value="";
    settings=await save;
    for(const rows of Object.values(results))delete rows[edit];
    tested.delete(edit);
    status(tr("ذخیره شد. برای بررسی کلید، تست اتصال رو بزن.","Saved. Test the saved connection to verify it."))
   }
   if(key==="remove"){
    if(!confirm(tr("اتصال ذخیره‌شده روی این دستگاه حذف بشه؟","Remove this device’s saved connection?")))return;
    settings=await call("ai_configure",{provider:edit,remove:true});
    for(const rows of Object.values(results))delete rows[edit];
    tested.delete(edit);edit=""
   }
   if(key==="routes"){
    const routes=Object.fromEntries(["default","guide","craft","ask","comments"].map(k=>[k,field("ah-"+k)]));
    settings=await call("ai_routes",{routes});
    routesSaved=true;
    status(tr("انتخاب‌ها ذخیره شدن.","Choices saved."))
   }
   if(key==="probe"){
    const saved=settings.providers.find(p=>p.id===edit);
    if(field("ahKey")||field("ahModel")!==saved.model||!!q("#ahEnv")?.checked!==(saved.source==="environment")||
       saved.rates.some((n,i)=>String(n??"")!==field("ahRate"+i))){
     return status(tr("اول تغییرات رو ذخیره کن و بعد اتصال رو تست کن.","Save changes before testing."),true)
    }
    tested.delete(edit);render();
    const r=await request("ai_probe",{model:"@"+edit},slug,tr);
    if(r.ok)tested.add(edit);
    status(tr("مدل به پیام آزمایشی پاسخ داد.","The model answered the test prompt."))
   }
   if(key==="run")return benchmark();
   render()
  }
  async function run(key){
   if(pending)return;
   pending=true;
   status("");
   q(".ahContent").inert=true; q("nav").inert=true;
   try{
    if(key==="init"){status(tr("بررسی تنظیمات محلی…","Checking local settings…"));await refresh(true);status();render()}
    else {if(["probe","run","reload"].includes(key))status(tr("در حال بررسی…","Working…"));await handle(key)}
   }catch(err){status(errorText(err,tr),true);q("#ahStatus").focus()}
   finally{
    pending=false;
    if(d.open){
     q(".ahContent").inert=false;q("nav").inert=false;
     if(key.startsWith("tab-"))q('nav [aria-pressed=true]').focus({preventScroll:true});
     if(key.startsWith("edit-"))(q("#ahKey")||q('[data-ah="'+key+'"]'))?.focus({preventScroll:true})
    }
   }
  }
  d.onclick=ev=>{const b=ev.target.closest("[data-ah]");if(b&&!b.disabled)run(b.dataset.ah)};
  d.onchange=ev=>{
   if(ev.target.id==="ahCase"){caseKey=ev.target.value;status();render()}
   if(ev.target.id==="ahPreset"){
    const choice=ev.target.value,custom=choice==="custom";
    q("#ahCustom").hidden=!custom;
    q("#ahModel").value=custom?"":choice;
    q("#ahHint bdi").textContent=custom?"":choice;
    if(custom)q("#ahModel").focus();
    status(field("ahRate0")||field("ahRate1")?tr("نرخ‌های ورودی و خروجی رو برای مدل جدید بررسی کن.","Check both rates for the new model."):"")
   }
  };
  d.oninput=ev=>{if(ev.target.id==="ahModel")q("#ahHint bdi").textContent=""};
  d.oncancel=ev=>{if(pending)ev.preventDefault()};
  const closed=new Promise(resolve=>{d.onclose=()=>{
   d.replaceChildren();d.remove();resolve(routesSaved);
   if(fromRail&&d.returnValue==="operations")window.channelAssistant.open("operations")
  }});
  run("init");
  return closed
 }
 return {open,refresh,cloud,options,label,preferred,request,errorText}
})();
