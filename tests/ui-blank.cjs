// Start from an empty directory without creating any real profiles.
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
with server.build(0,review=True) as srv:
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
  const shot=async(n,top=0)=>{await page.evaluate(t=>window.scrollTo(0,t),top);await page.waitForTimeout(330);await fit();await page.screenshot({path:"../work/v126-"+n+".png"})};
  const tab=async k=>{await page.click('.pdNav [data-pd-tab="'+k+'"]');await ready("#pdContent")};
  await page.goto(url+"/#production");await ready("#pdNew");await page.addStyleTag({content:"#notice,.toast,#toast{visibility:hidden!important}"});
await page.click("#rvGuide summary");assert.equal(await page.locator(".rvStep").count(),3);
await click("rvNext");await ready("#pdGuide[open]");await page.fill("#pd-title","روایت اول من");await page.fill("#pd-script","یک شروع ساده برای آزمایش میز تولید.");await click("pdSave");await ready("#pdEdit");
await page.reload();await ready("[data-pd-open]");assert.match(await page.innerText("#pdQueue"),/روایت اول/);
await click("rv-week");await ready(".pdDay");
await click("rv-board");await ready("#pdQueue");
await page.keyboard.press("Control+k");assert.equal(await page.locator("#qfItems [role=option]").count(),3);await page.keyboard.press("Escape");
for(const width of [840,390,320]){await page.setViewportSize({width,height:812});await fit()}
await click("lang");await ready("#pdNew");await fit();assert.equal(await page.locator("#pdLookup:visible").count(),0);
assert.deepEqual(errors,[]);console.log("PASS blank rehearsal, in-memory draft, calendar, shortcuts, mobile and English");
 }catch(e){console.error(errors,actions.slice(-7),await page.evaluate(()=>[document.querySelector("#notice")?.textContent,document.querySelector("#view")?.innerText.slice(0,480),innerWidth,document.documentElement.scrollWidth]));throw e}
 finally{await browser.close();svc.kill()}
})().catch(err=>{svc.kill();console.error(err);process.exitCode=1});