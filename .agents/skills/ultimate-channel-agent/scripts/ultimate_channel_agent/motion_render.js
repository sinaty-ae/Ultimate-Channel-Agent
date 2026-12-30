"use strict";
// Frames go straight down a bounded pipe. Do not accumulate a sequence of PNG files.
const fs=require("node:fs"),path=require("node:path"),{once}=require("node:events");
const motion=require("./assets/motion.js");
const rt=process.argv[2],cv=require(path.join(rt,"node_modules","@napi-rs","canvas"));
const timeline=JSON.parse(fs.readFileSync("timeline.json","utf8"));
const font=path.join(rt,"Bold.ttf");
const hasFont=fs.existsSync(font)&&cv.GlobalFonts.registerFromPath(font,"StudioBold");
async function run(){
 const p=timeline,images=await motion.load(p,v=>cv.loadImage(Buffer.from(v,"base64")));
 const create=(w,h)=>cv.createCanvas(w,h);
 const engine=motion.create(p,images,create,p.lengths.map(n=>n/p.fps),hasFont?'"StudioBold",Tahoma,Arial':'Tahoma,Arial');
 const target=create(engine.width,engine.height);
 for(const [i,length] of p.lengths.entries()){
  for(let f=0;f<length;f++){
   engine.frame(target,i,f/Math.max(1,length-1));
   if(f===Math.floor(length*.72))fs.writeFileSync("../frame-"+(i+1)+".jpg",target.toBuffer("image/jpeg",93));
   // data() can share a native backing store. Wait for the write before repainting.
   const pixels=target.data();
   if(!process.stdout.write(pixels))await once(process.stdout,"drain")
  }
 }
 fs.writeFileSync("complete","ok")
}
run().catch(e=>{console.error(e.message);process.exitCode=1});
