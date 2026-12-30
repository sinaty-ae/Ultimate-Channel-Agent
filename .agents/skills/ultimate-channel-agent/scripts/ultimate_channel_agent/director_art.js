"use strict";
// Original illustrated parts, composited as independent editable layers by the motion editor.
const fs=require("node:fs"),path=require("node:path");
const root=process.argv[2],cv=require(path.join(root,"node_modules","@napi-rs","canvas"));
const request=JSON.parse(fs.readFileSync(0,"utf8"));
const font=path.join(root,"Bold.ttf");
if(fs.existsSync(font))cv.GlobalFonts.registerFromPath(font,"StudioBold");
const accents={mint:"#60edc0",amber:"#ffbf79",lilac:"#d1b3ff",blue:"#91d4ff"};
const accent=accents[request.palette],ink="#0a1828",paper="#fffcf3",red="#ed374e",gold="#ffcb66";
const pi=Math.PI;
let ctx;
function pathShape(s,fill,stroke,width=1){
 const p=new cv.Path2D(s);
 if(fill){ctx.fillStyle=fill;ctx.fill(p)}
 if(stroke){ctx.lineWidth=width;ctx.strokeStyle=stroke;ctx.stroke(p)}
}
function line(s,color,width){pathShape(s,null,color,width)}
function oval(x,y,w,h,fill,stroke,width=1){
 ctx.beginPath();ctx.ellipse(x,y,w,h,0,0,2*pi);
 if(fill){ctx.fillStyle=fill;ctx.fill()}
 if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke()}
}
function rect(x,y,w,h,r,fill,border,width=1){
 ctx.beginPath();ctx.roundRect(x,y,w,h,r);
 if(fill){ctx.fillStyle=fill;ctx.fill()}
 if(border){ctx.lineWidth=width;ctx.strokeStyle=border;ctx.stroke()}
}
function grad(x,y,a,b,...colors){
 const g=ctx.createLinearGradient(x,y,a,b);
 colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g
}
function haze(x,y,r,color){
 const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+"00");
 ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r)
}
function write(t,x,y,size,color,maxW){
 ctx.fillStyle=color;ctx.textAlign="center";ctx.textBaseline="middle";
 ctx.font="bold "+size+"px StudioBold, Tahoma, Arial";ctx.fillText(t,x,y,maxW)
}
function make(w,h,paint){
 const old=ctx,canvas=cv.createCanvas(w,h);
 ctx=canvas.getContext("2d");ctx.lineCap="round";ctx.lineJoin="round";
 paint(w,h);ctx=old;return canvas
}
function background(w,h){
 const type=request.theme;
 const [base,tint,detail]=type==="cards"?["#07101e","#136354","#82f5ca"]:
   type==="shoe"?["#0c1022","#32478c","#88dcff"]:type==="dialog"?["#171027","#613d74","#ffdca1"]:
   ["#0b1121",{mint:"#004e46",blue:"#183f78",lilac:"#432477",amber:"#82352a"}[request.palette],accent];
 rect(0,0,w,h,0,base);
 const cx=w*(w>h?.27:.5),cy=h*(w>h?.5:.331);
 haze(cx,cy,620,tint);haze(cx-340,cy-404,530,tint+"91");haze(w,h,430,tint+"66");
 ctx.save();ctx.translate(cx,cy);
 if(type==="shoe"){
  ctx.rotate(-.43);
  for(let i=0;i<17;i++){
   const k=i*47-352;
   line("M-750 "+k+" H800",i%4?detail+"14":detail+"1e",i%4?1:13)
  }
  oval(0,0,258,258,detail+"13","#a0d4ff40",2);
  oval(0,0,241,241,null,"#abdcff35",1)
 }else if(type==="cards"){
  for(const r of [272,278,351])oval(0,0,r,r,null,detail+"30",1.3);
  ctx.setLineDash([3,8]);oval(0,0,265,265,null,detail+"44",1.4);
  ctx.setLineDash([])
 }else{
  for(let k=0;k<6;k++){
   ctx.rotate(.21);
   oval(0,0,200+k*23,234,null,detail+"20",1.25)
  }
 }
 ctx.restore();
 for(let i=0;i<17;i++)for(let j=0;j<6;j++)oval(w-19-i*12,h-45-j*12,1.3,1.3,detail+"44");
 for(const u of [-1,1]){
  const y=h*.066,edge=w/2+u*(w*.229);
  line("M"+edge+" "+y+" H"+(edge+u*85),detail+"45",1);oval(edge,y,3,3,detail)
 }
}
function heart(x,y,size,color){
 ctx.save();ctx.translate(x,y);ctx.scale(size/100,size/100);
 pathShape("M0 44 C-10 34 -50 7 -50 -17 C-50 -43 -21 -56 0 -29 C21 -56 50 -43 50 -17 C50 7 11 34 0 44Z",color);ctx.restore()
}
function pip(x,y,size,club){
 if(!club)return heart(x,y,size,red);
 const r=size*.235;oval(x,y-r*.94,r,r,ink);oval(x-r,y+r*.49,r,r,ink);oval(x+r,y+r*.49,r,r,ink);
 pathShape("M"+x+" "+y+" l"+(r*.64)+" "+(r*2)+" h"+(-r*1.28)+"Z",ink)
}
function card(rank){
 const club=rank==="J";
 rect(9,12,242,338,19,"#0716236f");rect(4,4,242,338,19,grad(0,0,210,310,"#ffffff","#fffdf7","#f2ecdc"),"#fffcf1",4);
 rect(13,13,224,320,13,null,"#dbcba9",1.7);
 pip(125,170,135,club);
 for(let j=0;j<2;j++){
  write(rank,42,50,53,club?ink:red,49);pip(42,91,36,club);
  ctx.translate(250,346);ctx.rotate(pi)
 }
}
function chip(){
 oval(110,115,103,103,"#002c32");oval(110,108,102,102,"#11675c","#74c4ad",4);
 for(let j=0;j<10;j++){
  ctx.save();ctx.translate(110,108);ctx.rotate(j*pi/5);rect(-12,-101,24,24,2,j%2?"#fff1c8":"#55d8ad");ctx.restore()
 }
 oval(110,108,73,73,ink,gold,3);oval(110,108,63,63,null,"#c9ad6a",2);heart(110,110,77,"#f6d893")
}
function shoe(){
 // Three-quarter profile. Separate overlays describe the mudguard, heel, quarter and lace rows.
 const pearl=grad(102,58,150,394,"#ffffff","#edf2fc","#d0dce8","#96a6bd");
 const lineColor="#9eafbf",dark="#1c2a43",teal="#18d4bd",coral="#ff703d";
 oval(477,405,397,19,"#080f2b42");
 pathShape("M65 327 Q102 273 204 267 L412 134 L636 85 L846 149 L888 310 Q905 388 806 397 L242 403 Q58 397 65 327Z",dark);
 for(let i=0;i<21;i++)rect(153+i*32,376+Math.sin(i*.18)*10,20,20,4,dark);
 pathShape("M57 317 Q106 286 181 294 L584 288 L849 246 Q912 265 883 350 Q854 393 741 384 Q603 365 488 384 C394 400 58 395 57 317Z",grad(0,296,0,396,"#ffffff","#c5d2e0","#f1eee5"),"#b1bdcb",3);
 line("M69 338 Q201 392 481 361 Q593 337 752 353 Q826 359 881 332",lineColor,4);
 pathShape("M585 338 Q649 294 836 303 L857 326 Q768 363 585 338Z",dark);
 pathShape("M639 328 Q695 307 816 312 L828 325 Q743 339 639 328Z",teal);
 pathShape("M847 187 L826 60 L788 64 L790 163Z",coral,dark,5);
 pathShape("M81 297 C124 250 210 263 290 222 L485 82 Q482 44 513 45 Q558 50 585 116 Q661 170 736 101 Q780 63 814 109 L858 259 Q869 293 801 303 Q676 281 502 338 Q145 369 81 297Z",pearl,"#f3f5ff",6);
 pathShape("M547 111 Q639 178 728 97 Q788 63 810 118 Q745 103 712 158 Q640 213 548 147Z",dark);
 pathShape("M243 244 L483 82 L578 119 L474 216 L330 288Z","#aabbd0",lineColor,3);
 pathShape("M465 99 L520 56 L566 107 L498 160Z",coral);
 line("M500 99 L525 83",paper,10);
 pathShape("M331 316 Q378 203 548 161 L663 179 L754 139 L806 296 L681 295 Q493 344 331 316Z",pearl,lineColor,3);
 pathShape("M741 210 Q804 163 839 182 L859 257 L839 285 L754 258Z",dark);
 pathShape("M791 172 L822 150 L856 235 L827 252Z",teal);
 pathShape("M80 299 Q118 238 291 248 L322 284 Q223 269 169 329 Q87 318 80 299Z",pearl,lineColor,2.7);
 ctx.setLineDash([4,7]);line("M107 294 Q149 250 294 262 M399 312 Q535 317 680 284 M750 203 L790 274",lineColor,3);ctx.setLineDash([]);
 for(let j=0;j<3;j++)for(let i=0;i<6;i++)oval(235+i*17+j*4,291+j*11-3*i,2.5,2.4,"#768ca6");
 pathShape("M441 275 L508 194 L577 184 L510 263Z",dark);
 pathShape("M531 262 L594 185 L657 181 L598 248Z",teal);
 pathShape("M616 248 L662 191 L694 195 L655 235Z",coral);
 for(let i=0;i<6;i++){
  const x=313+i*40,y=240-i*24;
  oval(x,y,12,11,dark);line("M"+x+" "+y+" q-14 -25 -48 -8","#8e9eb3",16);line("M"+x+" "+(y-3)+" q-14 -25 -48 -8",paper,12)
 }
 for(let i=0;i<6;i++)line("M"+(239+i*29)+" 364 l-5 14",lineColor,3)
}
function top(){
 const outer="M200 25 C340 26 369 143 347 303 Q329 454 337 595 C362 846 41 866 58 597 Q86 432 48 282 C11 103 98 18 200 25Z";
 pathShape(outer,grad(37,103,341,450,"#7f94a9","#f7fdff","#94a4b9"),ink,9);
 ctx.save();ctx.translate(13,24);ctx.scale(.935,.927);
 pathShape(outer,grad(30,60,350,312,"#dbe1ec","#fff","#d0deea"),"#f3f5ff",8);
 pathShape("M64 193 Q112 36 207 49 Q306 53 337 209 C248 163 141 189 64 193Z",paper,"#bcc9d6",4);
 for(let i=0;i<9;i++)for(let j=0;j<4;j++)oval(118+i*20,94+j*19+(i-4)**2*1.5,3.8,3.8,"#a3b3c2");
 pathShape("M130 207 L270 205 L296 501 Q245 564 95 501Z",grad(90,202,282,533,"#d7e5f1","#eff3f9","#aab7ca"),"#95aabd",4);
 oval(197,624,104,121,ink,"#bccbdc",24);oval(197,649,69,72,"#16364c");
 pathShape("M163 666 L202 599 L239 643 L201 637Z","#47dbbb");
 rect(125,461,144,82,18,paper);rect(162,485,67,13,6,"#ff693b");
 for(let j=0;j<6;j++)for(const d of [-1,1])oval(200+d*(73+j*3),231+j*48,13,13,ink,"#92a7bd",6);
 ctx.restore()
}
function lace(n,cross){
 const p=95-n*3,q=305+n*3;
 const paths=cross&&n<5?[M(p,8,q+3,52),M(q,8,p-3,52)]:[M(p,8,q,8)];
 function M(x,y,a,b){return "M"+x+" "+y+" Q200 "+((y+b)/2+7)+" "+a+" "+b}
 for(const s of paths){line(s,"#0b1838",16);line(s,cross?"#fd6c38":"#06af9f",11);line(s,"#ffffff6b",3)}
}
function portrait(second){
 const skin=second?"#ee9974":"#ffc099",skinLight=second?"#ffc499":"#ffd5af",skinShadow=second?"#b75649":"#df8667";
 const hair=second?"#2d1936":"#162039",lit=second?"#6a324c":"#25415a";
 const shirt=second?"#ff8550":"#4bdabc",shirtDark=second?"#ad4057":"#116785";
 oval(200,206,182,182,grad(45,28,346,390,second?"#ffbc89":"#93f5dc",second?"#d65561":"#4568aa"),"#fff9e9",5);
 ctx.save();ctx.clip();
 if(second){ctx.translate(400,0);ctx.scale(-1,1)}
 if(second){
  oval(167,176,112,161,hair);oval(110,227,71,109,hair);
  for(let i=0;i<6;i++)line("M"+(125+i*12)+" 79 q-70 77 -29 150 q12 49 -6 75",lit,3)
 }
 pathShape("M38 400 Q40 296 151 267 L220 263 Q323 289 347 400Z",grad(72,282,133,411,shirt,shirtDark));
 pathShape("M148 192 L231 211 L217 274 Q193 310 141 268Z",skinShadow);
 pathShape("M151 220 Q186 260 219 246 L217 275 Q197 295 150 272Z",skin);
 pathShape("M132 274 Q184 311 225 270 L245 278 Q201 356 120 287Z",hair);
 line("M97 339 L91 384 M284 324 L306 388",shirtDark,7);
 pathShape("M108 154 Q113 61 197 61 Q262 63 268 141 L274 171 Q304 203 272 203 Q266 259 225 260 Q139 253 115 207Z",grad(130,100,269,245,skinLight,skin));
 pathShape("M130 180 Q129 244 230 261 Q163 267 119 213Z",skinShadow);
 oval(124,180,24,28,skin);
 line("M115 172 Q126 164 129 186",skinShadow,6);
 pathShape("M133 174 Q143 134 170 122 L187 95 Q215 131 279 119 Q293 74 223 42 Q137 15 94 82 Q53 137 101 176 Q113 134 133 174Z",hair);
 if(!second){
  for(let i=0;i<6;i++)oval(106+i*29,86-23*Math.sin(i*.62),39,33,hair);
  for(let i=0;i<4;i++)line("M"+(95+i*19)+" 83 q9 -23 29 -15",lit,5)
 }else{
  oval(107,73,49,49,hair);line("M109 109 Q127 46 209 61",lit,5);
  oval(122,201,10,14,null,gold,5)
 }
 for(const x of [192,250]){
  const y=159-(x===250?3:0);
  oval(x,y,13,16,"#fff9e9");oval(x+5,y,7,12,hair);oval(x+7,y-4,2.4,2.4,paper);
  line("M"+(x-12)+" "+(y-24)+(second?" q5 -6 25 -2":" q14 -2 23 -9"),hair,6)
 }
 oval(181,189,19,8,"#f26e674c");
 line("M226 163 Q221 184 234 185",skinShadow,4);
 line(second?"M205 211 Q228 226 248 208":"M210 219 Q227 202 243 216","#8f3c3b",5);
 if(!second){
  for(let i=0;i<8;i++)line("M"+(160+i*9)+" "+(212+i*5)+" l3 5","#af625b",2)
 }
 ctx.restore()
}
function bubble(){
 pathShape("M75 26 H312 Q367 26 367 82 V132 Q367 180 309 180 H135 L72 222 L79 180 Q22 180 22 127 V76 Q22 26 75 26Z",grad(55,40,315,154,"#ffffef","#e9e9fe"),"#ffffff",4);
 for(const x of [126,195,264])oval(x,105,19,19,"#402556")
}
function ear(){
 oval(200,202,186,186,grad(65,49,310,369,"#814b82","#38245e"),"#eac6fb",5);
 const g=grad(78,98,321,312,"#ffdf9a","#ff8654");
 line("M124 154 C119 63 236 60 264 126 C302 216 218 211 217 275 C216 325 145 336 137 278",g,26);
 line("M173 162 C170 121 230 126 222 168 Q220 185 190 190 L192 218",g,19);
 for(let i=0;i<3;i++)line("M"+(76+i*20)+" "+(218-i*11)+" v"+(19+i*12),"#ffebdc",9)
}
function poster(w,h){
 const type=request.theme;
 const c=make(w,h,background);ctx.drawImage(c,0,0);
 const id=type==="shoe"?"shoe":type==="cards"?"K":type==="dialog"?"left":"";
 if(type==="cards"){
  for(const [i,name] of ["K","9"].entries()){
   ctx.save();ctx.translate(244+i*161,355);ctx.rotate(i?.17:-.19);ctx.drawImage(part(name),-139,-194,278,388);ctx.restore()
  }
 }else if(type==="dialog"){
  ctx.drawImage(part("left"),34,210,306,306);ctx.drawImage(part("right"),284,179,308,308);ctx.drawImage(part("bubble"),214,66,182,110)
 }else if(id){
  ctx.save();ctx.translate(337,350);ctx.rotate(-.27);ctx.drawImage(part(id),-330,-150,660,300);ctx.restore()
 }else{
  for(const r of [112,164,203])oval(321,353,r,r,null,accent,2);
  pathShape("M272 256 L272 448 L414 350Z",accent)
 }
}
function part(id){
 if(/^(?:card)?[K927J]$/.test(id))return make(258,357,()=>card(id.slice(-1)));
 if(id==="felt")return make(720,1280,background);
 if(id==="wide")return make(1280,720,background);
 if(id==="poster")return make(1280,720,poster);
 if(id==="chip")return make(220,220,chip);
 if(id==="heart")return make(116,116,()=>heart(58,58,102,red));
 if(id==="shoe")return make(950,438,shoe);
 if(id==="top")return make(400,800,top);
 if(/^[xb][0-5]$/.test(id))return make(400,70,()=>lace(+id[1],id[0]==="x"));
 if(["left","right"].includes(id))return make(400,408,()=>portrait(id==="right"));
 if(id==="bubble")return make(390,239,bubble);
 if(id==="ear")return make(400,405,ear);
 throw Error("Unknown part")
}
for(const id of request.parts){
 const jpg=["poster","felt","wide"].includes(id);
 const c=part(id);fs.writeFileSync(id+(jpg?".jpg":".png"),jpg?c.toBuffer("image/jpeg",91):c.toBuffer("image/png"))
}
