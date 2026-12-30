// Isolated input restoration, late results, and profile separation.
const {chromium}=require("playwright"),assert=require("node:assert/strict");
const svc=require("node:child_process").spawn("python",["-B","tests/serve_fixture.py"],{windowsHide:true,stdio:["ignore","pipe","inherit"]});
(async()=>{
 const url=await new Promise((ok,fail)=>{
  svc.stdout.on("data",b=>{const m=b.toString().match(/http:\/\/127\.0\.0\.1:\d+/);if(m)ok(m[0])});
  svc.on("exit",()=>fail(Error("Fixture stopped")))
 });
 const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,headless:true});
 try {
  const page=await browser.newPage({viewport:{width:390,height:840}}),errors=[];
  page.setDefaultTimeout(7500);
  page.on("pageerror",err=>errors.push(String(err)));
  const click=async id=>{if(/^nav[234]$/.test(id))await page.click("#navMore");await page.click("#"+id)},ready=q=>page.waitForSelector(q);
  const channel=async key=>{
   await click("pick-channel");
   await page.locator(".choiceSearch input").fill(key);
   await page.locator(".choiceSearch input").press("Enter");
   await page.waitForFunction(k=>document.querySelector("#channel").value===k&&!document.querySelector("#content[aria-busy=true]"),key)
  };
  let release,hit;
  const responseHeld=new Promise(resolve=>hit=resolve),gate=new Promise(resolve=>release=resolve);
  let hold=true;
  await page.route("**/*",async route=>{
   const request=route.request();
   if(!request.url().startsWith(url+"/")){errors.push("External request");return route.abort()}
   if(request.method()==="POST"){
    const {action,data}=request.postDataJSON();
    if(data?.online||action==="save_draft"){errors.push(action);return route.abort()}
    if(action==="comments"&&hold){
     hold=false;const response=await route.fetch();hit();await gate;return route.fulfill({response})
    }
   }
   await route.continue()
  });
  await page.goto(url);await ready("#navMore");
  assert.equal(await page.inputValue("#channel"),"lab");
  await click("nav3");await click("sort");await ready("#notice:not(:empty)");
  await page.fill("#comments","چگونه تمرین کنم؟");await page.setInputFiles("#peers",{name:"peers.csv",mimeType:"text/csv",buffer:Buffer.from("title,views\nExample,23")});
  await click("sort");await responseHeld;
  await click("nav4");await page.fill("#ideas","تست محلی");await page.fill("#hours","12");await page.check("#allowRepeat");
  const released=page.waitForResponse(r=>r.request().method()==="POST"&&r.request().postDataJSON().action==="comments");
  release();await released;await page.waitForLoadState("networkidle");
  assert.equal(await page.innerText("#result"),"");
  await click("lang");await ready("html[lang=en] #ideas");
  assert.equal(await page.inputValue("#hours"),"12");
  assert.equal(await page.inputValue("#ideas"),"تست محلی");assert(await page.isChecked("#allowRepeat"));
  await click("nav2");await page.fill("#max","45");await page.setInputFiles("#srt",{name:"clip.srt",mimeType:"text/plain",buffer:Buffer.from("1\n00:00:00,000 --> 00:00:07,000\nکلیپ")});
  await click("nav3");assert.equal(await page.inputValue("#comments"),"چگونه تمرین کنم؟");
  assert.match(await page.inputValue("#peers"),/peers\.csv$/);
  await click("sort");await ready("#result td");await page.fill("#comments","سؤال جدید؟");
  assert.equal(await page.innerText("#result"),"");
  await channel("demo");await click("nav3");
  assert.equal(await page.inputValue("#comments"),"");assert.equal(await page.inputValue("#peers"),"");
  await channel("lab");await click("nav2");
  assert.equal(await page.inputValue("#max"),"45");assert.match(await page.inputValue("#srt"),/clip\.srt$/);
  page.once("dialog",d=>d.dismiss());await click("resetInputs");assert.equal(await page.inputValue("#max"),"45");
  page.once("dialog",d=>d.accept());await click("resetInputs");assert.equal(await page.inputValue("#max"),"55");assert.equal(await page.inputValue("#srt"),"");
  await click("nav3");assert.equal(await page.inputValue("#comments"),"سؤال جدید؟");
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.reload();await click("nav3");assert.equal(await page.inputValue("#comments"),"");
  assert.deepEqual(errors,[]);console.log("PASS isolated temporary forms, stale analysis, channel separation, mobile, language, files, clear and reload")
 }finally{await browser.close();svc.kill()}
})().catch(err=>{svc.kill();console.error(err);process.exitCode=1});
