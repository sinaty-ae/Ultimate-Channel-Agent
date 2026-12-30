// Real browser against a disposable channel. Deny external requests and real credentials.
const {chromium}=require("playwright"),assert=require("node:assert/strict");
const program=String.raw`import sys
sys.path.insert(0,"tests")
import test_v2_assistant as fixtures
from ultimate_channel_agent import app,base,google,server,connection,local_models,thumbnails
lab=fixtures.Assistant()
lab.setUp()
from ultimate_channel_agent import revisions,metrics
from datetime import date,timedelta
w=metrics.history(lab.p)[0]
w["daily"]=[dict(day=str(date.fromisoformat(w["start"])+timedelta(days=i)),views=40*(i+1),subscribersGained=7-i,subscribersLost=1) for i in [0,1,3,4,5,6]]
base.save(revisions.target(lab.p,w),w)
app.HOME=base.HOME
thumbnails.download=lambda v:None
thumbnails.avatar=lambda url:None
connection.status=lambda p:dict(connected=False,interval=0,days=28,window="")
local_models.models=lambda:dict(running=False,names=[])
with server.build() as srv:
 print("http://"+srv.local+"/",flush=True)
 srv.serve_forever()`;
(async()=>{
 const svc=require("node:child_process").spawn("python",["-B","-c",program],{windowsHide:true,stdio:["ignore","pipe","inherit"]});
 let browser;
 try{
  const url=await new Promise((ok,fail)=>{svc.stdout.on("data",d=>ok(d.toString().trim()));svc.on("exit",()=>fail(Error("end")))});
  browser=await chromium.launch({executablePath:process.env.CHROME||undefined,headless:true});
  const ctx=await browser.newContext({viewport:{width:1440,height:940}});
  ctx.setDefaultTimeout(7500);
  const errors=[];
  await ctx.route("**/*",route=>{
    const req=route.request();
    if(!req.url().startsWith(url)||req.method()==="POST"&&req.postDataJSON().data?.online){
      errors.push("non-local");return route.abort()
    }
    return route.continue()
  });
  const page=await ctx.newPage();
  page.on("pageerror",err=>{errors.push(String(err));console.error(err)});
  const loc=x=>page.locator(x),click=k=>loc("#ca"+k).click(),panel=k=>loc('[data-lab="'+k+'"]').click(),
   fill=(k,s)=>loc("#ca"+k).fill(s),wait=sel=>page.waitForSelector(sel),
   check=async()=>assert.ok(await loc("#caBody").evaluate(el=>el.clientWidth+1>=el.scrollWidth),"panel overflow");
  const shot=async n=>{if(process.env.SHOTS)await page.screenshot({path:"../work/assistant-"+n+".png"})};
  await page.goto(url);
  await click("Launch");await wait("#caBody .caStats");await panel("operations");await wait("#caNotify");
  await ctx.grantPermissions([],{origin:new URL(url).origin});
  assert.equal(await page.evaluate(()=>Notification.permission),"denied");
  await click("Notify");await wait("#caStatus.caError");
  await ctx.grantPermissions(["notifications"],{origin:new URL(url).origin});
  assert.equal(await page.evaluate(()=>Notification.permission),"granted");
  await click("Notify");
  await page.waitForFunction(()=>document.querySelector("#caStatus").innerText.includes("تأیید")||document.querySelector("#caStatus").classList.contains("caError"));
  assert.match(await loc("#caStatus").innerText(),/تأیید/);
  await click("Notify");
  assert.deepEqual(errors,[]);
  console.log("PASS isolated browser Notification.requestPermission denied/granted and native onshow, silent test; OS surface unobserved")
 }finally{if(browser)await browser.close();svc.kill()}
})().catch(err=>{console.error(err);process.exitCode=1});
