"use strict";
// The interface locale is independent of the legacy fa/en report format, scripts and voices.
const uiLocale=(()=>{
 const {locales,selected}=JSON.parse(document.querySelector('meta[name="interface-languages"]').content);
 const has=tag=>Object.hasOwn(locales,tag);
 function detect(languages){
  for(const candidate of languages){
   try{
    const {baseName,language}=new Intl.Locale(candidate);
    const match=[baseName,language,({no:"nb",zh:"zh-Hans",pt:"pt-BR"})[language]].find(has);
    if(match)return match;
   }catch{/* Skip a malformed language preference. */}
  }
  return "en"
 }
 const automatic=detect(navigator.languages?.length?navigator.languages:[navigator.language]);
 let active={choice:"auto",tag:"en",messages:{}};
 const info=()=>locales[active.tag];
 const base=()=>active.tag==="fa"?"fa":"en";
 const numbers=()=>({fa:"fa-IR",en:"en-US"})[active.tag]||active.tag;
 const dates=()=>(({fa:"fa-IR",en:"en-GB"})[active.tag]||active.tag)+"-u-ca-gregory";
 function apply(el=document.documentElement){el.lang=active.tag;el.dir=info().dir}
 async function prepare(choice){
  const tag=choice==="auto"?automatic:choice;
  if(!has(tag))throw Error("Unsupported interface language");
  const next={choice,tag,messages:{}};
  if(tag===active.tag)next.messages=active.messages;
  else if(tag!=="fa"&&tag!=="en"){
   const response=await fetch("/i18n/"+tag+".json");
   if(!response.ok)throw Error("Language pack unavailable");
   next.messages=await response.json();
  }
  return next
 }
 function activate(next){active=next;apply()}
 async function boot(){
  let choice=selected;
  if(document.querySelector("meta[name=desk]").content!=="main"){
   try{choice=sessionStorage.getItem("uca-interface")||selected}catch{}
  }
  try{activate(await prepare(choice))}
  catch{activate(await prepare("en"))}
 }
 function text(value){
  if(typeof value!=="string")return value;
  const key=value.trim();
  if(!Object.hasOwn(active.messages,key))return value;
  return value.replace(key,()=>active.messages[key])
 }
 // Only translate explicit UI labels. Never rewrite DOM text, titles, user data or object keys.
 function pair(fa,en){
  if(active.tag==="fa")return fa;
  if(fa==="rtl"&&en==="ltr")return info().dir;
  if(fa==="fa-IR")return numbers();
  if(fa==="fa-IR-u-ca-gregory")return dates();
  if(active.tag==="en"||fa===en)return en;
  if(Array.isArray(en))return en.map((s,i)=>pair(fa?.[i],s));
  if(en&&typeof en==="object"&&Object.getPrototypeOf(en)===Object.prototype)
   return Object.fromEntries(Object.entries(en).map(([k,v])=>[k,pair(fa?.[k],v)]));
  return text(en)
 }
 function format(template,...values){
  return text(template).replace(/@(\d+)/g,(match,n)=>values[n-1]??match)
 }
 function message(value){
  if(typeof value!=="string")return value;
  if(/^[A-Z_]+$/.test(value))return value;
  const bilingual=value.match(/^([\s\S]*[\u0600-\u06ff].*?)\s+\/\s+([A-Za-z].*)$/);
  if(bilingual&&base()==="fa")return bilingual[1];
  if(bilingual)value=bilingual[2];
  const end=value.indexOf(": ");
  if(end>0&&Object.hasOwn(active.messages,value.slice(0,end+1)))
   return text(value.slice(0,end+1))+value.slice(end+1);
  return text(value)
 }
 function choose(){
  return new Promise(resolve=>{
   const dialog=document.createElement("dialog");
   dialog.id="languagePicker";dialog.setAttribute("aria-labelledby","languageTitle");
   apply(dialog);
   const header=document.createElement("header"),title=document.createElement("h2");
   title.id="languageTitle";title.textContent=info().label;
   const close=document.createElement("button");
   close.type="button";close.textContent="×";close.setAttribute("aria-label",pair("بستن","Close"));
   close.onclick=()=>dialog.close();
   header.append(title,close);dialog.append(header);
   const list=document.createElement("div");
   list.className="languageList";dialog.append(list);
   const tags=Object.keys(locales).sort((a,b)=>a.localeCompare(b,"en"));
   for(const choice of ["auto",...tags]){
    const button=document.createElement("button");
    button.type="button";button.dataset.locale=choice;
    button.setAttribute("aria-pressed",String(choice===active.choice));
    button.autofocus=choice===active.choice;
    const tag=choice==="auto"?automatic:choice;
    const label=document.createElement("bdi");
    label.lang=tag;label.dir=locales[tag].dir;label.textContent=locales[tag].name;
    if(choice==="auto")button.append(info().auto+" · ");
    button.append(label);
    button.onclick=()=>dialog.close(choice);
    list.append(button)
   }
   dialog.onclose=()=>{dialog.remove();resolve(dialog.returnValue||null)};
   document.body.append(dialog);dialog.showModal()
  })
 }
 return {get tag(){return active.tag},get base(){return base()},get dir(){return info().dir},
  get name(){return info().name},get label(){return info().label},get choice(){return active.choice},
  get numberLocale(){return numbers()},get dateLocale(){return dates()},
  detect,apply,boot,prepare,activate,choose,pair,text,message,format}
})();
