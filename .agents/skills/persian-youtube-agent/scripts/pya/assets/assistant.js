"use strict";
// Mounted only in the main, local workspace. No requests are issued until the user opens a panel.
window.channelAssistant=(()=>{
 let manual={};
 let dlg,owner,period,channel,turn=0,overview,tab,batch,flow={},thread=[],picked="",embedding="",modelList=[],embeddingOnly=[],textOnly=[],drafts={},loadedKey,opener;
 const t=(fa,en)=>f(fa,en), e=esc;
 const tabs=()=>({
  metrics:t("تحلیل بازه","Period"), ask:t("پرسش","Ask"), comments:t("نظرها","Comments"),
  plan:t("برنامهٔ رشد","Plan"), trials:t("مقایسهٔ دو نسخه","A/B results"), studio:t("آمار استودیو","Studio data"),
  guide:t("راهنما","Guide"),memory:t("حافظه","Memory"),...window.assistantExtras?.tabs()
 });
 const btn=(id,label,primary=false)=>button("ca"+id,e(label),primary);
 const field=(id,label,initial="",type="text")=>text("ca"+id,e(label),initial,type);
 const nfield=(id,label,init="")=>field(id,label,init,"number");
 const notes=(id,label,value="",lines=3)=>area("ca"+id,e(label),value,lines);
 const box=(label,content)=>`<section class="caBox"><h3>${e(label)}</h3>${content}</section>`;
 const pair=(...html)=>`<div class="caPair">${html.join("")}</div>`;
 const actions=(...html)=>`<div class="caActions">${html.join("")}</div>`;
 const stat=(label,value,description="")=>`<div class="caStat"><small>${e(label)}</small><b>${value}</b>${description?note(description):""}</div>`;
 const stats=(...html)=>`<div class="caStats">${html.join("")}</div>`;
 const plain=str=>`<p dir="auto" class="caWords">${e(str)}</p>`;
 const valOf=k=>$("#ca"+k)?.value.trim()||"";
 const fields=(...names)=>Object.fromEntries(names.map(k=>[k,valOf(k)]));
 const checked=k=>$("#ca"+k)?.checked===true;
 const langText=()=>uiLocale.numberLocale;
 const nice=n=>n==null?"—":Number(n).toLocaleString(langText(),{maximumFractionDigits:2});
 const current=()=>dlg?.open&&owner===slug&&channel===data?.profile.channel_id&&period===(data.report?.key||"");
 const pageLabel=()=>data.profile.name+"  ·  "+(period?data.report.start+" → "+data.report.end+" · "+data.report.source:t("بدون گزارش","No report"));
 function status(s="",err=false){const n=$("#caStatus");if(n){n.textContent=s;n.classList.toggle("caError",err)}}
 async function request(action,d={}){
   if(!current())throw Error(t("کانال یا بازه تغییر کرده.","Channel or report changed."));
   const fields={...d,window:period,channel_id:channel};
   let result;
   if(window.aiHub?.cloud(d.model)){
    const ticket=turn;
    try{result=await window.aiHub.request(action,fields,owner,t,()=>current()&&turn===ticket)}
    catch(err){throw Error(window.aiHub.errorText(err,t))}
   }else result=await call(action,fields,owner);
   if(!current())throw Error(t("بازه تغییر کرده.","Interval changed."));
   return result
 }
 async function task(el,fn){
   const ticket=turn;el.disabled=true;status(t("در حال بررسی…","Checking…"));
   try{await fn();if(ticket===turn&&current()&&$("#caStatus")?.textContent===t("در حال بررسی…","Checking…"))status()}
   catch(err){if(ticket===turn&&current())status(err.message,true)}
   finally{if(el.isConnected)el.disabled=false}
 }
 function bind(key,fn){
   const el=$("#ca"+key);if(!el)return;
   el.onclick=()=>task(el,async()=>fn(el,turn))
 }
 const clusters=()=>[
   [t("گفت‌وگو و تحلیل","Ask & analyse"),["ask","metrics","market","comments"]],
   [t("تولید محتوا","Create"),["craft","covers","quality"]],
   [t("رشد و ارزیابی","Growth & results"),["plan","trials","strategy","studio"]],
   [t("تنظیمات دستیار","Assistant settings"),["memory","operations","guide"]]
 ];
 function nav(){
  const titles=tabs();
  return clusters().map(([name,keys])=>`<div class="caCluster"><strong>${e(name)}</strong>${keys.filter(k=>titles[k]).map(k=>`<button type="button" aria-controls="caBody" data-lab="${k}">${e(titles[k])}</button>`).join("")}</div>`).join("")
 }
 function guide(){
  const steps=[
    ["metrics","گزارش را انتخاب کن","Select a report","در نمای کلی بازه و منبع را مشخص کن. نمودار، روزهای دارای ثبت را نشان می‌دهد.","Choose dates and source in Overview. The chart uses measured days."],
    ["memory","لحن را مشخص کن","Teach your style","یک نمونهٔ کوتاه از نوشتهٔ خودت ذخیره کن.","Save a short writing sample."],
    ["ask","از آمار سؤال بپرس","Ask about results","مثلاً بپرس کدام ویدیو بیشترین جذب مشترک را داشت. شواهد را هم باز کن.","Ask which upload gained the most subscribers. Open the evidence."],
    ["market","موضوع را با رقبا بسنج","Explore competitors","یک موضوع مشخص از آرشیو بررسی کن. رتبه را با نمونهٔ عنوان و تازگی داده بسنج.","Use a precise topic. Check the sample title and date behind each score."],
    ["craft","شورت بساز","Draft a Short","دو نکتهٔ مستند وارد کن، یکی از روایت‌ها را انتخاب کن و به کاور برو.","Supply two verified points. Pick a take and check the cover."],
    ["quality","فایل را بازبینی کن","Check a file","ویدیوی خودت را انتخاب کن. هشدارها را با تصویر واقعی مطابقت بده.","Choose your file and verify flags against the footage."],
    ["strategy","نتیجه را ثبت کن","Review outcomes","بعد از انتشار، ایده را به ویدیوی گزارش پیوند بده.","After publishing, link the idea to the measured video."]
  ];
  return box(t("از اولین گزارش تا ارزیابی نتیجه","From first report to review"),
   note(t("هر مرحله مستقل است. با Alt + Shift + A دستیار را باز کن. داخل منو از کلیدهای جهت‌دار استفاده کن.","Each step works independently. Alt + Shift + A opens the assistant. Arrow keys move through tools."))+
   steps.map(([key,fa,en,desc,descEn],i)=>`<article class="caStep"><b>${nice(i+1)}</b><div><strong>${t(fa,en)}</strong>${note(t(desc,descEn))}</div><button type="button" data-jump="${key}">${e(tabs()[key])}</button></article>`).join(""))
 }
 const defaultWidgets=["totals","chart","cohort","movement","opportunities"];
 function widgets(){
   const list=overview.state.widgets||defaultWidgets;
   const body=$("#caBody");
   if(!overview.analysis)return;
   const nodes=[...body.children],names=t(["خلاصه","نمودار","تبدیل","تغییر و رشد","فرصت‌ها"],["Summary","Chart","Yield","Change","Opportunities"]);
   const map={};
   defaultWidgets.forEach((v,i)=>{if(v!=="chart"||overview.analysis.daily.length)map[v]=nodes.shift()});
   const control=document.createElement("details");control.className="caTune";
   control.innerHTML=`<summary>${t("چیدمان کارت‌ها","Arrange cards")}</summary><div class="caActions">${list.map(k=>`<button data-first="${k}" type="button">↑ ${names[defaultWidgets.indexOf(k)]}</button>`).join("")}${btn("ResetLayout",t("پیش‌فرض","Reset"))}</div>`;
   for(const k of list)if(map[k])body.append(map[k]);
   body.prepend(control);
   const patch=overview.repair;
   if(patch?.filled?.length||patch?.conflicts?.length)control.insertAdjacentHTML("afterend",note(t("روزهای تکمیل‌شده فقط برای نمودار و پیش‌بینی از گزارش هم‌منبع · ","Dates filled from matching reports for chart and forecast only · ")+patch.filled.join(", ")+t(" · متناقض و کنارگذاشته‌شده "," · Conflicts excluded ")+patch.conflicts.join(", ")));
   control.querySelectorAll("[data-first]").forEach(b=>b.onclick=()=>task(b,()=>save("widgets",{order:[b.dataset.first,...list.filter(k=>k!==b.dataset.first)]})));
   bind("ResetLayout",()=>save("widgets",{order:defaultWidgets}))
 }
 function shortcuts(){
   const el=$("#caBody");
   if(tab==="metrics")widgets();
   const r=overview.state.resume;
   if((tab==="metrics"||tab==="guide")&&r&&r.key===period&&Object.hasOwn(tabs(),r.tab)){
    el.insertAdjacentHTML("afterbegin",actions(btn("Resume",t("ادامهٔ کار ذخیره‌شده · ","Resume saved task · ")+tabs()[r.tab]),btn("ClearResume",t("حذف ذخیرهٔ موقت","Clear saved task"))));
    bind("Resume",()=>{
      show(r.tab);for(const [k,v] of Object.entries(r.values)){
        const input=document.getElementById("ca"+k);
        if(input&&el.contains(input)&&input.type!=="file")input.value=v
      }
      if(r.tab==="covers"){
        const mode=$("#caCoverMode");
        mode.value=r.values.CoverMode==="poker"?"poker":"basic";
        mode.dispatchEvent(new Event("change"))
      }
    });
    bind("ClearResume",()=>save("resume",{clear:true}))
   }
   if(["craft","covers","market","plan"].includes(tab)){
     el.insertAdjacentHTML("beforeend",actions(btn("SaveResume",t("ذخیره برای ادامه","Save for later")))+note(t("فقط ورودی‌های متنی این فرم ذخیره می‌شوند. فایل‌ها ذخیره نمی‌شوند.","Text fields only. Files are not included.")));
     bind("SaveResume",()=>{
       if(r&&!confirm(t("ذخیرهٔ قبلی جایگزین شود؟","Replace previous saved task?")))return;
       return save("resume",{tab,values:Object.fromEntries([...el.querySelectorAll("input[id],textarea[id]")].filter(x=>x.type!=="file").map(x=>[x.id.slice(2),x.value]))})
     })
   }
   el.querySelectorAll("[data-jump]").forEach(b=>b.onclick=()=>{show(b.dataset.jump);$("#caBody").focus()})
 }
 function toolPicker(){
   const trigger=$("#caPick"),panel=$("#caTools"),input=$("#caToolQuery"),list=$("#caToolResults");
   const index=Object.entries(tabs());
   const renderList=()=>{
    const normalize=s=>s.toLocaleLowerCase().replace(/[\s‌]+/g,"").replace(/ي/g,"ی").replace(/ك/g,"ک");
    const q=normalize(input.value);
    list.innerHTML=index.filter(([key,v])=>normalize(v+key).includes(q)).map(([key,v])=>
     `<button type="button" data-open-lab="${key}" aria-pressed="${key===tab}">${e(v)}</button>`
    ).join("")||note(t("موردی پیدا نشد.","No matches."));
    list.querySelectorAll("button").forEach(b=>b.onclick=()=>{
      hide();show(b.dataset.openLab);$("#caBody").focus()
    })
   };
   const hide=()=>{panel.hidden=true;trigger.setAttribute("aria-expanded","false");trigger.focus()};
   trigger.disabled=false;
   trigger.onclick=()=>{
     if(!panel.hidden){hide();return}
     panel.hidden=false;trigger.setAttribute("aria-expanded","true");input.value="";renderList();input.focus()
   };
   input.oninput=renderList;
   input.onkeydown=ev=>{
    if(ev.key==="Enter"){ev.preventDefault();list.querySelector("button")?.click()}
    if(ev.key==="ArrowDown"){ev.preventDefault();list.querySelector("button")?.focus()}
   };
   list.onkeydown=ev=>{
     const buttons=[...list.querySelectorAll("button")],i=buttons.indexOf(ev.target);
     if(i<0||!["ArrowDown","ArrowUp","Home","End"].includes(ev.key))return;
     ev.preventDefault();
     if(ev.key==="ArrowUp"&&i===0){input.focus();return}
     const next=ev.key==="Home"?0:ev.key==="End"?buttons.length-1:(i+(ev.key==="ArrowUp"?-1:1))%buttons.length;
     buttons[next].focus()
   };
   dlg.onkeydown=ev=>{
    if(!panel.hidden&&ev.key==="Escape"){ev.preventDefault();ev.stopPropagation();hide()}
   };
   dlg.onclick=ev=>{if(!panel.hidden&&!panel.contains(ev.target)&&!trigger.contains(ev.target)){panel.hidden=true;trigger.setAttribute("aria-expanded","false")}}
 }
 function indexPage(host){
   const content=$("#content"),view=$("#view"),prompt=t("بخش‌های صفحه","Page sections");
   content.dataset.ucaPage=String(page);
   const name=$("#nav"+page)?.getAttribute("aria-label")||prompt;
   const pageIcon=["home","pen","cc","chat","calendar","sliders","peers","performance","bulb","database","growth","studio"][page];
   view.setAttribute("role","region");view.setAttribute("aria-label",name);
   const skip=document.createElement("a");skip.id="ucaSkip";skip.href="#view";
   skip.textContent=t("رفتن به محتوای اصلی","Skip to content");
   document.getElementById("ucaSkip")?.remove();document.body.prepend(skip);
   function focus(target){
     if(!target?.isConnected)return;
     for(let p=target.parentElement;p&&p!==content;p=p.parentElement){
       if(p.tagName==="DETAILS")p.open=true
     }
     if(!target.matches("summary,button,a,input,[tabindex]"))target.tabIndex=-1;
     target.focus({preventScroll:true});target.scrollIntoView({block:"start",behavior:"instant"});
   }
   skip.onclick=ev=>{ev.preventDefault();focus(view.querySelector("h1,h2")||view)};
   const button=document.createElement("button");button.id="ucaIndex";button.type="button";
   button.setAttribute("aria-keyshortcuts","Alt+j");button.setAttribute("aria-haspopup","dialog");
   button.innerHTML=icon("layers",17)+"<span>"+prompt+"</span><kbd>Alt J</kbd>";
   host.append(button);
   button.onclick=()=>{
     if(document.querySelector("dialog[open]"))return;
     const list=[];
     for(const node of content.querySelectorAll("#view :is(h1,h2,h3,summary),#result :is(h1,h2,h3,summary)")){
       if(node.closest("[hidden],[aria-hidden=true],dialog")||!node.getClientRects().length)continue;
       if(node.parentElement.closest("summary"))continue;
       const name=(node.innerText||node.textContent).replace(/\s+/g," ").trim().slice(0,125);
       if(name)list.push({node,name})
     }
     if(!list.length)list.push({node:view,name});
     const modal=document.createElement("dialog");modal.id="ucaOutline";
     modal.setAttribute("aria-labelledby","ucaSections");
     modal.innerHTML=`<header>${icon(pageIcon,20)}<div><small>${e(name)}</small><h2 id="ucaSections">${prompt}</h2></div>
       <button type="button" id="ucaDismiss" aria-label="${t("بستن","Close")}">×</button></header>
       <label>${icon("search",18)}<input type="search" autocomplete="off" aria-label="${t("جست‌وجو در بخش‌ها","Find a section")}" placeholder="${t("عنوان بخش را بنویس","Type a section name")}"></label>
       <div role="status" id="ucaCount"></div><div id="ucaMatches"></div>`;
     content.append(modal);
     const input=modal.querySelector("input"),results=modal.querySelector("#ucaMatches");
     let selected;
     const norm=s=>s.toLowerCase().replace(/[۰-۹]/g,c=>"۰۱۲۳۴۵۶۷۸۹".indexOf(c)).replace(/[\s‌]+/g,"").replace(/ي/g,"ی").replace(/ك/g,"ک");
     function draw(){
       const value=norm(input.value),fragment=document.createDocumentFragment();
       let count=0;
       list.forEach(({node,name},i)=>{
         if(!norm(name).includes(value)&&value!==String(i+1))return;
         const b=document.createElement("button");b.type="button";
         b.innerHTML=`<small aria-hidden="true">${num(i+1)}</small><bdi>${e(name)}</bdi>`;
         b.onclick=()=>{selected=node;modal.close()};
         fragment.append(b);count++
       });
       results.replaceChildren(fragment);
       modal.querySelector("#ucaCount").textContent=count?nf(count)+t(" بخش"," sections"):t("چیزی پیدا نشد.","No matches.")
     }
     input.oninput=draw;
     modal.querySelector("#ucaDismiss").onclick=()=>modal.close();
     modal.onclose=()=>{modal.remove();if(selected)focus(selected);else if(button.isConnected)button.focus({preventScroll:true})};
     modal.onkeydown=ev=>{
       const keys=[...results.querySelectorAll("button")],current=keys.indexOf(ev.target);
       if(ev.key==="Enter"&&ev.target===input){ev.preventDefault();keys[0]?.click()}
       if(["ArrowDown","ArrowUp"].includes(ev.key)&&keys.length){
         ev.preventDefault();const step=ev.key==="ArrowDown"?1:-1;
         (current===0&&step<0?input:keys[current<0?(step>0?0:keys.length-1):(current+step)%keys.length]).focus()
       }
     };
     draw();modal.showModal();input.focus()
   }
 }
 function mounted(){
   if(!data?.assistant_v2||data.rehearsal||deskMode!=="main")return;
   if(dlg?.open&&!current())dlg.close();
   if($("#caLaunch"))return;
   const desk=$(".mainDesk>div");
   const el=document.createElement("button");el.type="button";el.id="caLaunch";
   el.innerHTML=icon("spark",18)+t("دستیار هوشمند","AI assistant");
   el.setAttribute("aria-haspopup","dialog");el.setAttribute("aria-keyshortcuts","Alt+Shift+A");
   const route=["metrics","craft","quality","comments","plan","operations","market","metrics","craft","operations","strategy","craft"][page]||"metrics";
   el.onclick=()=>open(route);if(desk)desk.insertBefore(el,$("#deskSwitch"));
   else{
     const strip=document.createElement("section");strip.className="caEntry";
     const links={1:["covers","quality"],2:["craft","covers"],3:["market","ask"],4:["strategy","trials"],5:["studio","memory"],7:["quality","trials"],8:["plan","market"],9:["ask","studio"],10:["plan","metrics"]};
     const group=document.createElement("div");group.className="caLinks";strip.setAttribute("aria-label",t("ابزارهای مرتبط","Related tools"));
     el.insertAdjacentHTML("beforeend"," · "+e(tabs()[route]));
     for(const key of links[page]||[]){
       const b=document.createElement("button");b.type="button";b.dataset.tool=key;b.textContent=tabs()[key];
       b.onclick=()=>open(key);group.append(b)
     }
     if(page>=1&&page<=4){
       const b=document.createElement("button");b.type="button";b.id="caContinue";
       b.textContent=t(["","ادامه با نکته‌های من","انتقال زیرنویس","انتقال نظرها","انتقال بودجهٔ زمانی"],["","Use my notes","Use subtitles","Use comments","Use time budget"])[page];
       b.onclick=async()=>{
         const value=id=>document.getElementById(id)?.value.trim()||"";
         const src=page,profile=slug;let preset={};
         if(src===1)preset={Subject:value("topic"),Facts:value("notes")};
         if(src===2){
           const file=$("#srt")?.files[0];
           if(file?.size>800000){b.textContent=t("حداکثر ۸۰۰ کیلوبایت","Maximum 800 KB");return}
           if(file)try{preset.CaptionText=await file.text()}catch{b.textContent=t("خطای خواندن فایل","Cannot read file");return}
         }
         if(src===3)preset={Comments:value("comments")};
         if(src===4)preset={start:value("start"),minutes:value("hours")?String(Math.round(Number(value("hours").replace(/[۰-۹]/g,c=>"۰۱۲۳۴۵۶۷۸۹".indexOf(c)))*60)):""};
         if(page!==src||profile!==slug||!b.isConnected)return;
         await open(route,null,preset)
       };
       group.prepend(b)
     }
     const tools=document.createElement("div");tools.className="caMainTools";
     tools.append(el);strip.append(tools,group);$("#content").prepend(strip)
   }
   indexPage(desk||$("#content .caMainTools"))
 }
 function preserve(){
   if(!dlg?.open||!tab||!$("#caBody"))return;
   drafts[tab]=Object.fromEntries([...dlg.querySelectorAll("#caBody input,#caBody textarea")].filter(x=>x.type!=="file"&&x.id).map(x=>[x.id,x.type==="checkbox"?x.checked:x.value]));
 }
 async function open(where="metrics",incoming=null,preset=null){
   if(data.rehearsal||deskMode!=="main"||!data?.assistant_v2)return;
   const nextKey=JSON.stringify([slug,data.profile.channel_id,data.report?.key,lang]);
   if(loadedKey!==nextKey){
     drafts={};flow={};thread=[];picked="";manual={};embedding="";modelList=[];batch=null;loadedKey=nextKey;
   }
   if(preset?.Comments){batch=null;delete flow.comments}
   if(incoming){batch=incoming;delete drafts.comments;delete flow.comments}
   owner=slug;channel=data.profile.channel_id;period=data.report?.key||"";
   if(!dlg){
     dlg=document.createElement("dialog");dlg.id="channelLab";dlg.setAttribute("aria-labelledby","caTitle");
     document.body.append(dlg);dlg.addEventListener("cancel",()=>preserve());
     dlg.onclose=()=>{if(dlg.open)return;turn++;opener?.isConnected&&opener.focus()}
   }
   if(dlg.open)return;
   opener=document.activeElement;tab="";const ticket=++turn;
   dlg.innerHTML=`<header class="caHead"><div><h2 id="caTitle">${icon("spark",21)}${t("دستیار هوشمند","AI assistant")}</h2><bdi>${e(pageLabel())}</bdi></div>
     <button type="button" id="caPick" disabled aria-expanded="false" aria-controls="caTools">${icon("search",16)}${t("ابزارها","Tools")}</button>
     <section hidden id="caTools">${field("ToolQuery",t("یافتن ابزار","Find a tool"))}<div id="caToolResults" class="caActions"></div></section>
     <button id="caClose" type="button" aria-label="${t("بستن","Close")}">${icon("x",20)}</button></header>
     <div id="caNav" role="group" aria-label="${t("بخش‌های دستیار","Assistant tools")}">${nav()}</div>
     <div role="status" id="caStatus"></div><div id="caBody" role="region" tabindex="-1"></div>`;
   $("#caNav").onkeydown=ev=>{
      const buttons=[...dlg.querySelectorAll("[data-lab]")],index=buttons.indexOf(ev.target);
      const dir=uiLocale.dir==="rtl"?-1:1,step={ArrowUp:-1,ArrowDown:1,ArrowLeft:-dir,ArrowRight:dir}[ev.key];
      if(index===-1||!(step||ev.key==="Home"||ev.key==="End"))return;
      ev.preventDefault();
      const next=ev.key==="Home"?0:ev.key==="End"?buttons.length-1:(index+step+buttons.length)%buttons.length;
      buttons[next].focus()
   };
   $("#caClose").onclick=()=>{preserve();dlg.close()};
   dlg.showModal();status(t("خواندن گزارش محلی…","Reading the saved report…"));
   try{
     const [snapshot]=await Promise.all([request("assist_overview"),window.aiHub?.refresh().catch(()=>null)]);if(!current()||turn!==ticket)return;
     overview=snapshot;status();toolPicker();
     dlg.querySelectorAll("[data-lab]").forEach(b=>b.onclick=()=>show(b.dataset.lab));
     show(where);
     if(!preset&&document.activeElement===$("#caClose"))$("#caPick").focus();
     if(preset){
       const valid=Object.entries(preset).filter(([k,v])=>v&&v!=="NaN"&&$("#ca"+k));
       if(!valid.length){status(t("اول داده‌های صفحه را وارد کن.","Enter something on the page first."),true);return}
       if(valid.some(([k,v])=>valOf(k)&&valOf(k)!==v)&&!confirm(t("فیلدهای مربوط در دستیار جایگزین شوند؟ متن صفحهٔ اصلی تغییر نمی‌کند.","Replace matching assistant fields? The source is unchanged.")))return;
       for(const [k,v] of valid)$("#ca"+k).value=v;
       if(preset.Comments)$("#caAudience")?.replaceChildren();
       if(preset.Facts||preset.Subject){delete flow.stories;$("#caStories")?.replaceChildren()}
       if(preset.minutes){delete flow.plan;$("#caSchedule")?.replaceChildren()}
       if(preset.CaptionText){delete flow.fixed;$("#caFixed")?.replaceChildren()}
       $("#ca"+valid[0][0]).focus();status(t("از صفحهٔ فعلی کپی شد. پیش از اجرا بازبینی کن.","Copied from this page. Review before running."))
     }
   }catch(err){if(current()&&turn===ticket)status(err.message,true)}
 }
 function writerFor(key){
   if(window.aiHub?.cloud(manual[key])&&!window.aiHub.options().includes(manual[key]))delete manual[key];
   return manual[key]??(key==="market"?"":window.aiHub?.preferred(key))??""
 }
 function show(key){
   preserve();turn++;tab=key;status();
   picked=writerFor(key);
   const body=$("#caBody");
   body.setAttribute("aria-label",tabs()[key]);
   for(const b of dlg.querySelectorAll("[data-lab]")){
     const active=b.dataset.lab===key;
     b.setAttribute("aria-pressed",String(active));b.tabIndex=active?0:-1
   }
   dlg.querySelector('[data-lab="'+key+'"]')?.scrollIntoView({block:"nearest",inline:"nearest"});
   const render={metrics,ask,comments,plan,trials,studio,memory,guide}[key];
   body.innerHTML=render?render():window.assistantExtras.render(key,{overview,flow,request,bind,task,t,e,btn,plain,field,nfield,notes,pair,box,actions,stat,stats,fields,valOf,checked,status,save,get picked(){return picked},get embedding(){return embedding},modelButtons,period,live:((id)=>()=>id===turn&&current())(turn),show,check});
   for(const [id,v] of Object.entries(drafts[key]||{})){
     const input=document.getElementById(id);if(input){if(input.type==="checkbox")input.checked=v;else input.value=v}
   }
   body.scrollTop=0;connect();
   if(!render)window.assistantExtras.connect(key);
   shortcuts()
 }
 function metrics(){
   const a=overview.analysis;
   if(!a)return box(t("شروع با داده‌های خودت","Start with your own data"),note(t("از نمای کلی آمار را دریافت کن یا فایل گزارش را وارد کن. برنامه، نظرها و حافظه بدون آمار هم کار می‌کنند.","Refresh or import a report from Overview. Plan, Comments and Memory also work without a report.")));
   const forecast=a.forecast;
   const m=a.movement;
   const formatRows=a.formats.map(v=>[format(v.format),num(v.n),num(v.views),num(v.known),num(v.gained),num(v.per1k)]);
   let html=stats(stat(a.scope==="channel"?t("بازدید کانال","Channel views"):t("بازدید ردیف‌ها","Listed views"),num(a.views)),
     stat(t("جذب کانال","Channel gains"),num(a.gained)),stat(t("ریزش کانال","Channel losses"),num(a.lost)),
     stat(t("روزهای دارای آمار","Days reported"),'<bdi dir="ltr">'+num(a.observed)+" / "+num(a.days)+'</bdi>'));
   if(a.daily.length)html+=box(t("آمار روزانه","Daily measures"),daily(a.daily));
   html+=box(t("تبدیل بازدید به مشترک","Subscriber yield"),
    (formatRows.length?table(t(["قالب","تعداد","بازدید","دارای جذب ثبت‌شده","جذب","جذب در هزار"],["Format","Uploads","Views","Measured","Gained","Gained / 1k"]),formatRows):note(t("قالب مشخصی ثبت نشده.","No known formats.")))+
    note(t("نرخ فقط از ویدیوهای دارای بازدید و آمار جذب محاسبه می‌شود. یک نفر ممکن است چند بازدید داشته باشد.","Rate uses only uploads with measured gains and positive views. Views are not unique viewers.")));
   html+=pair(box(t("تغییر نسبت به دورهٔ قبل","Previous period"),
    m.issue?note(t("برای این مقایسه دو دورهٔ کامل، متوالی و هم‌اندازه از یک منبع لازم است.","Two complete adjacent periods of equal size from one source are required.")):
    stat(t("تغییر بازدید","View change"),num(m.delta)+" · "+num(m.changePct,"%"))+
    m.declines.map(x=>`<p><bdi>${e(x.title)}</bdi> · ${num(x.delta)}</p>`+x.hints.map(h=>note(({ctr:t("نرخ کلیک","CTR"),impressions:t("نمایش","Impressions"),avg_pct:t("درصد تماشا","Viewed %")})[h.metric]+"  "+nice(h.before)+" → "+nice(h.after))).join("")).join("")+
    note(t("هم‌زمانی افت، علت قطعی نیست. تغییر خارج از ردیف‌های مشترک ","Coincidence is not causation. Change outside common rows ")+nice(m.unmatched))),
    box(t("سناریوی ۳۰ روز آینده","Next 30 days"),
      forecast.issue?note(t("حداقل ۱۴ روز متوالی جذب و ریزش لازم است. تعداد فعلی ","Requires 14 consecutive days of gains and losses. Available ")+nice(forecast.n)):
      stat(t("میانهٔ تغییر خالص","Median net change"),num(forecast.p50))+
      note(t("صدک ۱۰ تا ۹۰، با بازنمونه‌گیری هفت‌روزه از ","10th–90th percentile, sampling seven-day blocks across ")+nice(forecast.n)+t(" روز"," days"))+
      `<bdi>${num(forecast.p10)} → ${num(forecast.p90)}</bdi>`+note(t("بر اساس تکرار الگوی قبلی است و تضمین رشد نیست.","Assumes past patterns recur. Growth is not guaranteed."))));
   return html+box(t("فرصت‌های آرشیو","Archive opportunities"),a.revive.length?a.revive.map(r=>plain(r.title)+
     note((r.action==="cover"?t("آزمایش کاور با همان عنوان، نرخ کلیک","Test a cover, hold title constant. CTR"):t("ساخت ادامه، جذب به هزار","Try a sequel. Gains / 1k"))+" · "+nice(r.value)+" / "+t("میانه","median")+" "+nice(r.baseline)+" · n="+r.sample)).join(""):
      note(t("برای ویدیوهای قدیمی‌تر از ۳۰ روز، هنوز نمونهٔ کافی یا نشانهٔ قوی نداریم.","No strong evidence yet for uploads at least 30 days old.")))
 }
 function daily(rows){
   return actions(...["views","gain","loss"].map((k,i)=>`<button type="button" data-series="${k}" aria-pressed="${k==="views"}">${t(["بازدید","جذب","ریزش"],["Views","Gained","Lost"])[i]}</button>`))+
     '<div class="caTimeline"></div><div id="caDay" aria-live="polite"></div>'
 }
 function plot(key){
   const rows=overview.analysis.daily;
   const peak=Math.max(1,...rows.map(r=>r[key]||0));
   const chart=$("#caBody .caTimeline");
   const bars=rows.map((r,i)=>{
     const gap=i>0?Math.round((Date.parse(r.date)-Date.parse(rows[i-1].date))/86400000)-1:0;
     const missing=gap>0?`<bdi class="caGap" aria-label="${nice(gap)} ${t("روز خالی","missing days")}">+${nice(gap)}d</bdi>`:"";
     const label=e(r.date)+" · "+nice(r[key]);
     return missing+`<button type="button" data-day="${i}" aria-label="${label}" title="${label}" aria-pressed="false">${r[key]==null?"—":`<span style="height:${Math.max(3,100*r[key]/peak)}%"></span>`}</button>`
   });
   chart.innerHTML=bars.join("");
   for(const b of dlg.querySelectorAll("[data-series]")){
     b.setAttribute("aria-pressed",String(key===b.dataset.series));
     b.onclick=()=>plot(b.dataset.series)
   }
   for(const b of chart.querySelectorAll("[data-day]")){
     b.onclick=b.onfocus=b.onmouseenter=()=>readDay(+b.dataset.day);
     b.onkeydown=ev=>{
       const i=+b.dataset.day,n=({ArrowRight:i+1,ArrowLeft:i-1,Home:0,End:rows.length-1})[ev.key];
       if(n===undefined)return;ev.preventDefault();chart.querySelector('[data-day="'+n+'"]')?.focus()
     }
   }
   chart.scrollLeft=chart.scrollWidth;readDay(rows.length-1)
 }
 function readDay(i){
   const d=overview.analysis.daily[i];
   $("#caDay").innerHTML=`<bdi>${e(d.date)}</bdi> · ${t("بازدید","Views")} ${num(d.views)} · ${t("جذب","Gains")} ${num(d.gain)} · ${t("ریزش","Losses")} ${num(d.loss)}`;
   for(const b of dlg.querySelectorAll("[data-day]"))b.setAttribute("aria-pressed",String(Number(b.dataset.day)===i))
 }
 const hubButton=()=>window.aiHub?btn("Hub",t("مرکز هوش مصنوعی","AI Hub")):"";
 function modelButtons(){
   return actions(btn("Models",t("پیدا کردن مدل محلی","Find local models")),["ask","market"].includes(tab)?"":hubButton(),
    `<span id="caSelected">${e(window.aiHub?.label(picked)||picked||t("بدون مدل","No model"))}${embedding?" · "+e(embedding):""}</span>`)+
    '<div id="caChoices">'+models()+'</div>'
 }
 function models(){
   const remote=tab==="market"?[]:window.aiHub?.options()||[];
   return remote.map(m=>`<section class="caEngine">${actions(`<bdi>${e(window.aiHub.label(m))}</bdi>`,
     `<button type="button" data-cloud="${e(m)}" aria-pressed="${m===picked}">${t("متن","Text")}</button>`)}<small>${t("ابری · بازبینی متن قبل از هر ارسال","Cloud · review before sending")}</small></section>`).join("")+modelList.map((m,i)=>{
     const text=textOnly.includes(m),vectors=embeddingOnly.includes(m);
     const desc=vectors?t("مدل انگلیسی با واژه‌نامهٔ محدود فارسی. عبارت‌های ناشناخته با واژه‌ها مقایسه می‌شوند.","English encoder with a limited Persian glossary. Unsupported terms use word matching."):
       text?t("اجرای محلی به‌ازای هر درخواست. بارگیری مدل ممکن است یک دقیقه طول بکشد.","One local run per request. Loading can take a minute."):t("مدل نصب‌شدهٔ Ollama","Installed Ollama model");
     return `<section class="caEngine">`+actions(`<bdi>${e(m)}</bdi>`,
        vectors?"":`<button data-llm="${i}" aria-pressed="${m===picked}">${t("متن","Text")}</button>`,
        text?"":`<button data-embed="${i}" aria-pressed="${m===embedding}">${t("تطبیق معنایی","Embeddings")}</button>`)+`<small>${desc}</small></section>`
   }).join("")
 }
 function modelEvents(){
   const redraw=()=>{$("#caSelected").textContent=(window.aiHub?.label(picked)||picked||t("بدون مدل","No model"))+(embedding?" · "+embedding:"");$("#caChoices").innerHTML=models();modelEvents()};
   dlg.querySelectorAll("[data-llm],[data-cloud]").forEach(b=>b.onclick=()=>{const name=b.dataset.cloud||modelList[b.dataset.llm];picked=manual[tab]=picked===name?"":name;redraw()});
   dlg.querySelectorAll("[data-embed]").forEach(b=>b.onclick=()=>{const name=modelList[b.dataset.embed];embedding=embedding===name?"":name;redraw()})
 }
 function ask(){
   return box(t("از گزارش بپرس","Ask about the report"),
    (flow.speech?'<div class="caVoiceReview">'+plain(t("پیوست برای سؤال چندبخشی · ","Attached to multi-part requests · ")+flow.speech.title)+note(t("نمونه‌هایی از اول، وسط و پایان متن در ورودی مدل انتخابی قرار می‌گیرند.","The selected model receives excerpts from the beginning, middle and end."))+actions(btn("ForgetVoice",t("برداشتن پیوست","Detach transcript")))+'</div>':"")+
    note(t("بدون مدل، در عنوان‌ها جست‌وجو و شاخص‌های گزارش رو مقایسه می‌کنم. برای مدل ابری، متن و اطلاعات انتخاب‌شده رو قبل از ارسال بررسی کن.","Without a model I search titles and rank metrics. For cloud models review the selected data before sending."))+
    modelButtons()+`<div class="caChat" id="caThread" aria-live="polite">${thread.map(bubble).join("")}</div>`+
    notes("Question",t("سؤال تو","Question"),"",3)+actions(btn("Ask",t("پرسیدن","Ask"),true),
      btn("BriefSample",t("نمونه سؤال از آمار تا سناریو","Try a report-to-script question")),btn("ClearThread",t("پاک کردن گفت‌وگو","Clear chat")),hubButton())+
    check("UseStories",t("در سناریونویسی، نمونهٔ روایت‌ها و موضوع‌های قبلی را با مدل انتخابی بررسی کن","Use channel excerpts and screen for repeated topics in script briefs"))+
    note(t("گفت‌وگو در حافظهٔ همین برگه می‌ماند. متن مدل پیش‌نویس است. آمار زیر هر پاسخ مستقیم از گزارش می‌آید.","Chat stays in this tab. Generated answers are drafts. Listed values come from the selected report.")))
 }
 const briefQuestion=()=>t("آمار کانالم رو بررسی کن، بگو چرا بعضی شورت‌ها بازدید بیشتری گرفتن و برای ویدیوی بعدی سه موضوع پیشنهاد بده. برای بهترین موضوع هم سناریو، عنوان، کپشن، هشتگ و ایدهٔ تامبنیل آماده کن.","Review my Shorts. Why might some have more views? Suggest three topics, then write a script, title, caption, hashtags and thumbnail idea for the first one.");
 function briefBubble(row,index){
   const b=row.brief,s=b.stats,d=b.draft;
   const source=s?stats(
     stat(s.format==="short"?t("شورت‌ها","Shorts"):t("ویدیوهای بلند","Long videos"),num(s.count)),
     stat(t("بازدید گروه","Group views"),num(s.views)),
     stat(t("میانهٔ بازدید","Median views"),num(s.median))):"";
   const analysis=b.facts?'<section class="caFacts"><h4>'+t("محاسبه از گزارش انتخابی","Selected report")+'</h4>'+source+plain(b.facts)+'</section>':"";
   const evidence=row.refs.length?'<details><summary>'+t("ردیف‌های گزارش به ترتیب بازدید","Report rows by views")+' · '+row.refs.length+'</summary>'+
    table(t(["ویدیو","بازدید","میانگین مشاهده","جذب مشترک"],["Upload","Views","Avg. viewed","Gained"]),
      row.refs.map(r=>["<bdi>["+e(r.ref)+"]</bdi> "+e(r.title),num(r.views),num(r.avg_pct,"%"),num(r.gained)]))+'</details>':"";
   const draft=d?'<section class="caCreative"><h4>'+t("پیش‌نویس برای بازبینی","Draft for review")+'</h4><small>'+e(row.model)+' · '+
      t("شماره‌ها به ردیف‌های گزارش اشاره دارند. برداشت مدل و درستی محتوای آموزشی را بررسی کن.","References point to report rows. Review the interpretation and teaching content.")+'</small>'+
      b.sections.map(item=>'<div class="caPart"><b>'+e(item.heading)+'</b>'+plain(item.text)+'</div>').join("")+'</section>':"";
   return '<article class="caBrief"><strong>'+e(row.q)+'</strong>'+analysis+evidence+draft+
      (b.notice?plain(b.notice):"")+(s?actions(btn("BriefFile"+index,t("ذخیرهٔ پاسخ با منابع","Save answer with sources"))):"")+'</article>'
 }
 function briefDownloads(){
   thread.forEach((row,index)=>{
     if(!row.brief?.stats)return;
     bind("BriefFile"+index,()=>{
       const sources=row.refs.map(r=>"["+r.ref+"] "+r.title+"\n"+t("بازدید ","Views ")+r.views+
         " · "+t("میانگین مشاهده ","Avg. viewed ")+(r.avg_pct==null?"—":Number(r.avg_pct.toFixed(2))+"%")+
         " · "+t("جذب مشترک ","Subscribers gained ")+(r.gained??"—"));
       const content=[row.q,row.a,row.model?t("پیش‌نویس برای بازبینی · ","Draft for review · ")+row.model:"",
         t("ردیف‌های گزارش","Report rows"),...sources].filter(Boolean).join("\n\n");
       window.assistantExtras.download("channel-brief-"+row.scope.end+".txt","\ufeff"+content)
     })
   })
 }
 function bubble(row,index){
   if(row.brief)return briefBubble(row,index);
   return `<article><strong>${e(row.q)}</strong>${plain(row.a)}<small>${e(row.model||t("گزارش محلی","Local report"))}</small>`+
    (row.info?.basis==="draft"?`<small class="caScope">${t("ارجاع‌ها با گزارش تطبیق دارند. پیشنهاد مدل نیاز به ارزیابی تو دارد.","Citations matched the report. Review the model’s suggestion before using it.")}</small>`:"")+
    (row.info?`<small class="caScope">${t("کل ویدیوها","Total uploads")} ${num(row.info.total)} · ${t("سنجش معنایی","Encoded")} ${num(row.info.embedded)} · ${row.metric?t("مقایسه با دادهٔ معتبر","Compared with values"):t("تطبیق","Matches")} ${num(row.info.compared)}</small>`:"")+
    (row.refs.length?`<details><summary>${t("شواهد گزارش","Report evidence")} · ${row.refs.length}</summary>`+
       table(t(["ویدیو","بازدید","جذب","تماشا · ساعت","نرخ کلیک"],["Video","Views","Gained","Hours","CTR"]),row.refs.map(r=>["["+r.ref+"] "+e(r.title),num(r.views),num(r.gained),num(r.hours),num(r.ctr,"%")]))+"</details>":"")+"</article>"
 }
 function comments(){
  return box(t("شنیدن صدای مخاطب","Listen to your audience"),
    (batch?note(t("پاسخ‌های دریافت‌شده ","Replies read ")+nice(batch.replies)+" · "+(batch.partial?t("پوشش ناقص","Partial coverage"):t("پایان صفحه‌ها","Last page reached")))+
      `<details><summary>${t("خواندن گفتگوها","Browse threads")}</summary>${batch.threads.map(r=>plain(r.text)+r.replies.map(x=>`<blockquote>${plain(x)}</blockquote>`).join("")).join("")}</details>`:
      note(t("هر نظر را در یک خط بگذار. در متن دستی تعداد پاسخ‌ها نامعلوم است. برای دریافت از یوتیوب، در نمای کلی «نظرها و پاسخ‌ها» را بزن.","Paste one comment per line. Reply counts are unknown for pasted text. Select Threads and replies from Overview to fetch them."))+
      notes("Comments",t("متن نظرات","Comments"),"",5))+
      modelButtons()+actions(btn("Analyze",t("تحلیل محلی","Analyze locally"),true),batch?btn("Paste",t("ورود دستی","Paste text")):"")+
      note(t("احساس و هرزنامه برآورد واژگانی هستند. «بدون پاسخ» فقط وقتی نشان داده می‌شود که شمار پاسخ‌های عمومی صفر باشد.","Sentiment and spam flags use text rules. Unanswered means a known public reply count of zero.")))+
    `<div id="caAudience">${flow.comments?audience(flow.comments):""}</div>`
 }
 function audience(r){
  const flags={positive:t("مثبت","Positive"),negative:t("منفی","Negative"),neutral:t("خنثی","Neutral"),link:t("لینک","Link"),promotion:t("تبلیغ","Promotion"),duplicate:t("تکراری","Repeated"),repeat:t("تکرار متن","Repetition")};
  return stats(stat(t("نظرها","Comments"),num(r.items.length)),stat(t("بدون پاسخ","Unanswered"),num(r.noReplies)),stat(t("وضعیت نامعلوم","Unknown replies"),num(r.unknown)),stat(t("نیازمند بازبینی","Review"),num(r.flags)))+
    box(t("ایده از سؤال‌ها و درخواست‌ها","Ideas from audience requests"),(r.groups.map((g,i)=>`<div class="caIdea">${plain(g.topic)}<small>${num(g.count)} ${t("اشاره","mentions")} · ${num(g.unanswered)} ${t("بدون پاسخ","unanswered")}</small>
     <button type="button" data-idea="${i}">${t("کپی ایده","Copy idea")}</button></div>`).join("")||note(t("درخواستی شناسایی نشد.","No request found.")))+
     note(t("ورودی‌های دارای پرچم از ایده‌سازی کنار گذاشته شدند. تعداد متن‌های بررسی‌شده با مدل معنایی ","Flagged comments excluded from ideas. Embedded entries ")+nice(r.embedded)))+
    box(t("مرور و پاسخ پیشنهادی","Review and draft replies"),notes("Facts",t("نکات تأییدشده برای پاسخ","Verified facts for replies"),"",2)+
      r.items.map((row,i)=>`<article>${plain(row.text)}<small>${e([row.sentiment,...row.flags].map(x=>flags[x]).join(" · "))}${row.needsReply?" · "+t("بدون پاسخ","Unanswered"):""}</small>
      <button type="button" data-reply="${i}">${t("پیش‌نویس پاسخ","Draft reply")}</button><div id="caReply${i}"></div></article>`).join("")+note(t("هیچ پاسخی ارسال نمی‌شود.","No reply is sent.")))
 }
 function commentEvents(){
   dlg.querySelectorAll("[data-idea]").forEach(b=>b.onclick=()=>task(b,async()=>{
    await navigator.clipboard.writeText(flow.comments.groups[b.dataset.idea].topic);status(t("کپی شد","Copied"))
   }));
   dlg.querySelectorAll("[data-reply]").forEach(b=>b.onclick=()=>task(b,async()=>{
    const i=b.dataset.reply,to=$("#caReply"+i);
    const r=await request("assist_reply",{text:flow.comments.items[i].text,model:picked,notes:valOf("Facts")});
    if(to.isConnected)to.innerHTML=plain(r.text)+note(picked?t("نسخهٔ پیشنهادی مدل","Model draft"):t("پیش‌نویس مبتنی بر لحن و نکات واردشده","Draft built from voice preferences and supplied notes"))
   }))
 }
 function plan(){
  return box(t("هدف خالص ۹۰روزه","90-day net growth target"),
   pair(field("start",t("روز شروع","Start date"),data.today,"date"),nfield("goal",t("تعداد مشترک هدف","Net subscribers"),100),
        nfield("minutes",t("زمان هفتگی · دقیقه","Weekly minutes"),480),nfield("short",t("زمان هر شورت · دقیقه","Minutes per Short"),60),
        nfield("long",t("زمان هر ویدیوی بلند · دقیقه","Minutes per long video"),240))+
   actions(btn("Plan",t("چیدن برنامه","Build plan"),true))+`<div id="caSchedule">${flow.plan||""}</div>`)+
   box(t("بازده پروژه","Project return"),
    pair(nfield("hours",t("ساعت کار","Hours worked")),nfield("gained",t("جذب منتسب","Attributed gains")),nfield("views",t("بازدید","Views")),
     nfield("cost",t("کل هزینه","Total cost")),nfield("revenue",t("درآمد با همان واحد","Revenue in same currency")))+actions(btn("Roi",t("محاسبه","Calculate")))+`<div id="caReturn">${flow.roi||""}</div>`)
 }
 function schedule(r){
  return note((r.preferred?t("اولویت براساس میانهٔ جذب در دقیقه از زمان فرضی تولید","Priority by median gains per assumed production minute")+" · "+format(r.preferred):
      t("نمونهٔ قابل مقایسه کافی نیست یا نرخ‌ها برابرند. ترکیب آزمایشی چرخشی است.","Insufficient evidence or tied rates. Alternating trial mix."))+" · "+
      t("این برنامه ظرفیت‌سنجی است و پیش‌بینی جذب نیست.","Capacity plan only. No growth prediction."))+
   table(t(["روز","شورت","بلند","دقیقه","هدف خالص"],["Days","Shorts","Long","Minutes","Net goal"]),r.horizons.map(m=>[num(m.days),num(m.short),num(m.long),num(m.minutes),num(m.target)]))+
   (r.schedule.length?`<details><summary>${t("تقویم پیشنهادی","Suggested calendar")}</summary>`+
   table(t(["روز","قالب","دقیقه"],["Date","Format","Minutes"]),r.schedule.map(x=>[e(x.date),format(x.format),num(x.minutes)]))+"</details>":
   note(t("زمان هفتگی برای ساخت یک ویدیو هم کافی نیست.","Insufficient weekly time for either format.")))
 }
 function check(key,label){return `<label class="caCheck"><input type="checkbox" id="ca${key}">${e(label)}</label>`}
 function trials(){
  const labels={observed:t("مقایسهٔ مشاهده‌ای","Observational only"),uncertain:t("نتیجه نامشخص","Inconclusive"),a:t("برتری محتمل A","A favored"),b:t("برتری محتمل B","B favored")};
  return box(t("ثبت نتیجهٔ آزمایش A/B","Record A/B observations"),
   note(t("نتایج هم‌دوره با یک متغیر. برای تخصیص تصادفی، فاصله‌های ویلسون ۹۵٪ را مقایسه می‌کنیم. این ثبت محلی است.","Compare the same period with one change. Randomized tests compare 95% Wilson intervals. Local records only."))+
   field("title",t("ویدیو یا آزمایش","Video or test"))+
   pair(field("start",t("از","From"),data.today,"date"),field("end",t("تا","To"),data.today,"date"))+
   check("cover",t("متغیر آزمایش کاور است؛ در غیر این صورت عنوان است.","Cover test (otherwise title)"))+
   pair(...["a","b"].map(k=>`<div>${field(k,t("نسخهٔ ","Variant ")+k.toUpperCase())}${nfield(k+"n",t("نمایش","Impressions"))}${nfield(k+"k",t("کلیک","Clicks"))}</div>`))+
   check("randomized",t("نمایش‌ها به‌صورت تصادفی بین دو نسخه تقسیم شده‌اند.","Impressions were assigned randomly."))+
   actions(btn("Trial",t("ثبت محلی نتیجه","Save result locally"),true)))+
   overview.state.trials.slice().reverse().map(r=>box(r.title,note((r.kind==="title"?t("عنوان","Title"):t("کاور","Cover"))+" · "+r.start+" → "+r.end)+
    table(t(["نسخه","کلیک","نمایش","نرخ کلیک","بازهٔ ۹۵٪"],["Variant","Clicks","Impressions","CTR","95% interval"]),r.arms.map(x=>[e(x.name),num(x.clicks),num(x.views),num(x.ctr,"%"),e(x.interval.map(nice).join(" – "))]))+
    plain(labels[r.result]+" · "+nice(r.delta)+t(" واحد درصد"," percentage points")))).join("")
 }
 function studio(){
   if(!period)return box(t("انتخاب گزارش","Report required"),note(t("اول در نمای کلی گزارشی انتخاب کن.","Choose a report in Overview.")));
   const r=overview.state.studio[period]||{};
   const form=(k,label)=>nfield(k,label,r[k]??"");
   const titles={publicHours:t("ساعت واجد شرایط","Eligible watch hours"),publicShorts:t("بازدید واجد شرایط شورت","Eligible Shorts views"),subs:t("مشترک","Subscribers")};
   return box(t("دادهٔ دستی از استودیو","Manual Studio observations"),
    note(t("برای همین بازه و با واحد پول یکسان ثبت کن. مقدار خالی ناشناخته می‌ماند. درآمد و نمایش تبلیغ از ورود دستی است.","Enter figures for this period in one currency. Blanks stay unknown. Revenue and ad data are manually supplied."))+
    pair(field("observed",t("تاریخ مشاهده","Observed on"),r.observed||data.today,"date"),field("currency",t("واحد پول","Currency"),r.currency||""),
      form("new",t("بینندهٔ جدید","New viewers")),form("returning",t("بینندهٔ بازگشتی","Returning viewers")),
      form("revenue",t("درآمد تخمینی","Estimated revenue")),form("plays",t("بازدید مبنای RPM","Views used for RPM")),
      form("adCost",t("مبلغ ناخالص پرداختی تبلیغ‌دهنده","Gross advertiser spend")),form("adPlays",t("پخش درآمدزا","Monetized playbacks")))+
    `<h4>${t("مقادیر و هدف‌ها از بخش Earn","Actuals and targets from Earn")}</h4>`+
    note(t("فقط پیشرفت معیارها را نشان می‌دهد. شرایط پذیرش را از خود استودیو بررسی کن.","Tracks progress only. Check eligibility in Studio."))+
    pair(...Object.entries(titles).flatMap(([k,v],i)=>[form(k,v),form(["targetHours","targetShorts","targetSubs"][i],t("هدف ","Target ")+v)]))+
    (r.observed?check("replace",t("مقادیر قبلی این بازه جایگزین شوند.","Replace this period’s previous entry.")):"")+
    actions(btn("Studio",t("ذخیرهٔ محلی","Save locally"),true)))+
    (r.observed?box(t("جمع‌بندی","Summary"),stats(stat("RPM · "+(r.currency||""),num(r.rpm)),stat("Playback CPM · "+(r.currency||""),num(r.playbackCpm)))+
    Object.entries(r.progress).map(([k,v])=>stat(titles[k],num(v.percent,"%"),t("باقی‌مانده ","Remaining ")+nice(v.remaining))).join("")):"")
 }
 const storyChoices=()=> {
   const s=overview.story;
   return (s.items.length?'<h4>'+t("متن‌های افزوده‌شده","Added transcripts")+'</h4>'+s.items.map((v,i)=>
     '<div class="caStoryItem">'+plain(v.title)+btn("RemoveStory"+i,t("برداشتن متن","Remove copy"))+'</div>').join(""):"")+
    (s.topics.length?'<h4>'+t("موضوع‌های رزروشده","Reserved topics")+'</h4>'+s.topics.map((v,i)=>
     '<div class="caStoryItem">'+plain(v)+btn("ReleaseStory"+i,t("آزاد کردن","Release"))+'</div>').join(""):"")
 };
 function storyBox(){
   const s=overview.story;
   return box(t("حافظهٔ محتوا و مقایسهٔ روایت‌ها","Content memory & storytelling"),
      note(t("عنوان‌ها و متن‌های همین کانال در همهٔ بازه‌ها یک بار شمارش می‌شوند. آمار فقط از بازهٔ انتخابی است. برای افزودن متن به «کنترل ویدیو» برو.","Titles and transcripts are deduplicated across this channel’s reports. Metrics use the selected period only. Add transcripts in Media check."))+
      field("StoryQuery",t("موضوع یا جمله برای بررسی تکرار","Topic or sentence to check"))+
      actions(btn("CompareShort",t("بررسی شورت‌ها","Check Shorts"),true),btn("CompareLong",t("بررسی ویدیوهای بلند","Check long videos")),
              btn("ReserveStory",t("رزرو موضوع","Reserve topic")))+
      '<div id="caStories" class="caVoiceReview" aria-live="polite"></div>'+
      '<details><summary>'+t("مدیریت متن‌ها و موضوع‌های رزروشده","Manage added transcripts and reservations")+'</summary>'+
      note(t("برداشتن متن فقط نسخهٔ حافظه را حذف می‌کند. زیرنویس آرشیو و گزارش اصلی باقی می‌مانند.","Removing a copy leaves the original archive and report intact."))+
      '<div id="caSavedStories">'+storyChoices()+'</div></details>')+
      (s.enabled?box(t("فرهنگ واژه‌های پوکر","Poker vocabulary"),
       note(nice(s.builtins)+t(" پیشنهاد پایه · هر سطر یک جفت واژه، مثلاً پاکر = پوکر. هنگام بازبینی هر اصلاح را جداگانه انتخاب کن."," built-in substitutions. Add one pair per line using = and review each occurrence."))+
       notes("StoryTerms",t("واژه‌های اختصاصی این کانال","Channel vocabulary"),s.terms,3)+actions(btn("SaveTerms",t("ذخیرهٔ واژه‌ها","Save vocabulary")))):"")
 }
 function paintStories(r){
    const c=r.comparison,s=c.style;
    const percent=n=>n==null?"—":nice(n)+"%";
    const seconds=n=>nice(n)+t(" ثانیه"," s");
    const flag=(x,a,b)=>x===null?"—":(x?a:b);
    const line=x=>'<section><b>'+e(x.title)+'</b>'+plain([x.published||"—",seconds(x.seconds),nice(x.views)+t(" بازدید"," views"),
      t("میانگین مشاهده ","Avg. viewed ")+percent(x.avg)].join(" · "))+plain(x.intro||t("شروع زمان‌دار موجود نیست.","No timed opening."))+
      note([flag(x.question,t("نشانهٔ سؤال","Question cue"),t("بدون نشانهٔ سؤال","No question cue")),
      x.example===null?t("نشانهٔ مثال یافت نشد","No example cue"):t("مثال در ","Example at ")+seconds(x.example),
      t("واژه در دقیقه ","Words/min ")+nice(x.rate)].join(" · "))+'</section>';
    const graph=x=>{
      const g=x.curve,d=g.drop;
      return '<section><b>'+e(x.title)+'</b>'+plain(g.samples.map(([a,v])=>seconds(a)+" · "+percent(v)).join("   /   "))+
       (d?plain(t("افت پایدار از ","Sustained decline from ")+seconds(d.start)+t(" تا "," to ")+seconds(d.end)+" · "+nice(Math.abs(d.pp))+t(" واحد درصد"," pp"))+
        plain(d.text||t("در این بازه قطعه‌ای شروع نشده.","No cue starts in this span.")):note(t("افت پایدار پیدا نشد.","No sustained decline found.")))+
       note(nice(g.count)+t(" نمونهٔ واقعی. افت و متن هم‌زمان‌اند و علت مشخص نیست."," observed samples. Timing does not imply causation.")+
         (g.over?t(" بازپخش می‌تواند درصد بالای صد ایجاد کند."," Replays can exceed 100%."):""))+'</section>'
    };
    const types={title:t("عنوان","Title"),speech:t("روایت","Narration"),held:t("رزرو","Reserved"),profile:t("پروفایل","Profile"),feedback:t("بازخورد","Feedback")};
    const cards=r.matches.map(x=>'<section><b>'+e(types[x.kind])+' · '+(x.duplicate?t("احتمال تکرار زیاد","Likely reuse"):t("ارتباط واژگانی","Related terms"))+'</b>'+
     plain(x.title)+(x.kind==="speech"?plain((x.at==null?"":seconds(x.at)+" · ")+x.quote):"")+'</section>').join("");
    return stats(stat(t("ویدیوی یکتا","Unique uploads"),nice(r.uploads)),stat(t("متن در حافظه","Transcripts"),nice(r.captions)),stat(t("نمودار این قالب","Matched curves"),nice(c.curves)))+
     (r.query?'<h4>'+t("جست‌وجو در کل حافظه","Search all content")+'</h4>'+plain(r.query)+(cards||note(t("شباهت واژگانی بارزی نبود. معنی و زاویه را هم بررسی کن.","No close lexical match. Check the angle manually."))):"")+
     '<h4>'+e((c.format==="short"?t("شورت","Shorts"):t("ویدیوهای بلند","Long videos"))+" · "+c.start+" / "+c.end+" · "+c.source)+'</h4>'+
     stats(stat(t("شروع دارای سؤال","Question cues"),nice(s.questions)+" / "+nice(s.openings)),stat(t("نشانهٔ تمرین در پایان","Exercise cues"),nice(s.exercises)+" / "+nice(s.openings)),stat(t("میانهٔ واژه در دقیقه","Median words/min"),nice(s.wpm)))+
     note(t("نشانه‌ها واژگانی‌اند. سرعت از متن‌های دارای پوشش زمانی کافی محاسبه می‌شود. ","Markers use keywords. Pace requires sufficient timed coverage. ")+nice(s.rates)+t(" متن"," texts"))+
     (c.pair?'<div class="caStoryPair">'+c.pair.map(i=>line(c.rows[i])).join("")+'</div>':"")+
     plain(c.summary)+note(nice(c.eligible)+t(" ویدیوی دارای متن، تاریخ، هر دو شاخص و دست‌کم ۳۰ بازدید. از نمونه‌های با اختلاف مدت تا ۲۵٪، اول ویدیویی با بازدید و میانگین مشاهدهٔ بالاتر می‌آید. سن انتشار و موضوع یکسان نیستند. این مقایسه علت را ثابت نمی‌کند."," eligible uploads with text, dates, both metrics and at least 30 views. Pairs differ by at most 25% in duration. The first leads on both measures. Age and topics may differ."))+
     '<h4>'+t("ماندگاری در طول ویدیو","Timed retention")+'</h4>'+
     (c.curves?c.rows.filter(x=>x.curve).map(graph).join(""):note(t("برای این گروه نمودار معتبری در بازه موجود نیست.","No matching curve in this period.")))+
     note(t("میانگین مشاهده، درصد تماشای کل ویدیو است. مقدار لحظه‌ای فقط با نمودار همان ویدیو و بازه نمایش داده می‌شود.","Average viewed summarizes the entire upload. Timed values require a curve for that upload and interval."))+
     '<h4>'+t("پیشنهاد آزمایش","Suggested test")+'</h4>'+plain(c.test)+
     actions(btn("StoryAsk",t("سناریو با سبک کانال","Draft in channel style"),true))+
     '<details><summary>'+t("همهٔ ویدیوهای این گروه","All uploads in this group")+' · '+nice(c.rows.length)+'</summary>'+c.rows.map(line).join("")+'</details>'
 }
 function storyEvents(){
   const el=$("#caStories");if(!el)return;
   let seq=0;
   const update=async(op,more,ticket)=>{
     const next=await request("assist_story_edit",{op,revision:overview.story.revision,...more});
     if(ticket!==turn)return;
     overview.story=next;seq++;el.replaceChildren();$("#caSavedStories").innerHTML=storyChoices();manage();
     status(t("فقط در حافظهٔ خصوصی همین کانال ذخیره شد.","Saved to this channel’s private memory."))
   };
   const manage=()=>{
     overview.story.items.forEach((v,i)=>bind("RemoveStory"+i,async(_,ticket)=>{
       if(confirm(t("نسخهٔ افزوده‌شده از حافظه برداشته شود؟","Remove this copy from memory?")))await update("forget",{video:v.id,confirmed:true},ticket)
     }));
     overview.story.topics.forEach((topic,i)=>bind("ReleaseStory"+i,(_,ticket)=>update("release",{topic},ticket)))
   };
   manage();
   bind("SaveTerms",(_,ticket)=>update("terms",{terms:valOf("StoryTerms")},ticket));
   bind("ReserveStory",(_,ticket)=>update("reserve",{topic:valOf("StoryQuery")},ticket));
   for(const format of ["short","long"])bind(format==="short"?"CompareShort":"CompareLong",async(_,ticket)=>{
     const id=++seq,topic=valOf("StoryQuery"),r=await request("assist_story",{format,topic});
     if(ticket!==turn||id!==seq)return;
     if(r.memory.revision!==overview.story.revision)throw Error(t("حافظه تغییر کرده. دستیار را دوباره باز کن.","Reopen the assistant to refresh memory."));
     el.innerHTML=paintStories({...r,query:topic});
     bind("StoryAsk",()=>{
       if(flow.speech?.format&&flow.speech.format!==format)throw Error(t("اول پیوست قالب دیگر را در پرسش بردار.","Detach the other format first."));
       show("ask");$("#caUseStories").checked=true;
       const q=$("#caQuestion");
       if(!q.value.trim())q.value=format==="short"?briefQuestion():t("آمار ویدیوهای بلند رو بررسی کن و سه موضوع تازه، عنوان، سناریو، کپشن، هشتگ و طرح کاور بده.","Review long videos and suggest three fresh topics, script, title, caption, hashtags and thumbnail.");
       q.focus()
     });
     el.scrollIntoView({block:"start"})
   })
 }
 function memory(){
  const s=overview.style,m=overview.state;
  return storyBox()+box(t("حافظهٔ خصوصی همین کانال","This channel’s private memory"),
   notes("Notes",t("ترجیح‌ها و دستورهای تحریریه","Editorial preferences"),m.notes)+
   notes("Sample",t("نمونهٔ روایت خودت برای تحلیل سبک","Your writing sample"),m.sample,5)+
   actions(btn("Save",t("ذخیرهٔ حافظه","Save memory"),true),btn("Clear",t("پاک کردن حافظه","Clear memory"))))+
   box(t("حوزهٔ کانال","Channel domain"),note(t("برای کانال‌های چندموضوعی گزینهٔ عمومی، پیشنهادهای تخصصی پوکر را خاموش می‌کند. تغییر روی تحلیل‌های بعدی اثر دارد.","General mode disables poker-specific suggestions for mixed channels. Applies to subsequent analyses."))+
    actions(...["auto","general","poker"].map((k,i)=>`<button type="button" aria-pressed="${overview.domain===k}" data-domain="${k}">${t(["تشخیص خودکار","عمومی","پوکر"],["Auto","General","Poker"])[i]}</button>`)))+
   box(t("الگوی سبک","Style profile"),stats(stat(t("عنوان","Titles"),num(s.count)),stat(t("میانهٔ کلمات عنوان","Median title words"),num(s.length)),
    stat(t("عنوان پرسشی","Question titles"),num(s.questions)),stat(t("میانهٔ کلمات جمله","Median sentence words"),num(s.sentence)))+plain(s.terms.join(" · "))+plain(s.intro))+
   box(t("یادداشت دربارهٔ پیشنهادها","Suggestion feedback"),field("Topic",t("موضوع","Topic"))+actions(btn("Good",t("مفید بود","Helpful")),btn("Skip",t("کنار بگذار","Skip")))+
    m.decisions.slice(-10).reverse().map(r=>plain((r.result==="skip"?"− ":"+ ")+r.topic)).join(""))
 }
 async function save(op,params,reset=false){
   const ticket=turn;
   const update=await request("assist_save",{op,revision:overview.state.revision,...params});
   if(!current())return;
   if(ticket!==turn){status(t("داده تغییر کرد. پنل را دوباره باز کن.","Data changed. Reopen this panel."));return}
   overview.state=update;
   const snap=await request("assist_overview");if(ticket!==turn)return;
   overview=snap;
   if(reset){delete drafts[tab];$("#caBody").replaceChildren()}
   if(op==="peerVote")delete flow.market;
   show(tab);status(t("روی این دستگاه ذخیره شد.","Saved on this device."))
 }
 function connect(){
   storyEvents();
   $("#caBody").querySelectorAll('input[type="number"]').forEach(n=>{n.min="0";n.step="any"});
   if($("#caDay"))plot("views");
   if($("#caHub"))bind("Hub",async(_,ticket)=>{
     const saved=await window.aiHub.open();if(ticket!==turn||!current())return;
     if(saved)manual={};
     picked=writerFor(tab);
     $("#caChoices").innerHTML=models();modelEvents();
     $("#caSelected").textContent=(window.aiHub.label(picked)||t("بدون مدل","No model"))+(embedding?" · "+embedding:"")
   });
   bind("Models",async(_,ticket)=>{
     const r=await request("assist_models");if(ticket!==turn)return;
     embeddingOnly=r.embeddingOnly||[];textOnly=r.textOnly||[];
     modelList=r.names;if(!modelList.includes(picked)&&!window.aiHub?.cloud(picked))picked="";
     if(!modelList.includes(embedding))embedding="";
     $("#caChoices").innerHTML=models();modelEvents();
     $("#caSelected").textContent=(window.aiHub?.label(picked)||picked||t("بدون مدل","No model"))+(embedding?" · "+embedding:"");
     if(modelList.length)status(t("با انتخاب دوبارهٔ هر مدل، آن را خاموش کن.","Select an active model again to switch it off."));
     if(!modelList.length)status(r.running?t("مدل نصب‌شدهٔ محلی پیدا نشد.","No eligible installed models."):t("Ollama روی این دستگاه در دسترس نیست. حالت بدون مدل فعال است.","Local Ollama unavailable. Offline search is available."))
   });
   modelEvents();
   if($("#caThread"))briefDownloads();
   bind("ForgetVoice",()=>{delete flow.speech;show("ask")});
   bind("BriefSample",()=>{
     const input=$("#caQuestion");
     const sample=flow.speech?.format==="long"?t("آمار ویدیوهای بلند رو بررسی کن و با توجه به لحن متن پیوست سه موضوع جدید، سناریو، عنوان، کپشن، هشتگ و ایدهٔ کاور بده.","Review long videos. Use the attached narration style to suggest three topics, a script, title, caption, hashtags and cover."):briefQuestion();
     if(input.value.trim()&&input.value!==sample&&!confirm(t("سؤال نمونه جایگزین متن فعلی شود؟","Replace the current question?")))return;
     input.value=sample;input.focus()
   });
   bind("Ask",async(_,ticket)=>{
     const q=valOf("Question");
     const r=await request("assist_ask",{question:q,model:picked,embed:embedding,speech:flow.speech?.data,useStories:checked("UseStories"),history:thread.slice(-3).map(({q,a})=>({q,a}))});
     if(ticket!==turn)return;
     thread=thread.slice(-11);thread.push({q,a:r.answer,refs:r.references,model:r.model,info:r.verification,metric:r.metric,brief:r.brief,scope:r.scope});
     if(valOf("Question")===q&&(!r.brief||["report","complete"].includes(r.brief.status)))$("#caQuestion").value="";
     $("#caThread").innerHTML=thread.map(bubble).join("");
     briefDownloads();$("#caThread article:last-child")?.scrollIntoView({block:r.brief?"start":"nearest"})
   });
   bind("ClearThread",()=>{thread=[];$("#caThread").replaceChildren()});
   bind("Analyze",async(_,ticket)=>{
    const entries=batch?batch.threads.map(({text,replyCount})=>({text,replyCount})):
      valOf("Comments").split(/\r?\n/).filter(s=>s.trim()).map(text=>({text}));
    if(!entries.length)throw Error(t("نظرها را وارد کن.","Enter comments."));
    const r=await request("assist_audience",{entries,embed:embedding});if(ticket!==turn)return;
    flow.comments=r;$("#caAudience").innerHTML=audience(r);commentEvents()
   });
   bind("Paste",()=>{batch=null;delete flow.comments;show("comments")});commentEvents();
   bind("Plan",async(_,ticket)=>{
     const res=await request("assist_capacity",fields("start","minutes","short","long","goal"));
     if(ticket!==turn)return;
     $("#caSchedule").innerHTML=flow.plan=schedule(res)
   });
   bind("Roi",async(_,ticket)=>{
     const r=await request("assist_roi",fields("hours","cost","gained","revenue","views"));if(ticket!==turn)return;
     $("#caReturn").innerHTML=flow.roi=stats(stat(t("جذب در ساعت","Gains / h"),num(r.perHour)),stat(t("هزینهٔ هر جذب","Cost / gain"),num(r.perSub)),
      stat(t("بازدید در ساعت","Views / h"),num(r.viewsHour)),stat(t("بازده هزینه","Return"),num(r.returnPct,"%")))
   });
   dlg.querySelectorAll("[data-domain]").forEach(b=>b.onclick=()=>task(b,async()=>{
     const ticket=turn;
     const r=await request("assist_domain",{mode:b.dataset.domain,previous:overview.domain});
     if(turn===ticket){
       const snap=await request("assist_overview");if(turn!==ticket)return;
       overview=snap;delete flow.market;delete flow.wordEdits;delete flow.narration;
       show("memory");status(t("حوزه ذخیره شد.","Domain saved."))
     }
   }));
   bind("Save",()=>save("notes",{notes:valOf("Notes"),sample:valOf("Sample")}));
   bind("Clear",async()=>{if(confirm(t("یادداشت، متن نمونه و بازخوردها پاک شوند؟","Clear notes, sample and feedback?")))await save("clear",{},true)});
   bind("Good",()=>save("feedback",{topic:valOf("Topic"),result:"helpful"}));
   bind("Skip",()=>save("feedback",{topic:valOf("Topic"),result:"skip"}));
   bind("Trial",()=>save("trial",{...fields("title","start","end","a","b","an","ak","bn","bk"),kind:checked("cover")?"cover":"title",randomized:checked("randomized")},true));
   bind("Studio",()=>save("studio",{...fields("observed","currency","returning","new","plays","adPlays","publicHours","publicShorts","subs","targetHours","targetShorts","targetSubs","revenue","adCost"),replace:checked("replace")},true))
 }
 document.addEventListener("keydown",ev=>{
  if(ev.altKey&&!ev.shiftKey&&!ev.ctrlKey&&!ev.metaKey&&ev.code==="KeyJ"&&!document.querySelector("dialog[open]")&&$("#ucaIndex")){
    ev.preventDefault();$("#ucaIndex").click()
  }
  if(ev.altKey&&ev.shiftKey&&ev.code==="KeyA"&&!document.querySelector("dialog[open]")&&$("#caLaunch")){ev.preventDefault();$("#caLaunch").click()}
 });
 if(data?.assistant_v2)mounted();
 return {mount:mounted,open}
})();
