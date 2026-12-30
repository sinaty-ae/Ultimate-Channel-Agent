// Run from the project root using Playwright + Chrome. One local home per journey.
const {chromium}=require("playwright"),assert=require("node:assert/strict");
const {spawn}=require("node:child_process"),path=require("node:path");
async function run(browser,mode,width=1360,locale="fa-IR"){
 const svc=spawn("python",["-B","tests/serve_onboarding.py",mode],{windowsHide:true,stdio:["ignore","pipe","inherit"]});
 const ctx=await browser.newContext({locale,viewport:{width,height:width>820?830:844},timezoneId:"Europe/Stockholm"});
 const page=await ctx.newPage(),errors=[],outside=[],calls=[];
 page.on("pageerror",e=>errors.push(String(e)));
 page.setDefaultTimeout(4800);
 let url;
 const shot=async label=>{if(process.env.FD_SHOTS)await page.screenshot({path:path.join(process.env.FD_SHOTS,mode+"-"+label+".png")})};
 const fd=page.locator("#firstDraft"),btn=k=>fd.locator('[data-do="'+k+'"]').first(),click=k=>btn(k).click();
 const at=async name=>{
  await page.locator('#firstDraft[data-step="'+name+'"]').waitFor({timeout:mode==="local-model"?140000:5000});
  await page.evaluate(()=>document.fonts.ready);
  const overflow=await fd.evaluate(d=>d.scrollWidth-d.clientWidth);
  assert(overflow<=1,name+" overflows by "+overflow);
  await shot(name)
 };
 const field=k=>page.locator("#fd-"+k);
 async function store(){
  const title=await field("title").inputValue(),middle=await fd.locator("textarea").nth(1).inputValue();
  const shots=await fd.locator(".fdScene bdi").allTextContents();
  assert.equal(new Set(shots).size,3);
  assert(middle);assert(title);
  await click("save");await at("save");await click("store");await at("done");
  await click("project");await fd.waitFor({state:"detached"});
  await page.locator("#pdEdit").waitFor();
  await shot("project");
  const result=await page.evaluate(async()=>{
    const b=await call("production");
    const info=await call("production_open",{channel_id:data.profile.channel_id,id:b.cards[0].id});
    return {name:data.profile.slug,cards:b.cards.length,title:b.cards[0].title,script:info?.card?.script,notes:info?.card?.notes}
  });
  assert.match(result.name,/^studio-/);assert.equal(result.cards,1);assert.equal(result.title,title);
  assert.ok(result.script.includes(middle));
  for(const shot of shots)assert.ok(result.notes.includes(shot));
  await page.goto(url);await page.locator("#startGuide").waitFor();
  assert.equal(await fd.count(),0);assert.equal(await page.locator("#channel").inputValue(),result.name);
  assert.ok(await page.locator("#startGuide").isVisible());
  await page.waitForFunction(()=>document.querySelector("#shResume")!==null,undefined,{timeout:5000});
  await shot("home");
  await page.locator("#shResume").click();await page.locator("#pdEdit").click();
  assert.ok((await page.locator("#pd-script").inputValue()).includes(middle))
 }
 try{
  url=await new Promise((ok,no)=>{
   svc.stdout.on("data",b=>{const m=b.toString().match(/http:\/\/127\.0\.0\.1:\d+/);if(m)ok(m[0])});
   svc.on("exit",()=>no(Error("Fixture stopped")))
  });
  await ctx.route("**/*",route=>{
   const req=route.request();
   if(!req.url().startsWith(url+"/")){outside.push(req.url());return route.abort()}
   if(req.method()==="POST")calls.push(req.postDataJSON().action);
   return route.continue()
  });
  await page.goto(url);
  if(mode==="existing"){
   await page.locator("#startGuide").click();await at("welcome");await click("exit");
   await fd.waitFor({state:"detached"});assert.equal(await page.locator("#channel").inputValue(),"lab");
   await page.goto(url+"/#production");await page.locator("#view").waitFor();assert.equal(await fd.count(),0)
  }else{
   await at("welcome");
   assert(!calls.some(k=>k==="yt_connect"||k==="yt_refresh"||k==="welcome_connect"||k==="create"));
   if(mode==="light"){
    await click("sample");await at("draft");await click("back");await at("welcome");
    await click("locale");await page.click('[data-locale="fa"]');await page.locator('#firstDraft[lang="fa"]').waitFor();
   }
   await click("source");await at("source");
   if(["denied","youtube","empty","no-client"].includes(mode)){
    await click("youtube");await at("youtube");await click("connect");
    if(["denied","no-client"].includes(mode)){
     await fd.locator("#fdError:not([hidden])").waitFor();await click("intent");await at("intent");
     assert.equal(await page.evaluate(async()=> (await call("list")).length),1)
    }else if(mode==="empty"){
     await at("empty");await click("intent");await at("intent")
    }else{
     await at("insights");assert.match(await fd.innerText(),/Understanding facts/);
     assert.equal(calls.filter(s=>s==="welcome_connect").length,1);await click("suggest");
     await at("brief");await click("generate");await at("draft");await store()
    }
   }else if(mode==="csv"){
    await click("import");await at("import");await field("name").fill("کلاس رسانه");
    await field("start").fill("2026-03-16");await field("end").fill("2026-03-17");
    const file=text=>fd.locator("#fdFile").setInputFiles({name:"studio.csv",mimeType:"text/csv",buffer:Buffer.from(text)});
    await file("Video title,Impressions\nBroken,10");await click("preview");
    await fd.locator("#fdError:not([hidden])").waitFor();assert.match(await fd.locator("#fdError").innerText(),/بازدید/);
    await file("Video title,Views\nخبر قدیمی,121\n<video>خبر جدید,755\nمقایسه,203");await click("preview");await at("review");
    assert.equal(await fd.locator("video").count(),0);
    assert.equal(await page.evaluate(async()=> (await call("list")).length),1);
    await click("commit");await at("insights");await click("suggest");await at("brief");
    assert.match(await field("topic").inputValue(),/خبر جدید/);
    await click("generate");await at("draft");
    assert.equal(await fd.locator("video").count(),0);
    assert.match(await fd.locator(".fdScene bdi").first().innerText(),/<video>/);
    await store()
   }else{
    await click("intent");await at("intent");
    await click(mode==="light"?"city":mode==="lesson"?"media":"shoe");await at("brief");
    const offline=["no-model","recheck"].includes(mode);
    if(offline)await btn("recheck").waitFor();
    else assert(await btn("generate").isDisabled());
    if(mode==="local-model"||mode==="custom"){
     await field("topic").fill("یک کیف پارچه‌ای با دو جیب برای خریدهای روزانه");
     await field("goal").fill("تو کدوم وسایلت رو توی جیب دوم می‌ذاری؟");
    }else await click("example");
    if(mode==="light")assert.equal(await field("language").inputValue(),"sv");
    const topic=await field("topic").inputValue();
    assert(!calls.includes("welcome_script"));
    if(mode==="recheck"){
     await click("recheck");await btn("generate").waitFor();
     assert.equal(await field("topic").inputValue(),topic)
    }
    if(["template","switch"].includes(mode)){
     await click("method");await at("method");
     assert.match(await field("model").inputValue(),/qwen/i);
     if(mode==="switch"){await field("model").selectOption("other-local");await click("useModel")}
     else await click("template");
     await at("brief")
    }
    if(mode==="no-model"){
     assert.equal(await btn("generate").count(),0);
     await click("fallback")
    }else{
     if(!["template","switch"].includes(mode)){
      await fd.locator("#fdMethod .fdBadge").waitFor();
      assert.match(await fd.locator("#fdMethod .fdBadge").innerText(),/qwen/i)
     }
     await click("generate")
    }
    if(["fallback","unsourced"].includes(mode)){
     await fd.locator("#fdError:not([hidden])").waitFor();
     if(mode==="unsourced")assert.match(await fd.locator("#fdError").innerText(),/مقدار یا مدتی/);
     assert.equal(await field("topic").inputValue(),topic);
     assert.equal(await fd.locator("textarea").count(),0);
     await click("fallback")
    }
    if(mode==="slow"){
     await shot("waiting");await click("useTemplateNow");await at("draft");
     await page.waitForTimeout(2200);
     assert.notEqual(await field("title").inputValue(),"Late result")
    }
    if(mode==="local-model")await fd.locator("textarea,#fdError:not([hidden])").first().waitFor({timeout:255000});
    if(mode==="local-model")assert.equal(await fd.locator("#fdError:not([hidden])").count(),0);
    await at("draft");assert.equal(await fd.locator("textarea").count(),3);
    assert.equal(calls.filter(s=>s==="welcome_script").length,["no-model","template"].includes(mode)?0:1);
    if(mode==="local-model"){
     const body=await fd.locator("textarea").nth(1).inputValue();
     const shots=await fd.locator(".fdScene bdi").allTextContents();
     assert.match(body,/کیف|جیب/);
     assert.match(shots.join(" "),/کیف|جیب/);
     console.log("Generated locally",body,shots)
    }
    if(mode==="custom"){
     assert.equal(await fd.locator(".fdArt").count(),0);
     assert.match(await fd.locator(".fdPoster").innerText(),/کیف/);
     assert.match(await fd.locator("textarea").first().inputValue(),/دو جیب/);
     assert.match(await fd.locator("textarea").last().inputValue(),/جیب دوم/);
     assert(!calls.includes("yt_refresh"));
     for(const shot of await fd.locator(".fdScene bdi").allTextContents())assert.match(shot,/دو جیب/);
    }
    if(mode==="light"){
     assert.equal(await fd.getAttribute("lang"),"fa");
     assert.match(await field("title").inputValue(),/Stockholm/);
     assert.match(await fd.locator("textarea").last().inputValue(),/Var i din stad/)
    }
    await fd.locator("textarea").nth(1).fill("یک متن ویرایش‌شده برای آزمون روی دستگاه.");
    if(mode==="topic"){
     await click("edit");await at("brief");
     await field("topic").fill("تغییر آزمایشی");
     await click("method");await at("method");await click("template");await at("brief");
     await click("resumeEdits");await at("draft");
     assert.match(await fd.locator(".fdKicker").innerText(),/qwen/i);
     assert.match(await fd.locator("textarea").nth(1).inputValue(),/ویرایش‌شده/);
    }
    await store()
   }
  }
  assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
  console.log("PASS",mode,width,locale,calls.filter(x=>x.startsWith("welcome_")||x==="yt_refresh"||x==="production_update").join(" "))
 }catch(e){
  await shot("error").catch(()=>{});
  console.error("FAIL",mode,errors,"step",await fd.getAttribute("data-step",{timeout:300}).catch(()=>"-"),
    await page.locator("#fdError,#notice").allTextContents().catch(()=>[]),calls.slice(-6));
  throw e
 }finally{
  if(url)await page.evaluate(async()=>{window.onbeforeunload=null;await call("stop")}).catch(()=>{});
  await ctx.close();if(svc.exitCode===null){await Promise.race([new Promise(r=>svc.on("exit",r)),new Promise(r=>setTimeout(r,1400))]);if(svc.exitCode===null)svc.kill()}
 }
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,headless:true});
 try{
  const variants={topic:[1360,"fa-IR"],csv:[390,"fa-IR"],youtube:[1360,"en-US"],empty:[360,"fa-IR"],denied:[1280,"fa-IR"],"no-client":[320,"en-US"],existing:[1360,"fa-IR"],light:[390,"en-US"],fallback:[1360,"fa-IR"]};
   variants.slow=[390,"fa-IR"];variants.custom=[1360,"fa-IR"];variants.lesson=[1360,"fa-IR"];
   variants["no-model"]=[360,"fa-IR"];variants.recheck=[390,"en-US"];variants.unsourced=[390,"fa-IR"];
   variants.template=[1360,"fa-IR"];variants.switch=[1360,"en-US"];
  for(const name of (process.argv.length>2?process.argv.slice(2):Object.keys(variants))){
   try{await run(browser,name,...(variants[name]||[]))}catch(e){console.error(e.message.slice(0,480),e.stack.split("\n").filter(x=>x.includes("ui-onboarding")).slice(-3));process.exitCode=1}
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
