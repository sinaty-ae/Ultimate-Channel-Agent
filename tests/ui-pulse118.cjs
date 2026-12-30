// Learning journal, no live calls. All mutations stay in an isolated test directory.
const {chromium}=require("playwright"),assert=require("node:assert/strict");
const program=String.raw`
import sys
sys.path.insert(0,"tests")
from test_pulse118 import Lifecycle as DataCenter
from ultimate_channel_agent import app,base,rivals,server,connection,google
lab=DataCenter()
lab.setUp()
lab.command("capture")
lab.upload()
lab.call("decision_update",op="note",video="x"*11,comments="میشه در مورد بلوف آموزش بدین؟\nلطفا درباره رنج ویدیو بساز",expected=0,channel_id=lab.cid)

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
  page.setDefaultTimeout(25000);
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
  const tab=k=>page.click('[data-ic="'+k+'"]');
  const choose=async(id,term)=>{
    await click("pick-"+id);const field=page.locator(".choiceSearch input");await field.fill(term);await field.press("Enter")
  };

  await page.goto(url+"/#pulse");await ready("#pcSetup");await fit();
  assert.equal(await page.locator(".pcStat").count(),4);
  await click("pcRefresh");await ready("#pcRead");await click("pcClose");
  await click("pcSetup");await ready("#pcStart");await choose("pcZone","UTC");await page.check("#pcDaily");
  await click("pcSave");await ready("#pcLink0");await click("pcSetup");await ready("#pcStart");
  assert.equal(await page.inputValue("#pcZone"),"UTC");assert.ok(await page.isChecked("#pcDaily"));await click("pcClose");
  assert.ok(await page.inputValue("#pcPick0"));await click("pcLink0");await ready("#pcUndo0");
  assert.doesNotMatch(await page.innerText(".pcGauge"),/—/);
  await click("pcUndo0");await ready("#pcSkip0");assert.match(await page.innerText(".pcGauge"),/—/);
  await click("pcSkip0");await ready("#pcUndo0");await click("pcUndo0");await ready("#pcLink0");
  await page.locator(".pcDot").first().click();assert.ok((await page.innerText("#pcDetail")).includes("·"));
  await page.locator("[data-alerts=missing]").click();await page.locator("[data-ack]").first().click();
  await ready("#pcSetup");await page.locator("[data-alerts=read]").click();await ready(".pcAlert");
  await click("pcCapture");await ready("#pick-pcDate");assert.equal(await page.locator("#pcDate option").count(),2);
  await page.locator(".pcPick summary").first().click();await ready(".pcPick[open] p");
  await click("lang");await ready("#pcSetup:has-text('Schedule')");
  await choose("pcGoal","Reach");await ready("#pcCapture");await click("pcCapture");await ready("#pick-pcDate");
  assert.equal(await page.locator("#pcDate option").count(),1);
  for(const width of [1440,1200,950,840,390,320]){
   console.log(width);await page.setViewportSize({width,height:890});await fit();
   await click("pcSetup");await fit();await click("pcClose");await tab("track");await fit();await tab("pulse");await fit()
  }
  assert.equal(actions.filter(k=>k==="pulse_update").length,8);assert.deepEqual(errors,[]);
  console.log("OK · 1.18 settings, journal, matches, corrections, alerts, goal separation, FA/EN, offline");
 }catch(e){console.error(errors,actions.slice(-7),await page.textContent("#notice").catch(()=>""));throw e}
 finally{await browser.close();svc.kill()}
})().catch(err=>{svc.kill();console.error(err);process.exitCode=1});
