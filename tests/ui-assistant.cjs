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
import os
if os.getenv("UCA_ENGINE_TRIAL")=="1":
 from ultimate_channel_agent import rivals
 import time
 now=int(time.time())
 s=rivals.state(lab.p)
 cid="UC"+"b"*22
 row=dict(id="d"*11,title="Portrait photography using natural illumination",published=now-300,views=200,duration=44,live=False,teaching=True,music=False,promotion=False,short_hint=True)
 s["watched"][cid]=dict(id=cid,name="Sample studio",kind="direct",items=[row],history=[[now,30,10]],subs=10,views=30,at=now)
 rivals.save(lab.p,s)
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
  await click("Launch");await wait("#caBody .caStats");await check();await shot("period");
  await page.click('[data-series="gain"]');await page.focus('[data-day="0"]');await page.keyboard.press("ArrowRight");
  assert.equal(await loc('[data-day="1"]').getAttribute("aria-pressed"),"true");
  assert.equal(await loc(".caGap").count(),1);
  await page.focus('[data-lab="metrics"]');await page.keyboard.press("ArrowUp");
  assert.equal(await page.evaluate(()=>document.activeElement.dataset.lab),"ask");
  await panel("guide");await page.click('[data-jump="metrics"]');await wait(".caTune");
  await page.click(".caTune summary");await page.click('[data-first="cohort"]');
  await page.waitForFunction(()=>document.querySelector("[data-first]")?.dataset.first==="cohort");
  await page.click(".caTune summary");await click("ResetLayout");
  await page.waitForFunction(()=>document.querySelector("[data-first]")?.dataset.first==="totals");
  await panel("ask");await click("Models");await wait("#caStatus:not(:empty)");
  if(process.env.UCA_ENGINE_TRIAL==="1"){
    ctx.setDefaultTimeout(450000);
    const trial=async(action,trigger)=>{
      const [response]=await Promise.all([page.waitForResponse(r=>r.request().method()==="POST"&&
          r.request().postData().includes('"assist_'+action+'"')),trigger()]);
      const data=await response.json();
      assert.ok(response.ok()&&!data.error,"Local "+action+" failed "+(data.error||response.status()));
      return data.result||data.data||data
    };
    await wait("[data-embed]");await wait("[data-llm]");
    await panel("operations");await wait("#caDevice");
    const device=await trial("device",()=>click("Device"));
    assert.ok(device.bge&&device.qwen&&device.comfy&&device.voice.filter&&device.readonlyScopes);
    await wait(".caRuntimeRow");assert.equal(await loc(".caRuntimeRow").count(),6);
    await check();await shot("device-real");
    await panel("ask");await wait("[data-embed]");await wait("[data-llm]");
    assert.equal(await loc("[data-embed]").count(),1);
    assert.equal(await loc("[data-llm]").count(),1);
    await check();await shot("engines");
    await loc("[data-embed]").click();
    await fill("Question","آموزش نورپردازی");
    const a=await trial("ask",()=>click("Ask"));
    assert.ok(a.semantic&&a.references[0].title.includes("نورپردازی"),"semantic archive");
    await wait("#caThread article");await check();
    console.log("PASS real BGE · archive");
    await loc("[data-embed]").click();await loc("[data-llm]").click();await click("ClearThread");
    await fill("Question","برای ادامه مبحث نورپردازی یک ایده کوتاه به فارسی با ارجاع به ویدیوی مربوطه پیشنهاد بده.");
    const q=await trial("ask",()=>click("Ask"));
    assert.match(q.answer,/\[V1\]/);assert.match(q.answer,/نور/);
    await wait("#caThread article");await check();console.log("PASS real Qwen · Persian answer with [V1]");
    await loc("[data-llm]").click();await panel("comments");
    await loc("[data-embed]").click();
    await fill("Comments","تنظیم نور عکاسی چطور است؟\nچگونه نورپردازی کنیم؟\nدستور پخت آش چیست؟\nعلت گرفتگی گوش چیه؟");
    const r=await trial("audience",()=>click("Analyze"));
    assert.equal(r.embedded,3);assert.equal(r.groups.length,3);assert.equal(r.groups[0].count,2);
    await wait("#caAudience .caIdea");await check();console.log("PASS real BGE · comments, unmapped text kept separate");
    await panel("market");await fill("MarketTopic","نور پرتره");
    const m=await trial("market",()=>click("Market"));
    assert.ok(m.semanticOnly>=1&&m.embedded>=1,"semantic candidate");
    await click("Semantic");await check();
    assert.doesNotMatch(await loc("#caMarketRows").innerText(),/<\/?bdi>/);
    console.log("PASS real BGE · semantic-only peers");
    await panel("covers");
    await loc("details:has(#caGenerateComfy) summary").click();
    await fill("ArtPrompt","A minimal geometric mountain silhouette in shades of vivid blue, dramatic light and subtle fog, clean negative space");
    await loc("#caTall").check();
    const art=await trial("background",()=>click("GenerateComfy"));
    const bytes=Buffer.from(art.png,"base64");
    assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[448,768]);
    await wait("#caCompare canvas");await check();assert.deepEqual(errors,[]);
    console.log("PASS real SD 1.5 · portrait PNG in cover preview");
    return;
  }
  await fill("Question","بیشترین بازدید");await click("Ask");await wait("#caThread article");
  assert.match(await loc("#caThread").innerText(),/2,000/);
  await panel("memory");await page.click('[data-domain="general"]');await wait('[data-domain="general"][aria-pressed=true]');await fill("Notes","نکات لحن");await click("Save");
  await page.waitForFunction(()=>document.querySelector("#caStatus")?.innerText.includes("ذخیره"));
  await click("Close");await page.keyboard.press("Alt+Shift+a");await wait("#caBody .caStats");
  await panel("memory");assert.equal(await loc("#caNotes").inputValue(),"نکات لحن");
  await panel("comments");await fill("Comments","<img src=x onerror=alert()> چرا نور کمه؟\nعالی بود\nhttps://example.test");
  await click("Analyze");await wait("#caAudience article");assert.equal(await loc("#caAudience img").count(),0);
  await page.locator("[data-reply]").nth(1).click();await wait("#caReply1 p");
  await panel("plan");await click("Plan");await wait("#caSchedule table");await fill("cost","200");await fill("revenue","300");await click("Roi");await wait("#caReturn .caStats");
  await panel("trials");
  for(const [k,v] of Object.entries({title:"test",a:"one",b:"two",an:"1000",bn:"1000",ak:"30",bk:"20"}))await fill(k,v);
  await click("Trial");await wait("#caBody table");
  await panel("studio");await fill("currency","SEK");await fill("plays","1000");await fill("revenue","30");await click("Studio");await wait("#caBody .caStats");
  await panel("operations");await wait("#caLimits");await click("Device");await wait(".caRuntimeRow");
  assert.equal(await loc(".caRuntimeRow").count(),6);
  await loc(".caPrivacy summary").click();assert.match(await loc(".caPrivacy").innerText(),/مجوز/);await check();await shot("device");
  await click("Notify");await page.waitForFunction(()=>window.alertsReceived.length===1);await click("Notify");await fill("maxCalls","100");await click("Limits");await wait("#caLimits");await check();
  await panel("craft");await fill("Subject","نور");await fill("Facts","کنار پنجره بنشین\nدوربین را تنظیم کن");
  await click("SaveResume");await page.waitForFunction(()=>document.querySelector("#caStatus")?.innerText.includes("ذخیره"));await panel("metrics");await click("Resume");
  assert.equal(await loc("#caSubject").inputValue(),"نور");
  await click("Craft");await wait("#caScene");await click("Version1");await click("ToCover");await wait("#caHeadline");
  await fill("CaptionA","نور");await fill("CaptionB","نور ۵");await click("Match");await wait("#caChecks section");
  await click("Preview");await wait("#caCompare canvas");assert.equal(await loc("#caCompare canvas").count(),2);
  await panel("strategy");await wait("#caLink0");await fill("IdeaName","نور جانبی");await click("Link0");await wait("#caUnlink0");await click("Unlink0");await loc("#caUnlink0").waitFor({state:"hidden"});
  await panel("market");await fill("MarketTopic","نور");await click("Market");await wait("#caMarketRows .caStats");await click("Rising");await check();
  await fill("MarketTitle","چطور نور خوب بگیریم؟");await fill("Lead","تو با کدوم نور عکس می‌گیری؟");await click("Opening");await wait("#caOpeningReview table");
  await panel("quality");
  const fs=require("node:fs"),path=require("node:path"),dir=fs.mkdtempSync(path.join(require("node:os").tmpdir(),"uca-fixture-")),target=path.join(dir,"check.webm");
  let file;try{
  require("node:child_process").execFileSync("ffmpeg",["-nostdin","-loglevel","error","-f","lavfi","-i","testsrc=size=320x200:rate=10:duration=5","-f","lavfi","-i","sine=frequency=200:duration=5","-vcodec","libvpx","-acodec","libopus","-f","webm",target],{windowsHide:true});
  file=fs.readFileSync(target)
  }finally{if(fs.existsSync(target))fs.unlinkSync(target);fs.rmdirSync(dir)}
  await loc("#caSource").setInputFiles({name:"local.webm",mimeType:"video/webm",buffer:file});
  await fill("Curve","seconds,retention\n0,100\n1,92\n4,50");
  await click("Scan");await wait("#caReview .caStats, #caStatus.caError");assert.equal(await loc("#caStatus").innerText(),"");await check();
  assert.match(await loc("#caReview").innerText(),/dBFS/);
  const stem=require("node:child_process").execFileSync("ffmpeg",["-nostdin","-loglevel","error","-f","lavfi","-i","sine=frequency=300:duration=2","-f","wav","-"],{windowsHide:true});
  for(const k of ["Voice","Backing"])await loc("#ca"+k).setInputFiles({name:k+".wav",mimeType:"audio/wav",buffer:stem});await click("Mix");await wait("#caMixOut table");
  await fill("ClipStart","1");await fill("ClipEnd","2.5");const recorded=page.waitForEvent("download",{timeout:13000});await click("Cut");
  const clip=await recorded,localFile=await clip.path();
  const info=JSON.parse(require("node:child_process").execFileSync("ffprobe",["-loglevel","error","-show_streams","-of","json",localFile],{windowsHide:true}));
  assert.ok(info.streams.some(x=>x.width===720&&x.height===1280));assert.ok(info.streams.some(x=>x.codec_type==="audio"));await clip.delete();
  await click("Transcribe");await page.waitForFunction(()=>/ggml|Whisper/.test(document.querySelector("#caStatus").innerText));
  await fill("CaptionText","1\n00:00:00,000 --> 00:00:02,000\nمي بينم.");
  await click("Correct");await wait("#caOutput");assert.match(await loc("#caOutput").inputValue(),/می‌بینم/);
  for(const width of [320,390,780,1300]){
    await page.setViewportSize({width,height:width===780?390:825});
    for(const key of ["metrics","ask","comments","plan","trials","studio","memory","quality","market","craft","covers","strategy","operations","guide"]){
      await panel(key);await check();
      if(key==="operations"){
        await wait("#caDevice");await click("Device");await wait("#caDeviceResult .caRuntimeRow");
        await loc(".caPrivacy summary").click();await check();
        assert.equal(await loc("#caDeviceResult .caRuntimeRow").count(),6);
        assert.ok(await loc("#caDeviceResult").evaluate(el=>el.clientWidth+1>=el.scrollWidth),"Device card overflow")
      }
      if(width===390){
        const missing=await loc("#caBody input,#caBody textarea,#caBody button").evaluateAll(nodes=>nodes.filter(n=>!n.hidden&&n.getClientRects().length&&!n.getAttribute("aria-label")&&!n.labels?.length&&!n.textContent.trim()).map(n=>n.id||n.tagName));
        assert.deepEqual(missing,[],key)
      }
    }
    await click("Pick");await fill("ToolQuery","حافظه");await page.keyboard.press("Enter");await wait("#caNotes");await check();
    await click("Pick");await page.keyboard.press("Escape");assert.ok(await loc("#channelLab").isVisible());
    if(width===390)await shot("narrow")
  }
  await page.keyboard.press("Escape");await loc("#channelLab").waitFor({state:"hidden"});
  await page.click("#lang");await page.click('[data-locale="en"]');await wait('html[dir="ltr"] #caLaunch');await page.click("#theme");
  await click("Launch");await wait("#caBody .caStats");await check();await shot("light");
  await panel("operations");await wait("#caDevice");await click("Device");await wait(".caPrivacy summary");
  await loc(".caPrivacy summary").click();assert.match(await loc(".caPrivacy").innerText(),/read-only/);await check();
  await panel("ask");assert.equal(await loc("#caThread article").count(),0);
  await click("Close");
  await page.setViewportSize({width:1440,height:940});
  for(const [index,field,result] of [[1,"notes","Facts"],[2,"srt","CaptionText"],[3,"comments","Comments"],[4,"hours","minutes"]]){
    await page.click("#nav"+index);await wait("#"+field);
    const input=field==="srt"?"1\n00:00:00,000 --> 00:00:02,000\nHello":index===4?"3":"Light from the window\nChange the angle";
    if(index===2)await loc("#srt").setInputFiles({name:"local.srt",mimeType:"text/plain",buffer:Buffer.from(input)});
    else await loc("#"+field).fill(input);
    if(index===4)page.once("dialog",d=>d.accept());
    await click("Continue");await wait("#ca"+result);
    await page.waitForFunction(([selector,value])=>document.querySelector(selector)?.value===value,["#ca"+result,index===4?"180":input]);
    await click("Close");
    if(index!==2)assert.equal(await loc("#"+field).inputValue(),input)
  }
  assert.deepEqual(errors,[]);
  console.log("PASS Assistant · offline · mobile / desktop · RTL / LTR · all core panels, model unavailable, storage")
 }finally{if(browser)await browser.close();svc.kill()}
})().catch(err=>{console.error(err);process.exitCode=1});
