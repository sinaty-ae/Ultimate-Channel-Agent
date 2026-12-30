// Canvas preview in a disposable local browser with network requests blocked.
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
await click("pdNew");await ready("#pdCoverTest");
await page.fill("#pd-title","چرا با داشتن تاپ‌پر روی ریور باز هم باید گاهی فولد کنیم؟ تصمیم سخت پوکر در کمتر از یک دقیقه");
await page.fill("#pd-thumb","تاپ‌پر داری؟ هنوز صبر کن!");
await page.locator("details:has(#pd-titleB) summary").click();
await page.fill("#pd-titleB","تاپ‌پر داری، کال می‌کنی یا فولد؟");
await page.fill("#pd-thumbB","کال یا فولد؟");
await click("pdCoverTest");await ready("#pdCovers[open]");await page.click("#pdCovers [data-size=small]");await click("pcGuide");
await page.waitForTimeout(150);
console.log(await page.locator(".pcCopy").allTextContents());
assert.equal(await page.locator(".pcCopy.pcWarning").count(),1);
await fit();
const before=actions.slice();
const testRaster=await page.evaluate(()=>{const c=document.createElement("canvas");c.width=640;c.height=360;const ctx=c.getContext("2d");ctx.fillStyle="#236";ctx.fillRect(0,0,640,360);return c.toDataURL().split(",")[1]});
await page.setInputFiles("#pcFileA",{name:"fixture.png",mimeType:"image/png",buffer:Buffer.from(testRaster,"base64")});
await ready("#pcA canvas:not([hidden])");await page.click("#pdCovers [data-frame=short]");
await ready("#pcA .pcImage.pcWarning");assert.match(await page.innerText("#pcA .pcImage"),/۶۸/);
await page.setInputFiles("#pcFileB",{name:"bad.png",mimeType:"image/png",buffer:Buffer.from("not an image")});
await page.waitForFunction(()=>document.querySelector("#pcB .pcStatus").textContent.includes("باز نشد"));
await page.click("#pcA .pcRemove");await page.waitForSelector("#pcA canvas",{state:"hidden"});
for(const width of [840,390,320]){await page.setViewportSize({width,height:812});await fit();assert.equal(await page.locator("#pdCovers").evaluate(el=>el.clientWidth>=el.scrollWidth),true)}
assert.deepEqual(before,actions);await page.click("#pcB [data-edit]");await page.waitForSelector("#pd-titleB:focus");
await click("pdCoverTest");await ready("#pdCovers[open]");assert.equal(await page.locator("#pdCovers canvas:not([hidden])").count(),0);
await page.keyboard.press("Escape");await page.waitForSelector("#pdCovers",{state:"detached"});
assert.equal(await page.inputValue("#pd-thumbB"),"کال یا فولد؟");await fit();
await page.setViewportSize({width:1320,height:940});
page.once("dialog",d=>d.accept());await click("pdBack");await ready("#pdNew");
await click("lang");await ready("#pdNew");await click("theme");await ready("#pdNew");await click("pdNew");await ready("#pdCoverTest");
await page.fill("#pd-title","How do I read a board?");await click("pdCoverTest");await ready("#pdCovers[open]");
await page.click("#pdCovers [data-frame=post]");assert.match(await page.innerText("#pcName"),/Title and cover/);
assert.match(await page.innerText("#pcB .pcCopy"),/Missing title/);
await click("pcClose");await page.waitForSelector("#pdCovers",{state:"detached"});
assert.deepEqual(errors,[]);console.log("PASS covers A/B, client-only local file, crop and text checks, FA/EN, mobile, light and dark");
 }catch(e){console.error(errors,actions.slice(-7),await page.evaluate(()=>[document.querySelector("#notice")?.textContent,document.querySelector("#view")?.innerText.slice(0,480),innerWidth,document.documentElement.scrollWidth]));throw e}
 finally{await browser.close();svc.kill()}
})().catch(err=>{svc.kill();console.error(err);process.exitCode=1});