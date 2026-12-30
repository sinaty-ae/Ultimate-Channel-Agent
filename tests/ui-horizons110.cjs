// Run the 30-channel fixture behind the real dashboard. All requests stay on loopback.
const {chromium}=require("playwright"),assert=require("node:assert/strict");
const program=String.raw`
import sys
sys.path.insert(0,"tests")
from test_discovery16 import Search16
from ultimate_channel_agent import app,base,rivals,server,connection,google
lab=Search16()
lab.setUp()
from ultimate_channel_agent import benchmark
app.HOME=base.HOME
app.seed()
connection.status=lambda p:dict(connected=True,interval=0,days=28,window="")
q=dict(fa="آموزش پوکر")
b=lab.call("radar_plan",**q,budget=1)
h=lab.call("radar_scout",**q,budget=1,step=b["selected"],plan_id=b["planId"],online=True)
benchmark.install(lab.p,{lab.ids[0]:True,lab.ids[1]:False},q,lab.clock)
def offline_reader(k,**kw):
    if k=="search":
        if kw["type"]=="channel":
            return [dict(id=dict(channelId=lab.ids[26]),snippet=dict(title="Window Tips",description="unrelated tech"))]
        if kw["order"]!="date":return []
    rows=lab.reader(k,**kw)
    if k=="channels":
        for r in rows:
            r["statistics"]["subscriberCount"]="25"
            if kw["part"]=="snippet":
                r["snippet"]["description"]="https://www.youtube.com/channel/"+lab.ids[28]
    if k=="videos":
        for r in rows:
            if r["snippet"]["channelId"]==lab.ids[15]:r["snippet"]["title"]="Poker lesson in English"
    return rows
rivals.get_reader=lambda p:(offline_reader,None)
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
    if(input.data?.online&&!(input.action==="radar_scout"&&input.data.read_links&&input.data.extend_links&&input.data.deep&&input.data.adaptive&&input.data.step.length===6)){errors.push("unexpected search");return route.abort()}
   }
   return route.continue()
  });
  const click=id=>page.click("#"+id),ready=selector=>page.waitForSelector("#rPanel:not([aria-busy]) "+selector);
  const fit=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"horizontal overflow");
  await page.goto(url+"/#radar");await ready("#rdTabscout");await click("rdTabscout");await ready("#spRun");

  await page.click('#spCap [data-value="6"]');await ready("#hzLinks");await fit();
  await page.click("#hzMore summary");assert.ok(await page.locator("#hzMore a").count()>0);
  assert.ok(await page.isChecked("#hzLinks"));assert.ok(await page.isChecked("#hzAdaptive"));
  assert.ok(await page.isChecked("#dhDeep"));await click("dhDeep");assert.ok(!await page.isChecked("#dhDeep"));await click("dhDeep");
  await click("hzLinks");assert.equal(await page.isChecked("#hzLinks"),false);await click("hzLinks");
  await click("spRun");await ready("#hzReceipt");await click("hzReceipt");await ready("#hzFind");
  const tab=k=>page.click('#iqTabs [data-value="'+k+'"]');
  await ready(".hzChanges");await ready(".hzLinks");
  assert.equal(await page.locator(".hzRejected").count(),2);
  await page.fill("#hzFind","Window");assert.equal(await page.locator(".hzRejected").count(),1);
  await page.fill("#hzFind","");await page.click('#hzFilter [data-value="late"]');
  assert.equal(await page.locator(".hzRejected").count(),1);
  await tab("channels");await page.click('#iqFilter [data-value="small"]');
  assert.equal(await page.locator(".iqResult").count(),10);
  for(const width of [1440,1024,840,390,320]){
   await page.setViewportSize({width,height:820});
   await tab("versions");await page.click("#hzCases summary");await fit();
   assert.equal(await page.locator(".hzCase.miss").count(),1);
   await tab("audit");await fit();await tab("keywords");await fit()
  }
  await click("lang");await page.waitForSelector("html[lang=en] #rdTabscout");await click("theme");
  await click("rdTabscout");await ready("#spRun");await click("iqReport");await ready(".iqHero");
  for(const k of ["audit","versions","channels","keywords","overview"]){await tab(k);await fit()}
  assert.equal(actions.filter(k=>k==="radar_scout").length,1);assert.deepEqual(errors,[]);
  assert.equal(await page.locator('svg path[d="undefined"]').count(),0);
  console.log("OK · 1.10 channel and recent searches, visible switches, fallback, exclusions, evidence, benchmark, FA/EN and mobile");
 }catch(e){console.error(errors,actions.slice(-7),await page.textContent("#notice").catch(()=>""));throw e}
 finally{await browser.close();svc.kill()}
})().catch(err=>{svc.kill();console.error(err);process.exitCode=1});
