// Run the 30-channel fixture behind the real dashboard. All requests stay on loopback.
const {chromium}=require("playwright"),assert=require("node:assert/strict");
const program=String.raw`
import sys
sys.path.insert(0,"tests")
from test_discovery16 import Search16
from ultimate_channel_agent import app,base,rivals,server,connection,google
lab=Search16()
lab.setUp()
def offline_reader(k,**kw):
    if k=="search" and sum(key=="search" for key,_ in lab.calls)>=6:
        raise google.GoogleError(403,"limit","quotaExceeded")
    return lab.reader(k,**kw)
rivals.get_reader=lambda p:(offline_reader,None)
app.HOME=base.HOME
app.seed()
connection.status=lambda p:dict(connected=True,interval=0,days=28,window="")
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
  page.setDefaultTimeout(11000);
  page.on("pageerror",err=>errors.push(String(err)));
  await page.route("**/*",route=>{
   const request=route.request();
   if(!request.url().startsWith(url+"/")){errors.push("non-local");return route.abort()}
   if(request.method()==="POST"){
    const input=request.postDataJSON();
    actions.push(input.action);
    if(input.data?.online&&!["radar_next","radar_scout"].includes(input.action)){errors.push("unexpected search");return route.abort()}
   }
   return route.continue()
  });
  const click=id=>page.click("#"+id),ready=selector=>page.waitForSelector("#rPanel:not([aria-busy]) "+selector);
  const fit=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"horizontal overflow");
  await page.goto(url+"/#radar");await ready("#rdTabscout");await click("rdTabscout");
  await ready("#spFa");await page.click('#spScope [data-value="fa"]');
  await page.fill("#spFa","آموزش پوکر تگزاس هولدم");
  assert.equal(await page.locator("#spRun").count(),0);
  await click("spBuild");await ready("#spRun");await fit();
  assert.equal(await page.isVisible("#spEn"),false);
  // Reproduce choosing 6 and prove that the primary action is next to it without scrolling.
  for(const [width,height] of [[1440,900],[1024,768],[820,820],[390,760],[320,670]]){
   await page.setViewportSize({width,height});await click("rdTabscout");await ready("#spRun");
   await page.click('#spCap [data-value="6"]');await ready("#spRun");
   assert.match(await page.textContent("#spRun"),/۶/);
   assert.equal(await page.locator("#spRun").count(),1);
   await page.waitForFunction(()=>{
    const cap=document.querySelector("#spCap").getBoundingClientRect();
    const run=document.querySelector("#spRun").getBoundingClientRect();
    const center=document.elementFromPoint(run.x+run.width/2,run.y+run.height/2);
    return cap.top>=-1&&run.top>=-1&&run.bottom<=innerHeight&&center?.closest("#spRun")&&
      (Math.abs(cap.y-run.y)<12?Math.min(Math.abs(cap.left-run.right),Math.abs(cap.right-run.left))<50:Math.abs(run.top-cap.bottom)<20);
   });
   await click("spReview");await fit();
   await page.waitForFunction(()=>document.querySelector("#spCart").getBoundingClientRect().top>=document.querySelector(".spLaunch").getBoundingClientRect().bottom-1);
   await page.evaluate(()=>document.querySelector(".spPicker").scrollIntoView({block:"start",behavior:"instant"}));
   assert.ok(await page.evaluate(()=>{const r=document.querySelector("#spRun").getBoundingClientRect();return !!document.elementFromPoint(r.x+10,r.y+10)?.closest("#spRun")}));
  }
  await click("spDrop0");assert.match(await page.textContent("#spRun"),/۵/);
  assert.ok(!actions.includes("radar_scout"));
  await page.setViewportSize({width:1380,height:940});
  await page.click('#spCap [data-value="1"]');await ready("#spRun");
  assert.equal(await page.locator("#spCart>div").count(),1);
  await page.click('#spCap [data-value="3"]');await ready("#spRun");
  assert.equal(await page.locator("#spCart>div").count(),3);
  await click("spClear");assert.ok(await page.isDisabled("#spRun"));
  await page.click('#spFilter [data-value="finglish"]');await page.fill("#spFind","poker");
  await page.locator(".spOption").first().click();assert.equal(await page.locator("#spCart>div").count(),1);
  await click("spDrop0");assert.ok(await page.isDisabled("#spRun"));
  await click("spAuto");await page.fill("#spFind","");await page.click('#spFilter [data-value="all"]');
  await click("spMore");assert.ok(await page.locator(".spOption").count()>7);
  assert.ok(!actions.includes("radar_scout"));
  for(const width of [1024,840,390,320,1350]){
   await page.setViewportSize({width,height:820});await fit()
  }
  assert.equal(await page.locator("#rdDays").count(),0);
  await page.setViewportSize({width:360,height:800});
  await click("spToPicks");const change=page.locator('.spOption[data-change="true"]').first();
  const id=await change.getAttribute("id");
  await change.click();await ready("#spSwap");await fit();await page.keyboard.press("Escape");
  assert.equal(await page.locator("#spSwap").count(),0);
  await change.click();await click("spSwitch1");
  assert.equal(await page.getAttribute("#"+id,"aria-pressed"),"true");
  await click("spToCart");await click("spAuto");await fit();
  assert.equal(await page.locator('svg path[d="undefined"]').count(),0);
  await click("spRun");await ready("#dxNext0");await fit();
  await page.click(".rdReceipt .spTrail>summary");await ready(".rdReceipt .spTrail details");
  assert.equal(await page.locator(".rdReceipt .spTrail details").count(),3);
  await page.click("#rdDetail .spTrail>summary");await ready("#rdDetail .spTrail a");await fit();
  await page.reload();await ready("#rdTabscout");await click("rdTabscout");await ready("#dxNext0");
  await click("dxNext0");await ready("#spNext");await fit();
  await page.reload();await ready("#rdTabscout");await click("rdTabscout");await ready("#spContinue");
  await click("spContinue");await ready("#spFresh");await ready("#spRun");
  assert.equal(await page.locator(".spSteps .done").count(),1);
  await click("spRun");await ready("#spNext");await ready(".spKnown");
  await click("rdTabscout");await ready("#spHistory0");await fit();
  await click("spHistory0");await ready("#spLog0 .spTrail");await ready("#spResume0");
  await click("spResume0");await ready("#spFresh");await ready("#spRun");
  assert.equal(await page.locator(".spSteps .done").count(),2);
  await click("lang");await page.waitForSelector("html[lang=en] #rdTabscout");await click("theme");
  await click("rdTabscout");await ready("#spRun");
  for(const width of [1024,840,390,320]){await page.setViewportSize({width,height:820});await fit()}
  await click("spRun");await ready("#rdProblem");await ready("#spRun");
  await page.waitForFunction(()=>document.querySelector("#spRun")?.disabled);
  assert.equal(await page.locator(".spLimit progress").getAttribute("value"),"7");
  assert.ok((await page.textContent("#rdProblem")).length>0);
  assert.equal(await page.locator(".spStat").count(),2);await fit();
  assert.equal(actions.filter(k=>k==="radar_next").length,1);
  assert.equal(actions.filter(k=>k==="radar_scout").length,3);
  assert.deepEqual(errors,[]);
  console.log("OK · 1.8 preview, search, filters, cap, paths, queue, resume after reload, two stages, quota failure, yield, history, FA/EN, mobile");
 }catch(e){console.error(errors,actions.slice(-7),await page.textContent("#notice").catch(()=>""));throw e}
 finally{await browser.close();svc.kill()}
})().catch(err=>{svc.kill();console.error(err);process.exitCode=1});
