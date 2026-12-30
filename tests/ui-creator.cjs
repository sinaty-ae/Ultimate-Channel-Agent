const {chromium}=require("playwright"),assert=require("node:assert/strict");
const setup=String.raw`import sys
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

`;
const serve=String.raw`with server.build(0) as srv:
 print("http://"+srv.local,flush=True)
 srv.serve_forever()`;

async function check(role,scenario,actionsToRun){
const program=setup+scenario+serve;
const svc=require("node:child_process").spawn("python",["-B","-c",program],{windowsHide:true,stdio:["ignore","pipe","inherit"]});

 const url=await new Promise((ok,fail)=>{svc.stdout.on("data",d=>ok(d.toString().trim()));svc.on("exit",()=>fail(Error("end")))});
 const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:1080}});
 const errors=[],actions=[];
 let unlock,started;
 const going=new Promise(ok=>started=ok),held=new Promise(ok=>unlock=ok);
 try{
  page.setDefaultTimeout(15500);
  page.on("pageerror",err=>{errors.push(String(err));console.error(err)});
  await page.route("**/*",async route=>{
   const request=route.request();
   if(!request.url().startsWith(url+"/")){errors.push("non-local");return route.abort()}
   if(request.method()==="POST"){
    const input=request.postDataJSON();
    actions.push(input.action);
    if(role==="early editor"&&input.action==="production_ideas"){started();await held}if(input.action==="appearance")return route.fulfill({json:true});
    if(input.data?.online){errors.push("unexpected search");return route.abort()}
   }
   return route.continue()
  });
  const click=id=>page.click("#"+id),ready=selector=>page.waitForSelector("#view:not([aria-busy]) "+selector);
  const fit=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"horizontal overflow");
  const tab=async k=>{await page.click('.pdNav [data-pd-tab="'+k+'"]');await ready("#pdContent")};
  await page.goto(url+"/#production");await actionsToRun({page,ready,click,tab,actions,fit,going,unlock});
assert.deepEqual(errors,[]);console.log("OK · offline "+role);
 }catch(e){console.error(errors,actions.slice(-7),await page.evaluate(()=>[document.querySelector("#notice")?.textContent,document.querySelector("#view")?.innerText.slice(0,480),innerWidth,document.documentElement.scrollWidth]));throw e}
 finally{await browser.close();svc.kill()}
}
(async()=>{
await check("first channel attachment",String.raw`old=dict(p,channel_id="")
for i,title in enumerate(["تنظیم نور و دوربین در خانه","گرفتن عکس در غروب"]):
 result=production.run(old,"production_update",dict(channel_id="",expected=i,op="new",fields=dict(title=title,format="short")))
production.run(old,"production_update",dict(channel_id="",expected=2,op="backup"))
production.run(old,"production_scratch",dict(channel_id="",revision=0,expected=2,op="save",fields=dict(title="بررسی زاویهٔ نور",format="long")))
`,async({page,ready,click,tab,actions,fit})=>{
await ready("#pdBindLocal");
await page.setViewportSize({width:320,height:820});await fit();
page.once("dialog",q=>q.dismiss());await click("pdBindLocal");assert(!actions.includes("production_bind"));
page.on("dialog",q=>q.accept());await click("pdBindLocal");await ready("#pdNew");await ready("#pdOutput bdi");await ready("#pdBindLocal");await fit();
await click("pdBindLocal");await ready(".pdScratchRow");assert.equal(await page.locator("#pdQueue [data-pd-open]").count(),2);await fit();
await tab("copies");await ready("#pdPreviewCopy");await click("pdPreviewCopy");await ready("#pdRecover");
assert.match(await page.locator("#pdDiff").innerText(),/بدون شناسه|predates/);
await page.reload();await ready(".pdScratchRow");await fit();
});
await check("unconnected creator",String.raw`# Standalone profile in a new disposable temp root
import tempfile
from pathlib import Path
cold=tempfile.TemporaryDirectory()
base.HOME=app.HOME=Path(cold.name)
p=base.set_profile("lab",dict(name="کارگاه عکاسی",topics=["زاویه دید","عکاسی"],lang="fa"),create=True)
connection.status=lambda p:dict(connected=False,interval=0,days=28,window="")
`,async({page,ready,click,tab,actions,fit})=>{
await ready("#pdNew");
await click("pdBeginGuide");await ready("#pick-pdPreset");
const pick=async (id,term)=>{await click("pick-"+id);const field=page.locator(".choiceSearch input");await field.fill(term);await field.press("Enter");};
await pick("pdPreset","زاویه دید");assert((await page.inputValue("#pd-topic")).includes("زاویه دید"));
await pick("pdStoryMode","مقایسه");await page.fill("#pd-notes","یادداشت قبلی");await click("pdBrief");await ready("#pdBriefUse");
await page.fill("#pd-title","عنوان خودم");await click("pdBriefUse");
assert.equal(await page.inputValue("#pd-title"),"عنوان خودم");assert.equal(await page.inputValue("#pd-notes"),"یادداشت قبلی");assert((await page.inputValue("#pd-hook")).includes("زاویه دید"));assert.equal(await page.inputValue("#pd-script"),"");
await page.click("#pdGuide summary");await pick("pd-format","پست");await click("pdBrief");await ready("#pdBriefUse");
await page.setViewportSize({width:320,height:780});await fit();await page.fill("#pd-topic","بررسی نور");assert.equal(await page.locator("#pdBriefUse").count(),0);
assert(!actions.includes("production_update"));
});
await check("early editor",String.raw`from ultimate_channel_agent import rivals
from test_radar import fixture
import time
rivals.save(p,fixture(p,int(time.time())))
`,async({page,ready,click,tab,actions,fit,going,unlock})=>{
await ready("#pdNew");
assert(actions.includes('production_ideas')||await Promise.race([going.then(()=>true),page.waitForTimeout(5000).then(()=>false)]));await ready("#pdFeatured .pdLoading");await click("pdNew");await ready("#pd-title");
await page.fill("#pd-title","شروع قبل از آماده شدن پیشنهادها");await page.fill("#pd-script","یک نوشتهٔ ناتمام");
await page.locator("#pd-script").focus();unlock();await page.waitForSelector("#pdHandTools",{state:"attached"});
assert.equal(await page.inputValue("#pd-script"),"یک نوشتهٔ ناتمام");assert(await page.locator("#pd-script").evaluate(el=>el===document.activeElement));
assert.equal(actions.filter(k=>k==="production_ideas").length,1);page.on("dialog",x=>x.accept());await click("pdBack");await ready(".pdIdea");
await tab("ideas");await ready("#pick-pdPick");
assert.equal(actions.filter(k=>k==="production_ideas").length,1);await fit();
});
})().catch(err=>{console.error(err);process.exitCode=1});
