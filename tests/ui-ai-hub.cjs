// Real browser and disposable Windows storage, only the outbound service is simulated.
const {chromium}=require("playwright"),assert=require("node:assert/strict");
const {spawn}=require("node:child_process"),path=require("node:path");
(async()=>{
 const svc=spawn("python",["-B","tests/serve_onboarding.py","ai-hub"],{windowsHide:true,stdio:["ignore","pipe","inherit"]});
 let browser,page,url;
 const errors=[],approved=[],key="offline-placeholder-key";
 const shot=async label=>{if(process.env.FD_SHOTS)await page.screenshot({path:path.join(process.env.FD_SHOTS,"hub-"+label+".png")})};
 try{
  url=await new Promise((ok,no)=>{
   svc.stdout.on("data",b=>{const m=b.toString().match(/http:\/\/127\.0\.0\.1:\d+/);if(m)ok(m[0])});
   svc.on("exit",()=>no(Error("Fixture stopped")))
  });
  browser=await chromium.launch({executablePath:process.env.CHROME||undefined,headless:true});
  const ctx=await browser.newContext({locale:"fa-IR",viewport:{width:1360,height:840}});
  await ctx.route("**/*",route=>{
   const req=route.request();
   if(!req.url().startsWith(url+"/")){errors.push("nonlocal");return route.abort()}
   if(req.method()==="POST"){
    const {action,data}=req.postDataJSON();
    if(data?.ai_ticket)approved.push(action);
    if(action!=="ai_configure"&&req.postData().includes(key))errors.push("credential")
   }
   return route.continue()
  });
  page=await ctx.newPage();
  page.setDefaultTimeout(5600);
  page.on("pageerror",e=>errors.push(e.stack||String(e)));
  page.on("dialog",d=>d.accept());
  const loc=x=>page.locator(x),click=x=>loc(x).click(),wait=x=>loc(x).first().waitFor();
  const hub=k=>click('#aiHub [data-ah="'+k+'"]'),guide=k=>loc('#firstDraft [data-do="'+k+'"]').first().click();
  const fits=async()=>assert.ok(await loc("#aiHub").evaluate(el=>el.clientWidth>=el.scrollWidth-1));
  const checkMarks=async()=>{
   assert.equal(await loc("#aiHub .ahRow .ahMark svg").count(),4);
   assert.equal(await loc("#aiHub .ahRow .ahMark img").count(),0);
   for(const name of ["OpenAI","Anthropic","Google"])assert.ok((await loc("#aiHub").innerText()).includes(name));
  };
  const idle=()=>wait("#aiHub .ahContent:not([inert])");
  await page.goto(url);await click("#shModels");await wait("[data-ah=edit-openai]");
  await page.evaluate(()=>document.fonts.ready);await checkMarks();await shot("connections");await fits();
  assert.equal(await loc("#aiHub .ahCard").count(),4);
  assert.deepEqual(await loc("#aiHub .ahRow small bdi").allTextContents().then(labels=>labels.slice(-3)),
   ["GPT-6.3 Astra","Claude Opus 5.6","Gemini 4 Carbon"]);
  for(const name of ["openai","anthropic","gemini"]){
   await hub("edit-"+name);
   if(name==="openai"){
    assert.equal(await loc("#ahPreset").inputValue(),"gpt-6.3-astra");
    await loc("#ahPreset").selectOption("custom");await loc("#ahModel").fill("gpt-example");
    await loc("#ahPreset").selectOption("gpt-6.2-sol");
    assert.equal(await loc("#ahModel").inputValue(),"gpt-6.2-sol");
    assert.ok(await loc("#ahModel").isHidden());
    await shot("edit")
   }
   await loc("#ahKey").fill(key);
   assert.equal(await loc("#ahKey").getAttribute("type"),"password");
   await hub("save");await idle();await wait("[data-ah=probe]");
   assert.equal(await loc("#ahKey").inputValue(),"");
   if(name==="openai"){
    await hub("probe");await wait(".ahReview");await shot("consent");
    assert.ok(!(await loc(".ahReview").innerText()).includes(key));
    assert.match(await loc(".ahReview").innerText(),/api.openai.com/);
    assert.match(await loc(".ahReview").innerText(),/gpt-6\.2-sol/);
    await click(".ahReview [data-cancel]");await idle();assert.equal(approved.length,0)
   }
   await hub("probe");await click(".ahReview [data-send]");await idle();
   assert.match(await loc("#ahStatus").innerText(),/پاسخ داد|answered/)
  }
  assert.equal(approved.length,3);
  assert.ok(!(await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage]))).includes(key));
  await hub("tab-routing");await loc("#ah-guide").selectOption("@openai");
  await loc("#ah-ask").selectOption("@anthropic");await loc("#ah-comments").selectOption("@gemini");
  await hub("routes");await idle();await shot("routing");
  await hub("tab-compare");await hub("run");await wait(".ahReview");
  assert.equal(await loc(".ahPayload section").count(),3);
  await click(".ahReview [data-cancel]");await idle();assert.equal(approved.length,3);
  await hub("run");await click(".ahReview [data-send]");await idle();
  assert.equal(approved.length,6);assert.equal(await loc("#aiHub .ahGrid b").count(),4);
  assert.equal(await loc("#aiHub .ahGrid em").count(),0);
  assert.match(await loc("#aiHub .ahGrid").innerText(),/<em>anthropic/);
  await shot("comparison");
  await page.setViewportSize({width:360,height:800});await fits();
  await hub("tab-models");await hub("edit-openai");await fits();await shot("mobile");
  await hub("tab-usage");await fits();await shot("usage");
  const counts=await page.evaluate(async()=> (await call("ai_catalog")).providers.map(p=>p.usage.requests));
  assert.deepEqual(counts,[2,2,2]);
  await page.setViewportSize({width:1360,height:840});await hub("close");
  await page.reload();await click("#theme");await wait("#shModels");await click("#lang");await page.click('[data-locale="en"]');
  await page.waitForFunction(()=>document.querySelector("#shModels")?.textContent.includes("AI Hub"));
  await click("#shModels");await wait("[data-ah=edit-openai]");await fits();
  assert.equal(await loc("#aiHub").getAttribute("dir"),"ltr");
  await checkMarks();assert.match(await loc("#aiHub").innerText(),/GPT-6\.2 Sol/);
  await shot("light");await hub("tab-compare");await loc("#ahCase").selectOption("lesson");
  await hub("run");await wait(".ahReview");await click(".ahReview [data-send]");await idle();
  assert.equal(await loc("#aiHub .ahGrid b").count(),4);assert.equal(approved.length,9);
  await hub("tab-models");await hub("operations");
  await wait("#caNotify");await click('[data-lab="ask"]');await wait("#caHub");
  assert.match(await loc("#caSelected").innerText(),/Claude/);
  await click('[data-cloud="@openai"]');await click('[data-lab="comments"]');
  assert.match(await loc("#caSelected").innerText(),/Gemini/);
  await click('[data-lab="ask"]');assert.match(await loc("#caSelected").innerText(),/GPT/);
  await click("#caHub");await hub("close");await wait("#caQuestion");await page.keyboard.press("Escape");
  await click("#startGuide");for(const k of ["source","intent","shoe","example"])await guide(k);
  await guide("generate");await wait(".ahReview");await click(".ahReview [data-cancel]");
  await wait("#fdError:not([hidden])");assert.equal(approved.length,9);
  await guide("generate");await click(".ahReview [data-send]");await wait("#fd-title");
  assert.equal(await loc("#fd-title").inputValue(),"<em>openai</em>");
  assert.equal(approved.length,10);assert.deepEqual(errors,[]);
  // Keep the real user's selections and history out of the route matrix.
  await page.reload();await click("#shModels");await wait("[data-ah=tab-routing]");
  const routes=["guide","craft","ask","comments"];
  const models=[["local","qwen-offline-test"],["@openai","GPT-6.2 Sol"],["@gemini","Gemini 4 Carbon"]];
  for(const [choice,label] of models){
   const writer=choice==="local"?"qwen":choice.slice(1);
   const sendIfCloud=async()=>{
    if(choice==="local")return;
    await wait(".ahReview");
    assert.match(await loc(".ahReview").innerText(),writer==="gemini"?/generativelanguage/:/api.openai.com/);
    await click(".ahReview [data-send]")
   };
   await hub("tab-routing");
   for(const name of routes)await loc("#ah-"+name).selectOption(choice);
   await hub("routes");await idle();
   for(const name of routes)assert.equal(await loc("#ah-"+name).inputValue(),choice);
   await hub("tab-models");await hub("operations");await wait("#caNotify");
   for(const name of ["ask","craft","comments"]){
    await click('[data-lab="'+name+'"]');
    assert.equal(await loc("#caSelected").innerText(),label);
    if(!await loc("[data-llm]").count()){await click("#caModels");await wait("[data-llm]")}
    if(name==="ask"){
     await loc("#caQuestion").fill("Suggest a different opening about light.");
     await click("#caAsk");await sendIfCloud();await wait("#caThread article");
     assert.ok((await loc("#caThread").innerText()).includes(writer+" try the lighting"))
    }else if(name==="craft"){
     await loc("#caSubject").fill("Light");await loc("#caFacts").fill("Use a window.\nCheck the light.");
     await click("#caCraft");await sendIfCloud();await wait("#caVersion0");
     assert.ok((await loc("#caScene").innerText()).includes(writer+" use a window"))
    }else{
     await loc("#caComments").fill("How do I use light?");
     await click("#caAnalyze");await click("[data-reply]");await sendIfCloud();await wait("#caReply0 p");
     assert.ok((await loc("#caReply0").innerText()).includes(writer+" thanks"))
    }
    for(const [model,selected] of models){
     const button=loc(model==="local"?'[data-llm="0"]':'[data-cloud="'+model+'"]');
     if(await button.getAttribute("aria-pressed")!=="true")await button.click();
     assert.equal(await button.getAttribute("aria-pressed"),"true");
     assert.equal(await loc("#caSelected").innerText(),selected)
    }
    await click("#caHub");await wait("[data-ah=tab-routing]");await hub("close");
    assert.equal(await loc("#caSelected").innerText(),"Gemini 4 Carbon")
   }
   await click('[data-lab="craft"]');await loc("#caSubject").fill("Light");
   await loc("#caFacts").fill("Use a window.\nCheck the light.");
   const previous=await loc("#caVersion0").elementHandle();
   await click("#caCraft");await wait(".ahReview");assert.match(await loc(".ahReview").innerText(),/generativelanguage/);
   await click(".ahReview [data-send]");await previous.waitForElementState("hidden");await wait("#caVersion0");
   assert.equal(await loc("#caVersion0").innerText(),"gemini-4-carbon");
   assert.doesNotMatch(await loc("#caVersion1").innerText(),/<bdi>/);
   await click("#caClose");await page.reload();await click("#startGuide");
   for(const k of ["source","intent","shoe","example","method"])await guide(k);
   await wait("#fd-model");assert.equal(await loc("#fd-model").inputValue(),choice==="local"?label:choice);
   for(const [m,id] of models){
    const value=m==="local"?id:m;
    await loc("#fd-model").selectOption(value);assert.equal(await loc("#fd-model").inputValue(),value)
   }
   await loc("#fd-model").selectOption(choice==="local"?label:choice);
   await guide("useModel");await guide("generate");await sendIfCloud();await wait("#fd-title");
   if(choice==="local")assert.doesNotMatch(await loc("#fd-title").inputValue(),/<em>/);
   else assert.equal(await loc("#fd-title").inputValue(),"<em>"+writer+"</em>");
   await page.reload();await click("#shModels");await wait("[data-ah=tab-routing]")
  }
  assert.equal(approved.length,21);assert.deepEqual(errors,[]);
  // A transient failure must never resubmit the successful responses, including
  // the local result. Retry only after a new review, even on a previously seen case.
  await hub("tab-compare");await loc("#ahCase").selectOption("story");
  await loc('[data-pid="anthropic"]').uncheck();
  await page.route("**/api",async route=>{
   const req=route.request(),{action,data}=req.postDataJSON();
   if(action==="ai_sample"&&data.model==="@gemini"&&data.ai_ticket){
    return route.fulfill({status:400,json:{error:"AI_SERVICE"}})
   }
   return route.fallback()
  });
  await hub("run");await click(".ahReview [data-send]");await idle();
  assert.equal(await loc("#aiHub .ahGrid b").count(),2);
  assert.deepEqual(await loc("[data-pid]:checked").evaluateAll(els=>els.map(e=>e.dataset.pid)),["gemini"]);
  assert.match(await loc("#ahStatus").innerText(),/failed|بی‌نتیجه/);
  await page.unroute("**/api");
  await hub("run");await wait(".ahReview");
  assert.equal(await loc(".ahPayload section").count(),1);
  await click(".ahReview [data-send]");await idle();
  assert.equal(await loc("#aiHub .ahGrid b").count(),3);
  assert.equal(await loc("[data-pid]:checked").count(),0);
  await hub("tab-models");await hub("edit-gemini");
  await loc("#ahPreset").selectOption("gemini-3.5-flash-lite");await hub("save");await idle();
  await hub("tab-compare");assert.equal(await loc("#aiHub .ahGrid b").count(),2);
  assert.match(await loc("#aiHub .ahGrid").innerText(),/Gemini 3\.5 Flash-Lite/);
  assert.deepEqual(errors,[]);
  console.log("PASS partial comparison, selective retry, stale output cleared on model change");
  console.log("PASS three writers x four tools, saved routes, per-tab choices, closing without saving, draft labels");
  console.log("PASS offline hub, all adapters, approval, cancellation, routing, comparison, usage, mobile, guide, assistant")
 }catch(e){
  if(page){await shot("error").catch(()=>{});console.error(errors,await page.locator("#ahStatus,#fdError").allTextContents())}
  throw e
 }finally{
  if(page)await page.evaluate(async()=>{window.onbeforeunload=null;await call("stop")}).catch(()=>{});
  if(browser)await browser.close();
  if(svc.exitCode===null){await Promise.race([new Promise(r=>svc.on("exit",r)),new Promise(r=>setTimeout(r,1400))]);if(svc.exitCode===null)svc.kill()}
 }
})().catch(err=>{console.error(err);process.exitCode=1});
