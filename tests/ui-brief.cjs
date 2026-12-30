const fs=require("node:fs"),{chromium}=require("playwright"),assert=require("node:assert/strict");
const program=String.raw`import sys
sys.path.insert(0,"tests")
import test_v2_assistant as fixtures
from ultimate_channel_agent import app,base,server,connection,local_models,thumbnails
lab=fixtures.Assistant()
lab.setUp()
app.HOME=base.HOME
thumbnails.download=lambda v:None
thumbnails.avatar=lambda url:None
connection.status=lambda p:dict(connected=False,interval=0,days=28,window="")
from ultimate_channel_agent import revisions,metrics
from test_v2_brief import valid
import json
w=metrics.history(lab.p)[0]
for item in w["items"]:item["format"]="short"
base.save(revisions.target(lab.p,w),w)
mock=valid()
mock["ideas"][2]["ref"]="V1"
local_models.available=lambda:dict(running=True,names=["writer"],textOnly=["writer"],embeddingOnly=[])
local_models._api=lambda *a,**kw:sys.exit("unexpected request")
local_models.chat=lambda *a,**kw:json.dumps(mock)
with server.build() as srv:
 print("http://"+srv.local+"/",flush=True)
 srv.serve_forever()`;
(async()=>{
const svc=require("node:child_process").spawn("python",["-B","-c",program],{windowsHide:true,stdio:["ignore","pipe","inherit"]});
let browser;
try{
 const url=await new Promise((ok,fail)=>{svc.stdout.once("data",b=>ok(b.toString().trim()));svc.on("exit",()=>fail(Error("end")))});
 browser=await chromium.launch({executablePath:process.env.CHROME||undefined,headless:true});
 const ctx=await browser.newContext({viewport:{width:1440,height:980},acceptDownloads:true});
 const errors=[];
 await ctx.route("**/*",route=>{
   const req=route.request();
   if(!req.url().startsWith(url)||req.method()==="POST"&&req.postDataJSON().data?.online){errors.push("nonlocal");return route.abort()}
   return route.continue()
 });
 const pg=await ctx.newPage();pg.setDefaultTimeout(9000);
 pg.on("pageerror",err=>{errors.push(String(err));console.error(err)});
 const loc=x=>pg.locator(x),field=k=>loc("#ca"+k),fill=(k,s)=>field(k).fill(s),click=k=>field(k).click();
 const panel=k=>loc('[data-lab="'+k+'"]').click();
 await pg.goto(url);await click("Launch");await pg.waitForSelector("#caBody .caStats");await panel("ask");

 await click("BriefSample");
 const q=await field("Question").inputValue();assert.match(q,/شورت/);
 await click("Ask");await pg.waitForSelector(".caBrief .caFacts");
 assert.equal(await field("Question").inputValue(),q);
 assert.equal(await loc(".caPart").count(),0);
 await click("Models");await pg.waitForSelector("[data-llm]");await loc("[data-llm]").first().click();
 await click("Ask");await pg.waitForSelector(".caPart");
 assert.equal(await loc(".caPart").count(),12);
 assert.equal(await field("Question").inputValue(),"");
 const [dl]=await Promise.all([pg.waitForEvent("download"),click("BriefFile1")]);
 const txt=fs.readFileSync(await dl.path(),"utf8");
 assert.ok(txt.includes("نورپردازی با پنجره")&&txt.includes("نور در سایه")&&txt.includes("V2")&&txt.includes(q));
 for(const width of [320,390,780,1040,1440]){
   await pg.setViewportSize({width,height:850});assert.ok(await field("Body").evaluate(e=>e.scrollWidth<=e.clientWidth+1),"overflow "+width)
 }
 await panel("metrics");await panel("ask");assert.equal(await loc(".caPart").count(),12);
 await click("ClearThread");assert.equal(await loc(".caBrief").count(),0);
 console.log("PASS Offline brief, retained question, model selection, full draft, export, 5 viewport widths, clear.");
 assert.deepEqual(errors,[]);
}finally{if(browser)await browser.close();svc.kill()}
})().catch(err=>{console.error(err);process.exitCode=1});
