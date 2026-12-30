"use strict";
function MotionEditor(dialog,project,index,settings,dirty,rerender,notify,job,t,e,cues){
 const q=s=>dialog.querySelector(s),conf=()=>project().motion;
 const scene=()=>project().scenes[index()];
 const track=()=>scene().motion??={template:"focus",camera:"push",transition:"dissolve",title:"",details:"",layers:[]};
 const active=()=>!!conf()?.enabled;
 const fresh=()=>({enabled:true,brand:String(settings().name||"").slice(0,100),palette:"mint",assets:{}});
 const button=(key,name,state="")=>`<button type="button" data-mo="${key}" class="${state}">${name}</button>`;
 const pick=(key,label,value,options)=>`<label>${label}<select data-mval="${key}">${Object.entries(options).map(([v,n])=>`<option value="${e(v)}" ${value===v?"selected":""}>${e(n)}</option>`).join("")}</select></label>`;
 const text=(key,label,value,limit)=>`<label>${label}<input type="text" data-mval="${key}" value="${e(value||"")}" dir="auto" maxlength="${limit}"></label>`;
 const input=(key,label,value,min,max)=>`<label>${label}<input type="number" dir="ltr" step="any" min="${min}" max="${max}" data-mval="${key}" value="${Math.round(value*100)/100}"></label>`;
 const choices=(ids,fa,en)=>Object.fromEntries(ids.split(" ").map((id,i)=>[id,t(fa,en).split("|")[i]]));
 const kinds=choices("text label number timer bar ring check cross panel slot image","متن|برچسب|شمارنده|شمارش معکوس|نوار|حلقه|تیک|ضربدر|کادر|جای خالی|تصویر","Text|Badge|Counter|Countdown|Bar|Ring|Check|Cross|Panel|Placeholder|Image");
 const templates=choices("focus steps compare stat quote stage","تمرکز|مراحل|مقایسه|آمار|نقل‌قول|چیدمان آزاد","Spotlight|Steps|Comparison|Statistic|Quote|Free layout");
 const poses={x:[t("افقی","X")+" %",-150,250],y:[t("عمودی","Y")+" %",-150,250],scale:[t("مقیاس","Scale")+" %",0,500],angle:[t("چرخش","Rotate")+" °",-1440,1440],opacity:[t("وضوح","Opacity")+" %",0,100],flip:[t("ورق زدن","Flip")+" °",-360,360]};
 let at=63,chosen=0,open=false,last=null,engine=null,ticket=0,raf=0,seconds=1;
 const layer=()=>track().layers[chosen];
 function mode(){
  return `<div class="csWrap moMode">${button("animated",t("انیمیشن محلی","Local motion"),active()?"csOn":"")}${button("classic",t("کلاسیک","Classic"),active()?"":"csOn")}${!settings().animation?`<small>${t("برای رندر انیمیشن، راهنمای نصب محلی را در docs/CONTENT-STUDIO.md ببین.","Local rendering setup is in docs/CONTENT-STUDIO.md.")}</small>`:""}</div>`
 }
 function controls(){
  const m=track();
  if(last!==scene()){last=scene();chosen=Math.max(0,m.layers.length-1);at=63;open=false}
  chosen=Math.min(chosen,Math.max(0,m.layers.length-1));
  return `<div class="moEdit">
   <div class="csRow">${pick("template",t("طرح صحنه","Layout"),m.template,templates)}
   ${pick("palette",t("رنگ کل ویدیو","Video palette"),conf().palette,choices("mint lilac amber blue","نعنایی|یاسی|کهربایی|آبی","Mint|Lilac|Amber|Blue"))}</div>
   ${text("title",t("تیتر کوتاه","Short heading"),m.title,90)}
   ${m.template==="stage"?"":text("details",m.template==="stat"?t("عدد، مثلاً ۷۵٪","Number, e.g. 75%"):t("محتوای طرح · موارد را با | جدا کن","Visual details · separate items with |"),m.details,250)}
   <div class="csRow">${pick("camera",t("دوربین","Camera"),m.camera,choices("push still pull glide","نزدیک‌شدن|ثابت|دورشدن|حرکت افقی","Push in|Locked|Pull out|Pan"))}
   ${pick("transition",t("ورود صحنه","Transition"),m.transition,choices("dissolve cut wipe slide","ترکیب تدریجی|برش|پرده|لغزش","Dissolve|Cut|Wipe|Slide"))}</div>
   <details class="moStack" ${open?"open":""}><summary>${t("لایه‌ها و زمان‌بندی","Layers & timing")} · ${m.layers.length}</summary>
    <div class="csWrap">${pick("addKind",t("لایهٔ جدید","New layer"),"text",Object.fromEntries(Object.entries(kinds).slice(0,-1)))}
    ${button("add",t("+ افزودن","+ Add"))}<label class="csFile">${t("+ تصویر","+ Image")}<input type="file" data-masset accept="image/png,image/jpeg,image/webp"></label></div>
    <div data-mlayers>${layers()}</div>
   </details></div>`
 }
 function layers(){
  const l=layer();if(!l)return "";
  const opts=Object.fromEntries(track().layers.map((x,i)=>[i,(i+1)+" · "+kinds[x.kind]+" "+String(x.value||x.asset||"").slice(0,28)]));
  return `<div class="moEdit">${pick("layer",t("لایهٔ انتخابی","Selected layer"),String(chosen),opts)}
   <div class="csWrap">${button("front",t("جلوتر","Forward"))}${button("behind",t("عقب‌تر","Backward"))}${button("remove",t("حذف لایه","Remove layer"))}</div>
   ${["text","number","timer","label"].includes(l.kind)?text("value",t("محتوا","Content"),l.value,160):""}
   ${l.kind!=="image"?pick("color",t("رنگ","Color"),l.color,choices("paper ink accent gold red dim","سفید|تیره|اصلی|طلایی|قرمز|خاکستری","White|Dark|Accent|Gold|Red|Gray")):pick("back",t("پشت تصویر","Reverse face"),l.back||"",{"":t("همین تصویر","Same image"),...Object.fromEntries(Object.keys(conf().assets).map(id=>[id,id]))})}
   <div class="csRow">${pick("effect",t("ورود","In"),l.effect,choices("none rise drop glide pop flip spin fade draw","بدون افکت|بالا آمدن|افتادن|لغزش|جهش|ورق خوردن|چرخش|ظاهر شدن|ترسیم","None|Rise|Drop|Glide|Pop|Flip|Spin|Fade|Draw"))}
   ${pick("exit",t("خروج","Out"),l.exit||"none",choices("none fade rise drop shrink","بدون افکت|محو|بالا|پایین|کوچک شدن","None|Fade|Rise|Drop|Shrink"))}
   ${input("start",t("شروع","Start")+" %",l.start||0,0,99.99)}${input("end",t("پایان","End")+" %",l.end??100,.01,100)}
   ${input("w",t("عرض","Width")+" %",l.w,.1,200)}${input("h",t("ارتفاع","Height")+" %",l.h,.1,150)}
   ${input("speed",t("زمان ورود (ثانیه)","In time (s)"),l.speed||.45,.05,6)}
   ${pick("ease",t("مسیر حرکت","Easing"),l.ease||"smooth",choices("smooth linear out spring","نرم|خطی|کاهش سرعت|فنری","Smooth|Linear|Ease out|Spring"))}</div>
   <div class="csRow">${input("depth",t("تأثیر دوربین · ۰ تا ۲","Camera influence · 0 to 2"),l.depth??1,0,2)}
   ${pick("sound",t("افکت صوتی لایه","Layer sound"),l.sound||"auto",cues)}</div>
   <small>${t("لایه را روی تصویر بکش. برای حرکت، زمان را تغییر بده، نقطه بگذار و لایه را دوباره بکش. بعد از اولین نقطه، کشیدن در زمان جدید خودش نقطه می‌سازد.","Drag a layer in the preview. Scrub, add a keyframe, then drag again. Once keyed, dragging at a new time inserts a keyframe.")}</small>
   <div class="csWrap">${button("base",t("شروع","Start"))}${(l.keys||[]).map((k,i)=>button("jump"+i,"◆ "+k.t+"%")).join("")}</div>
   <div data-mpose>${pose()}</div>
  </div>`
 }
 function pose(){
  const l=layer();if(!l)return "";
  const key=l.keys?.find(k=>k.t===at),p=key?StudioMotion.at(l,at):{x:50,y:50,angle:0,scale:100,opacity:100,flip:0,...l};
  return `<div class="csWrap">${button(key?"unkey":"key",key?t("حذف نقطه","Remove keyframe"):t("＋ نقطهٔ حرکت","＋ Keyframe"),"csOn")}<small>${key?"◆ "+at+"%":t("ویرایش حالت اولیه","Editing base pose")}</small></div>
  <div class="csRow">${Object.entries(poses).filter(([k])=>k!=="flip"||l.kind==="image").map(([k,[label,min,max]])=>input(k,label,p[k],min,max)).join("")}</div>`
 }
 function preview(){
  const wide=project().format==="wide";
  return `<section class="csPreview moPreview"><canvas width="${wide?1280:720}" height="${wide?720:1280}" aria-label="${t("پیش‌نمایش متحرک","Animated preview")}"></canvas>
   <div class="csWrap">${button("play",t("پخش صحنه","Play scene"),"csOn")}<output data-mtime dir="ltr"></output></div>
   <input type="range" dir="ltr" min="0" max="100" step="0.1" value="${at}" data-mscrub aria-label="${t("زمان صحنه","Scene time")}">
   <small>${t("پیش‌نمایش بی‌صدا · زمان تقریبی","Silent preview · approximate timing")} · 24 fps</small></section>`
 }
 function pause(){
  cancelAnimationFrame(raf);raf=0;
  const b=q('[data-mo="play"]');if(b)b.textContent=t("پخش صحنه","Play scene")
 }
 let drag=null;
 function stop(){pause();ticket++;drag=null;engine=null}
 function draw(){
  if(!engine)return;
  engine.frame(q(".moPreview canvas"),index(),at/100);
  q("[data-mscrub]").value=at;
  q("[data-mtime]").textContent=(seconds*at/100).toFixed(2)+" / "+seconds.toFixed(2)+" s · "+at.toFixed(1)+"%"
 }
 function updatePose(){
  const target=q("[data-mpose]");if(target)target.innerHTML=pose()
 }
 function seek(x){pause();at=x;draw();updatePose()}
 function play(){
  if(raf)return seek(Math.round(at*10)/10);
  if(!engine)return;
  const start=performance.now();
  q('[data-mo="play"]').textContent=t("توقف","Pause");
  function tick(now){
   if(!dialog.open||!engine)return stop();
   at=Math.max(0,(now-start)/seconds/10);
   if(at>=100)return seek(100);
   draw();raf=requestAnimationFrame(tick)
  }
  raf=requestAnimationFrame(tick)
 }
 function canvas(w,h){
  const node=document.createElement("canvas");node.width=w;node.height=h;return node
 }
 async function mount(){
  stop();
  const id=ticket,p=project();
  if(!active()||!q(".moPreview"))return;
  try{
   const images=await StudioMotion.load(p,b=>{
    const im=new Image();im.src="data:image/"+(b.startsWith("iVBOR")?"png":"jpeg")+";base64,"+b;
    return im.decode().then(()=>im)
   });
   if(id!==ticket)return;
   const lengths=p.scenes.map(s=>Math.max(1,s.seconds||1)),sum=lengths.reduce((x,y)=>x+y);
   const ratio=p.voice==="recorded"&&p.pcm?p.pcm.length*.75/32000/sum:1;
   seconds=lengths[index()]*ratio;
   engine=StudioMotion.create(p,images,canvas,lengths.map(x=>x*ratio),'Vazirmatn,"Segoe UI",Tahoma,sans-serif');
   draw()
  }catch{if(id===ticket)notify(t("تصویر پیش‌نمایش خوانده نشد.","Cannot read preview image."),true)}
 }
 function refresh(){q("[data-mlayers]").innerHTML=layers();draw()}
 function add(kind,asset=""){
  const items=track().layers;
  if(items.length>=32)return notify(t("حداکثر ۳۲ لایه در هر صحنه","Up to 32 layers per scene"),true);
  const sizes={image:[54,40],label:[32,7],text:[45,10],bar:[36,1],panel:[42,20]};
  const [w,h]=sizes[kind]||[17,14],wide=project().format==="wide";
  const value=kind==="number"?"100":kind==="timer"?"3":kinds[kind];
  chosen=items.length;
  items.push({kind,asset,value,x:wide?27:50,y:wide?72:48,w,h,color:"accent",keys:[],
   effect:["bar","ring","cross","check"].includes(kind)?"draw":"rise"});
  dirty();refresh()
 }
 function clean(){
  const m=conf(),used=new Set([m.logo,m.backdrop]);
  for(const s of project().scenes)for(const l of s.motion?.layers||[]){used.add(l.asset);used.add(l.back)}
  for(const k in m.assets)if(!used.has(k))delete m.assets[k]
 }
 async function upload(file){
  if(file.size>40000000||!["image/png","image/jpeg","image/webp"].includes(file.type))throw Error("PNG, JPEG, WebP · 40 MB");
  const m=conf();
  if(Object.keys(m.assets).length>=48||track().layers.length>=32)throw Error(t("ظرفیت تصویر یا لایه تکمیل شده.","Image or layer limit reached."));
  const pic=await createImageBitmap(file);
  const k=Math.min(1,1200/Math.max(pic.width,pic.height));
  const box=canvas(Math.max(1,Math.round(pic.width*k)),Math.max(1,Math.round(pic.height*k)));
  box.getContext("2d").drawImage(pic,0,0,box.width,box.height);pic.close();
  const bytes=box.toDataURL(file.type==="image/jpeg"?"image/jpeg":"image/png",.85).split(",")[1];
  if(bytes.length>1800000)throw Error(t("ابعاد تصویر را کوچک‌تر کن.","Reduce the image dimensions."));
  const name="img"+Date.now();m.assets[name]=bytes;add("image",name);await mount()
 }
 function action(k){
  if(k==="play")return play();
  pause();notify();
  if(k==="animated"||k==="classic"){
   if(active()===(k==="animated"))return;
   if(!conf())project().motion=fresh();
   conf().enabled=k==="animated";dirty();return rerender()
  }
  if(k==="add")return add(q("[data-mval=addKind]").value);
  const l=layer(),list=track().layers;if(!l)return;
  const keys=l.keys??=[];
  if(k.startsWith("jump"))return seek(keys[Number(k.slice(4))].t);
  if(k==="base")return seek(l.start||0);
  if(k==="key"){
   if(at<(l.start||0)||at>(l.end??100)||keys.length>=32)return notify(t("نقطه باید در زمان نمایش لایه باشد. حداکثر ۳۲ نقطه.","Set the time within the layer. Up to 32 keyframes."),true);
   if(keys.some(v=>v.t===at))return updatePose();
   const v=StudioMotion.at(l,at);
   for(const name in poses)v[name]=Math.min(poses[name][2],Math.max(poses[name][1],v[name]));
   keys.push({t:at,...v});keys.sort((a,b)=>a.t-b.t)
  }else if(k==="unkey")l.keys=keys.filter(o=>o.t!==at);
  else if(k==="remove"){list.splice(chosen,1);chosen=Math.max(0,chosen-1);clean()}
  else{
   const next=chosen+(k==="front"?1:-1);if(!list[next])return;
   [list[chosen],list[next]]=[list[next],l];chosen=next
  }
  dirty();refresh()
 }
 function edit(el){
  const key=el.dataset.mval;if(!key||key==="addKind")return;
  pause();notify();
  if(key==="layer"){chosen=Number(el.value);return refresh()}
  const l=layer(),isPose=Object.hasOwn(poses,key);
  const dest=key==="palette"?conf():["title","details","camera","transition","template"].includes(key)?track():isPose?l.keys?.find(k=>k.t===at)||l:l;
  let v=el.value;
  if(el.type==="number"){
   v=Number(v);
   const min=Number(el.min),max=Number(el.max);
   if(el.value===""||v<min||v>max||
      key==="start"&&(v>=(l.end??100)||v>l.keys?.[0]?.t)||
      key==="end"&&(v<=(l.start||0)||v<l.keys?.at(-1)?.t)){
    notify(t("مقدار یا بازهٔ زمانی با نقاط حرکت سازگار نیست.","Value out of range or keyframe outside layer."),true);return refresh()
   }
  }
  dest[key]=v;dirty();
  if(key==="template"){open=q(".moStack").open;return rerender()}
  if(key==="palette")return mount();
  if(key==="start"||key==="end")return seek(Math.min(l.end??100,Math.max(l.start||0,at)));
  draw()
 }
 dialog.addEventListener("pointerdown",ev=>{
  if(!engine||!ev.isPrimary||ev.button!==0||!ev.target.matches(".moPreview canvas")||!q(".moStack")?.open)return;
  const c=ev.target,box=c.getBoundingClientRect(),ratio=Math.min(box.width/c.width,box.height/c.height);
  const w=c.width*ratio,h=c.height*ratio;
  if(raf)seek(Math.round(at*10)/10);
  const hit=engine.pick(index(),at/100,(ev.clientX-box.left-(box.width-w)/2)/w,(ev.clientY-box.top-(box.height-h)/2)/h);
  if(!hit)return;
  chosen=hit.index;refresh();
  drag={id:ev.pointerId,w:w*hit.zoom,h:h*hit.zoom,x:ev.clientX,y:ev.clientY,pose:StudioMotion.at(layer(),at)};
  c.setPointerCapture(ev.pointerId)
 });
 dialog.addEventListener("pointermove",ev=>{
  if(!drag||drag.id!==ev.pointerId)return;
  const dx=ev.clientX-drag.x,dy=ev.clientY-drag.y;
  if(!drag.moved&&Math.hypot(dx,dy)<3)return;
  const l=layer();
  if(!drag.moved&&l.keys?.length&&!l.keys.some(k=>k.t===at)){
   action("key");
   if(!l.keys.some(k=>k.t===at)){drag=null;return}
  }
  const dest=l.keys?.find(k=>k.t===at)||l;
  drag.moved=true;
  const pos=v=>Math.min(250,Math.max(-150,Math.round(v*10)/10));
  dest.x=pos(drag.pose.x+100*dx/drag.w);dest.y=pos(drag.pose.y+100*dy/drag.h);
  dirty();draw();updatePose()
 });
 dialog.addEventListener("lostpointercapture",ev=>{if(drag?.id===ev.pointerId)drag=null});
 dialog.addEventListener("click",ev=>{
  const b=ev.target.closest("[data-mo]");if(b&&!dialog.hasAttribute("aria-busy"))action(b.dataset.mo)
 });
 dialog.addEventListener("input",ev=>{
  const el=ev.target;
  if(el.hasAttribute("data-mscrub"))return seek(Number(el.value));
  if(el.type==="text"&&el.dataset.mval)edit(el)
 });
 dialog.addEventListener("change",ev=>{
  const el=ev.target;
  if(el.hasAttribute("data-masset")&&el.files[0]){
   const file=el.files[0];el.value="";return job(t("خواندن لایه…","Importing layer…"),()=>upload(file))
  }
  if(el.type!=="text"&&el.dataset.mval)edit(el)
 });
 return {mode,fresh,active,preview,controls,stop,mount,draw,clean}
}
