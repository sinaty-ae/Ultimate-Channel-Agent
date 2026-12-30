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
b=lab.call("radar_plan",fa="آموزش پوکر",budget=3)
h=lab.call("radar_scout",fa="آموزش پوکر",budget=3,step=b["selected"],plan_id=b["planId"],online=True)
while h["queues"]:h=lab.advance(h)
z=lab.call("radar_plan",parent=h["expanded"]["run"],budget=3)
lab.call("radar_scout",parent=h["expanded"]["run"],budget=3,step=z["selected"],plan_id=z["planId"],online=True)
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
    if(input.data?.online){errors.push("unexpected search");return route.abort()}
   }
   return route.continue()
  });
  const click=id=>page.click("#"+id),ready=selector=>page.waitForSelector("#rPanel:not([aria-busy]) "+selector);
  const fit=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"horizontal overflow");
  await page.goto(url+"/#radar");await ready("#rdTabscout");await click("rdTabscout");await ready("#spRun");
  await ready(".iqLearn");await click("iqReport");await ready(".iqHero");
  assert.equal(await page.locator(".iqStage").count(),2);
  assert.match(await page.textContent(".iqMetrics"),/۲۰/);
  const tab=k=>page.click('#iqTabs [data-value="'+k+'"]');
  for(const width of [1380,1024,840,390,320]){
   await page.setViewportSize({width,height:820});
   for(const k of ["overview","versions","channels","keywords"]){await tab(k);await fit()}
  }
  assert.equal(await page.locator(".iqTerm").count(),6);
  await click("iqTerm0");await ready(".iqResult");assert.equal(await page.locator(".iqResult").count(),10);
  await page.fill("#iqFind","");assert.equal(await page.locator(".iqResult").count(),20);
  await page.fill("#iqFind","absent");assert.equal(await page.locator(".iqResult").count(),0);
  await page.fill("#iqFind","");await page.click('#iqFilter [data-value="direct"]');
  await click("iqOpen0");await ready("#rdDetail .iqPulse");await fit();
  await click("iqReceipt");await ready(".iqHero");await click("iqBack");await ready("#spRun");
  await click("lang");await page.waitForSelector("html[lang=en] #rdTabscout");await click("theme");
  await click("rdTabscout");await ready("#spRun");await click("iqReport");await ready(".iqHero");
  for(const k of ["versions","channels","keywords","overview"]){await tab(k);await fit()}
  await click("iqStage0");await ready(".dxCompare");await fit();
  assert.ok(!actions.includes("radar_scout"));assert.deepEqual(errors,[]);
  console.log("OK · 1.9 quality, two-stage totals, exact source drill-down, versions, local only, FA/EN and mobile");
 }catch(e){console.error(errors,actions.slice(-7),await page.textContent("#notice").catch(()=>""));throw e}
 finally{await browser.close();svc.kill()}
})().catch(err=>{svc.kill();console.error(err);process.exitCode=1});
