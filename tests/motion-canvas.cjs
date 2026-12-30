// Run with Node and the local studio runtime. No network or channel required.
const assert=require("node:assert/strict"),path=require("node:path");
const cv=require(process.env.UCA_MOTION_RUNTIME?path.join(process.env.UCA_MOTION_RUNTIME,"node_modules","@napi-rs","canvas"):"@napi-rs/canvas");
const motion=require("../.agents/skills/ultimate-channel-agent/scripts/ultimate_channel_agent/assets/motion");
const factory=(w,h)=>cv.createCanvas(w,h);
const tile=factory(120,126),ctx=tile.getContext("2d");
ctx.fillStyle="#aaa";ctx.fillRect(0,0,120,126);
const move={x:20,y:33,keys:[{t:50,x:60},{t:100,y:55}],ease:"linear",kind:"image",asset:"tile",w:30,h:30};
assert.equal(motion.at(move,25).x,40);
assert.equal(motion.at(move,50).y,44);
const fx=["flip","pop","fade","rise","drop","glide","spin","draw","none"];
const figures=["timer","bar","cross","check","label","panel","ring","slot","number","text","image"];
for(const format of ["short","wide"]){
 const scenes=["focus","stat","quote","steps","compare","stage"].map((template,i)=>({
  caption:i?"The water cycle":"Clouds",image:"",seconds:3,
  motion:{template,title:"Explore",details:i===1?"75%":"Rain | Sun | Snow",
   camera:["still","push","glide","pull"][i%4],transition:["cut","wipe","slide","dissolve"][i%4],
   layers:i?figures.map((kind,j)=>({kind,value:"3",asset:"tile",back:"tile",w:8,h:7,x:8+8*j,y:25,
                            effect:fx[j%fx.length],exit:"shrink",start:0,end:90})): [move]}
 }));
 const engine=motion.create({motion:{palette:"lilac"},scenes,format,language:"en"},{tile},factory,scenes.map(s=>s.seconds),"Arial");
 const canvas=factory(engine.width,engine.height);
 assert.equal(engine.pick(0,.25,.4,.385).index,0);
 assert.equal(engine.pick(0,.25,.04,.04),undefined);
 for(let i=0;i<scenes.length;i++){
  const frames=[];
  for(const time of [0,.03,.075,.22,.52,.86,1]){
   engine.frame(canvas,i,time);frames.push(Buffer.from(canvas.data()))
  }
  assert.ok(!frames[2].equals(frames[4]));
  engine.frame(canvas,i,.52);
  assert.ok(frames[4].equals(canvas.data()),"Frame must not depend on scrub history")
 }
}
console.log("PASS · 6 layouts, 11 layer kinds, 2 aspect ratios, transforms, picking, seeking");
