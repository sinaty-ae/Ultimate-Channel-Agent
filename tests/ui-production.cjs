// Local production, no live calls. All mutations stay in an isolated test directory.
const {chromium}=require("playwright"),assert=require("node:assert/strict");
const program=String.raw`
import sys
sys.path.insert(0,"tests")
from test_pulse118 import Lifecycle as DataCenter
from test_growth119 import period
from ultimate_channel_agent import app,base,rivals,server,connection,google
lab=DataCenter()
lab.setUp()
w=period(lab.p)
from datetime import datetime,timezone,timedelta
end=datetime.fromtimestamp(lab.clock,timezone.utc).date()-timedelta(days=1)
w.update(end=str(end),start=str(end-timedelta(days=27)))
w.pop("channel_stats")
base.save(base.profile_dir("lab")/"windows"/"0.json",w)
from ultimate_channel_agent import growth_log, pulse
import time
now=int(time.time())
title=w["items"][0]["id"]
from ultimate_channel_agent import sources
base.save(sources.path(lab.p),dict(channel=lab.cid,items={title:dict(cid=lab.cid,caption=dict(mode="youtube",lines=[[0,"First line?"],[2.3,"کیکر در پوکر"]]))},revision=1,history=[]))
base.save(growth_log.path(lab.p),dict(channel=lab.cid,runs=[dict(at=now-t,manual=False,requests=dict(data=3,analytics=0),errors={},stages=["releases"],current=dict(views=5000+n,subscribers=100+n,videos=1,at=now-t),points={title:1500+n}) for t,n in ((7200,-3),(5400,-2),(3600,-1),(1800,0),(0,5))]))
app.HOME=base.HOME
app.seed()
connection.status=lambda p:dict(connected=True,interval=0,days=28,window="")
from ultimate_channel_agent import thumbnails
google.request=lambda *args,**kw:lab.fail("Unexpected network access")

thumbnails.download=lambda v:None
thumbnails.avatar=lambda url:None
from ultimate_channel_agent import production
# Lab is a disposable fake channel under TemporaryDirectory.
assert lab.p["slug"]=="lab"
production.snapshot(lab.p,production.book(lab.p),now-60,"manual")
base.save(production.path(lab.p),"{broken")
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
  page.setDefaultTimeout(20000);
  page.on("pageerror",err=>errors.push(String(err)));
  await page.route("**/*",route=>{
   const request=route.request();
   if(!request.url().startsWith(url+"/")){errors.push("non-local");return route.abort()}
   if(request.method()==="POST"){
    const input=request.postDataJSON();
    actions.push(input.action);
    if(input.data?.online){errors.push("unexpected search");return route.abort()}
   }
   return route.continue()
  });
  const click=id=>page.click("#"+id),ready=selector=>page.waitForSelector("#view:not([aria-busy]) "+selector);
  const fit=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"horizontal overflow");
  const tab=k=>page.click('.pdNav [data-pd-tab="'+k+'"]');
  const choose=async(id,term)=>{
    await click("pick-"+id);const field=page.locator(".choiceSearch input");await field.fill(term);await field.press("Enter")
  };

  await page.goto(url+"/#production");await ready("#pdSafeCheck");await fit();
  await click("pdSafeCheck");await ready("#pdSafeRestore");
  await page.setViewportSize({width:320,height:845});await fit();
  page.once("dialog",e=>e.dismiss());await click("pdSafeRestore");await ready("#pdSafeRestore");
  page.once("dialog",e=>e.accept());await click("pdSafeRestore");await ready("#pdNew");await ready("#pdOutput bdi");await fit();
  assert.match(await page.innerText("#pdOutput"),/original-.*\.bin/);
  await page.setViewportSize({width:1380,height:940});
  await tab("ideas");await ready("#pdGaps");await page.click('[data-pd-evidence="long"]');await ready(".pdGapCard");
  const phrase=await page.locator(".pdGapCard strong").first().innerText();
  await page.click('[data-pd-scout="0"]');await ready("#spFa");await ready("#spReturnIdeas");
  assert.equal(await page.inputValue("#spFa"),phrase);
  await page.waitForFunction(()=>document.querySelector("#spPlan")?.textContent?.trim().length>20);
  assert.ok(actions.includes("radar_plan")&&!actions.includes("radar_scout"));
  await click("spReturnIdeas");await ready(".pdGapCard");await page.click('[data-pd-focus="0"]');await ready("#pdBundle");
  await page.click('[data-pd-script="1"] summary');await ready('[data-pd-only="1"]');await page.click('[data-pd-only="1"]');
  assert.equal(await page.locator(".pdChoose:checked").count(),1);
  await tab("board");await ready("#pdNew");
  await click("pdLookup");await ready(".pdArchiveRow");
  await page.fill("#pdQuery","کیکر");await page.press("#pdQuery","Enter");await ready(".pdMatch");
  await page.locator("[data-pd-cut]").first().click();await ready("#pdCutUse");await click("pdCutFromPlus");
  await page.waitForSelector("#pdCutLines>div:nth-child(2)");await page.keyboard.press("Escape");await ready("[data-pd-cut]");
  await page.keyboard.press("Escape");await page.waitForSelector("#pdArchive",{state:"hidden"});
  await click("pdNew");await ready("#pdAuto");
  await page.check("#pdAuto");await page.fill("#pd-script","یک یادداشت موقت بدون عنوان");
  await page.waitForFunction(()=>document.querySelector("#pdKeepNote")?.textContent.includes("نگه داشته شد"));
  page.once("dialog",e=>e.accept());await click("pdBack");await ready("[data-pd-resume]");
  assert.equal(await page.locator("#pdQueue").count(),0);
  await page.click("[data-pd-resume]");await ready("#pdSave");
  assert.equal(await page.inputValue("#pd-script"),"یک یادداشت موقت بدون عنوان");
  assert.equal(await page.isChecked("#pd-reviewed"),false);
  await page.fill("#pd-script","تمرین کیکر برای درس هفتهٔ آینده");await click("pdKeep");
  await page.waitForFunction(()=>document.querySelector("#pdKeepNote")?.textContent.includes("نگه داشته شد"));
  page.once("dialog",e=>e.accept());await click("pdBack");await ready("[data-pd-resume]");
  await page.setViewportSize({width:360,height:810});await fit();
  page.once("dialog",e=>e.accept());await page.click("[data-pd-forget]");await page.waitForSelector("[data-pd-resume]",{state:"detached"});
  await page.setViewportSize({width:1380,height:940});
  await click("pdNew");await ready("#pd-title");
  await page.fill("#pd-topic","کیکر");await click("pdCiteSearch");await ready("[data-pd-cite]");
  await page.locator("[data-pd-cite]").first().click();assert.match(await page.inputValue("#pd-sources"),/00:00:02,300/);
  await ready(".pdExample summary");assert.equal(await page.locator(".pdExample").getAttribute("open"),null);
  await page.click(".pdExample summary");await page.click('[data-pd-sample="1"]');await click("pdShow");await ready("#pdCiteHand");
  assert.match(await page.innerText("#pdOutcome"),/تساوی/);
  await page.click('[data-pd-sample="2"]');await click("pdShow");await ready("#pdCiteHand");
  assert.match(await page.innerText("#pdOutcome"),/8 \/ 7/);
  await click("pdCiteHand");const src=await page.inputValue("#pd-sources");assert.match(src,/هولدم/);
  await click("pdCiteHand");assert.equal(await page.inputValue("#pd-sources"),src);
  await page.fill("#pdSecondHand","Ac 4s");await click("pdShow");await ready("#pdOutcome");
  assert.equal(await page.locator("#pdCiteHand").count(),0);
  assert.match(await page.innerText("#pdOutcome"),/دوبار/);
  await page.fill("#pd-title","پروژهٔ آزمایشی");
  await page.fill("#pd-thumb","تمرین");await page.fill("#pd-hook","از کجا شروع کنیم؟");
  await page.fill("#pd-description","یک آزمایش محلی");await page.fill("#pd-script","یک سناریوی تستی");
  await page.fill("#pd-chapters","۰۰:۰۰ مقدمه\n۰۰:۰۰ بخش بعدی");
  await click("pdPreflight");await ready('[data-pd-fix="chapters"]');await page.click('[data-pd-fix="chapters"]');
  assert.equal(await page.evaluate(()=>document.activeElement.id),"pd-chapters");
  assert.equal(await page.evaluate(()=>document.activeElement.value.slice(document.activeElement.selectionStart,document.activeElement.selectionEnd)),"۰۰:۰۰ بخش بعدی");
  await page.fill("#pd-chapters","");
  await click("pdPreflight");await ready("#pdChecks .pdMeter");await click("pdSave");await ready("#pdEdit");
  await click("pdEdit");await ready("#pd-reviewed");assert.equal(await page.inputValue("#pd-thumb"),"تمرین");
  await page.click(".pdEdit details summary");await page.fill("#pd-titleB","گزینهٔ دوم");await click("pdSwap");await click("pdSwap");await page.check("#pd-reviewed");
  await click("pdSave");await ready("#pdEdit");
  await page.locator("[data-pd-restore]").first().click();await ready("#pdDiffUse");
  assert.equal(await page.isDisabled("#pdDiffUse"),true);
  await page.check('.pdCompareField [value="titleB"]');await click("pdDiffUse");await ready("#pdSave");
  assert.equal(await page.inputValue("#pd-titleB"),"");
  page.once("dialog",e=>e.accept());await click("pdBack");await ready("#pdEdit");
  await page.click('[data-pd-stage="ready"]');await ready('[data-pd-stage="writing"]');
  await click("pdTrialPlan");await ready("#pdRegister");
  assert.equal(await page.locator('.pdMeasures input:checked').inputValue(),"day");
  assert.equal(await page.locator('.pdMeasures input:disabled').count(),2);
  await page.check('.pdMeasures input[value="gain"]');assert.match(await page.innerText("#pdMethod"),/۱۰۰|100/);
  await click("pdRegister");await ready("#pdWithdraw");
  await tab("review");await ready(".pdTrialItem");await page.click(".pdTrialItem [data-pd-open]");await ready("#pdWithdraw");
  page.once("dialog",e=>e.accept());await click("pdWithdraw");await ready("#pdTrialPlan");
  await page.fill("#pdDay","2031-02-01");await page.fill("#pdTime","16:05");await ready(".pdSchedule");assert.match(await page.innerText(".pdSchedule"),/تهران/);
  assert.match(await page.innerText(".pdSchedule"),/استکهلم/);await click("pdPlan");await ready("#pdClearPlan");
  await page.click('#pdTrackPanel > summary');
  const content="1\n00:00:00,130 --> 00:00:02,453\nفقط یک کارت مونده.\n\n2\n00:00:05,900 --> 00:00:09,411\nکدوم کارت؟\n";
  await page.setInputFiles("#pdTrackFile",{name:"local.srt",mimeType:"text/plain",buffer:Buffer.from(content)});
  await click("pdCheckTrack");await ready("#pdMismatch");
  assert.ok(await page.locator("#pdAttach").isDisabled());
  await click("pdReviewFile");await ready("#pdMediaFile");
  const silence=Buffer.alloc(44+160000);
  silence.write("RIFF",0);silence.writeUInt32LE(silence.length-8,4);silence.write("WAVEfmt ",8);silence.writeUInt32LE(16,16);
  silence.writeUInt16LE(1,20);silence.writeUInt16LE(1,22);silence.writeUInt32LE(8000,24);silence.writeUInt32LE(16000,28);
  silence.writeUInt16LE(2,32);silence.writeUInt16LE(16,34);silence.write("data",36);silence.writeUInt32LE(160000,40);
  const marker=actions.length;
  await page.setInputFiles("#pdMediaFile",{name:"silent-test.wav",mimeType:"audio/wav",buffer:silence});
  await page.waitForFunction(()=>document.querySelector("#pdMediaHost audio")?.duration===10);
  await page.click('[data-pd-cue="1"]');await page.waitForFunction(()=>document.querySelector("#pdSyncText").textContent.includes("کدوم"));
  await page.fill("#pdCueQuery","کدوم");assert.equal(await page.locator("#pdCueList button").count(),1);
  await click("pdPlusMs");assert.equal(actions.length,marker);
  assert.ok(await page.locator("#pdMediaHost audio").evaluate(el=>el.paused&&el.currentSrc.startsWith("blob:")));
  await click("pdUseShift");await ready("#pdMismatch");
  assert.equal(await page.inputValue("#pdShift"),"100");assert.equal(await page.locator("#pdMediaHost audio").count(),0);
  await page.fill("#pdShift","150");assert.equal(await page.locator("#pdAttach").count(),0);
  await page.fill("#pdShift","100");await click("pdCheckTrack");await ready("#pdMismatch");
  assert.match(await page.textContent("#pdTrackPreview"),/00:00:00,230/);
  await page.check("#pdMismatch");await click("pdAttach");await ready("#pdTimedSrt");
  for(const key of ["pdReviewTimed","pdReviewDraft"]){await click(key);await ready("#pdTiming[open]");await fit();await page.keyboard.press("Escape");await page.waitForSelector("#pdTiming[open]",{state:"detached"})}
  await click("pdFiles");await ready("#pdBuildKit");assert.equal(await page.locator(".pdPart:checked").count(),4);
  await page.uncheck('.pdPart[value="copy"]');await click("pdBuildKit");await ready("#pdKitResult bdi");
  assert.match(await page.innerText("#pdKitResult"),/EditingKit-.*\.zip/);await click("pdExitFiles");
  await click("pdTimedSrt");await ready("#pdOutput bdi");assert.match(await page.innerText("#pdOutput"),/Timed-/);
  await click("pdTimedStory");await ready("#pdOutput details");assert.match(await page.innerText("#pdOutput"),/ShotList-/);
  page.once("dialog",x=>x.accept());await click("pdDetach");await ready("#pdTrackPanel");
  await click("pdSrt");await ready("#pdOutput bdi");assert.match(await page.innerText("#pdOutput"),/\.srt/);
  await click("pdStory");await ready("#pdOutput details");assert.match(await page.innerText("#pdOutput"),/Storyboard-/);
  await click("pdExport");await page.waitForFunction(()=>document.querySelector("#pdOutput bdi")?.textContent.includes("Production-"));
  await click("nav4");await page.waitForSelector("#tdSchedule");await click("tdSchedule");
  await ready("#pdCalendarCheck");await click("pdCalendarCheck");await ready("#pdICS");await fit();
  await click("pdNoDates");assert.equal(await page.isDisabled("#pdICS"),true);
  await click("pdAllDates");assert.equal(await page.isDisabled("#pdICS"),false);
  await click("pdICS");await ready("#pdOutput bdi");
  assert.match(await page.innerText("#pdOutput"),/\.ics/);
  await tab("copies");await ready("#pdBackup");await click("pdBackup");await ready("#pdPreviewCopy");await click("pdPreviewCopy");
  await ready("#pdRecover");await ready("#pdTakeCopy");
  const saveCount=actions.filter(a=>a==="production_update").length;
  await click("pdTakeCopy");await ready("#pdSave");
  assert.equal(await page.isChecked("#pd-reviewed"),false);
  assert.equal(await page.isChecked("#pd-captions"),false);
  assert.equal(actions.filter(a=>a==="production_update").length,saveCount);
  page.once("dialog",x=>x.accept());await click("pdBack");
  await tab("board");await ready("#pdQueue");
  await page.click("[data-pd-open]");await ready("#pdLinkList");await click("pdLinkList");await ready("#pdLink");await click("pdLink");
  await ready("#pdUnlink");await page.click("[data-pd-outcome]");await ready(".pdRelease[open]");
  await ready("#pdUploadPair");await page.click("#pdUploadPair summary");
  await click("pdRunPair");await ready(".pdPairTop");await fit();
  assert.ok((await page.innerText("#pdPairOptions")).trim());
  if(await page.locator("#pdPairProof").count()){await page.click("#pdPairProof summary");await fit()}
  await page.selectOption("#pdPairRight",await page.inputValue("#pdPairLeft"),{force:true});
  assert.equal(await page.isDisabled("#pdRunPair"),true);assert.equal(await page.locator(".pdPairTop").count(),0);
  await page.click("#pdUploadPair summary");
  await ready("#pdSampleState");assert.equal(await page.locator("#pdAge option").count(),7);
  for(const hours of [1,6,24,48,168,336,672]){
   await page.selectOption("#pdAge",String(hours),{force:true});
   const first=page.locator("#pdSampleState button[data-quality]").nth(1);
   if(await first.count()){
    const state=await first.getAttribute("data-quality");
    await first.click();assert.equal(await page.locator("#pdSampleState [aria-pressed=true]").getAttribute("data-quality"),state);
    await page.locator(".pdRelease summary").first().click();await fit()
   }
  }
  await tab("copies");await ready("#pdPreviewCopy");await click("pdPreviewCopy");await ready("#pdRecover");
  await ready(".pdImpact");assert.match(await page.innerText(".pdImpacts"),/اتصال/);
  page.once("dialog",x=>x.accept());await click("pdRecover");await ready("#pdQueue");
  await page.click("[data-pd-open]");await ready("#pdLinkList");
  await tab("ledger");await ready("#pdPair");
  assert(await page.isVisible("#pdGrid summary"));
  await page.click("#pdGrid summary");await ready("#pdGridTable");
  assert.equal(await page.locator("[data-grid-col]").count(),1);
  assert.match(await page.innerText("#pdGridTable"),/\+۵/);
  await page.click("#pdGrid summary");await page.click("#pdPair summary");
  await click("pdPairApply");await ready("#pdPair summary:focus");await fit();
  assert.match(await page.innerText(".pdContinuity"),/۸ بازدید/);
  await page.click("#pdGrid summary");await ready("#pdGridTable");
  assert.equal(await page.locator("[data-grid-col]").count(),4);
  await page.click("[data-grid-col='1']");await ready("#pdGridTable .pdPick");
  await click("pdRefresh");await ready("#pdGridTable [data-grid-col='1'][aria-pressed=true]");
  assert.equal(await page.locator("[data-grid-col]").count(),4);
  await click("lang");await page.waitForSelector("html[lang=en] #pdGridTable [data-grid-col='1'][aria-pressed=true]");
  await click("lang");await page.waitForSelector("html[lang=fa] #pdGridTable [data-grid-col='1'][aria-pressed=true]");
  await page.click("[data-grid-mode=drops]");assert.equal(await page.locator("[data-pd-maptrace]").count(),0);
  await page.click("[data-grid-mode=all]");await page.locator("[data-pd-maptrace]").first().click();await ready("#pdTrace[open]");
  await click("pdTraceClose");await fit();await page.click("#pdGrid summary");
  await page.click("#pdAccounting summary");await ready("#pdAccounting table");
  assert.equal(await page.locator("#pdAccounting tbody tr").count(),5);
  assert.equal(await page.locator("#pdAccounting .pdBalances strong").count(),3);await fit();
  await page.click("#pdAccounting summary");
  const axis=page.locator("#pdCounterAxis");
  await page.click("#pdCounterInfo summary");
  assert.equal(await page.locator(".pdSwings .pdCounterTotals bdi").count(),3);
  await page.locator("#pdCounterInfo [data-stamp]").last().click();
  assert.equal(await axis.getAttribute("aria-valuenow"),"1");
  await page.locator("#pdCounterInfo [data-stamp]").nth(1).click();
  assert.equal(await axis.getAttribute("aria-valuenow"),await axis.getAttribute("aria-valuemax"));
  await page.click("#pdCounterInfo summary");
  await axis.press("Home");assert.equal(await axis.getAttribute("aria-valuenow"),"1");
  assert(await page.isDisabled("#pdUsePoint"));
  await click("pdNextPoint");assert.equal(await axis.getAttribute("aria-valuenow"),"2");
  await page.click("[data-pd-chart=stable]");await axis.press("End");
  assert.equal(await axis.getAttribute("aria-valuenow"),await axis.getAttribute("aria-valuemax"));await fit();
  await page.click("[data-pd-cohort=stable]");
  assert.equal(await page.locator("#pdMotion [aria-pressed=true]").getAttribute("data-pd-motion"),"stable");
  await page.locator(".pdTraceOpen").first().click();await ready("#pdTrace[open]");
  assert.equal(await page.locator(".pdTraceLine").count(),5);
  await page.click('[data-trace="issues"]');assert.equal(await page.locator(".pdTraceLine").count(),0);
  await page.click('[data-trace="changes"]');assert.equal(await page.locator(".pdTraceLine").count(),4);
  await click("pdTraceClose");
  const atBound=async(id,key)=>{
   await click("pick-"+id);await page.waitForSelector(".choiceSearch input");
   await page.keyboard.press(key);await page.keyboard.press("Enter")
  };
  await atBound("pdStartAt","Home");assert.equal(await page.isDisabled("#pdPairApply"),true);
  await atBound("pdStartAt","End");assert.equal(await page.isDisabled("#pdPairApply"),false);
  await page.click('[data-pd-span="1"]');await ready(".pdRows");await ready(".pdPace");
  await page.click('[data-pd-motion="up"]');await ready(".pdMover");
  await page.click('[data-pd-motion="negative"]');assert.equal(await page.locator(".pdMover").count(),0);
  await fit();await click("lang");await ready("#pdNew");
  for(const width of [1440,1024,840,390,320]){
   await page.setViewportSize({width,height:900});
   for (const section of ["board","week","ledger","review","copies"]){await tab(section);await ready("#pdContent");await fit()}
   await tab("board");await page.click("[data-pd-open]");await ready("#pdEdit");await fit();await click("pdEdit");await ready("#pdSave");await fit();await click("pdBack")
  }
  assert.deepEqual(errors,[]);console.log("OK · 1.48 backup text, revision selection, reading trace, exact intervals, local matching controls, editing kit, schedule preview, public query preview + return, narration, teaching hands, local media timing, chapter navigation, monitor rates and filters, damaged file, cancel, preserve and restore, scratch recovery, pre-release targets, transcript search, local reference, timed file attachment, review, offset, re-export, draft SRT, storyboard, plan, DST-aware calendar, preflight, edit, cover swap, outcome, backup + restore, monitor, mobile and desktop, offline");
 }catch(e){console.error(errors,actions.slice(-6),await page.evaluate(()=>[document.querySelector("#notice")?.textContent,document.querySelector("#view")?.innerText.slice(0,350),innerWidth,document.documentElement.scrollWidth]));throw e}
 finally{await browser.close();svc.kill()}
})().catch(err=>{svc.kill();console.error(err);process.exitCode=1});