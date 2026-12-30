// Headless, disposable channel. Deny external requests, OAuth and all hosted inference.
const {chromium}=require("playwright"),assert=require("node:assert/strict");
const {spawn}=require("node:child_process"),path=require("node:path");
(async()=>{
 const upload=process.argv.includes("--mock-upload");
 const svc=spawn("python",["-B","tests/serve_onboarding.py",upload?"studio-upload":"ai-hub"],{windowsHide:true,stdio:["ignore","pipe","inherit"]});
 let browser,page;
 const errors=[];
 try{
  const url=await new Promise((ok,no)=>{
   svc.stdout.on("data",b=>{const m=b.toString().match(/http:\/\/127\.0\.0\.1:\d+/);if(m)ok(m[0])});
   svc.on("exit",()=>no(Error("Fixture stopped")))
  });
  browser=await chromium.launch({executablePath:process.env.CHROME||undefined,headless:true});
  const ctx=await browser.newContext({locale:"fa-IR",viewport:{width:1360,height:910}});
  await ctx.route("**/*",route=>{
   const req=route.request();
   if(!req.url().startsWith(url+"/")){errors.push("nonlocal");return route.abort()}
   if(req.method()==="POST"){
    const {action,data}=req.postDataJSON();
    if(data?.model?.startsWith("@")||(action==="content_upload"&&!upload)||action==="ai_probe"){
     errors.push("blocked "+action);return route.abort()
    }
   }
   return route.continue()
  });
  page=await ctx.newPage();page.setDefaultTimeout(11000);
  page.on("pageerror",err=>errors.push(err.message));
  page.on("dialog",d=>d.accept());
  page.on("response",async r=>{if(r.status()>=400)console.error(r.status(),(await r.text()).slice(0,240))});
  const click=k=>page.locator('[data-cs="'+k+'"]').click(),field=k=>page.locator('[data-field="'+k+'"]');
  const idle=()=>page.locator('#contentStudio:not([aria-busy])').waitFor({timeout:150000});
  const shot=async n=>{if(process.env.FD_SHOTS)await page.screenshot({path:path.join(process.env.FD_SHOTS,"studio-"+n+".png")})};
  const layout=async()=>assert.equal(await page.locator("#contentStudio main").evaluate(x=>x.scrollWidth<=x.clientWidth+1),true);
  await page.goto(url+"/#production?owner=lab");
  await page.click("#pdStudio");await idle();await field("topic").waitFor();
  await shot("brief");
  assert.doesNotMatch(await field("writer").innerHTML(),/openai|gpt-/i);
  if(process.argv.includes("--director-real")){
   await page.locator(".csDirector details summary").click();
   const review=page.locator("[data-dir-review]"),photo=page.locator("[data-dirphoto]");
   await review.check();
   await photo.setInputFiles({name:"local.png",mimeType:"image/png",buffer:await page.screenshot()});
   await field("language").selectOption("en");
   await field("topic").fill("A practical lesson on listening when a friend says nobody listened during a meeting. Demonstrate two short empathetic responses.");
   await field("format").selectOption("wide");
   assert.ok(await review.isChecked());
   assert.equal(await photo.evaluate(e=>e.files[0]?.name),"local.png");
   await photo.setInputFiles([]);
   await layout();await shot("director");
   const actions=[];
   page.on("request",r=>{if(r.method()==="POST")actions.push(r.postDataJSON().action)});
   await click("direct");
   await page.locator('#contentStudio:not([aria-busy])').waitFor({timeout:480000});
   const report=()=>page.locator("#contentStudio [role=status]").innerText();
   assert.ok(actions.includes("content_direct")&&!actions.includes("content_render"),await report());
   assert.equal(await page.locator("#contentStudio .csError").count(),0,await report());
   await page.locator(".moPreview canvas").waitFor();
   assert.match(await field("caption").inputValue(),/[A-Za-z]/);
   await click("finish");await click("render");await idle();
   const status=await report();
   assert.ok(actions.includes("content_render"),status);
   assert.equal(await page.locator("#contentStudio .csError").count(),0,status);
   assert.ok(!actions.some(a=>a==="content_upload"||a==="ai_run"||a==="content_review"));
   await page.waitForFunction(()=>document.querySelector("#contentStudio video")?.readyState>=1);
   assert.equal(await page.locator('[data-cs="get-narration.wav"]').count(),1);
   assert.equal(await page.locator('[data-cs="get-mix.wav"]').count(),1);
   await layout();await shot("direct-out");
   if(process.env.FD_SHOTS){
    const [download]=await Promise.all([page.waitForEvent("download"),click("get-video.mp4")]);
    await download.saveAs(path.join(process.env.FD_SHOTS,"narrated.mp4"))
   }
   await click("tab-1");await page.locator(".moPreview canvas").waitFor();
   await field("caption").fill("Listen first.");await click("save");await idle();
   assert.deepEqual(errors,[]);console.log("PASS · local Qwen topic to voiced wide video and edited version");return
  }
  for(const [sample,index] of ["poker","product","dialog"].map((x,i)=>[x,i])){
   if(index)await click("blank");
   await click("sample-"+sample);
   if(index===1){
    await field("language").selectOption("en");
    await field("topic").fill("One shoe, two looks");
    await field("fact1").fill("Cross the white laces from side to side.");
    await field("fact2").fill("Compare that to a straight bar pattern.");
    await field("goal").fill("Which look do you prefer?");
   }
   await click("write");await idle();await field("text").waitFor();
   if(index===0){
    await click("save");await idle();await click("add");await click("remove");
    await click("scene-1");await click("prev");await click("next");await shot("board");
   }
   if(index===1)await field("format").selectOption("wide");
   if(process.argv.includes("--motion")){
    const mo=k=>page.locator('[data-mo="'+k+'"]'),param=k=>page.locator('[data-mval="'+k+'"]');
    await page.locator(".moPreview canvas").waitFor();
    if(index===0){
     await mo("classic").click();await field("style").waitFor();
     await mo("animated").click();await page.locator(".moPreview canvas").waitFor()
    }
    await param("template").selectOption(["stat","compare","steps"][index]);
    await param("details").fill(["۷۵٪","White laces | Straight bars","مکث کن | گوش کن | بپرس"][index]);
    await param("camera").selectOption("glide");await param("transition").selectOption("wipe");
    await page.locator(".moStack summary").click();
    await param("addKind").selectOption("bar");await mo("add").click();
    await mo("key").click();await param("x").fill("32");await param("x").blur();
    await page.locator("[data-mscrub]").press("End");await mo("key").click();
    await param("x").fill("48");await param("x").blur();
    await mo("jump0").click();assert.equal(await param("x").inputValue(),"32");
    if(index===1){
     const data=await page.evaluate(()=>{const c=document.createElement("canvas");c.width=64;c.height=64;
      const g=c.getContext("2d");g.fillStyle="#a5efcd";g.fillRect(22,16,20,20);return c.toDataURL().split(",")[1]});
     await page.locator("[data-masset]").setInputFiles({name:"tile.png",mimeType:"image/png",buffer:Buffer.from(data,"base64")});
     await idle();await param("effect").selectOption("flip");await param("angle").fill("-15");await param("angle").blur();
     const cv=page.locator(".moPreview canvas");await cv.scrollIntoViewIfNeeded();
     const box=await cv.boundingBox();
     const x=box.x+box.width*.27,y=box.y+box.height*.72;
     await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+39,y-31,{steps:5});await page.mouse.up();
     assert.ok(Number(await param("x").inputValue())>31,"Drag in the preview should update image position");
    }
    await mo("play").click();
    await page.waitForFunction(()=>Number(document.querySelector("[data-mscrub]").value)<54);
    await mo("play").click();await layout();await shot("motion-"+index)
   }
   if(index===2){await page.setViewportSize({width:390,height:844});await layout();await shot("mobile")}
   if(process.argv.includes("--audio")){
    await page.locator(".saScene summary").click();
    await page.locator('[data-sound=mood]').selectOption("build");
    await page.locator('[data-sound=cueSound]').selectOption("tap");
    if(process.argv.includes("--motion"))await page.locator("[data-mval=sound]").selectOption("check")
   }
   await click("finish");
   if(index===1){
    await field("voice").selectOption("slt");
    if(process.argv.includes("--local-art")){
     await field("artPrompt").fill("White canvas sneaker on a teal studio background, soft studio lighting, no type");
     await click("illustrate");await idle();
     assert.equal(await page.locator('[data-cs="nophoto"]').count(),1,await page.locator("#contentStudio [role=status]").innerText());
     await shot("cover")
    }
   }
   if(index===2){
    await field("voice").selectOption("recorded");
    const buffer=Buffer.alloc(44+16000*2*6);
    buffer.write("RIFF");buffer.writeUInt32LE(buffer.length-8,4);buffer.write("WAVEfmt ",8);buffer.writeUInt32LE(16,16);
    buffer.writeUInt16LE(1,20);buffer.writeUInt16LE(1,22);buffer.writeUInt32LE(16000,24);buffer.writeUInt32LE(32000,28);
    buffer.writeUInt16LE(2,32);buffer.writeUInt16LE(16,34);buffer.write("data",36);buffer.writeUInt32LE(buffer.length-44,40);
    await page.locator('[data-file=audio]').setInputFiles({name:"test.wav",mimeType:"audio/wav",buffer});
    await idle();await layout()
   }
   if(process.argv.includes("--audio")){
    const sound=k=>page.locator('[data-sound="'+k+'"]');
    await sound("effects").check();
    if(index===0){
     await sound("mode").selectOption("score");await sound("style").selectOption("cinema");
     await page.locator("[data-remix]").click();await sound("music").press("ArrowRight");
    }else{
     await sound("mode").selectOption("library");
     if(index===1){
      const buffer=Buffer.alloc(44+16000*2*11);
      buffer.write("RIFF");buffer.writeUInt32LE(buffer.length-8,4);buffer.write("WAVEfmt ",8);buffer.writeUInt32LE(16,16);
      buffer.writeUInt16LE(1,20);buffer.writeUInt16LE(1,22);buffer.writeUInt32LE(16000,24);buffer.writeUInt32LE(32000,28);
      buffer.writeUInt16LE(2,32);buffer.writeUInt16LE(16,34);buffer.write("data",36);buffer.writeUInt32LE(buffer.length-44,40);
      for(let j=44;j<buffer.length;j+=2)buffer.writeInt16LE(Math.floor(4200*Math.sin(j*.065)),j);
      await page.locator("[data-musicfile]").setInputFiles({name:"local-test.wav",mimeType:"audio/wav",buffer});
      await idle();assert.ok(await sound("track").inputValue(),await page.locator("#contentStudio [role=status]").innerText());
      await sound("offset").fill("8");await sound("offset").blur();
     }else{
      await sound("track").selectOption({index:1});await sound("loop").uncheck();await sound("duck").uncheck()
     }
    }
    await sound("from").selectOption("1");await page.locator("[data-listen]").click();await idle();
    await page.locator(".saListen audio:not([hidden])").waitFor();
    await page.waitForFunction(()=>document.querySelector(".saListen audio")?.readyState>=1);
    await layout();await shot("sound-"+index)
   }
   await click("render");await idle();
   assert.equal(await page.locator("#contentStudio .csError").count(),0,await page.locator("#contentStudio [role=status]").innerText());
   await page.waitForFunction(()=>document.querySelector("#contentStudio video")?.readyState>=1);
   const v=await page.locator("#contentStudio video").evaluate(el=>[el.videoWidth,el.videoHeight,el.duration]);
   assert.deepEqual(v.slice(0,2),index===1?[1280,720]:[720,1280]);assert.ok(v[2]>=3);
   await layout();await shot("export-"+index);
   if(index)assert.equal(await page.locator('[data-cs="get-narration.wav"]').count(),1);
   if(process.argv.includes("--audio"))assert.equal(await page.locator('[data-cs="get-mix.wav"]').count(),1);
   assert.equal(await page.locator('[data-cs="upload"]').count(),0);
   if(upload){
    await field("visibility").selectOption("schedule");
    await field("when").fill("2099-01-01T15:00");
    await field("kids").selectOption("no");await field("synthetic").selectOption("no");
    await click("review");await idle();await shot("review");
    await click("upload");await idle();
    assert.match(await page.locator("#contentStudio main").innerText(),/abcdefghijk/);
    assert.deepEqual(errors,[]);console.log("PASS · mock schedule, upload receipt");return
   }
   const [download]=await Promise.all([page.waitForEvent("download"),click("get-subtitles.srt")]);
   assert.equal(download.suggestedFilename(),"subtitles.srt");
   console.log(sample,v)
  }
  await click("blank");await field("saved").selectOption({index:1});await idle();await page.locator("video").waitFor();
  if(process.argv.includes("--audio")){
   await click("tab-2");assert.equal(await page.locator("[data-sound=mode]").inputValue(),"library");
   assert.equal(await page.locator("[data-sound=duck]").isChecked(),false);await click("tab-3")
  }
  if(process.argv.includes("--motion")){
   await click("tab-1");
   assert.equal(await page.locator("[data-mval=template]").inputValue(),"steps");
   await page.locator(".moStack summary").click();
   await page.locator("[data-mo=jump0]").click();
   assert.equal(await page.locator("[data-mval=x]").inputValue(),"32");await layout()
   await click("tab-3");
  }
  await click("blank");await click("sample-poker");await field("writer").selectOption("qwen-offline-test");await click("write");await idle();
  assert.ok(await field("cue").inputValue());
  assert.deepEqual(errors,[]);console.log("PASS · local studio")
 }catch(err){
  if(page)console.error((await page.locator("body").innerText()).slice(-400),errors);
  throw err
 }finally{
  if(page)await page.evaluate(async()=>{await call("stop")}).catch(()=>{});
  if(browser)await browser.close();
  if(svc.exitCode===null){
   await Promise.race([new Promise(r=>svc.on("exit",r)),new Promise(r=>setTimeout(r,1400))]);
   if(svc.exitCode===null)svc.kill()
  }
 }
})().catch(err=>{console.error(err);process.exitCode=1});
