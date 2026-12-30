"use strict";
// Main workspace only. Until the user imports, connects or saves, all form state is in this dialog.
window.firstDraft=(()=>{
 function mount(){
  const slot=document.querySelector(".shHeading")||document.querySelector(".mainDesk>div");
  if(!slot||document.getElementById("startGuide"))return;
  const launch=document.createElement("button");
  launch.id="startGuide";launch.type="button";launch.setAttribute("aria-haspopup","dialog");
  launch.innerHTML=icon("compass",17)+f("شروع گام‌به‌گام","Guided start");
  launch.onclick=()=>open(lang);
  const heading=slot.querySelector("h1");
  if(heading){
   const group=document.createElement("div");
   group.className="fdEntry";heading.before(group);group.append(heading,launch)
  }else slot.append(launch)
 }
 function start(list,unavailable){
  const fresh=!location.hash&&!unavailable.length&&list.length===1&&list[0].slug==="demo";
  if(fresh||location.hash==="#welcome")open(uiLocale.base)
 }
 function open(locale){
  if(document.getElementById("firstDraft"))return;
  const dialog=document.createElement("dialog");
  dialog.id="firstDraft";dialog.setAttribute("aria-labelledby","fdTitle");
  document.body.append(dialog);
  const t=uiLocale.pair;
  const qs=s=>dialog.querySelector(s),n=x=>Number(x).toLocaleString(uiLocale.numberLocale);
  const art=k=>'<div class="fdArt">'+window.firstDraftArt(k,"fd"+k)+'</div>';
  const badge=l=>`<span class="fdBadge">${esc(l)}</span>`;
  const tip=(s,k="shield")=>`<p class="fdTip">${icon(k,18)}<span>${esc(s)}</span></p>`;
  const head=(title,lead="",kicker="",ic="spark")=>`<div class="fdHead">${kicker?`<div class="fdKicker">${icon(ic,19)}${esc(kicker)}</div>`:""}<h1 id="fdTitle" tabindex="-1">${title}</h1>${lead?`<p>${esc(lead)}</p>`:""}</div>`;
  const btn=(key,text,cl="",ic="")=>`<button type="button" class="fdBtn ${cl}" data-do="${key}">${ic?icon(ic,19):""}${esc(text)}</button>`;
  const main=(key,text,ic="next")=>btn(key,text,"fdMain",ic);
  const ghost=(key,text,ic="")=>btn(key,text,"fdGhost",ic);
  const actions=(...a)=>`<div class="fdActions">${a.join("")}</div>`;
  const pair=(a,b)=>`<div class="fdPair"><div>${a}</div><div>${b}</div></div>`;
  const box=(content,cl="")=>`<section class="fdBox ${cl}">${content}</section>`;
  const tile=(key,ic,label,hint,cl="")=>`<button type="button" class="fdTile ${cl}" data-do="${key}"><span class="fdIcon">${icon(ic,25)}</span><span><b>${esc(label)}</b><small>${esc(hint)}</small></span>${icon("next",18)}</button>`;
  const input=(key,label,max,ph="",type="text")=>`<label class="fdField"><span>${esc(label)}</span><input type="${type}" id="fd-${key}" data-key="${key}" dir="auto" maxlength="${max}" placeholder="${esc(ph)}" value="${esc(form[key])}"></label>`;
  const pick=(key,label,options)=>`<label class="fdField"><span>${esc(label)}</span><select id="fd-${key}" data-key="${key}">${Object.entries(options).map(([v,s])=>`<option value="${esc(v)}" ${form[key]===v?"selected":""}>${esc(s)}</option>`).join("")}</select></label>`;
  const defaultSeeds={
   shoe:{topic:"کفش روزمره با رویهٔ توری، در دو رنگ سفید و مشکی",audience:"کسی که برای رفت‌وآمد روزانه کفش می‌خره",goal:"برای سایزهای موجود پیام بده",language:"fa",tone:"friendly"},
   media:{topic:"چطور تاریخ انتشار قبلی یک ویدیو رو پیدا کنیم؟",audience:"کسی که خبرها رو در شبکه‌های اجتماعی دنبال می‌کنه",goal:"قبل از بازنشر، منبع رو چک کن",language:"fa",tone:"clear"},
   city:{topic:"یک صبح کنار آب در استکهلم",audience:"سوئدی‌زبان‌های علاقه‌مند به زندگی شهری",goal:"Var i din stad brukar du stanna upp en stund?",language:"sv",tone:"story"}
  };
  const englishSeeds=structuredClone(defaultSeeds);
  {
   const seeds=englishSeeds;
   Object.assign(seeds.shoe,{topic:"An everyday mesh shoe in black and white",audience:"Daily commuters",goal:"Message me for available sizes.",language:"en"});
   Object.assign(seeds.media,{topic:"How to check when a reposted video first appeared",audience:"People who follow the news online",goal:"Check the source before sharing.",language:"en"})
  }
  let seeds=locale==="fa"?defaultSeeds:englishSeeds;
  const names=()=>({shoe:t("معرفی محصول","Product showcase"),media:t("آموزش","Teach a skill"),city:t("موضوع دلخواه","My own topic")});
  const langs=()=>({fa:"فارسی",en:"English",sv:"Svenska"});
  const zone=Intl.DateTimeFormat().resolvedOptions().timeZone||"UTC";
  const defaultName=()=>t("استودیوی من","My studio");
  const freshId=()=>"studio-"+crypto.randomUUID().replaceAll("-","");
  // null means no writer detected yet. Only an explicit template choice sets an empty string.
  const form={topic:"",audience:"",goal:"",purpose:"city",language:locale,tone:"friendly",model:null,
   name:defaultName(),start:"",end:"",title:"",dest:slug==="demo"?"new":slug};
  const sourceProfile=slug==="demo"?null:data.profile;
  let step="welcome",pending=false,dirty=false,edited=false,models=null,modelError=false,example=false;
  let discovery=null,draftBrief=null,draftShots=null;
  let fileRef=null,preview=null,workspace=null,windowKey="",report=null,configured=false,project="",linked=false;
  const history=[];
  function go(next,back=false){
   if(!back&&next!==step)history.push(step);
   step=next;draw();
   if(step==="brief"&&!models&&!discovery)void discover()
  }
  function reset(next){history.length=0;go(next,true)}
  function showError(msg){
   const el=qs("#fdError");el.textContent=uiLocale.message(msg);el.hidden=false;el.focus();el.scrollIntoView({block:"nearest"})
  }
  function leaveGuard(e){if(dirty||pending){e.preventDefault();e.returnValue=""}}
  window.addEventListener("beforeunload",leaveGuard);
  async function leave(openProject=false){
   if(dirty&&!confirm(t("متن ذخیره نشده. از راهنما خارج می‌شی؟","Leave the guide and discard this unsaved draft?")))return;
   if(workspace){
    if(!await load(false,{owner:workspace.slug,window:windowKey,home:true,resetChart:true}))return
   }
   if(location.hash==="#welcome"||!location.hash)window.history.replaceState(null,"","#overview");
   window.removeEventListener("beforeunload",leaveGuard);
   dialog.close();dialog.remove();
   if(openProject)await navigateDesk({i:11,tab:"board",task:"project",itemId:project});
   else document.getElementById("startGuide")?.focus({preventScroll:true})
  }
  function welcome(){
   const previewText=t("با یک شلوار جین، دو تا تیپ متفاوت رو ببین.","One pair of jeans, two different looks.");
   return pair(head(t("برای ویدیوی بعدی‌ات<br><em>چی بگی، چی نشون بدی؟</em>",t("ویدیوی بعدی‌ات","Your next video")+"<br><em>"+t("چی بگی، چی نشون بدی؟","What to say and show")+"</em>"),t("موضوعت رو بگو تا برای شروع، بدنه و پایان ویدیو، متن گوینده و پیشنهاد تصویر داشته باشی.","Start with a topic. Get a three-part script with narration and a shot for each scene."),t("دستیار تولید محتوا","Content assistant"))+
    actions(main("source",t("ساخت اولین پیش‌نویس","Create my first draft")),ghost("sample",t("دیدن یک نمونه","See an example"),"eye"))+
    tip(t("بدون ثبت‌نام، اتصال کانال یا کلید هوش مصنوعی","No sign-up, channel or API key required.")),
    `<button type="button" data-do="sample" class="fdShowcase"><span class="fdFloat">${icon("layers",18)}${t("نمونهٔ سناریوی کوتاه","Short script example")}</span>${art("shoe")}
    <span class="fdCaption">${badge(names().shoe)}<b>${t("کفش روزمره، سفید یا مشکی؟","Everyday sneakers, white or black?")}</b><small>${previewText}</small></span><span class="fdTrack">${[4,11,5].map((x,j)=>`<span>${markers()[j]} · ${n(x)} ${t("ثانیه","s")}</span>`).join("")}</span></button>`)
  }
  function source(){
   return pair(head(t("از کجا شروع کنیم؟","Where would you like to start?"),t("اگر کانال نداری یا هنوز ویدیویی منتشر نکردی، فقط موضوعت رو بگو. بعداً هم می‌تونی آمار اضافه کنی.","No channel or uploads? Start with a topic. You can add analytics later."),t("قدم اول","First step"),"compass")+
    tip(t("آمار کمک می‌کنه از بین ویدیوهای قبلی‌ات موضوعی برای ادامه پیدا کنی.","Use your past videos to find a topic to revisit."),"bulb"),
    `<div class="fdStack">${tile("intent","pen",t("با یک موضوع شروع می‌کنم","Start with a topic"),t("مستقیم بریم سراغ متن، بدون کانال یا آمار.","Go straight to writing. No channel needed."),"fdSelected")}
    ${tile("youtube","channel",t("کانال یوتیوبم رو وصل می‌کنم","Connect my YouTube channel"),t("از عملکرد ویدیوهای خودم ایده بگیرم.","Find ideas from my own videos."),"fdGreen")}
    ${tile("import","database",t("فایل آمار دارم","Import my analytics"),t("فایل CSV خروجی یوتیوب استودیو.","Use a YouTube Studio CSV file."),"fdBlue")}</div>`)
  }
  function intent(){
   return head(t("از ویدیوت چه نتیجه‌ای می‌خوای؟","What should your video do?"),t("هدف رو انتخاب کن و موضوع خودت رو بنویس. می‌تونی از یک مثال هم کمک بگیری.","Choose a goal, then enter your topic or try an example."),t("هدف محتوا","Video goal"),"bulb")+
    '<div class="fdCards">'+Object.entries(names()).map(([id,l],j)=>`<button type="button" data-do="${id}" class="fdStory">${art(id)}<b>${l}${icon("next")}</b><small>${[t("مخاطب دربارهٔ یک محصول سؤال کنه.","Invite questions about a product."),t("مخاطب یک روش تازه یاد بگیره.","Teach one practical technique."),t("هدف و مخاطب رو خودم مشخص کنم.","Tell a story or define my own goal.")][j]}</small></button>`).join("")+'</div>'
  }
  function writerStatus(){
   if(!models)return tip(t("در حال بررسی مدل‌های روی دستگاه…","Checking for local models…"),"clock");
   if(form.model===null)return tip(t("برای مدل محلی Ollama رو باز کن و دوباره بررسی کن. از «روش ساخت» هم می‌تونی مدل ابری یا الگوی آماده رو انتخاب کنی.","Open Ollama and check again, or choose a cloud model or template under Writing method."),"info");
   if(window.aiHub?.cloud(form.model))return tip(t("قبل از ارسال فرم به مدل ابری، متن و مقصدش رو می‌بینی. ممکنه هزینه داشته باشه.","You’ll review the brief and cloud provider before sending. Charges may apply."),"shield");
   if(!form.model)return tip(t("الگوی آماده ساختار کلی می‌ده. متن و تصویرها رو متناسب با موضوعت ویرایش کن.","The template is a general outline. Adapt the lines and shots to your topic."),"layers");
   return tip(t("متن و سه پیشنهاد تصویر روی همین دستگاه ساخته می‌شن.","The script and three shot ideas are written on this device."),"spark")
  }
  function buildActions(){
   const label=window.aiHub?.cloud(form.model)?t("بازبینی و ارسال","Review and send"):form.model===""?t("ساخت با الگوی آماده","Use template"):t("ساخت با هوش مصنوعی","Write with local AI");
   const build=models&&form.model===null?main("recheck",t("بررسی دوباره","Check again"),"refresh"):
    main("generate",label,form.model===""?"layers":"spark");
   const fallback=modelError||(models&&form.model===null);
   return writerStatus()+actions(build,fallback?ghost("fallback",t("استفاده از الگوی آماده","Use template"),"layers"):"",
    ghost("example",t("استفاده از مثال","Try example"),"bulb"))
  }
  function methodActions(){
   return actions(form.model?badge(window.aiHub?.label(form.model)||form.model):form.model===""?badge(t("الگوی آماده","Template")):"",
    ghost("method",t("روش ساخت","Writing method"),"tune"))
  }
  function chooseWriter(preferred){
   form.model=preferred===""||models?.includes(preferred)?preferred:models?.find(m=>!window.aiHub?.cloud(m))||null
  }
  async function discover(){
   // Only installed model metadata is requested here. Writing always requires a click.
   if(!discovery)discovery=Promise.all([call("welcome_models").then(r=>r.names).catch(()=>[]),window.aiHub?.refresh().catch(()=>null)])
    .then(([names,hub])=>[...(Array.isArray(names)?names:[]),...(hub?window.aiHub.options():[])]).finally(()=>{discovery=null});
   models=await discovery;
   chooseWriter(form.model??window.aiHub?.preferred("guide"));
   if(step==="brief"&&dialog.isConnected){
    qs("#fdBuild").innerHTML=buildActions();
    qs("#fdMethod").innerHTML=methodActions();
    update()
   }
  }
  function brief(){
   return pair(head(t("موضوعت رو بگو","What's your video about?"),t("موضوع و جزئیات مهمش رو در یک جمله بنویس. دو بخش بعدی اختیاری هستن.","Describe the topic and any key facts in one sentence. The next two fields are optional."),names()[form.purpose],"pen")+
    input("topic",t("موضوع ویدیو","Video topic"),200,seeds[form.purpose].topic)+
    input("audience",t("مخاطب · اختیاری","Audience · optional"),130,t("برای چه کسی ویدیو می‌سازی؟","Who is watching?"))+
    input("goal",t("جملهٔ آخر خطاب به مخاطب · اختیاری","Closing line for viewers · optional"),170,t("مثلاً «تو کدوم رو انتخاب می‌کنی؟»","For example, “Which would you choose?”"))+
    '<div id="fdBuild" aria-live="polite">'+buildActions()+'</div>'+
    (edited?ghost("resumeEdits",t("بازگشت به متن ویرایش‌شده","Return to edited text"),"history"):"")+
    '<small id="fdRequired"></small>',
    box(`<h2>${icon("sliders",22)}${t("تنظیمات متن","Script settings")}</h2>`+
    pick("language",t("زبان محتوا","Content language"),langs())+
    pick("tone",t("لحن","Tone"),{friendly:t("خودمانی","Conversational"),clear:t("ساده و دقیق","Clear and direct"),story:t("روایی","Storytelling")})+
    tip(t("هدف زمانی حدود ۲۰ ثانیه‌ست. زبان پنل مستقل از زبان متنه.","Aim for about 20 seconds. Your interface language is independent."),"clock")+
    (form.model===""&&form.language!==locale?tip(t("الگو عبارت‌های خودت رو ترجمه نمی‌کنه. اون‌ها رو به زبان محتوا بنویس یا مدل محلی رو انتخاب کن.","The template keeps your words as entered. Write them in the script language or use a local model."),"world"):"")+
    '<div id="fdMethod">'+methodActions()+'</div>',"fdSoft"))
  }
  function method(){
   return pair(head(t("متن رو چطور بسازیم؟","How should we write it?"),t("برای موضوعت سناریو و برای هر بخش یک نمای پیشنهادی بگیر.","Get a script and a shot for each scene."),t("روش ساخت","Writing method"),"tune")+
    box("<h2>"+t("هوش مصنوعی","AI writer")+"</h2>"+
    (models.length?pick("model",t("مدل نوشتاری","Writing model"),Object.fromEntries(models.map(v=>[v,window.aiHub?.label(v)||v])))+actions(main("useModel",t("استفاده از این مدل","Use this model"))):tip(t("مدلی پیدا نشد. Ollama رو باز کن یا یک سرویس ابری وصل کن.","Open Ollama or configure a cloud provider."),"info"))+
    (window.aiHub?ghost("hub",t("مرکز هوش مصنوعی","AI Hub"),"spark"):"")+
    ghost("reloadModels",t("بررسی دوباره","Check again"),"refresh"),"fdSoft"),
    tile("template","layers",t("الگوی آماده","Built-in template"),t("طرح کلی برای نوشتن دستی، بدون هوش مصنوعی.","A general outline for writing by hand, without AI."))+
    tip(t("مدل محلی روی دستگاه کار می‌کنه. برای مدل ابری، فقط همین فرم بعد از تأییدت ارسال می‌شه.","Local models run here. Cloud providers receive only this brief after confirmation.")))
  }


  function markers(){return [t("شروع","Opening"),t("بدنه","Body"),t("پایان","Closing")]}
  function templateShots(){
   return ({
    shoe:[t("محصول رو در یک موقعیت روزمره نشون بده.","Show the product in everyday use."),t("روی یک جزئیات واقعی محصول مکث کن.","Zoom in on a visible detail."),t("نمای کامل محصول و راه ارتباط رو نشون بده.","Show the product and how to get in touch.")],
    media:[t("سؤال رو روی تصویر اول بذار.","Put the question on screen."),t("یک مثال واقعی رو مرحله‌به‌مرحله نشون بده.","Walk through one example."),t("مهم‌ترین نکته رو در یک خط بنویس.","Show a one-line takeaway.")],
    city:[t("با یک نمای باز شروع کن.","Start with a wide shot."),t("به جزئیاتی که روایت می‌کنی نزدیک شو.","Cut to a detail from your story."),t("با سؤال آخر به نمای اول برگرد.","Return to the first shot for the closing question.")]
   })[form.purpose]
  }
  function template(){
   const {purpose,language,tone}=form,topic=form.topic.trim(),aud=form.audience.trim();
   const j=["shoe","media","city"].indexOf(purpose);
   const phrase=(fa,en,sv)=>({fa,en,sv})[language],choice=(fa,en,sv)=>phrase(fa,en,sv)[j];
   const lead=phrase({friendly:"بیا با هم ببینیم",clear:"امروز بررسی می‌کنیم",story:"داستان از اینجا شروع شد"},
    {friendly:"Let’s take a look",clear:"Today's focus",story:"Here’s where it began"},
    {friendly:"Vi tar en titt",clear:"Dagens ämne",story:"Så här började det"})[tone];
   const target=aud?phrase("برای ","For ","För ")+aud+" · ":"";
   const body=choice([
    "اول از نزدیک ببینش. حالا به جزئیاتش توی استفادهٔ روزمره دقت کن. موقع انتخاب، کدوم ویژگی برات مهم‌تره؟",
    "قبل از اینکه جواب بدی، روی همین مثال مکث کن. فکر می‌کنی قدم اول چیه؟ نتیجه‌ات رو با چیزی که روی تصویر می‌بینی مقایسه کن.",
    "یک نکتهٔ مشخص دربارهٔ این موضوع بگو. با یک مثال نشون بده چه تأثیری داره و چرا برای مخاطبت مهمه."
   ],[
    "Take a close look. Now watch it in everyday use. Which detail would matter most to you when choosing one?",
    "Pause on this example. What would you try first? Compare your answer with the steps you see on screen.",
    "Explain one concrete point about this topic. Give an example and show why it matters to your audience."
   ],[
    "Titta först på detaljerna. Se sedan hur det fungerar i vardagen. Vad är viktigast för dig när du väljer?",
    "Stanna upp vid exemplet. Vad skulle du göra först? Jämför ditt svar med stegen du ser på skärmen.",
    "Förklara en konkret sak om ämnet. Ge ett exempel och visa varför det spelar roll för tittaren."
   ]);
   const ending=form.goal.trim()||choice(["سؤالت رو برام بفرست.","حالا با یک مثال دیگه امتحان کن.","تو چه تجربه‌ای داشتی؟"],
    ["Send me your questions.","Now try it with another example.","What was it like for you?"],["Skicka din fråga till mig.","Prova själv med ett annat exempel.","Hur var det för dig?"]);
   const seed=seeds[purpose];
   if(Object.keys(seed).every(k=>seed[k]===form[k])){
    if(purpose==="shoe")return language==="fa"?
     ["کفش روزمره، سفید یا مشکی؟","با یک شلوار جین، دو تا تیپ متفاوت رو ببین.","اول سفید رو ببین. حالا با همون شلوار، مشکی رو امتحان کنیم. از نزدیک هم می‌تونی بافت توری روی هر دو کفش رو ببینی.","تو کدوم رنگ رو می‌پوشی؟ برای سایزهای موجود پیام بده."]:
     ["Everyday sneakers, white or black?","One pair of jeans, two different looks.","First try white. Now switch to black with the same jeans. Take a closer look at the mesh on both pairs.","Which would you wear? Message me for available sizes."];
    if(purpose==="media")return language==="fa"?
     ["این ویدیو واقعاً مال امروزه؟","نوشته «همین امروز». اگه پارسال هم منتشر شده باشه چی؟","از یک قاب ویدیو عکس بگیر. با جست‌وجوی تصویری نسخه‌های دیگه رو پیدا کن و تاریخ انتشارشون رو مقایسه کن.","تاریخ انتشار لزوماً تاریخ ضبط نیست. قبل از بازنشر، منبع رو چک کن."]:
     ["Was this video really filmed today?","The post says today. What if it was online last year?","Save one frame. Use a reverse image search to find matching clips and compare their upload dates.","An upload date is not a recording date. Check the source before sharing."];
    return ["En morgon vid vattnet i Stockholm","I morse tog jag en omväg till jobbet.","I stället för att ta bussen gick jag längs vattnet. En båt gled förbi, och jag stannade en stund med kaffet i handen.",ending]
   }
   return [topic,target+lead+" — "+topic,body,ending]
  }
  function setDraft(values,shots=templateShots()){
   const {topic,audience,goal,tone,language,purpose,model}=form;
   draftBrief={topic,audience,goal,tone,language,purpose,model};
   draftShots=shots;
   form.title=values[0];
   values.slice(1).forEach((v,j)=>form["line"+j]=v);
   dirty=!example;edited=false;modelError=false;go("draft")
  }
  async function generate(fallback=false){
   if(!form.topic.trim()||(!fallback&&form.model===null))return;
   if(edited&&!confirm(t("متن ویرایش‌شده با نسخهٔ تازه جایگزین بشه؟","Replace your edited script with a new version?")))return;
   example=false;
   if(fallback)form.model="";
   if(form.model==="")return setDraft(template());
   const {topic,audience,goal,tone,language,model}=form;
   const purpose=writingGoal();
   if(window.aiHub?.cloud(model)){
    try{
     const v=await window.aiHub.request("welcome_script",{topic,audience,goal,tone,purpose,language,model},slug,t,()=>dialog.open);
     setDraft([v.title,v.hook,v.body,v.ending],v.shots)
    }catch(err){
     if(err.message!=="AI_CANCEL"){modelError=true;draw()}
     showError(window.aiHub.errorText(err,t))
    }
    return
   }
   // Inference is read-only. A late reply cannot overwrite edits after switching to a template.
   const waiting=document.createElement("div");
   waiting.className="fdWaiting";
   waiting.innerHTML=tip(t("در حال نوشتن متن و پیشنهاد سه نما روی دستگاه. ممکنه چند دقیقه طول بکشه.","Writing the script and planning three shots locally. This may take a few minutes."),"clock")+
    ghost("useTemplateNow",t("تغییر به الگوی آماده","Switch to template"),"layers");
   waiting.querySelector(".fdTip").setAttribute("role","status");
   dialog.append(waiting);
   const bypass=new Promise(resolve=>{
    const button=waiting.querySelector("button");
    button.onclick=()=>resolve(null);
    button.focus({preventScroll:true})
   });
   try{
    const v=await Promise.race([call("welcome_script",{topic,audience,goal,tone,purpose,language,model}),bypass]);
    if(!v){form.model="";return setDraft(template())}
    if(!Array.isArray(v.shots)||v.shots.length!==3)throw Error();
    setDraft([v.title,v.hook,v.body,v.ending],v.shots)
   }catch(e){
    modelError=true;draw();
    showError(e.message==="UNSOURCED_QUANTITY"?
     t("مدل مقدار یا مدتی پیشنهاد داد که در ورودی‌هات نبود. دوباره تلاش کن یا عدد تأییدشده رو به موضوع اضافه کن.","The model added a quantity or duration that was missing from your brief. Retry or include the verified value in your topic."):
     t("پاسخ کامل از مدل محلی دریافت نشد. ورودی‌هات حفظ شدن. دوباره تلاش کن یا روش ساخت رو تغییر بده.","The local model did not return a complete script and three shots. Your brief is intact. Retry or change the writing method."))
   }finally{waiting.remove()}
  }
  function writingGoal(){
   if(form.purpose==="shoe")return "Product demonstration. Show a use of the listed details, without adding benefits, features or performance claims.";
   if(form.purpose==="media"){
    // Keep the factual basis of the built-in lesson, never apply it to a different topic.
    if(form.topic.trim()===seeds.media.topic)return "Show how to reverse image search one video frame, compare upload dates of matching posts and explain that those dates do not prove when it was filmed.";
    return "Teach one practical technique using a concrete example and a limitation. Do not invent app controls."
   }
   return "Focus on the specific topic. For a story use a vivid detail. For factual topics explain one mechanism cautiously, without absolutes or personal advice."
  }
  function illustration(){
   if(form.topic===seeds[form.purpose].topic)return art(form.purpose);
   return `<div class="fdPoster"><span>${icon("studio",22)}${names()[form.purpose]}</span><b dir="auto">${esc(form.topic)}</b><div>${markers().map(l=>`<span>${l}</span>`).join("")}</div></div>`
  }
  function draft(){
   const rows=markers().map((l,j)=>`<div class="fdScene"><div>${badge(l)}<small>${t(["۰ تا ۴","۴ تا ۱۵","۱۵ تا ۲۰"][j]+" ثانیه",uiLocale.format("@1 s",["0–4","4–15","15–20"][j]))}</small></div>
    <div><textarea aria-label="${l}" data-key="line${j}" dir="auto" maxlength="${[1200,3000,800][j]}" rows="2">${esc(form["line"+j])}</textarea><small>${t("تصویر","Shot")} · <bdi>${esc(draftShots[j])}</bdi></small></div></div>`).join("");
   return pair(head(example||draftBrief.model?t("پیش‌نویس آماده‌ست","Your draft is ready"):t("الگو رو با جزئیات خودت کامل کن","Complete this outline with your details"),"",example?t("نمونهٔ قابل ویرایش","Editable example"):window.aiHub?.label(draftBrief.model)||draftBrief.model||t("الگوی قابل ویرایش","Editable template"),"tick")+
    input("title",t("عنوان","Title"),200)+rows+
    actions(main("save",t("ذخیرهٔ پیش‌نویس","Save draft"),"layers"),ghost("edit",t("اصلاح ورودی‌ها","Edit brief"),"pen")),
    box(illustration()+actions(badge(langs()[form.language]),badge(t("حدود ۲۰ ثانیه","About 20 seconds")))+
    tip(t("متن هر بخش رو همین‌جا ویرایش کن. مثال‌ها، نام‌ها و ادعاها رو قبل از ضبط بررسی کن.","Edit each line here. Check names, examples and claims before recording."),"pen")+
    tip(t("این فقط یک پیش‌نویسه. چیزی منتشر نمی‌شه.","Draft only. Nothing will be published.")),"fdSide"))
  }
  function saveScreen(){
   const target=workspace?badge(workspace.name):
    (sourceProfile?pick("dest",t("ذخیره در","Save in"),{[sourceProfile.slug]:sourceProfile.name,new:t("فضای کار جدید","New workspace")}):"")+
    (form.dest==="new"?input("name",t("نام فضای کار","Workspace name"),100):"");
   return pair(head(t("بعداً از همین‌جا ادامه بده","Pick up where you left off"),t("متن و راهنمای تصویر رو در میز تولید روی همین دستگاه نگه دار. ثبت‌نام و اتصال به یوتیوب لازم نیست.","Save the script and shot notes in your production board on this device. No account or YouTube connection required."),t("ذخیرهٔ محلی","Save locally"),"layers")+
    target+actions(main("store",t("ذخیره روی دستگاه","Save on device"),"tick"),ghost("back",t("بازگشت به متن","Back to script"))),
    box(illustration()+`<h2 dir="auto">${esc(form.title)}</h2>`+tip(form.line0,"chat"),"fdSide"))
  }
  function done(){
   return head(t("متنت ذخیره شد. حالا نوبت تمرینه.","Saved. Try reading it aloud."),t("یک بار متن رو با صدای بلند بخون و زمان بگیر. بعد می‌تونی از میز تولید ویرایشش کنی.","Time your first read, then refine your script in the production board."),workspace.name,"tick")+
    box(`<div class="fdRead">${illustration()}<div><h2 dir="auto">${esc(form.title)}</h2>${markers().map((l,j)=>`<p dir="auto">${esc(form["line"+j])}</p>`).join("")}</div></div>`)+
    actions(main("project",t("ادامه در میز تولید","Continue in production"),"studio"),ghost("again",t("شروع موضوع دیگه","Start another topic"),"plus"))
  }
  async function store(){
   if(!workspace){
    if(form.dest==="new"){
     if(!form.name.trim())throw Error(t("نام فضای کار رو وارد کن.","Enter a workspace name."));
     workspace=await call("create",{...identity(),audience:form.audience.trim(),topics:[form.topic.trim()]},freshId())
    }else workspace=sourceProfile
   }
   const fields={format:"short",title:form.title.trim(),topic:form.topic.trim(),hook:form.line0.trim(),
    script:[form.line0,form.line1,form.line2].map(x=>x.trim()).join("\n\n"),cta:form.line2.trim(),
    notes:[names()[form.purpose],langs()[form.language],form.audience,form.goal,...draftShots.map((s,j)=>markers()[j]+" · "+s)].filter(Boolean).join("\n")};
   const channel_id=workspace.channel_id,owner=workspace.slug;
   const board=await call("production",{channel_id},owner);
   const result=await call("production_update",{op:"new",expected:board.revision,fields,channel_id},owner);
   project=result.focus.card.id;dirty=false;edited=false;reset("done")
  }


  function identity(){return {name:form.name.trim(),zone,lang:locale}}
  function youtube(){
   return pair(head(t("قبل از اتصال یوتیوب","Before connecting YouTube"),t("کانالت رو در پنجرهٔ گوگل انتخاب کن. بعد از تأیید، یک فضای کار محلی برای اون کانال می‌سازیم و آمار ۲۸ روز اخیر رو می‌خونیم.","Choose a channel in Google. After approval, we create its local workspace and read the last 28 available days."),t("کانال جدید","New channel"),"channel")+
    (configured?tip(t("فایل اتصال روی دستگاه آماده‌ست.","Desktop client is configured.")):
    `<label class="fdField"><span>${t("فایل اتصال گوگل · Desktop app JSON","Google Desktop app JSON")}</span><input id="fdClient" type="file" accept=".json,application/json"></label><small>${t("برای اجرای محلی، فایل OAuth دسکتاپ پروژهٔ گوگل رو انتخاب کن. اگر نداری، با موضوع یا فایل آمار ادامه بده.","Select a desktop OAuth client from your Google project. If unavailable, start with a topic or CSV.")}</small>`)+
    actions(main("connect",t("ادامه با گوگل","Continue with Google"),"external"),ghost("intent",t("ادامه بدون اتصال","Skip connection"))),
    box(badge(t("فقط خواندن","Read only"))+"<h2>"+t("دسترسی‌های درخواستی","Requested access")+"</h2>"+
    tip(t("نام کانال، عنوان و تاریخ انتشار ویدیوها","Channel name, titles and publication dates"),"channel")+
    tip(t("آمار عملکرد کانال و ویدیوها برای پیشنهاد موضوع","Channel and video analytics for topic suggestions"),"performance")+
    tip(t("اجازهٔ آپلود، ویرایش یا حذف نمی‌گیریم. همگام‌سازی خودکار خاموش می‌مونه.","No upload, edit or delete permissions. Auto-sync stays off."))+actions(ghost("import",t("استفاده از فایل آمار","Use CSV instead"),"database")),"fdSoft"))
  }
  async function connect(){
   const req={name:defaultName(),lang:locale,zone,online:true};
   if(!configured){
    const file=qs("#fdClient").files[0];
    if(!file||file.size>32768)throw Error(t("فایل JSON کلاینت دسکتاپ رو انتخاب کن.","Select a desktop client JSON file."));
    try{req.client=JSON.parse(await file.text())}catch{throw Error(t("فایل JSON معتبر نیست.","Invalid JSON file."))}
    if(!req.client?.installed?.client_id)throw Error(t("فایل Desktop app گوگل لازمه.","Google Desktop app JSON is required."))
   }
   workspace=await call("welcome_connect",req,freshId());
   linked=true;await fetchStats()
  }
  async function fetchStats(){
   try{
    const res=await call("yt_refresh",{online:true,days:28,compare:false},workspace.slug);
    windowKey=res.window;await readWindow()
   }catch(e){
    reset("empty");
     if(!/No Analytics days returned/.test(e.original||e.message))showError(e.message)
   }
  }
  function csv(){
   return pair(head(t("آمار رو از فایل بخونیم","Read a Studio export"),t("خروجی CSV یوتیوب استودیو و بازهٔ دقیق گزارش رو انتخاب کن. قبل از ذخیره، پیش‌نمایش رو ببین.","Choose your Studio CSV and exact reporting dates. Preview before saving."),t("ورود دستی آمار","Import analytics"),"database")+
    input("name",t("نام فضای کار جدید","New workspace name"),100)+
    `<label class="fdField"><span>${t("فایل CSV","CSV file")}</span><input id="fdFile" type="file" accept=".csv,text/csv,.tsv"></label>`+
    (fileRef?tip(fileRef.name,"database"):"")+
    '<div class="fdDates">'+input("start",t("شروع گزارش","Start date"),10,"","date")+input("end",t("پایان گزارش","End date"),10,"","date")+'</div>'+
    actions(main("preview",t("پیش‌نمایش فایل","Preview file"),"eye"),ghost("intent",t("ادامه بدون فایل","Skip file"))),
    box("<h2>"+t("فایل چه ستون‌هایی لازم داره؟","Which columns are needed?")+"</h2>"+
    tip(t("عنوان یا شناسهٔ ویدیو و تعداد بازدید برای هر ردیف لازمه.","Each row needs a video title or ID and a view count."),"info")+
    '<pre dir="ltr">Video title,Views\nMorning walk,240\nCity by night,125</pre>'+
    tip(t("این فقط نمونهٔ ساختار فایله. اطلاعاتت روی همین دستگاه می‌مونه.","Example format only. Your file stays on this device.")),"fdSoft"))
  }
  async function previewCsv(){
   const {start,end}=form;
   if(!fileRef)throw Error(t("فایل آمار رو انتخاب کن.","Choose a CSV file."));
   if(!start||!end||start>end)throw Error(t("تاریخ شروع و پایان گزارش رو بررسی کن.","Check both dates and their order."));
   if(fileRef.size>7500000)throw Error(t("حداکثر حجم فایل ۷٫۵ مگابایته.","Maximum file size is 7.5 MB."));
   const text=await fileRef.text();
   if(text.includes("\ufffd"))throw Error(t("فایل رو با کدگذاری UTF-8 ذخیره کن.","Save the CSV as UTF-8."));
   if(!form.name.trim())throw Error(t("نام فضای کار رو وارد کن.","Enter a workspace name."));
   const params={...identity(),start,end,text,channel_id:"",format:"unknown"},owner=freshId();
   const review=await call("welcome_preview",params,owner);
   preview={params,owner,review};go("review")
  }
  function table(title,rows,start,end){
   return box(`<h2>${title}</h2><p dir="ltr">${esc(start)} — ${esc(end)}</p>
    <div class="fdStat"><small>${t("ویدیو","Video")}</small><small>${t("بازدید","Views")}</small></div>`+
    rows.map(r=>`<div class="fdStat"><bdi>${esc(r.title)}</bdi><b>${n(r.views)}</b></div>`+
     (step==="insights"?`<div class="fdBar"><div style="width:${r.views/rows[0].views*100}%"></div></div>`:"")).join(""))
  }
  function review(){
   const {summary,examples,start,end}=preview.review;
   return pair(head(t("پیش‌نمایش فایل","Preview import"),t("این آمار در یک فضای کار جدید روی دستگاه ذخیره می‌شه. نام، بازه و تعداد ویدیوها رو بررسی کن.","Check the dates, destination and video count. This creates a separate local workspace."),fileRef.name,"database")+
    box(`<h2>${esc(form.name)}</h2>${tip(n(summary.count)+t(" ویدیو"," videos")+" · "+n(summary.views)+t(" بازدید"," views"),"eye")}`,"fdSoft")+
    actions(main("commit",t("ذخیره و پیشنهاد موضوع","Save and suggest a topic")),ghost("back",t("اصلاح ورودی‌ها","Change details"))),
    table(t("نمونهٔ ردیف‌ها","Sample rows"),examples,start,end))
  }
  async function commit(){
   const res=await call("welcome_import",{...preview.params,proof:preview.review.proof},preview.owner);
   workspace=res.profile;windowKey=res.window;preview=null;fileRef=null;
   reset("empty");await readWindow()
  }
  async function readWindow(){
   const snapshot=await call("dashboard",{lang:locale,window:windowKey},workspace.slug);
   if(snapshot.profile.channel_id!==workspace.channel_id||snapshot.report?.key!==windowKey)throw Error(t("گزارش تغییر کرده. پنل رو بررسی کن.","Report changed. Check the dashboard."));
   report=snapshot.report;
   reset(report.groups.all.items.some(r=>r.views>0)?"insights":"empty")
  }
  function empty(){
   return pair(head(t("هنوز آماری برای مقایسه نداریم","No views to compare yet"),t("اطلاعات کافی برای پیشنهاد از روی آمار نداریم. می‌تونی با موضوعی که بلدی شروع کنی.","You can still create a draft from a topic without waiting for analytics."),workspace.name,"channel")+
    actions(main("intent",t("انتخاب هدف ویدیو","Choose a goal")),linked?ghost("retrySync",t("دریافت دوباره","Refresh again"),"refresh"):ghost("retryRead",t("بازخوانی محلی","Read again"),"refresh")),art("media"))
  }
  function topRows(){return [...report.groups.all.items].sort((a,b)=>b.views-a.views).slice(0,3)}
  function suggestion(){return (t("یک مثال عملی دربارهٔ ","A practical example of ")+topRows()[0].title).slice(0,200)}
  function insights(){
   const rows=topRows();
   return pair(head(t("پیشنهاد بعدی برای کانالت","An idea for your next video"),t("از پربازدیدترین ویدیوی این بازه یک مثال تازه بساز. تعداد بازدید به‌تنهایی دلیل موفقیت رو مشخص نمی‌کنه.","Explore a new angle on the most viewed video in this period. Views alone can’t explain performance."),workspace.name,"bulb")+
    box('<h2 dir="auto">'+esc(suggestion())+'</h2>',"fdSoft")+
    actions(main("suggest",t("ادامه با این موضوع","Use this topic")),ghost("intent",t("موضوع خودم رو دارم","Use my own topic"))),
    table(t("بیشترین بازدید در این بازه","Top videos in this period"),rows,report.start,report.end))
  }


  const screens={welcome,source,intent,brief,method,draft,save:saveScreen,done,youtube,import:csv,review,insights,empty};
  function draw(){
   const phase=({source:1,youtube:1,import:1,review:1,intent:2,brief:2,method:2,insights:2,empty:2,draft:3,save:3})[step];
   const progress=phase?`<ol>${[t("شروع","Start"),t("موضوع و مخاطب","Brief"),t("پیش‌نویس","Draft")].map((x,j)=>`<li class="${j+1===phase?"now":j<phase?"past":""}" ${j+1===phase?'aria-current="step"':""}><i>${j+1<phase?icon("tick",15):n(j+1)}</i><span>${x}</span></li>`).join("")}</ol>`:"";
   uiLocale.apply(dialog);dialog.dataset.step=step;
   const mark=document.getElementById("ultimateMark").cloneNode(true);mark.removeAttribute("id");
   dialog.innerHTML=`<div class="fdShell"><div class="fdTop"><div dir="ltr" class="fdBrand">${mark.outerHTML}<span>Ultimate Channel Agent</span></div>
    ${progress}<div class="fdTools">${history.length?ghost("back",t("برگشت","Back")):""}${btn("locale",uiLocale.name,"","world")}${ghost("exit",t("ورود به پنل","Dashboard"),"panel")}</div></div>
    <div class="fdBody"><div id="fdError" tabindex="-1" role="alert" hidden></div>${screens[step]()}</div>
    <div class="fdFoot">${tip(t("ذخیره‌سازی محلی · بدون انتشار","Stored locally · No publishing"),"shield")}<span role="status"></span></div></div>`;
   const language=qs('[data-do="locale"]');
   language.setAttribute("aria-label",uiLocale.label+" · "+uiLocale.name);
   language.setAttribute("aria-haspopup","dialog");
   if(!dialog.open)dialog.showModal();
   update();dialog.scrollTop=0;qs("#fdTitle").focus({preventScroll:true})
  }
  function update(){
   if(step==="brief"){
    const missing=!form.topic.trim();
    const generate=qs('[data-do="generate"]'),fallback=qs('[data-do="fallback"]');
    if(generate)generate.disabled=missing||form.model===null;
    if(fallback)fallback.disabled=missing;
    qs("#fdRequired").textContent=missing?t("اول موضوع رو بنویس یا از یک مثال استفاده کن.","Enter a topic or try the example."):""
   }
   for(const el of dialog.querySelectorAll("textarea")){
    el.style.height="auto";el.style.height=Math.min(el.scrollHeight+4,220)+"px"
   }
  }
  function assignSeed(){
   const seed=seeds[form.purpose];
   if(form.topic.trim()&&form.topic!==seed.topic&&!confirm(t("مثال جایگزین ورودی‌های این فرم بشه؟","Replace this brief with the example?")))return;
   Object.assign(form,seed);dirty=true;draw()
  }
  function newBrief(purpose,topic=""){
   if(form.topic&&dirty&&(form.purpose!==purpose||topic)&&!confirm(t("موضوع فعلی رو تغییر می‌دی؟","Change your current topic?")))return;
   if(form.purpose!==purpose||topic){
    Object.assign(form,{purpose,topic,tone:seeds[purpose].tone,audience:"",goal:""});dirty=!!topic;edited=false
   }
   modelError=false;example=false;go("brief")
  }
  function back(){
   if(step==="draft"&&example&&!dirty){form.topic=form.audience=form.goal="";form.language=locale}
   if(step==="draft"&&example&&dirty){example=false;return go("brief",true)}
   if(step==="review")preview=null;
   if(step==="method")chooseWriter(previousModel);
   go(history.pop()||"welcome",true)
  }
  let previousModel=null;
  async function handle(key){
   switch(key){
    case "exit":return leave();
    case "back":return back();
    case "locale":{
     const initialName=form.name===defaultName();
     if(!await changeInterface())return;
     locale=uiLocale.base;
     if(initialName)form.name=defaultName();
     if(!form.topic)seeds=locale==="fa"?defaultSeeds:englishSeeds;
     return draw()
    }
    case "sample":
     if(dirty&&!confirm(t("مثال جایگزین متن فعلی بشه؟","Discard your changes and open the sample?")))return;
     seeds=locale==="fa"?defaultSeeds:englishSeeds;
     form.purpose="shoe";Object.assign(form,seeds.shoe);example=true;return setDraft(template());
    case "shoe":case "media":case "city":return newBrief(key);
    case "example":return assignSeed();
    case "recheck":return discover();
    case "hub":{
     const saved=await window.aiHub.open(locale);await discover();
     if(saved)chooseWriter(window.aiHub.preferred("guide"));
     return draw()
    }
    case "method":case "reloadModels":{
     if(!models||step==="method")await discover();
     if(step!=="method")previousModel=form.model;
     return go("method")
    }
    case "template":form.model="";modelError=false;return go(history.pop()||"brief",true);
    case "useModel":form.model=qs("#fd-model").value;modelError=false;return go(history.pop()||"brief",true);
    case "fallback":return generate(true);
    case "resumeEdits":Object.assign(form,draftBrief);chooseWriter(form.model);return go("draft");
    case "generate":return generate();
    case "edit":
     if(example){example=false;return go("brief",true)}
     return back();
    case "save":
     if(!/[\p{L}\p{N}]/u.test(form.title)||[0,1,2].some(j=>!form["line"+j].trim()))throw Error(t("عنوان و متن هر سه بخش رو کامل کن.","Complete the title and all three parts."));
     return go("save");
    case "store":return store();
    case "again":
     Object.assign(form,{topic:"",goal:"",audience:"",purpose:"city",model:null});models=null;example=false;return reset("intent");
    case "project":return leave(true);
    case "youtube":configured=(await call("welcome_config")).configured;return go(key);
    case "connect":return connect();
    case "retrySync":return fetchStats();
    case "retryRead":return readWindow();
    case "preview":return previewCsv();
    case "commit":return commit();
    case "suggest":return newBrief("media",suggestion());
    case "source":case "intent":case "import":return go(key)
   }
  }
  function fieldChange(e){
   const el=e.target,k=el.dataset.key;
   if(el.id==="fdFile")fileRef=el.files[0]||null;
   if(k&&Object.hasOwn(form,k)){
    form[k]=el.value;
    if(["draft","brief"].includes(step))dirty=true;
    if(step==="draft")edited=true;
    if(k==="dest")draw();
    update()
   }
  }
  dialog.oninput=fieldChange;
  dialog.onchange=e=>{if(e.target.isConnected&&e.target.matches('input[type="file"],select'))fieldChange(e)};
  async function run(key){
   if(pending)return;
   pending=true;
   const shell=qs(".fdShell"),status=qs('[role="status"]');
   qs("#fdError").hidden=true;
   const label=key==="connect"?t("در انتظار تأیید گوگل…","Waiting for Google…"):t("در حال پردازش…","Working…");
   status.textContent=label;
   const clicked=qs(`[data-do="${key}"]`),original=clicked?.innerHTML;
   if(clicked)clicked.textContent=label;
   shell.inert=true;
   try{await handle(key)}
   catch(e){
    let msg=e.message;
    if(key==="preview"&&(e.original||msg).includes("Missing views"))msg=t("ستون بازدید پیدا نشد. خروجی CSV باید ستون «بازدید» یا Views داشته باشه.","Missing views. Include a Views column in the CSV.");
    else if(key==="connect")msg=t("اتصال کامل نشد. دوباره امتحان کن یا بدون اتصال ادامه بده. ","Connection incomplete. Retry or skip. ")+msg;
    showError(msg)
   }finally{
    shell.inert=false;pending=false;status.textContent="";
    if(clicked?.isConnected)clicked.innerHTML=original;
    if(dialog.isConnected&&!qs("#fdError").hidden)qs("#fdError").focus()
   }
  }
  dialog.onclick=e=>{const el=e.target.closest("[data-do]");if(el&&!el.disabled)run(el.dataset.do)};
  dialog.oncancel=e=>{e.preventDefault();run(history.length?"back":"exit")};
  dialog.onkeydown=e=>{
   e.stopPropagation();
   if(e.key==="Enter"&&step==="brief"&&e.target.tagName==="INPUT"&&!e.isComposing){e.preventDefault();run("generate")}
  };
  draw()
 }
 return {mount,start}
})();
