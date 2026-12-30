// Local narration rehearsal with an isolated channel.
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
  const shot=async(n,top=0)=>{await page.evaluate(t=>window.scrollTo(0,t),top);await page.waitForTimeout(330);await fit();await page.screenshot({path:"../work/v126-"+n+".png"})};
  const tab=async k=>{await page.click('.pdNav [data-pd-tab="'+k+'"]');await ready("#pdContent")};
  await page.goto(url+"/#production");await ready("#pdNew");await page.addStyleTag({content:"#notice,.toast,#toast{visibility:hidden!important}"});
await click("pdNew");await ready("#pdCheckOpening");await page.fill("#pd-hook","کدام دست برنده است؟");
const original="سلام! به استودیو خوش اومدی. کدام دست برنده است؟ این دو بازیکن هر کدام دو جفت دارند اما نتیجه چطور می‌شود؟";
await page.fill("#pd-script",original);await click("pdCheckOpening");await ready(".pdOpenAudit");await page.click('[data-intro="30"]');
assert.equal(await page.locator("#pdStartWithHook").count(),0);
assert.match(await page.innerText(".pdOpenAudit"),/واژهٔ شمارهٔ ۷/);
await page.click(".pdQuestionTest summary");
await page.click('[data-window-test="15"]');
assert.equal(await page.locator(".pdQuestions>section").count(),3);
await page.click('[data-take-test="1"]');
assert.match(await page.inputValue("#pd-script"),/^کدام دست برنده است؟ سلام!/);
await click("pdUndoOpening");assert.equal(await page.inputValue("#pd-script"),original);

await page.fill("#pd-hook","تاپ‌پر داری. اینجا چه می‌کنی؟");assert.equal(await page.locator(".pdOpenAudit").count(),0);
await click("pdCheckOpening");await ready("#pdStartWithHook");await click("pdStartWithHook");
assert.equal(await page.inputValue("#pd-script"),"تاپ‌پر داری. اینجا چه می‌کنی؟\n\n"+original);
await click("pdCheckOpening");await ready(".pdOpenAudit");assert.equal(await page.locator("#pdStartWithHook").count(),0);
await click("pdUndoOpening");assert.equal(await page.inputValue("#pd-script"),original);
await click("pdCheckOpening");await ready("#pdStartWithHook");await click("pdStartWithHook");await page.fill("#pd-script",original+" و تغییر");
assert.equal(await page.isVisible("#pdUndoOpening"),false);await click("pdCheckOpening");await ready(".pdOpenAudit");
for(const width of [840,390,320]){await page.setViewportSize({width,height:812});await fit()}
assert.equal(actions.filter(k=>["production_update","production_scratch"].includes(k)).length,0);
assert.deepEqual(errors,[]);console.log("PASS narration, exact boundaries, explicit insertion, undo, no unintended saves");
 }catch(e){console.error(errors,actions.slice(-7),await page.evaluate(()=>[document.querySelector("#notice")?.textContent,document.querySelector("#view")?.innerText.slice(0,480),innerWidth,document.documentElement.scrollWidth]));throw e}
 finally{await browser.close();svc.kill()}
})().catch(err=>{svc.kill();console.error(err);process.exitCode=1});