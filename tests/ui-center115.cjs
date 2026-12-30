// Data center, no live calls. All mutations stay in an isolated test directory.
const {chromium}=require("playwright"),assert=require("node:assert/strict");
const program=String.raw`
import sys
sys.path.insert(0,"tests")
from test_hub115 import DataCenter
from ultimate_channel_agent import app,base,rivals,server,connection,google
lab=DataCenter()
lab.setUp()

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
    if(input.data?.online && !["hub_sync","hub_tracking"].includes(input.action)){errors.push("unexpected search");return route.abort()}
   }
   return route.continue()
  });
  const click=id=>page.click("#"+id),ready=selector=>page.waitForSelector("#view:not([aria-busy]) "+selector);
  const fit=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"horizontal overflow");
  const tab=k=>page.click('[data-ic="'+k+'"]');
  const choose=async(id,term)=>{
    await click("pick-"+id);const field=page.locator(".choiceSearch input");await field.fill(term);await field.press("Enter")
  };
  await page.goto(url+"/#hub");await ready("#icRun");
  await choose("icLimit","بدون");await ready("#icRun");
  assert.equal(await page.inputValue("#icLimit"),"0");
  await click("icImages");await ready("#icRun");
  await choose("icLimit","۵");await ready("#icRun");
  await click("icRun");await ready(".icReport");
  await tab("needs");await ready(".icLine");await page.locator(".icLine summary").first().click();
  await page.locator(".icLine button").first().click();await ready(".icVideo[open]");
  await click("icAll");await page.fill("#icQuery","بلوف");assert.ok(await page.locator(".icVideo").count()>0);
  await page.locator(".icVideo summary").first().click();await page.locator("[data-source]").first().click();
  await ready("#tdSaveSource");await click("nav9");await ready("#icRun");
  await tab("track");await click("icWatch");await ready("#icWatch");assert.match(await page.textContent("#icWatch"),/توقف/);
  await click("icWatch");await ready("#icWatch");assert.match(await page.textContent("#icWatch"),/فعال/);
  await tab("checks");await choose("icGoal","بازدید");await ready("#icGoal + button, #pick-icGoal");
  await click("lang");await ready("#icRun");assert.match(await page.textContent("#icRun"),/Run enrichment|Up to date/);
  await choose("icScope","Other");await ready("#icRun");assert.equal(await page.inputValue("#icScope"),"reference");
  for(const width of [1440,1024,840,390,320]){
   await page.setViewportSize({width,height:890});
   for(const k of ["start","archive","needs","visual","trends","checks","track"]){await tab(k);await fit()}
  }
  assert.equal(actions.filter(x=>x==="hub_sync").length,1);assert.deepEqual(errors,[]);
  console.log("OK · 1.15 preview, isolated API enrichment, notes, archive, goals, tracking, RTL/LTR, responsive");
 }catch(e){console.error(errors,actions.slice(-7),await page.textContent("#notice").catch(()=>""));throw e}
 finally{await browser.close();svc.kill()}
})().catch(err=>{svc.kill();console.error(err);process.exitCode=1});
