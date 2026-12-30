// Damaged profiles remain separate from new workspaces.
const {chromium}=require("playwright"),assert=require("node:assert/strict");
const program=String.raw`import sys
import tempfile
from pathlib import Path
sys.path.insert(0,".agents/skills/ultimate-channel-agent/scripts")
from ultimate_channel_agent import app,base,google,production,server,connection,thumbnails
lab=tempfile.TemporaryDirectory()
app.HOME=base.HOME=Path(lab.name)
def deny(*a,**kw):raise AssertionError("offline")
google.request=deny
thumbnails.download=lambda v:None
thumbnails.avatar=lambda url:None
base.save(base.profile_dir("demo")/"profile.json","invalid-content")
base.save(base.profile_dir("second")/"earlier.json","untouched")
app.seed()
with server.build(0) as srv:
 print("http://"+srv.local,flush=True)
 srv.serve_forever()`;
const svc=require("node:child_process").spawn("python",["-B","-c",program],{windowsHide:true,stdio:["ignore","pipe","inherit"]});
(async()=>{
 const url=await new Promise((ok,fail)=>{svc.stdout.on("data",d=>ok(d.toString().trim()));svc.on("exit",()=>fail(Error("end")))});
 const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:1080}});
 const errors=[],actions=[];
 try{
  page.setDefaultTimeout(15500);
  page.on("pageerror",err=>{errors.push(String(err));console.error(err)});
  await page.route("**/*",route=>{
   const request=route.request();
   if(!request.url().startsWith(url+"/")){errors.push("non-local");return route.abort()}
   if(request.method()==="POST"){
    const input=request.postDataJSON();
    actions.push(input.action);if(input.action==="appearance")return route.fulfill({json:true});
    if(input.data?.online){errors.push("unexpected search");return route.abort()}
   }
   return route.continue()
  });
  const click=id=>page.click("#"+id),ready=selector=>page.waitForSelector("#view:not([aria-busy]) "+selector);
  const fit=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"horizontal overflow");
  await page.goto(url+"/#production");await ready("#relist");
assert.equal(await page.locator("#profileNotice li").count(),2);
assert.doesNotMatch(await page.innerText("body"),/invalid-content/);
await click("relist");await ready("#newProfile");
await click("newProfile");await ready("#slug");
await page.fill("#slug","second");await page.fill("#name","میز آزمایشی");
await click("save");await page.waitForSelector("#notice:not(:empty)");
assert.match(await page.innerText("#notice"),/Existing data/);
await page.fill("#slug","studio");await page.fill("#zone","UTC");await click("save");
await ready("#pdNew");await page.click("#profileNotice summary");await fit();
assert.equal(await page.inputValue("#channel"),"studio");
await click("lang");await ready("#pdNew");await page.waitForSelector("html[lang=en]");await page.click("#profileNotice summary");
assert.match(await page.innerText("#profileNotice"),/missing/);
for(const width of [840,390,320]){await page.setViewportSize({width,height:812});await fit()}
await page.reload();await ready("#pdNew");assert.equal(await page.inputValue("#channel"),"studio");
// This local channel has neither a YouTube ID nor an analytics report.
await page.setViewportSize({width:1366,height:768});
const title="Unlinked local project";
await click("pdNew");await ready("#pd-topic");
await page.fill("#pd-topic","Practice");await page.fill("#pd-title",title);
await click("pdSave");await ready("#pdEdit");
const resume=async()=>{
 await ready("#shResume");
 assert.equal(await page.innerText(".shProject h3"),title);
 await click("shResume");await ready("#pdEdit");
 assert.ok((await page.innerText("#view")).includes(title))
};
await click("nav0");await ready("#getData");await resume();
await click("nav5");await ready("#metrics");assert.equal(await page.inputValue("#channel_id"),"");
await page.setInputFiles("#metrics",{name:"local.csv",mimeType:"text/csv",buffer:Buffer.from("title,views,gained,lost,format\nPractice,204,16,3,long")});
await click("import");await ready("#impApply");await click("impApply");await ready("#periodPanel");
await resume();
assert.equal(actions.filter(k=>k==="production_update").length,1,"resuming must not create another project");
assert.deepEqual(errors,[]);console.log("PASS offline",actions);
 }catch(e){console.error(errors,actions.slice(-7),await page.evaluate(()=>[document.querySelector("#notice")?.textContent,document.querySelector("#view")?.innerText.slice(0,480),innerWidth,document.documentElement.scrollWidth]));throw e}
 finally{await browser.close();svc.kill()}
})().catch(err=>{svc.kill();console.error(err);process.exitCode=1});
