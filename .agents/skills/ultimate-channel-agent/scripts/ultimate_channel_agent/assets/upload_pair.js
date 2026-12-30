"use strict";
// A shared benchmark always excludes both selections. Reporting-period facts remain separate.
function pairReview({videos,age,fmtTime,format,bdi,bar,chip,tiny,api,action,live,note,upload,signed}){
 const box=$("#pdUploadPair");
 if(!box)return;
 let generation=0;
 const source=()=>({left:val("pdPairLeft"),right:val("pdPairRight"),hours:Number(val("pdPairAge"))});
 const result=$("#pdUploadComparison");
 const n=v=>v==null?"—":nf(v);
 const no=f({age:"هر دو ویدیو باید برای همین سن عدد دقیق داشته باشند. نمونه‌های نزدیک فقط برای اطلاع نمایش داده می‌شوند.",format:"برای مقایسه، دو شورت یا دو ویدیوی بلند با قالب تأییدشده انتخاب کن.",source:"عددهای دقیق از دو منبع متفاوت‌اند. اختلاف و نسبت محاسبه نشد."},
  {age:"Both uploads need exact readings at this age. Approximate readings appear for context only.",format:"Choose two confirmed Shorts or two long videos to compare.",source:"The exact readings come from different sources. The difference and ratios are withheld."});
 const index=new Map(videos.map(v=>[v.id,v]));
 function showPeers(proof){
  if(!proof)return "";
  const {rows,excluded,low,high}=proof;
  const facts=f({format:"قالب متفاوت",age:"بدون ثبت دقیق",source:"منبع متفاوت"},
    {format:"Other format",age:"No exact reading",source:"Other source"});
  const why=Object.entries(excluded).filter(([k,v])=>v).map(([k,v])=>facts[k]+" · "+n(v));
  const title=f("میانه از کدام ویدیوها به دست آمده؟","Which uploads set the median?");
  const limits=low!=null?(low===high?f("با حذف هر نمونه، میانه همان عدد می‌ماند.","The median holds after removing any single upload."):
    f("با کنار گذاشتن یک ویدیو، میانه بین ","Leaving one upload out moves the median between ")+n(low)+f(" و "," and ")+n(high)+f(" قرار می‌گیرد.","")):
    f("پس از کنار گذاشتن یک نمونه، کمتر از سه ویدیو می‌ماند.","Fewer than three uploads would remain after removing one.");
  return `<details id="pdPairProof"><summary>${title} · ${n(rows.length)}</summary>
   ${note(f("دو ویدیوی انتخابی از مبنا حذف شدند. ","Both selections are outside the benchmark. ")+why.join(f("، ",", ")))}
   ${rows.length?`<p>${esc(limits)}</p>
    <div class="pdBasisHead"><span>${f("مرتب بر اساس بازدید","Sorted by views")}</span><span>${f("بازدید","Views")}</span><span>${f("میانه بدون این ویدیو","Median without this upload")}</span></div>
    <div class="pdBasisRows" role="region" aria-label="${esc(title)}" tabindex="0">
     ${rows.map(v=>`<div class="pdBasisLine ${v.center?"pdCenter":""}"><div>${upload(v)}${v.center?tiny(f("وسط فهرست","Middle of list")):""}</div><bdi>${n(v.views)}</bdi><bdi>${n(v.without)}</bdi></div>`).join("")}
    </div>`:""}</details>`
 }
 function matches(inputs){
  const one=index.get(inputs.left);
  const mark=(v,h)=>v?.milestones?.[h]?.state==="exact"&&v.measures.find(m=>m.hours===h&&!m.approx);
  const valid=(v,h)=>v&&one&&v.id!==one.id&&["long","short"].includes(one.format)&&v.format===one.format&&
     mark(one,h)&&mark(v,h)?.source===mark(one,h).source;
  const h=inputs.hours;
  const both=index.get(inputs.right);
  const alternatives=videos.filter(v=>valid(v,h));
  const other=[...$("#pdPairAge").options].map(x=>Number(x.value)).filter(k=>k!==h&&valid(both,k));
  const where=$("#pdPairOptions");
  for(const picker of ["pdPairLeft","pdPairRight"]){
   for(const option of $("#"+picker).options){
    const row=index.get(option.value),point=mark(row,h);
    if(!row)continue;
    const label=point?n(point.views)+f(" بازدید"," views"):f("بدون ثبت دقیق","No exact reading");
    const match=picker==="pdPairRight"&&valid(row,h);
    option.pairHint={format:row.format,sub:[match?f("قابل مقایسه","Comparable"):null,format(row.format),age(h),label].filter(Boolean).join(" · ")}
   }
  }
  const actionAge=other.map(x=>`<button type="button" data-common-age="${x}">${f("مقایسه در ","Use ")}${esc(age(x))}</button>`).join("");
  const message=alternatives.length?n(alternatives.length)+f(" ویدیو با A قابل مقایسه است. در فهرست B برچسب «قابل مقایسه» را جست‌وجو کن."," uploads match A. Search for “Comparable” in the B list."):
    f("برای ویدیوی A در این سن نمونهٔ هم‌قالب و هم‌منبع با عدد دقیق پیدا نشد.","At this age, A has no exact match from the same source and format.");
  where.innerHTML=`<small>${esc(message)}</small>${valid(both,h)?"":actionAge}`;
  where.querySelectorAll("button").forEach(button=>button.onclick=()=>{
   const selector=$("#pdPairAge");selector.value=button.dataset.commonAge;
   selector.dispatchEvent(new Event("change"));$("#pdRunPair").focus({preventScroll:true})
  })
 }
 function render(x){
  const valid=x.reason==="ok";
  const label=valid?f("اختلاف بازدید A منهای B","Views A minus B"):f("مقایسه محدود است","Limited comparison");
  const baseline=x.median!=null?f("میانهٔ ","Median of ")+nf(x.peers)+f(" ویدیوی دیگر با همین قالب، سن و منبع "," other uploads of the same format, age and source · ")+nf(x.median):
     f("میانه به حداقل سه ویدیوی دیگر با همان قالب، سن و منبع نیاز دارد.","The shared median needs at least three other uploads of the same format, age and source.");
  const parts=x.pair.map((v,i)=>{
   const m=v.sample,where=v.intro;
   return `<section class="pdPairSample">
     ${bar(chip(i?"B":"A",i?"lav":"mint"),tiny(format(v.format)+(v.published?" · "+fmtTime(v.published):"")))}
     ${upload(v)}
     ${bar(`<strong dir="ltr">${m?(m.approx?"≈ ":"")+n(m.views):"—"}</strong>`,v.ratio!=null?chip(n(v.ratio)+"×","mint"):"")}
     ${tiny(m?f("بازدید","Views")+" · "+m.source+" · "+n(m.seconds/3600)+f(" ساعت"," h"):f("در این سن عدد معتبر نداریم.","No valid reading at this age."))}
     ${where?`<div class="pdPairIntro"><p dir="auto">${esc(where.text)}${where.clipped?"…":""}</p>
      ${where.question!=null?tiny(f("اولین بند سؤالی در ثانیهٔ ","First question cue at ")+n(where.question)+f(""," s")):""}</div>`:tiny(f("آغاز زمان‌دار در آرشیو موجود نیست.","No timed opening in the archive."))}
    </section>`
  }).join("");
  const period=x.period;
  const periodInfo=period?`<details class="pdPairPeriod"><summary>${f("جذب مشترک در یک دورهٔ گزارش جداگانه","Subscriber gains in a separate reporting period")}</summary>
    ${bar(chip(period.source,"blue"),`<bdi dir="ltr">${esc(period.start)} → ${esc(period.end)}</bdi>`)}
    ${note(f("این اعداد مربوط به کل دورهٔ گزارش‌اند. مدت حضور دو ویدیو در دوره می‌تواند فرق کند. نرخ جذب فقط از ۱۰۰ بازدید به بالا نشان داده می‌شود.","These figures cover the full reporting period. The two uploads may have been public for different lengths of time. Rates require 100 views."))}
    <div class="pdPairMetric">${period.rows.map((v,i)=>`<div>${chip(i?"B":"A",i?"lav":"mint")}
      <strong>${n(v.gains)} ${f("مشترک جذب‌شده","gained subscribers")}</strong>${tiny(n(v.views)+f(" بازدید"," views"))}
      ${tiny(f("جذب در هزار بازدید ","Gains per 1K ")+n(v.per1k))}</div>`).join("")}</div></details>`:"";
  result.innerHTML=`<section class="pdPairTop">
    ${bar(`<strong>${label}</strong>`,valid?`<bdi dir="ltr">${esc(signed(x.delta))}</bdi>`:chip(age(x.hours),"gold"))}
    ${tiny(valid?age(x.hours)+" · "+baseline:no[x.reason])}</section>
    <div class="pdPairColumns">${parts}</div>
    ${tiny(f("متن‌ها از بندهایی‌اند که در ۱۵ ثانیهٔ اول شروع شده‌اند. از این مقایسه نمی‌شود اثر جملهٔ اول یا تصویر را به‌تنهایی تعیین کرد.","Shown excerpts are cues beginning in the first 15 seconds. The comparison cannot isolate the effect of the opening or cover."))}
    ${showPeers(x.baseline)}${periodInfo}`
 }
 const clear=()=>{
  generation++;result.replaceChildren();
  const inputs=source(),same=inputs.left===inputs.right;
  matches(inputs);
  $("#pdRunPair").disabled=same;
  if(same)result.innerHTML=note(f("ویدیوی دوم باید متفاوت باشد.","Choose a different second video."))
 };
 for(const name of ["pdPairLeft","pdPairRight","pdPairAge"])$("#"+name).onchange=clear;
 clear();
 action("pdRunPair",async()=>{
  const ticket=++generation,current=source();
  const x=await api("production_pair",current);
  if(live()&&box.isConnected&&ticket===generation&&JSON.stringify(current)===JSON.stringify(source()))render(x)
 })
}

// Consecutive groups by publication order. Only exact same-source readings.
function uploadSequence({release,format,age,fmtTime,chip,tiny,bar,upload,reveal}){
 const host=$("#pdSequence");
 if(!host||!release.sequence?.length)return;
 const byId=new Map(release.videos.map(v=>[v.id,v]));
 const number=v=>v==null?"—":nf(v);
 const fmt=v=>`<bdi dir="ltr">${number(v)}</bdi>`;
 const heading=f("آیا ویدیوهای جدیدتر بهتر شروع کردند؟","Are newer uploads starting stronger?");
 const readings=r=>r.pairs.find(x=>x.size===5)||r.pairs.at(-1);
 const choices=new Map(release.sequence.map((r,i)=>[i,readings(r).size]));
 const direction=p=>Math.sign(p.delta);
 const changed=r=>new Set(r.pairs.map(direction)).size>1;
 function list(sample,row,caption){
  const clips=sample.ids.map(id=>byId.get(id));
  const views=v=>v.measures.find(m=>m.hours===row.hours).views;
  return `<section><h4>${caption}</h4>
    ${clips.map(v=>`<button type="button" class="pdSeqItem" data-seq-open="${esc(v.id)}">
     <span>${upload(v)}${tiny(fmtTime(v.published))}</span>${fmt(views(v))}</button>`).join("")}</section>`
 }
 function batch(sample,name){
  return `<div>${tiny(name)}<strong>${fmt(sample.median)}</strong>
   <small>${esc(fmtTime(sample.start))}<br>${esc(fmtTime(sample.end))}</small></div>`
 }
 function show(el,r,i){
  const size=choices.get(i),data=r.pairs.find(x=>x.size===size);
  const a=f("گروه قبلی","Prior batch"),b=f("گروه جدیدتر","Newer batch");
  const relative=data.ratio==null?f("میانهٔ قبلی صفر است","Prior median is zero"):number(data.ratio)+"×";
  const alt=changed(r);
  const hint=f("تعداد ویدیوها در هر گروه","Uploads per batch");
  el.innerHTML=`${bar(`<h3>${esc(format(r.format))}</h3>`,chip(age(r.hours)+" · "+r.source,"blue"))}
   <div class="pdSeqSwitch" role="group" aria-label="${hint}">
   <small>${hint}</small>
   ${r.pairs.map(p=>`<button type="button" data-seq-size="${p.size}" aria-pressed="${size===p.size}">${nf(p.size)}</button>`).join("")}
   </div>
   <div class="pdSeqBatches">${batch(data.prior,a)}${batch(data.recent,b)}</div>
   ${bar(`<small>${f("نسبت میانهٔ بازدید","Median view ratio")}</small>`,chip(relative,data.delta>0?"mint":"lav"))}
   <p>${fmt(data.above)} ${f("از","of")} ${fmt(size)} ${f("ویدیوی جدیدتر بالاتر از میانهٔ گروه قبلی‌اند.","newer uploads exceeded the prior median.")}</p>
   <div class="pdSeqRead ${alt?"mixed":""}">
    ${r.pairs.length>1?`<strong>${alt?f("با تغییر اندازهٔ گروه، نتیجه عوض می‌شود","Direction varies by batch size"):f("جهت تغییر در اندازه‌های موجود یکسان است","Direction holds across available sizes")}</strong>`:""}
    ${r.pairs.map(x=>`<span>${number(x.size)} ${f("ویدیو","uploads")} · <bdi dir="ltr">${number(x.prior.median)} → ${number(x.recent.median)}</bdi></span>`).join("")}</div>
   <small>${f("ویدیوهای تاریخ‌دار خارج از این مقایسه","Dated uploads excluded")} · ${fmt(data.newer)} ${f("جدیدتر","newer")} · ${fmt(data.between)} ${f("بین دو تاریخ","within the span")}</small>
   <details class="pdSeqClips"><summary>${f("ویدیوهای دو گروه","See both batches")} · ${fmt(size*2)}</summary>
    ${list(data.recent,r,b)}${list(data.prior,r,a)}</details>`;
  el.querySelectorAll("[data-seq-size]").forEach(button=>button.onclick=()=>{
   const next=Number(button.dataset.seqSize);choices.set(i,next);show(el,r,i);
   el.querySelector("[aria-pressed=true]").focus({preventScroll:true})
  });
  el.querySelectorAll("[data-seq-open]").forEach(button=>button.onclick=()=>{
   reveal(button.dataset.seqOpen,r.hours)
  })
 }
 host.innerHTML=`<summary>${heading}</summary>
  <div class="pdInset">
   <p>${f("برای هر قالب و منبع، دو گروه پشت‌سرهم از ویدیوهایی با بازدید دقیق در یک سن را به ترتیب انتشار مقایسه کن. عدد بزرگ میانهٔ بازدید است. این دو گروه لزوماً تعداد روز یکسانی را پوشش نمی‌دهند.","Compare consecutive batches ordered by publication, using exact views at the same age from the same source and format. The large figures are medians. Batches may cover different numbers of days.")}</p>
   <div class="pdSeqGrid">${release.sequence.map(()=>"<article></article>").join("")}</div>
   ${tiny(f("زمان‌ها بر اساس منطقهٔ کانال هستند. نمونه‌های تقریبی، بدون زمان انتشار یا ناسازگار حذف می‌شوند. تغییر میانه به‌تنهایی دلیل تغییر عملکرد را مشخص نمی‌کند.","Times use the channel zone. Approximate, undated and conflicting readings are excluded. Median shifts alone cannot explain a change."))}
  </div>`;
 host.querySelectorAll(".pdSeqGrid>article").forEach((el,i)=>show(el,release.sequence[i],i))
}
