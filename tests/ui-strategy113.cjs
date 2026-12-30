// Local content strategy. Synthetic discovery data only.
const {chromium}=require("playwright"),assert=require("node:assert/strict");
const program=String.raw`
import sys
sys.path.insert(0,"tests")
from test_discovery16 import Search16
from ultimate_channel_agent import app,base,rivals,server,connection,google
lab=Search16()
lab.setUp()

app.HOME=base.HOME
app.seed()
connection.status=lambda p:dict(connected=True,interval=0,days=28,window="")
from ultimate_channel_agent import thumbnails
b=lab.call("radar_plan",fa="آموزش پوکر",budget=1)
step=next(x for x in b["steps"] if x["mode"]=="relevance")
h=lab.call("radar_scout",fa="آموزش پوکر",budget=1,step=[step["id"]],plan_id=b["planId"],online=True)
google.request=lambda *args,**kw:lab.fail("Unexpected network access")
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
    if(input.data?.online){errors.push("unexpected search");return route.abort()}
   }
   return route.continue()
  });
  const click=id=>page.click("#"+id),ready=selector=>page.waitForSelector("#rPanel:not([aria-busy]) "+selector);
  const fit=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"horizontal overflow");
  const tab=k=>click("sxTab-"+k);
  const choose=async(id,term)=>{
    await click("pick-"+id);const field=page.locator(".choiceSearch input");await field.fill(term);await field.press("Enter")
  };
  await page.goto(url+"/#strategy");await ready(".sxHero");
  await fit();assert.ok(await page.locator(".sxChoice").count());
  await page.fill("#sxFind","absenttopic");await click("sxReset");await ready(".sxHero");
  await click("sxPlan");await click("sxWhy");await ready("#sxOutline");await ready("#sxBreakdown");
  assert.equal(await page.locator("#sxBreakdown>div").count(),6);
  await tab("videos");await ready(".sxClip");await page.fill("#sxVideoSearch","absenttopic");await ready(".sxEmpty");
  await page.fill("#sxVideoSearch","");await choose("sxShow","دادهٔ ناکافی");
  await tab("patterns");await ready("#sxVisual .sxEmpty");
  const signals=await page.evaluate(()=>[coverSignals([250,10,10,255]),coverSignals([0,0,0,255,255,255,255,255])]);
  assert.equal(signals[0].tone,"warm");assert.equal(signals[1].contrast,128);assert.equal(signals[1].saturation,0);
  await tab("ideas");await choose("sxScope","زبان دیگر");await ready("#sxBody");await fit();
  await choose("sxScope","رقبای مستقیم");await ready(".sxHero");await click("theme");
  for (const width of [1440,1024,840,390,320]){
   await page.setViewportSize({width,height:830});
   for (const k of ["patterns","videos","compare","ideas"]){await tab(k);await fit()}
  }
  await click("rdTabintel");await ready(".ixHero");await click("rdTabstrategy");await ready(".sxHero");
  await click("lang");await page.waitForSelector('html[dir="ltr"] .sxHero');await fit();
  assert.equal(await page.locator("html").getAttribute("dir"),"ltr");
  await tab("videos");await fit();await tab("patterns");await fit();await tab("ideas");
  const title=await page.textContent(".sxHero h2");
  await click("sxStudio");await page.waitForSelector("#topic");
  assert.equal(await page.inputValue("#title"),title);
  for(const key of ["topic","hook","notes","thumb"])assert.ok((await page.inputValue("#"+key)).length>0);
  await page.waitForTimeout(600);assert.ok(actions.includes("save_draft"));
  assert.equal(await page.locator('svg path[d="undefined"]').count(),0);
  assert.deepEqual(errors,[]);
  console.log("OK · 1.13 ranking, filters, source switch, cover signals, no media, desktop, mobile, FA/EN, studio, offline");
 }catch(e){console.error(errors,actions.slice(-7),await page.textContent("#notice").catch(()=>""));throw e}
 finally{await browser.close();svc.kill()}
})().catch(err=>{svc.kill();console.error(err);process.exitCode=1});
