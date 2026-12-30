// Practice in an isolated profile. Reject file writes and external traffic during rehearsal.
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
from ultimate_channel_agent import rivals
from test_radar import fixture
import time
rivals.save(p,fixture(p,int(time.time())))
from ultimate_channel_agent import sources
for item in lab.w["items"]:item["duration_iso"]="PT1M"
base.save(base.profile_dir("lab")/"windows"/"period.json",lab.w)
docs=sources.book(p)
docs["items"]["1"*11]=dict(cid=p["channel_id"],caption=dict(mode="srt",lines=[[0,"چطور تصمیم بگیری؟"],[3,"دست اول"]]))
base.save(sources.path(p),docs)
lab.update("new",fields=lab.fields)
from ultimate_channel_agent import rehearsal
def guard(path,data):
 assert rehearsal.ACTIVE.get() is not None
 return save(path,data)
save=base.save
base.save=guard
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
    actions.push(input.action);
    if(input.data?.online){errors.push("unexpected search");return route.abort()}
   }
   return route.continue()
  });
  const click=id=>page.click("#"+id),ready=selector=>page.waitForSelector("#view:not([aria-busy]) "+selector);
  const fit=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"horizontal overflow");
  const tab=async k=>{await page.click('.pdNav [data-pd-tab="'+k+'"]');await ready("#pdContent")};
  await page.goto(url+"/#production");await ready("#pdNew");
await page.waitForSelector(".rvBar");
await page.keyboard.press("Control+k");await page.fill("#qfText","کشف هوشمند");
assert.equal(await page.locator("#qfItems [role=option]").count(),0);
await page.fill("#qfText","comparison");assert.equal(await page.locator("#qfItems [role=option]").count(),2);
await page.fill("#qfText","مقايسه");assert.equal(await page.locator("#qfItems [role=option]").count(),6);
assert.match(await page.innerText("#qfItems"),/اختلاف بازدید کانال و ویدیوها/);
assert.match(await page.innerText("#qfItems"),/نقشهٔ تغییر بازدید/);
await page.keyboard.press("ArrowDown");assert.equal(await page.getAttribute("#qfText","aria-activedescendant"),"qfOpt1");
await page.keyboard.press("Escape");await page.waitForSelector("#quickDialog",{state:"hidden"});
await click("quickOpen");await page.fill("#qfText","compare two ideas");await page.keyboard.press("Enter");
await ready("#pdCompareIdeas[open]");await click("rv-board");await ready("#pdNew");
await page.click("#rvGuide summary");await click("rvNext");await ready("#pdCompareIdeas[open]");
await page.check('[data-rv-stage="peers"] input');await page.waitForSelector('[data-rv-stage="peers"] input:enabled');
await click("rvPath-verify");assert.equal(await page.locator(".rvStep").count(),4);
await click("rvGo-totals");await ready("#periodPanel");
await click("showGroups");await page.waitForSelector("#groupLab");
await page.click('[data-gl-set="manual"]');
const glDone=()=>page.waitForFunction(()=>!document.querySelector("#glBody").inert);
await glDone();await page.click("#glList [data-gl-group=a]");await glDone();
assert.equal(await page.locator('#glList [data-gl-group=a][aria-pressed=true]').count(),1);
await page.locator('#glList [data-gl-group=b]').nth(1).click();await glDone();
await click("glPair");await glDone();assert.equal(await page.isChecked("#glPair"),true);
await page.click("#glPairNote summary");await page.click('[data-gl-intro="0"]');
await page.waitForSelector('[data-gl-rehearse="0"]');
assert.equal(await page.locator('[data-gl-rehearse]').count(),1);
assert.match(await page.innerText(".glOpenings"),/چطور تصمیم/);
await click("glClose");await page.waitForSelector("#groupLab",{state:"detached"});
await click("showGroups");await page.waitForSelector("#groupLab");assert.equal(await page.isChecked("#glPair"),false);
await click("glClose");
assert.equal(await page.locator("#restore,#export,#readPast,#catalogRefresh,#ytConnect,#ytRefresh,#ytClient,#ytAnalysis,#ytComments").count(),0);
await click("rv-board");await ready("#pdNew");
await click("rvPath-counts");assert.equal(await page.locator(".rvStep").count(),5);
await click("rvPath-writing");assert.equal(await page.locator(".rvStep").count(),5);await click("rvGo-retention");await ready("#watchReview[open]");await click("rvGo-write");await ready("#pdGuide[open]");
await page.fill("#pd-title","نوشته آزمایشی");await click("rvPath-main");
page.once("dialog",x=>x.dismiss());await click("rvGo-agenda");assert.equal(await page.inputValue("#pd-title"),"نوشته آزمایشی");
page.once("dialog",x=>x.accept());await click("rvGo-agenda");await ready('[data-pd-tab="week"][aria-pressed=true]');
await click("rv-board");await ready("#pdNew");await page.reload();await ready("#pdNew");await page.click("#rvGuide summary");assert(await page.isChecked('[data-rv-stage="peers"] input'));
await page.click("#rvGuide summary");
assert.equal(await page.locator("nav button:visible").count(),3);assert.equal(await page.locator("#pdQueue").count(),0);await click("rv-radar");await ready("#rdPlan");
await page.click("#rdPlan summary");await click("rdPlan-short");await ready("#pd-title");await click("pdSave");await ready("#pdEdit");
assert.equal(await page.locator("#pdExport:visible").count(),0);
await click("rv-board");await ready("#pdQueue");assert.equal(await page.locator("#pdQueue [data-pd-open]").count(),1);
await page.click('[data-need="conflict"]');await ready("#pdClearQueue");await click("pdClearQueue");
await page.click('[data-need="free"]');assert.equal(await page.locator("#pdQueue [data-pd-open]").count(),1);
await tab("ideas");await ready("#pick-pdPick");
await page.click("#pdRecall summary");await ready(".pdRecallBody");await fit();
await page.click("#pdCompareIdeas summary");await click("pdCompareRun");await ready("#pdOpenOther");
await page.click('[data-pd-duet=long]');assert.equal(await page.locator("#pdOpenOther").count(),0);
await click("pdCompareRun");await ready("#pdOpenOther");await click("pdOpenOther");
assert.equal(await page.locator("#pdCompareIdeas[open]").count(),0);await fit();
await page.reload();await ready("#pdQueue");assert.equal(await page.locator("#pdQueue [data-pd-open]").count(),1);
await click("rv-ledger");await ready("[data-pd-span]");await ready("#pdMapWaiting");
assert.match(await page.innerText("#pdMapWaiting"),/دو پایش/);
await click("lang");await page.waitForSelector('html[lang=en] #pdMapWaiting');
assert.match(await page.innerText("#pdMapWaiting"),/two recorded readings/);
for(const width of [1440,840,390,320]){await page.setViewportSize({width,height:900});await fit()}
await page.waitForSelector("#sections > #nav11:visible");
assert.equal(await page.locator("nav button:visible").evaluateAll(nodes=>new Set(nodes.map(n=>n.getBoundingClientRect().top)).size),1);
await click("theme");await fit();await click("rv-radar");await ready("#rdPlan");await fit();
assert.deepEqual(errors,[]);console.log("PASS offline",actions);
 }catch(e){console.error(errors,actions.slice(-7),await page.evaluate(()=>[document.querySelector("#notice")?.textContent,document.querySelector("#view")?.innerText.slice(0,480),innerWidth,document.documentElement.scrollWidth]));throw e}
 finally{await browser.close();svc.kill()}
})().catch(err=>{svc.kill();console.error(err);process.exitCode=1});