// Read-only opening comparison. Only an explicit click edits the current unsaved textarea.
function bindOpening({id,values,action,api,live,bar,tiny,chip,note,act}){
 const host=$("#pdOpening"),body=$("#pdOpeningBody"),script=$("#pd-script");
 let previous=null;
 const input=()=>{const {format,script,hook}=values();return {id,format,script,hook}};
 function refresh(){
  host.hidden=val("pd-format")==="post";body.replaceChildren();
  if(previous&&(previous.after!==script.value||previous.format!==val("pd-format")))previous=null;
  $("#pdUndoOpening").hidden=!previous
 }
 function modify(text){
  script.value=text;script.dispatchEvent(new Event("input",{bubbles:true}));
  script.focus({preventScroll:true});script.setSelectionRange(0,0);script.scrollTop=0
 }
 const undo=$("#pdUndoOpening");
 undo.onclick=()=>{
  if(!previous||script.value!==previous.after)return refresh();
  const old=previous.before;previous=null;modify(old);
  body.innerHTML=note(f("روایت پیش از افزودن برگشت.","Original narration restored."))
 };
 const message=hook=>{
  if(hook.state==="start")return f("روایت با جملهٔ شروع آغاز می‌شود.","The narration begins with the opening line.");
  if(hook.state==="later")return f("جملهٔ شروع را در واژهٔ شمارهٔ ","The opening line begins at word ")+nf(hook.word)+f(" روایت پیدا کردم."," of the narration.");
  if(hook.state==="partial")return f("بخشی از شروع مشترک است. ادامهٔ روایت را بررسی کن.","The first words match. Check the rest before adding anything.");
  if(hook.state==="missing")return f("متن کامل جملهٔ شروع در روایت پیدا نشد.","The full opening line was not found in the narration.");
  return f("جملهٔ شروع جداگانه وارد نشده.","No opening line was supplied.")
 };
 function paint(r,source){
  const hasTrack=r.source==="track",m=r.matches;
  const desc=hasTrack?f("زیرنویس متصل به این متن","Attached captions for this draft"):r.source==="none"?f("روایت هنوز خالی است","No narration yet"):
   f("تخمین با سرعت ","Estimate at ")+nf(r.wpm)+f(" واژه در دقیقه"," words per minute");
  const caution=r.hook.state==="missing"||r.hook.state==="partial";
  const canInsert=r.hook.state==="missing"&&source.hook.trim()&&source.script.length+source.hook.trim().length+2<=script.maxLength;
  body.innerHTML=`<section class="pdOpenAudit">
   ${bar(chip(desc,"blue"),act("pdOpeningClose","x",f("بستن","Close"),"pdClear"))}
   <p class="${caution?"pdWarnOpen":""}">${esc(message(r.hook))}</p>
   ${hasTrack&&r.captionHook.state!==r.hook.state?note(f("تطابق با زیرنویس را جدا بررسی کن. وضعیت متن زیرنویس با روایت فرق دارد.","Check the attached captions. Their opening match differs from the narration.")):""}
   ${canInsert?bar(act("pdStartWithHook","plus",f("افزودن به ابتدای روایت","Prepend to narration")),tiny(f("فقط در ویرایشگر","Editor only"))):""}
   ${r.source==="none"?"":`<div class="pdTools pdFilters">${r.windows.map(w=>`<button type="button" data-intro="${w.limit}">${nf(w.limit)+f(" ثانیه"," sec")}</button>`).join("")}</div><div class="pdIntroText" aria-live="polite"></div>
    ${tiny(f("بندهایی که پیش از مرز زمانی شروع شده‌اند کامل نشان داده می‌شوند. زمان پرسش از روی علامت سؤال در بند مشخص شده است.","Includes cues that begin before the boundary. Question timing uses the start of the first cue with a question mark."))}
    ${r.question===null?"":chip(f("اولین بند پرسشی در ثانیهٔ ","First question cue at ")+nf(r.question)+f(""," s"),"mint")}`}
   ${r.variants?`<details class="pdQuestionTest"><summary>${f("اگر سؤال را زودتر بپرسیم؟","What if the question came earlier?")}</summary>
    <p dir="auto">${esc(r.variants.text)}</p>
    ${tiny(f("برای مقایسه، زمان همهٔ چینش‌ها با سرعت خواندن کانال تخمین زده می‌شود. ترتیب واژه‌ها فقط با انتقال جملهٔ سؤال عوض می‌شود. این اعداد پیش‌بینی ماندگاری نیستند.","All versions use the channel reading speed, including the original. Only the question moves. These are timing estimates, not retention predictions."))}
    <div class="pdTools">${[5,15,30].map(t=>`<button type="button" data-window-test="${t}">${nf(t)+f(" ثانیه"," sec")}</button>`).join("")}</div>
    <div class="pdQuestions" aria-live="polite"></div>
    ${tiny(f("اگر سؤال به چیزی مثل «کدام‌شان» اشاره می‌کند، ببین جملهٔ اول چقدر به روشن شدن منظور کمک می‌کند. پس از انتخاب، جملهٔ شروع، زیرنویس و زمان فصل‌ها را بازبینی کن.","If the question refers to someone or something, check that the first sentence supplies enough context. After applying, review the opening field, subtitles and chapter times."))}
   </details>`:""}
   ${m.checked?`<details class="pdOpenExamples" ${m.total?"open":""}><summary>${f("عبارت مشترک در شروع ویدیوهای قبلی","Opening phrases in earlier videos")} · ${nf(m.total)}</summary>
    ${note(nf(m.scanned)+f(" از "," of ")+nf(m.eligible)+f(" ویدیوی همین قالب با متن زمان‌دار بررسی شد. اشتراک پنج واژهٔ پیاپی در بندهای آغازشده در ۳۰ ثانیهٔ اول، حتی یک سلام ثابت، می‌تواند اینجا ظاهر شود."," same-format videos with timed openings checked. Five consecutive shared words in cues starting in the first 30 seconds can include a recurring greeting."))}
    ${m.hits.map(v=>`<div class="pdOpenHit"><bdi>${esc(v.title)}</bdi>${bar(`<q dir="auto">${esc(v.phrase)}</q>`,`<bdi dir="ltr">${esc(v.at)}</bdi>`)}</div>`).join("")}
    ${m.total>m.hits.length?tiny(f("۱۰ نمونهٔ اول نمایش داده شده.","Showing the first 10 examples.")):""}
   </details>`:""}
  </section>`;
  function show(t){
   const w=r.windows.find(w=>w.limit===t);
   body.querySelectorAll("[data-intro]").forEach(b=>b.setAttribute("aria-pressed",String(+b.dataset.intro===t)));
   body.querySelector(".pdIntroText").innerHTML=`<p dir="auto">${esc(w.text||f("هنوز بندی شروع نشده.","No cue begins here."))}${w.clipped?"…":""}</p>${tiny(nf(w.words)+f(" واژه"," words"))}`
  }
  if(r.source!=="none"){
   body.querySelectorAll("[data-intro]").forEach(b=>b.onclick=()=>show(+b.dataset.intro));
   show(source.format==="short"?5:15)
  }
  if(r.variants){
   const tests=body.querySelector(".pdQuestions"),buttons=body.querySelectorAll("[data-window-test]");
   const draw=t=>{
    buttons.forEach(b=>b.setAttribute("aria-pressed",String(+b.dataset.windowTest===t)));
    tests.innerHTML=r.variants.cases.map((v,i)=>{
     const label=i===0?f("متن فعلی","Current draft"):v.target===0?f("اول سؤال","Question first"):f("یک جمله، بعد سؤال","One sentence, then ask");
     return `<section>
      <strong>${label}</strong>
      ${chip(f("سؤال در ثانیهٔ ","Question cue at ")+nf(v.question,3)+f(""," s"),i?"mint":"blue")}
      <p dir="auto">${esc(v.windows[t])}</p>
      ${v.position==="later"?tiny(f("جملهٔ شروعِ فرم در ابتدای متن نیست.","The opening field comes later.")):""}
      ${i?`<button type="button" data-take-test="${i}" aria-label="${f("استفاده در روایت","Use for narration")+" · "+label}">${f("استفاده در روایت","Use for narration")}</button>`:""}
     </section>`
    }).join("");
    tests.querySelectorAll("[data-take-test]").forEach(b=>b.onclick=()=>{
     if(!live()||!body.isConnected||JSON.stringify(input())!==JSON.stringify(source))return refresh();
     const after=r.variants.cases[Number(b.dataset.takeTest)].script;
     if(!after||after.length>script.maxLength)return;
     previous={before:script.value,after,format:source.format};
     modify(after);
     body.innerHTML=note(f("ترتیب روایت عوض شد. جملهٔ شروعِ جداگانه عوض نشد. برای بازگشت از دکمهٔ بالای همین بخش استفاده کن.","Narration reordered. The separate opening field is unchanged. Undo above to restore it."))
    })
   };
   buttons.forEach(b=>b.onclick=()=>draw(+b.dataset.windowTest));draw(5)
  }
  $("#pdOpeningClose").onclick=()=>{refresh();$("#pdCheckOpening").focus()};
  if(canInsert)$("#pdStartWithHook").onclick=()=>{
   if(!live()||!body.isConnected||JSON.stringify(input())!==JSON.stringify(source))return refresh();
   const after=source.hook.trim()+(source.script.trim()?"\n\n"+source.script:"");
   previous={before:source.script,after,format:source.format};
   modify(after);body.innerHTML=note(f("شروع به روایت اضافه شد. اگر زیرنویس داشتی زمان‌بندی را دوباره بررسی کن.","Opening inserted. Check any existing captions against the new narration."))
  }
 }
 action("pdCheckOpening",async()=>{
  const source=input(),auto=$("#pdCheckOpening").dataset.rehearse==="1";
  delete $("#pdCheckOpening").dataset.rehearse;
  const r=await api("production_opening",source);
  if(live()&&body.isConnected&&JSON.stringify(input())===JSON.stringify(source)){
   paint(r,source);
   const options=auto&&body.querySelector(".pdQuestionTest");
   if(options){options.open=true;options.querySelector("summary").focus({preventScroll:true})}
   (options||host).scrollIntoView({block:"start"})
  }
 });
 refresh();return refresh
}
