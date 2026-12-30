"use strict";
// Local packaging rehearsal. No file paths, image bytes or review state enter the API.
function previewCovers({fields,channel,edit}){
 const host=document.querySelector(".pd");
 const modal=document.createElement("dialog");
 modal.id="pdCovers";modal.setAttribute("aria-labelledby","pcName");
 const options=f({long:"افقی",short:"عمودی",post:"مربع"},{long:"Landscape",short:"Portrait",post:"Square"});
 const sizes=f({wide:"کارت بزرگ",small:"کارت کوچک"},{wide:"Large card",small:"Small card"});
 const ratios={long:16/9,short:9/16,post:1};
 let frame=fields.format in ratios?fields.format:"long",size="wide",guide=false;
 const slots=["A","B"].map((key,i)=>({key,title:fields[i?"titleB":"title"].trim(),text:fields[i?"thumbB":"thumb"].trim(),ticket:0,image:null}));
 function choices(key,opts,current){
  return `<div class="pdTools pdFilters">${Object.entries(opts).map(([v,s])=>`<button type="button" data-${key}="${v}" aria-pressed="${v===current}">${esc(s)}</button>`).join("")}</div>`
 }
 function slot(x){
  const k=x.key;
  return `<section class="pcSlot" id="pc${k}">
   <div class="pdLine"><h3><span dir="ltr">${k}</span> ${k==="A"?f("نسخهٔ اصلی","Primary"):f("نسخهٔ جایگزین","Alternative")}</h3>
   <button type="button" data-edit="${k}" class="pdClear">${icon("pen",15)}${f("ویرایش متن","Edit copy")}</button></div>
   <div class="pcCenter"><article class="pcSample">
    <div class="pcArt"><strong dir="auto">${esc(x.text||f("متن روی تصویر","Cover copy"))}</strong><canvas hidden aria-label="${esc(f("پیش‌نمایش تصویر ","Image preview ")+k)}" role="img"></canvas><i hidden></i></div>
    <div class="pcHeading" dir="auto" title="${esc(x.title)}">${esc(x.title||f("عنوانی وارد نشده","No title entered"))}</div>
    <small dir="auto">${esc(channel)}</small>
   </article></div>
   <div class="pcMeta" aria-live="polite"><div class="pcWidth"></div><div class="pcCopy"></div><div class="pcImage"></div></div>
   <div class="pdLine">
    <input type="file" id="pcFile${k}" accept="image/png,image/jpeg,image/webp" hidden>
    <button type="button" class="pcPick">${icon("plus",16)}${f("انتخاب تصویر از دستگاه","Choose local image")}</button>
    <button type="button" class="pcRemove pdClear" hidden>${f("برداشتن","Remove")}</button>
   </div>
   <small class="pcStatus" role="status"></small>
  </section>`
 }
 modal.innerHTML=`<header class="pdLine"><h2 id="pcName">${icon("eye",18)}${f("مقایسهٔ عنوان و تصویر","Title and cover comparison")}</h2><button type="button" id="pcClose" autofocus>${icon("x",16)}${f("بستن","Close")}</button></header>
  <div class="pcBody">
   <div class="pdLine">${choices("frame",options,frame)}${choices("size",sizes,size)}
    <button id="pcGuide" type="button" aria-pressed="false">${f("حاشیهٔ فرضی ۱۰٪","10% margin guide")}</button></div>
   <div class="pcGrid">${slots.map(slot).join("")}</div>
   <p>${f("هر کارت یک نمونهٔ تقریبی است. عنوان تا دو خط نمایش داده می‌شود. در صورت تفاوت نسبت تصویر، قاب از مرکز برش می‌خورد. این نمایش نرخ کلیک را پیش‌بینی نمی‌کند.","Each sample shows a two-line title and a centered crop. Layout is illustrative. It does not predict click-through rate.")}</p>
   <small>${f("تصویر جای متن نمونه را می‌گیرد. فایل فقط در همین پنجره نمایش داده می‌شود و با بستن آن کنار می‌رود. PNG، JPG یا WebP تا ۱۲ مگابایت.","A local image replaces the mock cover text. Closing this window discards the preview. PNG, JPG or WebP up to 12 MB.")}</small>
  </div>`;
 host.append(modal);
 const find=q=>modal.querySelector(q);
 modal.addEventListener("input",e=>e.stopPropagation());
 modal.addEventListener("change",e=>e.stopPropagation());
 function inspect(x){
  const el=x.el,head=el.querySelector(".pcHeading"),art=el.querySelector(".pcArt");
  const width=art.clientWidth,height=art.clientHeight;
  const clipped=!!x.title&&head.scrollHeight>head.clientHeight+1;
  el.querySelector(".pcWidth").textContent=nf(width)+" × "+nf(height)+" px";
  const summary=el.querySelector(".pcCopy");
  summary.textContent=!x.title?f("عنوان را کامل کن","Missing title"):clipped?f("بخشی از عنوان در دو خط جا نشد","Title clipped after two lines"):f("عنوان در دو خط جا شد","Title fits in two lines");
  summary.classList.toggle("pcWarning",clipped||!x.title);
  const label=el.querySelector(".pcImage");
  if(!x.image){
   const text=art.querySelector("strong");
   const overflow=text.scrollHeight>text.clientHeight+1||text.scrollWidth>text.clientWidth+1;
   label.classList.toggle("pcWarning",overflow||!x.text);
   label.textContent=!x.text?f("متن یا تصویر انتخاب نشده","No cover copy or image"):overflow?f("متن از قاب بیرون می‌زند","Cover copy overflows"):f("متن نمونه در قاب جا شد","Mock copy fits");
  }else{
   const {width:w,height:h}=x.image;
   const fraction=Math.min(w/h/ratios[frame],ratios[frame]/(w/h));
   const cropped=100-Math.round(100*fraction);
   label.classList.toggle("pcWarning",cropped>0);
   label.textContent=cropped?f("حدود ","About ")+nf(cropped)+f("٪ از مساحت تصویر بیرون قاب است","% of image area cropped"):f("بدون برش محسوس","No visible crop");
  }
 }
 function update(){
  modal.dataset.shape=frame;modal.dataset.scale=size;
  for(const x of slots){
   const art=x.el.querySelector(".pcArt");
   art.querySelector("i").hidden=!guide;
   inspect(x)
  }
 }
 function render(x,image){
  const el=x.el,canvas=el.querySelector("canvas");
  const status=el.querySelector(".pcStatus"),art=el.querySelector(".pcArt");
  canvas.hidden=!image;art.querySelector("strong").hidden=!!image;
  el.querySelector(".pcRemove").hidden=!image;
  if(image){
   const w=image.width,h=image.height,scale=Math.min(1,1080/Math.max(w,h));
   canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
   canvas.getContext("2d").drawImage(image,0,0,canvas.width,canvas.height);
   x.image={width:w,height:h};
   status.textContent=f("اندازهٔ اصلی ","Original ")+nf(w)+" × "+nf(h)+" px";
  }else{
   canvas.width=canvas.height=1;
   x.image=null;status.textContent=""
  }
  inspect(x)
 }
 async function pick(x,file){
  if(!file)return;
  const ticket=++x.ticket;
  const current=()=>modal.open&&ticket===x.ticket;
  const message=x.el.querySelector(".pcStatus");
  message.textContent=f("در حال باز کردن تصویر…","Reading local image…");
  let image;
  try{
   if(file.size>12*1024*1024||!["image/png","image/jpeg","image/webp"].includes(file.type))throw Error();
   const bytes=new Uint8Array(await file.slice(0,12).arrayBuffer());
   const tag=(i,n)=>String.fromCharCode(...bytes.slice(i,i+n));
   const known=bytes[0]===255&&bytes[1]===216&&bytes[2]===255||bytes[0]===137&&tag(1,3)==="PNG"||tag(0,4)==="RIFF"&&tag(8,4)==="WEBP";
   if(!known||!current())throw Error();
   image=await createImageBitmap(file);
   if(current())render(x,image)
  }catch(e){
   if(current())message.textContent=f("این فایل باز نشد. یک تصویر PNG، JPG یا WebP تا ۱۲ مگابایت انتخاب کن.","Could not open this file. Pick a PNG, JPG or WebP up to 12 MB.")
  }finally{image?.close()}
 }
 const observer=new ResizeObserver(()=>{if(modal.open)slots.forEach(inspect)});
 for(const x of slots){
  x.el=find("#pc"+x.key);
  const input=x.el.querySelector("input");
  x.el.querySelector(".pcPick").onclick=()=>input.click();
  input.onchange=()=>{const file=input.files[0];input.value="";pick(x,file)};
  x.el.querySelector(".pcRemove").onclick=()=>{x.ticket++;render(x,null)};
  x.el.querySelector("[data-edit]").onclick=()=>{modal.close();edit(x.key==="B"?"titleB":"title")};
  observer.observe(x.el.querySelector(".pcArt"))
 }
 for(const key of ["frame","size"]){
  const buttons=modal.querySelectorAll("[data-"+key+"]");
  buttons.forEach(b=>b.onclick=()=>{
   for(const node of buttons)node.setAttribute("aria-pressed",String(node===b));
   if(key==="frame")frame=b.dataset.frame;else size=b.dataset.size;
   update()
  })
 }
 find("#pcGuide").onclick=e=>{guide=!guide;e.currentTarget.setAttribute("aria-pressed",String(guide));update()};
 find("#pcClose").onclick=()=>modal.close();
 function clear(){
  observer.disconnect();window.removeEventListener("pagehide",clear);
  for(const x of slots){x.ticket++;x.el.querySelector("canvas").width=1}
  modal.remove()
 }
 window.addEventListener("pagehide",clear);
 modal.addEventListener("close",clear,{once:true});
 modal.showModal();update();
 document.fonts.ready.then(()=>{if(modal.open)update()})
}
