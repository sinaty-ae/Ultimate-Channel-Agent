const {chromium}=require("playwright"),assert=require("node:assert/strict");
const program=String.raw`import sys
sys.path.insert(0,"tests")
import test_production as fixtures
from ultimate_channel_agent import app,base,google,production,server,connection,thumbnails
lab=fixtures.Work()
lab.setUp()
p=lab.p
assert p["slug"]=="lab"
app.HOME=base.HOME
app.seed()
connection.status=lambda p:dict(connected=True,interval=0,days=28,window="")
def deny(*a,**kw):raise AssertionError("offline")
google.request=deny
thumbnails.download=lambda v:None
thumbnails.avatar=lambda url:None
from copy import deepcopy
api=deepcopy(lab.w)
api.update(source="api",api_version=2,daily=[
 dict(day=api["start"],subscribersGained=4,subscribersLost=1),
 dict(day=api["end"],subscribersGained=101,subscribersLost=101)])
api["items"][0]["views"]-=1
api["items"][0]["title"]="نسخهٔ اول <b>safe</b>"
api["channel_stats"]["views"]-=1
for item in api["items"]:item["impressions"]=None
base.save(base.profile_dir("lab")/"windows"/"api.json",api)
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
  const tab=async k=>{await page.click('.pdNav [data-pd-tab="'+k+'"]');await ready("#pdContent")};
  await page.goto(url+"/#production");await ready("#pdNew");await page.addStyleTag({content:"#notice,.toast,#toast{visibility:hidden!important}"});
await tab("review");await page.click("#sourceReview summary");await ready("#scRows");
assert.equal(await page.locator(".scList article").count(),1);assert.equal(await page.locator(".scList article b").count(),0);
assert.match(await page.innerText(".scList"),/safe/);
await page.click('[data-sc="net"]');assert.equal(await page.locator(".scList article").count(),5);
await page.fill("#scFind","safe");assert.equal(await page.locator(".scList article").count(),1);await page.fill("#scFind","");
await page.click('[data-sc="impressions"]');assert.equal(await page.locator('[data-sc-filter="missing"]').getAttribute("aria-pressed"),"true");
await click("nav0");await ready("#flowReview");await page.click("#flowReview summary");await ready("#flowDaily");
assert.equal(await page.locator("#flowDaily button").count(),2);assert.match(await page.innerText("#flowPeak"),/۱۰۱/);
await page.click('[data-order="net"]');await page.locator("#flowDaily button").first().click();assert.match(await page.innerText("#flowPeak"),/۳/);
assert.match(await page.innerText(".flowImpact"),/سه روز/);
await page.click('[data-order="low"]');assert.match(await page.innerText("#flowPeak"),/۱۰۱/);
assert.equal(await page.locator('#flowDaily [aria-pressed=true]').count(),1);
await ready("#sourceReview");await page.click("#sourceReview summary");await ready("#scRows");
for(const width of [840,390,320]){await page.setViewportSize({width,height:812});await fit()}
await click("lang");await page.waitForSelector("html[lang=en] #sourceReview");await page.click("#sourceReview summary");await ready("#scRows");await fit();assert.deepEqual(errors,[]);assert.deepEqual(errors,[]);console.log("PASS offline",actions);
 }catch(e){console.error(errors,actions.slice(-7),await page.evaluate(()=>[document.querySelector("#notice")?.textContent,document.querySelector("#view")?.innerText.slice(0,480),innerWidth,document.documentElement.scrollWidth]));throw e}
 finally{await browser.close();svc.kill()}
})().catch(err=>{svc.kill();console.error(err);process.exitCode=1});