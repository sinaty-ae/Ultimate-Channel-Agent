// Isolated test of the actual local UI and backend. External requests are blocked.
const {chromium}=require("playwright"),assert=require("node:assert/strict");
const svc=require("node:child_process").spawn("python",["-B","tests/serve_rivals.py"],{windowsHide:true,stdio:["ignore","pipe","inherit"]});
(async()=>{
 const url=await new Promise((resolve,reject)=>{
  svc.stdout.on("data",b=>{const m=b.toString().match(/http:\/\/127\.0\.0\.1:\d+/);if(m)resolve(m[0])});
  svc.on("exit",()=>reject(Error("Fixture stopped")));
 });
 const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,headless:true});
 const page=await browser.newPage({viewport:{width:1360,height:910}});
 const errors=[];
 try{
  page.setDefaultTimeout(4500);
  page.on("pageerror",e=>errors.push(String(e)));
  page.on("dialog",d=>d.accept());
  await page.route("**/*",route=>route.request().url().startsWith(url+"/")?route.continue():route.abort());
  await page.goto(url+"/#rivals");
  const click=id=>page.locator("#"+id).click();
  const wait=async q=>{await page.waitForSelector(q);assert.equal(await page.textContent("#notice"),"")};
  const fit=async()=>assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await wait("#rFa");
  await click("rDiscover");await wait("#rc0");
  assert.equal(await page.locator(".rCandidates .rvScore").count(),2);
  await page.locator(".rCandidates summary").first().click();
  assert.ok(await page.locator(".rCandidates details[open] a").count()>0);
  await click("rReview");await wait("#view:not([aria-busy]) #rc0");
  await click("pick-rStatus");await page.locator(".choiceSearch input").fill("فعال");
  await page.locator(".choiceSearch input").press("Enter");
  assert.equal(await page.inputValue("#rStatus"),"eligible");
  assert.equal(await page.locator(".rCandidates .rItem").count(),2);
  await page.fill("#rSearch","Poker Lab");
  assert.equal(await page.locator(".rCandidates .rItem").count(),1);
  await page.fill("#rSearch","");
  await click("rToPartners");await wait("#rpFilter");
  assert.ok(await page.locator("#rpExtra .rpLead").count()>=1);
  await page.fill("#rpHandle","@cardlab");
  await click("rpAdd");await wait("#view:not([aria-busy]) #rpCheck0");
  assert.equal(await page.locator("#rpSaved .rpLead").count(),1);
  await page.fill("#rpFilter","@absent");assert.equal(await page.locator("#rpSaved .rpLead").count(),0);
  await page.fill("#rpFilter","cardlab");await wait("#rpCheck0");
  await click("rpCheckAll");await wait("#view:not([aria-busy]) #rpCheck0");
  await click("rpSearch");await wait("#view:not([aria-busy]) #rpCheck0");
  assert.equal(await page.locator("#rpSaved img").count(),0);
  assert.equal(await page.locator("#rScan").count(),0);
  await click("rtdiscover");await wait("#rc0");
  await click("rc0");await wait("#rScan");
  await click("rtlist");await wait("#rOpen0");await click("rOpen0");await wait("#re0");await click("rClose");
  await click("rScan");await wait("#view:not([aria-busy]) #rOpen1");await click("rOpen1");await wait("#rd1");await page.keyboard.press("Escape");
  await click("rtdiscover");await click("rStart");await wait("#view:not([aria-busy]) #rOpen2");
  const rows=page.locator(".watchTable tbody tr");
  assert.equal(await rows.count(),3);
  assert.equal(await page.locator(".wc-perDay").count(),0);
  await click("rp1");assert.match(await page.textContent("#rCoverage"),/۷ روز/);await click("rp0");
  for(const term of ["poker lab","پوكر"]){
   await page.fill("#rFind",term);assert.equal(await rows.count(),2);
   assert.equal(await rows.first().getAttribute("data-row"),"0");
  }
  await page.fill("#rFind","nomatch");assert.equal(await rows.count(),1);await click("rReset");
  for(const type of ["direct","indirect"]){
   await page.locator('#rGroup [data-value="'+type+'"]').click();
   assert.equal(await rows.count(),2);
   assert.equal(await rows.last().locator(".watchType."+type).count(),1);
  }
  await click("rGroup0");
  for(const dir of ["descending","ascending"]){
   await page.locator('[data-sort="views"]').click();
   assert.equal(await page.locator('th:has([data-sort="views"])').getAttribute("aria-sort"),dir);
   assert.equal(await rows.first().getAttribute("data-row"),"0");
  }
  await page.locator("#rOpen2").press("Enter");await wait("#rByChannel");
  assert.equal(await page.locator(".scoreParts meter").count(),4);
  await click("rByChannel");await wait("#pick-rChannel");
  assert.notEqual(await page.inputValue("#rChannel"),"all");
  await click("rtlist");
  for(const kind of ["indirect","direct"]){
   await click("rOpen1");await click("re1");
   await wait('#view:not([aria-busy]) tr[data-row="1"] .watchType.'+kind);
  }
  await fit();
  if(process.env.SHOTS)await page.screenshot({path:"../work/rivals-desktop.png"});
  // Inject only at the browser boundary to exercise a partially populated history.
  const history=async route=>{
   if(route.request().method()!=="POST"||route.request().postDataJSON().action!=="rivals")return route.fallback();
   const response=await route.fetch(),body=await response.json();
   body.channels[1].day={hours:23.8,views:75,subs:-1,percent:5.7,perDay:75.6,series:[[1,20],[2,50],[3,95]]};
   await route.fulfill({response,json:body});
  };
  await page.route(url+"/api",history);
  await click("rReload");await wait(".wc-perDay .rTrend");
  assert.equal(await page.locator(".wc-subs .loss").count(),1);
  assert.equal(await page.locator(".wc-views .gain").count(),1);
  await page.locator('[data-sort="perDay"]').click();
  assert.equal(await page.locator(".watchTable tbody tr").nth(1).getAttribute("data-row"),"1");
  await fit();
  await click("rp1");assert.equal(await page.locator(".wc-perDay").count(),0);
  await page.unroute(url+"/api",history);await click("rp0");
  await click("rReload");await wait("#view:not([aria-busy]) #rOpen2");
  assert.equal(await page.locator(".wc-perDay").count(),0);
  await click("rksignals");await wait("#pick-rf0");
  assert.ok((await page.textContent("#rRows")).includes("آستانه"));
  assert.ok((await page.textContent("#rRows")).includes("بلند با توجه به مدت"));
  assert.equal(await page.locator("#rRows .rItem").count(),2);
  assert.equal(await page.locator("#rRows img").count(),0);
  await click("pick-rf0");await page.locator(".choiceSearch input").fill("شورت");
  await page.locator(".choiceSearch input").press("Enter");
  await page.waitForFunction(()=>document.querySelectorAll("#rRows .rItem").length===1);
  await click("rtideas");await wait("#ri0");
  await click("ri0");await wait("#topic");
  assert.equal(await page.inputValue("#topic"),"پات آدز");
  await click("nav6");await wait("#rtschedule");await click("rtschedule");
  await click("pick-rInterval");await page.locator(".choiceSearch input").fill("روزانه");
  await page.locator(".choiceSearch input").press("Enter");
  await page.check("#rWeekly");await click("rSave");
  await wait("#view:not([aria-busy]) #rSave");
  await click("theme");await click("lang");
  await wait("html[lang=en][data-theme=light] #rOpen2");
  await page.setViewportSize({width:375,height:810});
  for(const tab of ["list","discover","partners","ideas","schedule","videos"]){
   await click("rt"+tab);
   await fit();
   assert.equal(await page.locator("select:visible").count(),0);
  }
  if(process.env.SHOTS)await page.screenshot({path:"../work/rivals-mobile.png"});
  await click("rtlist");await click("pick-rOrder");await page.locator(".choiceSearch input").fill("subscribers");
  await page.locator(".choiceSearch input").press("Enter");
  assert.match(await page.inputValue("#rOrder"),/^subs-/);
  await click("rOpen2");await click("rd2");await wait("#rCancel");await click("rCancel");
  await wait("#rd2");assert.equal(await rows.count(),3);await click("rd2");await click("rConfirm");
  await page.waitForFunction(()=>!document.querySelector("#rOpen2"));
  assert.equal(await rows.count(),2);
  assert.deepEqual(errors,[]);
  console.log("OK · discovery, collaborations, add, scan, watchlist filters, sorting, score details, change type, cancel/confirm removal, labeling, ideas, content studio, schedule, EN/FA, dark/light, mobile");
 } catch(e) {console.error(errors,await page.textContent("#notice").catch(()=>""));throw e}
 finally{await browser.close();svc.kill()}
})().catch(err=>{svc.kill();console.error(err);process.exitCode=1})
