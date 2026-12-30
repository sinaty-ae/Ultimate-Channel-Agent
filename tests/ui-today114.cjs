// Daily production decisions. All writes target an isolated local fixture.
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
  page.setDefaultTimeout(17000);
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
  const tab=k=>page.click('[data-section="'+k+'"]');
  const choose=async(id,term)=>{
    await click("pick-"+id);const field=page.locator(".choiceSearch input");await field.fill(term);await field.press("Enter")
  };
  await page.goto(url+"/#today");await ready(".tdHero");await fit();
  await page.click('[data-goal="watch"]');await ready("#tdDefault");await click("tdDefault");await ready(".tdHero");
  await tab("sources");await ready("#tdSaveSource");await choose("tdSide","رقبا");await ready("#pick-tdFormat");
  await choose("tdFormat","بلند");await page.fill("#tdSeconds","330");
  await page.fill("#tdComments","چرا باید بلوف بزنم؟\nPlease make a lesson on pot odds\nhttps://example.test");
  await page.fill("#tdSub","آموزش مقدماتی پوکر\nبلوف در پوکر\nفلاش دراو");
  await click("tdSaveSource");await ready("#tdSaveSource");
  assert.equal(await page.inputValue("#tdFormat"),"long");
  await tab("needs");await ready(".tdRequest");assert.equal(await page.locator("blockquote").count(),2);
  await page.locator("[data-ask]").first().click();await ready(".tdHero");
  await click("tdPlan");await page.fill("#tdStart","2027-01-03");await click("tdConfirm");await ready(".tdProject");
  await choose("tdLink0","بلوف");
  await page.click("[data-link]");await ready(".tdProject");
  assert.notEqual(await page.inputValue("#tdLink0"),"none");
  await click("nav4");await page.waitForSelector(".tdCalendar");
  assert.ok(await page.locator("#view h1").evaluate(h=>h.getBoundingClientRect().top<document.querySelector(".tdCalendar").getBoundingClientRect().top));
  assert.equal(await page.locator(".tdCalendar li").count(),5);
  assert.match(await page.textContent(".tdCalendar"),/2027-01-07/);
  await click("tdManage");await ready(".tdProject");
  await page.reload();await ready(".tdHero");
  assert.equal(await page.getAttribute('[data-goal="watch"]','aria-pressed'),"true");
  await click("theme");await ready(".tdHero");
  for (const width of [1440,1024,840,390,320]){
   await page.setViewportSize({width,height:830});
   for (const k of ["needs","track","sources","picks"]){
    await tab(k);if(k==="sources")await ready("#tdSaveSource");await fit()
   }
  }
  await page.setViewportSize({width:390,height:844});await ready(".tdPickFilters summary");
  for(const id of ["tdStudio","tdProduce"]){
   assert.ok(await page.locator("#"+id).evaluate(el=>{
    window.scrollTo(0,0);
    const r=el.getBoundingClientRect();
    return [r.top+2,r.bottom-2].every(y=>el.contains(document.elementFromPoint((r.left+r.right)/2,y)))
   }),id+" available above the mobile bar")
  }
  await page.click(".tdPickFilters summary");await ready("#pick-tdScope");await ready("[data-goal=watch]");
  await page.setViewportSize({width:1366,height:768});await ready(".tdTop #pick-tdScope");
  assert.equal(await page.locator("#tdScope").count(),1);
  await page.setViewportSize({width:320,height:830});
  await click("lang");await page.waitForSelector('html[dir="ltr"] .tdHero');await fit();
  await tab("track");await fit();await page.click(".tdProject summary");await fit();
  await page.click("[data-unplan]");await ready(".tdProject");
  page.once("dialog",d=>d.accept());await page.click("[data-remove]");await ready(".tdEmpty");
  await tab("picks");await click("tdStudio");await page.waitForSelector("#topic");assert.ok(await page.inputValue("#title"));
  assert.equal(await page.locator('svg path[d="undefined"]').count(),0);
  assert.deepEqual(errors,[]);
  console.log("OK · 1.14 goals, editorial review, local evidence, comments, calendar, links, reload, unplan, studio, desktop/mobile, FA/EN, offline");
 }catch(e){console.error(errors,actions.slice(-7),await page.textContent("#notice").catch(()=>""));throw e}
 finally{await browser.close();svc.kill()}
})().catch(err=>{svc.kill();console.error(err);process.exitCode=1});
