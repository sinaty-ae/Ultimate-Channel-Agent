// Independent browser contexts with a shared synthetic board. Offline only.
const {chromium}=require("playwright"),assert=require("node:assert/strict");
const program=String.raw`import sys
sys.path.insert(0,"tests")
import test_production as fixtures
from ultimate_channel_agent import app,base,google,production,server,connection,thumbnails
lab=fixtures.Work()
lab.setUp()
p=lab.p
assert p["slug"]=="lab"
app.HOME=base.HOME
app.seed()
connection.status=lambda p:dict(connected=True,interval=0,days=28,window="")
def deny(*a,**kw):raise AssertionError("offline")
google.request=deny
thumbnails.download=lambda v:None
thumbnails.avatar=lambda url:None

with server.build(0) as srv:
 print("http://"+srv.local,flush=True)
 srv.serve_forever()`;
const svc=require("node:child_process").spawn("python",["-B","-c",program],{windowsHide:true,stdio:["ignore","pipe","inherit"]});
(async()=>{
 const url=await new Promise((ok,fail)=>{svc.stdout.on("data",d=>ok(d.toString().trim()));svc.on("exit",()=>fail(Error("end")))});
 const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:1080}});
 const errors=[],actions=[];
 try{
  page.setDefaultTimeout(15500);
  page.on("pageerror",err=>{errors.push(String(err));console.error(err)});
  await page.route("**/*",route=>{
   const request=route.request();
   if(!request.url().startsWith(url+"/")){errors.push("non-local");return route.abort()}
   if(request.method()==="POST"){
    const input=request.postDataJSON();
    actions.push(input.action);if(input.action==="appearance")return route.fulfill({json:true});
    if(input.data?.online){errors.push("unexpected search");return route.abort()}
   }
   return route.continue()
  });
  const click=id=>page.click("#"+id),ready=selector=>page.waitForSelector("#view:not([aria-busy]) "+selector);
  const fit=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"horizontal overflow");
  await page.goto(url+"/#production");await ready("#pdNew");
 const other=await browser.newPage();
 other.on("pageerror",err=>errors.push(String(err)));
 await other.route("**/*",route=>{
  const req=route.request();
  if(!req.url().startsWith(url+"/")||req.method()==="POST"&&req.postDataJSON().data.online){errors.push("non-local");return route.abort()}
  return route.continue()
 });
 const focus=async (p,s)=>p.waitForSelector("#view:not([aria-busy]) "+s);
 const queueEdit=async p=>{
  if(p.url()===url+"/#production")await p.reload();else await p.goto(url+"/#production");await focus(p,"#pdQueue [data-pd-open]");
  await p.locator("#pdQueue [data-pd-open]").first().click();await focus(p,"#pdEdit");
  await p.click("#pdEdit");await focus(p,"#pdSave")
 };
 await click("pdNew");await ready("#pd-title");await page.fill("#pd-title","جلسهٔ تمرینی تصمیم روی ریور");
 await page.fill("#pd-script","یک کارت دیگه مونده، کال می‌کنی؟");
 await click("pdSave");await ready("#pdEdit");await click("pdEdit");await ready("#pd-title");
 await queueEdit(other);
 await other.fill("#pd-cta","به درس بعدی سر بزن");
 await other.fill("#pd-script","فرض کن روی ریور به یک تصمیم سخت رسیدی. چقدر برای کال نیاز داری؟");
 await other.click("#pdSave");await focus(other,"#pdEdit");
 await page.fill("#pd-hook","تصمیم تو چیه؟");
 await page.fill("#pd-script","دو گزینه داری. قبل از ادامه ویدیو انتخابت رو بنویس.");
 await click("pdSave");await ready("#pdMergeCancel");
 assert(await page.isDisabled("#pdMergeApply"));await fit();
 await click("pdMergeCancel");await page.waitForSelector("#pdDiffDialog",{state:"hidden"});
 assert.equal(await page.inputValue("#pd-script"),"دو گزینه داری. قبل از ادامه ویدیو انتخابت رو بنویس.");
 await click("pdSave");await ready("#pdMergeCancel");
 await page.check('[name="merge-script"][value="local"]');assert(!(await page.isDisabled("#pdMergeApply")));

 await page.setViewportSize({width:320,height:820});await fit();
 assert(await page.evaluate(()=>{const d=document.querySelector("#pdDiffDialog");return d.scrollWidth<=d.clientWidth+1}));
 await click("pdMergeApply");await ready("#pdSave");assert.equal(await page.inputValue("#pd-cta"),"به درس بعدی سر بزن");
 assert.equal(await page.inputValue("#pd-hook"),"تصمیم تو چیه؟");assert.equal(await page.inputValue("#pd-script"),"دو گزینه داری. قبل از ادامه ویدیو انتخابت رو بنویس.");
 assert.equal(await page.isChecked("#pd-reviewed"),false);assert.equal(await page.isChecked("#pd-captions"),false);
 assert.equal(actions.filter(a=>a==="production_update").length,3);
 await other.click("#pdEdit");await focus(other,"#pd-title");assert.equal(await other.inputValue("#pd-hook"),"");
 await other.fill("#pd-topic","ریور");await other.click("#pdSave");await focus(other,"#pdEdit");
 await click("pdSave");await ready("#pdMergeApply");assert.equal(await page.locator("#pdDiffDialog input").count(),0);
 await click("pdMergeApply");await ready("#pdSave");assert.equal(await page.inputValue("#pd-topic"),"ریور");
 await click("pdSave");await ready("#pdEdit");await queueEdit(other);
 assert.equal(await other.inputValue("#pd-hook"),"تصمیم تو چیه؟");assert.equal(await other.inputValue("#pd-topic"),"ریور");
 assert.equal(await other.inputValue("#pd-script"),"دو گزینه داری. قبل از ادامه ویدیو انتخابت رو بنویس.");
 await other.fill("#pd-notes","keep after archive");
 await page.click('[data-pd-stage="archived"]');await ready("#pdQueue");
 await other.click("#pdSave");await focus(other,"#pdMergeApply");
 assert.equal(await other.locator("#pdMergeFork").count(),0);
 await other.click("#pdMergeApply");await focus(other,"#pdSave");
 assert.equal(await other.inputValue("#pd-notes"),"keep after archive");
 assert.equal(await other.locator("#pdGuide").count(),1);
 await other.fill("#pd-title","Fresh copy");await other.click("#pdSave");await focus(other,"#pdEdit");
 await page.reload();await ready("#pdQueue");
 assert.equal(await page.locator("#pdQueue [data-pd-open]").count(),1);
 assert.match(await page.innerText("#pdQueue"),/Fresh copy/);
 await click("pick-pdFilter");await page.fill(".choiceSearch input","بایگانی");await page.keyboard.press("Enter");
 assert.equal(await page.inputValue("#pdFilter"),"archived");
 assert.equal(await page.locator("#pdQueue [data-pd-open]").count(),1);
 assert.match(await page.innerText("#pdQueue"),/جلسهٔ تمرینی/);
 await other.close();
assert.deepEqual(errors,[]);console.log("PASS concurrent drafts, explicit choices, recheck after further change, archived project isolation");
 }catch(e){console.error(errors,actions.slice(-7),await page.evaluate(()=>[document.querySelector("#notice")?.textContent,document.querySelector("#view")?.innerText.slice(0,480),innerWidth,document.documentElement.scrollWidth]));throw e}
 finally{await browser.close();svc.kill()}
})().catch(err=>{svc.kill();console.error(err);process.exitCode=1});
