// Check navigation, layout and script language with a single disposable Persian channel.
const {chromium}=require("playwright"),assert=require("node:assert/strict");
const {spawn}=require("node:child_process");
(async()=>{
 const server=spawn("python",["-B","tests/serve_onboarding.py","ai-hub"],{windowsHide:true,stdio:["ignore","pipe","inherit"]});
 let browser,page;
 const errors=[];
 try{
  const url=await new Promise((ok,no)=>{
   server.stdout.on("data",b=>{const m=b.toString().match(/http:\/\/127\.0\.0\.1:\d+/);if(m)ok(m[0])});
   server.once("exit",()=>no(Error("Fixture stopped")))
  });
  browser=await chromium.launch({executablePath:process.env.CHROME||undefined,headless:true});
  page=await browser.newPage({locale:"fr-CA",viewport:{width:1350,height:840}});
  page.setDefaultTimeout(7500);
  page.on("pageerror",err=>errors.push(err.message));
  await page.route("**/*",route=>{
   const request=route.request();
   if(!request.url().startsWith(url+"/")){errors.push("nonlocal request");return route.abort()}
   if(request.method()==="POST"){
    const {action}=request.postDataJSON();
    if(/^(?:yt_|ai_(?!catalog$)|content_(?!start$)|welcome_connect|profile|create)/.test(action)){
     errors.push(action);return route.abort()
    }
   }
   return route.continue()
  });
  await page.goto(url);
  await page.locator('#startGuide').waitFor();
  await page.evaluate(()=>document.fonts.ready);
  const tags=await page.evaluate(()=>Object.keys(JSON.parse(document.querySelector('meta[name=interface-languages]').content).locales));
  for(const tag of tags){
   await page.setViewportSize({width:1350,height:840});
   await page.evaluate(async tag=>{
    const language=await uiLocale.prepare(tag);await load(false,{language,home:true})
   },tag);
   await page.click('#shModels');
   await page.locator('#aiHub').waitFor();
   assert.equal(await page.getAttribute('#aiHub','lang'),tag);
   assert.equal(await page.getAttribute('#aiHub','dir'),await page.getAttribute("html","dir"));
   await page.click('[data-ah="close"]');
   await page.evaluate(()=>navigateDesk({i:11}));
   await page.click('#pdStudio');
   await page.locator('#contentStudio [data-field=topic]').waitFor();
   assert.equal(await page.inputValue('#contentStudio [data-field=language]'),'fa');
   const title=await page.innerText('#csTitle');
   assert(title.length&&(!title.includes('Content studio')||tag==='en'),tag+' '+title);
   await page.click('#contentStudio [data-cs=close]');
   await page.locator('#contentStudio').waitFor({state:'detached'});
   const routes=await page.evaluate(()=>finder.pageTitles().length);
   for(let i=0;i<routes;i++){
    await page.evaluate(async i=>{await navigateDesk({i})},i);
    await page.locator("#view > *").first().waitFor({state:"attached"});
    for(const width of [1350,360]){
     await page.setViewportSize({width,height:840});
     await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
     const state=await page.evaluate(()=>{
      const body=document.documentElement;
      const notice=document.querySelector('#notice')?.innerText;
      const labels=[...document.querySelectorAll('#view *,#rail *,#content>*,.channelBar *')];
      const spills=labels.filter(el=>el.clientWidth&&el.offsetHeight&&el.scrollWidth>el.clientWidth+4&&
       getComputedStyle(el).overflowX==='visible'&&['BUTTON','A','H1','H2','H3','LABEL','B','SPAN','P','SMALL'].includes(el.tagName));
      return {delta:body.scrollWidth-body.clientWidth,spills:spills.map(el=>el.innerText.slice(0,40)),notice}
     });
     const where=tag+" page "+i+" at "+width;
     assert(state.delta<=1,where+" overflows by "+state.delta);
     assert.deepEqual(state.spills,[],where+" text overflow "+state.spills);
     assert(!state.notice,where+" "+state.notice);
    }
   }
   console.log("PASS",tag,"AI Hub, studio, and",routes,"routes at 2 widths")
  }
  assert.deepEqual(errors,[]);
 }finally{
  if(page)await page.evaluate(()=>call("stop")).catch(()=>{});
  if(browser)await browser.close();
  if(server.exitCode===null)server.kill()
 }
})().catch(err=>{console.error(err);process.exitCode=1});
