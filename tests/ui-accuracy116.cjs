// Forecast desk, no live calls. All mutations stay in an isolated test directory.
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
  await page.goto(url+"/#accuracy");await ready("#axSave");await fit();
  assert.match(await page.textContent(".axMeters"),/در انتظار نتیجه/);
  await click("axSave");await ready("#axSave");
  assert.match(await page.textContent(".axLedger"),/منتظر اتصال/);
  assert.match(await page.textContent("#axSave"),/اتصال ویدیو/);
  await click("axOpen");await ready("#tdAccuracy");await click("tdAccuracy");await ready("#axSave");
  await click("axSave");await ready(".tdProject");await click("tdReturnAccuracy");await ready("#axSave");
  await click("lang");await ready('#axSave:has-text("Link upload")');assert.match(await page.textContent("#axSave"),/Link upload/);
  await choose("axGoal","Reach");await ready("#axSave");
  assert.match(await page.textContent("#axSave"),/Record forecast/);
  assert.equal(await page.inputValue("#axGoal"),"views");
  await click("lang");await ready('#axSave:has-text("ثبت پیش‌بینی")');
  assert.equal(await page.inputValue("#axGoal"),"views");
  for(const width of [1440,1024,840,390,320]){
   await page.setViewportSize({width,height:890});await fit();
   await page.locator(".axRow").first().click();
   await page.locator(".axRules summary").click();await fit()
  }
  await tab("start");await page.click("#axKeyBox summary");await ready("#axKey");
  assert.equal(await page.getAttribute("#axKey","type"),"password");
  assert.equal(await page.inputValue("#axKey"),"");
  assert.equal(actions.filter(x=>x==="decision_update").length,1);assert.deepEqual(errors,[]);
  console.log("OK · 1.16 forecast, ledger, goals, plan, linking, key UI, RTL/LTR, responsive, offline");
 }catch(e){console.error(errors,actions.slice(-7),await page.textContent("#notice").catch(()=>""));throw e}
 finally{await browser.close();svc.kill()}
})().catch(err=>{svc.kill();console.error(err);process.exitCode=1});
