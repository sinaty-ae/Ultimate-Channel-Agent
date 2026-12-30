"use strict";
// One time-based compositor for the editor and the local frame encoder.
// Transforms are percentages of the frame. Timing is relative to each spoken scene.
const StudioMotion=(()=>{
 const pi=Math.PI,clamp=x=>Math.min(1,Math.max(0,x)),mix=(a,b,t)=>a+(b-a)*t;
 const ease=(v,method="smooth")=>{
  const t=clamp(v);
  if(method==="linear")return t;
  if(method==="out")return 1-(1-t)**3;
  if(method==="spring")return t===1?1:1-Math.exp(-7*t)*(Math.cos(10*t)+.7*Math.sin(10*t));
  return t*t*(3-2*t)
 };
 const defaults={x:50,y:50,angle:0,scale:100,opacity:100,flip:0};
 function at(layer,time){
  const values={};
  for(const name in defaults){
   let a=layer.start||0,initial=layer[name]??defaults[name];
   for(const k of layer.keys||[]){
    if(k[name]==null)continue;
    if(k.t>time){initial=mix(initial,k[name],ease((time-a)/(k.t-a),layer.ease));break}
    a=k.t;initial=k[name]
   }
   values[name]=initial
  }
  return values
 }
 function paintImage(c,img,width,height,crop=true){
  if(!img)return;
  const scale=(crop?Math.max:Math.min)(width/img.width,height/img.height);
  c.drawImage(img,-img.width*scale/2,-img.height*scale/2,img.width*scale,img.height*scale)
 }
 function box(c,x,y,w,h,r,fill,border,stroke=2){
  c.beginPath();c.roundRect(x,y,w,h,Math.min(w/2,h/2,r));
  if(fill){c.fillStyle=fill;c.fill()}
  if(border){c.strokeStyle=border;c.lineWidth=stroke;c.stroke()}
 }
 function circle(c,x,y,r,color,stroke=0,part=1){
  c.beginPath();c.arc(x,y,r,-pi/2,2*pi*clamp(part)-pi/2);
  if(stroke){c.lineWidth=stroke;c.strokeStyle=color;c.stroke()}else{c.fillStyle=color;c.fill()}
 }
 function halo(c,x,y,r,color){
  const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+"00");
  c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r)
 }
 function flipImage(c,img,back,w,h,degrees){
  const a=degrees*pi/180,cos=Math.cos(a),sin=Math.sin(a),pic=cos<0&&back?back:img;
  const ratio=Math.min(w/pic.width,h/pic.height),ww=pic.width*ratio,hh=pic.height*ratio;
  if(Math.abs(sin)<.03){paintImage(c,pic,w,h,false);return}
  // Project vertical strips of a textured plane around its central hinge.
  const k=sin*(cos<0?-1:1)*.23,proj=t=>t*ww*Math.abs(cos)/(1+t*k);
  if(Math.abs(cos)<.014){box(c,-1,-hh*.49,2,hh*.98,1,"#e8dbc1");return}
  const steps=Math.max(16,Math.ceil(ww/3));
  for(let i=0;i<steps;i++){
   const u=i/steps-.5,l=proj(u),r=proj(u+1/steps),dh=hh/(1+k*(u+.5/steps));
   c.drawImage(pic,i*pic.width/steps,0,pic.width/steps,pic.height,l,-dh/2,r-l+.64,dh)
  }
 }
 const themes={mint:["#53f4bb","#06564b"],blue:["#85d5ff","#173980"],amber:["#ffc478","#883822"],lilac:["#c5adff","#4f288b"]};
 function create(p,images,canvasFor,seconds,fonts){
  const wide=p.format==="wide",w=wide?1280:720,h=wide?720:1280,rtl=p.language==="fa";
  const m=p.motion,[accent,shade]=themes[m.palette||"mint"];
  const colors={paper:"#f7fbff",ink:"#061423",dim:"#b6d0dc",red:"#ff5963",gold:"#ffda84",accent};
  const digits=v=>rtl?String(v).replace(/[0-9]/g,s=>"۰۱۲۳۴۵۶۷۸۹"[s]):String(v);
  const surface=canvasFor(w,h),c=surface.getContext("2d"),background=canvasFor(w,h),bg=background.getContext("2d");
  const starts=seconds.map((_,i)=>seconds.slice(0,i).reduce((a,b)=>a+b,0)),total=seconds.reduce((a,b)=>a+b,0);
  let hold=null,previous=-1;
  const layout=new Map();
  function write(txt,x,y,px,color,width,maxH=px*1.6,reveal=1){
   if(!txt||!reveal)return;
   const key=JSON.stringify([txt,px,width,maxH]);
   let cached=layout.get(key);
   if(!cached){
    let size=px,rows;
    for(;;){
     c.font="bold "+size+"px "+fonts;rows=[""];
     for(const word of String(txt).trim().split(/\s+/)){
      const a=rows.length-1,trial=(rows[a]+" "+word).trim();
      if(rows[a]&&c.measureText(trial).width>width)rows.push(word);else rows[a]=trial
     }
     if(rows.length*size*1.42<=maxH||size<18)break;
     size=Math.max(16,size-2)
    }
    cached={size,rows};if(layout.size>360)layout.clear();layout.set(key,cached)
   }
   const {size,rows}=cached;
   c.save();c.textBaseline="middle";c.textAlign="center";c.direction=rtl?"rtl":"ltr";c.font="bold "+size+"px "+fonts;c.fillStyle=color;
   rows.forEach((s,i)=>{
    const q=ease(reveal*1.55-i*.55/Math.max(1,rows.length-1),"out");
    c.save();c.globalAlpha*=q;c.fillText(s,x,y+(i-(rows.length-1)/2)*size*1.42+(1-q)*size*.75,width);c.restore()
   });
   c.restore()
  }
  // Keep the whole phrase steady. Only the spoken word changes colour and weight.
  const timedLayouts=new Map();
  function readAlong(marks,ms,x,y,width,px){
   let cache=timedLayouts.get(marks);
   if(!cache){
    c.save();c.font="bold "+px+"px "+fonts;
    const gap=c.measureText(" ").width+3;
    let rows=[],row={size:0,items:[]};
    for(const word of marks){
     const len=Math.min(width,c.measureText(word.word).width);
     if(row.size&&row.size+gap+len>width){
      rows.push(row);row={size:0,items:[]}
     }
     if(row.size)row.size+=gap;
     row.items.push({word,len,offset:row.size+len/2});row.size+=len
    }
    if(row.items.length)rows.push(row);
    c.restore();cache=rows;timedLayouts.set(marks,rows)
   }
   let page=0;
   for(let j=2;j<cache.length;j+=2){
    if(cache[j].items[0].word.start>ms+32)break;
    page=j
   }
   const lines=cache.slice(page,page+2);
   c.save();c.font="bold "+px+"px "+fonts;c.textAlign="center";
   c.textBaseline="middle";c.direction=rtl?"rtl":"ltr";
   lines.forEach((row,j)=>{
    const base=y+(j-(lines.length-1)/2)*px*1.52;
    for(const {word,len,offset} of row.items){
     const center=x+(rtl?-1:1)*(offset-row.size/2);
     const active=ms>=word.start-15&&ms<word.end+5;
     const a=active?Math.sin(pi*clamp((ms-word.start)/Math.max(1,word.end-word.start))):0;
     c.fillStyle=active?accent:colors.paper;
     c.fillText(word.word,center,base-3*a,len+1);
     if(active)box(c,center-len/2,base+px*.68,len,4,2,accent)
    }
   });c.restore()
  }
  bg.fillStyle="#061020";bg.fillRect(0,0,w,h);
  bg.save();bg.translate(w/2,h/2);
  if(images[m.backdrop])paintImage(bg,images[m.backdrop],w,h);
  else{
   halo(bg,wide?-w*.22:0,-h*.19,w*.86,shade+"fe");
   halo(bg,w*.48,h*.32,w*.76,shade+"6a");
   for(let j=0;j<5;j++)circle(bg,wide?-w*.22:0,-h*.19,170+j*44,accent+"20",1.3);
   for(let i=0;i<22;i++)for(let j=0;j<12;j++)circle(bg,-w*.46+13*i,h*.26+13*j,1.3,accent+"26")
  }
  bg.restore();
  function camera(name,u){
   return {dx:name==="glide"?32*(ease(u)-.5):0,z:name==="push"?.062*ease(u):name==="pull"?.062*(1-ease(u)):0}
  }
  function transform(l,u,dur,cam){
   const start=l.start||0,end=l.end??100;
   if(u*100<start||u*100>end)return;
   let {x,y,angle,scale,opacity,flip}=at(l,u*100);
   const elapsed=(u-start/100)*dur,remain=(end/100-u)*dur;
   const speed=Math.min(l.speed||.45,(end-start)*dur/130),q=clamp(elapsed/speed),e=ease(q,"out");
   const fade=1-ease(remain/Math.min(.29,speed*.65));
   const width=w*(l.w??30)/100,height=h*(l.h??10)/100;
   switch(l.effect){
    case "pop":scale*=.46+.54*ease(q,"spring");opacity*=e;break;
    case "rise":y+=10*(1-e);opacity*=e;break;
    case "drop":y-=47*(1-ease(q,"spring"));angle-=13*(1-e);opacity*=e;break;
    case "glide":x+=(rtl?52:-52)*(1-e);angle+=8*(1-e);opacity*=e;break;
    case "flip":flip+=180*(1-ease(q));opacity*=clamp(q*7);break;
    case "spin":angle-=335*(1-e);scale*=.3+.7*e;opacity*=e;break;
    case "fade":opacity*=ease(q);break
   }
   if(l.exit&&l.exit!=="none"){
    opacity*=1-fade;
    if(l.exit==="rise")y-=10*fade;
    if(l.exit==="drop")y+=17*fade;
    if(l.exit==="shrink")scale*=1-.8*fade
   }
   if(opacity<.1||scale<=0)return;
   const depth=l.depth??1,zoom=1+depth*cam.z;
   return {x:w*(.5+(x/100-.5)*zoom)+depth*cam.dx,y:h*(.5+(y/100-.5)*zoom),
           angle:angle*pi/180,scale:zoom*scale/100,flip,opacity,zoom,width,height,q}
  }
  function pick(i,u,px,py){
   const a=p.scenes[i].motion||{},cam=camera(a.camera||"push",u);
   for(let j=(a.layers||[]).length-1;j>=0;j--){
    const b=transform(a.layers[j],u,seconds[i],cam);
    if(!b)continue;
    const dx=px*w-b.x,dy=py*h-b.y,sin=Math.sin(b.angle),cos=Math.cos(b.angle);
    if(Math.abs(dx*cos+dy*sin)<=Math.max(14,b.width*b.scale/2)&&
       Math.abs(dy*cos-dx*sin)<=Math.max(14,b.height*b.scale/2))return {index:j,zoom:b.zoom}
   }
  }
  function drawLayer(l,u,dur,cam){
   const b=transform(l,u,dur,cam);
   if(!b)return;
   const {x,y,angle,scale,opacity,flip,width,height,q}=b,col=colors[l.color||"paper"];
   c.save();c.globalAlpha=clamp(opacity/100);
   c.translate(x,y);
   c.rotate(angle);c.scale(scale,scale);
   const radius=Math.min(width,height)/2,draw=l.effect==="draw"?ease(q):1;
   switch(l.kind){
    case "image":
     if(images[l.asset])flipImage(c,images[l.asset],images[l.back],width,height,flip);break;
    case "panel":box(c,-width/2,-height/2,width,height,22,col);break;
    case "label":
     box(c,-width/2,-height/2,width,height,height/2,col);
     write(l.value,0,0,height*.53,["ink","red"].includes(l.color)?colors.paper:colors.ink,width*.89,height*.94);break;
    case "text":write(l.value,0,0,height*.68,col,width,height,draw);break;
    case "number":{
     const value=Number(l.value);
     write(Number.isFinite(value)?digits(Math.round(value*ease(q,"out"))):l.value,0,0,height*.68,col,width,height);break
    }
    case "slot":
     c.setLineDash([12,10]);box(c,-width/2,-height/2,width,height,17,"#09152677",col,3);
     write(rtl?"؟":"?",0,0,radius,col,width);break;
    case "timer":{
     const start=l.start||0,end=l.end??100;
     const rem=clamp(1-(u*100-start)/(end-start));
     circle(c,0,0,radius,"#071923ef",0);circle(c,0,0,radius,"#ffffff28",7);circle(c,0,0,radius,col,7,rem);
     write(digits(Math.ceil(rem*(Number(l.value)||3))),0,0,radius,col,radius*1.7);break
    }
    case "ring":circle(c,0,0,radius,col,Math.max(2,radius*.048),draw);break;
    case "bar":box(c,-width/2,-height/2,Math.max(.01,width*draw),height,height/2,col);break;
    case "check":case "cross":{
     const points=l.kind==="cross"?[[[-.38,-.38],[.38,.38]],[[.38,-.38],[-.38,.38]]]:
                                 [[[-.4,0],[-.09,.32]],[[-.09,.32],[.4,-.33]]];
     c.lineWidth=Math.max(4,radius*.14);c.lineCap="round";c.strokeStyle=col;
     points.forEach(([[a,b],[x,y]],i)=>{
      const progress=clamp(draw*2-i);
      if(progress){c.beginPath();c.moveTo(a*width,b*height);c.lineTo(mix(a,x,progress)*width,mix(b,y,progress)*height);c.stroke()}
     });break
    }
   }
   c.restore()
  }

  function scene(i,u){
   const s=p.scenes[i],a=s.motion||{},dur=seconds[i],time=starts[i]+dur*u,t=dur*u,camName=a.camera||"push";
   const cam=camera(camName,u);
   const progress=ease(t/Math.min(.6,dur*.45),"out"),template=a.template||"focus";
   const pic=images["scene:"+i],stage=template==="stage";
   const cx=wide?w*.274:w*.5,cy=wide?h*.505:h*.36;
   const tx=wide?w*.73:w*.5,ty=wide?h*.5:h*.694;
   c.save();c.lineCap="round";
   c.drawImage(background,0,0);
   if(pic&&stage){c.save();c.translate(w/2+cam.dx,h/2);paintImage(c,pic,w*(1.07+cam.z),h*(1.07+cam.z));c.restore()}
   for(let j=0;j<39;j++){
    const x=(j*173.6+Math.sin(j*6+time*.63)*14)%w,y=h-((j*93.24+time*(9+j%15))%h);
    c.globalAlpha=.16+.16*Math.sin(j+time*1.72);circle(c,x,y,1.1+j%4*.59,j%3?accent:"#ffe89a")
   }
   c.globalAlpha=1;
   if(!stage){
    c.save();c.translate(cx+cam.dx,cy);c.scale(1+cam.z,1+cam.z);
    const detail=(a.details||s.caption||a.title||"").split(/[|\n]/).map(s=>s.trim()).filter(Boolean);
    if(!detail.length)detail.push(digits(i+1));
    const span=wide?500:568;
    if(pic){
     c.save();c.rotate((1-progress)*-.09+.014*Math.sin(time));c.translate(0,40*(1-progress));
     c.globalAlpha=progress;box(c,-span/2,-191,span,382,32,"#0a0c1a",accent+"a1");
     c.clip();paintImage(c,pic,span*1.05,397);
     c.restore()
    }
    if(template==="compare"||template==="steps"){
     const values=detail.slice(0,template==="compare"?2:4);
     values.forEach((v,n)=>{
      const r=ease((u-.086*n)/.18,"out"),y=(n-(values.length-1)/2)*98;
      c.save();c.translate((1-r)*(n%2?70:-70),y);c.globalAlpha=r;
      box(c,-span/2,-42,span,84,21,"#071522f2",n%2?"#ffffff70":accent+"c0");
      const side=rtl?1:-1;circle(c,side*(span/2-46),0,24,n%2?"#ffdb93":accent);
      write(template==="compare"?"AB"[n]:digits(n+1),side*(span/2-46),0,25,"#041726",44);
      write(v,-side*33,0,34,colors.paper,span-106,79);c.restore()
     })
    }else if(template==="stat"){
     const a0=detail[0].replace(/[۰-۹]/g,q=>"۰۱۲۳۴۵۶۷۸۹".indexOf(q));
     const value=parseFloat(a0),r=ease(u*2.7,"out");
     circle(c,0,0,162,"#051322ee");circle(c,0,0,162,accent+"43",12);
     circle(c,0,0,162,accent,12,r);
     write(Number.isFinite(value)?digits(Math.round(value*r))+a0.replace(/^[+-]?[\d.]+/,""):detail[0],0,0,102,colors.paper,280,240)
    }else if(template==="quote"){
     if(pic)box(c,-span/2,-180,span,360,26,"#071624ce");
     write("“",0,-116,116,accent,120);
     write(detail[0],0,23,55,colors.paper,span-30,240,progress)
    }else if(!pic){
     for(let j=0;j<3;j++){
      c.save();c.rotate(time*(j%2?-1:1)*.34+j*1.2);
      circle(c,0,0,147+j*24,accent+(j?"7c":"cb"),j?2:6,.76*progress);circle(c,147+j*24,0,7,accent);c.restore()
     }
     const focus=a.details?detail[0]:digits(String(i+1).padStart(2,"0"));
     write(focus,0,0,a.details?53:112,colors.paper,250,226,progress)
    }
    c.restore()
   }
   if(a.title)write(a.title,cx,wide?104:188,wide?36:43,colors.gold,wide?535:600,75,progress);
   for(const l of a.layers||[])drawLayer(l,u,dur,cam);
   if(m.logo&&images[m.logo]){
    c.save();c.translate(wide?tx:w*.5,wide?92:86);paintImage(c,images[m.logo],wide?185:224,58,false);c.restore()
   }else if(m.brand)write(m.brand,wide?tx:w/2,wide?93:90,27,accent,wide?486:570,66);
   // The caption and scene markers stay in screen space, independent of the camera.
   const cw=wide?510:566,ch=wide?358:316;
   const iconY=ty-(wide?174:179);
   box(c,tx-34*progress,iconY,68*progress,5,3,accent);
   c.shadowColor="#0207119e";c.shadowBlur=9;c.shadowOffsetY=3;
   if(s.words?.length){
    const custom=s.words.map(x=>x.word).join(" ")!==s.caption.trim().replace(/\s+/g," ");
    if(custom)write(s.caption,tx,ty-69,wide?36:39,colors.gold,cw,144,progress);
    readAlong(s.words,t*1000,tx,ty+(custom?78:0),cw,custom?39:wide?49:55)
   }else write(s.caption,tx,ty,wide?55:63,colors.paper,cw,ch,clamp((t-.03)/Math.min(.58,dur*.48)));
   c.shadowColor="#0000";c.shadowBlur=c.shadowOffsetY=0;
   const barW=wide?475:560,yy=wide?607:1091;
   for(let k=0;k<p.scenes.length;k++){
    const left=tx-barW/2+barW*starts[k]/total,ww=Math.max(2,barW*seconds[k]/total-6);
    box(c,left,yy,ww,5,3,"#ffffff34");
    if(k<=i)box(c,left,yy,Math.max(1,ww*(k<i?1:u)),5,3,accent)
   }
   c.restore()
  }
  function frame(target,i,u){
   const out=target.getContext("2d"),s=p.scenes[i].motion||{};
   const trans=s.transition||"dissolve";
   const a=i===0||trans==="cut"?1:ease(u*seconds[i]/Math.min(.3,seconds[i]*.32));
   if(a<1&&previous!==i-1){
    scene(i-1,1);if(!hold)hold=canvasFor(w,h);hold.getContext("2d").drawImage(surface,0,0);previous=i-1
   }
   scene(i,u);
   out.save();out.scale(target.width/w,target.height/h);
   if(a<1){
    out.drawImage(hold,trans==="slide"?-a*w:0,0);
    if(trans==="dissolve")out.globalAlpha=a;
    if(trans==="wipe"){out.beginPath();out.rect(0,0,w*a,h);out.clip()}
   }
   out.drawImage(surface,trans==="slide"?(1-a)*w:0,0);out.restore()
  }
  return {frame,pick,width:w,height:h,starts,total}
 }
 async function load(p,read){
  const entries=[...Object.entries(p.motion.assets||{})];
  p.scenes.forEach((s,i)=>{if(s.image)entries.push(["scene:"+i,s.image])});
  const images=Object.create(null);
  for(const [id,bytes] of entries)images[id]=await read(bytes);
  return images
 }
 return {create,at,load}
})();
if(typeof module!=="undefined"&&module.exports)module.exports=StudioMotion;
