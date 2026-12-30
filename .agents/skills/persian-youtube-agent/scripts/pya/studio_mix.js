"use strict";
// Local synthesizer and mixer. All clocks below refer to samples or video frames.
// No model, sample pack, plug-in or network client is used here.
const fs=require("node:fs");
const plan=JSON.parse(fs.readFileSync("score.json","utf8")), opt=plan.config;
const rate=48000, tau=2*Math.PI, N=plan.frames*rate/plan.fps, duration=N/rate;
const bed=new Float32Array(N*2), fx=new Float32Array(N*2);
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const sine=Math.sin, exp=Math.exp, hz=note=>440*2**((note-69)/12);
function random(seed){
 let x=seed|0;
 return ()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/4294967296}
}
const rnd=random(0x653ae1^opt.seed*374761393),grain=random(1851735),dust=random(313393);
const styles={
 // MIDI root, bpm, scale, bass degrees, relative timbre and percussion.
 mystery:[38,96, [0,2,3,5,7,8,10],[0,5,3,4,0,2,5,4],.54,.67],
 calm:   [41,72, [0,2,4,5,7,9,11],[0,3,5,1,3,2,1,4],.25,.12],
 bright: [43,108,[0,2,4,5,7,9,11],[0,2,3,1,5,4,1,3],.84,.49],
 pulse:  [40,124,[0,2,3,5,7,9,10],[0,3,6,0,2,5,3,4],.8,1],
 cinema: [36,84, [0,2,3,5,7,8,11],[0,5,3,2,1,5,4,0],.38,.58]
};
const [base,bpm,scale,changes,shine,drums]=styles[opt.style];
function degree(d){return base+scale[((d%7)+7)%7]+12*Math.floor(d/7)}
const index=t=>Math.max(0,Math.round(t*rate));
const moodAt=t=>{
 let i=plan.scenes.length-1;
 while(i>0&&plan.scenes[i].start>t*plan.fps)i--;
 return plan.scenes[i].mood
};
function write(bus,t,len,pan,amp,sample){
 const offset=index(t),n=Math.min(N-offset,index(len));
 const left=amp*Math.sqrt(1-pan),right=amp*Math.sqrt(1+pan);
 for(let j=0,k=offset*2;j<n;j++,k+=2){
  const v=sample(j/rate,j)*Math.min(1,(n-j)/240);
  bus[k]+=left*v;bus[k+1]+=right*v
 }
}
function note(type,t,midi,len,amp,pan){
 const w=tau*hz(midi);
 if(type==="veil"){
  const lfo=rnd()*tau;
  write(bed,t,len,pan,amp,x=>{
   const a=w*x,env=clamp(x/.31)*clamp((len-x)/.72);
   return env*(.7+.13*sine(lfo+x*3))*(sine(a)+.46*sine(a*1.003+.38)+.17*sine(a*2.002))
  })
 }else if(type==="low"){
  write(bed,t,len,pan,amp,x=>{
   const a=w*x+.08*sine(13*x);
   return Math.min(1,x/.022)*exp(-1.35*x)*clamp((len-x)/.095)*
     (sine(a)+.29*sine(2*a)+.14*sine(3*a)*exp(-4*x))
  })
 }else{
  const bell=type==="bell",dec=bell?2.45:5.7;
  write(bed,t,len,pan,amp,x=>{
   const a=w*x,env=(1-exp(-440*x))*exp(-x*dec)*clamp((len-x)/.13);
   return env*(sine(a+shine*1.25*exp(-13*x)*sine(2.001*a))+
    .27*sine(2.005*a)*exp(-3*x)+(bell?.14:.05)*sine(3.998*a)*exp(-5*x))
  })
 }
}
function beat(t,amp){
 write(bed,t,.37,0,amp,x=>(1-exp(-1700*x))*exp(-13*x)*sine(tau*(52*x+2.3*(1-exp(-43*x)))))
}
function brush(t,amp,snare=false){
 let low=0,last=0;
 write(bed,t,snare?.17:.09,snare?.09:-.24,amp,x=>{
  const n=grain()*2-1;
  low+=.36*(n-low);
  const hp=n-last;last=n;
  return clamp(x/.0014)*(snare?(low+.23*sine(1318*x))*exp(-23*x):hp*exp(-62*x))
 })
}
function score(){
 const beatS=60/bpm;
 const quiet=opt.style==="calm",pumping=opt.style==="pulse",film=opt.style==="cinema";
 const shifts=[0,2,4,6,7,9];
 const motif=[0,2,4,5].map((n,j)=>j?shifts[Math.floor(rnd()*shifts.length)]:n);
 const start=Math.floor(rnd()*3);
 const barSec=beatS*4;
 for(let b=0;b*barSec<duration;b++){
  const t=b*barSec,final=t+barSec>=duration-.36;
  let root=(!b||final)?0:changes[(b+start)%changes.length];
  const chord=[root,root+2,root+4,root+6];
  for(let j=0;j<4;j++){
   let pitch=degree(chord[j])+12;
   while(pitch>66)pitch-=12;
   note("veil",t+j*.024,pitch,barSec+.68,(film?.129:.089)*(j===3?.48:1),[-.5,.32,-.22,.55][j])
  }
  for(let s=0;s<8;s++){
   const now=t+s*beatS/2+(s%2?beatS*.024:0);
   if(now>=duration-.1)continue;
   const mood=moodAt(now),build=mood==="build",soft=mood==="soft";
   const energy=mood==="pause"?0:build?1.26:soft?.62:1;
   if(s===0||(!quiet&&(s===4||s===7&&b%2===1))){
    const d=s===7?root+4:root;
    note("low",now,degree(d)-(degree(d)>47?12:0),beatS*(s===7?.98:2.1),.29*energy,0)
   }
   if(s===0||(!quiet&&(s===4||(pumping&&s%2===0)||(build&&s===6)))){
    beat(now,.35*drums*energy)
   }
   if((s===2||s===6)&&!film&&!quiet)brush(now,.12*drums*energy,true);
   if(s%2===1||build)brush(now,drums*energy*(.023+.026*rnd()));
   if(mood==="pause"||now>duration-.28||film&&s%2)continue;
   if(s%2===0){
    const j=s/2,step=(b%4===3?3-j:j);
    const d=root+motif[step]+((b%3===2&&j===3)?2:0);
    let pitch=degree(d)+24;
    while(pitch>81)pitch-=12;
    if(j===0||(!soft&&rnd()>.27)||build){
     note("bell",now,pitch,Math.min(1.59,beatS*2.3),(.049+.023*rnd())*(j===0?1.34:1),j%2?.28:-.24)
    }
   }else if(!quiet&&!soft&&(build||pumping||rnd()>.42)){
    const d=chord[(s+b)%4];
    note("pluck",now,degree(d)+12,beatS*.93,.072*energy,(s-4)*.16)
   }
   if(build&&s>2){
    note("pluck",now+beatS/4,degree(root+(s%3)*2)+24,.32,.045,.36)
   }
  }
 }
 // Ping-pong reflections of the instrumental bus only.
 const delay=index(beatS*.75)*2;
 for(let k=delay;k<bed.length;k+=2){
  bed[k]+=bed[k-delay+1]*.135;
  bed[k+1]+=bed[k-delay]*.128
 }
 // Smooth level changes over the scene boundary. Preserve the musical pulse.
 let energy=1;
 for(const scene of plan.scenes){
  const a=scene.start*rate/plan.fps,z=a+scene.frames*rate/plan.fps;
  for(let j=a;j<z;j++){
   const u=(j-a)/(z-a);
   const target=scene.mood==="pause"?0:scene.mood==="soft"?.78:scene.mood==="reveal"?1.14:
     scene.mood==="build"?.75+.52*u:1;
   energy+=(target-energy)*.00032;
   bed[j*2]*=energy;bed[j*2+1]*=energy
  }
  if(scene.mood==="reveal"){
   [0,4,7,9].forEach((d,i)=>note("bell",a/rate+i*.087,degree(d)+24,1.52,.092-i*.008,(i-1)*.18))
  }
 }
}
function personal(){
 const input=fs.readFileSync("track.raw");
 const start=opt.offset*rate,n=input.length/4-start;
 if(n<=0)throw Error("Empty selection");
 const join=Math.min(index(.16),Math.floor(n/5));
 for(let j=0,pos=0;j<N;j++,pos++){
  if(pos===n){if(!opt.loop)break;pos=join}
  for(let c=0;c<2;c++){
   const channel=(p)=>input.readInt16LE((start+p)*4+2*c)/32768;
   let y=channel(pos);
   if(join&&pos>=n-join){
    const k=pos-(n-join),a=k/join;
    y=y*(1-a)+(opt.loop?channel(k)*a:0)
   }
   bed[2*j+c]=y
  }
 }
}
function cue(ev){
 const t=ev.frame/plan.fps,p=ev.pan,amp=ev.weight;
 function tone(shift,f,n,v,k,drop=0){
  write(fx,t+shift,n,p,v*amp,x=>(1-exp(-1200*x))*exp(-k*x)*sine(tau*(f*x+drop*(1-exp(-38*x)))))
 }
 function noise(shift,n,v,a,b,env){
  let low=0,high=0;
  write(fx,t+shift,n,p,v*amp,(x)=>{
   const u=x/n,cutoff=a+(b-a)*u;
   low+=(dust()*2-1-low)*cutoff;
   high+=(low-high)*cutoff*.22;
   return (low-high)*env(u)
  })
 }
 switch(ev.kind){
  case "sweep":
   noise(0,.34,.19,.043,.24,u=>sine(Math.PI*u)**2*exp(-1.1*u));break;
  case "flip":
   noise(0,.113,.265,.085,.47,u=>sine(Math.PI*u)**1.8);
   noise(.074,.05,.17,.74,.15,u=>sine(Math.PI*u));
   tone(.107,280,.089,.19,55,1.34);tone(.11,1254,.067,.065,63);break;
  case "tick":
   tone(0,1164,.085,.20,64);tone(.002,1850,.06,.085,93);
   noise(0,.039,.41,.83,.33,u=>exp(-6*u));break;
  case "check":
   tone(0,hz(74),.24,.104,16);
   tone(.071,hz(81),.32,.097,12);break;
  case "spark":
   [62,69,76,81].forEach((m,k)=>tone(k*.056,hz(m),.74,.116-.012*k,7));break;
  case "hit":
   tone(0,71,.51,.28,9,3.8);noise(0,.31,.35,.13,.024,u=>exp(-4*u));break;
  case "pop":
   tone(0,571,.16,.118,24,-3.6);break;
  case "strike":
   noise(0,.09,.18,.33,.15,u=>sine(Math.PI*u));noise(.09,.09,.175,.44,.18,u=>sine(Math.PI*u));
   tone(.067,153,.21,.143,23,2.1);break;
  case "tap":
   tone(0,356,.084,.173,42,.53);tone(.005,1190,.059,.078,70);
   noise(0,.051,.23,.69,.32,u=>exp(-6*u));break
 }
}
if(opt.music&&opt.mode==="score")score();
if(opt.music&&opt.mode==="library")personal();
for(const e of plan.events)cue(e);
const voice=plan.voice?fs.readFileSync("speech.raw"):null;
const read=i=>voice&&i*2<voice.length?voice.readInt16LE(2*i)/32768:0;
const block=480,total=Math.ceil(N/block);
const rms=new Float32Array(total);
let power=0,peak=0,active=0;
for(let i=0;i<N;i++){
 const v=read(i),l=bed[2*i],r=bed[2*i+1];
 rms[Math.floor(i/block)]+=v*v/block;
 if(l*l+r*r>1e-10){power+=.5*(l*l+r*r);active++}
 peak=Math.max(peak,Math.abs(l),Math.abs(r))
}
const voiced=Array.from(rms).filter(x=>x>1e-8).sort((a,b)=>a-b);
const gate=Math.max(1e-6,(voiced[Math.floor(voiced.length*.8)]||0)*.009);
const detect=Array.from(rms,p=>clamp((p/gate-.25)*1.3));
const duck=new Float32Array(total+1);
let env=0,full=0;
for(let j=0;j<total;j++){
 let target=0;
 if(opt.duck&&voice)for(let k=Math.max(0,j-12);k<=Math.min(total-1,j+6);k++)target=Math.max(target,detect[k]);
 env+=(target-env)*(target>env?.43:.036);
 if(env>.5)full++;
 duck[j]=1-.674*env
}
duck[total]=duck[total-1];
const amp=(v)=>v===0?0:10**((v-50)*.017);
const music=amp(opt.music)*Math.min(.075/Math.max(.0001,Math.sqrt(power/Math.max(1,active))),.56/Math.max(.0001,peak),10);
const effects=amp(opt.fx)*.78;
const maxes=new Float32Array(total);
let ducked=0,free=0;
for(let i=0;i<N;i++){
 const j=Math.floor(i/block),d=duck[j]+(duck[j+1]-duck[j])*(i%block)/block;
 const fade=clamp(i/(rate*.19))*clamp((N-1-i)/(rate*Math.min(1.05,duration*.18)));
 const v=read(i)*.738;
 for(let c=0;c<2;c++){
  const k=2*i+c,y=bed[k]*music*fade;
  const sample=v+y*d+fx[k]*effects*clamp((N-1-i)/(rate*.032));
  ducked+=y*y*d*d;free+=y*y;
  maxes[j]=Math.max(maxes[j],Math.abs(sample));bed[k]=sample
 }
}
// 10 ms lookahead avoids clipping peaks without moving the audio relative to video.
const dest=fs.openSync("mix.raw","w"),buf=Buffer.alloc(4*rate);
let limiter=1,minGain=1,used=0,highest=0;
for(let j=0;j<total;j++){
 const limit=Math.min(1,.825/Math.max(maxes[j],maxes[j+1]||0,.0001));
 const target=Math.min(limit,limiter+.025*(1-limiter));
 minGain=Math.min(minGain,target);
 for(let i=j*block;i<Math.min(N,(j+1)*block);i++){
  const gain=limiter+(target-limiter)*(i%block)/block;
  for(let c=0;c<2;c++){
   const x=clamp(bed[2*i+c]*gain,-.835,.835);
   highest=Math.max(highest,Math.abs(x));
   buf.writeInt16LE(Math.round(x*32767),used);used+=2
  }
  if(used===buf.length){fs.writeFileSync(dest,buf);used=0}
 }
 limiter=target
}
if(used)fs.writeFileSync(dest,buf.subarray(0,used));
fs.closeSync(dest);
const db=x=>Math.round(20*Math.log10(Math.max(1e-7,x))*10)/10;
fs.writeFileSync("levels.json",JSON.stringify({peakDb:db(highest),limiterDb:db(minGain),duckSeconds:free?Math.min(full/100,duration):0,
 musicReductionDb:free?db(Math.sqrt(ducked/free)):0,bpm:opt.mode==="score"?bpm:null,rate}));
