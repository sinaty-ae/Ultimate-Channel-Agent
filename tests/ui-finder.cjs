// Run every finder destination in a disposable, offline channel.
const {chromium}=require("playwright"),assert=require("node:assert/strict");
const program=String.raw`import sys
sys.path.insert(0,"tests")
import test_production as fixtures
from ultimate_channel_agent import app,base,google,production,server,connection,thumbnails
lab=fixtures.Work()
lab.setUp()
p=lab.p
assert p["slug"]=="lab"
app.HOME=base.HOME
app.seed()
connection.status=lambda p:dict(connected=True,interval=0,days=28,window="")
def deny(*a,**kw):raise AssertionError("offline")
google.request=deny
thumbnails.download=lambda v:None
thumbnails.avatar=lambda url:None
from ultimate_channel_agent import rivals
from test_radar import fixture,candidate
import time
now=int(time.time())
s=fixture(p,now)
candidate(s,now,"UC"+"d"*22)
rivals.save(p,s)
with server.build(0) as srv:
 print("http://"+srv.local,flush=True)
 srv.serve_forever()`;
const svc=require("node:child_process").spawn("python",["-B","-c",program],{windowsHide:true,stdio:["ignore","pipe","inherit"]});
(async()=>{
 const url=await new Promise((ok,fail)=>{svc.stdout.on("data",d=>ok(d.toString().trim()));svc.on("exit",()=>fail(Error("end")))});
 const browser=await chromium.launch({executablePath:process.env.CHROME||undefined,headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:1080}});
 const errors=[],actions=[];
 try{
  page.setDefaultTimeout(15500);
  page.on("pageerror",err=>{errors.push(String(err));console.error(err)});
  await page.route("**/*",async route=>{
   const request=route.request();
   if(!request.url().startsWith(url+"/")){errors.push("non-local");return route.abort()}
   if(request.method()==="POST"){
    const input=request.postDataJSON();
    actions.push(input.action);
    if(input.action==="decisions")await new Promise(ok=>setTimeout(ok,330));
    if(input.action==="appearance")return route.fulfill({json:true});
    if(input.data?.online){errors.push("unexpected search");return route.abort()}
   }
   return route.continue()
  });
  const click=id=>page.click("#"+id),ready=selector=>page.waitForSelector("#view:not([aria-busy]) "+selector);
  const fit=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"horizontal overflow");
  await page.goto(url+"/#production");await ready("#pdNew");
  const targets=[
   "#pdNew","#pick-pdPick","#pdGuide[open]","#pdAudience[open]","#pdArchive[open]","#pdCompareIdeas[open]","#pdRecall[open]",
   '[data-pd-tab="week"][aria-pressed=true]','[data-pd-tab="review"][aria-pressed=true]','[data-pd-tab="ledger"][aria-pressed=true]','[data-pd-tab="ledger"][aria-pressed=true]','[data-pd-tab="copies"][aria-pressed=true]',
   "#rdTabtopics[aria-pressed=true]",".raColumns",".rsGrid","#rdTabscout[aria-pressed=true]","#rdTabpeers[aria-pressed=true]",
   "#rdTabintel[aria-pressed=true]","#rdTabstrategy[aria-pressed=true]","#rdTabhealth[aria-pressed=true]","#rdTabhistory[aria-pressed=true]","#rdTabalerts[aria-pressed=true]",
   ...["archive","needs","trends","visual","checks","track","accuracy","health","pulse"].map(v=>'[data-ic="'+v+'"][aria-pressed=true]'),
   ...Array(3).fill('[data-pd-tab="review"][aria-pressed=true]'),"#watchReview[open]","#flowReview[open]","#sourceReview[open]",'[data-pd-tab="ledger"][aria-pressed=true]'
  ];
  for(const [idx,dest] of targets.entries()){
   await click("quickOpen");await waitOptions();await click("qfOpt"+idx);
   await ready(dest);
   if(dest==="#pdArchive[open]")await click("pdCloseShelf");
   assert.equal(await page.textContent("#notice"),"",dest);
   await fit()
  }
  async function waitOptions(){await page.waitForSelector("#qfOpt0");assert.equal(await page.locator("#qfItems [role=option]").count(),53)}
  for(const i of [1,2,3,4,5,6,7,8,9,10,11,0]){
   await click("quickOpen");await waitOptions();await click("qfOpt"+(targets.length+i));
   await page.waitForSelector("#nav"+i+'[aria-current="page"]');
   await fit()
  }
  const jump=async term=>{await click("quickOpen");await page.fill("#qfText",term);await page.keyboard.press("Enter")};
  for(const [term,title] of [["تحلیل و رشد","تحلیل ویدیو"],["تولید محتوا","میز تولید"],["پروژه جدید","پروژهٔ جدید"],["هوش مصنوعی","دستیار هوشمند"],["کانال و آمار","کانال و تنظیمات"],
   ["اتصال به یوتیوب","کانال و تنظیمات"],["اتصال یوتیوب","کانال و تنظیمات"],["وارد کردن آمار","کانال و تنظیمات"],
   ["پیشنهاد امروز","امروز چی بسازم؟"],["پیشنهادهای امروز","امروز چی بسازم؟"],["پيشنهاد امروز","امروز چی بسازم؟"]]){
   await click("quickOpen");await page.fill("#qfText",term);
   assert.equal(await page.locator("#qfOpt0 bdi").first().innerText(),title,term);await page.keyboard.press("Escape")
  }
  await jump("تحقیق و نظرات");await ready("#comments");await page.fill("#comments","uncommitted local review");
  page.once("dialog",x=>x.dismiss());await jump("پایش رقبا");assert.equal(await page.inputValue("#comments"),"uncommitted local review");
  await page.fill("#comments","");await jump("تحلیل ویدیو");
  await page.waitForSelector('#nav7[aria-current=page]');await click("lang");
  await page.waitForSelector("html[lang=en] #quickOpen");
  for(const width of [1440,1024,840,390,320]){
   await page.setViewportSize({width,height:740});await fit();await click("quickOpen");await waitOptions();await fit();
   await page.fill("#qfText","كـشف هوشمند");assert.equal(await page.locator("#qfItems [role=option]").count(),1);
   await page.keyboard.press("Escape");await page.waitForSelector("#quickDialog",{state:"hidden"})
  }
  await jump("میز تولید");await ready("#pdNew");
  assert(!actions.some(a=>["production_update","save_draft","radar_feedback","growth_update","plan","remember"].includes(a)));
  assert.deepEqual(errors,[]);console.log("PASS 53 destinations, bilingual lookup, mobile, draft cancel, navigation only");
 }catch(e){console.error(errors,actions.slice(-7),await page.evaluate(()=>[document.querySelector("#notice")?.textContent,document.querySelector("#view")?.innerText.slice(0,480),innerWidth,document.documentElement.scrollWidth]));throw e}
 finally{await browser.close();svc.kill()}
})().catch(err=>{svc.kill();console.error(err);process.exitCode=1});
