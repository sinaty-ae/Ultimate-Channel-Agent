// Launch only a disposable demo process. No real profile can be selected here.
const { chromium }=require("playwright"),assert=require("node:assert/strict"),cp=require("node:child_process");
const path=require("node:path"),fs=require("node:fs"),os=require("node:os");
(async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),"uca-ui-"));
 let child,browser;
 try{
  const cwd=process.env.UCA_TEST_APP||path.join(__dirname,"..");
  const env={...process.env,UCA_HOME:path.join(root,"not-used"),PYTHONUTF8:"1",PYTHONUNBUFFERED:"1",TEMP:root,TMP:root,TMPDIR:root};
  child=cp.spawn("python",["-B","tools/uca.py","demo","--no-browser"],{cwd,env,windowsHide:true,stdio:["ignore","pipe","inherit"]});
  const exit=new Promise(ok=>child.on("exit",ok));
  const address=await new Promise((ok,fail)=>{
    const deadline=setTimeout(()=>fail(Error("No local demo server")),20000);
    child.stdout.on("data",d=>{const m=d.toString().match(/http:\/\/127\.0\.0\.1:\d+\//);if(m){clearTimeout(deadline);ok(m[0])}});
    child.on("exit",()=>{clearTimeout(deadline);fail(Error("Demo server stopped"))})
  });
  const errors=[];
  browser=await chromium.launch({executablePath:process.env.CHROME||undefined,headless:true});
  const context=await browser.newContext({viewport:{width:1366,height:900}});
  await context.route("**/*",route=>{
    const req=route.request();
    if(!req.url().startsWith(address)||req.method()==="POST"&&req.postDataJSON().data?.online){
       errors.push("non-local action");return route.abort()
    }
    return route.continue()
  });
  const page=await context.newPage();page.setDefaultTimeout(10000);page.on("pageerror",err=>errors.push(err.message));
  page.on("dialog",dlg=>dlg.accept());
  await page.goto(address);
  await page.click("#caLaunch");await page.waitForSelector("#caBody .caStats");
  assert.equal(await page.locator("#channel").inputValue(),"demo");
  await page.click('[data-lab="market"]');await page.fill("#caMarketTopic","نور");await page.click("#caMarket");
  await page.waitForSelector("#caPeers article");
  assert.equal(await page.locator("#caPeers article").count(),4);
  await page.locator("#caPeers [data-choice=skip]").first().click();
  await page.waitForSelector("#caPeers [aria-pressed=true][data-choice=skip]");
  await page.click("#caVotes");assert.equal(await page.locator("#caPeers article").count(),1);
  await page.click("#caClose");await page.click("#nav5");await page.waitForSelector("#new");
  assert.ok(await page.locator("#new").evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight));
  await page.click("#new");await page.waitForSelector("#slug:focus");
  assert.equal(await page.locator(".uxVoice").getAttribute("open"),null);
  await page.click(".uxVoice summary");await page.waitForSelector("#voice");
  await page.click("#new");await page.waitForSelector("#metrics");
  await page.click("#stop");
  const timeout=new Promise((_,fail)=>setTimeout(()=>fail(Error("Demo stayed open")),7000).unref());
  assert.equal(await Promise.race([exit,timeout]),0);
  assert.deepEqual(errors,[]);
  assert.equal(fs.existsSync(path.join(root,"not-used")),false);
  assert.ok(!fs.readdirSync(root).some(x=>x.startsWith("uca-demo-")));
  console.log("PASS isolated demo · synthetic market · feedback · clean exit · no external calls")
 } finally {
  if(browser)await browser.close();
  if(child&&child.exitCode===null)child.kill();
  if(fs.existsSync(root)&&fs.readdirSync(root).length===0)fs.rmdirSync(root);
 }
})().catch(err=>{console.error(err);process.exitCode=1});
