// Real browser, disposable profile, local route only.
const {chromium}=require("playwright"),assert=require("node:assert/strict");
const program=String.raw`import sys,time
sys.path.insert(0,"tests")
import test_production as fixtures
from ultimate_channel_agent import app,base,google,production,server,connection,thumbnails,rehearsal,rivals
def deny(*args,**kw):raise AssertionError("offline")
google.request=deny
thumbnails.download=lambda v:None
thumbnails.avatar=lambda url:None
connection.status=lambda p:dict(connected=False,interval=0,days=28,window="")
# Test data
from test_radar import fixture
lab=fixtures.Work()
lab.setUp()
app.HOME=base.HOME
app.seed()
p=lab.p
rivals.save(p,fixture(p,int(time.time())))
lab.update("new",fields=lab.fields)
# End test data
original=base.save
def guard(path,data):
 assert rehearsal.ACTIVE.get() is not None
 return original(path,data)
base.save=guard
with server.build() as srv:
 print("http://"+srv.local+"/#production?owner="+p["slug"],flush=True)
 srv.serve_forever()`;

(async()=>{
 const svc=require("node:child_process").spawn("python",["-B","-c",program],{windowsHide:true,stdio:["ignore","pipe","inherit"]});
 let browser;
 try{
  const url=await new Promise((ok,fail)=>{svc.stdout.on("data",d=>ok(d.toString().trim()));svc.on("exit",()=>fail(Error("end")))});
  const origin=new URL(url).origin;
  browser=await chromium.launch({executablePath:process.env.CHROME||undefined,headless:true});
  const context=await browser.newContext({locale:"fa-IR",hasTouch:true,viewport:{width:1440,height:940}});
  context.setDefaultTimeout(20000);
  const errors=[],actions=[];
  context.on("page",tab=>tab.on("pageerror",err=>{errors.push(String(err));console.error(err)}));
  await context.route("**/*",route=>{
   const request=route.request();
   if(!request.url().startsWith(origin+"/")){errors.push("non-local");return route.abort()}
   if(request.method()==="POST"){
    const input=request.postDataJSON(),target=new URL(request.url()).pathname;
    actions.push([target,input.action]);
    if(["interface_language","appearance"].includes(input.action))return route.fulfill({json:true});
    if(input.data?.online||target==="/api"&&["production_update","production_scratch","review_guide","stop"].includes(input.action)){
      errors.push("unexpected "+input.action);return route.abort()
    }
   }
   return route.continue()
  });

  const page=await context.newPage();
  const loc=x=>page.locator(x),click=async id=>page.click("#"+id);
  const fit=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"No page overflow");
  const viewport=async(width,height)=>{
    await page.setViewportSize({width,height});await page.waitForSelector(width<=900?"#navMore":"#railToggle");
    await fit()
  };
  const capture=async (name,selector)=>{
    if(!process.env.SHOTS)return;
    await page.evaluate(()=>Promise.all(document.getAnimations().filter(a=>a.animationName==="railRise").map(a=>a.finished)));
    const path="../work/nav-"+name+".png";
    if(selector)await loc(selector).screenshot({path});else await page.screenshot({path})
  };
  await page.goto(url);await page.waitForSelector("#pdNew");await page.waitForSelector("#pdFeatured .pdIdea");
  await page.evaluate(()=>document.fonts.ready);
  assert.equal(await page.title(),"Ultimate Channel Agent");
  assert.match(await loc(".brand").textContent(),/Ultimate\s+Channel Agent/);
  assert.equal(await loc(".brandNote").innerText(),"AI-Analytics for YouTube");
  const iconHref=await loc("link[rel=icon]").getAttribute("href");
  assert.match(iconHref,/^data:image\/svg\+xml/);
  const mark=require("node:fs").readFileSync(".agents/skills/ultimate-channel-agent/assets/ultimate.svg","utf8");
  const normalize=svg=>new DOMParser().parseFromString(svg,"image/svg+xml").documentElement.outerHTML;
  assert.equal(await page.evaluate(normalize,mark),await page.evaluate(normalize,decodeURIComponent(iconHref.split(",")[1])));
  assert.equal(await loc("#ultimateMark image, #ultimateMark filter, #ultimateMark text").count(),0);
  assert.equal(await loc("#ultimateMark").evaluate(mark=>getComputedStyle(mark).filter),"none");
  assert.equal(await loc("nav button:visible").count(),15);
  const badge=await loc("#ultimateMark").boundingBox();
  assert.ok(Math.abs(badge.width/badge.height-254/240)<.005&&badge.height>=30,"preserve the supplied artwork's aspect ratio");
  // Exercise the data URI at favicon size and sample the colors in the full-size artwork.
  const painted=await page.evaluate(async src=>{
    const img=new Image();img.src=src;await img.decode();
    const canvas=document.createElement("canvas");canvas.width=canvas.height=16;
    const ctx=canvas.getContext("2d");ctx.drawImage(img,0,0,16,16);
    const rgba=ctx.getImageData(0,0,16,16).data;
    const count=f=>Array.from({length:256},(_,i)=>f(...rgba.slice(i*4,i*4+4))).filter(Boolean).length;
    canvas.width=254;canvas.height=240;ctx.drawImage(img,0,0);
    const colors=[[90,25],[68,106],[201,103],[136,193],[111,111],[158,120]].map(([x,y])=>
     Array.from(ctx.getImageData(x,y,1,1).data).join(","));
    const corners=[[5,5],[249,5],[5,235],[249,235]].map(([x,y])=>ctx.getImageData(x,y,1,1).data[3]);
    const tinyCorners=[0,15,240,255].map(i=>rgba[i*4+3]);
    return {colors,corners,tinyCorners,
     purple:count((r,g,b,a)=>a>180&&b>140&&b>g*1.35&&b>r),
     white:count((r,g,b,a)=>a>180&&Math.min(r,g,b)>185)
    }
  },iconHref);
  assert.deepEqual(painted.corners,[0,0,0,0],"no square behind the artwork");
  assert.deepEqual(painted.tinyCorners,[0,0,0,0],"transparent favicon corners");
  assert.deepEqual(painted.colors,["195,66,229,255","99,0,171,255","237,100,252,255","147,32,193,255","255,255,255,255","231,231,231,255"]);
  assert.ok(painted.purple>65&&painted.white>=10,"purple layers and white play symbol visible at favicon scale");
  const groups=await loc("#sections .routeGroup").evaluateAll(groups=>groups.map(group=>
   [...group.querySelectorAll("button")].map(b=>b.id)));
  assert.deepEqual(groups,[["nav0","shAssistant","nav8","nav11"],["nav1","nav2","nav4"],["nav7","nav10","nav6","nav3"],["nav9","nav5","shModels","shTools"]]);
  for(let i=0;i<12;i++)assert.equal(await loc("#nav"+i+":visible").count(),1);
  const railCheck=async (w,h)=>{
   await viewport(w,h);
   const layout=await page.evaluate(()=>{
    const rect=q=>document.querySelector(q).getBoundingClientRect();
    const nav=document.querySelector("#sections");
    const colors=getComputedStyle(document.querySelector("#rail"));
    const tiles=Array.from(nav.querySelectorAll(".shortcuts button"));
    const [a,b,c,d]=tiles.map(el=>el.getBoundingClientRect());
    return {extra:nav.scrollHeight-nav.clientHeight,
      bg:colors.backgroundColor,light:document.documentElement.dataset.theme==="light",
      grid:a.top===b.top&&c.top===d.top&&a.bottom<c.top&&a.left===c.left&&b.left===d.left&&a.left!==b.left,
      tones:new Set(tiles.map(el=>getComputedStyle(el.querySelector(".i")).color)).size,
      gap:rect("#shModels").top-rect("#nav5").bottom,
      offset:rect("#railToggle").top-rect("#quickOpen").top,
      textAligned:Math.abs(rect(".brandNote").left-rect(".wordmark").left)<1&&rect(".brandNote").top>rect(".wordmark").bottom-1&&rect("#quickOpen span").height>0&&rect("#quickOpen span").height<26&&rect("#quickOpen kbd").height<26,
      brandFits:rect(".wordmark").right<=rect("#rail").right&&rect("#ultimateMark").left>=rect("#rail").left,
      searchFits:document.querySelector("#quickOpen").scrollWidth<=document.querySelector("#quickOpen").clientWidth+1,
      foot:rect(".railFoot").bottom, width:rect("#rail").width,
      clipped:Array.from(nav.querySelectorAll("button")).filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.id)}
   });
   if(process.env.SHOTS)console.log(w,h,JSON.stringify(layout));
   assert.equal(layout.bg,layout.light?"rgb(255, 255, 255)":"rgb(17, 18, 24)");
   assert.ok(layout.grid&&layout.tones===(layout.light?4:3),"two rows of colored shortcuts at "+w);
   if(w===901)await capture(layout.light?"narrow-en":"narrow","#rail");
   assert.ok(layout.foot<=h&&Math.abs(layout.offset)<14,"header and footer in view at "+w+"x"+h);
   assert.ok(layout.gap>=0&&layout.gap<=10,"adjacent channel and data links");
   assert.ok(layout.textAligned&&layout.brandFits&&layout.searchFits,"brand and search aligned at "+w);
   assert.deepEqual(layout.clipped,[]);
   assert.equal(layout.extra,0,"all routes in view at "+w+"x"+h);
  };
  assert.equal(await loc("#sections .iconTone").count(),12);
  assert.match(await loc(".railFoot #storage").innerText(),/ذخیره‌سازی محلی/);
  assert.equal(await loc(".railFoot .utilities button:visible").count(),3);
  await capture("desk","#rail");
  await click("nav0");await page.waitForSelector("#nav0.active");
  await page.waitForSelector("#shResume");
  assert.equal(await loc(".shGrid > .shPanel:visible").count(),4);
  assert.equal(await loc(".shReport .stat:visible").count(),4);
  assert.match(await loc(".shProject").innerText(),/A sample/);
  await click("shResume");await page.waitForSelector("#pdEdit");
  await click("nav0");await page.waitForSelector("#shNew");
  await click("shNew");await page.waitForSelector("#pd-title");
  assert.equal(await page.inputValue("#pd-title"),"");
  await click("nav0");await page.waitForSelector("#shAssistant");
  await click("shAssistant");await page.waitForSelector('#caNav [data-lab="ask"][aria-pressed="true"]');
  await click("caClose");await click("shTools");await page.waitForSelector("#qfText");await page.keyboard.press("Escape");
  await click("nav11");await page.waitForSelector("#pdNew");
  for(const [w,h] of [[901,720],[1050,800],[1280,801],[1366,850],[1440,921],[1440,947],[1600,1051],[1600,1101],[1920,1080],[2298,1303],[2298,1247]])await railCheck(w,h);
  await capture("tall","#rail");
  await railCheck(1366,768);await capture("small","#rail");
  await click("railToggle");await page.waitForSelector("html.compactRail");
  const compactTiles=await loc("#sections .shortcuts button").evaluateAll(nodes=>nodes.map(b=>b.getBoundingClientRect()));
  assert(compactTiles.every((b,i)=>!i||b.top>=compactTiles[i-1].bottom),"single column when collapsed");
  await capture("fold","#rail");assert((await loc("#rail").boundingBox()).width<=88);
  await loc("#nav7").hover();await page.waitForSelector("#railTip");assert.equal(await loc("#railTip").innerText(),"تحلیل ویدیو");
  await click("quickOpen");await page.waitForSelector("#qfText");await page.keyboard.press("Escape");
  await page.reload();await page.waitForSelector("html.compactRail #pdNew");
  await click("railToggle");await click("pdNew");await page.fill("#pd-title","نوشتهٔ آزمایشی");
  for(const [w,h] of [[901,650],[768,1024],[320,640],[360,780],[390,844]]){
   await viewport(w,h);
   assert.equal(await page.inputValue("#pd-title"),"نوشتهٔ آزمایشی");
   assert(await loc(".brandNote").isVisible());
   if(w>900)continue;
   const branding=await loc(".brand").boundingBox(),controls=await loc(".utilities").boundingBox();
   assert.ok(branding.x>=controls.x+controls.width,"non-overlapping mobile header");
   if(w===320)await capture("tiny","#rail");
   assert.equal(await loc("#sections .route:visible").count(),5);
   const rects=await loc("#sections button").evaluateAll(nodes=>nodes.map(b=>b.getBoundingClientRect()));
   assert(rects.every(b=>b.height>=44&&b.top===rects[0].top&&b.bottom<=h));
   await click("navMore");await page.waitForSelector("#morePanel[open]");
   await fit();assert.equal(await loc("#moreList button:visible").count(),9);
   await page.keyboard.press("Escape");await page.waitForSelector("#morePanel",{state:"hidden"});
   assert.equal(await loc("#navMore").getAttribute("aria-expanded"),"false")
  }
  await click("navMore");page.once("dialog",d=>d.dismiss());await click("nav6");
  assert.equal(await page.inputValue("#pd-title"),"نوشتهٔ آزمایشی");
  assert.equal(await loc("#nav11").getAttribute("aria-current"),"page");
  page.once("dialog",d=>d.accept());await click("nav0");await page.waitForSelector("#nav0.active");
  await capture("mobile");
  await click("navMore");await capture("sheet");await click("nav3");await page.waitForSelector("#comments");
  assert(await loc("#navMore.active").isVisible());assert(!await loc("#morePanel").isVisible());
  await click("navMore");assert.equal(await loc("#nav3").getAttribute("aria-current"),"page");
  await click("moreClose");
  await viewport(568,320);await click("navMore");await click("moreClose");
  await click("navMore");await page.mouse.click(14,12);await page.waitForSelector("#morePanel",{state:"hidden"});
  await viewport(390,844);await click("lang");await page.click('#languagePicker [data-locale="en"]');
  await page.waitForSelector('html[lang="en"][dir="ltr"] #navMore');
  await click("theme");await page.waitForSelector('html[data-theme="light"]');
  await viewport(320,680);await click("navMore");await fit();await capture("en");
  await viewport(1440,980);assert(!await loc("#morePanel").isVisible());
  assert.equal(await loc("nav button:visible").count(),15);
  await capture("light","#rail");
  for(const [w,h] of [[901,720],[1050,800],[1366,768],[1600,1051],[1920,1080]])await railCheck(w,h);
  await click("nav11");await page.waitForSelector("#pdNew");
  await viewport(390,844);
  const [practice]=await Promise.all([context.waitForEvent("page"),click("deskSwitch")]);
  await practice.setViewportSize({width:390,height:844});await practice.waitForSelector("#pdNew");
  assert.equal(await practice.locator("nav button:visible").count(),3);
  assert(!await practice.isVisible("#navMore"));assert(!await practice.isVisible("#stop"));
  await practice.setViewportSize({width:1366,height:768});
  await practice.waitForSelector("#railToggle");
  assert.match(await practice.innerText("#storage"),/حافظهٔ موقت|In memory/);
  assert(!await practice.isVisible("#stop"));
  const touch=await context.newPage();
  await touch.setViewportSize({width:360,height:740});
  await touch.goto(url);await touch.waitForSelector("#pdNew");
  await touch.tap("#navMore");await touch.tap("#nav5");
  await touch.waitForSelector("#navMore.active");await touch.close();
  assert.deepEqual(errors,[]);
  console.log("PASS Ultimate navigation, branding, both themes, RTL and LTR, saved layout, draft guards, keyboard, 5 mobile shortcuts, 9 more routes, restricted rehearsal")
 }finally{if(browser)await browser.close();svc.kill()}
})().catch(err=>{console.error(err);process.exitCode=1});
