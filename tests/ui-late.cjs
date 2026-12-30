// Test late local responses against the disposable server and its fake Google client.
const {chromium}=require("playwright"),assert=require("node:assert/strict");
const svc=require("node:child_process").spawn("python",["-B","tests/serve_fixture.py"],{windowsHide:true,stdio:["ignore","pipe","inherit"]});
(async()=>{
 const url=await new Promise((resolve,reject)=>{
  svc.stdout.on("data",b=>{const m=b.toString().match(/http:\/\/127\.0\.0\.1:\d+/);if(m)resolve(m[0])});
  svc.on("exit",()=>reject(Error("Fixture stopped")))
 });
 const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1360,height:910}});
  page.setDefaultTimeout(7500);
  const errors=[],actions=[];
  page.on("pageerror",err=>errors.push(String(err)));
  await page.route("**/*",route=>route.request().url().startsWith(url+"/")?route.continue():route.abort());
  await page.goto(url);
  const click=id=>page.locator("#"+id).click();
  await click("ytConnect");await page.waitForSelector("#ytRefresh");
  let next=424,changed=false,badIdentity=false,delayed,fail=false;
  function gate(action){
   let signal,release;
   const hit=new Promise(resolve=>signal=resolve),done=new Promise(resolve=>release=resolve);
   delayed={action,signal,done};
   return {hit,release}
  }
  await page.route("**/api",async route=>{
   const {slug,action,data}=route.request().postDataJSON();actions.push([slug,action,data.online]);
   const block=delayed?.action===action?delayed:null;
   if(block)delayed=null;
   const response=await route.fetch();
   const json=await response.json();
   if(action==="yt_status"){
    json.current={...json.current,subscribers:next,source:"worker"};
    json.observations=[json.current];
    if(changed)json.last="2026-03-19T13:00:00+00:00";
    if(badIdentity)json.channel_id="unrelated"
   }
   if(block){block.signal();await block.done}
   if(action==="dashboard"&&fail)return route.fulfill({status:400,json:{error:"Test refresh failed"}});
   await route.fulfill({response,json})
  });
  const read=()=>page.evaluate(()=>checkLocalOverview());
  const total=()=>page.textContent("#currentPanel .total strong");
  const current=page.locator("#currentSources summary");
  await current.click();await current.focus();
  await page.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
  await page.waitForFunction(()=>document.querySelector("#currentPanel .total strong")?.textContent.includes("۴۲۴"));
  assert.equal(await current.evaluate(el=>el===document.activeElement&&el.parentElement.open),true);
  assert.match(await page.textContent("#periodPanel [data-metric=net]"),/۱۲/);
  assert.deepEqual(actions.map(v=>v[1]),["yt_status"]);
  // A replaced profile under the same slug must never leak readings.
  next=625;badIdentity=true;await read();assert.match(await total(),/۴۲۴/);badIdentity=false;
  const lag=gate("yt_status"),old=read();await lag.hit;
  next=629;await click("refreshLocalCounters");
  await page.waitForFunction(()=>document.querySelector("#currentPanel .total strong")?.textContent.includes("۶۲۹"));
  lag.release();await old;
  assert.match(await total(),/۶۲۹/);
  await page.click("[data-metric=hours]");
  changed=true;next=630;
  await read();
  await page.waitForSelector("#localReportOpen");
  assert.match(await total(),/۶۳۰/);
  assert.equal(await page.locator("#dailyChart").getAttribute("data-key"),"hours");
  assert.equal(await current.evaluate(el=>el.parentElement.open),true);
  assert(!actions.some(v=>v[1]==="dashboard"));
  // A user interaction while a background dashboard is in flight must win.
  await current.click();
  await page.evaluate(()=>{document.activeElement.blur();window.scrollTo({top:0,behavior:"instant"})});
  const pause=gate("dashboard"),background=read();await pause.hit;
  await current.click();pause.release();await background;
  assert.equal(await current.evaluate(el=>el.parentElement.open),true);
  assert.match(await total(),/۶۳۰/);
  await click("localReportOpen");await page.waitForSelector("#localPending",{state:"detached"});
  assert.match(await total(),/۱۲۳/);
  changed=false;
  // Failed switch restores the picker correctly and leaves the prior model intact.
  fail=true;await page.selectOption("#channel","demo",{force:true});
  await page.waitForFunction(()=>document.querySelector("#notice").textContent.includes("Test refresh failed"));
  assert.equal(await page.inputValue("#channel"),"lab");assert.match(await total(),/۱۲۳/);
  fail=false;
  // An older dashboard and status cannot replace the selected channel.
  const slow=gate("dashboard"),first=page.evaluate(()=>load());await slow.hit;
  await page.selectOption("#channel","demo",{force:true});await page.waitForSelector(".banner");
  slow.release();await first;
  assert.equal(await page.inputValue("#channel"),"demo");
  assert.equal(await page.locator("#currentPanel").count(),0);
  await page.selectOption("#channel","lab",{force:true});await page.waitForSelector("#currentPanel");
  const late=gate("yt_status"),previous=read();await late.hit;
  await page.selectOption("#channel","demo",{force:true});await page.waitForSelector(".banner");
  late.release();await previous;
  assert.equal(await page.locator("#currentPanel").count(),0);
  assert.equal(await page.inputValue("#channel"),"demo");
  assert.deepEqual(errors,[]);
  assert(!actions.some(v=>v[2]));
  console.log("PASS automatic local reading, manual priority, period guard, same-slug identity, failed switch, late dashboard and status")
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1}).finally(()=>svc.kill())
