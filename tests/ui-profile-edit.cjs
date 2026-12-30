// Compare two profile editors without touching any real channel.
const {chromium}=require("playwright"),assert=require("node:assert/strict");
const program=String.raw`import sys
import tempfile
from pathlib import Path
sys.path.insert(0,".agents/skills/ultimate-channel-agent/scripts")
from ultimate_channel_agent import app,base,google,production,server,connection,thumbnails
lab=tempfile.TemporaryDirectory()
app.HOME=base.HOME=Path(lab.name)
def deny(*a,**kw):raise AssertionError("offline")
google.request=deny
thumbnails.download=lambda v:None
thumbnails.avatar=lambda url:None
base.save(base.profile_dir("demo")/"profile.json","invalid-content")
base.save(base.profile_dir("second")/"earlier.json","untouched")
p=base.set_profile("lab",dict(name="کارگاه",zone="UTC"),True)
base.save(base.profile_dir("lab")/"profile.json",dict(p,extra="internal-test-marker"))
app.seed()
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
  await page.goto(url+"/#production");await ready("#pdNew");await click("nav5");await ready("#save");
  const other=await browser.newPage();
  other.setDefaultTimeout(15500);
  await other.route("**/*",route=>route.request().url().startsWith(url+"/")?route.continue():route.abort());
  await other.goto(url+"/#production");await other.waitForSelector("#pdNew");await other.click("#nav5");await other.waitForSelector("#save");
  const saveOther=async()=>{
   const fresh=other.waitForResponse(r=>r.request().method()==="POST"&&r.request().postDataJSON().action==="dashboard");
   await other.click("#save");await fresh;await other.waitForSelector("#save:enabled")
  };
  await page.fill("#name","مقدار آزمایشی");
  await ready("#profilePending");
  const rejectNavigation=async id=>{let did=false;page.once("dialog",x=>{did=true;return x.dismiss()});await click(id);assert(did);assert.equal(await page.inputValue("#name"),"مقدار آزمایشی")};
  for(const id of ["nav11","lang","new","profileUndo","import"])await rejectNavigation(id);
  assert(!actions.includes("import"));
  page.once("dialog",x=>x.accept());await click("profileUndo");
  assert.equal(await page.inputValue("#name"),"کارگاه");assert(!await page.isVisible("#profilePending"));
  await page.fill("#name","کارگاه ویدیو");
  await page.fill("#voice","جمع‌وجور و ساده");await page.fill("#topics","درس یک\nدرس دوم");
  await other.fill("#voice","روایت محاوره‌ای");await other.fill("#topics","مثال کوتاه\nتمرین عملی");await other.fill("#wpm","151");await saveOther();
  await click("save");await ready("#profileChanges[open]");
  assert.equal(await page.locator("#profileChanges fieldset").count(),2);
  assert(await page.isDisabled("#profApply"));assert.doesNotMatch(await page.innerText("#profileChanges"),/internal-test-marker/);
  await click("profBack");assert.equal(await page.inputValue("#voice"),"جمع‌وجور و ساده");
  await click("save");await ready("#profileChanges[open]");
  await page.check('[name=prof-voice][value=mine]');assert(await page.isDisabled("#profApply"));
  await page.check('[name=prof-topics][value=disk]');
  await page.waitForTimeout(140);
  for(const width of [840,390,320]){
   await page.setViewportSize({width,height:812});await fit();
   assert(await page.evaluate(()=>{const d=document.querySelector("#profileChanges");return d.scrollWidth<=d.clientWidth}))
  }
  await click("profApply");assert.equal(await page.inputValue("#topics"),"مثال کوتاه\nتمرین عملی");
  assert.equal(await page.inputValue("#name"),"کارگاه ویدیو");assert.equal(await page.inputValue("#wpm"),"151");
  assert(await page.isVisible("#profilePending"));
  await other.fill("#brand","قلم فارسی");await saveOther();
  await click("save");await ready("#profileChanges[open]");assert.equal(await page.locator("#profileChanges fieldset").count(),0);
  await click("profApply");assert.equal(await page.inputValue("#brand"),"قلم فارسی");
  const saved=page.waitForResponse(r=>r.request().method()==="POST"&&r.request().postDataJSON().action==="dashboard");
  await click("save");await saved;await ready("#save:enabled");
  await page.setViewportSize({width:1150,height:850});await page.reload();await page.waitForSelector("#nav5");await click("nav5");await ready("#save");
  assert.equal(await page.inputValue("#voice"),"جمع‌وجور و ساده");
  assert.equal(await page.inputValue("#name"),"کارگاه ویدیو");assert.equal(await page.inputValue("#brand"),"قلم فارسی");
  await click("lang");await page.waitForSelector("html[lang=en] #save");
  await other.reload();await other.waitForSelector("#nav5");await other.click("#nav5");await other.waitForSelector("#channel_id");
  await other.fill("#channel_id","UC"+"a".repeat(22));await saveOther();
  await page.fill("#voice","pending");await click("save");await ready("#profileChanges[open]");
  assert.match(await page.innerText("#profileChanges"),/channel ID changed/);
  page.once("dialog",x=>x.dismiss());await click("profApply");assert.equal(await page.inputValue("#voice"),"pending");
  assert.deepEqual(errors,[]);console.log("PASS stale profile form, mixed and repeated conflicts, identity change, reload, FA/EN and mobile");
 }catch(e){console.error(errors,actions.slice(-7),await page.evaluate(()=>[document.querySelector("#notice")?.textContent,document.querySelector("#view")?.innerText.slice(0,480),innerWidth,document.documentElement.scrollWidth]));throw e}
 finally{await browser.close();svc.kill()}
})().catch(err=>{svc.kill();console.error(err);process.exitCode=1});
