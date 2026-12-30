"use strict";
// This editor only sends the background description to the optional local renderer.
// All card indices, suit paths, typography and user-provided artwork stay in the browser.
window.pokerCover=(()=>{
 const ranks="AKQJT98765432",suits={S:"♠",H:"♥",D:"♦",C:"♣"};
 const red=s=>s==="D"||s==="H",face=code=>code[0]==="T"?"10":code[0];
 const display=code=>face(code)+suits[code[1]];
 function parse(text,t){
   const line=text.toUpperCase().replace(/[۰-۹٠-٩]/g,d=>String(d.charCodeAt(0)&15))
     .replace(/[\u200e\u200f\ufe0e\ufe0f]/g,"")
     .replace(/[♠♥♦♣]/g,s=>Object.keys(suits).find(k=>suits[k]===s))
     .replace(/10/g,"T").replace(/[\s,،;|]+/g,"");
   if(!/^(?:[2-9TJQKA][SHDC])*$/.test(line))throw Error(t("کد کارت درست نیست. مثلاً AH یا A♥ برای آس دل.","Invalid card. Try AH or A♥ for the ace of hearts."));
   return line.match(/../g)||[]
 }
 function validate(hand,board,t){
  if(hand.length!==2)throw Error(t("دو کارت دست را انتخاب کن.","Select two hole cards."));
  if(![0,3,4,5].includes(board.length))throw Error(t("زمین را خالی بگذار یا ۳، ۴ یا ۵ کارت وارد کن.","Leave the board empty or use 3, 4 or 5 cards."));
  const all=hand.concat(board),repeat=all.find((code,i)=>all.indexOf(code)!==i);
  if(repeat)throw Error(t("کارت تکراری · ","Duplicate card · ")+display(repeat))
 }
 function draw({hand,board,headline,lead,brandName,mark,tall,img,logo,t}){
 const w=tall?1080:1280,h=tall?1920:720;
 const canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;
 const g=canvas.getContext("2d",{alpha:false});g.imageSmoothingQuality="high";
 function gradient(a,b,c,d,stops){const p=g.createLinearGradient(a,b,c,d);stops.forEach(([at,col])=>p.addColorStop(at,col));return p}
 function haze(x,y,r,inCol,outCol){const a=g.createRadialGradient(x,y,0,x,y,r);a.addColorStop(0,inCol);a.addColorStop(1,outCol);g.fillStyle=a;g.fillRect(0,0,w,h)}
 if(img){
  const scale=Math.max(w/img.width,h/img.height);
  g.drawImage(img,(w-img.width*scale)/2,(h-img.height*scale)/2,img.width*scale,img.height*scale);
 }else{
  g.fillStyle=gradient(0,0,w,h,[[0,"#112e3a"],[.58,"#064950"],[1,"#040e19"]]);g.fillRect(0,0,w,h);
 }
 g.fillStyle=tall?'#00222c97':'#011822aa';g.fillRect(0,0,w,h);
 if(!tall){g.fillStyle=gradient(0,0,w,0,[[0,"#002b37a0"],[.42,"#03252f86"],[.62,"#031a24c9"],[1,"#010712e6"]]);g.fillRect(0,0,w,h)}
 const cx=tall?540:337,cy=board.length?(tall?930:276):(tall?1120:363);
 haze(cx,cy,tall?680:470,'#00cca868','#00443d00');
 haze(cx,cy,tall?1040:880,'#000e1900','#00030cb8');
 g.fillStyle=gradient(0,0,0,h,[[0,'#000813a2'],[.47,'#01132400'],[.72,'#03141e43'],[1,'#000811a2']]);g.fillRect(0,0,w,h);
 let state=24;const rand=()=>((state=(state*16807)%2147483647)/2147483647);
 for(let i=0;i<(tall?510:215);i++){
  let a=rand()*Math.PI*2,r=(tall?270:156)+rand()*(tall?495:304),x=cx+Math.cos(a)*r,y=cy+Math.sin(a)*r*(tall?1.14:.79);
  if(!tall&&x>650)continue;
  const radius=rand()**5*(tall?4.7:3.1)+.5;g.save();g.translate(x,y);g.rotate(a-.1);g.globalAlpha=rand()*.78+.12;g.shadowColor="#ffba38";g.shadowBlur=radius*5;g.fillStyle=i%4?"#ffd587":"#bdffff";g.fillRect(0,0,radius*(rand()+.8),radius*.72);g.restore()
 }
 const heart='M0 47 C-7 36 -50 9 -50 -17 C-50 -47 -17 -56 0 -31 C17 -56 50 -47 50 -17 C50 9 7 36 0 47Z';
 const club='M0 -48 C-25 -48 -30 -24 -15 -10 C-48 -24 -62 20 -35 29 C-21 34 -11 24 -5 16 C-5 28 -12 40 -19 44 H19 C12 40 5 28 5 16 C11 24 21 34 35 29 C62 20 48 -24 15 -10 C30 -24 25 -48 0 -48Z';
 const spade="M0 -49 C-10 -30 -48 -11 -48 10 C-48 34 -20 40 -5 19 C-7 32 -13 40 -20 45 H20 C13 40 7 32 5 19 C20 40 48 34 48 10 C48 -11 10 -30 0 -49Z";
 const diamond="M0 -51 L40 0 L0 51 L-40 0Z";
 const suit=(sym,x,y,s,ink)=>{g.save();g.translate(x,y);g.scale(s/100,s/100);g.fillStyle=ink;g.fill(new Path2D(sym));g.restore()};
 function card(x,y,width,angle,code,compact=false){
  const rank=face(code),s=code[1],isRed=red(s);
  g.save();g.translate(x,y);g.rotate(angle*Math.PI/180);g.scale(width/300,width/300);
  const mark=({H:heart,S:spade,D:diamond,C:club})[s],ink=isRed?'#cc1234':'#101d2a';
  g.beginPath();g.roundRect(-150,-207,300,414,21);
  g.save();g.shadowBlur=width*.22;g.shadowOffsetX=6;g.shadowOffsetY=width*.115;g.shadowColor='#010609da';
  g.fillStyle='#bcab8c';g.translate(0,3);g.fill();g.restore();
  g.fillStyle=gradient(-150,-207,144,207,[[0,'#fff6dd'],[.34,'#ffffff'],[.67,'#fff9ef'],[1,'#e1cfb1']]);g.fill();g.strokeStyle='#ffedcd';g.lineWidth=2;g.stroke();
  g.beginPath();g.roundRect(-142,-199,284,398,16);g.strokeStyle='#a88e6c55';g.lineWidth=1.5;g.stroke();
  g.fillStyle=ink;g.font='900 '+(compact?119:99)+'px Arial';g.textAlign='center';g.textBaseline='middle';
  for(let i=0;i<2;i++){
   g.fillText(rank,compact?-80:-91,compact?-123:-130,compact?121:104);
   suit(mark,compact?-86:-91,compact?-40:-56,compact?54:52,ink);
   g.rotate(Math.PI)
  }
  const tone=gradient(-47,-76,45,68,isRed?[[0,"#fa3045"],[.52,"#df082e"],[1,"#a00127"]]:[[0,"#243b4c"],[1,"#020b19"]]);
  suit(mark,0,0,compact?84:132,tone);
  g.restore()
 }
 const gold=(y,size)=>gradient(0,y-size*.5,0,y+size*.45,[[0,"#fff4c4"],[.37,"#ffe397"],[.63,"#ffc552"],[1,"#e99825"]]);
 function title(s,x,y,size,limit,col,shadow=5){
  g.save();g.textAlign='center';g.direction=/[\u0600-\u06ff]/.test(s)?'rtl':'ltr';g.textBaseline='alphabetic';
  g.font='800 '+size+'px Vazirmatn, Arial';let m=g.measureText(s);
  if(m.width>limit){size*=limit/m.width;g.font='800 '+size+'px Vazirmatn, Arial';m=g.measureText(s)}
  if(size<(shadow>=4?(tall?55:39):17))throw Error(t('برای خوانایی بهتر، متن را کوتاه‌تر کن.','Shorten the text to keep it readable.'));
  const base=y+(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)*.5;
  g.shadowColor='#000916cc';g.shadowBlur=shadow*4;g.shadowOffsetY=shadow*1.5;g.fillStyle='#000810';g.fillText(s,x,base+shadow*.55);
  g.shadowColor='transparent';g.fillStyle=col==='gold'?gold(y,size):col;g.fillText(s,x,base);g.restore()
 }
 function brand(x,y,scale){
   if(!brandName&&!mark&&!logo)return;
   g.save();g.translate(x,y);g.scale(scale,scale);
   const paired=Boolean(brandName&&(mark||logo));
   if(logo){
     const s=Math.min((paired?120:395)/logo.width,96/logo.height);
     g.drawImage(logo,(paired?-118:0)-logo.width*s/2,-logo.height*s/2,logo.width*s,logo.height*s)
   }else if(mark){
     g.fillStyle=gold(0,60);g.font='italic 900 65px Arial, Vazirmatn';g.textAlign='center';g.textBaseline='middle';
     g.direction="ltr";g.fillText(mark,paired?-107:0,2,paired?116:210)
   }
   if(paired){g.fillStyle='#f7d17f80';g.fillRect(-40,-26,2,52)}
   if(brandName)title(brandName,paired?83:0,0,47,paired?211:450,'#fff4d8',1);
   g.restore();divider(x,y+(tall?73:64),tall?196:163)
 }
 function divider(x,y,len){
  g.save();g.translate(x,y);g.fillStyle=gradient(-len,0,len,0,[[0,'#f6d07700'],[.38,'#f6d077b0'],[.62,'#f6d077b0'],[1,'#f6d07700']]);
  g.fillRect(-len,0,len-14,2);g.fillRect(14,0,len-14,2);g.rotate(Math.PI/4);g.fillRect(-5,-5,10,10);g.restore()
 }
 const size=board.length?(tall?344:232):(tall?390:265);
 card(cx-size*.45,cy,size,-13,hand[0]);
 card(cx+size*.45,cy+6,size,12,hand[1]);
 const fw=Math.min(tall?191:128,(tall?920:620)/(1.11*board.length));
 board.forEach((code,i)=>card(cx+(i-(board.length-1)/2)*fw*1.11,tall?1470:569,fw,0,code,true));
 if(tall&&board.length){
   g.fillStyle=gradient(cx-282,0,cx+282,0,[[0,"#ffd19100"],[.38,"#f6d077ae"],[.62,"#f6d077ae"],[1,"#ffd19100"]]);
   g.fillRect(cx-282,1262,195,2);g.fillRect(cx+87,1262,195,2);
   title(t(["فلاپ","ترن","ریور"],["Flop","Turn","River"])[board.length-3],cx,1262,48,150,"#ffe7b0",3)
 }
 // Split at a word boundary only. Balance the two lines using the actual local font.
 const width=tall?940:520,words=headline.split(/\s+/);
 g.font="800 "+(tall?128:138)+"px Vazirmatn, Arial";
 const measure=s=>g.measureText(s).width;
 let best=measure(headline),lines=[headline];
 if(best>width*(tall?1.54:1.04)){
   for(let i=1;i<words.length;i++){
     const a=words.slice(0,i).join(" "),b=words.slice(i).join(" "),cost=Math.max(measure(a),measure(b));
     if(cost<best){best=cost;lines=[a,b]}
   }
 }
 if(tall){
   const two=lines.length===2;
   brand(540,two?167:216,1.08);
   if(lead)title(lead,540,two?310:389,two?79:109,868,"#fff9f0",5);
   const y=two?(lead?437:377):(lead?551:473);
   title(lines[0],540,y,two?117:151,width,"gold",8);
   if(two)title(lines[1],540,y+137,115,width,"#fff9f0",6)
 }else{
   brand(944,130,.83);
   if(lead)title(lead,945,lines.length===2?277:307,90,533,"#fff9f0",4);
   const y=lines.length===2?(lead?423:343):(lead?470:399);
   title(lines[0],944,y,151,width,"gold",7);
   if(lines[1])title(lines[1],945,y+160,139,width,"#fff9f0",5)
 }
 canvas.setAttribute("role","img");
 canvas.setAttribute("aria-label",[brandName,lead,headline,hand.map(display).join(" "),board.map(display).join(" ")].join(" · "));
 return canvas
 }

 return function studio(h,profile){
  const {t,btn,e,notes,request,live,valOf,flow}=h;
  const get=id=>document.getElementById("ca"+id);
  const choose=(id,label)=>window.assistantExtras.choose("Pc"+id,label,"image/jpeg,image/png,image/webp");
  const input=(key,label,value,max,dir="auto")=>'<label>'+e(label)+'<input dir="'+dir+'" maxlength="'+max+'" id="caPc'+key+'" value="'+e(value)+'"></label>';
  const slugName=profile.name||"",branding=profile.brand||"";
  const mark=branding.match(/لوگوی\s+([A-Z]{1,6})\b/)?.[1]||slugName.match(/[A-Z]/g)?.slice(0,2).join("")||"";
  const name=branding.match(/نشان\s+([^،.]{1,28}?)\s+روی\s/)?.[1].replace(/\s/g,"")||slugName.slice(0,40);
  const menu=(attr,items)=>items.map(([v,label])=>'<button type="button" data-'+attr+'="'+v+'">'+e(label)+'</button>').join("");
  const streets=[[0,t("پری‌فلاپ","Preflop")],[3,t("فلاپ","Flop")],[4,t("ترن","Turn")],[5,t("ریور","River")]];
  const bgPrompt="Cinematic empty dark emerald velvet background, soft golden bokeh in the distance, subtle teal spotlight through haze, floating gold dust, rich deep shadows, clean negative space";
  const html='<div class="pcModes pcButtons" role="group" aria-label="'+t("نوع کاور","Cover type")+'">'+
    btn("BasicCover",t("مقایسهٔ دو کاور","Compare covers"))+btn("PokerCover",t("کاور پوکر","Poker cover"))+
    '<input type="hidden" id="caCoverMode" value="basic"></div>'+
    '<section class="pcLayout" id="caPcStudio" hidden aria-label="'+t("طراحی کاور پوکر","Poker cover editor")+'">'+
    '<aside class="caBox pcResult">'+
    '<div class="pcButtons" role="group" aria-label="'+t("اندازهٔ تصویر","Image size")+'">'+
      btn("PcWide",t("افقی","Landscape"))+btn("PcTall",t("عمودی","Portrait"))+'<input type="hidden" id="caPcFormat" value="wide"></div>'+
    '<div id="caPcArt"></div><div id="caPcError" role="alert"></div>'+
    '<div class="pcExport"><bdi id="caPcSize"></bdi>'+btn("PcPNG",t("ذخیرهٔ PNG","Save PNG"),true)+'</div></aside>'+
    '<div class="caBox pcControls"><h3>'+t("کارت‌ها و تیتر","Cards and headline")+'</h3>'+
    '<div class="pcCopy">'+input("Lead",t("روتیتر","Eyebrow"),t("برای فلاش","For a flush"),36)+input("Title",t("تیتر اصلی","Headline"),t("چند آوت داری؟","How many outs?"),60)+'</div>'+
    '<div class="pcButtons pcStreets" role="group" aria-label="'+t("مرحلهٔ دست","Street")+'">'+menu("street",streets)+'</div>'+
    '<div class="pcSlots" dir="ltr" id="caPcSlots"></div>'+
    '<div class="pcSelect" hidden id="caPcPicker"><div class="pcButtons" id="caPcSuits" dir="ltr"></div><div id="caPcRanks" dir="ltr"></div></div>'+
    '<small>'+t("برای تعویض کارت روی آن بزن، سپس خال و رتبه را انتخاب کن.","Select a card, then its suit and rank.")+'</small>'+
    '<details id="caPcCodes"><summary>'+t("ورود کد کارت‌ها","Enter card codes")+'</summary>'+
    '<div class="pcCopy">'+input("Hand",t("دست","Hand"),"AH KH",36,"ltr")+input("Board",t("زمین","Board"),"QC 7H 2H",64,"ltr")+'</div>'+
    '<small dir="ltr">A K Q J 10 … 2 &nbsp; H ♥ · D ♦ · S ♠ · C ♣</small></details>'+
    '<details id="caPcBrand"><summary>'+t("نام کانال و لوگو","Channel name and logo")+'</summary>'+
     '<div class="pcCopy">'+input("Mark",t("حروف لوگو","Initials"),mark,6)+input("Name",t("نام کانال","Channel name"),name,40)+'</div>'+
     choose("Logo",t("لوگوی دلخواه به‌جای حروف","Logo instead of initials"))+btn("PcClearLogo",t("حذف تصویر لوگو","Remove logo"))+'</details>'+
    '<details id="caPcBackground"><summary>'+t("پس‌زمینه و مدل محلی","Background and local model")+'</summary>'+
    choose("Image",t("تصویر پس‌زمینه","Background image"))+
    '<div id="caPcSource" role="status"></div>'+btn("PcClearImage",t("بازگشت به زمینهٔ داخلی","Use built-in background"))+
    notes("PcPrompt",t("توضیح پس‌زمینه برای مدل محلی","Local background prompt"),bgPrompt,3)+
    btn("PcGenerate",t("ساخت پس‌زمینه با SD 1.5","Generate background with SD 1.5"))+
    '<small>'+t("برای مدل محلی از tools/optional/Start-Local-Models.cmd استفاده کن. فقط توضیح زمینه به مدل داده می‌شود.","Use tools/optional/Start-Local-Models.cmd. Only the background prompt goes to the local model.")+'</small></details>'+
    '<small class="pcHint">'+t("کارت‌ها و تیتر نمونه‌اند. قبل از ذخیره با ویدیو تطبیق بده.","The starting hand and copy are examples. Check them against the video before saving.")+'</small></div></section>';
  function connect(){
   const studio=get("PcStudio"),mode=get("CoverMode"),art=get("PcArt"),error=get("PcError"),save=get("PcPNG");
   const btns=selector=>[...studio.querySelectorAll(selector)];
   const pressed=(el,value)=>el.setAttribute("aria-pressed",String(value));
   const enabled=()=>live()&&!studio.hidden;
   const tall=()=>get("PcFormat").value==="tall";
   const assets=flow.pcImages??={};
   let slot=-1,selectedSuit="H",revision=0,sourceRev=0,delay,output;
   const value=k=>valOf("Pc"+k);
   const fields=()=>[parse(value("Hand"),t),parse(value("Board"),t)];
   function closePicker(){slot=-1;get("PcPicker").hidden=true}
   function setCards(hand,board){
     get("PcHand").value=hand.join(" ");get("PcBoard").value=board.join(" ");closePicker();update()
   }
   function pickStreet(n){
     const hand=parse(value("Hand"),t);
     if(hand.length!==2||hand[0]===hand[1])throw Error(t("دو کارت متفاوت برای دست وارد کن.","Enter two different hole cards."));
     let board=[];
     if(n)board=parse(value("Board"),t).slice(0,n);
     const used=new Set([...hand,...board]);
     for(const code of ["QC","7H","2H","JS","4D","TC","8S","9D","5C","3S"]){
       if(board.length>=n)break;
       if(!used.has(code))board.push(code)
     }
     setCards(hand,board)
   }
   function chooseSlot(i){
     if(slot===i)closePicker();
     else{slot=i;selectedSuit=fields().flat()[i][1]}
     renderSlots(...fields());
     const target=slot===-1?studio.querySelector('[data-slot="'+i+'"]'):studio.querySelector('[data-suit="'+selectedSuit+'"]');
     target?.focus({preventScroll:true})
   }
   function renderSlots(hand,board){
     const all=hand.concat(board);
     for(const b of btns("[data-street]"))pressed(b,+b.dataset.street===board.length);
     get("PcSlots").innerHTML=all.map((code,i)=>{
       const label=(i<2?t("دست","Hand"):t("زمین","Board"))+" "+(i<2?i+1:i-1)+" · "+display(code);
       return '<button type="button" class="'+(red(code[1])?'pcRed':'')+'" aria-label="'+label+'" aria-pressed="'+(i===slot)+'" data-slot="'+i+'">'+face(code)+'<span>'+suits[code[1]]+'</span></button>'
     }).join("");
     get("PcPicker").hidden=slot<0;
     if(slot<0)return;
     const names=t(["پیک","دل","خشت","گشنیز"],["Spades","Hearts","Diamonds","Clubs"]);
     get("PcSuits").innerHTML=Object.entries(suits).map(([s,glyph],i)=>'<button type="button" aria-label="'+names[i]+'" data-suit="'+s+'" class="'+(red(s)?'pcRed':'')+'" aria-pressed="'+(selectedSuit===s)+'">'+glyph+'</button>').join("");
     get("PcRanks").innerHTML=[...ranks].map(r=>{
       const code=r+selectedSuit,used=all.includes(code)&&code!==all[slot];
       return '<button type="button" data-rank="'+r+'" aria-label="'+display(code)+'" aria-pressed="'+(all[slot]===code)+'" '+(used?'disabled':'')+'>'+face(code)+'</button>'
     }).join("")
   }
   const invalid=message=>{art.replaceChildren();output=null;save.disabled=true;error.textContent=message};
   function update(wait=0){
     const rev=++revision;clearTimeout(delay);
     if(!enabled())return;
     const portrait=tall();pressed(get("PcWide"),!portrait);pressed(get("PcTall"),portrait);
     get("PcSize").textContent=portrait?"1080 × 1920":"1280 × 720";
     get("PcSource").textContent=assets.source||t("زمینهٔ داخلی","Built-in background");
     get("PcClearLogo").hidden=!assets.logo;get("PcClearImage").hidden=!assets.img;
     get("PcMark").disabled=Boolean(assets.logo);
     save.disabled=true;output=null;error.textContent="";
     let hand,board;
     try{
       [hand,board]=fields();validate(hand,board,t);renderSlots(hand,board)
     }catch(err){
       closePicker();get("PcSlots").replaceChildren();get("PcCodes").open=true;
       for(const b of btns("[data-street]"))pressed(b,false);
       invalid(err.message);return
     }
     if(!value("Title")){invalid(t("تیتر را وارد کن.","Enter a headline."));return}
     delay=setTimeout(async()=>{
       let img,logo;
       const fresh=()=>enabled()&&revision===rev;
       try{
         await document.fonts.load('800 60px Vazirmatn',"پوکر");
         if(!fresh())return;
         if(assets.img)img=await createImageBitmap(assets.img);
         if(!fresh())return;
         if(assets.logo)logo=await createImageBitmap(assets.logo);
         if(!fresh())return;
         output=draw({hand,board,headline:value("Title"),lead:value("Lead"),brandName:value("Name"),mark:value("Mark"),tall:portrait,img,logo,t});
         art.replaceChildren(output);save.disabled=false
       }catch(err){if(fresh())invalid(err.message)}
       finally{img?.close();logo?.close()}
     },wait)
   }
   function showMode(){
     const poker=mode.value==="poker";
     pressed(get("BasicCover"),!poker);pressed(get("PokerCover"),poker);
     get("StandardCovers").hidden=poker;studio.hidden=!poker;
     closePicker();sourceRev++;logoRev++;update()
   }
   for(const [id,key] of [["BasicCover","basic"],["PokerCover","poker"]]){
     get(id).onclick=()=>{if(mode.value!==key){mode.value=key;showMode()}}
   }
   mode.onchange=showMode;
   for(const [id,format] of [["PcTall","tall"],["PcWide","wide"]]){
     get(id).onclick=()=>{get("PcFormat").value=format;update()}
   }
   studio.addEventListener("input",ev=>{
     if(ev.target.type==="file"||ev.target===get("PcPrompt"))return;
     closePicker();update(100)
   });
   studio.addEventListener("click",ev=>{
     const b=ev.target.closest("button");if(!b||b.disabled)return;
     const d=b.dataset;
     try{
       if(d.street!=null)pickStreet(+d.street);
       if(d.slot!=null)chooseSlot(+d.slot);
       if(d.suit){
         selectedSuit=d.suit;renderSlots(...fields());
         studio.querySelector('[data-suit="'+selectedSuit+'"]').focus({preventScroll:true})
       }
       if(d.rank&&slot>=0){
         const i=slot,all=fields().flat();all[i]=d.rank+selectedSuit;
         validate(all.slice(0,2),all.slice(2),t);
         setCards(all.slice(0,2),all.slice(2));
         studio.querySelector('[data-slot="'+i+'"]').focus({preventScroll:true})
       }
     }catch(err){invalid(err.message)}
   });
   studio.addEventListener("keydown",ev=>{
     if(ev.key==="Escape"&&slot>=0){ev.preventDefault();ev.stopPropagation();chooseSlot(slot)}
   });
   // Keep blobs in the current channel/report session. A later selection supersedes pending work.
   let logoRev=0;
   for(const [id,key] of [["Image","img"],["Logo","logo"]]){
     const picker=get("Pc"+id);
     picker.onchange=async()=>{
       const file=picker.files[0];if(!file)return;
       const ticket=key==="img"?++sourceRev:++logoRev;
       const current=()=>enabled()&&ticket===(key==="img"?sourceRev:logoRev);
       let test;
       try{
         if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>12000000)throw Error();
         test=await createImageBitmap(file);
         if(test.width*test.height>32000000)throw Error();
         if(!current())return;
         assets[key]=file;
         if(key==="img")assets.source=t("تصویر محلی","Local image");
         h.status();update()
       }catch{
         if(current()){
           picker.value="";
           h.status(t("تصویر قابل استفاده نیست. PNG، JPG یا WebP تا ۱۲ مگابایت و ۳۲ مگاپیکسل انتخاب کن. تصویر قبلی حفظ شد.","Choose a valid PNG, JPG or WebP up to 12 MB and 32 MP. Previous artwork kept."),true)
         }
       }finally{test?.close()}
     };
     get("PcClear"+id).onclick=()=>{
       if(key==="img"){sourceRev++;delete assets.source}else logoRev++;
       delete assets[key];picker.value="";h.status();update()
     }
   }
   h.bind("PcGenerate",async()=>{
     const prompt=value("Prompt");
     if(!prompt||prompt.length>500)throw Error(t("توضیح زمینه باید بین ۱ تا ۵۰۰ نویسه باشد.","Use 1–500 characters for the background."));
     const ticket=++sourceRev;
     const result=await request("assist_background",{engine:"comfy",prompt,tall:tall()});
     if(!enabled()||ticket!==sourceRev)return;
     assets.img=new Blob([Uint8Array.from(atob(result.png),x=>x.charCodeAt(0))],{type:"image/png"});
     assets.source=t("مدل محلی · SD 1.5","Local model · SD 1.5");
     get("PcImage").value="";update()
   });
   save.onclick=async()=>{
     if(!enabled()||!output||save.disabled)return;
     const canvas=output;save.disabled=true;
     try{
       const blob=await new Promise(ok=>canvas.toBlob(ok,"image/png"));
       if(!enabled()||canvas!==output)return;
       if(!blob)throw Error();
       window.assistantExtras.download("holdem-"+canvas.width+"x"+canvas.height+".png",blob,"image/png")
     }catch{if(enabled())h.status(t("ذخیرهٔ PNG انجام نشد.","Could not save the PNG."),true)}
     finally{if(enabled()&&canvas===output)save.disabled=false}
   };
   showMode()
  }
  return {html,connect}
 }
})();
