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
  const tab=async k=>{await page.click('.pdNav [data-pd-tab="'+k+'"]');await ready("#pdContent")};
  await page.goto(url+"/#production");await ready("#pdNew");

await click("nav5");await ready("#metrics");
const file=async (n=204)=>page.setInputFiles("#metrics",{name:"Studio-Import.csv",mimeType:"text/csv",buffer:Buffer.from("title,views,gained,lost,format\nدرس اول,"+n+",16,3,long\nتمرین <b>دوم</b>,451,21,6,short")});
await file();
await page.evaluate(()=>{
 const original=File.prototype.text;
 File.prototype.text=function(){
  return new Promise(resolve=>{window.finishRead=()=>{File.prototype.text=original;resolve(original.call(this))}})
 }
});
await click("import");await page.waitForFunction(()=>window.finishRead);
await click("nav0");await ready(".stats");await page.evaluate(()=>window.finishRead());
await click("nav5");await ready("#metrics");assert(!actions.includes("import_preview"));
await file();await click("import");await ready("#importReview[open]");
assert.match(await page.innerText(".impStats"),/۶۵۵/);
await page.click("#importReview summary");assert.equal(await page.locator("#importReview li b").count(),0);
await click("impClose");assert(!actions.includes("import_checked"));
await click("import");await ready("#impApply");await click("impApply");await ready(".stats");
await click("nav5");await ready("#metrics");await file(405);await click("import");await ready(".impPrior");
assert.equal(await page.locator("#impApply").count(),0);await click("impClose");
await page.check("#replace");await click("import");await ready("#impApply");assert.match(await page.innerText(".impPrior"),/۸۵۶/);

for(const width of [840,390,320]){await page.setViewportSize({width,height:800});await fit();assert(await page.evaluate(()=>{const d=document.querySelector("#importReview");return d.scrollWidth<=d.clientWidth}))}
await page.keyboard.press("Escape");await click("lang");await page.waitForSelector("html[lang=en] #metrics");
await file(405);await page.check("#replace");await click("import");await ready("#impApply");await fit();assert.match(await page.innerText("#importReview"),/Replace import/);
await click("impApply");await ready(".stats");assert.equal(actions.filter(k=>k==="import_checked").length,2);
assert.deepEqual(errors,[]);console.log("PASS offline",actions);
 }catch(e){console.error(errors,actions.slice(-7),await page.evaluate(()=>[document.querySelector("#notice")?.textContent,document.querySelector("#view")?.innerText.slice(0,480),innerWidth,document.documentElement.scrollWidth]));throw e}
 finally{await browser.close();svc.kill()}
})().catch(err=>{svc.kill();console.error(err);process.exitCode=1});