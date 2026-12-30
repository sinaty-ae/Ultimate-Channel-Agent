// Data health desk, no live calls. All mutations stay in an isolated test directory.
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
  await page.goto(url+"/#health");await ready("#lhAdd");
  assert.equal(await page.locator(".lhMeter").count(),4);await fit();
  await click("lhAdd");await ready("#lhText");await click("pick-lhVideo");
  const field=page.locator(".choiceSearch input");await field.fill("آموزش بلوف پوکر");await field.press("Enter");
  await page.setInputFiles("#lhFile",{name:"local.srt",mimeType:"text/plain",buffer:Buffer.from("1\n00:00:01,000 --> 00:00:04,000\nبلوف چیست؟")});
  await ready("#lhName:has-text('local.srt')");await click("lhPreview");await ready("#lhCommit");
  await page.fill("#lhText","بلوف چیست؟\nتوضیح بلوف\nبلوف خیلی مهم است");
  assert.equal(await page.locator("#lhCommit").count(),0);
  await click("lhPreview");await ready("#lhCommit");await click("lhCommit");await ready("#lhAdd");
  await page.locator('.lhVideos [data-lesson="zzzzzzzzzzz"]').click();await ready("#lhProof .lhPoint");
  await click("lhLesson");await ready("#lhSeason");await page.fill("#lhSeason","1");await page.fill("#lhEpisode","1");
  await click("lhPreview");await ready("#lhCommit");await click("lhCommit");await ready("#lhAdd");
  await click("lhAdd");await choose("lhKind","نظرهای عمومی");await ready("#lhText");
  await page.fill("#lhText","لطفا درباره بلوف ویدیو بساز\nلطفا درباره بلوف ویدیو بساز");
  await click("lhPreview");await ready("#lhCommit");await click("lhCommit");await ready(".lhVoice article");
  await page.locator(".lhVoice [data-lesson]").first().click();await ready("#lhProof .lhMatched");
  await click("lhCloseProof");await page.click('[data-season="0"]');assert.equal(await page.locator(".lhVideos button").count(),2);await click("lhRead");
  assert.equal(await page.locator("#lhCommit").count(),0);
  await click("lhClose");await click("lang");await ready("#lhAdd:has-text('Add evidence')");
  await choose("lhGoal","Reach");await ready("#lhAdd");
  for(const width of [1440,1200,950,840,390,320]){
   await page.setViewportSize({width,height:890});await fit();
   await page.locator('[data-season="0"]').click();await click("lhAdd");await fit();await click("lhClose")
  }
  assert.equal(actions.filter(k=>k==="learn_save").length,3);assert.deepEqual(errors,[]);
  console.log("OK · 1.17 caption file, preview invalidation, episode, request → lesson, goals, RTL/LTR, offline");
 }catch(e){console.error(errors,actions.slice(-7),await page.textContent("#notice").catch(()=>""));throw e}
 finally{await browser.close();svc.kill()}
})().catch(err=>{svc.kill();console.error(err);process.exitCode=1});
