"use strict";
// Sound controls only send decoded PCM, mix parameters and the local channel ID.
function StudioSound(dialog,project,index,settings,dirty,api,job,notify,t,e){
 const q=x=>dialog.querySelector(x);
 let url="",from=0,lastProject;
 const defaults=()=>{
  let seed=17;
  for(const ch of project().topic+" "+project().title)seed=(seed*31+ch.codePointAt(0))%999999;
  return {mode:"off",style:"mystery",track:"",music:48,fx:50,duck:true,effects:false,loop:true,offset:0,seed:1+seed}
 };
 const get=()=>project().audio||defaults();
 const table=(fa,en,keys)=>Object.fromEntries(keys.split(" ").map((k,i)=>[k,t(fa,en).split("|")[i]]));
 const moods=table("خودکار|ملایم|اوج‌گیری|اعلام نتیجه|مکث موسیقی","Automatic|Soft|Build up|Reveal|Music break","auto soft build reveal pause");
 const modes=table("خاموش|آهنگ‌سازی روی دستگاه|کتابخانهٔ محلی","Off|Compose on device|Local library","off score library");
 const styles=table("معمایی|آرام|شاد و آموزشی|پرانرژی|سینمایی","Mystery|Calm|Bright|Pulse|Cinematic","mystery calm bright pulse cinema");
 const cues=table("خودکار|بدون افکت|عبور|ورق خوردن|ضربهٔ کوتاه|درخشش|تیک ساعت|تأیید|ضربهٔ بم|پاپ|خط زدن","Automatic|No effect|Sweep|Flip|Tap|Sparkle|Tick|Check|Impact|Pop|Strike","auto none sweep flip tap spark tick check hit pop strike");
 function pick(k,label,value,options){
  return `<label>${label}<select data-sound="${k}">${Object.entries(options).map(([v,n])=>`<option value="${e(v)}" ${String(value)===v?"selected":""}>${e(n)}</option>`).join("")}</select></label>`
 }
 const num=(key,label,value,max)=>`<label>${label}<input type="number" dir="ltr" data-sound="${key}" min="0" max="${max}" step="1" value="${value}"></label>`;
 const yes=(key,label,on)=>`<label class="saToggle"><input type="checkbox" data-sound="${key}" ${on?"checked":""}>${label}</label>`;
 const level=(key,label,value)=>`<label class="saLevel"><span>${label} <output dir="ltr">${value}%</output></span><input type="range" dir="ltr" data-sound="${key}" min="0" max="100" step="1" value="${value}"></label>`;
 function scene(){
  const s=project().scenes[index()];
  return `<details class="saScene"><summary>${t("صدای این صحنه","Scene sound")}</summary><div class="csRow">
    ${pick("mood",t("حس موسیقی ساخته‌شده","Score mood"),s.mood||"auto",moods)}
    ${pick("cueSound",t("افکت صحنه","Scene cue"),s.cueSound||"auto",cues)}
    ${num("cueTime",t("زمان افکت دستی ٪","Manual cue time %"),s.cueTime||0,99)}
    </div><small>${t("موسیقی و افکت‌ها را در «صدا و کاور» فعال کن. هر لایه هم افکت جدا دارد.","Enable music and effects in Voice & cover. Each layer has its own sound setting.")}</small></details>`
 }
 function controls(){
  const a=get(),tracks=settings().musicLibrary||[],music=a.mode!=="off";
  if(lastProject!==project()){lastProject=project();from=0}
  from=Math.min(from,project().scenes.length-1);
  const items={"":t("انتخاب قطعه","Select a track"),...Object.fromEntries(tracks.map(x=>[x.id,x.name+" · "+Math.round(x.seconds)+"s"]))};
  if(a.track&&!items[a.track])items[a.track]=t("قطعه موجود نیست","Missing track");
  return `<h3>${t("موسیقی و افکت‌ها","Music & effects")}</h3>
   ${!settings().audioMix?`<small>${t("برای میکس، Node.js و FFmpeg روی دستگاه لازم است.","Local mixing needs Node.js and FFmpeg.")}</small>`:""}
   ${pick("mode",t("موسیقی پس‌زمینه","Background music"),a.mode,modes)}
   ${a.mode==="score"?`<div class="csRow">${pick("style",t("سبک آهنگ","Style"),a.style,styles)}
    <div><small>${t("تنظیم","Variation")} · ${a.seed}</small><button type="button" data-remix>${t("ساخت ملودی دیگر","New melody")}</button></div></div>`:""}
   ${a.mode==="library"?`${pick("track",t("قطعه‌های این کانال","Channel tracks"),a.track,items)}
    <label class="csFile">${t("+ افزودن موسیقی شخصی","+ Import music")}<input type="file" data-musicfile accept="audio/*"></label>
    <small>${t("فایل مجاز خودت، بین ۱ ثانیه و ۵ دقیقه. یک نسخه فقط در کتابخانهٔ محلی کانال ذخیره می‌شود.","Use your own licensed audio, 1 s to 5 min. A copy stays in this local channel library.")}</small>
    ${a.track?num("offset",t("شروع از ثانیه","Track start (s)"),a.offset,Math.max(0,Math.ceil(tracks.find(v=>v.id===a.track)?.seconds||1)-1))+yes("loop",t("تکرار نرم تا پایان ویدیو","Crossfade and loop to fit"),a.loop):""}`:""}
   ${music?level("music",t("بلندی موسیقی","Music level"),a.music)+yes("duck",t("کاهش خودکار موسیقی هنگام گفتار","Lower music during speech"),a.duck):""}
   ${yes("effects",t("افکت‌های هماهنگ با حرکت‌ها","Sync effects with motion"),a.effects)}
   ${a.effects?level("fx",t("بلندی افکت‌ها","Effect level"),a.fx):""}
   ${music||a.effects?`<div class="saListen">${pick("from",t("شروع پیش‌شنوی","Preview from"),from,Object.fromEntries(project().scenes.map((s,i)=>[i,(i+1)+" · "+(s.caption||s.text).slice(0,24)])))}
     <button type="button" data-listen class="csOn">${t("شنیدن میکس · تا ۱۲ ثانیه","Preview mix · up to 12s")}</button>
     <audio controls hidden preload="none"></audio></div>`:""}`
 }
 function stop(){
  const player=q(".saListen audio");
  if(player){player.pause();player.removeAttribute("src");player.hidden=true}
  if(url){URL.revokeObjectURL(url);url=""}
 }
 function refresh(){
  stop();const node=q(".saPanel");if(node)node.innerHTML=controls()
 }
 function change(key,value){
  stop();
  if(key==="from"){from=+value;return}
  const a=project().audio??=defaults();
  const sc=["mood","cueSound","cueTime"].includes(key);
  (sc?project().scenes[index()]:a)[key]=value;
  if(key==="track")a.offset=0;
  dirty();
  if(["mode","effects","track","seed"].includes(key))refresh()
 }
 async function listen(){
  stop();
  q("[data-voice-clip]")?.pause();
  const result=await api("audio_preview",{project:project(),index:from});
  const player=q(".saListen audio");
  if(!player)return;
  url=URL.createObjectURL(new Blob([Uint8Array.from(atob(result.clip),c=>c.charCodeAt(0))],{type:"audio/wav"}));
  player.hidden=false;player.src=url;
  player.scrollIntoView({block:"nearest"});
  await player.play().catch(()=>{})
 }
 async function addTrack(file){
  stop();
  if(file.size>80*1024*1024)throw Error("80 MB max");
  const ctx=new AudioContext({sampleRate:48000});
  let src;
  try{src=await ctx.decodeAudioData(await file.arrayBuffer())}
  catch{throw Error(t("فایل خوانده نشد. WAV یا MP3 را امتحان کن.","Could not decode audio. Try WAV or MP3."))}
  finally{await ctx.close()}
  if(src.duration<1||src.duration>300)throw Error(t("مدت موسیقی باید بین ۱ تا ۳۰۰ ثانیه باشد.","Choose a track between 1 and 300 seconds."));
  const off=new OfflineAudioContext(2,Math.round(src.duration*48000),48000),node=off.createBufferSource();
  node.buffer=src;node.connect(off.destination);node.start();
  const decoded=await off.startRendering(),left=decoded.getChannelData(0),right=decoded.getChannelData(1);
  const name=file.name.replace(/[\\/\x00-\x1f]/g," ").trim().slice(0,110)||"Music";
  let result,size=left.length*4;
  for(let i=0;i<left.length;i+=480000){
   const frames=Math.min(480000,left.length-i),v=new DataView(new ArrayBuffer(frames*4));
   const pcm=x=>Math.round(Math.max(-1,Math.min(1,x))*32767);
   for(let j=0;j<frames;j++){v.setInt16(4*j,pcm(left[i+j]),true);v.setInt16(4*j+2,pcm(right[i+j]),true)}
   const bytes=new Uint8Array(v.buffer);let binary="";
   for(let j=0;j<bytes.length;j+=16000)binary+=String.fromCharCode(...bytes.subarray(j,j+16000));
   result=await api("music_import",{id:result?.id,offset:i*4,size,name,chunk:btoa(binary)});
   notify(t("ذخیرهٔ محلی","Importing locally")+" · "+Math.round(result.offset*100/size)+"%")
  }
  settings().musicLibrary.unshift(result.item);change("track",result.id);
  notify(t("موسیقی به کتابخانهٔ محلی اضافه شد.","Added to the local library."))
 }
 dialog.addEventListener("input",ev=>{
  const el=ev.target;
  if(el.dataset.sound&&el.type==="range"){
   el.parentElement.querySelector("output").value=el.value+"%";change(el.dataset.sound,+el.value)
  }
 });
 dialog.addEventListener("change",ev=>{
  const el=ev.target,key=el.dataset.sound;
  if(el.hasAttribute("data-musicfile")&&el.files[0]){
   const file=el.files[0];el.value="";return job(t("خواندن موسیقی…","Reading music…"),()=>addTrack(file))
  }
  if(!key||el.type==="range")return;
  if(el.type==="number")el.value=String(Math.max(0,Math.min(+el.max,Math.round(+el.value||0))));
  change(key,el.type==="checkbox"?el.checked:el.type==="number"?+el.value:el.value)
 });
 dialog.addEventListener("click",ev=>{
  if(dialog.hasAttribute("aria-busy"))return;
  if(ev.target.closest("[data-remix]"))change("seed",get().seed%999999+1);
  if(ev.target.closest("[data-listen]"))job(t("ساخت پیش‌شنوی…","Mixing preview…"),listen)
 });
 return {scene,controls,stop,cues}
}
