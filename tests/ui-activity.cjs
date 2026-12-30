// Separate partial observations from fixed two-period comparisons.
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
sys.path.insert(0,"tests")
import time
from test_radar import ME,fixture,candidate,DAY,rivals
p=base.set_profile("lab",dict(name="Poker lab",lang="fa",channel_id=ME,zone="UTC"),True)
now=int(time.time())
s=fixture(p,now)
for letter in "def":
 cid="UC"+letter*22
 candidate(s,now,cid,"رقیب "+letter,letter)
 s["candidates"][-1]["videos"]=55 if letter=="f" else 5
 if letter=="d":
  for row in s["reviews"][cid]["rows"][:4]:
   row.update(published=now-34*DAY,title="آموزش پوکر پوزیشن")
rivals.save(p,s)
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
  await page.goto(url+"/#production");await ready("#pdNew");await page.addStyleTag({content:"#notice,.toast,#toast{visibility:hidden!important}"});
for(const lang of ["fa","en"]){
 if(lang==="en"){await click("lang");await ready("#pdNew");await page.waitForSelector("html[lang=en]")}
 await click("rv-radar");await ready("#raRun");await click("raRun");await ready("#raList");
 await page.click('#raLength [data-value="30"]');await ready(".raWarning");await fit();assert.equal(await page.locator(".raClip").count(),11);
 await page.click('#raScope [data-value="matched"]');await ready("#raStability");assert.equal(await page.locator(".raClip").count(),6);
 await page.click("#raStability summary");assert.equal(await page.locator(".raExclude>div").count(),3);await fit();
 await page.click('#raTopicPeriod [data-value="earlier"]');await click("raTopic0");
 assert.equal(await page.locator(".raClip").count(),4);assert.equal(await page.getAttribute('#raRange [data-value="previous"]','aria-pressed'),'true');
 await page.click('#raRange [data-value="current"]');assert.equal(await page.locator(".raClip").count(),0);
 for(const width of [840,390,320]){await page.setViewportSize({width,height:812});await fit()}
 await page.click('#raScope [data-value="all"]');await ready(".raWarning");assert.equal(await page.locator("#raStability").count(),0);
 await click("rv-board");await ready("#pdNew");
}
assert.deepEqual(errors,[]);console.log("PASS offline",actions);
 }catch(e){console.error(errors,actions.slice(-7),await page.evaluate(()=>[document.querySelector("#notice")?.textContent,document.querySelector("#view")?.innerText.slice(0,480),innerWidth,document.documentElement.scrollWidth]));throw e}
 finally{await browser.close();svc.kill()}
})().catch(err=>{svc.kill();console.error(err);process.exitCode=1});
