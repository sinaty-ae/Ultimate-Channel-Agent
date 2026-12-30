// Peer files, feedback, observation and test lab on a temporary fixture. All requests stay on loopback.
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
from ultimate_channel_agent import peer_lab, thumbnails
b=lab.call("radar_plan",fa="آموزش پوکر",budget=1)
step=next(x for x in b["steps"] if x["mode"]=="relevance")
h=lab.call("radar_scout",fa="آموزش پوکر",budget=1,step=[step["id"]],plan_id=b["planId"],online=True)
peer_lab.create(lab.p,{cid:True for cid in lab.ids[:8]},b["queries"],lab.clock)
lab.clock+=86400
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
  page.setDefaultTimeout(11000);
  page.on("pageerror",err=>errors.push(String(err)));
  await page.route("**/*",route=>{
   const request=route.request();
   if(!request.url().startsWith(url+"/")){errors.push("non-local");return route.abort()}
   if(request.method()==="POST"){
    const input=request.postDataJSON();
    actions.push(input.action);
    if(input.data?.online&&!["radar_observe","radar_images"].includes(input.action)){errors.push("unexpected search");return route.abort()}
   }
   return route.continue()
  });
  const click=id=>page.click("#"+id),ready=selector=>page.waitForSelector("#rPanel:not([aria-busy]) "+selector);
  const fit=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"horizontal overflow");
  const tab=k=>page.click('#ixTabs [data-value="'+k+'"]');
  const choose=async(id,term)=>{
    await click("pick-"+id);const field=page.locator(".choiceSearch input");await field.fill(term);await field.press("Enter")
  };
  await page.goto(url+"/#profiles");await ready(".ixHero");
  await page.fill("#ixFind","UC0000000000000000000001");assert.equal(await page.locator(".ixRow").count(),1);
  await click("ixEdit");await choose("ixDecision","کنارگذاشته");await click("ixSave");await ready(".ixHero");
  await click("ixEdit");await click("ixUndo");await ready(".ixHero");
  await tab("compare");await click("ixObserve");await ready(".ixMatrix");
  await tab("history");await ready(".ixTimeline");assert.match(await page.textContent(".ixTimeline"),/تصمیم شما/);
  await tab("videos");await click("ixMedia");await ready(".ixClip");
  await click("ixLab");await ready("#ixCases");assert.equal(await page.locator(".ixCase").count(),8);
  await page.click('#ixScope [data-value="bad"]');assert.equal(await page.locator(".ixCase").count(),0);
  await click("ixLab");await ready(".ixHero");await click("theme");
  for (const width of [1440,1024,840,390,320]){
   await page.setViewportSize({width,height:830});
   for (const k of ["history","videos","compare","summary"]){await tab(k);await fit()}
   await click('ixLab');await ready('#ixCases');await fit();await click('ixLab');await ready('.ixHero')
  }
  await click("lang");await page.waitForSelector("html[lang=en] #rdTabintel");
  await click("rdTabintel");await ready(".ixHero");await fit();
  for(const k of ["compare","videos","history","summary"]){await tab(k);await fit()}
  await click("ixScout");await ready("#ixForecast");await page.click("#ixForecast summary");await fit();
  assert.equal(await page.locator('svg path[d="undefined"]').count(),0);
  assert.equal(actions.filter(k=>k==="radar_observe").length,1);
  assert.equal(actions.filter(k=>k==="radar_images").length,1);
  assert.ok(!actions.includes("radar_scout"));assert.deepEqual(errors,[]);
  console.log("OK · 1.12 profiles, history, feedback undo, ID recheck, media, lab, draft, mobile, FA/EN, offline");
 }catch(e){console.error(errors,actions.slice(-7),await page.textContent("#notice").catch(()=>""));throw e}
 finally{await browser.close();svc.kill()}
})().catch(err=>{svc.kill();console.error(err);process.exitCode=1});
