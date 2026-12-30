// Run the 30-channel fixture behind the real dashboard. All requests stay on loopback.
const {chromium}=require("playwright"),assert=require("node:assert/strict");
const program=String.raw`
import sys
sys.path.insert(0,"tests")
from test_discovery16 import Search16
from ultimate_channel_agent import app,base,rivals,server,connection
lab=Search16()
lab.setUp()
app.HOME=base.HOME
app.seed()
connection.status=lambda p:dict(connected=True,interval=0,days=28,window="")
h=lab.start()["expanded"]
s=rivals.state(lab.p)
s["expanded"]={k:h[k] for k in ("at","queries","variants","calls","unique","excluded","checked",
                                "saved","reviewed","new","newGroups","newFiltered")}
del s["radar_queues"],s["radar_history"]
for entry in s["explore"].values(): entry.pop("run")
drills=s["explore"][h["reviewed"][-1]]["proof"]["rows"]
for v,title in zip(drills,("Would you check with pocket aces?", "Pocket kings vs ace-king?", "How often do you flop a set?")):
    v["title"]=title
rivals.save(lab.p,s)
with server.build(0) as srv:
    print("http://"+srv.local,flush=True)
    srv.serve_forever()
lab.doCleanups()
`;
const svc=require("node:child_process").spawn("python",["-B","-c",program],{windowsHide:true,stdio:["ignore","pipe","inherit"]});
(async()=>{
 const url=await new Promise((ok,fail)=>{svc.stdout.on("data",d=>ok(d.toString().trim()));svc.on("exit",()=>fail(Error("end")))});
 const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,headless:true});
 const page=await browser.newPage({viewport:{width:1380,height:940}});
 const errors=[],actions=[];
 try{
  page.setDefaultTimeout(7500);
  page.on("pageerror",err=>errors.push(String(err)));
  await page.route("**/*",route=>{
   const request=route.request();
   if(!request.url().startsWith(url+"/")){errors.push("non-local");return route.abort()}
   if(request.method()==="POST"){
    const input=request.postDataJSON();
    actions.push(input.action);
    if(input.data?.online&&!["radar_next","radar_recover"].includes(input.action)){errors.push("unexpected search");return route.abort()}
   }
   return route.continue()
  });
  const click=id=>page.click("#"+id),ready=selector=>page.waitForSelector("#rPanel:not([aria-busy]) "+selector);
  const fit=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"horizontal overflow");
  const search=async(id,term)=>{
   await click("pick-"+id);const field=page.locator(".choiceSearch input");await field.fill(term);await field.press("Enter")
  };
  await page.goto(url+"/#radar");await ready("#rdTabpeers");await click("rdTabpeers");await ready("#dxRecover");
  assert.match(await page.textContent(".dxCoverage"),/۱۱ فارسی/);
  await page.click('#dxLang [data-value="global"]');await ready(".dxPractice");
  assert.equal(await page.locator("#rdRows .rdRow").count(),1);
  assert.equal(await page.locator(".dxPractice article").count(),3);
  assert.equal(await page.locator(".dxPractice a[href^='https://www.youtube.com/watch?v=']").count(),3);
  assert.match(await page.textContent("#rdFollow"),/غیرمستقیم/);
  await page.click('[data-pool="practice"]');await ready(".dxPractice");await fit();
  await page.click('#dxLang [data-value="fa"]');await ready("#rdReset");await click("rdReset");
  assert.equal(await page.getAttribute('#dxLang [data-value="all"]',"aria-pressed"),"true");
  await click("rdMore");await ready(".dxMined");await click("rdMore");
  await click("dxReplay");await ready(".dxCompare");await fit();
  assert.equal(await page.locator(".dxAudit>div").count(),12);
  for(const width of [1024,840,390,320]){
   await page.setViewportSize({width,height:820});await fit();
   await click("rdTabpeers");await fit();await page.click('[data-pool="practice"]');
   await ready(".dxPractice");await fit();await click("rdTabhistory")
  }
  assert.equal(await page.locator(".dxPairs article").count(),5);
  await click("dxView0_0");await ready(".dxMix");await fit();
  await page.click(".dxFeedback summary");await search("dxDecision","نیاز به بررسی");await click("dxSave");
  await ready("#dxUndo");assert.equal(await page.inputValue("#rdPool"),"edited");
  assert.equal(await page.inputValue("#dxDecision"),"inspect");await fit();
  await page.reload();await ready("#rdTabpeers");await click("rdTabpeers");await ready("#dxRecover");
  await search("rdPool","اصلاح");await ready("#dxUndo");await click("dxUndo");await ready("#rdFollow");
  await search("dxGenre","آموزش");await ready("#rdRow0");
  assert.equal(await page.inputValue("#dxGenre"),"lesson");
  await click("dxRecover");await ready("#dxNext0");await fit();
  assert.match(await page.textContent("#dxQueue"),/۶/);
  await page.reload();await ready("#rdTabpeers");await click("rdTabpeers");await ready("#dxNext0");
  await click("dxNext0");await ready("#rdLast");await fit();
  assert.equal(await page.locator("#dxNext0").count(),0);
  assert.equal(await page.locator("#rdRows .rdRow").count(),18);
  await click("rdTabhistory");await ready(".dxLogs");await fit();
  assert.equal(await page.locator(".dxLog").count(),2);
  assert.equal(await page.locator(".dxLog:first-child .dxAudit>div").count(),18);
  await search("dxCompareRun","v1.5");await ready(".dxCompare");await fit();
  assert.match(await page.textContent(".dxLabels"),/v1\.5/);
  await click("dxReuse0");await ready("#rdFa");assert.equal(await page.inputValue("#rdFa"),"آموزش پوکر");
  await click("lang");await page.waitForSelector("html[lang=en] #rdTabhistory");await click("theme");
  await click("rdTabhistory");await ready(".dxLogs");await fit();await click("rdTabpeers");await fit();
  assert.equal(actions.filter(k=>k==="radar_feedback").length,2);
  assert.equal(actions.filter(k=>k==="radar_recover").length,1);
  assert.equal(actions.filter(k=>k==="radar_next").length,1);
  assert.deepEqual(errors,[]);
  console.log("OK · 1.7 practice evidence, language filters, local replay, history, query suggestions, feedback, filters, legacy recovery, queue after reload, language and mobile");
 }catch(e){console.error(errors,actions.slice(-7),await page.textContent("#notice").catch(()=>""));throw e}
 finally{await browser.close();svc.kill()}
})().catch(err=>{svc.kill();console.error(err);process.exitCode=1});
