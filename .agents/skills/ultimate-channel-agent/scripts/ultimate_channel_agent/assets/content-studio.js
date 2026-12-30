"use strict";
window.contentStudio=(()=>{
 const t=(fa,en)=>f(fa,en), e=v=>esc(v);
 const btn=(key,text,cl="")=>`<button type="button" class="${cl}" data-cs="${key}">${e(text)}</button>`;
 const field=(k,label,v,n,rows=0)=>`<label>${e(label)}${rows?`<textarea rows="${rows}" maxlength="${n}" data-field="${k}" dir="auto">${e(v)}</textarea>`:`<input dir="auto" data-field="${k}" value="${e(v)}" maxlength="${n}">`}</label>`;
 const select=(k,label,v,options)=>`<label>${e(label)}<select data-field="${k}">${Object.entries(options).map(([id,name])=>`<option value="${e(id)}" ${id===v?"selected":""}>${e(name)}</option>`).join("")}</select></label>`;
 const file=(k,label,accept="image/jpeg,image/png,image/webp")=>`<label class="csFile">${e(label)}<input type="file" data-file="${k}" accept="${accept}"></label>`;
 const title=()=>t("استودیوی محتوا","Content studio");
 const crop=(s,n)=>s.length<=n?s:s.slice(0,n-1).trimEnd()+"…";
 const languages={fa:"فارسی",en:"English",sv:"Svenska"};
 function examples(){
  return t({
   poker:["شمارش آوت در پوکر","دو دل در دستت داری و روی فلاپ هم دو دل آمده.","از سیزده دل، چهار تا را می‌بینی. پس نُه دل برای کامل شدن رنگ باقی مانده.","این بار خودت کارت‌های باقی‌مانده را بشمار."],
   product:["یک کفش، دو مدل بستن بند","در نمونهٔ اول بند سفید را ضربدری از سوراخ‌ها رد کن.","در نمونهٔ دوم بند را صاف ببند و هر دو مدل را از بالا نشان بده.","تو کدام مدل را می‌پوشی؟"],
   dialog:["چطور نشان بدهیم گوش می‌دهیم؟","وقتی دوستت می‌گوید جلسه سخت بود، قبل از نصیحت کمی مکث کن.","بپرس «انگار فرصت نکردی حرفت را کامل بزنی. درست فهمیدم؟»","در گفت‌وگوی بعدی، یک بار همین روش را امتحان کن."]
  },{
   poker:["Count your flush outs","You hold two hearts and the flop shows two hearts.","Of thirteen hearts, four are visible. Nine unseen hearts complete your flush.","Count the missing hearts yourself."],
   product:["One sneaker, two looks","Cross the white laces from side to side.","Try a straight bar pattern and compare the two looks from above.","Which look would you wear?"],
   dialog:["What does listening sound like?","Your friend says the meeting was rough. Pause before offering advice.","Ask, did you feel you had no time to finish your point?","Try reflecting one detail in your next conversation."]
  })
 }
 function picture(src){
  return new Promise((ok,no)=>{const img=new Image();img.onload=()=>ok(img);img.onerror=()=>no(Error(t("تصویر خوانده نشد","Cannot load image")));img.src=src})
 }
 function fillPhoto(ctx,img,w,h){
  const s=Math.max(w/img.width,h/img.height);
  ctx.drawImage(img,(w-img.width*s)/2,(h-img.height*s)/2,img.width*s,img.height*s)
 }
 async function artwork(p,brand,n,cover=false){
  const tall=!cover&&p.format==="short",w=tall?720:1280,h=tall?1280:720;
  const canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;
  const c=canvas.getContext("2d"),scene=p.scenes[n],photo=cover?p.photo:scene.image;
  const colors={poker:["#43e4ba","#155150"],product:["#ffc177","#91393e"],dialog:["#86caff","#405490"],studio:["#c0adff","#643ac1"]};
  const [ink,shade]=colors[p.style];
  const box=(x,y,b,d,r,color)=>{c.fillStyle=color;c.beginPath();c.roundRect(x,y,b,d,r);c.fill()};
  const line=(x,y,u,v,col,width)=>{c.strokeStyle=col;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke()};
  const bg=c.createRadialGradient(tall?350:275,tall?320:360,25,tall?350:275,tall?320:360,760);
  bg.addColorStop(0,shade);bg.addColorStop(1,"#0c1020");c.fillStyle=bg;c.fillRect(0,0,w,h);
  if(photo){
   const img=await picture("data:image/jpeg;base64,"+photo);fillPhoto(c,img,w,h);
   const v=c.createLinearGradient(0,0,tall?0:w,tall?h:0);v.addColorStop(0,"#090b1933");v.addColorStop(.95,"#090b19f2");
   c.fillStyle=v;c.fillRect(0,0,w,h)
  }else{
   c.save();c.translate(tall?360:305,tall?365:370);c.rotate((n%3-1)*.075);
   for(let i=0;i<6;i++){c.beginPath();c.arc(0,0,180+i*28,0,2*Math.PI);c.strokeStyle=ink+"35";c.lineWidth=1.6;c.stroke()}
   c.lineCap="round";c.shadowColor="#05071c77";c.shadowBlur=38;c.shadowOffsetY=24;
   if(p.style==="poker"){
    for(const j of [-1,1]){
     c.save();c.translate(j*86,j*12);c.rotate(j*.22);
     box(-101,-146,202,292,20,j>0?"#fffdf4":"#e6fff6");c.shadowColor="transparent";c.textAlign="center";c.fillStyle="#c52048";
     c.font="bold 48px Arial";c.fillText(j>0?"A":"K",-60,-83);c.font="130px Georgia";c.fillText("♥",0,46);c.restore()
    }
   }else if(p.style==="product"){
    c.rotate(-.25);box(-224,65,448,65,30,ink);
    c.fillStyle="#fbf8f2";c.fill(new Path2D("M-216 78 Q-234 -120 -180 -98 Q-108 -28 -55 -110 Q-36 -145 10 -90 L110 -10 Q134 5 186 14 Q230 24 222 80 Z"));
    c.shadowColor="transparent";line(-186,50,-90,20,shade,16);line(-90,20,-42,52,shade,16);
    for(let i=0;i<4;i++)line(-40+i*27,-42+i*19,-10+i*27,-74+i*19,shade,10)
   }else if(p.style==="dialog"){
    for(let j=0;j<2;j++){
     const x=-224+j*141,y=-144+j*154;box(x,y,310,134,42,j?ink:"#f4f8ff");
     c.fill(new Path2D(`M${x+42} ${y+126} l-10 42 65 -42 Z`));
     for(let i=0;i<3;i++)box(x+80+i*60,y+57,21,21,11,shade)
    }
   }else{
    c.rotate(-.12);box(-184,-128,366,256,50,ink);c.fillStyle="#241449";c.fill(new Path2D("M-37 -56 L61 0 -37 56 Z"))
   }
   c.restore()
  }
  c.direction=p.language==="fa"?"rtl":"ltr";c.textAlign="center";c.fillStyle="#ffffff";
  const x=tall?360:900,y=tall?800:365,width=tall?560:600;
  function fit(text,limit){
   let rows=[];
   for(let font=limit;font>=22;font-=2){
    c.font=`800 ${font}px Vazirmatn,"Segoe UI",Tahoma,sans-serif`;rows=[""];
    for(const w of text.split(/\s+/)){
     let i=rows.length-1,trial=(rows[i]+" "+w).trim();
     if(rows[i]&&c.measureText(trial).width>width)rows.push(w);else rows[i]=trial
    }
    if(rows.length*font*1.52<=365) return [rows,font]
   }
   return [rows,22]
  }
  const [rows,font]=fit(cover?p.cover:scene.caption,cover?86:66);
  c.shadowColor="#0009";c.shadowBlur=8;
  rows.forEach((s,i)=>c.fillText(s,x,y+font*.3+(i-(rows.length-1)/2)*font*1.52,width));
  c.shadowBlur=0;c.font="bold 28px Vazirmatn,Segoe UI,sans-serif";c.fillStyle=ink;c.fillText(brand,x,tall?578:118,width);
  if(!cover){
   let gap=9,b=(width-gap*(p.scenes.length-1))/p.scenes.length;
   for(let i=0;i<p.scenes.length;i++)box(x-width/2+i*(b+gap),tall?1068:602,b,7,4,i<=n?ink:"#ffffff39")
  }else box(x-58,tall?1068:602,116,8,4,ink);
  return canvas.toDataURL("image/jpeg",.88).split(",")[1]
 }
 async function audioTrack(blob){
  const ctx=new AudioContext();
  try{
   const a=await ctx.decodeAudioData(await blob.arrayBuffer());
   if(a.duration>120||a.duration<1)throw Error(t("صدا باید بین ۱ تا ۱۲۰ ثانیه باشد.","Choose a 1–120 second voice track."));
   const offline=new OfflineAudioContext(1,Math.floor(a.duration*16000),16000),s=offline.createBufferSource();
   s.buffer=a;s.connect(offline.destination);s.start();
   const floats=(await offline.startRendering()).getChannelData(0),v=new DataView(new ArrayBuffer(floats.length*2));
   floats.forEach((x,i)=>v.setInt16(i*2,Math.round(Math.min(1,Math.max(-1,x))*32767),true));
   const bytes=new Uint8Array(v.buffer);let binary="";
   for(let i=0;i<bytes.length;i+=16000)binary+=String.fromCharCode(...bytes.subarray(i,i+16000));
   return btoa(binary)
  }finally{await ctx.close()}
 }

 async function open(owner,channel){
  if(document.querySelector("#contentStudio"))return;
  const dialog=document.createElement("dialog");dialog.id="contentStudio";dialog.dir=t("rtl","ltr");
  dialog.setAttribute("aria-labelledby","csTitle");
  dialog.innerHTML=`<header><div><h2 id="csTitle">${icon("spark",21)} ${title()}</h2><small></small></div><div>${btn("save",t("ذخیرهٔ نسخه","Save version"))} ${btn("close",t("بستن","Close"))}</div></header>
   <div class="csSteps"></div><main></main><footer><div role="status" aria-live="polite"></div><div class="csActions"></div></footer>`;
  document.body.append(dialog);dialog.showModal();
  const q=s=>dialog.querySelector(s),main=q("main"),status=q("[role=status]");
  let settings,p,step=0,models={},writer="",index=0,reading=0,dirty=false,busy=false,info,review;
  let delivery={visibility:"private",kids:"",synthetic:"",when:"",thumbnail:"no"};
  const urls=new Map(),api=(k,options={})=>call("content_"+k,{...options,channel},owner);
  const alive=()=>dialog.open&&owner===slug&&channel===data?.profile?.channel_id;
  function stopTake(){
   q("[data-voice-clip]")?.pause();
   if(urls.has("voicePreview"))URL.revokeObjectURL(urls.get("voicePreview"));
   urls.delete("voicePreview")
  }
  const free=()=>{stopTake();urls.forEach(URL.revokeObjectURL);urls.clear()};
  const alert=(s="",error=false)=>{status.textContent=s;status.classList.toggle("csError",error)};
  const reset=()=>{dirty=true;info=null;review=null;free()};
  const soundUI=StudioSound(dialog,()=>p,()=>index,()=>settings,()=>{
   reset();q('[data-cs="tab-3"]').disabled=true
  },api,job,alert,t,e);
  const motionUI=MotionEditor(dialog,()=>p,()=>index,()=>settings,()=>{
   reset();q('[data-cs="tab-3"]').disabled=true
  },()=>go(1),alert,job,t,e,soundUI.cues);
  const leave=()=>!dirty||confirm(t("تغییرات ذخیره نشده را کنار می‌گذاری؟","Discard unsaved changes?"));
  function warn(ev){if(dirty||busy){ev.preventDefault();ev.returnValue=""}}
  window.addEventListener("beforeunload",warn);
  const close=()=>{if(!busy&&leave()){window.removeEventListener("beforeunload",warn);motionUI.stop();soundUI.stop();free();dialog.close();dialog.remove()}};
  dialog.oncancel=ev=>{ev.preventDefault();close()};
  async function job(message,task){
   if(busy)return;
   busy=true;alert(message);dialog.setAttribute("aria-busy","true");main.inert=true;
   try{if(!alive())throw Error(t("کانال تغییر کرده است","Channel changed"));await task();if(status.textContent===message)alert()}
   catch(err){alert(err.message==="AI_CANCEL"?t("ارسال لغو شد","Send cancelled"):err.message,true)}
   finally{busy=false;dialog.removeAttribute("aria-busy");main.inert=false}
  }
  const fresh=()=>({topic:"",audience:crop(String(settings.audience||""),250),fact1:"",fact2:"",goal:"",language:data.profile.lang||"en",style:"studio",format:"short",scenes:[],title:"",cover:"",description:"",tags:"",voice:"silent",pcm:"",photo:"",...(settings.animation?{motion:motionUI.fresh()}:{})});
  function scene(text="",cue=""){
   return {text,cue,image:"",caption:crop(text,110),seconds:Math.max(3,Math.min(45,Math.ceil(text.split(/\s+/).length*60/(settings.wpm||140))))}
  }
  function populate(title,lines,cues=[]){
   delete p.director;
   p.title=crop(title,100);p.cover=crop(title,56);
   p.scenes=lines.filter(Boolean).map((text,i)=>scene(text,cues[i]||""));
   p.description=crop(lines.join("\n\n"),4400);
   p.tags=[...new Set(p.topic.replace(/[^\p{L}\p{N}\s‌]/gu," ").split(/\s+/).filter(w=>w.length>=4))].slice(0,6).join(", ");
   index=0;reset()
  }
  async function write(){
   if(!p.topic.trim()||!p.fact1.trim()||!p.fact2.trim())throw Error(t("موضوع و دو نکتهٔ واقعی را بنویس.","Add a topic and two verified details."));
   if(p.scenes.length&&!confirm(t("صحنه‌های فعلی و متن انتشار جایگزین شوند؟","Replace scenes and metadata?")))return;
   const triple=(fa,en,sv)=>({fa,en,sv}[p.language]);
   if(!writer){
    populate(p.topic,[p.topic,p.fact1,p.fact2,p.goal||triple("تو چه مثالی داری؟","What is your example?","Vilket exempel har du?")],
     [triple("نمای آغاز و سؤال","Open on the topic","Öppna med ämnet"),triple("نمای نزدیک مثال","Close-up of the example","Närbild"),triple("نتیجه را نشان بده","Show the outcome","Visa resultatet"),triple("نمای پایانی","Closing shot","Avslutning")])
   }else{
    if(!Object.hasOwn(models,writer)||(writer.startsWith("@")&&writer!=="@gemini"))throw Error("Unavailable model");
    const inputs={topic:p.topic,audience:p.audience,goal:p.goal,tone:"Friendly, concrete. Only describe the two supplied details. Do not promise or infer benefits, safety, comfort, performance or value.",purpose:p.fact1+"\n"+p.fact2,language:p.language,model:writer};
    const v=await window.aiHub.request("welcome_script",inputs,owner,t,alive);
    if(!alive())return;
    if([v.hook,v.body,v.ending].some(x=>x.length>600))throw Error(t("متن مدل طولانی است؛ درخواست را کوتاه کن.","Shorten the brief and retry."));
    populate(v.title,[v.hook,v.body,v.ending],v.shots)
   }
   go(1);
   if(writer)alert(t("پیش‌نویس مدل را با دو نکتهٔ خودت تطبیق بده. ادعاهای اضافه را پیش از ساخت اصلاح کن.","Check the draft against your two details. Remove unsupported claims before rendering."))
  }
  function reason(x){
   if(x.source==="channel")return t("کانال شما","Your channel")+" · "+x.views.toLocaleString(uiLocale.numberLocale)+t(" بازدید"," views")+" · "+x.start+" — "+x.end;
   if(x.source==="radar")return t("رادار","Radar")+" · "+x.count+t(" ویدیو از "," videos from ")+x.channels+t(" کانال"," channels")+(x.at?" · "+new Date(x.at*1000).toISOString().slice(0,10):"");
   return t("از موضوعات کانال","From your channel topics")
  }
  const voiceOptions=()=>{
   const labels={
    fa:{reza:t("رضا · مرد","Reza · Male"),mana:t("مانا · زن","Mana · Female"),piper:t("امیر · مرد","Amir · Male")},
    en:{en_m:t("انگلیسی · مرد","English · Male"),en_f:t("انگلیسی · زن","English · Female")},
    sv:{sv_m:t("سوئدی · مرد","Svenska · Male"),sv_f:t("آلما · زن","Alma · Female")}
   };
   return Object.fromEntries(Object.entries(labels[p.language]).filter(([k])=>settings.voices?.includes(k)))
  };
  const tones=()=>({lesson:t("آموزشی","Educational"),ad:t("تبلیغاتی","Advertising"),energy:t("هیجانی","Energetic"),story:t("داستانی","Storytelling")});
  const defaults=()=>({tone:({product:"ad",dialog:"story"})[p.style]||"lesson",speed:100,words:true});
  function voicePanel(opts){
   const neural=Object.hasOwn(voiceOptions(),p.voice);
   const v=p.speech||defaults();
   return `<section class="csVoice">
    <div class="csWrap"><h3>${icon("activity",18)} ${t("استودیوی گویندگی","AI Voice Studio")}</h3><small>${t("روی دستگاه","On device")}</small></div>
    <div class="csRow">${select("voice",t("گوینده","Narrator"),p.voice,opts)}
    ${neural?select("tone",t("لحن","Delivery"),v.tone,tones()):""}</div>
    ${neural?`<div class="csVoiceRate"><label>${t("سرعت","Speed")} <bdi data-rate>${v.speed}%</bdi><input dir="ltr" type="range" min="80" max="120" step="1" value="${v.speed}" data-pace></label>
     <label class="saToggle"><input type="checkbox" data-words ${v.words?"checked":""}>${t("زیرنویس کلمه‌به‌کلمه","Word highlighting")}</label></div>
     <div class="csRow">${select("readScene",t("پیش‌شنوی صحنه","Preview scene"),String(index),Object.fromEntries(p.scenes.map((s,i)=>[i,(i+1)+" · "+crop(s.text,28)])))}
     ${select("speaker",t("صدای این صحنه","This scene"),p.scenes[index].speaker||"",{"":t("صدای اصلی","Main narrator"),...voiceOptions()})}</div>
     <div class="csWrap">${btn("listen",t("شنیدن صدا","Preview voice"))}<audio data-voice-clip controls hidden></audio></div>
     <small>${t("مدت نما با گفتار هماهنگ می‌شود. با روشن بودن کاهش خودکار، موسیقی در مکث‌ها بلندتر می‌شود.","Scene duration follows the narration. Auto ducking restores music during pauses.")}</small>`:
     p.voice==="silent"?`<small>${t("برای شنیدن لحن‌ها یک گوینده انتخاب کن.","Choose a narrator to hear the delivery styles.")}</small>`:""}
   </section>`
  }
  function directorControls(){
   if(!settings.director)return `<small>${t("برای کارگردان محلی Qwen برنامه را با tools/optional/Start-Local-Models.cmd باز کن.","Open tools/optional/Start-Local-Models.cmd for the offline Qwen director.")}</small>`;
   return `<div class="csDirector"><div class="csWrap"><h3>${t("کارگردان هوشمند","AI Director")}</h3><span dir="ltr">Qwen 3.6 · 27B</span></div>
    <small>${t("فقط موضوع کافی است. سناریو، انیمیشن و صدا روی دستگاه ساخته می‌شوند. چیزی منتشر نمی‌شود.","Only a topic is required. Script, motion and sound run locally. Nothing is published.")}</small>
    ${p.language==="fa"&&!settings.persian?`<small>${t("فعلاً با متن، موسیقی و افکت. صدای فارسی روی دستگاه نصب نیست.","Persian voice unavailable. The video will have captions, music and effects.")}</small>`:""}
    <details><summary>${t("گوینده، قاب و تصویر اختیاری","Voice, format and optional photo")}</summary>
    <div class="csRow">${select("dirVoice",t("گوینده","Narrator"),"",{"":t("خودکار","Auto"),...voiceOptions(),silent:t("بدون گوینده","No narration")})}
    ${select("dirTone",t("لحن","Delivery"),"",{"":t("خودکار","Auto"),...tones()})}</div><div class="csRow">
    ${select("format",t("قاب","Format"),p.format,{short:"9:16 · Shorts",wide:"16:9 · YouTube"})}
    <label class="csFile">${t("تصویر موضوع","Subject image")}<input type="file" data-dirphoto accept="image/png,image/jpeg,image/webp"></label></div>
    <small data-dirname></small></details>
    <label class="saToggle"><input type="checkbox" data-dir-review>${t("قبل از رندر، صحنه‌ها را بازبینی می‌کنم","Review shots before rendering")}</label>
    ${btn("direct",t("ساخت ویدیو با Qwen","Create with Qwen"),"csMain")}</div>`
  }
  function directorNotes(){
   if(!p.director)return "";
   const notes={review:t("بازنویسی دوم تأیید نشد. متن اولیه را بررسی کن.","Check the first draft. The rewrite was incomplete."),
    claim:t("یک ادعای بدون پشتوانه از متن کنار گذاشته شد.","An unsupported assertion was omitted."),
    illustration:t("طرح کفش نمونه است. جزئیات محصول واقعی را بررسی کن.","Illustrative shoe. Verify the actual product."),
    captions:t("میکس بدون گوینده است.","Music and captions, no narrator.")};
   return `<div class="csDirNote"><b>${t("کارگردانی محلی","Local direction")} · Qwen 3.6</b> <small>${p.director.notes.filter(k=>k!=="captions"||p.voice==="silent").map(k=>notes[k]).join(" ")}</small></div>`
  }
  async function direct(){
   if(!p.topic.trim())throw Error(t("موضوع ویدیو را بنویس.","Enter a topic."));
   if(!settings.director)throw Error("tools/optional/Start-Local-Models.cmd");
   if(p.scenes.length&&!confirm(t("صحنه‌های فعلی را با طرح جدید جایگزین کنم؟","Replace the current storyboard?")))return;
   const reviewFirst=q("[data-dir-review]").checked,blob=q("[data-dirphoto]").files[0];
   return job(t("Qwen روی دستگاه مشغول طراحی و بازبینی صحنه‌هاست…","Qwen is directing and checking shots on this device…"),async()=>{
    const brief=Object.fromEntries(["topic","language","format","fact1","fact2","audience","goal"].map(k=>[k,p[k]]));
    let image="";
    if(blob){
     if(blob.size>40000000)throw Error("40 MB max");
     const pic=await createImageBitmap(blob),canvas=document.createElement("canvas"),ratio=Math.min(1,1050/Math.max(pic.width,pic.height));
     canvas.width=Math.max(1,Math.round(pic.width*ratio));canvas.height=Math.max(1,Math.round(pic.height*ratio));
     canvas.getContext("2d").drawImage(pic,0,0,canvas.width,canvas.height);pic.close();
     image=canvas.toDataURL("image/jpeg",.81).split(",")[1]
    }
    const result=await api("direct",{brief,image});
    if(!alive())throw Error(t("کانال تغییر کرده است","Channel changed"));
    const narrator=q('[data-field="dirVoice"]').value,tone=q('[data-field="dirTone"]').value;
    p=result.project;
    if(narrator)p.voice=narrator;
    if(Object.hasOwn(voiceOptions(),p.voice)){
     p.speech=p.speech||defaults();if(tone)p.speech.tone=tone
    }else delete p.speech;
    if(p.voice==="silent"&&!p.director.notes.includes("captions"))p.director.notes.push("captions");
    index=0;reset();go(1);
    if(reviewFirst||p.director.notes.includes("review"))return alert(t("صحنه‌ها آمادهٔ بازبینی‌اند.","Shots ready for review."));
    alert(t("در حال رندر و میکس محلی…","Rendering and mixing locally…"));
    await save(true)
   })
  }
  function brief(){
   return `<div class="csSplit"><section>
    <h3>${t("موضوع ویدیو","Video brief")}</h3>
    ${field("topic",t("دربارهٔ چه چیزی می‌سازی؟","What are you making?"),p.topic,250)}
    ${directorControls()}
    <div class="csRow">${field("audience",t("مخاطب","Audience"),p.audience,250)}${select("language",t("زبان محتوا","Content language"),p.language,languages)}</div>
    ${field("fact1",t("نکتهٔ واقعی اول","First verified detail"),p.fact1,120,2)}
    ${field("fact2",t("مثال یا نکتهٔ دوم","Example or second detail"),p.fact2,120,2)}
    ${field("goal",t("دعوت پایانی (اختیاری)","Closing line (optional)"),p.goal,250)}
    ${select("writer",t("روش نگارش","Script source"),writer,models)}
    <small>${writer==="@gemini"?t("ارسال ابری بعد از بازبینی متن. ممکن است سهمیه مصرف شود.","Review before cloud use. May consume quota."):t("روی دستگاه شما · بدون مصرف اعتبار GPT","On this device · no GPT credits")}</small>
   </section><aside><section class="csIdeas">
    <h3>${t("ایده‌های امروز","Today’s ideas")} <small dir="ltr">${e(settings.date)}</small></h3>
    ${settings.suggestions.map((v,i)=>`<button data-cs="idea-${i}"><strong>${e(v.topic)}</strong><small>${e(reason(v))}</small></button>`).join("")||`<p>${t("هنوز آمار یا موضوعی برای این کانال نداریم. با یک نمونه یا موضوع خودت شروع کن.","No channel signals yet. Start from an example or type a topic.")}</p>`}
    <small>${t("نمونه برای شروع","Try a sample")}</small>
    <div class="csWrap">${btn("sample-poker",t("پوکر","Poker"))}${btn("sample-product",t("کفش","Sneakers"))}${btn("sample-dialog",t("گفت‌وگو","Listening"))}</div>
   </section><section>
    ${settings.cards.length?select("card",t("برداشتن از میز تولید","Import from Production"),"",{"":t("انتخاب پروژه","Choose a project"),...Object.fromEntries(settings.cards.map((v,i)=>["c"+i,v.title]))}):""}
    ${select("saved",t("نسخه‌های ذخیره‌شده","Saved versions"),"",{"":t("انتخاب نسخه","Choose a version"),...Object.fromEntries(settings.saved.map(v=>[v.id,(v.rendered?"▶ ":"✎ ")+(v.mixed?t("میکس · ","Mix · "):"")+(v.animated?t("انیمیشن · ","Motion · "):"")+v.title+" · "+new Date(v.created).toLocaleString(uiLocale.dateLocale)]))})}
    ${btn("blank",t("شروع از صفر","Start fresh"))}
   </section></aside></div>`
  }
  function preview(cover=false){
   return `<section class="csPreview"><img alt="${t("پیش‌نمایش","Preview")}" data-preview><small dir="ltr">${cover||p.format==="wide"?"1280 × 720":"720 × 1280"}</small></section>`
  }
  async function paint(){
   if(step===1&&motionUI.active())return motionUI.mount();
   const i=++reading,target=q("[data-preview]");if(!target)return;
   const raw=await artwork(p,settings.name,index,step===2);
   if(i===reading)target.src="data:image/jpeg;base64,"+raw
  }
  function board(){
   const sc=p.scenes[index];
   return `<div class="csWrap csFilm">${p.scenes.map((s,i)=>btn("scene-"+i,`${i+1} · ${s.seconds}s`,i===index?"csOn":"")).join("")}${p.scenes.length<12?btn("add",t("+ صحنه","+ Scene")):""}</div>
   ${directorNotes()}<div class="csSplit"><section>
   ${p.fact1||p.fact2?`<details class="csEvidence"><summary>${t("مقایسه با نکته‌های اولیه","Check against your brief")}</summary><p dir="auto">${e(p.fact1)}</p><p dir="auto">${e(p.fact2)}</p></details>`:""}
   <div class="csWrap">${btn("prev",t("جابه‌جایی به قبل","Move earlier"))}${btn("next",t("جابه‌جایی به بعد","Move later"))}${p.scenes.length>1?btn("remove",t("حذف","Remove")):""}</div>
   ${field("text",t("گفتار","Narration"),sc.text,600,3)}
   ${field("caption",t("متن روی تصویر","On-screen text"),sc.caption,135,2)}
   ${field("cue",t("راهنمای تصویربرداری برای تدوینگر","Shot notes for editor"),sc.cue,350)}
   <div class="csRow"><label>${t("مدت پیشنهادی (ثانیه)","Target seconds")}<input type="number" min="1" max="45" data-field="seconds" value="${sc.seconds}"></label>
   ${select("format",t("قاب","Frame"),p.format,{short:"9:16 · Shorts",wide:"16:9 · YouTube"})}</div>
   ${soundUI.scene()}
   ${motionUI.mode()}
   ${motionUI.active()?motionUI.controls():select("style",t("طرح گرافیکی ویدیو","Video illustration"),p.style,{studio:t("استودیو","Studio"),poker:t("کارت‌ها","Cards"),product:t("کفش","Sneaker"),dialog:t("گفت‌وگو","Conversation")})}
   <div class="csWrap">${file("image",t("عکس این صحنه","Scene photo"))}${settings.art?btn("illustrate",t("ساخت تصویر از راهنمای نما","Generate from shot notes")):""}${sc.image?btn("noimage",t("بازگشت به طرح","Use illustration")):""}</div>
   <small>${settings.art?t("ساخت تصویر با مدل روی دستگاه انجام می‌شود. برای جزئیات بهتر راهنمای نما را انگلیسی بنویس.","Image generation runs locally. English prompts work best."):t("برای ساخت عکس از متن با مدل نصب‌شده، برنامه را با tools/optional/Start-Local-Models.cmd باز کن.","Open tools/optional/Start-Local-Models.cmd to enable a compatible installed image model.")}</small>
   </section>${motionUI.active()?motionUI.preview():preview()}</div>`
  }
  function finish(){
   const opts={silent:t("بدون گوینده","No narration"),recorded:t("بارگذاری صدای خودم","Import my audio")};
   if(p.language==="en"&&settings.english)Object.assign(opts,{slt:"English · SLT",rms:"English · RMS"});
   if(p.language==="fa"&&settings.persian&&!settings.voices?.length)opts.piper="فارسی · امیر";
   Object.assign(opts,voiceOptions());
   if(!Object.hasOwn(opts,p.voice))opts[p.voice]=t("صدای ذخیره‌شده نصب نیست","Saved voice unavailable");
   return `<div class="csSplit"><section>
   ${voicePanel(opts)}
   ${field("title",t("عنوان یوتیوب","YouTube title"),p.title,100)}
   ${field("cover",t("متن کاور","Thumbnail text"),p.cover,90)}
   ${field("description",t("توضیحات","Description"),p.description,4400,4)}
   ${field("tags",t("برچسب‌ها · با ویرگول جدا کن","Tags · comma separated"),p.tags,450)}
   ${p.voice==="recorded"?file("audio",p.pcm?t("صدا آماده است · تعویض","Track ready · replace"):t("فایل صوتی تا ۱۲۰ ثانیه","Audio up to 120 seconds"),"audio/*"):""}
   ${p.voice==="recorded"?`<small>${t("زمان صحنه‌ها متناسب با طول فایل تنظیم می‌شود.","Scene times are scaled to fit your recording.")}</small>`:""}
   ${p.language==="fa"&&!settings.persian?"<small>"+t("برای صدای فارسی آفلاین، یک بار tools/optional/Install-Voice.cmd را از پوشهٔ برنامه اجرا کن.","For offline Persian speech run tools/optional/Install-Voice.cmd once.")+"</small>":""}
   ${!settings.ffmpeg?"<strong>FFmpeg "+t("نصب نیست","is required")+"</strong>":""}
   </section><aside><section class="saPanel">${soundUI.controls()}</section>${preview(true)}<section>${file("photo",t("عکس پس‌زمینهٔ کاور","Thumbnail background"))}${p.photo?btn("nophoto",t("بازگشت به طرح","Use illustration")):""}
   ${settings.art?field("artPrompt",t("توصیف عکس کاور · ترجیحاً انگلیسی","Cover prompt · preferably English"),p.artPrompt||"",500,2)+btn("illustrate",t("ساخت عکس کاور با مدل محلی","Generate cover locally")):""}
   <small>${t("کاور جداگانه است. در شورت ممکن است یوتیوب فقط انتخاب فریم را بپذیرد.","The cover is separate. Shorts may only allow choosing a video frame.")}</small></section></aside></div>`
  }

  const choices=()=>({"":t("انتخاب کن","Select"),no:t("خیر","No"),yes:t("بله","Yes")});
  const visibility=()=>({private:t("خصوصی","Private"),unlisted:t("فقط با لینک","Unlisted"),public:t("عمومی","Public"),schedule:t("زمان‌بندی","Schedule")});
  function publish(){
   if(info.receipt){
    const r=info.receipt;
    if(r.state!=="uploaded")return `<p>${t("وضعیت ارسال نامشخص است. پیش از هر اقدامی YouTube Studio را بررسی کن. ارسال دوبارهٔ این نسخه مسدود است.","Upload uncertain. Check YouTube Studio. This version cannot be uploaded again.")}</p>`;
    return `<h3>${t("شناسهٔ ویدیو دریافت شد","Video ID received")}</h3>
     <bdi>${e(r.video)} · ${e(r.privacy)} · ${e(r.scheduled||"")}</bdi>
     <p>${t("وضعیت کاور","Thumbnail")} · ${e(r.cover)}</p><p>${t("نتیجهٔ پردازش و زمان انتشار را در یوتیوب بررسی کن.","Check processing and visibility in YouTube Studio.")}</p>`
   }
   if(!settings.upload)return `<p>${t("برای آپلود، اتصال گوگل و شناسهٔ کانال لازم است. خروجی روی دستگاه آماده است.","Upload needs a Google connection and channel ID. Your local export is ready.")}</p>`;
   if(review){
    const s=review.status;
    return `<h3>${t("قبل از ارسال به یوتیوب","Before sending to YouTube")}</h3>
     <strong>${e(review.name)} · <bdi>${e(channel)}</bdi></strong>
     <p>${e(review.snippet.title)}</p><details><summary>${t("توضیحات و برچسب‌ها","Description and tags")}</summary><p dir="auto">${e(review.snippet.description)}</p>${e(review.snippet.tags.join(", "))}</details>
     <strong>${e(visibility()[review.visibility])} ${s.publishAt?e(new Date(s.publishAt).toLocaleString(uiLocale.dateLocale))+" · "+e(s.publishAt):""}</strong>
     <p>${t("مخصوص کودک","Made for kids")} · ${choices()[delivery.kids]}<br>${t("محتوای مصنوعی واقع‌نما","Realistic synthetic content")} · ${choices()[delivery.synthetic]}<br>${t("ارسال کاور","Send thumbnail")} · ${choices()[delivery.thumbnail]}</p>
     <small>${t("فایل ویدیو و مشخصات بالا ارسال می‌شود. زیرنویس فایل جداست. تأیید بعدی مرورگر گوگل را برای مجوز آپلود باز می‌کند.","Sends the MP4 and reviewed details. SRT stays separate. Confirmation opens Google for upload permission.")}</small>
     ${btn("upload",t("تأیید ارسال و ورود به گوگل","Confirm upload and sign in"),"csMain")}${btn("adjust",t("تغییر تنظیمات","Change settings"))}`
   }
   return `<h3>${t("آپلود اختیاری به یوتیوب","Optional YouTube upload")}</h3>
   ${select("visibility",t("نمایش","Visibility"),delivery.visibility,visibility())}
   ${delivery.visibility==="schedule"?`<label>${t("به وقت دستگاه","Device local time")} · ${e(Intl.DateTimeFormat().resolvedOptions().timeZone)}<input data-field="when" type="datetime-local" value="${e(delivery.when)}"></label>`:""}
   ${select("kids",t("مخصوص کودکان ساخته شده؟","Made for kids?"),delivery.kids,choices())}
   ${select("synthetic",t("محتوای واقع‌نمای ساختگی یا تغییریافته دارد؟","Realistic altered or synthetic media?"),delivery.synthetic,choices())}
   ${select("thumbnail",t("ارسال کاور جداگانه","Upload thumbnail"),delivery.thumbnail,{no:choices().no,yes:choices().yes})}
   <small>${t("ممکن است یوتیوب آپلود پروژه‌های تأییدنشده را خصوصی نگه دارد. فقط محتوایی را بفرست که حق استفاده از آن را داری.","YouTube may keep uploads from unverified projects private. Verify your media rights first.")}</small>
   ${btn("review",t("بازبینی قبل از ارسال","Review before sending"))}`
  }
  function exports(){
   return `<div class="csSplit"><aside><section>
   <video controls playsinline preload="metadata"></video>
   ${directorNotes()}
   <strong dir="auto">${e(info.title)}</strong><small dir="ltr">${info.size.join(" × ")} · ${info.duration}s</small>
   <div class="csWrap">${info.files.filter(v=>!v.startsWith("frame-")).map(v=>btn("get-"+v,v,v==="video.mp4"?"csMain":"")).join("")}</div>
   <details><summary>${t("تصویر صحنه‌ها","Scene images")}</summary><div class="csWrap">${info.files.filter(v=>v.startsWith("frame-")).map(v=>btn("get-"+v,v)).join("")}</div></details>
   </section></aside><section>${publish()}</section></div>`
  }
  async function asset(name){
   if(urls.has(name))return urls.get(name);
   const id=info.id,pieces=[];let offset=0;
   while(true){
    const r=await api("file",{id,name,offset});
    if(info?.id!==id||!alive())return;
    const raw=Uint8Array.from(atob(r.chunk),c=>c.charCodeAt(0));
    pieces.push(raw);offset+=raw.length;
    if(offset>=r.size||!raw.length)break
   }
   const mime={mp4:"video/mp4",wav:"audio/wav",jpg:"image/jpeg",srt:"application/x-subrip",json:"application/json"}[name.split(".").pop()];
   const url=URL.createObjectURL(new Blob(pieces,{type:mime}));urls.set(name,url);return url
  }
  function redrawBrief(sameLanguage=true){
   const narrator=q('[data-field="dirVoice"]')?.value,tone=q('[data-field="dirTone"]')?.value;
   // Keep the selected local file and review choice only within the same brief.
   const photo=q("[data-dirphoto]"),reviewFirst=q("[data-dir-review]")?.checked;
   const detailsOpen=q(".csDirector details")?.open;
   go(0);
   if(!photo||!q("[data-dirphoto]"))return;
   q("[data-dirphoto]").replaceWith(photo);
   q("[data-dirname]").textContent=photo.files[0]?.name||"";
   q("[data-dir-review]").checked=reviewFirst;
   q(".csDirector details").open=detailsOpen
   if(sameLanguage&&narrator)q('[data-field="dirVoice"]').value=narrator;
   if(tone)q('[data-field="dirTone"]').value=tone
  }
  function go(n){
   motionUI.stop();soundUI.stop();stopTake();
   step=n;alert();
   const names=t(["ایده","سناریو و تصویر","صدا و کاور","خروجی و انتشار"],["Brief","Storyboard","Voice & cover","Export & publish"]);
   q(".csSteps").innerHTML=names.map((name,i)=>`<button data-cs="tab-${i}" ${step===i?'aria-current="step"':""} ${i===3&&!info?.rendered||i>0&&!p.scenes.length?"disabled":""}><b>${i+1}</b>${name}</button>`).join("");
   main.innerHTML=[brief,board,finish,exports][n]();main.scrollTop=0;
   q(".csActions").innerHTML=(n?btn("back",t("قبلی","Back")):"")+(n===0?btn("write",t("ساخت سناریو","Draft script"),"csMain"):n===1?btn("finish",t("صدا و کاور","Voice & cover"),"csMain"):n===2?btn("render",t("ساخت ویدیو روی دستگاه","Render on device"),"csMain"):btn("blank",t("ویدیوی بعدی","Next video")));
   paint().catch(err=>alert(err.message,true));
   const video=q("video");if(video){
    if(!motionUI.active())artwork(p,settings.name,0).then(raw=>video.poster="data:image/jpeg;base64,"+raw).catch(()=>{});
    asset("video.mp4").then(v=>{if(v)video.src=v}).catch(err=>alert(err.message,true))
   }
  }
  async function save(render){
   soundUI.stop();stopTake();
   if(p.motion)motionUI.clean();
   const d={project:p};
   if(render){
    if(p.voice==="recorded"&&!p.pcm)throw Error(t("فایل صدا را انتخاب کن.","Select audio first."));
    await document.fonts.ready;
    if(!motionUI.active()){
     d.frames=[];for(let i=0;i<p.scenes.length;i++)d.frames.push(await artwork(p,settings.name,i))
    }
    d.thumbnail=await artwork(p,settings.name,0,true)
   }
   if(new Blob([JSON.stringify(d)]).size>8350000)throw Error(t("حجم زیاد است. صدا را کوتاه‌تر یا عکس‌ها را کمتر کن.","Shorten the recording or use fewer images."));
   const result=await api(render?"render":"save",d);
   settings.saved.unshift(result);dirty=false;
   if(render){free();info=result;review=null;delivery={visibility:"private",kids:"",synthetic:"",when:"",thumbnail:"no"};go(3)}
   else if(step===0)go(0);
   alert(render?t("ساخته شد و روی دستگاه ماند.","Rendered and kept locally."):t("نسخه ذخیره شد.","Version saved."))
  }
  async function act(key){
   if(key==="listen")return job(t("ساخت صدای این صحنه…","Synthesizing this scene…"),async()=>{
    soundUI.stop();
    const clip=q("[data-voice-clip]");stopTake();
    const r=await api("voice_preview",{project:{...p,speech:p.speech||defaults()},index});
    if(!alive())return;
    const bytes=Uint8Array.from(atob(r.clip),c=>c.charCodeAt(0));
    const url=URL.createObjectURL(new Blob([bytes],{type:"audio/wav"}));
    urls.set("voicePreview",url);clip.hidden=false;clip.src=url;
    await clip.play().catch(()=>alert(t("پخش را بزن.","Press play.")))
   });
   if(key==="direct")return direct();
   if(key==="close")return close();
   if(key==="blank"&&leave()){p=fresh();index=0;reset();dirty=false;go(0);return}
   if(key.startsWith("tab-"))return go(+key.slice(4));
   if(key==="back")return go(step-1);
   if(key.startsWith("scene-")){index=+key.slice(6);return go(1)}
   if(key.startsWith("sample-")||key.startsWith("idea-")){
    if(!leave())return;
    const id=key.split("-")[1],sample=examples()[id];
    p=fresh();index=0;
    if(sample){[p.topic,p.fact1,p.fact2,p.goal]=sample;p.style=id}
    else p.topic=settings.suggestions[+id].topic;
    reset();go(0);q('[data-field="fact1"]').focus();return
   }
   if(["prev","next","add","remove","noimage","nophoto"].includes(key)){
    if(key==="remove"&&p.scenes.length>1){p.scenes.splice(index,1);index=Math.min(p.scenes.length-1,index)}
    if(key==="add"&&p.scenes.length<12){p.scenes.splice(++index,0,scene())}
    if(key==="prev"||key==="next"){
     const k=index+(key==="prev"?-1:1);if(!p.scenes[k])return;
     [p.scenes[k],p.scenes[index]]=[p.scenes[index],p.scenes[k]];index=k
    }
    if(key==="noimage")p.scenes[index].image="";
    if(key==="nophoto")p.photo="";
    reset();return go(step)
   }
   if(key==="finish")return go(2);
   if(key==="illustrate"&&settings.art)return job(t("ساخت تصویر روی دستگاه…","Generating locally…"),async()=>{
    const cover=step===2,prompt=(cover?p.artPrompt:p.scenes[index].cue)?.trim();
    if(!prompt)throw Error(t("توصیف تصویر را بنویس.","Describe the image."));
    const r=await call("assist_background",{channel_id:channel,engine:settings.art,prompt,tall:!cover&&p.format==="short"},owner);
    if(!alive())return;
    const img=await picture("data:image/png;base64,"+r.png),canvas=document.createElement("canvas");
    canvas.width=img.width;canvas.height=img.height;canvas.getContext("2d").drawImage(img,0,0);
    (cover?p:p.scenes[index])[cover?"photo":"image"]=canvas.toDataURL("image/jpeg",.88).split(",")[1];
    reset();go(step)
   });
   if(key==="adjust"){review=null;return go(3)}
   const messages={write:t("در حال نوشتن…","Writing…"),render:t("در حال ساخت ویدیو روی دستگاه…","Rendering locally…"),upload:t("ورود گوگل و ارسال به یوتیوب…","Waiting for sign-in and upload…")};
   return job(messages[key]||t("در حال آماده‌سازی…","Working…"),async()=>{
    if(key==="write")return write();
    if(key==="save"||key==="render")return save(key==="render");
    if(key.startsWith("get-")){
     const name=key.slice(4),a=document.createElement("a");a.href=await asset(name);a.download=name;a.click()
    }
    if(key==="review"){
     if(!delivery.kids||!delivery.synthetic)throw Error(t("مخاطب کودک و محتوای مصنوعی را مشخص کن.","Specify audience and disclosure."));
     const scheduled=delivery.visibility==="schedule",date=new Date(delivery.when);
     if(scheduled&&(!Number.isFinite(date.getTime())||date.getTime()<=Date.now()))throw Error(t("زمان آینده انتخاب کن.","Choose a future time."));
     review=await api("review",{id:info.id,visibility:delivery.visibility,thumbnail:delivery.thumbnail==="yes",kids:delivery.kids==="yes",synthetic:delivery.synthetic==="yes",publishAt:scheduled?date.toISOString():null});
     go(3)
    }
    if(key==="upload"&&review){
     const ticket=review.ticket;review=null;
     try{info.receipt=await api("upload",{ticket,id:info.id,confirm:true})}
     finally{go(3)}
    }
   })
  }
  dialog.onclick=ev=>{const b=ev.target.closest("[data-cs]");if(b&&!busy)act(b.dataset.cs).catch(err=>alert(err.message,true))};
  dialog.oninput=ev=>{
   if(ev.target.hasAttribute("data-pace")||ev.target.hasAttribute("data-words")){
    p.speech=p.speech||defaults();
    if(ev.target.hasAttribute("data-pace")){
     p.speech.speed=+ev.target.value;q("[data-rate]").textContent=p.speech.speed+"%"
    }else p.speech.words=ev.target.checked;
    const clip=q("[data-voice-clip]");clip.pause();clip.hidden=true;
    reset();q('[data-cs="tab-3"]').disabled=true;return
   }
   const el=ev.target,k=el.dataset.field;if(!k||el.tagName==="SELECT")return;
   if(k==="when"){delivery.when=el.value;return}
   const target=["caption","cue","text","seconds"].includes(k)?p.scenes[index]:p;
   target[k]=k==="seconds"?+el.value:el.value;
   reset();const end=q('[data-cs="tab-3"]');if(end)end.disabled=true;
   if(k==="caption"&&motionUI.active())motionUI.draw();
   else if(k==="caption"||k==="cover"||k==="seconds"&&motionUI.active())paint().catch(err=>alert(err.message,true))
  };
  dialog.onchange=ev=>{
   const el=ev.target,k=el.dataset.field,v=el.value;
   if(el.hasAttribute("data-dirphoto")){q("[data-dirname]").textContent=el.files[0]?.name||"";return}
   if(el.dataset.file&&el.files[0]){
    const blob=el.files[0],what=el.dataset.file;
    return job(t("خواندن فایل…","Reading file…"),async()=>{
     if(blob.size>40000000)throw Error("40 MB max");
     if(what==="audio")p.pcm=await audioTrack(blob);
     else{
      const bitmap=await createImageBitmap(blob),canvas=document.createElement("canvas"),scale=Math.min(1,1400/Math.max(bitmap.width,bitmap.height));
      canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);
      canvas.getContext("2d").drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
      (what==="photo"?p:p.scenes[index])[what]=canvas.toDataURL("image/jpeg",.79).split(",")[1]
     }
     reset();go(step)
    })
   }
   if(!k||el.tagName!=="SELECT")return;
   if(k==="dirVoice"||k==="dirTone")return;
   if(k==="readScene"){index=+v;return go(2)}
   if(k==="tone"||k==="speaker"){
    p.speech=p.speech||defaults();
    if(k==="tone")p.speech.tone=v;else p.scenes[index].speaker=v;
    reset();return go(2)
   }
   if(k==="voice"){
    if(Object.hasOwn(voiceOptions(),v))p.speech=p.speech||defaults();
    else delete p.speech
   }
   if(k==="writer"){writer=v;return redrawBrief()}
   if(k==="saved"||k==="card"){
    el.value="";if(!v||!leave())return;
    return job(t("باز کردن…","Opening…"),async()=>{
     if(k==="saved"){
      const r=await api("open",{id:v});free();index=0;info=r.info;p=r.project;dirty=false;review=null;
      delivery={visibility:"private",kids:"",synthetic:"",when:"",thumbnail:"no"};
      return go(info.rendered?3:p.scenes.length?1:0)
     }
     const c=settings.cards[+v.slice(1)];
     const lines=[c.hook,c.script,c.cta].filter(Boolean).flatMap(x=>x.match(/[\s\S]{1,550}(?:\s|$)|[\s\S]{1,550}/gu)||[]);
     if(lines.length>12)throw Error(t("متن این پروژه بیشتر از ۱۲ صحنه می‌شود. یک بخش را برای ساخت انتخاب کن.","This script exceeds 12 scenes. Start with a shorter excerpt."));
     p=fresh();p.topic=c.topic||crop(c.title,250);
     populate(c.title,lines.length?lines:[c.title]);p.cover=crop(c.thumb||c.title,90);
     p.description=crop(c.description||p.description,4400);p.tags=crop(c.tags||p.tags,450);go(1)
    })
   }
   if(Object.hasOwn(delivery,k)){delivery[k]=v;review=null;if(k==="visibility")go(3);return}
   if(k==="language"){
    if(p.voice!=="recorded")p.voice="silent";
    delete p.speech;p.scenes.forEach(s=>delete s.speaker)
   }
   if(step===0&&k==="format"){p.format=v;reset();q('[data-cs="tab-3"]').disabled=true;return}
   p[k]=v;reset();if(step===0)return redrawBrief(k!=="language");go(step)
  };
  await job(t("خواندن داده‌های محلی…","Reading local data…"),async()=>{
   settings=await api("start");p=fresh();q("header small").textContent=settings.name;
   models={"":t("قالب آفلاین · بدون مدل","Offline template · no model")};
   if(settings.offlineWriter)models[settings.offlineWriter]=settings.offlineWriter;
   go(0)
  });
  if(!settings)return;
  const [available]=await Promise.all([call("welcome_models",{},owner).catch(()=>({names:[]})),window.aiHub?.refresh().catch(()=>null)]);
  for(const name of available.names)if(!name.startsWith("@"))models[name]=name+" · "+t("محلی","Local");
  if(window.aiHub?.options().includes("@gemini"))models["@gemini"]="Gemini · "+t("ابری با تأیید","Cloud with approval");
  const sel=q('[data-field="writer"]');
  if(sel)for(const [id,name] of Object.entries(models))if(id&&id!==settings.offlineWriter)sel.add(new Option(name,id))
 }
 return {open}
})();
