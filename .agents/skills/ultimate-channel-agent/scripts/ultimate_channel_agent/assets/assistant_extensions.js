"use strict";
// Optional tools share one modal, one channel/interval guard and no network permissions.
window.assistantExtras=(()=>{
 const panels=new Map();
 let active;
 function add(key,label,view){panels.set(key,{label,view})}
 const tabs=()=>Object.fromEntries([...panels].map(([key,v])=>[key,f(...v.label)]));
 const render=(key,h)=>{active=panels.get(key).view(h);return active.html};
 const connect=()=>active.connect();
 function download(name,content,type="text/plain;charset=utf-8"){
  const link=document.createElement("a");
  link.href=URL.createObjectURL(new Blob([content],{type}));link.download=name;
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),3000)
 }
 function choose(id,label,types){
  return `<label class="caPicker">${esc(label)}<input type="file" id="ca${id}" accept="${esc(types)}"></label>`
 }
 const time=s=>new Date(Math.round(s*1000)).toISOString().slice(11,23).replace(".",",");
 function once(media,event,fn){
  return new Promise((ok,fail)=>{
    const done=err=>{clearTimeout(timer);media.removeEventListener(event,on);media.removeEventListener("error",bad);err?fail(err):ok()};
    const on=()=>done(),bad=()=>done(Error(f("کُدک پشتیبانی نمی‌شود.","Unsupported media codec.")));
    const timer=setTimeout(bad,8000);media.addEventListener(event,on);media.addEventListener("error",bad);
    fn()
  })
 }
 async function renderShort(file,from,to,h){
   if(!file.type.startsWith("video/")||!Number.isFinite(from)||!Number.isFinite(to)||from<0||to-from<.5||to-from>90)
    throw Error(h.t("ویدیو و بازهٔ نیم تا ۹۰ ثانیه لازم است.","Choose video and a 0.5–90s interval."));
   const v=document.createElement("video"),cv=document.createElement("canvas"),url=URL.createObjectURL(file);
   v.playsInline=true;v.muted=true;v.preload="auto";cv.width=720;cv.height=1280;
   const c=cv.getContext("2d",{alpha:false});
   let stream,audio,recorder,id;
   try{
    await once(v,"loadedmetadata",()=>{v.src=url});
    if(!Number.isFinite(v.duration)||to>v.duration+.04)throw Error(h.t("مدت ویدیو با بازه هماهنگ نیست.","Interval outside video."));
    if(!v.captureStream||!window.MediaRecorder||!cv.captureStream)throw Error(h.t("ضبط محلی در این مرورگر پشتیبانی نمی‌شود.","Recording is not supported in this browser."));
    const mimeType=["video/webm;codecs=vp8,opus","video/webm"].find(q=>MediaRecorder.isTypeSupported(q));
    if(!mimeType)throw Error("WebM codec unavailable");
    await once(v,"seeked",()=>{v.currentTime=from});
    const scale=Math.min(cv.width/v.videoWidth,cv.height/v.videoHeight),w=scale*v.videoWidth,height=scale*v.videoHeight;
    function frame(){
     c.fillStyle="#10131C";c.fillRect(0,0,720,1280);
     c.drawImage(v,(720-w)/2,(1280-height)/2,w,height)
    }
    frame();stream=cv.captureStream(25);audio=v.captureStream();
    for(const a of audio.getAudioTracks())stream.addTrack(a);
    const chunks=[];
    recorder=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:3500000});
    recorder.ondataavailable=ev=>{if(ev.data.size)chunks.push(ev.data)};
    const done=new Promise(resolve=>{recorder.onstop=resolve});
    const started=Date.now();
    recorder.start(500);await v.play();
    await new Promise((ok,fail)=>{
      id=setInterval(()=>{
       if(!h.live()||v.error||Date.now()-started>(to-from)*1400+5000||recorder.state==="inactive"){
        clearInterval(id);fail(Error(h.t("خروجی متوقف شد.","Recording interrupted.")));return
       }
       if(v.ended||v.currentTime>=to){clearInterval(id);ok();return}
       frame();
       h.status(h.t("ساخت نسخهٔ عمودی ","Rendering portrait ")+Math.round((v.currentTime-from)/(to-from)*100)+"%")
      },35)
    });
    v.pause();recorder.stop();await done;
    if(!chunks.length)throw Error("No frames");
    if(h.live()){
      download("short-"+Math.round(from*1000)+"-"+Math.round(to*1000)+".webm",new Blob(chunks,{type:"video/webm"}),"video/webm");
      h.status(audio.getAudioTracks().length?h.t("فایل آماده شد. صدا و زمان برش را بررسی کن.","File ready. Check sound and boundaries."):h.t("خروجی بدون صدا بود. ترک صدا در دسترس نبود.","Silent file. Audio track unavailable."),!audio.getAudioTracks().length)
    }
   }finally{
     clearInterval(id);v.pause();if(recorder?.state==="recording")recorder.stop();
     for(const s of [stream,audio])s?.getTracks().forEach(x=>x.stop());
     v.removeAttribute("src");v.load();URL.revokeObjectURL(url)
   }
 }
 async function frames(file,h){
   if(!file.type.startsWith("video/"))return {};
   const v=document.createElement("video"),url=URL.createObjectURL(file);
   v.muted=true;v.preload="auto";
   try{
    await once(v,"loadedmetadata",()=>{v.src=url});
    const {duration,videoWidth:width,videoHeight:height}=v;
    if(!Number.isFinite(duration)||duration>3600||duration<.1||!width)throw Error(h.t("مدت یا قالب نامعتبر","Unsupported duration / format"));
    const canvas=document.createElement("canvas");canvas.width=80;canvas.height=45;
    const c=canvas.getContext("2d",{willReadFrequently:true}),rows=[];
    const step=Math.max(.5,(duration-4)/214);
    let last;
    for(let second=.03;second<duration&&h.live();second=second<4?second+.4:second+step){
      await once(v,"seeked",()=>{v.currentTime=second});
      c.drawImage(v,0,0,80,45);
      const pixels=c.getImageData(0,0,80,45).data;
      let lum=0,diff=0;
      for(let i=0;i<pixels.length;i+=4){
       lum+=.213*pixels[i]+.715*pixels[i+1]+.072*pixels[i+2];
       if(last)for(let k=i;k<i+3;k++)diff+=Math.abs(pixels[k]-last[k])/3
      }
      last=pixels;
      rows.push([+second.toFixed(3),lum/3600,diff/3600]);
      if(h.live())h.status(h.t("نمونه‌گیری… ","Sampling… ")+Math.round(second/duration*100)+"%")
    }
    return {duration,width,height,frames:rows}
   }finally{v.removeAttribute("src");v.load();URL.revokeObjectURL(url)}
 }
 async function sound(file,transcription=false){
    const limit=transcription?640:96;
    if(file.size>limit*1024*1024)throw Error(f("برای فایل بزرگ‌تر، صدای جداشده را انتخاب کن. حداکثر ","Choose an audio-only export for larger media. Limit ")+limit+" MiB");
    const ctx=new OfflineAudioContext(1,1,16000);
    const audio=await ctx.decodeAudioData(await file.arrayBuffer());
    if(audio.duration>3600)throw Error("≤ 60 min");
    const a=audio.getChannelData(0).slice(),n=audio.numberOfChannels;
    for(let k=1;k<n;k++){
      const channel=audio.getChannelData(k);
      for(let i=0;i<a.length;i++)a[i]+=channel[i]
    }
    if(n>1)for(let i=0;i<a.length;i++)a[i]/=n;
    return a
 }
 function measure(samples){
    const rows=[];
    for(let i=0;i<samples.length;i+=1600){
      const end=Math.min(samples.length,i+1600);
      let sq=0,peak=0;
      for(let j=i;j<end;j++){const v=samples[j];sq+=v*v;peak=Math.max(peak,Math.abs(v))}
      rows.push([Math.min(peak,Math.sqrt(sq/(end-i))),peak])
    }
    return rows
 }
 function encodePCM(samples){
    const buf=new ArrayBuffer(samples.length*2),view=new DataView(buf);
    samples.forEach((v,i)=>view.setInt16(i*2,Math.max(-32768,Math.min(32767,Math.round(v*32768))),true));
    let raw="";const bytes=new Uint8Array(buf);
    for(let i=0;i<bytes.length;i+=16384)raw+=String.fromCharCode(...bytes.subarray(i,i+16384));
    return btoa(raw)
 }
 add("quality",["کنترل ویدیو","Media check"],h=>{
  const {t,box,pair,actions,btn,bind,notes,plain,flow,request,live,status,stat,stats,e,valOf}=h;
  const labels={lead:t("شروع بدون صدای قابل‌تشخیص را کوتاه کن","Review quiet intro"),
    white:t("روشنایی زیاد","Check highlights"),dark:t("فریم تیره","Check dark frame"),
    level:t("شدت صدا تقریباً ثابت است","Review level variation"),still:t("تغییر تصویر کم است","Review low movement"),
    quiet:t("مکث یا سکوت را مرور کن","Review pause"),peak:t("قلهٔ صدا نزدیک سقف است","Check possible clipping")};
  const source=()=>{const file=$("#caSource").files[0];if(!file)throw Error(t("فایل را انتخاب کن.","Choose media first."));return file};
  function result(r,v,file,warning){
    const db=x=>x==null?"—":x+" dBFS";
    const technical=[file.type,(file.size/1048576).toFixed(2)+" MiB",Math.round(file.size*8/v.duration/1000)+" kb/s"];
    if(v.width){
     technical.push(v.height>v.width?t("عمودی","Portrait"):v.height===v.width?t("مربع","Square"):t("افقی","Landscape"));
     if(Math.min(v.height,v.width)<720)technical.push(t("ضلع کوتاه کمتر از ۷۲۰ است","Short edge below 720px"))
    }
    const cc=valOf("CaptionText");
    if(cc){
      const ends=[...cc.matchAll(/-->\s*(?:(\d{1,2}):)?(\d{2}):(\d{2})[,.](\d{3})/g)];
      if(ends.some(x=>Number(x[1]||0)*3600+Number(x[2])*60+Number(x[3])+Number(x[4])/1000>v.duration+.1))technical.push(t("زیرنویس از فایل بلندتر است","Captions extend past media"))
    }
    return plain(file.name+" · "+time(v.duration).slice(0,8)+(v.width?" · "+v.width+" × "+v.height:""))+note(technical.join(" · "))+
      (warning?note(t("صدا بررسی نشد. برای تحلیل صدا فایل صوتی جدا وارد کن.","Audio unavailable. Choose a separate audio file.")):"")+
      stats(stat(t("فریم نمونه","Frame samples"),r.frames),stat(t("تغییرهای ۳ ثانیهٔ اول","First 3s changes"),r.frames?r.opening:"—"),
        stat(t("سکوت · ثانیه","Quiet seconds"),r.audio?r.silence:"—"),stat(t("قلهٔ صدا","Peak"),db(r.peak)),
        stat(t("میانهٔ شدت صدا","Median active RMS"),db(r.level)),stat(t("اولین صدا · ثانیه","First sound · s"),r.first??"—"))+
      note(t("صدا و موسیقی در میکس نهایی اندازه‌گیری می‌شوند. نمونه‌گیری فریم همهٔ برش‌ها را نمی‌بیند. بازه‌ها را بازبینی کن.","Measurements describe the final mix. Sampled frames can miss edits. Review each flag."))+
      (r.drops.length?plain(t("افت ماندگاری هم‌زمان است و علت را ثابت نمی‌کند.","Retention overlaps are not causal."))+table(t(["ثانیه","افت · واحد درصد","تغییر تصویر","هم‌زمان"],["Seconds","Loss · pp","Changes","Also seen"]),r.drops.map(d=>[d.start+" – "+d.end,d.loss,r.frames?d.changes:"—",d.flags.map(k=>labels[k]).join(" · ")||"—"])):"")+
      (r.edits.length?table(t(["شروع","پایان","مرور تدوین"],["Start","End","Edit review"]),r.edits.map(x=>[time(x.start),time(x.end),labels[x.kind]])):note(t("در نمونه‌ها هشداری پیدا نشد.","No flags in the samples.")))
  }
  const opts=(h.overview.speechVideos||[]).map(r=>'<option value="'+e(r.id)+'">'+e(r.title)+'</option>').join("");
  const voiceBox=box(t("رونویسی و تحلیل روایت","Speech & narrative"),
    (document.documentElement.dir==="rtl"?h.check("VoicePoker","راهنمای اصطلاحات پوکر برای Whisper Turbo · ممکن است قطعه‌های زیرنویس طولانی‌تر شوند"):"")+
    note(t("روی همین دستگاه · صدای فایل فقط برای تبدیل به متن به برنامهٔ محلی می‌رسد. متن و زمان‌ها را با صدا تطبیق بده.","On this device. Only transcription sends audio to the local app. Verify words and timecodes against the recording."))+
    '<div class="caVoiceBar">'+actions(btn("Transcribe",t("رونویسی با Whisper","Transcribe with Whisper"),true),btn("VoiceStop",t("توقف","Stop")))+
    '<div id="caVoiceProgress" role="status"></div></div>'+
    choose("Caption",t("یا فایل زیرنویس را باز کن","Or open captions"),".vtt,.srt")+
    notes("CaptionText",t("متن قابل ویرایش · SRT یا VTT","Editable transcript · SRT or VTT"),"",6)+
    '<label class="caVoiceChoice">'+t("اختیاری · ویدیوی همین فایل در گزارش","Optional · matching upload in this report")+
    '<select id="caVoiceVideo"><option value="">'+t("بدون اتصال به آمار","No statistics link")+'</option>'+opts+'</select></label>'+
    note(t("فقط وقتی ویدیو را انتخاب کن که مطمئنی همین نسخه است. اتصال فقط برای این جلسه است.","Only select the exact same edit. No link is saved to the channel."))+
    actions(btn("Narrate",t("تحلیل شروع و مقایسه","Analyze opening & compare"),true),btn("VoiceAsk",t("استفاده در پرسش","Use in Ask")),btn("RawFile",t("ذخیرهٔ زیرنویس","Save captions")),btn("TextFile",t("ذخیرهٔ متن","Save text")))+
    actions(btn("SaveStory",t("افزودن متن به حافظهٔ محتوا","Add transcript to content memory")),btn("OpenStories",t("حافظه و مقایسهٔ ویدیوها","Memory & comparisons")))+
    note(t("فقط متن بازبینی‌شده را برای همان ویدیو ذخیره کن. فایل و گزارش اصلی تغییر نمی‌کنند.","Save a reviewed transcript against its exact upload. Source files and reports stay unchanged."))+
    '<div id="caWordEditor"></div><div id="caNarration" class="caVoiceReview">'+(flow.narration||"")+'</div>');
  const html=box(t("بازبینی قبل از انتشار","Preflight review"),choose("Source",t("صدا یا ویدیوی محلی","Local video or audio"),"video/*,audio/*")+
    note(t("تا ۶۰ دقیقه · رونویسی تا ۶۴۰ مگابایت، سنجش بلندی صدا تا ۹۶ مگابایت. برای ویدیوی بزرگ‌تر فایل صوتی را انتخاب کن.","Up to 60 min · transcription up to 640 MiB, level review up to 96 MiB. Use an audio export for larger videos."))+
    notes("Curve",t("اختیاری · CSV ماندگاری همان فایل با ستون‌های seconds,retention","Optional · matching retention CSV with seconds,retention columns"),"",2)+
    actions(btn("Scan",t("تحلیل کیفیت","Review quality"),true))+
    '<div id="caReview">'+(flow.qc||"")+"</div>")+voiceBox+
   box(t("تعادل گوینده و موسیقی","Voice and music balance"),
    note(t("دو فایل صوتی هم‌زمان با سطح واقعی میکس انتخاب کن. فاصلهٔ کمتر از ۶ دسی‌بل برای نیم ثانیه فقط نشانه‌ای برای گوش دادن دوباره است.","Use two aligned stems at mix levels. A gap under 6 dB for half a second is a listening cue."))+
    pair(choose("Voice",t("فایل گوینده","Speech stem"),"audio/*"),choose("Backing",t("موسیقی","Music stem"),"audio/*"))+
    actions(btn("Mix",t("بررسی تعادل","Check balance")))+'<div id="caMixOut"></div>')+
   box(t("برش عمودی برای شورت","Portrait clip"),pair(h.nfield("ClipStart",t("شروع · ثانیه","Start · s"),0),h.nfield("ClipEnd",t("پایان · ثانیه","End · s"),30))+
    actions(btn("Cut",t("ذخیرهٔ برش WebM","Save WebM clip")))+note(t("کادر کامل در خروجی ۷۲۰ × ۱۲۸۰ حفظ می‌شود. هنگام ساخت این پنل را باز نگه دار. برش‌های پیشنهادی از زیرنویس را پایین انتخاب کن.","Full image fits a 720 × 1280 frame. Keep the panel visible. Pick suggested intervals from captions below.")))+
   box(t("ویرایش زیرنویس و یافتن شورت","Edit subtitles and find clips"),actions(btn("Correct",t("اصلاح و پیشنهاد برش","Correct and suggest clips"),true))+'<div id="caFixed">'+(flow.fixed||"")+"</div>");
  function attach(){
   $("#caFixed").querySelectorAll("[data-interval]").forEach(b=>b.onclick=()=>{
    const [a,z]=b.dataset.interval.split(":");$("#caClipStart").value=a;$("#caClipEnd").value=z;$("#caCut").focus()
   });
   bind("SrtFile",()=>download("captions-reviewed.srt",valOf("Output")+"\n"))}
  function connect(){
   attach();
   bind("Mix",async()=>{
    const signal=async k=>{const f=$("#ca"+k).files[0];if(!f)throw Error(t("هر دو فایل را انتخاب کن.","Select both stems."));return measure(await sound(f)).map(r=>+r[0].toFixed(5))};
    const voice=await signal("Voice");if(!live())return;
    const backing=await signal("Backing");if(!live())return;
    const r=await request("assist_mix",{voice,backing});
    if(live())$("#caMixOut").innerHTML=stats(stat(t("هم‌زمانی · ثانیه","Overlap · s"),r.overlap),stat(t("میانهٔ اختلاف · دسی‌بل","Median gap · dB"),r.margin??"—"))+
     (r.review.length?table(t(["شروع","پایان"],["Start","End"]),r.review.map(([a,b])=>[time(a),time(b)])):"")
   });
   bind("Cut",()=>renderShort(source(),Number(valOf("ClipStart")),Number(valOf("ClipEnd")),h));
   let version=0,cancelled=false;
   const input=$("#caCaptionText"),video=$("#caVoiceVideo"),stop=$("#caVoiceStop"),progress=$("#caVoiceProgress");
   stop.disabled=true;
   video.value=flow.voiceVideo||"";
   const forget=()=>{
     delete flow.wordEdits;delete flow.wordUndo;$("#caWordEditor").replaceChildren();
     version++;delete flow.narration;delete flow.speech;delete flow.fixed;
     $("#caNarration").replaceChildren();$("#caFixed").replaceChildren()
   };
   const update=text=>{input.value=text;forget()};
   input.oninput=()=>{forget();progress.textContent=""};
   video.onchange=()=>{flow.voiceVideo=video.value;forget()};
   $("#caSource").onchange=()=>{
     version++;cancelled=true;delete flow.qc;$("#caReview").replaceChildren();
     video.value=flow.voiceVideo="";forget();progress.textContent="";
     if(input.value)progress.textContent=t("متن قبلی تا پایان رونویسی جدید حفظ می‌شود.","Previous captions remain until the new transcript is ready.")
   };
   stop.onclick=()=>{cancelled=true;stop.disabled=true;progress.textContent=t("توقف پس از پایان درخواست جاری","Stopping after the current request")};
   const payload=()=>({subtitles:input.value.trim(),video:video.value,seconds:flow.voiceDuration??null});
   bind("OpenStories",()=>h.show("memory"));
   bind("SaveStory",async()=>{
     const data=payload(),previous=h.overview.story,current=version;
     if(!data.video)throw Error(t("همان ویدیو را از گزارش انتخاب کن.","Select the matching upload first."));
     const replace=previous.items.some(x=>x.id===data.video);
     const q=replace?t("نسخهٔ قبلی در حافظه جایگزین شود؟","Replace the saved copy?"):t("این متن مربوط به همین نسخه است و در حافظه ذخیره شود؟","Is this the exact same edit? Save this transcript?");
     if(!confirm(video.selectedOptions[0].textContent+"\n"+q))return;
     const result=await request("assist_story_edit",{op:"store",revision:previous.revision,...data,confirmed:true,replace});
     h.overview.story=result;
     if(live()&&version===current)status(t("متن به حافظهٔ این کانال اضافه شد.","Saved to this channel."))
   });
   function words(){
     const r=flow.wordEdits,box=$("#caWordEditor");
     const undo=flow.wordUndo?btn("UndoWords",t("بازگشت به متن پیش از اصلاح","Undo last changes")):"";
     box.innerHTML=(r?.edits.length?'<section class="caVoiceReview"><h4>'+t("بازشنوی و اصلاح واژه‌ها","Review vocabulary")+'</h4>'+
       note(t("فقط رخدادهای انتخابی عوض می‌شوند. صدا و زمان‌ها دست‌نخورده می‌مانند.","Only selected occurrences change. Audio and timings are preserved."))+
       '<div class="caStoryEdits">'+r.edits.map((x,i)=>'<label class="caCheck"><input type="checkbox" data-fix="'+i+'"><bdi dir="ltr">'+time(x.at)+'</bdi> <span>'+e(x.word)+' ← '+e(x.option)+'</span></label>').join("")+'</div>'+
       (r.editCount>r.edits.length?note(t("هزار مورد اول نمایش داده شده‌اند.","Showing the first thousand occurrences.")):"")+
       actions(btn("ApplyWords",t("اعمال موارد انتخابی","Apply selection"),true),undo)+'</section>':undo);
     bind("ApplyWords",async()=>{
       const current=version,original=input.value;
       const selected=[...box.querySelectorAll("[data-fix]:checked")].map(x=>Number(x.dataset.fix));
       const result=await request("assist_correct_words",{subtitles:original.trim(),proof:r.proof,selected});
       if(!live()||version!==current||input.value!==original)return;
       update(result.subtitles);flow.wordUndo=original;words();await review(false);
       if(live())status(t("اصلاح شد. پیش‌نویس را بررسی کن.","Changes applied. Check the draft."))
     });
     bind("UndoWords",async()=>{update(flow.wordUndo);await review(false)})
   }
   words();
   const display=r=>{
     const n=x=>x==null?"—":Number(x).toLocaleString(uiLocale.numberLocale,{maximumFractionDigits:2});
     const m=r.markers,cue=(label,c)=>c?'<section><b>'+e(label)+' · <bdi dir="ltr">'+time(c.start)+'</bdi></b>'+plain(c.text)+'</section>':"";
     const info=x=>'<section><b>'+e(x.title)+'</b>'+plain([n(x.views)+t(" بازدید"," views"),t("میانگین مشاهده ","Avg. viewed ")+n(x.avg_pct)+(x.avg_pct==null?"":"%"),t("ثانیه ","Seconds ")+n(x.duration)].join(" · "))+
       (x.opening?plain(x.opening):"")+'</section>';
     return stats(stat(t("قطعه","Cues"),n(r.count)),stat(t("واژه","Words"),n(r.words)),stat(t("نشانهٔ سؤال در شروع","Question cue in opening"),m.question?t("دارد","Yes"):t("ندارد","No")))+
       note(t("شروع بر اساس قطعه‌هایی است که در ده ثانیهٔ اول شروع می‌شوند. مثال و تمرین با واژه‌های راهنما تشخیص داده می‌شوند.","Opening uses cues starting in the first ten seconds. Example and exercise markers use keyword hints."))+
       cue(t("اولین جمله","First cue"),m.first)+cue(t("اولین نشانهٔ مثال","First example marker"),m.example)+cue(t("دعوت به تمرین","Exercise marker"),m.exercise)+cue(t("آخرین جمله","Last cue"),m.last)+
       (r.hints.length?'<h4>'+t("واژه‌های نیازمند بازشنوی","Review these words")+'</h4>'+r.hints.map(x=>plain(time(x.at)+" · "+x.word+" ← "+x.option+" ؟")).join(""):"")+
       (r.terms.length?plain(t("واژه‌های پرتکرار · ","Frequent terms · ")+r.terms.join(" · ")):"")+
       (r.gaps.length?note(t("فاصله‌های متن بالای دو ثانیه · ","Caption gaps of 2s or more · ")+r.gaps.map(g=>time(g.start)).join(" / ")):"")+
       (r.match?'<h4>'+t("اتصال انتخابی به گزارش","Selected report match")+'</h4>'+note(e(r.start+" / "+r.end+" · "+r.source))+info(r.match)+
        note(t("هم‌قالب با اختلاف مدت تا ۲۵٪ · ","Same format, duration within 25% · ")+n(r.peerCount)+t(" نمونه. حداکثر دو سرِ بازهٔ بازدید نمایش داده می‌شود. اختلاف علت را مشخص نمی‌کند."," peers. Showing up to two view extremes. Differences are not causal."))+r.peers.map(info).join(""):"")+
       '<h4>'+t("اشتراک موضوعی احتمالی","Possible topic overlap")+'</h4>'+
       note(n(r.coverage)+" / "+n(r.eligible)+t(" متن قبلی در دسترس است. اشتراک چند واژه فقط نشانه‌ای برای بازبینی است."," prior captions available. Shared words are hints only."))+
       r.repeats.map(x=>'<section><b>'+e(x.title)+'</b>'+plain(x.terms.join(" · "))+plain((x.at==null?"":time(x.at)+" · ")+x.text)+'</section>').join("")+
       '<h4>'+t("پیشنهاد برای ویدیوی بعدی","Try next")+'</h4>'+r.suggestions.map(plain).join("")
   };
   async function review(use){
     const current=version,data=payload(),r=await request("assist_narration",data);
     if(!live()||current!==version)return;
     flow.wordEdits={edits:r.edits,proof:r.proof,editCount:r.editCount};words();
     flow.narration=display(r);$("#caNarration").innerHTML=flow.narration;
     if(use){
       flow.speech={data,title:r.match?.title||t("متن بدون اتصال","Unlinked captions"),format:r.match?.format};
       h.show("ask")
     }else $(r.edits.length||flow.wordUndo?"#caWordEditor":"#caNarration").scrollIntoView({block:"start"})
   }
   bind("Narrate",()=>review(false));bind("VoiceAsk",()=>review(true));
   bind("RawFile",async()=>{
     const s=input.value.trim(),vtt=/^WEBVTT/.test(s);
     await request("assist_narration",{subtitles:s});
     if(live())download("speech-draft."+(vtt?"vtt":"srt"),"\ufeff"+s+"\n")
   });
   bind("TextFile",async()=>{
     const s=input.value.trim();await request("assist_narration",{subtitles:s});
     if(live())download("speech-draft.txt","\ufeff"+s.split(/\r?\n\s*\r?\n/).map(x=>x.split(/\r?\n/)).filter(x=>x.some(l=>l.includes("-->"))).map(x=>x.slice(1+x.findIndex(l=>l.includes("-->"))).join(" ")).join("\n"))
   });
   $("#caCaption").onchange=ev=>h.task(ev.target,async()=>{
     const file=ev.target.files[0];if(!file)return;
     if(file.size>800000)throw Error("≤ 800 KB");
     if(input.value.trim()&&!confirm(t("متن فعلی جایگزین شود؟","Replace current captions?")))return;
     const snapshot=++version,s=await file.text();
     if(live()&&snapshot===version){delete flow.voiceDuration;video.value=flow.voiceVideo="";update(s);progress.textContent=""}
   });
   bind("Scan",async()=>{
    const file=source(),v=await frames(file,h);if(!live())return;
    let audio=[],warning=false;
    try{const a=await sound(file);v.duration??=a.length/16000;audio=measure(a)}catch(err){if(!v.frames)throw err;warning=true}
    if(!live())return;
    const r=await request("assist_scan",{duration:v.duration,frames:v.frames||[],audio,retention:valOf("Curve")});
    if(live()&&file===source()){flow.qc=result(r,v,file,warning);$("#caReview").innerHTML=flow.qc;status()}
   });
   bind("Transcribe",async()=>{
    const file=source(),snapshot=version,poker=h.checked("VoicePoker"),s=await request("assist_speech");
    if(!live()||snapshot!==version)return;
    if(!s.turbo&&(!s.model||!s.ffmpeg||!s.filter))throw Error(t("Whisper آماده نیست. با Start-Local-Models اجرا کن و پوشهٔ مدل Turbo را بررسی کن. مسیر جایگزین FFmpeg و ggml-whisper.bin است.","Start with Start-Local-Models and check the local Whisper Turbo folder. Alternatively use FFmpeg with ggml-whisper.bin."));
    if(input.value.trim()&&!confirm(t("متن ورودی پس از موفقیت جایگزین شود؟","Replace input after success?")))return;
    const running=()=>live()&&!cancelled&&snapshot===version&&$("#caSource").files[0]===file;
    cancelled=false;stop.disabled=false;
    const began=performance.now();
    progress.textContent=t("خواندن صدای فایل…","Decoding audio…");
    try{
     const a=await sound(file,true),block=110*16000;let lines=[],device,engine;
     const count=Math.ceil(a.length/block);
     // A balanced partition avoids a tiny final request. Move cuts into low-energy regions.
     let i=0;
     for(let k=1;k<=count&&running();k++){
       let end=k===count?a.length:Math.round(k*a.length/count);
       if(k<count){
         let best=Infinity,cut=end;
         for(let pos=end-16000;pos<=end+16000;pos+=320){
           let power=0;
           for(let j=pos-320;j<pos+320;j+=2)power+=a[j]*a[j];
           if(power<best){best=power;cut=pos}
         }
         end=cut
       }
       progress.textContent=(s.turbo?"Whisper Turbo":"Whisper GGML")+" · "+k+" / "+count+" · "+time(i/16000).slice(0,8);
       const part=await request("assist_transcribe",{pcm:encodePCM(a.subarray(i,end)),engine:s.turbo?"turbo":"ggml",poker,more:k<count});
       if(!running())break;
       device=part.device;engine=part.engine;
       for(const [x,y,text] of part.segments){
         let last=Math.min(y,(end-i)/16000);
         if(last>x)lines.push((lines.length+1)+"\n"+time(x+i/16000)+" --> "+time(last+i/16000)+"\n"+text+"\n")
       }
       i=end
     }
     if(!running()){if(live())progress.textContent=t("متن قبلی بدون تغییر ماند.","Previous text kept.");return}
     if(!lines.length)throw Error(t("گفتاری شناسایی نشد.","No speech found."));
     const transcript=lines.join("\n");
     if(transcript.length>400000||lines.length>2500)throw Error(t("برای ویرایش، فایل را به چند قسمت تقسیم کن.","Split media into shorter parts for editing."));
     update(transcript);
     flow.voiceDuration=a.length/16000;
     progress.textContent=engine+" · "+device+" · "+lines.length+t(" قطعه · "," cues · ")+((performance.now()-began)/1000).toFixed(1)+" s";
     status(t("پیش‌نویس آماده است. واژه‌ها و زمان‌بندی را بررسی کن.","Draft ready. Check wording and timing."));
     await review(false)
    }catch(error){if(live())progress.textContent="";throw error}
    finally{stop.disabled=true}
   });
   bind("Correct",async()=>{
     const r=await request("assist_srt",{subtitles:valOf("CaptionText")});if(!live())return;
     flow.fixed=notes("Output",t("نسخهٔ قابل ویرایش","Corrected copy"),r.srt,5)+actions(btn("SrtFile",t("ذخیرهٔ SRT","Save SRT")))+
      (r.warnings.length?note(r.warnings.slice(0,20).map(([id,k])=>id+" · "+(k==="speed"?t("خواندن سریع","Fast"):t("هم‌پوشانی","Overlap"))).join(" / ")):"")+
      r.clips.map(c=>"<details><summary>"+e(c.start+" → "+c.end+" · "+c.hook)+"</summary>"+plain(c.text)+`<button type="button" data-interval="${c.from}:${c.to}">${t("انتخاب این برش","Use this interval")}</button></details>`).join("");
     $("#caFixed").innerHTML=flow.fixed;attach()
   })
  }
  return {html,connect}
 });
 return {tabs,render,connect,add,choose,download}
})();

window.assistantExtras.add("market",["بازار محتوا","Market"],h=>{
 const {flow,t,e,stat,stats,box,actions,btn,bind,pair,request,plain,live,save,field,nfield,valOf}=h;
 const html=box(t("کشف در آرشیو عمومی ذخیره‌شده","Explore the saved public catalogue"),
   note(t("فقط اطلاعات محلی ۳۰ روز اخیر، بدون جست‌وجوی آنلاین. رأی تو فقط رتبه‌بندی همین بخش را تغییر می‌دهد.","Last 30 days of local samples. Votes affect this ranking only."))+
   pair(field("MarketTopic",t("موضوع یا حوزه","Topic")),nfield("Ceiling",t("سقف مشترک کانال کوچک","Small channel threshold"),10000))+
   h.modelButtons()+actions(btn("Market",t("تحلیل آرشیو","Analyze catalogue"),true))+'<div id="caMarketRows"></div>')+
   box(t("مقایسهٔ عنوان و آغاز ویدیو","Compare title and opening"),
    field("MarketTitle",t("عنوان نمونه","Sample title"))+h.notes("Lead",t("جملهٔ آغازین واقعی یا متن پیاده‌شده","Actual spoken opening or transcript"),"",2)+
    actions(btn("Opening",t("تحلیل شروع","Review opening")))+
    note(t("شروع گفتار از عنوان حدس زده نمی‌شود. تطبیق واژه‌ها فقط یک نشانه است.","Provide the actual words. Vocabulary overlap is one signal."))+'<div id="caOpeningReview"></div>');
 const pattern=r=>[r.lead.question?t("پرسشی","Question"):"",r.lead.number?t("عددی","Numbers"):"",r.lead.words+t(" کلمه"," words")].filter(Boolean).join(" · ");
 function draw(r){
   let count=15,mode="all";
   const dest=$("#caMarketRows");
   const trends=r.topics.map(x=>[e(x.term),num(x.now),num(x.prior),num(x.channels),num(x.own),
    [x.emerging?t("تازه","Emerging"):"",x.gap?t("شکاف","Gap"):"",x.crowded?t("پرتکرار","Crowded"):""].filter(Boolean).join(" · ")||"—"]);
   dest.innerHTML=(r.synthetic?note(t("این نمونهٔ تمرینی است. همهٔ کانال‌ها و اعداد ساختگی‌اند.","Demo only. All channels and figures are fictional.")):"")+plain(r.query)+stats(stat(t("نمونهٔ قابل بررسی","Sampled channels"),num(r.total)),stat(t("تطبیق عنوان","Title matches"),num(r.eligible)),
    stat(t("نمونهٔ خودمان","Own titles"),num(r.own)),stat(t("ظرفیت پایش","Watch capacity"),num(r.limit)))+
    (r.embedded?note(t("کانال‌های سنجیده‌شده با مدل","Channels encoded")+" "+nf(r.embedded)+" · "+t("پیشنهاد تازه بدون تطبیق واژه‌ای","Extra semantic candidates")+" "+nf(r.semanticOnly)):"")+
    (trends.length?table(t(["موضوع","۷ روز","۷ روز قبل","کانال","خودی","نشانه"],["Topic","7 days","Prior 7","Channels","Own","Flags"]),trends):
    note(t("هنوز موضوع مشترک در حداقل دو کانال طی این هفته نداریم.","No recurring topic across two channels this week.")))+
    `<details><summary>${t("روش محاسبه","Method")}</summary>${note(t("موضوع تازه یعنی حداقل سه ویدیو در دو کانال و حداقل دو برابر هفتهٔ قبل. هشت ویدیو در چهار کانال نشانهٔ تراکم است. شکاف فقط نسبت به عنوان‌های خودمان است. امتیاز از سهم تطبیق عنوان، پوشش موضوع و بازخورد می‌آید. مدل BGE حداکثر ۳۰۰ کانال و ۳۸۳ عنوان و سایر مدل‌ها تا ۱۲۷ عنوان را می‌سنجند. پیشنهاد معنایی در شمارش ترندها نمی‌آید. هوک از ابتدای عنوان است. نمونه‌ها ممکن است ناقص باشند.","Emerging means at least three videos across two channels and twice the previous week. Crowded means eight videos across four channels. Gaps use saved titles only. Rank uses title matches, topic coverage and feedback. BGE samples up to 383 titles from 300 channels, other encoders up to 127 titles. Semantic matches do not count as trend evidence. Opening refers to title text. Coverage varies."))}</details>`+
    actions(btn("All",t("همه","All")),r.semanticOnly?btn("Semantic",t("کشف معنایی","Semantic discoveries")):"",btn("Rising",t("کوچک‌های رو به رشد","Small and rising")),btn("Votes",t("رأی‌های من","My votes")))+
    '<div id="caPeers"></div>'+actions(btn("More",t("بیشتر","More")));
   function list(){
    const items=r.peers.filter(x=>mode==="all"||(mode==="semantic"?x.semanticMatch&&!x.hits:mode==="rise"?x.rising&&x.vote!=="skip"&&(x.hits||x.semanticMatch):x.vote));
    const named={skip:t("کنار گذاشتی","Skipped"),keep:t("تأیید کردی","Approved")};
    $("#caMore").hidden=count>=items.length;
    $("#caPeers").innerHTML=items.slice(0,count).map(x=>`<article class="caPeer">
     <h4><bdi>${e(x.name)}</bdi> · <mark>${num(x.rank)} / 100</mark> ${named[x.vote]||""}</h4>
     <small>${e(t("تطبیق","Matches"))} ${num(x.hits)} / ${num(x.n)} · ${t("اثر رأی‌ها","Vote impact")} ${num(x.adjust)} · ${t("مشترک","Subscribers")} ${num(x.subs)} · ${t("تغییر روزانه","Daily change")} ${num(x.rate)} · ${new Date(x.at*1000).toISOString().slice(0,10)}</small>
     ${x.semantic==null?"":`<small class="caScope">${x.semanticMatch&&!x.hits?t("نیازمند بازبینی · ","Review candidate · "):""}${t("شباهت معنایی","Cosine similarity")} ${num(x.semantic)} / 100</small>`}
     ${plain(x.title)}${note(pattern(x)+" · "+x.lead.lead)}
     <div class="caActions"><button type="button" data-loadtitle="${e(x.id)}">${t("تحلیل هوک","Check hook")}</button>${["keep","skip","reset"].map((vote,i)=>`<button type="button" data-choice="${vote}" data-cid="${e(x.id)}" aria-pressed="${x.vote===vote}">${t(["مرتبط","نامرتبط","لغو رأی"],["Relevant","Skip","Reset"])[i]}</button>`).join("")}</div></article>`).join("")||
     note(t("نمونه‌ای برای این فیلتر نیست. برای رشد حداقل دو شمارش با یک روز فاصله و یک مشاهده در سه روز اخیر نیاز است.","No eligible rows. Growth requires two readings a day apart with the latest within three days."));
    $("#caPeers").querySelectorAll("[data-loadtitle]").forEach(b=>b.onclick=()=>{
      $("#caMarketTitle").value=items.find(r=>r.id===b.dataset.loadtitle).title;
      $("#caLead").value="";$("#caOpeningReview").replaceChildren();$("#caLead").focus()
    });
    $("#caPeers").querySelectorAll("[data-choice]").forEach(b=>b.onclick=()=>h.task(b,async()=>{
      await save("peerVote",{peer:b.dataset.cid,choice:b.dataset.choice});
      if($("#caMarket"))$("#caMarket").click()
    }))
   }
   for(const [id,m] of [["All","all"],["Semantic","semantic"],["Rising","rise"],["Votes","votes"]])bind(id,()=>{mode=m;count=15;list()});
   bind("More",()=>{count+=15;list()});list()
 }
 return {html,connect(){
  bind("Opening",async()=>{
    const r=await request("assist_opening",{title:valOf("MarketTitle"),opening:valOf("Lead")});
    if(!live())return;
    const type=s=>[s.question?t("پرسش","Question"):t("جمله","Statement"),s.number?t("عددی","Numbers"):""].filter(Boolean).join(" · ");
    $("#caOpeningReview").innerHTML=table(t(["متن","تعداد کلمات","ساختار"],["Text","Words","Structure"]),[[t("عنوان","Title"),r.title.words,type(r.title)],[t("گفتار","Opening"),r.spoken.words,type(r.spoken)]])+
       note(t("مشترک · ","Shared · ")+(r.shared.join("، ")||"—"))+
       note(t("واژه‌های عنوان که در شروع نبودند · ","Title words missing from opening · ")+(r.uncovered.join("، ")||"—"))+
       plain(t("خطاب مستقیم","Direct address")+" "+(r.cues.address?"✓":"—")+" · "+t("انتخاب یا تصمیم","Decision")+" "+(r.cues.decision?"✓":"—"))
  });
  if(flow.market)draw(flow.market);
  bind("Market",async()=>{
    const r=await request("assist_market",{topic:valOf("MarketTopic"),ceiling:valOf("Ceiling"),embed:h.embedding});
    if(live()){flow.market=r;draw(r)}
  })
 }}
});

window.assistantExtras.add("craft",["سناریو","Scripts"],h=>{
 const {flow,t,e,btn,bind,notes,field,actions,box,request,plain,live,valOf}=h;
 const html=box(t("از نکته‌های مستند تا شورت","Build a Short from verified notes"),
   field("Subject",t("موضوع","Topic"))+notes("Facts",t("نکته‌ها به ترتیب روایت · هر خط یک مورد، ۲ تا ۱۲ خط","Source points in story order · 2–12 lines"),"",5)+
   h.modelButtons()+actions(btn("Craft",t("ساخت سه روایت","Create three drafts"),true))+
   note(t("روایت‌ها از نکته‌های خودت ساخته می‌شوند. با انتخاب مدل یک نسخهٔ اضافه می‌گیری. صحت ادعاها را خودت بررسی کن.","Drafts reuse your notes. Select a model for an additional version. Check claims against your sources.")))+
   '<div id="caStories"></div>';
 function draw(r){
   const series=r.series.map(s=>`<details><summary>${num(s.part)} · ${e(s.title)}</summary>${s.before?note(t("مرور ","Review ")+s.before):""}${plain(s.point)}${plain(s.prompt)}</details>`).join("");
   const seo=r.titles.join("\n")+"\n\n"+r.description+"\n\n"+r.tags.join(", ")+"\n"+r.hashtags.join(" ");
   const writer=r.ai_receipt?.model||r.model;
   $("#caStories").innerHTML=box(t("نسخه‌ها","Variants"),actions(...r.drafts.map((d,i)=>btn("Version"+i,writer&&!i?writer:t("نسخهٔ ","Take ")+(i+(writer?0:1)).toLocaleString(uiLocale.numberLocale))))+
    '<div id="caScene"></div>')+box(t("عنوان، توضیحات و برچسب‌ها","Title, description and tags"),plain(seo)+actions(btn("CopyKit",t("ذخیرهٔ بستهٔ متنی","Save writing kit"))))+
    box(t("مسیر آموزش","Lesson plan"),series);
   function select(i){
    const s=r.drafts[i];flow.storyIndex=i;
    r.drafts.forEach((v,j)=>$("#caVersion"+j).setAttribute("aria-pressed",String(i===j)));
    $("#caScene").innerHTML=plain(s.text)+note(t("مدت تقریبی","Estimated length")+" · "+s.duration+"s")+
      s.scenes.map(x=>`<details><summary><bdi>${x.start}s – ${x.end}s</bdi> · ${e(x.kind)}</summary>${plain(x.line)}${[["تصویر","Image",x.image],["ویدیو","Video",x.video],["گوینده","Voice",x.sound]].map(([fa,en,c])=>"<b>"+t(fa,en)+"</b>"+plain(c)).join("")}</details>`).join("")+
      actions(btn("ToCover",t("بررسی با کاور","Check with a cover")));
    bind("ToCover",()=>{h.show("covers");$("#caBasicCover").click();$("#caHeadline").value=r.titles[0];$("#caNarration").value=s.text})
   }
   r.drafts.forEach((s,i)=>bind("Version"+i,()=>select(i)));
   select(flow.storyIndex||0);
   bind("CopyKit",()=>window.assistantExtras.download("short-kit.txt",[seo,...r.drafts.map(s=>s.text+"\n\n"+s.scenes.map(x=>[x.start+"–"+x.end,x.image,x.video,x.sound].join("\n")).join("\n\n")),...r.series.map(s=>s.title+"\n"+s.point+"\n"+s.prompt)].join("\n\n────\n\n")))
 }
 return {html,connect(){
   if(flow.stories)draw(flow.stories);
   bind("Craft",async()=>{
    const r=await request("assist_script",{subject:valOf("Subject"),facts:valOf("Facts"),model:h.picked});
    if(live()){flow.stories=r;flow.storyIndex=0;draw(r);$("#caStories").scrollIntoView({block:"start"})}
   })
 }}
});
window.assistantExtras.add("covers",["کاور","Covers"],h=>{
 const {t,btn,bind,field,notes,actions,box,pair,request,plain,live,valOf,e}=h;
 const choose=window.assistantExtras.choose;
 let generated=null;
 const studio=window.pokerCover(h,data.profile);
 const html=studio.html+'<div id="caStandardCovers">'+box(t("پیش‌نمایش کاور در فید","Feed preview"),
   field("Headline",t("عنوان","Video title"))+
   pair(field("CaptionA",t("متن کاور اول","Cover A copy")),field("CaptionB",t("متن کاور دوم","Cover B copy")))+
   pair(...["A","B"].map(key=>choose("Image"+key,t("تصویر محلی ","Local image ")+key,"image/jpeg,image/png,image/webp")))+
   '<details><summary>'+t("پس‌زمینه با مدل محلی","Local model background")+'</summary>'+
    notes("ArtPrompt",t("توصیف تصویر بدون متن","Background prompt"),"",2)+
    note(t("برای مدل محلی SD 1.5 از راه‌انداز Start-Local-Models استفاده کن. توصیف انگلیسی بهتر جواب می‌دهد. تصویر در همین برگه می‌ماند.","Use Start-Local-Models for SD 1.5. English prompts work best. Generated background stays in this tab."))+
    actions(btn("GenerateComfy",t("ساخت با SD 1.5","Generate with SD 1.5")),btn("GenerateArt",t("مدل پوشهٔ cover","Use models/cover")))+"</details>"+
   actions(btn("Preview",t("مقایسهٔ دو کاور","Compare covers"),true),h.check("Tall",t("عمودی","Portrait")))+
   note(t("تصویر اختیاری است. اگر کاور آماده داری متن روی تصویر را خالی بگذار. این ابزار پیش‌نمایش محلی است.","Images optional. Leave overlay text empty for finished artwork. Local layout preview."))+
   '<div id="caCompare"></div>')+box(t("تطابق با ویدیو","Check against narration"),notes("Narration",t("متن ویدیو","Narration"),"",5)+actions(btn("Match",t("بررسی متن هر دو کاور","Check both captions")))+
     '<div id="caChecks"></div>')+'</div>';
 async function paint(k,w,height){
   const cv=document.createElement("canvas");cv.width=w;cv.height=height;
   const c=cv.getContext("2d"),file=$("#caImage"+k).files[0]||(k==="A"?generated:null);
   const bg=c.createLinearGradient(0,height,w,0);
   bg.addColorStop(0,k==="A"?"#211845":"#073434");bg.addColorStop(1,k==="A"?"#813cdf":"#04847c");
   c.fillStyle=bg;c.fillRect(0,0,w,height);
   if(file){
     if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>12e6)throw Error("PNG, JPG, WebP · ≤12MB");
     const img=await createImageBitmap(file);
     try{const scale=Math.max(w/img.width,height/img.height);
         c.drawImage(img,(w-img.width*scale)/2,(height-img.height*scale)/2,img.width*scale,img.height*scale)}
     finally{img.close()}
   }
   const copy=valOf("Caption"+k).slice(0,120),short=Math.min(w,height);
   if(copy){
     const shade=c.createLinearGradient(0,height*.35,0,height);
     shade.addColorStop(0,"#0000");shade.addColorStop(1,"#000e");c.fillStyle=shade;c.fillRect(0,0,w,height);
     c.direction=/[\u0600-\u06ff]/.test(copy)?"rtl":"ltr";
     c.fillStyle="white";c.textAlign="center";c.textBaseline="middle";
     let size=short*.155;const family=getComputedStyle($("#caBody")).fontFamily;
     c.font="900 "+size+"px "+family;
     while(c.measureText(copy).width>w*.91&&size>24){size-=2;c.font="900 "+size+"px "+family}
     c.fillText(copy,w*.5,height*.75,w*.91)
   }
   const px=c.getImageData(0,0,w,height).data;let sum=0,sq=0,n=0;
   for(let i=0;i<px.length;i+=4*43){const g=px[i]*.213+px[i+1]*.715+px[i+2]*.072;sum+=g;sq+=g*g;n++}
   return {cv,light:Math.round(sum/n),contrast:Math.round(Math.sqrt(Math.max(0,sq/n-(sum/n)**2)))}
 }
 return {html,connect(){
   studio.connect();
   for(const [id,engine] of [["GenerateArt","diffusers"],["GenerateComfy","comfy"]])bind(id,async()=>{
    const r=await request("assist_background",{engine,prompt:valOf("ArtPrompt"),tall:h.checked("Tall")});
    if(live()){
      generated=new Blob([Uint8Array.from(atob(r.png),c=>c.charCodeAt(0))],{type:"image/png"});
      $("#caImageA").value="";$("#caPreview").click()
    }
   });
   bind("Preview",async()=>{
     const [w,height]=h.checked("Tall")?[1080,1920]:[1280,720];
     const dest=$("#caCompare"),keys=["A","B"];
     const samples=await Promise.all(keys.map(k=>paint(k,w,height)));if(!live())return;
     dest.innerHTML=pair(...keys.map(k=>'<div class="caFeed" id="caFeed'+k+'"></div>'))+
         note(t("روشنایی میانگین و پراکندگی روشنایی نمونه‌ها در مقیاس ۰ تا ۲۵۵ هستند. از آن‌ها نمی‌شود نرخ کلیک را پیش‌بینی کرد.","Brightness and spread use sampled levels on a 0–255 scale. These do not predict CTR."));
     samples.forEach(({cv,light,contrast},i)=>{
       const k=keys[i],feed=$("#caFeed"+k);
       feed.innerHTML=plain(valOf("Headline"))+note(t("روشنایی ","Brightness ")+light+t(" · پراکندگی "," · Spread ")+contrast)+actions(btn("PNG"+k,"PNG · "+k));
       feed.prepend(cv);bind("PNG"+k,()=>cv.toBlob(blob=>{if(blob)window.assistantExtras.download("cover-"+k+".png",blob,"image/png")},"image/png"))
     })
   });
   bind("Match",async()=>{
     const title=valOf("Headline"),body=valOf("Narration");
     const rows=await Promise.all(["A","B"].map(k=>request("assist_match",{title,body,caption:valOf("Caption"+k)})));
     if(live())$("#caChecks").innerHTML=pair(...rows.map((r,i)=>box(i?"B":"A",r.issues.map(plain).join("")+note(t("واژه‌های پیدا نشده در متن · ","Unmatched terms · ")+(r.missing.join(" · ")||"—"))+note(t("اعداد نیازمند بررسی · ","Check numbers · ")+(r.numbers.join(" · ")||"—")))))
   })
 }}
});

window.assistantExtras.add("strategy",["نتایج ایده‌ها","Outcomes"],h=>{
 const {flow,t,e,field,btn,bind,box,actions,request,plain,live,valOf}=h;
 const html=box(t("عملکرد پیشنهادها","Suggestion outcomes"),
   note(t("پیشنهاد اجراشده را به ویدیوی همان بازه وصل کن. نتیجه فقط با ویدیوهای همان قالب و حداقل ۵۰ بازدید مقایسه می‌شود.","Link an implemented suggestion to its upload. Compare same-format videos with at least 50 views."))+
   field("IdeaName",t("پیشنهاد اجراشده","Idea used"))+field("FindUpload",t("جست‌وجوی عنوان","Search title"))+
   '<div id="caUploadRows"></div><div id="caLessons"></div>');
 function draw(r){
   function filter(){
     const q=valOf("FindUpload").toLocaleLowerCase();
     const found=r.options.filter(x=>x.title.toLocaleLowerCase().includes(q)).slice(0,6);
     $("#caUploadRows").innerHTML=actions(...found.map((v,i)=>btn("Link"+i,v.title)));
     found.forEach((v,i)=>bind("Link"+i,()=>h.save("strategy",{topic:valOf("IdeaName"),video:v.id})))
   }
   $("#caFindUpload").oninput=filter;filter();
   $("#caLessons").innerHTML=note(t("علامت مثبت یعنی جذب در هزار بیشتر از میانهٔ حداقل سه همتای دیگر بوده. این مقایسه علت را ثابت نمی‌کند.","Positive means gains per 1k above the median of at least three other peers. Association only."))+
     (r.results.length?table(t(["ایده","ویدیو","جذب در هزار","میانهٔ همتاها",""],["Idea","Video","Gains / 1k","Peer median",""]),r.results.map((s,i)=>[e(s.topic),e(s.title),num(s.rate),num(s.baseline),btn("Unlink"+i,t("لغو پیوند","Unlink"))])):"")+
     plain(r.signals.map(x=>x.term+" "+(x.weight>0?"+":"")+x.weight).join(" · "));
   r.results.forEach((s,i)=>bind("Unlink"+i,()=>h.save("strategy",{topic:s.topic,video:s.id,remove:true})))
 }
 return {html,connect(){const el=$("#caFindUpload");h.task(el,async()=>{const r=await request("assist_strategy");if(live())draw(r)})}}
});

window.assistantExtras.add("operations",["سلامت و پشتیبان","Health & backup"],h=>{
 const {t,stats,stat,btn,bind,live,request,plain,actions,box,pair,nfield,fields,status}=h;
 const html='<div id="caOperations"></div>';
 let timer=0,previous="",activeNotice=null,observer=null,stopDialog=null;
 const title=()=>timer?t("توقف اعلان این پنل","Stop panel alerts"):t("اعلان تا خروج از این پنل","Notify while here");
 function notify(r){
   activeNotice?.close?.();
   const n=new Notification("Ultimate Channel Agent",{body:r.alerts.length+" "+t("هشدار محلی برای بررسی","local alerts to review"),tag:"uca-local",silent:true});
   activeNotice=n;
   n.onshow=()=>{if(live()&&n===activeNotice)status(t("مرورگر نمایش اعلان را تأیید کرد.","Browser confirmed notification display."))};
   n.onerror=()=>{if(n===activeNotice){
      stop();
      if(live()){$("#caNotify").textContent=title();status(t("نمایش اعلان ناموفق بود. هشدارها را در پنل ببین.","Could not display notification. See panel alerts."),true)}
   }};
   n.onclick=()=>{if(live()){window.focus();$("#caNotify")?.focus()}n.close?.()};
 }
 const stop=()=>{
   clearInterval(timer);timer=0;activeNotice?.close?.();activeNotice=null;
   observer?.disconnect();observer=null;stopDialog?.removeEventListener("close",stop);stopDialog=null
 };
 async function poll(){
   if(!live()){stop();return}
   try{
    const r=await request("assist_maintenance",{op:"status"});
    if(!live()||!timer)return;
    const key=r.alerts.join(",");
    if(key!==previous&&r.alerts.length)notify(r);
    previous=key
   }catch{stop();if(live())$("#caNotify").textContent=title()}
 }
 const names={empty:t("هنوز گزارشی در دسترس نیست","No saved reports"),partial:t("آمار روزانه ناقص است","Incomplete daily coverage"),
  stale:t("پایشگر پاسخ نداده","Missed worker heartbeat"),backup:t("آخرین پشتیبان کامل نشد. ظرفیت و مجوز را بررسی کن.","Last backup incomplete. Check capacity and permissions."),
  connection:t("آخرین دریافت خطا داشت","Last refresh failed"),budget:t("بیش از ۸۰٪ بودجه مصرف شده","At least 80% of request budget spent"),monitor:t("پایش اخیر خطا داشت","Recent monitor error")};
 const fmt=n=>n?new Date(n*1000).toLocaleString(uiLocale.dateLocale):"—";
 const mib=x=>(x/1048576).toFixed(2)+" MiB";
 function displayDevice(info){
   const {voice:v,ollama:o}=info,found=t("پیدا شد","Detected"),missing=t("پیدا نشد","Not detected");
   const line=(name,ok,detail,custom="")=>`<div class="caRuntimeRow"><bdi>${esc(name)}</bdi><span data-ready="${ok?"yes":"no"}">${esc(custom||(ok?found:missing))}</span><small>${esc(detail)}</small></div>`;
   const models=[
    line("Ollama",o.running&&o.count>0,o.running?t("مدل‌های محلی قابل انتخاب","Local models available")+" · "+nf(o.count):t("سرویس محلی در دسترس نیست. حالت بدون مدل قابل استفاده است.","Local service unavailable. Search without a model is available."),o.running?o.count?"":t("بدون مدل","No models"):t("در دسترس نیست","Unavailable")),
    line("Qwen · llama.cpp",info.qwen,t("مدل متنی و برنامهٔ اجرا برای گفت‌وگو","Text weights and executable for conversation")),
    line("BGE · English",info.bge,t("تطبیق معنایی با واژه‌نامهٔ محدود فارسی","Topic matches with a limited Persian glossary")),
    line("SD 1.5",info.comfy,t("هستهٔ محلی پردازش تصویر و فایل وزن","Local image runtime and checkpoint")),
    line("Diffusers",info.diffusers,t("روش جایگزین کاور با مدل پوشهٔ models/cover","Alternative cover renderer using models/cover")),
    line("Whisper",v.turbo||v.ffmpeg&&v.filter&&v.model,
        v.turbo?t("فایل‌های Turbo و مفسر محلی پیدا شدند. نوع پردازنده بعد از اجرا مشخص می‌شود.","Turbo and local runtime detected. Device is reported after transcription."):
        !v.ffmpeg?t("برنامهٔ FFmpeg پیدا نشد.","FFmpeg is missing."):!v.filter?t("فیلتر Whisper در دسترس نیست.","Whisper filter unavailable."):!v.model?t("فیلتر موجود است. فایل models/ggml-whisper.bin پیدا نشد.","Filter detected. Missing models/ggml-whisper.bin."):t("فیلتر و فایل مدل موجود است.","Filter and model file detected."))
   ];
   return `<p class="caDeviceMeta" dir="ltr">${esc(info.platform)} · Python ${esc(info.python)} · UCA ${esc(info.build)}</p><div class="caRuntime">${models.join("")}</div>`+
     note(t("این بررسی فقط وجود فایل‌ها و سرویس محلی را نشان می‌دهد. برای آزمون اجرا باید یک کار نمونه انجام شود.","Presence checks only. Run a sample task to verify inference."))+
     `<details class="caPrivacy"><summary>${t("حریم خصوصی و دسترسی‌ها","Data and permissions")}</summary>`+
       plain(info.readonlyScopes?t("برنامه برای آمار کانال و تحلیل یوتیوب فقط دو مجوز خواندن درخواست می‌کند.","The app requests two read-only scopes for channel data and analytics."):t("تنظیم مجوزها نیاز به بازبینی دارد.","Review the configured permissions."))+
       note(t("در این بررسی هیچ درخواستی به گوگل ارسال نمی‌شود. گزارش‌ها و یادداشت‌ها روی دستگاه می‌مانند. کلید و توکن وارد خروجی انتقال نمی‌شوند. فایل ZIP انتقال داده رمزگذاری نشده است.","This check does not contact Google. Reports and notes stay on this device. Transfer archives omit credentials. Data transfer ZIP files are unencrypted."))+
       note(info.windows?t("بازیابی نسخهٔ محافظت‌شده به همین حساب ویندوز وابسته است.","Protected backups require the same Windows account."):t("ذخیرهٔ پایدار مجوز گوگل و پشتیبان محافظت‌شده به ویندوز نیاز دارند.","Persistent Google authorization and protected backups require Windows."))+
       "</details>"
 }

 async function update(op="status",args={}){
  const r=await request("assist_maintenance",{op,...args});if(!live())return;
  const {maintenance:m,budget:b,storage:s}=r;
  const rows=r.periods.map(v=>[num(v.days),num(v.observed),num(v.views),num(v.net)]);
  $("#caOperations").innerHTML=box(t("وضعیت کانال","Channel health"),
    (r.alerts.length?r.alerts.map(x=>plain("• "+names[x])).join(""):note(t("هشدار فعالی در این بررسی نیست.","No current flags.")))+
    actions(r.pending?btn("Retry",t("تلاش دوباره برای گزارش ناتمام","Retry interrupted report")):"",btn("Worker",t("مدیریت پایش مستقل","Manage monitor"),true),btn("Notify",title()),btn("Recheck",t("بررسی مجدد","Recheck"))))+
   stats(stat(t("پایش مستقل","Monitor"),({off:t("خاموش","Off"),running:t("فعال","Running"),stale:t("قطع ارتباط","Stale")})[r.worker],fmt(r.beat)),
    stat(t("نوبت پایش","Monitor due"),esc(fmt(r.next))),stat(t("پوشهٔ کانال","Channel folder"),mib(s.bytes),s.files+t(" فایل"," files")),
    stat(t("فایل‌های موقت","Temporary files"),mib(s.temporary),t("فضای آزاد ","Free space ")+mib(s.free)))+
   box(t("مدل‌های محلی و حریم خصوصی","Local models & privacy"),
      actions(btn("Device",t("بررسی این دستگاه","Check this device")))+
      '<div id="caDeviceResult" role="status">'+note(t("این بررسی مدل‌ها را اجرا نمی‌کند و سهمیهٔ یوتیوب مصرف نمی‌شود.","No model inference or YouTube quota usage."))+'</div>')+
   (rows.length?box(t("گزارش تا پایان بازهٔ انتخابی","Summary through period end"),table(t(["روز","روز ثبت‌شده","بازدید","تغییر خالص"],["Days","Recorded","Views","Net subscribers"]),rows)+
     actions(btn("Digest",t("ذخیرهٔ گزارش","Save summary")))):"")+
   box(t("بودجهٔ مشترک همهٔ کانال‌های محلی","Shared request budget"),
    note(t("از زمان فعال‌سازی، تعداد تلاش برای خواندن را می‌شمارد. برابر سهمیهٔ رسمی گوگل نیست. صفر یعنی بدون سقف. بازنشانی نیمه‌شب به وقت لس‌آنجلس.","Counts attempted reads after activation. Separate from Google quota units. Zero means unlimited. Reset at Pacific midnight."))+
    pair(nfield("maxCalls",t("سقف کل درخواست‌ها · مصرف ","All calls · used ")+b.calls,b.maxCalls),nfield("maxSearch",t("سقف جست‌وجو · مصرف ","Search calls · used ")+b.search,b.maxSearch))+
    actions(btn("Limits",t("ذخیرهٔ سقف‌ها","Apply limits"))))+
   box(t("نسخهٔ رمزگذاری‌شدهٔ ویندوز","Encrypted Windows backup"),
    note(t("پروفایل، گزارش‌های بازه و یادداشت‌ها. دسترسی گوگل و تنظیمات پایش منتقل نمی‌شوند. بازیابی روی همین حساب ویندوز به پروفایل تازه انجام می‌شود.","Profile, period reports and notes. No credentials or schedules. Restore into a new profile under this Windows account."))+
    plain(t("تعداد نسخه‌ها ","Copies ")+s.backups+" · "+fmt(m.last)+(m.lastName?" · "+m.lastName:""))+
    (r.windows?actions(btn("Backup",t("پشتیبان بگیر","Back up now"),true),btn("AutoBackup",m.enabled?t("توقف پشتیبان روزانه","Disable daily backup"):t("فعال‌سازی پشتیبان روزانه","Enable daily backup")))+
      note(t("روزانه هنگام اجرای داشبورد یا پایشگر جدید، تا ۳۰ نسخه. حذف خودکار انجام نمی‌شود.","Daily while the dashboard or updated monitor runs. Stops at 30 copies. No automatic deletion.")):note("Windows DPAPI"))+
     `<details><summary>${t("بازیابی در پروفایل تازه","Restore to a new profile")}</summary><code dir="ltr">python -B tools/maintenance.py restore newprofile "PATH.uca"</code></details>`);
  bind("Device",async()=>{
    const dest=$("#caDeviceResult");
    const info=await request("assist_device");
    if(live()&&dest.isConnected){
      dest.innerHTML=displayDevice(info);
      dest.closest(".caBox")?.scrollIntoView({block:"start"})
    }
  });
  bind("Retry",async()=>{
    if(!confirm(t("دریافت گزارش ناتمام از ابتدا با دسترسی خواندنی یوتیوب تکرار شود؟ این کار سهمیه مصرف می‌کند.","Restart the unfinished read-only report? This uses YouTube quota.")))return;
    await update("retry",{ticket:r.pending,online:true});
    if(live())status(t("دریافت انجام شد. برای دیدن گزارش جدید، صفحهٔ اصلی را تازه کن.","Report complete. Reload the dashboard to select it."))
  });
  bind("Recheck",()=>update());
  bind("Worker",async()=>{$("#caClose").click();await navigateDesk({i:9,tab:"pulse"})});
  bind("Limits",()=>update("budget",fields("maxCalls","maxSearch")));
  bind("Backup",()=>update("snapshot"));
  bind("AutoBackup",()=>update("auto",{enable:!m.enabled}));
  bind("Digest",()=>window.assistantExtras.download("summary-"+h.overview.analysis.end+".txt",h.overview.analysis.end+"\n"+$("#caOperations table").innerText+"\n"+r.alerts.map(x=>names[x]).join("\n")));
  bind("Notify",async()=>{
    if(timer){stop();$("#caNotify").textContent=title();return}
    if(!("Notification" in window)||await Notification.requestPermission()!=="granted")throw Error(t("مجوز اعلان مرورگر فعال نیست.","Browser notifications unavailable."));
    if(live()){
      notify(r);previous=r.alerts.join(",");timer=setInterval(poll,120000);
      $("#caNotify").textContent=title();
      const panel=$("#caOperations");observer=new MutationObserver(()=>{
        if(!panel.isConnected||!live()){stop();observer.disconnect()}
      });
      observer.observe($("#caBody"),{childList:true});
      stopDialog=document.querySelector("#channelLab");stopDialog.addEventListener("close",stop,{once:true})
    }
  });
  if(op!=="status")status(t("تنظیم محلی انجام شد.","Local update complete."))
 }
 return {html,connect(){const el=$("#caOperations");h.task(el,()=>update())}}
});
