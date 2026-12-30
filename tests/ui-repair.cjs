// Partial recovery on a disposable board. No channel data or external requests.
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
from ultimate_channel_agent import scratchpad
for title in ["تمرین موقعیت در میز","مثال دوم","تمرین جمع‌بندی"]:
    lab.call("production_scratch",op="save",channel_id=p["channel_id"],revision=0,id=None,
             expected=0,fields=dict(format="long",title=title,script="متن نیمه‌کاره"))
file=scratchpad.path(p)
obj=base.read(file)
list(obj["items"].values())[1]["fields"]["script"]=False
base.save(file,obj)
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
await ready("#pdRecoverScratch");
assert.equal(await page.locator(".pdRecovered li").count(),2);
await click("pdNew");await ready("#pdKeep");
assert.equal(await page.isDisabled("#pdKeep"),true);assert.equal(await page.isDisabled("#pdAuto"),true);
await page.reload();await ready("#pdRecoverScratch");
await page.setViewportSize({width:370,height:840});await fit();
page.once("dialog",d=>d.dismiss());await click("pdRecoverScratch");await ready("#pdRecoverScratch");
assert.equal(actions.filter(k=>k==="production_scratch").length,0);
await click("lang");await ready("#pdRecoverScratch");await fit();await click("lang");await ready("#pdRecoverScratch");
await page.setViewportSize({width:1344,height:970});
await fit();
page.once("dialog",d=>d.accept());await click("pdRecoverScratch");await ready("#pdOutput .pdFolder");
assert.equal(await page.locator("[data-pd-resume]").count(),2);
await page.locator("[data-pd-resume]").first().click();await ready("#pdKeep");
assert.equal(await page.isDisabled("#pdKeep"),false);await fit();
assert.deepEqual(errors,[]);console.log("PASS local working copy recovery, cancel, FA/EN, mobile and resume");
 }catch(e){console.error(errors,actions.slice(-7),await page.evaluate(()=>[document.querySelector("#notice")?.textContent,document.querySelector("#view")?.innerText.slice(0,480),innerWidth,document.documentElement.scrollWidth]));throw e}
 finally{await browser.close();svc.kill()}
})().catch(err=>{svc.kill();console.error(err);process.exitCode=1});