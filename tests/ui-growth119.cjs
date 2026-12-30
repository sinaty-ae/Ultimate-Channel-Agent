// Growth desk, no live calls. All mutations stay in an isolated test directory.
const {chromium}=require("playwright"),assert=require("node:assert/strict");
const program=String.raw`
import sys
sys.path.insert(0,"tests")
from test_pulse118 import Lifecycle as DataCenter
from test_growth119 import period
from ultimate_channel_agent import app,base,rivals,server,connection,google
lab=DataCenter()
lab.setUp()
w=period(lab.p)
w.pop("channel_stats")
base.save(base.profile_dir("lab")/"windows"/"0.json",w)
app.HOME=base.HOME
app.seed()
connection.status=lambda p:dict(connected=True,interval=0,days=28,window="")
from ultimate_channel_agent import thumbnails
google.request=lambda *args,**kw:lab.fail("Unexpected network access")

thumbnails.download=lambda v:None
thumbnails.avatar=lambda url:None
with server.build(0) as srv:
    print("http://"+srv.local,flush=True)
    srv.serve_forever()
lab.doCleanups()
`;
const svc=require("node:child_process").spawn("python",["-B","-c",program],{windowsHide:true,stdio:["ignore","pipe","inherit"]});
(async()=>{
 const url=await new Promise((ok,fail)=>{svc.stdout.on("data",d=>ok(d.toString().trim()));svc.on("exit",()=>fail(Error("end")))});
 const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,headless:true});
 const page=await browser.newPage({viewport:{width:1380,height:940}});
 const errors=[],actions=[];
 try{
  page.setDefaultTimeout(20000);
  page.on("pageerror",err=>errors.push(String(err)));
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
  const tab=k=>page.click('#grTabs [data-go="'+k+'"]');
  const choose=async(id,term)=>{
    await click("pick-"+id);const field=page.locator(".choiceSearch input");await field.fill(term);await field.press("Enter")
  };

  await page.goto(url+"/#growth");await ready("#grChart");await fit();
  await page.locator(".grPick").first().click();await ready("#grAccept");await click("grAccept");
  await ready("#grTrialForm");await page.locator("#grTrialForm summary").click();
  await page.fill("#grTarget","10");await page.fill("#grHypothesis","new ending");
  await page.check("#grApplied");await click("grTest");await ready("[data-cancel]");
  page.once("dialog",x=>x.accept());await page.click("[data-cancel]");await ready("#grDone");
  await click("grDone");await page.fill("#grNote","ok");await click("grSaveNote");await ready("#grReset");
  await ready("#grFocus:has-text('ok')");await click("grReset");await ready("#grAccept");
  await click("grLater");await click("grDelay");await ready("#grReset");await click("grReset");await ready("#grAccept");
  await click("grReject");await ready("#grReset");await click("grReset");await ready("#grAccept");
  await tab("plan");await ready("#grGoalSave");await page.fill("#grGoalValue","۸۰۰");await click("grGoalSave");
  await page.waitForFunction(()=>document.querySelector("#grGoalValue")?.value==="800");
  await click("grExport");await ready("#grRead");await click("grRead");await page.waitForSelector("#result pre");
  await tab("videos");await ready("#grList");await page.fill("#grSearch","داستان");assert.equal(await page.locator(".grVideo").count(),1);
  await click("lang");await ready("#grChart");
  for(const width of [1440,1024,840,390,320]){
   await page.setViewportSize({width,height:900});
   for (const section of ["day","videos","tasks","plan","worker"]){await tab(section);await fit()}
  }
  assert.deepEqual(errors,[]);console.log("OK · 1.19 experiment, cancellation, notes, defer, dismiss, reset, goals, export, search, RTL/LTR, responsive, offline");
 }catch(e){console.error(errors,actions.slice(-6),await page.evaluate(()=>[document.querySelector("#notice")?.textContent,document.querySelector("#grFocus")?.innerText,document.querySelector("#grGoalValue")?.value,document.querySelector("#view")?.innerText.slice(0,200)]));throw e}
 finally{await browser.close();svc.kill()}
})().catch(err=>{svc.kill();console.error(err);process.exitCode=1});
