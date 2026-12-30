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
from ultimate_channel_agent import growth_log
import time
now=int(time.time())
def row(offset,n):
 return dict(at=now-offset,manual=False,requests=dict(data=3,analytics=0),errors={},stages=["releases"],
             current=dict(views=5000+n,subscribers=100+n,videos=1,at=now-offset),points={"1"*11:1500+n})
base.save(growth_log.path(p),dict(channel=p["channel_id"],runs=[
 row(7200,10),row(5400,20),row(5400,20),row(3600,35),row(1800,40),row(1800,45),row(0,51),row(-120,345)]))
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
  await page.goto(url+"/#production");await ready("#pdNew");await page.addStyleTag({content:"#notice,.toast,#toast{visibility:hidden!important}"});
await tab("ledger");await ready(".runWarning");assert.match(await page.innerText(".runWarning"),/متناقض/);
assert.match(await page.innerText(".runWarning"),/تکراری/);
for(const width of [840,390,320]){await page.setViewportSize({width,height:812});await fit()}
await click("lang");await ready("#pdNew");await tab("ledger");await ready(".runWarning");await fit();assert.match(await page.innerText(".runWarning"),/Conflicting time/);
await page.setViewportSize({width:1250,height:940});await click("nav10");await ready(".gr .runWarning");assert.match(await page.innerText(".gr .runWarning"),/Duplicate/);
assert.deepEqual(errors,[]);console.log("PASS mixed receipts, interrupted intervals, mobile desktop, FA/EN");assert.deepEqual(errors,[]);console.log("PASS offline",actions);
 }catch(e){console.error(errors,actions.slice(-7),await page.evaluate(()=>[document.querySelector("#notice")?.textContent,document.querySelector("#view")?.innerText.slice(0,480),innerWidth,document.documentElement.scrollWidth]));throw e}
 finally{await browser.close();svc.kill()}
})().catch(err=>{svc.kill();console.error(err);process.exitCode=1});