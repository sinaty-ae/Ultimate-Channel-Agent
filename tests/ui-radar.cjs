// Isolated discovery and evidence drill-down. Never uses the owner's profile.
const {chromium}=require("playwright"),assert=require("node:assert/strict");
const program=String.raw`
import sys,time,tempfile
from pathlib import Path
sys.path.insert(0,"tests")
from test_radar import fixture,candidate,ME
from ultimate_channel_agent import app,base,google,connection,server,rivals
def deny(*a,**kw):raise AssertionError("offline")
google.request=deny
from test_rivals import Network,EMPTY
from datetime import datetime,timezone
def reader(p):
    def get(endpoint,**q):
        cid="UC"+"f"*22
        if endpoint=="search":
            if q["q"]=="fail":raise ValueError("Offline sample failure")
            if q["q"]=="empty":return []
            assert q["q"] in ("تست","test","تست برای مبتدیان","test for beginners")
            time.sleep(.12)
            return [dict(id=dict(videoId="f"*10+"0"),snippet=dict(channelId=cid,title="درس پوکر"))]
        if endpoint=="channels":
            ch=Network().ch(EMPTY)
            ch.update(id=cid,snippet=dict(title="دورهٔ پوکر"))
            return [ch]
        if endpoint=="playlistItems":
            return [dict(contentDetails=dict(videoId="f"*10+str(i))) for i in range(5)]
        assert endpoint=="videos"
        return [dict(id=vid,status=dict(privacyStatus="public"),statistics=dict(viewCount="500"),
                     snippet=dict(title="آموزش پوکر بلوف "+vid[-1],channelId=cid,
                                  publishedAt=datetime.fromtimestamp(now-5000,timezone.utc).isoformat()))
                for vid in q["id"].split(",")]
    return get,None
rivals.get_reader=reader
connection.status=lambda p:dict(connected=True,interval=0,days=28,window="")
with tempfile.TemporaryDirectory() as tmp:
    base.HOME=app.HOME=Path(tmp).resolve()
    app.seed()
    p=base.set_profile("lab",dict(name="Poker lab",lang="fa",channel_id=ME,avoid="betting sites",zone="UTC"),True)
    now=int(time.time())
    s=fixture(p,now)
    candidate(s,now,"UC"+"d"*22)
    rivals.save(p,s)
    from ultimate_channel_agent import sources
    base.save(sources.path(p),dict(channel=ME,revision=1,history=[],items={
        "z"*11:dict(cid=ME,caption=dict(mode="srt",lines=[[2,"یک بلوف آزمایشی"]]))}))
    with server.build(0) as srv:
        print("http://"+srv.local,flush=True)
        srv.serve_forever()
`;
const svc=require("node:child_process").spawn("python",["-B","-c",program],{windowsHide:true,stdio:["ignore","pipe","inherit"]});
(async()=>{
 const url=await new Promise((ok,fail)=>{svc.stdout.on("data",d=>ok(d.toString().trim()));svc.on("exit",()=>fail(Error("end")))});
 const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:940}});
 const errors=[],actions=[],searches=[];
 try{
  page.setDefaultTimeout(7000);
  page.on("pageerror",err=>errors.push(String(err)));
  await page.route("**/*",route=>{
   const request=route.request();
   if(!request.url().startsWith(url+"/")){errors.push("non-local");return route.abort()}
   if(request.method()==="POST"){
    const input=request.postDataJSON();
    actions.push(input.action);
    if(input.action==="radar_expand")searches.push(input.data);
    if(input.data?.online&&input.action!=="radar_expand"){errors.push("unrequested search");return route.abort()}
   }
   return route.continue()
  });
  const click=id=>page.click("#"+id),wait=q=>page.waitForSelector(q);
  const ready=selector=>wait("#rPanel:not([aria-busy]) "+selector);
  const fit=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"horizontal overflow");
  const search=async(id,term)=>{
   await click("pick-"+id);const field=page.locator(".choiceSearch input");await field.fill(term);await field.press("Enter")
  };
  await page.goto(url+"/#radar");await ready("#rdRow0");
  const widgets=page.locator(".rStats > .rStat:visible");
  const checkMenu=async current=>{
   assert.equal(await widgets.count(),4,"monitor overview on "+current);
   assert.equal(await page.locator(".rMenu > button:visible").count(),7);
   assert.equal(await page.locator('.rMenu [aria-pressed=true]').getAttribute("id"),"rt"+current);
   const idle=page.locator('.rMenu [aria-pressed=false]');
   assert.ok(await idle.evaluateAll(items=>items.every(b=>getComputedStyle(b).backgroundColor==="rgba(0, 0, 0, 0)")),"inactive monitor tabs are transparent");
   await fit()
  };
  await checkMenu("radar");
  const initial=await widgets.allTextContents();
  for(const name of ["list","videos","ideas","discover","partners","schedule","radar"]){
   await click("rt"+name);await checkMenu(name);
   assert.deepEqual(await widgets.allTextContents(),initial);
  }
  await ready("#rdRow0");
  assert.match(await page.textContent("#rdDetail h2"),/بلوف/);
  const jump=async term=>{await click("quickOpen");await page.fill("#qfText",term);await page.keyboard.press("Enter")};
  await jump("روند انتشار");await ready(".raColumns");await fit();
  await jump("اجرای مرحله");await ready('#rdTabscout[aria-pressed=true]');assert.equal(searches.length,0);
  await jump("صدای مخاطب");await wait('[data-ic="needs"][aria-pressed=true]');
  await jump("Watchlist topics");await ready("#rdRow0");
  await click("rdRead0");await wait("#rdMentions article");
  assert.match(await page.innerText("#rdMentions"),/یک بلوف آزمایشی/);
  await click("rdCloseMentions");
  await page.fill("#rdQuery","بلوف");await page.click("#rdPlan summary");
  await click("rdPlan-long");await wait("#view:not([aria-busy]) #pd-title");
  assert.equal(await page.inputValue("#pd-topic"),"بلوف");
  assert.equal(await page.inputValue("#pd-format"),"long");
  assert.equal((await page.inputValue("#pd-sources")).split("\n").length,2);
  assert.match(await page.inputValue("#pd-notes"),/رادار انتشار/);
  assert.equal(await page.inputValue("#pd-description"),"");
  assert.equal(await page.inputValue("#pd-script"),"");
  await page.fill("#pd-hook","آزمایش");
  page.once("dialog",x=>x.dismiss());await click("pdToRadar");await wait("#pd-hook");
  page.once("dialog",x=>x.accept());await click("pdToRadar");await ready("#rdPlan");
  assert.equal(await page.inputValue("#rdQuery"),"بلوف");await page.fill("#rdQuery","");
  assert(!actions.includes("production_update"));
  assert.equal(await page.locator("#rdMentions article").count(),0);
  assert.equal(await page.locator(".rdChart .rdBars>div").count(),14);
  await page.click("#rdCoverage summary");
  assert.equal(await page.locator(".rdSample").count(),2);
  assert.equal(await page.locator("#rdShorter").count(),0);
  await page.click("#rdCoverage summary");
  assert.equal(await page.locator("select:visible").count(),0);
  assert.equal(await page.getAttribute(".rdSpread","data-verdict"),"sensitive");
  await page.click("#rdSources summary");
  assert.equal(await page.locator("#rdSources .rdContributor").count(),2);
  assert.match(await page.innerText("#rdSources"),/بدون این کانال/);
  await page.click('#rdFocus [data-value="broad"]');await wait("#rdReset");await click("rdReset");
  for(const scope of ["fa","global","all"]){
   await page.click('#rdMarket [data-value="'+scope+'"]');await ready("#rdRow0");
   assert.equal(await page.getAttribute('#rdMarket [data-value="'+scope+'"]',"aria-pressed"),"true");
   assert.equal(await page.textContent("#rdDetail .rdNumber.now strong"),scope==="all"?"۶":"۳");
   assert.equal(await page.locator("#rdDetail>.rdClip").count(),scope==="all"?4:3)
  }
  await click("rdPin");await ready("#rdPin");assert.match(await page.textContent("#rdPin"),/نشان‌شده/);
  await page.click('#rdFocus [data-value="pins"]');await wait("#rdRow0");
  await click("rdPin");await ready("#rdReset");await click("rdReset");
  await page.fill("#rdQuery","unknown-search");await wait("#rdReset");await click("rdReset");
  await page.click('#rdDays [data-value="30"]');await ready("#rdRow0");
  assert.equal(await page.locator(".rdChart .rdBars>div").count(),20);
  await page.click('#rdDays [data-value="7"]');await ready("#rdRow0");
  await search("rdFormat","شورت");await ready("#rdReset");await click("rdReset");await ready("#rdRow0");
  await click("rdTabalerts");await wait("#rdRead0");
  assert.equal(await page.locator(".rdAlert").count(),3);
  await click("rdRead0");await ready(".rdAlert.read");
  await page.click(".rdAlert.read .rdActions button:last-child");await ready("#rdRead0");
  assert.equal(await page.locator(".rdAlert.read").count(),0);
  await click("rdEvidence0");await wait("#rdDetail");
  await click("rdSuggest");await wait("#rdFa");
  assert.match(await page.inputValue("#rdFa"),/بلوف/);
  await click("raRun");await ready("#raList");await fit();await click("raTopic0");
  assert.equal(await page.locator(".raClip").count(),5);
  await page.click('#raRange [data-value="previous"]');assert.equal(await page.locator(".raClip").count(),0);
  await page.click('#raLength [data-value="30"]');await wait(".raWarning");await click("rsRun");await ready("#rsClose");
  assert.equal(await page.locator(".rs-held").count(),1);
  assert.equal(await page.locator(".rsStrip i").count(),5);
  await page.click(".rsFold summary");await wait(".rsFacts");await fit();await click("rsClose");
  assert.match(await page.inputValue("#rdFa"),/بلوف/);
  await click("rdMore");await wait("#rdFollow");
  await search("rdPool","مستقیم");await wait("#rdRow0");await fit();
  await page.fill("#rdName","پوکر");await wait("#rdRow0");
  for(const width of [1024,840,390,320]){
   await page.setViewportSize({width,height:815});await checkMenu("radar");
   await click("rdTabtopics");await fit();await click("rdRow0");
   if(width<=1000)await click("rdBack");
   await click("rdTabalerts");await fit();await click("rdTabpeers")
  }
  await click("rdFollow");await wait("#rOpen0");await fit();
  await click("rtradar");await ready("#rdReviewList");await click("rdMore");
  assert.ok(!actions.includes("radar_expand"));
  await page.fill("#rdFa","تست");await page.fill("#rdEn","test");
  await page.click('#rdScope [data-value="fa"]');
  assert.equal(await page.isVisible("#rdEn"),false);
  assert.equal(await page.isDisabled("#rdEn"),true);
  assert.match(await page.textContent("#rdCost"),/۳/);
  await click("rdExtra0");assert.match(await page.textContent("#rdCost"),/۴/);
  await page.click('#rdScope [data-value="en"]');
  assert.equal(await page.isVisible("#rdFa"),false);
  assert.equal(await page.inputValue("#rdEn"),"test");
  assert.match(await page.textContent("#rdCost"),/۳/);
  await page.click('#rdScope [data-value="both"]');
  assert.equal(await page.inputValue("#rdFa"),"تست");
  assert.ok(!actions.includes("radar_expand"));await fit();
  await click("rdExtra0");await click("rdExtra4");
  assert.match(await page.textContent("#rdCost"),/۸/);
  await click("rdMore");assert.equal(await page.locator("#rdChosen button").count(),2);
  await click("rdExpandRun");
  await wait("#rdProgress progress");assert.equal(await page.isDisabled("#rdExpandRun"),true);
  await page.waitForFunction(()=>document.querySelector("#rdProgress strong")?.textContent.includes("عبارت"));
  await ready("#rdFollow");await fit();
  assert.ok(actions.includes("radar_progress"));
  assert.equal(await page.locator(".rdResultMetrics strong").count(),4);
  assert.match(await page.textContent("#rdRow0 em"),/جدید/);
  assert.equal(await page.inputValue("#rdPool"),"recent");
  assert.match(await page.textContent("#rdRow0"),/دورهٔ پوکر/);
  assert.equal(actions.filter(a=>a==="radar_expand").length,1);
  const receipt=await page.textContent(".rdReceipt");
  await page.fill("#rdEn","fail");await page.fill("#rdFa","");await click("rdExpandRun");
  await wait("#rdProblem:not(:empty)");
  assert.match(await page.textContent("#rdProblem"),/Offline sample failure/);
  assert.equal(await page.textContent(".rdReceipt"),receipt);
  await page.fill("#rdEn","empty");await click("rdExpandRun");
  await ready("#rdReset");
  assert.match(await page.textContent(".rdReceipt"),/از این جست‌وجو کانالی/);
  assert.equal(await page.locator("#rdRows .rdRow").count(),0);
  assert.equal(await page.inputValue("#rdPool"),"recent");
  await click("rdReset");await ready("#rdRow0");
  assert.equal(await page.locator("#rdRows em").count(),0);
  await page.click('#rdScope [data-value="both"]');
  await page.fill("#rdFa","تست");await page.fill("#rdEn","fail");
  await page.click('#rdScope [data-value="fa"]');await click("rdExpandRun");
  await ready("#rdFollow");await fit();
  assert.equal(searches.at(-1).fa,"تست");assert.equal(searches.at(-1).en,"");
  assert.deepEqual(searches.at(-1).variant_en,[]);
  assert.equal(await page.inputValue("#rdPool"),"recent");
  await click("rdTabtopics");await ready("#rdRow0");
  await click("lang");await wait("html[lang=en] #rdTabtopics");await click("theme");
  for(const k of ["topics","peers","alerts"]){await click("rdTab"+k);await checkMenu("radar")}
  assert.deepEqual(errors,[]);
  assert.equal(actions.filter(a=>a==="radar_follow").length,1);
  assert.equal(actions.filter(a=>a==="radar_mark").length,4);
  console.log("OK · radar, periods, saved topics, searchable filters, alert evidence, prefill, local watchlist, FA/EN, mobile, offline");
 }catch(e){console.error(errors,await page.textContent("#notice").catch(()=>""),actions.slice(-6));throw e}
 finally{await browser.close();svc.kill()}
})().catch(err=>{svc.kill();console.error(err);process.exitCode=1});
