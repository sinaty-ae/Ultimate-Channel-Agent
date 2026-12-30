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
  await ctx.addInitScript(()=>{window.alertsReceived=[];window.Notification=class{
    static async requestPermission(){return "granted"}
    constructor(name,config){window.alertsReceived.push(config.body)}
  }});
  const page=await ctx.newPage();
  page.on("pageerror",err=>{errors.push(String(err));console.error(err)});
  const loc=x=>page.locator(x),click=k=>loc("#ca"+k).click(),panel=k=>loc('[data-lab="'+k+'"]').click(),
   fill=(k,s)=>loc("#ca"+k).fill(s),wait=sel=>page.waitForSelector(sel),
   check=async()=>assert.ok(await loc("#caBody").evaluate(el=>el.clientWidth+1>=el.scrollWidth),"panel overflow");
  const shot=async n=>{if(process.env.SHOTS)await page.screenshot({path:"../work/assistant-"+n+".png"})};
  await page.goto(url);
  await wait("#caLaunch");await page.evaluate(()=>document.fonts.ready);
  const cdp=await ctx.newCDPSession(page);
  await cdp.send("Accessibility.enable");
  let runCount=0;
  const checks=async(mode,i)=>{
    const prefix=mode+" · "+i;
    await wait('#content[data-uca-page="'+i+'"] #ucaIndex');
    assert.equal(await loc("#ucaSkip").count(),1,prefix);
    if(i===9){
      await wait("#icNav .icGroup");
      assert.deepEqual(await loc("#icNav .icGroup").evaluateAll(gs=>gs.map(g=>g.querySelectorAll("button").length)),[5,5],prefix);
    }
    const tabs=({6:".rMenu",7:".vpTabs",8:".tdTabs",10:"#grTabs",11:".pdNav"})[i];
    if(tabs){
      await wait(tabs+">button");
      const active=loc(tabs+">button[aria-pressed=true]");
      assert.equal(await active.count(),1,prefix+" · one active tab");
      assert.ok(await active.evaluate(button=>{
        const bar=getComputedStyle(button,"::after");
        return bar.content!=="none"&&parseFloat(bar.height)>0&&bar.backgroundColor!=="rgba(0, 0, 0, 0)";
      }),prefix+" · active tab underline");
      assert.ok(await loc(tabs+">button[aria-pressed=false]").evaluateAll(buttons=>buttons.length>0&&buttons.every(button=>{
        const css=getComputedStyle(button);
        return css.backgroundColor==="rgba(0, 0, 0, 0)"&&css.borderBottomWidth==="0px";
      })),prefix+" · inactive tabs must not inherit button boxes");
    }
    const tree=(await cdp.send("Accessibility.getFullAXTree")).nodes;
    const controls=tree.filter(n=>!n.ignored&&["button","textbox","combobox","spinbutton","link","checkbox","radio","searchbox","slider"].includes(n.role?.value));
    assert.ok(controls.length>=5,prefix+" · controls");
    assert.ok(tree.some(n=>!n.ignored&&n.role?.value==="region"&&n.name?.value),prefix+" · named landmark");
    assert.equal(controls.filter(n=>!n.name?.value?.trim()).length,0,prefix+" · control without accessible name");
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),prefix+" · page overflow");
    await page.focus("#ucaSkip");await page.keyboard.press("Enter");
    await page.waitForFunction(()=>document.querySelector("#view").contains(document.activeElement));
    await page.keyboard.press("Alt+j");
    await wait("#ucaOutline input:focus");
    const count=await loc("#ucaMatches button").count();
    assert.ok(count>=1,prefix+" · matches");
    assert.doesNotMatch(await loc("#ucaCount").innerText(),/[<>]/);
    const search=loc("#ucaOutline input");
    await search.fill("aabbcc1122zz");
    assert.equal(await loc("#ucaMatches button").count(),0);
    await search.fill("");
    assert.equal(await loc("#ucaMatches button").count(),count);
    if(i===10&&mode==="fa-small")await shot("outline");
    await page.keyboard.press("ArrowDown");await wait("#ucaMatches button:focus");
    await page.keyboard.press("Escape");await wait("#ucaIndex:focus");
    await page.keyboard.press("Enter");await wait("#ucaOutline input:focus");
    const first=await loc("#ucaMatches button>bdi").first().innerText();
    await loc("#ucaOutline input").fill(first.slice(0,4));await page.keyboard.press("Enter");
    await page.waitForFunction(()=>!document.querySelector("#ucaOutline")&&document.querySelector("#content").contains(document.activeElement),null,{timeout:1600}).catch(async err=>{
     console.log(prefix,first,await page.evaluate(()=>[document.activeElement?.outerHTML.slice(0,130),document.querySelector("#ucaOutline")?.open,document.querySelectorAll("#ucaMatches button").length]));throw err
    });
    assert.ok(await page.evaluate(()=>document.activeElement.matches("h1,h2,h3,summary,#view")),prefix+" · focus target");
    await page.evaluate(()=>window.scrollTo(0,0));runCount++;
  };
  for(const locale of ["fa","en"]){
    if(locale==="en"){
      await page.click("#lang");await page.click('[data-locale="en"]');await wait('html[dir="ltr"] #ucaIndex');await page.click("#theme")
    }
    for(const i of [0,1,2,3,4,5,6,7,8,9,10,11]){
      if(i||locale==="en")await page.click("#nav"+i);
      await wait("#view>*");await wait("#caLaunch");
      await page.waitForTimeout(140);
      await checks(locale+"-desktop",i);if(locale==="fa"&&[0,1,6].includes(i))await shot("page"+i);
      await page.setViewportSize({width:375,height:820});
      await page.waitForSelector("#navMore");
      await checks(locale+"-small",i);
      await page.setViewportSize({width:1440,height:940});
      await page.waitForSelector("#railToggle");
    }
  }
  assert.equal(runCount,48);
  assert.deepEqual(errors,[]);
  console.log("PASS 48 layouts · 12 routes, fa / en, 375 / 1440, accessibility tree and keyboard jumps");
 }finally{if(browser)await browser.close();svc.kill()}
})().catch(err=>{console.error(err);process.exitCode=1});
