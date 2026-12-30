const fs=require("node:fs"),path=require("node:path"),{chromium}=require("playwright"),assert=require("node:assert/strict");
const program=String.raw`import sys
sys.path.insert(0,"tests")
import test_v2_assistant as fixtures
from ultimate_channel_agent import app,base,server,connection,local_models,thumbnails
lab=fixtures.Assistant()
lab.setUp()
base.set_profile("lab",dict(name="CardStudio",brand="لوگوی CS و نشان استودیو روی میز"))
app.HOME=base.HOME
thumbnails.download=lambda v:None
thumbnails.avatar=lambda url:None
connection.status=lambda p:dict(connected=False,interval=0,days=28,window="")
local_models.models=lambda:dict(running=False,names=[])
with server.build() as srv:
 print("http://"+srv.local+"/",flush=True)
 srv.serve_forever()`;
(async()=>{
const svc=require("node:child_process").spawn("python",["-B","-c",program],{windowsHide:true,stdio:["ignore","pipe","inherit"]});
let browser;
try{
 const url=await new Promise((ok,fail)=>{svc.stdout.once("data",b=>ok(b.toString().trim()));svc.on("exit",()=>fail(Error("end")))});
 browser=await chromium.launch({executablePath:process.env.CHROME,headless:true});
 const ctx=await browser.newContext({locale:"fa-IR",viewport:{width:1440,height:980},acceptDownloads:true});
 const errors=[];
 await ctx.route("**/*",route=>{
   const req=route.request();
   if(!req.url().startsWith(url)||req.method()==="POST"&&req.postDataJSON().data?.online){errors.push("nonlocal");return route.abort()}
   return route.continue()
 });
 const pg=await ctx.newPage();pg.setDefaultTimeout(9000);
 pg.on("pageerror",err=>{errors.push(String(err));console.error(err)});
 const loc=x=>pg.locator(x),field=k=>loc("#ca"+k),fill=(k,s)=>field(k).fill(s),click=k=>field(k).click();
 const ready=async()=>{await pg.waitForSelector("#caPcPNG:enabled,#caPcError:not(:empty)");assert.equal(await field("PcError").textContent(),"");};
 const panel=k=>loc('[data-lab="'+k+'"]').click(),cv=loc("#caPcArt canvas");
 await pg.goto(url);await click("Launch");await pg.waitForSelector("#caBody .caStats");await panel("covers");await click("PokerCover");await ready();

 const attr=()=>cv.getAttribute("aria-label");
 const invalid=async()=>{
   await pg.waitForSelector("#caPcError:not(:empty)");
   assert.ok(await field("PcPNG").isDisabled());
   assert.equal(await cv.count(),0)
 };
 const exportPNG=async(w,h)=>{
   await ready();
   const [dl]=await Promise.all([pg.waitForEvent("download"),click("PcPNG")]);
   assert.equal(dl.suggestedFilename(),"holdem-"+w+"x"+h+".png");
   const raw=fs.readFileSync(await dl.path());
   assert.deepEqual([raw.readUInt32BE(16),raw.readUInt32BE(20)],[w,h]);
   assert.ok(await cv.evaluate(async(c,b64)=>{
     const blob=new Blob([Uint8Array.from(atob(b64),x=>x.charCodeAt(0))],{type:"image/png"});
     const bmp=await createImageBitmap(blob),d=document.createElement("canvas");
     d.width=c.width;d.height=c.height;d.getContext("2d").drawImage(bmp,0,0);bmp.close();
     const rgba=el=>el.getContext("2d").getImageData(0,0,c.width,c.height).data;
     const src=rgba(c),copy=rgba(d);
     return src.every((x,i)=>x===copy[i])
   },raw.toString("base64")),"export changed pixels");
   await dl.delete()
 };
 assert.equal(await field("PcMark").inputValue(),"CS");
 assert.equal(await field("PcName").inputValue(),"استودیو");
 assert.match(await attr(),/A♥ K♥ · Q♣ 7♥ 2♥/);
 await exportPNG(1280,720);
 await click("PcTall");await exportPNG(1080,1920);
 await loc('[data-slot="0"]').click();
 for(const r of ["K","7","2"])assert.ok(await loc('[data-rank="'+r+'"]').isDisabled());
 await loc('[data-suit="D"]').click();await loc('[data-rank="T"]').click();await ready();
 assert.match(await attr(),/10♦ K♥/);
 await loc('[data-slot="1"]').click();await pg.keyboard.press("Escape");
 assert.ok(await field("PcPicker").isHidden());assert.ok(await loc("#channelLab").isVisible());
 for(const n of [0,3,4,5]){
   await loc('[data-street="'+n+'"]').click();await ready();
   assert.equal(await loc("[data-slot]").count(),n+2);
   assert.equal(new Set((await attr()).match(/(?:10|[2-9JQKA])[♥♦♠♣]/g)).size,n+2);
 }
 await loc("#caPcCodes summary").click();
 await fill("PcHand","۱۰♦, kH");await fill("PcBoard","Q♣ 7♥ 2♥ J♠ ٤D");await ready();
 assert.match(await attr(),/10♦ K♥ · Q♣ 7♥ 2♥ J♠ 4♦/);
 for(const board of ["td ۷h 3s","1C 2C 3C","Ah Ks","5H 6D 7S 8D 9C 2D","3d 3D 8c"]){
   await fill("PcBoard",board);await invalid();
 }
 await fill("PcBoard","AS2D3C");await ready();
 for(const hand of ["","KH","KH KH","AX XD","AhQh3d"]){await fill("PcHand",hand);await invalid()}
 await fill("PcHand","Ah Ks");await ready();
 // Exercise every rank and suit with a different second card and an empty board.
 await fill("PcBoard","");
 for(const [letter,suit] of Object.entries({H:"♥",D:"♦",S:"♠",C:"♣"})){
   for(const rank of "AKQJT98765432"){
     const key=rank+letter;
     await fill("PcHand",key+" "+(key==="KS"?"AC":"KS"));await ready();
     assert.ok((await attr()).includes(" · "+(rank==="T"?"10":rank)+suit+" "),"missing "+key);
   }
 }
 await fill("PcHand","Ah Ks");await fill("PcBoard","AS2D3C");await ready();
 await fill("PcTitle","");await invalid();
 await fill("PcTitle","W".repeat(60));await invalid();
 await fill("PcTitle","کدوم دست رو بازی می‌کنی؟");await ready();
 await click("PcWide");await ready();await click("PcTall");await ready();
 await loc("#caPcBrand summary").click();await loc("#caPcBackground summary").click();
 const image=Buffer.from(await pg.evaluate(()=>{
   const c=document.createElement("canvas");c.width=150;c.height=100;
   const g=c.getContext("2d");g.fillStyle="orange";g.fillRect(0,0,150,100);
   return c.toDataURL().split(",")[1]
 }),"base64");
 const upload={name:"sample.png",mimeType:"image/png",buffer:image};
 const pixels=()=>cv.evaluate(c=>Array.from(c.getContext("2d").getImageData(120,250,1,1).data).join(","));
 const before=await pixels();
 await field("PcImage").setInputFiles(upload);await field("PcClearImage").waitFor();await ready();
 assert.notEqual(await pixels(),before);
 await field("PcLogo").setInputFiles(upload);await field("PcClearLogo").waitFor();await ready();
 assert.ok(await field("PcMark").isDisabled());
 assert.ok(await cv.evaluate(c=>{const [r,g,b]=c.getContext('2d').getImageData(415,190,1,1).data;return r>230&&g>130&&b<40}),"custom logo not rendered");
 await field("PcImage").setInputFiles({...upload,buffer:Buffer.from("not an image")});
 await pg.waitForSelector("#caStatus.caError");await ready();
 assert.ok(await field("PcClearImage").isVisible());
 await click("PcClearImage");await click("PcClearLogo");await ready();
 assert.ok(await field("PcMark").isEnabled());
 await fill("PcPrompt","");await click("PcGenerate");await pg.waitForSelector("#caStatus.caError");await ready();
 await loc('[data-slot="0"]').click();
 const check=async width=>{
   await pg.setViewportSize({width,height:width===780?390:850});
   const overflow=await pg.evaluate(()=>[...document.querySelectorAll('#caBody,#caPcStudio,.pcControls,.pcResult,#caPcSlots,#caPcRanks')].filter(e=>e.clientWidth+1<e.scrollWidth).map(e=>e.id||e.className));
   assert.deepEqual(overflow,[],"overflow at "+width+" "+overflow.join(","))
 };
 for(const width of [320,390,780,820,910,1030,1440])await check(width);
 await click("BasicCover");await fill("CaptionA","sample");await click("Preview");await pg.waitForSelector("#caCompare canvas");
 assert.equal(await loc("#caCompare canvas").count(),2);
 await click("PokerCover");await ready();
 const saved=await attr();
 await click("SaveResume");await pg.waitForFunction(()=>document.querySelector("#caStatus").textContent.includes("ذخیره"));
 await fill("PcTitle","تغییر موقت");await ready();
 await panel("metrics");await click("Resume");await ready();
 assert.equal(await attr(),saved);await exportPNG(1080,1920);
 await click("Close");await pg.click("#lang");await pg.click('[data-locale="en"]');await pg.waitForSelector('html[dir="ltr"] #caLaunch');
 await pg.click("#theme");await click("Launch");await pg.waitForSelector("#caBody .caStats");await panel("covers");
 assert.ok(await field("PcStudio").isHidden());await click("PokerCover");await ready();
 assert.match(await attr(),/How many outs/);await loc('[data-street="5"]').click();await ready();
 await loc('[data-slot="4"]').click();await loc("#caPcBackground summary").click();
 for(const width of [320,390,780,820,910,1030,1440])await check(width);
 console.log("PASS Hold'em · RTL/LTR · all streets · card validation · local art + logo · PNG · draft · 7 widths");
 assert.deepEqual(errors,[]);
}finally{if(browser)await browser.close();svc.kill()}
})().catch(err=>{console.error(err);process.exitCode=1});
