// Exercise screening, a full ledger and an explicit ID lookup with offline fixtures. All requests stay on loopback.
const {chromium}=require("playwright"),assert=require("node:assert/strict");
const program=String.raw`
import sys
sys.path.insert(0,"tests")
from test_discovery16 import Search16
from ultimate_channel_agent import app,base,rivals,server,connection,google
lab=Search16()
lab.setUp()
from ultimate_channel_agent import pathways
app.HOME=base.HOME
app.seed()
connection.status=lambda p:dict(connected=True,interval=0,days=28,window="")
def filtered(endpoint,**kw):
    assert endpoint=="search"
    return [dict(id=dict(videoId='abcdefghijk'),snippet=dict(title="دنیای آشپزی",channelTitle="amirpoker 78",channelId=lab.ids[27]))]
rivals.get_reader=lambda p:(filtered,None)
b=lab.call("radar_plan",fa="آموزش پوکر",budget=1)
step=next(x for x in b["steps"] if x["mode"]=="relevance")
h=lab.call("radar_scout",fa="آموزش پوکر",budget=1,step=[step["id"]],plan_id=b["planId"],online=True)
assert len(h["health"]["leads"])==1
rivals.get_reader=lambda p:(lab.reader,None)
base.save(pathways.ledger_path(lab.p),[dict(id=str(i),at=lab.clock) for i in range(24)])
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
    if(input.data?.online&&input.action!=="radar_recheck"){errors.push("unexpected search");return route.abort()}
   }
   return route.continue()
  });
  const click=id=>page.click("#"+id),ready=selector=>page.waitForSelector("#rPanel:not([aria-busy]) "+selector);
  const fit=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"horizontal overflow");
  await page.goto(url+"/#radar");await ready("#rdTabscout");await click("rdTabscout");await ready("#spRun");
  assert.ok(await page.isDisabled("#spRun"));await ready("#dhTimes");
  await click("spHealth");await ready("#dhCheck0");await fit();
  assert.match(await page.textContent(".dhLead"),/amirpoker 78/);
  assert.equal(await page.locator(".dhRoute.weak").count(),1);
  await page.click('#dhFilter [data-value="changed"]');assert.equal(await page.locator(".dhRoute").count(),0);
  await page.click('#dhFilter [data-value="low"]');assert.equal(await page.locator(".dhRoute").count(),1);
  for(const width of [1380,1024,840,390,320]){await page.setViewportSize({width,height:820});await fit()}
  await click("dhAudit");await ready("#hzFind");await fit();await click("iqBack");await ready("#spRun");
  await click("spReview");await ready("#dhCheck0");await click("dhCheck0");await ready(".dhLead .rdPill");
  assert.equal(await page.locator("#dhCheck0").count(),0);await fit();
  await click("dhRefresh");await ready(".dhLead .rdPill");await fit();
  await click("lang");await page.waitForSelector("html[lang=en] #rdTabscout");await click("theme");
  await click("rdTabscout");await ready("#spRun");await click("spHealth");await ready(".dhBudget");await fit();
  assert.equal(await page.locator('svg path[d="undefined"]').count(),0);
  assert.equal(actions.filter(k=>k==="radar_recheck").length,1);
  assert.ok(!actions.includes("radar_scout"));assert.deepEqual(errors,[]);
  console.log("OK · 1.11 health, full budget, audit, post-screen filters, one explicit offline ID lookup, FA/EN and mobile");
 }catch(e){console.error(errors,actions.slice(-7),await page.textContent("#notice").catch(()=>""));throw e}
 finally{await browser.close();svc.kill()}
})().catch(err=>{svc.kill();console.error(err);process.exitCode=1});
