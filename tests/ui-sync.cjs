// Offline, on Windows. The separate Python fixture replaces all Google calls.
const {chromium}=require("playwright"),assert=require("node:assert/strict");
const svc=require("node:child_process").spawn("python",["-B","tests/serve_fixture.py"],{windowsHide:true,stdio:["ignore","pipe","inherit"]});
(async()=>{
 const url=await new Promise((resolve,reject)=>{
  svc.stdout.on("data",b=>{const m=b.toString().match(/http:\/\/127\.0\.0\.1:\d+/);if(m)resolve(m[0])});
  svc.on("exit",()=>reject(Error("Fixture stopped")));
 });
 const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,headless:true});
 try {
  const page=await browser.newPage({viewport:{width:1360,height:910}});
  page.setDefaultTimeout(7500);
  const errors=[];
  page.on("pageerror",e=>errors.push(String(e)));
  await page.route("**/*",route=>route.request().url().startsWith(url+"/")?route.continue():route.abort());
  await page.goto(url);
  const click=id=>page.locator("#"+id).click();
  const wait=async q=>{await page.waitForSelector(q);assert.equal(await page.textContent("#notice"),"")};
  await wait("#ytConnect");await click("ytConnect");await wait("#ytRefresh");
  assert.match(await page.textContent(".stats"),/۳۰۰/);
  assert.match(await page.textContent(".stats"),/۱۲/);
  // Channel snapshots and period gains must never share a card.
  assert.equal(await page.locator("#currentPanel .total").count(),3);
  assert.match(await page.textContent("#currentPanel .total strong"),/۱۲۳/);
  assert.match(await page.textContent("#periodPanel [data-metric=net]"),/\+۱۲/);
  assert.equal(await page.locator("#currentPanel .sectionLine time[datetime]").count(),1);
  await page.click("#currentSources summary");await wait("#currentSources article");
  assert.match(await page.textContent("#currentSources article"),/۱۲۳/);
  await click("refreshLocalCounters");
  await page.waitForFunction(()=>document.querySelector("#counterReadStatus")?.innerText.includes("تازه"));
  assert.match(await page.textContent("#periodPanel [data-metric=net]"),/\+۱۲/);
  await page.click("#currentSources summary");
  assert.equal(await page.locator("#periodPanel .observed time[datetime]").count(),1);
  assert.equal(await page.locator(".lag").getAttribute("data-through"),"2026-03-17");
  assert.match(await page.textContent(".through"),/۱۷ مارس ۲۰۲۶/);
  await page.evaluate(()=>document.fonts.ready);
  assert.equal(await page.evaluate(()=>[...document.fonts].filter(f=>f.family==="Vazirmatn"&&f.status==="loaded").length),4);
  for(const metric of ["net","hours","likes","views"]){
   await page.click("[data-metric="+metric+"]");
   assert.equal(await page.locator("#dailyChart").getAttribute("data-key"),metric);
   assert.equal(await page.locator('[aria-pressed=true][data-metric]').count(),1);
   await page.locator("#dailyChart").press("End");
   assert.equal(await page.locator("#dailyChart").getAttribute("aria-valuenow"),"1")
  }
  await page.locator(".source").first().click();
  assert.match(await page.textContent(".ring b"),/۲۰/);
  await page.locator(".source").first().click();
  assert.match(await page.textContent(".ring b"),/۳۰۰/);
  // Exercise the common picker through the same controls used on screen.
  const search=page.locator(".choiceSearch input");
  const rows=page.locator("#choiceList [role=option]");
  const checked=new Set();
  async function openPicker(id){
   await click("pick-"+id);
   assert.equal(await page.locator("select:visible").count(),0);
   assert.equal(await page.locator("#choiceBox").count(),1);
   assert.ok(await search.evaluate(el=>el===document.activeElement));
   assert.equal(await rows.count(),await page.locator("#"+id+" option").count());
   checked.add(id)
  }
  async function choose(id,q,value){
   await openPicker(id);
   await search.fill(q);
   assert.ok(await rows.count()>0,id+" did not match "+q);
   await search.press("Enter");
   assert.equal(await page.locator("#choiceBox").count(),0);
   assert.equal(await page.inputValue("#"+id),value)
  }
  await openPicker("channel");
  await search.fill("STUDIO lab");
  assert.equal(await rows.count(),1);
  await search.press("Escape");
  assert.ok(await page.locator("#pick-channel").evaluate(el=>el===document.activeElement));
  await openPicker("window");
  await search.fill("۲۰۲۶-۰۳-۱۶");
  assert.equal(await rows.count(),1);
  await search.press("Escape");
  await openPicker("ytPeriod");
  await search.fill("no-results");
  assert.equal(await rows.count(),0);
  assert.ok(await page.isVisible(".choiceEmpty"));
  await search.press("Enter");
  await page.click(".clearChoice");
  assert.equal(await rows.count(),4);
  for(const key of ["End","Home","ArrowUp","ArrowDown"]){
   await search.press(key);
   assert.equal(await page.locator(".choiceRow.current").count(),1);
   assert.equal(await search.getAttribute("aria-activedescendant"),await page.locator(".choiceRow.current").getAttribute("id"))
  }
  await search.press("Escape");
  assert.equal(await page.inputValue("#ytPeriod"),"28");
  await choose("ytPeriod","دلخواه","custom");
  assert.ok(await page.isVisible("#ytFrom"));
  await choose("ytPeriod","28","28");
  assert.ok(await page.isHidden("#ytFrom"));
  await openPicker("ytOther");
  await search.fill("۲۰۲۶");
  assert.ok(await rows.count()>0);
  await search.press("Escape");
  // A missing thumbnail must leave the video selectable.
  await openPicker("ytVideo");
  assert.ok(await rows.first().locator(".videoThumb").isVisible());
  await search.fill("عنوان");
  assert.ok(await rows.count()>0);
  assert.equal(await page.locator("#choiceList video").count(),0);
  await page.locator(".dismissChoice").click();
  await page.locator(".setup>summary").click();
  await openPicker("ytDays");
  await search.fill("٩٠");
  await rows.click();
  assert.equal(await page.inputValue("#ytDays"),"90");
  await openPicker("ytInterval");
  await search.press("Escape");
  assert.ok(await page.isVisible(".setup[open]"));
  await page.keyboard.press("Escape");
  assert.ok(await page.isHidden(".setup[open]"));
  await click("nav2");
  await choose("axis","ثانيه","seconds");
  await choose("unit","۰–۱+","ratio");
  await click("nav5");
  await choose("plang","English","en");
  await choose("fallback","ويديو","long");
  page.once("dialog",d=>d.dismiss());
  await click("new");assert(await page.isVisible("#profilePending"));assert.equal(await page.inputValue("#plang"),"en");
  page.once("dialog",d=>d.accept());
  await click("new");await wait("#slug");
  await choose("plang","انگليسي","en");
  page.once("dialog",d=>d.accept());
  await click("new");await wait("#metrics");
  await click("nav0");await wait("#currentPanel");
  assert.equal(checked.size,11);
  for(const width of [320,390,740,901,1360,1985]){
   await page.setViewportSize({width,height:900});
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"Overflow "+width);
   await openPicker("ytPeriod");
   assert.equal(await page.isVisible("#choiceBox.sheet"),width<=600);
   if(width<=600){
    const position=()=>search.evaluate(el=>el.offsetTop+el.closest("#choiceBox").offsetTop);
    const before=await position();
    await search.fill("90");
    assert.equal(await position(),before)
   }
   assert.ok(await page.locator("#choiceBox").evaluate(el=>{
    const rect=el.getBoundingClientRect();
    return rect.left>=0&&rect.right<=innerWidth&&rect.top>=0&&rect.bottom<=innerHeight+1
   }));
   await search.press("Escape")
  }
  assert.deepEqual(errors,[]);
  await click("ytRefresh");await wait("#ytCompare");
  await click("ytCompare");await wait("#result tr");
  await click("ytAnalysis");await wait(".review table");
  await click("backOverview");
  await click("ytCurve");await wait("#result svg");
  await click("ytComments");await wait("#result p");
  await page.getByText("hi <script>test</script>",{exact:true}).waitFor();
  assert.equal(await page.locator("#result script").count(),0);
  await page.locator(".ytPanel summary").first().click();
  await choose("ytInterval","هر ساعت","60");await click("ytSchedule");
  await page.locator(".ytPanel summary").first().click();
  assert.equal(await page.inputValue("#ytInterval"),"60");
  await page.setViewportSize({width:390,height:840});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await click("lang");await wait("html[lang=en] #ytRefresh");
  await page.locator(".ytPanel summary").first().click();
  page.on("dialog",d=>d.accept());
  await click("ytRemove");await page.locator("#ytRefresh").waitFor({state:"detached"});await wait("#ytConnect");
  assert.equal(await page.locator("#ytRefresh").count(),0);
  assert.equal(await page.locator(".stats").count(),1);
  assert.deepEqual(errors,[]);
  console.log("OK - all 11 searchable selectors, offline OAuth UI, refresh, attribution, comparison, review, retention, comments, auto, FA/EN, mobile and disconnect");
  await click("stop");
  await page.getByText(/Stopped\./).waitFor();
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1}).finally(()=>svc.kill())
