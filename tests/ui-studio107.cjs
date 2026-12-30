// Real browser, disposable profile, local route only.
const {chromium}=require("playwright"),assert=require("node:assert/strict");
const program=String.raw`import sys,time
sys.path.insert(0,"tests")
import test_production as fixtures
from ultimate_channel_agent import app,base,google,production,server,connection,thumbnails,rehearsal,rivals
def deny(*args,**kw):raise AssertionError("offline")
google.request=deny
thumbnails.download=lambda v:None
thumbnails.avatar=lambda url:None
connection.status=lambda p:dict(connected=False,interval=0,days=28,window="")
# Test data
from test_radar import fixture
lab=fixtures.Work()
lab.setUp()
app.HOME=base.HOME
app.seed()
p=lab.p
rivals.save(p,fixture(p,int(time.time())))
lab.update("new",fields=lab.fields)
# End test data
original=base.save
def guard(path,data):
 assert rehearsal.ACTIVE.get() is not None
 return original(path,data)
base.save=guard
with server.build() as srv:
 print("http://"+srv.local+"/#production?owner="+p["slug"],flush=True)
 srv.serve_forever()`;

(async()=>{
 const svc=require("node:child_process").spawn("python",["-B","-c",program],{windowsHide:true,stdio:["ignore","pipe","inherit"]});
 let browser;
 try{
  const url=await new Promise((ok,fail)=>{svc.stdout.on("data",d=>ok(d.toString().trim()));svc.on("exit",()=>fail(Error("end")))});
  const origin=new URL(url).origin;
  browser=await chromium.launch({executablePath:process.env.CHROME||undefined,headless:true});
  const context=await browser.newContext({locale:"fa-IR",viewport:{width:1440,height:940}});
  context.setDefaultTimeout(20000);
  const errors=[],actions=[];
  context.on("page",tab=>tab.on("pageerror",err=>{errors.push(String(err));console.error(err)}));
  await context.route("**/*",route=>{
   const request=route.request();
   if(!request.url().startsWith(origin+"/")){errors.push("non-local");return route.abort()}
   if(request.method()==="POST"){
    const input=request.postDataJSON(),target=new URL(request.url()).pathname;
    actions.push([target,input.action]);
    if(input.data?.online||target==="/api"&&["production_update","production_scratch","review_guide","stop"].includes(input.action)){
      errors.push("unexpected "+input.action);return route.abort()
    }
   }
   return route.continue()
  });
  const main=await context.newPage();
  const fit=async page=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"horizontal overflow");
  const ready=(page,sel)=>page.waitForSelector("#view:not([aria-busy]) "+sel);
  await main.goto(url);await ready(main,"#pdNew");
  const before=await main.locator("#pdQueue [data-pd-open]").count();
  await main.click("#rvGuide summary");await main.locator("#rvSteps input").first().check();
  await main.click("#pdNew");await ready(main,"#pd-title");await main.fill("#pd-title","نوشتهٔ اصلی");
  const [page]=await Promise.all([context.waitForEvent("page"),main.click("#deskSwitch")]);
  await page.waitForLoadState();await ready(page,"#pdNew");
  assert(new URL(page.url()).pathname==="/practice/");
  assert(await page.isHidden("#stop"));assert(await page.isVisible(".rvBar"));
  assert.equal(await page.locator("#pdQueue [data-pd-open]").count(),0);
  assert.equal(await main.inputValue("#pd-title"),"نوشتهٔ اصلی");
  assert(!(await page.locator("#rvSteps input").first().isChecked()));
  const pick=async (id,term)=>{await page.click("#pick-"+id);const field=page.locator(".choiceSearch input");await field.fill(term);await field.press("Enter")};
  const go=async k=>{await page.click('.pdNav [data-pd-tab="'+k+'"]');await ready(page,"#pdContent")};
  await page.click("#pdNew");await ready(page,"#pd-title");await page.click("#pdGuide summary");
  const topic="تفاوت بلوف و نیمه‌بلوف با یک مثال روی فلاپ";
  await page.fill("#pd-topic",topic);
  await page.fill("#pdPoints","یک وضعیت فرضی داریم.\nهنوز یک کارت مانده.\nتصمیم را با وضعیت تازه بسنج.");
  await page.click("#pdBrief");await ready(page,"#pdBriefUse");await page.click("#pdBriefUse");
  assert.equal(await page.inputValue("#pd-title"),topic);
  assert.equal((await page.inputValue("#pd-titleB")).split("مثال").length,2);
  assert.match(await page.inputValue("#pd-script"),/وضعیت تازه/);
  await page.click("#pdSave");await ready(page,"#pdEdit");
  await go("board");await ready(page,"#pdSearch");
  await page.fill("#pdSearch","آوت");assert.equal(await page.locator("#pdQueue [data-pd-open]").count(),0);
  await page.fill("#pdSearch","نيمه بلوف");assert.equal(await page.locator("#pdQueue [data-pd-open]").count(),1);
  await page.click("#quickOpen");await page.click('[data-qf-mode="projects"]');await page.waitForSelector("#qfOpt0");
  await page.fill("#qfText","آوت");assert.equal(await page.locator("#qfItems [role=option]").count(),0);
  await page.keyboard.press("Escape");await go("ideas");await ready(page,"#pick-pdPick");
  await pick("pdRankBy","امتیاز فرصت");assert.equal(await page.inputValue("#pdRankBy"),"original");
  await pick("pdRankBy","اولویت تولید");await page.click(".pdRank summary");
  await pick('pdPick','off suited');
  await page.click('#pdCompose');await ready(page,'#pdPoints');
  assert.equal(await page.inputValue("#pd-topic"),"off suited");
  await page.fill("#pdPoints","یک گام.\nدو گام.\nسه گام.");
  await page.click("#pdBrief");await ready(page,"#pdBriefUse");await page.click("#pdBriefUse");
  assert.match(await page.inputValue("#pd-script"),/سه گام/);
  page.once("dialog",q=>q.accept());
  await go("ideas");await ready(page,"#pick-pdPick");
  await pick('pdPick','پوزیشن');
  await page.click('#pdReadNow');await ready(page,'#pdMainText[open] .pdRead:focus');
  const [reading]=await Promise.all([context.waitForEvent("page"),page.click("#pdReadLink")]);
  await reading.waitForLoadState();await ready(reading,"#pdMainText[open] .pdRead");
  assert.equal(await reading.inputValue("#pdPick"),"position");
  assert.equal(await page.innerText(".pdRead"),await reading.innerText(".pdRead"));
  assert.equal(new URL(reading.url()).pathname,"/practice/");
  await reading.setViewportSize({width:320,height:820});await fit(reading);
  await reading.reload();await ready(reading,"#pdMainText[open] .pdRead");
  const missing=new URL(reading.url());
  missing.hash="#production?owner=lab&read=gone";
  const missingTab=await context.newPage();await missingTab.goto(missing.href);await ready(missingTab,"#pdContent .pdEmpty[role=status]");
  assert.equal(await missingTab.locator("#pdMainText[open]").count(),0);
  await missingTab.close();await reading.close();
  assert((await page.innerText(".pdRead")).length>600);await fit(page);
  await page.setViewportSize({width:360,height:800});await fit(page);
  await page.setViewportSize({width:1440,height:940});
  // Queue a lesson
  await page.click("#pdOne");
  await ready(page,"#pdEdit");await page.click("#pdEdit");await ready(page,"#pd-script");
  assert((await page.inputValue("#pd-script")).length>600);
  await page.reload();await ready(page,"#pdNew");
  assert.equal(await page.locator("#pdQueue [data-pd-open]").count(),2);
  const [back]=await Promise.all([context.waitForEvent("page"),page.click("#deskSwitch")]);
  await back.waitForLoadState();await ready(back,"#pdNew");assert.equal(new URL(back.url()).pathname,"/");
  assert.equal(await back.locator("#pdQueue [data-pd-open]").count(),before);
  assert.equal(await main.inputValue("#pd-title"),"نوشتهٔ اصلی");
  assert(actions.some(([path,a])=>path==="/practice/api"&&a==="production_update"));
  assert.deepEqual(errors,[]);console.log("PASS integrated practice, main edits preserved, custom scripts, search, ranking, long narration, reload, mobile");
 }finally{if(browser)await browser.close();svc.kill()}
})().catch(err=>{console.error(err);process.exitCode=1});
