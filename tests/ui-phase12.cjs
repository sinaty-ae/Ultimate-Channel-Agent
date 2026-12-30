// Standalone loopback-only browser regression suite. Two server processes share one scratch profile.
const {chromium}=require("playwright"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),os=require("node:os");
const scratch=fs.mkdtempSync(path.join(os.tmpdir(),"uca-ui-"));
const prepare=String.raw`
p=base.set_profile("lab",dict(name="Channel lab",channel_id=CID,zone="UTC"),True)
with patch.object(connection,"session",return_value=("only-an-example",dict(id=CID,statistics=dict(subscriberCount="26",viewCount="820",videoCount="3")))),patch.object(google,"request",Fixture()),patch.object(sync_service.thumbnails,"enqueue"):
    sync_service._refresh(p,start="2026-03-16",end="2026-03-17")
key=connection.read_state(p)["window"]
app.run("lab","analyze",dict(window=key))
base.save(base.profile_dir("lab")/"imports"/"curve-example.json",dict(video=VID,channel_id=CID,start="2026-03-16",end="2026-03-17",duration=74,curve=[[i/100,1-i/120] for i in range(1,101)]))
`;
const py=String.raw`
import sys,os,textwrap
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,"tests")
from test_connection import CID,VID,Fixture
from ultimate_channel_agent import app,base,google,connection,server,revisions,sync_service,metrics,rivals
def deny(*a,**kw):raise AssertionError("offline")
rivals.get_reader=google.request=deny
base.HOME=app.HOME=Path(sys.argv[1]).resolve()
assert base.HOME.name.startswith("uca-ui-")
if not (base.HOME/"channels").exists():
    app.seed()
${prepare.trim().split('\n').map(l=>'    '+l).join('\n')}
    record=next(x for x in metrics.history(p) if metrics.window_key(x)==key)
    record["observed"]="2026-12-27T21:40:00+00:00"
    revisions.commit(p,[(revisions.target(p,record),record)])
old=connection.status
connection.status=lambda p:dict(old(p),connected=True)
run=server.run
def safe(slug,action,d=None):
    assert action in ("list","dashboard","rivals","analyze","read_report","restore","compare_revision","past_analysis","retention","plan","draft","save_draft","yt_status")
    return run(slug,action,d)
server.run=safe
with server.build(0) as srv:
    print("http://"+srv.local,flush=True)
    srv.serve_forever()
`;
let svc,browser;
async function boot(){
 svc=require("node:child_process").spawn("python",["-B","-c",py,scratch],{windowsHide:true,stdio:["ignore","pipe","inherit"]});
 return new Promise((ok,fail)=>{svc.stdout.on("data",d=>ok(d.toString().trim()));svc.on("exit",()=>fail(Error("end")))})
}
async function shutdown(){
 if(!svc||svc.exitCode!==null||svc.signalCode!==null)return;
 await new Promise(resolve=>{svc.once("exit",resolve);svc.kill()})
}
(async()=>{
 browser=await chromium.launch({executablePath:process.env.CHROME||undefined,headless:true});
 const page=await browser.newPage({viewport:{width:1360,height:910}});
 let url=await boot();
 page.setDefaultTimeout(7500);
 const errors=[];
 page.on("pageerror",err=>errors.push(String(err)));
 page.on("dialog",d=>d.accept());
 await page.route("**/*",route=>{
  if(route.request().url().startsWith(url+"/"))return route.continue();
  errors.push("nonlocal request");return route.abort()
 });
 const click=id=>page.click("#"+id);
 const wait=q=>page.waitForSelector(q);
 const select=async(id,q)=>{
  await click("pick-"+id);
  const input=page.locator(".choiceSearch input");
  await input.fill(q);await input.press("Enter");
 };
 await page.goto(url);await wait("#currentPanel .total strong");
 const profile=await page.inputValue("#channel");
 const topic="آزمایش پیش‌نویس",notes="یادداشت اول\nیادداشت دوم";
 const fields={topic,notes,title:"عنوان جدید",hook:"جمله شروع",thumb:"یک مثال"};
 await wait("#staleReview");
 await click("ytAnalysis");await wait("#result .review");
 assert.equal(await page.locator("#staleReview").count(),0);
 await click("backOverview");
 await page.locator(".revisionGrid details").last().locator("summary").click();
 await click("readPast");await wait("#result table");
 await click("compareRevision");await wait("#versionReview");
 assert.equal(await page.locator("#versionReview .vrSide>div").count(),2);
 assert.equal(await page.locator("#versionReview #restore").count(),0);
 await page.keyboard.press("Escape");await page.waitForSelector("#versionReview",{state:"detached"});
 assert.equal(await page.locator("#staleReview").count(),0);
 await click("restore");await wait("#staleReview");
 await page.locator(".revisionGrid details").first().locator("summary").click();
 await click("pick-catalogItem");await wait("#choiceList [role=option]");
 await page.keyboard.press("Escape");
 // local observations
 await click("nav2");await wait("#pick-savedCurve");
 await select("savedCurve","100");
 await wait("#curveInfo p");
 await page.setInputFiles("#srt",{name:"example.srt",mimeType:"text/plain",buffer:Buffer.from("1\n00:00:00,000 --> 00:01:14,000\nنمونه\n")});
 await click("curve");await wait("#result svg");
 assert.match(await page.textContent("#result"),/نمونه/);
 // A restored SRT must not follow the user to another recording without a choice.
 await select("savedCurve","CSV");
 const uploadCurve=()=>page.setInputFiles("#csv",{name:"curve.csv",mimeType:"text/csv",buffer:Buffer.from("seconds,retention\n0,100\n15,85\n30,70\n35,61")});
 await uploadCurve();
 await click("curve");await wait("#result svg");
 assert.doesNotMatch(await page.textContent("#result"),/نمونه/);
 assert.equal(await page.isChecked("#useTranscript"),false);
 assert.match(await page.inputValue("#srt"),/example\.srt$/);
 await click("useTranscript");await click("curve");await wait("#result svg");
 assert.match(await page.textContent("#result"),/نمونه/);
 await click("nav3");await click("nav2");await wait("#pick-savedCurve");
 assert.equal(await page.isChecked("#useTranscript"),true);
 await uploadCurve();assert.equal(await page.isChecked("#useTranscript"),false);
 await select("savedCurve","100");await wait("#curveInfo p");
 assert.equal(await page.isChecked("#useTranscript"),false);
 await click("nav1");await wait("#topic");
 for(const [key,val] of Object.entries(fields))await page.fill("#"+key,val);
 await click("nav4");await click("nav1");await wait("#topic");
 for(const [key,val] of Object.entries(fields))assert.equal(await page.inputValue("#"+key),val);
 await click("lang");await wait("html[lang=en] #topic");
 assert.equal(await page.inputValue("#notes"),notes);
 await select("channel","demo");await wait("#filtershort");
 await click("nav1");await wait("#topic");
 assert.equal(await page.inputValue("#topic"),"");
 await page.fill("#topic","demo only");
 await select("channel",profile);await wait("#currentPanel");
 await click("nav1");await wait("#topic");assert.equal(await page.inputValue("#topic"),topic);
 await page.goto("about:blank");await shutdown();url=await boot();
 await page.goto(url);await wait("#currentPanel");
 await click("nav1");await wait("#topic");
 for(const [key,val] of Object.entries(fields))assert.equal(await page.inputValue("#"+key),val);
 await page.setViewportSize({width:360,height:800});
 for(const id of [0,1,2,4]){
   if(id!==0)await click("navMore");
   await click("nav"+id);
   if(id===0)for(const detail of await page.locator(".revisionGrid details summary").all())await detail.click();
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"Overflow "+id);
   assert.equal(await page.locator("select:visible").count(),0)
 }
 assert.deepEqual(errors,[]);
 console.log("OK · offline recovery, stale analysis, archives, saved curve + SRT, drafts after locale, profile and full server restart, mobile, zero external requests")
})().catch(err=>{console.error(err);process.exitCode=1}).finally(async()=>{
 if(browser)await browser.close();
 await shutdown();
 if(path.dirname(scratch)===path.resolve(os.tmpdir())&&path.basename(scratch).startsWith("uca-ui-"))fs.rmSync(scratch,{recursive:true,force:true})
})
