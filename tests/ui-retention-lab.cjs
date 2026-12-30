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
from ultimate_channel_agent import sources
for i,item in enumerate(lab.w["items"]):
 item.update(duration=80+i*6,avg_pct=60+i*2,avd_seconds=30+i)
base.save(base.profile_dir("lab")/"windows"/"period.json",lab.w)
v=dict(video="1"*11,start=lab.w["start"],end=lab.w["end"],duration=20,
       curve=[[i/20,1.3-.04*i] for i in range(1,21)])
base.save(base.profile_dir("lab")/"imports"/"curve-test.json",v)
old=sources.book
def book(profile):
 store=old(profile)
 store["items"][v["video"]]=dict(cid=p["channel_id"],caption=dict(mode="srt",lines=[[0,"آغاز"],[2.2,"سؤال؟"],[12,"پایان"]]))
 return store
sources.book=book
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
  await page.goto(url+"/#production");await ready("#pdNew");
await tab("review");await ready("#watchReview");await page.click("#watchReview summary");await ready("#watchRange");
assert.match(await page.innerText(".watchDrop"),/۲۰/);
await click("watchSame");await ready("#simStats");assert.equal(await page.inputValue("#simVideo"),"11111111111");
assert.match(await page.innerText(".simMain"),/۶۴/);
await click("sim10");await ready("#sim10[aria-pressed=true]");assert.match(await page.innerText(".simMain"),/کافی نیست/);
await click("sim50");await ready("#sim50[aria-pressed=true]");await page.click(".simPeers summary");assert.equal(await page.locator("[data-peer-at]").count(),4);
await page.click('[data-watch-tab="curve"]');await ready("#watchRange");
await click("pick-watchChoice");await page.waitForSelector(".choiceArt");await page.keyboard.press("Escape");
await page.click('[data-what="question"]');assert.match(await page.innerText(".watchActive"),/۲٫۲/);
await page.focus('#watchRange');await page.keyboard.press("Home");assert.equal(await page.inputValue("#watchRange"),"0");
await click("watchNext");assert.equal(await page.inputValue("#watchRange"),"1");await click("watchDropBtn");
await page.click(".watchActive button");await ready("#pdCutUse");await click("pdCutBack");await page.waitForSelector("#pdArchive",{state:"hidden"});
for(const width of [840,390,320]){await page.setViewportSize({width,height:870});await fit()}
await click("lang");await ready("#pdNew");await tab("review");await ready("#watchReview");await page.click("#watchReview summary");await ready("#watchRange");await fit();await page.click('[data-what="question"]');
await click("watchLead");await ready("#pdCutUse");await click("pdCutUse");await ready(".pdQuestionTest[open]");assert.match(await page.inputValue("#pd-script"),/سؤال/);assert(!actions.includes("production_update"));assert.deepEqual(errors,[]);console.log("PASS offline",actions);
 }catch(e){console.error(errors,actions.slice(-7),await page.evaluate(()=>[document.querySelector("#notice")?.textContent,document.querySelector("#view")?.innerText.slice(0,480),innerWidth,document.documentElement.scrollWidth]));throw e}
 finally{await browser.close();svc.kill()}
})().catch(err=>{svc.kill();console.error(err);process.exitCode=1});