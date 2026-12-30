// Real Chromium with an isolated home. All page requests are restricted to this fixture.
const {chromium}=require("playwright"),assert=require("node:assert/strict");
const {spawn}=require("node:child_process");
const tags=["fa","en","de","es","sv","zh-Hans","nb","fi","da","fr","pt-BR","ja","ar"];
(async()=>{
 const server=spawn("python",["-B","tests/serve_onboarding.py","topic"],{windowsHide:true,stdio:["ignore","pipe","inherit"]});
 let browser,page;
 const errors=[],actions=[];
 try{
  const url=await new Promise((ok,no)=>{
   server.stdout.on("data",b=>{const m=b.toString().match(/http:\/\/127\.0\.0\.1:\d+/);if(m)ok(m[0])});
   server.once("exit",()=>no(Error("Fixture stopped")))
  });
  browser=await chromium.launch({executablePath:process.env.CHROME||undefined,headless:true});
  page=await browser.newPage({locale:"sv-SE",viewport:{width:390,height:844}});
  page.setDefaultTimeout(5200);
  page.on("pageerror",err=>errors.push(err.message));
  await page.route("**/*",route=>{
   const req=route.request();
   if(!req.url().startsWith(url+"/")){errors.push(req.url());return route.abort()}
   if(req.method()==="POST")actions.push(req.postDataJSON().action);
   return route.continue()
  });
  const click=k=>page.locator('#firstDraft [data-do="'+k+'"]').first().click();
  const select=async(tag,guide=false)=>{
   const previous=await page.evaluate(()=>uiLocale.choice);
   if(guide)await click("locale");else await page.click("#lang");
   const button=page.locator('#languagePicker [data-locale="'+tag+'"]');
   assert.equal(await page.locator("#languagePicker [data-locale]").count(),tags.length+1);
   const persist=previous!==tag?page.waitForResponse(r=>r.request().method()==="POST"&&r.request().postDataJSON().action==="interface_language"):null;
   await button.click();
   if(persist)assert.ok((await persist).ok());
   await page.waitForFunction(t=>uiLocale.choice===t,tag)
  };
  const overflow=async selector=>{
   const px=await page.locator(selector).evaluate(el=>el.scrollWidth-el.clientWidth);
   assert(px<=1,selector+" overflow "+px+"px")
  };
  await page.goto(url);
  await page.locator('#firstDraft[lang="sv"]').waitFor();
  assert.match(await page.innerText("#fdTitle"),/Din nästa video/);
  const detected=await page.evaluate(()=>["no-NO","nb-NO","zh-CN","pt","ar-EG","ja-JP","de-AT","xx","fr-CA"].map(l=>uiLocale.detect([l])));
  assert.deepEqual(detected,["nb","nb","zh-Hans","pt-BR","ar","ja","de","en","fr"]);
  await click("locale");await overflow("#languagePicker");await page.keyboard.press("Escape");
  assert.equal(await page.evaluate(()=>uiLocale.choice),"auto");
  for(const tag of tags){
   await select(tag,true);
   await page.locator('#firstDraft[lang="'+tag+'"]').waitFor();
   await overflow("#firstDraft");
   const values=await page.evaluate(()=>({
    dir:document.dir,html:document.documentElement.lang,name:finder.pageTitles()[0],title:document.querySelector("#fdTitle").innerText,
    n:nf(12000.3),wanted:new Intl.NumberFormat(uiLocale.tag).format(12000.3),
    error:uiLocale.message("درخواست نامعتبر یا ناقص است. / Invalid or incomplete request.")
   }));
   assert.equal(values.html,tag);assert.equal(values.dir,["fa","ar"].includes(tag)?"rtl":"ltr");
   assert.equal(values.n,values.wanted);
   if(tag!=="en"){
    assert.notEqual(values.name,"Overview");
    assert(!values.title.includes("Your next video"));
    assert.notEqual(values.error,"Invalid or incomplete request.")
   }
  }
  console.log("PASS browser detection, 13 locales, keyboard cancel, mobile guide, numbers and direction");
  await click("source");await click("intent");await click("shoe");
  const topic=page.locator("#fd-topic");
  await topic.fill("Keep me · مثال");
  const chosen=await page.inputValue("#fd-language");
  await select("de",true);
  await page.locator('#firstDraft[lang="de"]').waitFor();
  assert.equal(await topic.inputValue(),"Keep me · مثال");
  assert.equal(await page.inputValue("#fd-language"),chosen);
  page.on("dialog",d=>d.accept());
  await click("exit");await page.locator("#firstDraft").waitFor({state:"detached"});
  await page.setViewportSize({width:1400,height:940});
  await page.reload();await page.locator('html[lang="de"] #startGuide').waitFor();
  assert.equal(await page.evaluate(()=>uiLocale.choice),"de");
  const profile=await page.evaluate(()=>profiles.find(p=>p.slug===slug).lang);
  for(const tag of tags){
   await select(tag);
   assert.equal(await page.evaluate(()=>data.profile.lang),profile);
   assert.equal(await page.evaluate(()=>document.documentElement.lang),tag);
   const safe=await page.evaluate(()=>{
    const userTitle='Example <clip> @1 · 42';
    const label=uiLocale.format("Channel marked as @1",userTitle);
    return label.includes(userTitle)&&uiLocale.text(userTitle)===userTitle&&
      new Intl.DateTimeFormat(uiLocale.dateLocale).resolvedOptions().calendar==="gregory";
   });
   assert(safe,tag+" altered title or calendar");
   await overflow("html");
   await page.click("#quickOpen");
   const query=await page.evaluate(()=>finder.pageTitles()[5]);
   await page.locator("#quickDialog input").first().fill(query);
   await page.getByRole("option").filter({hasText:query}).first().waitFor();
   await page.keyboard.press("Escape");
  }
  await select("auto");
  await page.locator('html[lang="sv"] #startGuide').waitFor();
  assert.deepEqual(errors,[]);
  assert(!actions.some(v=>/^(yt_|ai_(?!catalog$)|welcome_connect|profile|create|content_publish)/.test(v)),[...new Set(actions)].join(", "));
  console.log("PASS manual selection, reload, local search, profile and draft language preserved, automatic reset, offline only")
 }catch(e){
  console.error(errors,actions.slice(-5));
  if(page)console.error(await page.locator("#fdError,#notice").allTextContents().catch(()=>[]));
  throw e
 }finally{
  if(page)await page.evaluate(()=>call("stop")).catch(()=>{});
  if(browser)await browser.close();
  if(server.exitCode===null)server.kill()
 }
})().catch(err=>{console.error(err);process.exitCode=1});
