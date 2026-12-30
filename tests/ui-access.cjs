// Real browser against a disposable channel. Deny external requests and real credentials.
const {chromium}=require("playwright"),assert=require("node:assert/strict");
const program=String.raw`import sys
sys.path.insert(0,"tests")
import test_v2_assistant as fixtures
from ultimate_channel_agent import app,base,google,server,connection,local_models,thumbnails
lab=fixtures.Assistant()
lab.setUp()
from ultimate_channel_agent import revisions,metrics
from datetime import date,timedelta
w=metrics.history(lab.p)[0]
w["daily"]=[dict(day=str(date.fromisoformat(w["start"])+timedelta(days=i)),views=40*(i+1),subscribersGained=7-i,subscribersLost=1) for i in [0,1,3,4,5,6]]
base.save(revisions.target(lab.p,w),w)
app.HOME=base.HOME
thumbnails.download=lambda v:None
thumbnails.avatar=lambda url:None
connection.status=lambda p:dict(connected=False,interval=0,days=28,window="")
local_models.models=lambda:dict(running=False,names=[])
with server.build() as srv:
 print("http://"+srv.local+"/",flush=True)
 srv.serve_forever()`;
(async()=>{
 const svc=require("node:child_process").spawn("python",["-B","-c",program],{windowsHide:true,stdio:["ignore","pipe","inherit"]});
 let browser;
 try{
  const url=await new Promise((ok,fail)=>{svc.stdout.on("data",d=>ok(d.toString().trim()));svc.on("exit",()=>fail(Error("end")))});
  browser=await chromium.launch({executablePath:process.env.CHROME||undefined,headless:true});
  const ctx=await browser.newContext({locale:"fa-IR",viewport:{width:1440,height:940}});
  ctx.setDefaultTimeout(7500);
  const errors=[];
  await ctx.route("**/*",route=>{
    const req=route.request();
    if(!req.url().startsWith(url)||req.method()==="POST"&&req.postDataJSON().data?.online){
      errors.push("non-local");return route.abort()
    }
    return route.continue()
  });
  const page=await ctx.newPage();
  page.on("pageerror",err=>{errors.push(String(err));console.error(err)});
  const loc=x=>page.locator(x),click=k=>loc("#ca"+k).click(),panel=k=>loc('[data-lab="'+k+'"]').click(),
   fill=(k,s)=>loc("#ca"+k).fill(s),wait=sel=>page.waitForSelector(sel),
   check=async()=>assert.ok(await loc("#caBody").evaluate(el=>el.clientWidth+1>=el.scrollWidth),"panel overflow");
  const shot=async n=>{if(process.env.SHOTS)await page.screenshot({path:"../work/assistant-"+n+".png"})};
  await page.goto(url);
  await wait("#caLaunch");
  const cdp=await ctx.newCDPSession(page);
  await cdp.send("Accessibility.enable");
  const spoken=[];
  const key=k=>page.keyboard.press(k);
  let count=0;
  for(const locale of ["fa","en"]){
    if(locale==="en"){
      await page.click("#lang");await page.click('[data-locale="en"]');await wait('html[dir="ltr"] #caLaunch');
      await page.emulateMedia({forcedColors:"active",reducedMotion:"reduce"})
    }
    await loc("#caLaunch").focus();
    await key("Enter");await wait("#caBody .caStats");await wait("#caPick:focus");
    await key("Enter");await wait("#caToolQuery:focus");
    await key("ArrowDown");await wait("#caToolResults button:focus");
    await key("End");
    assert.equal(await page.evaluate(()=>document.activeElement===document.querySelector("#caToolResults button:last-child")),true);
    await key("Home");await key("ArrowUp");await wait("#caToolQuery:focus");
    await key("Escape");await wait("#caPick:focus");
    await key("Tab");await wait("#caClose:focus");
    await key("Tab");await wait('[data-lab="metrics"]:focus');
    const names=await loc("#caNav button").allTextContents();
    assert.equal(names.length,14);
    await key("End");await wait('[data-lab="guide"]:focus');
    await key("Home");await wait('[data-lab="ask"]:focus');
    for(let i=0;i<names.length;i++){
      if(i)await key("ArrowDown");
      await key("Enter");
      const name=names[i];
      await page.waitForFunction(name=>document.querySelector("#caBody").getAttribute("aria-label")===name,name);
      if(await loc("#caNav button").nth(i).getAttribute("data-lab")==="operations")await wait("#caNotify");
      const tree=(await cdp.send("Accessibility.getFullAXTree")).nodes.filter(n=>!n.ignored);
      const active=tree.find(n=>n.role.value==="button"&&n.properties?.some(p=>p.name==="focused"&&p.value.value));
      assert.equal(active?.name?.value,name,"Focused control must be named "+name);
      assert.ok(tree.some(n=>n.role.value==="region"&&n.name.value===name),"Missing panel landmark "+name);
      assert.ok(tree.some(n=>n.role.value==="dialog"&&n.name.value),"Missing dialog name");
      assert.ok(active.properties.some(p=>p.name==="pressed"&&String(p.value.value)==="true"));
      assert.equal(await loc("#caNav button[tabindex='0']").count(),1);
      const spokenName=[active.role.value,active.name.value,"selected"].join(" ");
      if(locale==="en")spoken.push(spokenName);
      count++;
    }
    await key("Home");await key("Enter");await key("Tab");await wait("#caModels:focus");
    await key("Tab");await wait("#caQuestion:focus");
    await page.keyboard.insertText(locale==="fa"?"بیشترین بازدید":"Most views");
    await key("Tab");await wait("#caAsk:focus");await key("Enter");
    await wait("#caThread article");assert.match(await loc("#caThread").innerText(),/2,000/);
    await key("Escape");await wait("#caLaunch:focus");
    await key("Alt+Shift+a");await wait("#caBody .caStats");
    await key("Escape");await wait("#caLaunch:focus");
  }
  assert.equal(count,28);assert.deepEqual(errors,[]);
  console.log("PASS real browser accessibility tree, selection and keyboard-only Q&A; 28 panel visits, both languages");
  if(process.env.UCA_OFFLINE_VOICE_CHECK==="1"){
    assert.equal(process.platform,"win32");
    const result=require("node:child_process").spawnSync("pwsh",["-NoProfile","-NonInteractive","-File",require("node:path").join(__dirname,"check_reader_voice.ps1")],
      {windowsHide:true,timeout:60000,input:JSON.stringify(spoken),encoding:"utf8"});
    assert.equal(result.status,0,result.stderr);
    console.log(result.stdout.trim())
  }
 }finally{if(browser)await browser.close();svc.kill()}
})().catch(err=>{console.error(err);process.exitCode=1});
