// End-to-end test. Two synthetic windows, a temporary profile, no online access.
const {chromium}=require("playwright"),assert=require("node:assert/strict");
const program=String.raw`
import tempfile,sys,json
from pathlib import Path
sys.path.insert(0,"tests")
from test_performance import Clock, CID, VID
from ultimate_channel_agent import app,base,google,metrics,performance,server,rivals
def deny(*a,**kw):raise AssertionError("offline")
google.request=rivals.get_reader=deny
performance.datetime=Clock
real=server.run
with tempfile.TemporaryDirectory() as tmp:
    base.HOME=app.HOME=Path(tmp).resolve()
    app.seed()
    p=base.set_profile("lab",dict(name="Experiment lab",channel_id=CID,zone="UTC",lang="fa"),True)
    items=[dict(id=VID if not i else "v"+str(i).zfill(10),title="Training <"+str(i)+">",
                views=500-i*30,gained=10-i,impressions=4400,ctr=4+i,avg_pct=55,
                format="short" if i<5 else "long",first1=0,first24=120) for i in range(9)]
    metrics.archive(p,metrics.videos(json.dumps(items)),"2026-03-01","2026-03-07")
    base.save(base.profile_dir("lab")/"imports"/"curve-training.json",
              dict(channel_id=CID,video=VID,start="2026-03-01",end="2026-03-07",
                   duration=60,curve=[[0,1.05],[.3,.83],[.7,.5],[1,.55]]))
    def run(slug,action,d=None):
        result=real(slug,action,d)
        if action=="experiment_start" and len(result["experiments"])==1:
            Clock.today_iso="2026-03-30"
            items[0]["gained"]=14
            metrics.archive(p,metrics.videos(json.dumps(items)),"2026-03-21","2026-03-27")
        return result
    server.run=run
    with server.build(0) as srv:
        print("http://"+srv.local,flush=True)
        srv.serve_forever()
`;
const svc=require("node:child_process").spawn("python",["-B","-c",program],{windowsHide:true,stdio:["ignore","pipe","inherit"]});
(async()=>{
 const url=await new Promise((ok,fail)=>{svc.stdout.on("data",d=>ok(d.toString().trim()));svc.on("exit",()=>fail(Error("end")))});
 const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:940}});
 const errors=[],actions=[];
 try{
  page.setDefaultTimeout(5000);
  page.on("pageerror",err=>errors.push(String(err)));
  await page.route("**/*",route=>{
   const request=route.request();
   if(!request.url().startsWith(url+"/")){errors.push("non-local");return route.abort()}
   if(request.method()==="POST"){
    const input=request.postDataJSON();
    actions.push(input.action);assert.ok(!input.data?.online)
   }
   return route.continue()
  });
  const click=id=>page.click("#"+id),wait=q=>page.waitForSelector(q);
  const fit=async()=>assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  const search=async(id,term)=>{
   await click("pick-"+id);const field=page.locator(".choiceSearch input");await field.fill(term);await field.press("Enter")
  };
  await page.goto(url+"/#performance");await wait("#vpGraph");
  assert.equal(await page.locator(".vpCheckpoint.filled").count(),2);
  assert.equal(await page.locator("select:visible").count(),0);
  await page.locator("#vpGraph").press("End");
  assert.equal(await page.getAttribute("#vpGraph","aria-valuenow"),"4");
  await click("vpChange0");assert.equal(await page.getAttribute("#vpGraph","aria-valuenow"),"3");
  await search("perfVideo","Training <2>");await wait(".vpEmpty");
  await click("vpRanking");await wait("#vpRow0");assert.equal(await page.locator(".vpListRow").count(),5);
  await click("vpRow0");await wait("#vpGraph");
  await click("vpNew");await wait("#vpHypothesis");
  await page.fill("#vpHypothesis","One <local> change");
  await page.fill("#vpTarget","1");await click("vpStart");
  await wait("#notice:not(:empty)");
  await search("vpMetric","هزار");await page.fill("#vpTarget","۲۵");await click("vpStart");
  await wait("#vpCancel0");assert.match(await page.textContent(".vpEntry"),/<local>/);
  await click("nav0");await click("nav7");await wait("#pick-perfVideo");
  await click("vpTab-trials");await wait("#vpFinish0");await click("vpFinish0");
  await page.waitForFunction(()=>!document.querySelector("#vpFinish0"));
  assert.match(await page.textContent(".vpEntry"),/به هدف رسید/);
  await click("lang");await wait("html[lang=en] #pick-perfVideo");await click("theme");
  await page.setViewportSize({width:360,height:800});
  for(const tab of ["summary","ranking","trials"]){await click("vpTab-"+tab);await fit()}
  await page.fill("#vpHypothesis","Change");await page.fill("#vpTarget","3333");await click("vpStart");await wait("#vpCancel0");
  await click("vpCancel0");await click("vpKeep0");await click("vpCancel0");await click("vpClose0");
  await page.waitForFunction(()=>document.querySelector(".vpEntry")?.textContent.includes("Cancelled"));
  await click("nav0");await wait("#nav7");await fit();
  assert.deepEqual(errors,[]);
  assert.equal(actions.filter(a=>a==="experiment_finish").length,1);
  console.log("OK · release counts, accessible plot, video search, rank, experiment errors, proposed result, finish, cancel, FA/EN, mobile, offline");
 }catch(e){console.error(errors,await page.textContent("#notice").catch(()=>""));throw e}
 finally{await browser.close();svc.kill()}
})().catch(err=>{svc.kill();console.error(err);process.exitCode=1});
