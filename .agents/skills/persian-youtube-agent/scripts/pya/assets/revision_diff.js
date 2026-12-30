"use strict";
// A read-only view. Restoring is a separate, explicitly confirmed action on the underlying screen.
function compareReceipt(x,trigger){
 const dlg=document.createElement("dialog");
 dlg.id="versionReview";dlg.setAttribute("aria-labelledby","versionTitle");
 const h=f(["انتخابی","فعال","تفاوت"],["Selected","Active","Difference"]);
 const names=f({views:"بازدید",hours:"ساعت تماشا",gained:"جذب",lost:"ریزش",net:"خالص مشترک",likes:"پسند",comments:"نظر",shares:"اشتراک‌گذاری",impressions:"نمایش",ctr:"نرخ کلیک ٪",avg_pct:"تماشای میانگین ٪",viewCount:"بازدید",likeCount:"پسند",commentCount:"نظر",published:"تاریخ انتشار",title:"عنوان",format:"قالب",launch_samples:"ثبت‌های آغاز انتشار",daily:"روزانه",breakdowns:"تفکیک آمار"},
  {views:"Views",hours:"Watch hours",gained:"Gained",lost:"Lost",net:"Net subscribers",likes:"Likes",comments:"Comments",shares:"Shares",impressions:"Impressions",ctr:"CTR %",avg_pct:"Average viewed %",viewCount:"Views",likeCount:"Likes",commentCount:"Comments",published:"Published",title:"Title",format:"Format",launch_samples:"Launch readings",daily:"Daily metrics",breakdowns:"Breakdowns"});
 const title=f("مقایسهٔ دو دریافت","Compare two snapshots");
 const period=f("در بازه","Period"),lifetime=f("کل عمر","Lifetime");
 const head=`<div class="vrLine label"><span>${f("شاخص","Metric")}</span>${h.map(a=>`<span>${a}</span>`).join("")}</div>`;
 const line=(m,kind="")=>`<div class="vrLine"><span>${names[m.key]}${kind?`<small> · ${kind}</small>`:""}</span><span>${num(m.older)}</span><span>${num(m.current)}</span><span>${signed(m.delta)}</span></div>`;
 const when=(z,name)=>`<div><small>${name}</small><strong>${esc(stampLocal(z.at))}</strong><small>${nf(z.count)+f(" ردیف"," rows")}${z.days!=null?" · "+nf(z.days)+f(" روز گزارش"," days reported"):""}</small></div>`;
 const important=x.summary.filter(v=>["views","hours","net"].includes(v.key)||v.delta!==0);
 const rest=x.summary.filter(v=>!important.includes(v));
 const change=x.lifetimeDelta;
 const extra=x.other.map(k=>names[k]).join(f("، ",", "));
 const items=(list,label)=>list.length?`<details><summary>${label} · ${nf(list.length)}</summary><ul>${list.map(v=>`<li><bdi>${esc(v.title)}</bdi></li>`).join("")}</ul></details>`:"";
 const noteText=f("تفاوت برابر با عدد فعال منهای انتخابی است. خط تیره یعنی مقایسه ممکن نیست. تغییر شمارنده‌های کل عمر، عملکرد بازه را تغییر نمی‌دهد.","Difference is active minus selected. A dash means no comparison is available. Lifetime changes do not revise period performance.");
 dlg.innerHTML=`<div class="vrHead"><div><h2 id="versionTitle">${title}</h2><small>${esc(x.source.toUpperCase())} · <bdi dir="ltr">${esc(x.start)} → ${esc(x.end)}</bdi></small></div>
   <button autofocus type="button" id="closeVersion">${f("بستن","Close")} ×</button></div>
   <div class="vrBody">
    <div class="vrSide">${when(x.older,h[0])}${when(x.current,h[1])}</div>
    <div class="vrIntro"><span>${f("تغییر آمار دوره","Period changes")}<b>${nf(x.periodChanged)+f(" از "," of ")+nf(x.matched)}</b></span>
    <span>${f("تغییر آمار کل عمر","Lifetime changes")}<b>${nf(x.lifetimeChanged)+f(" ردیف"," rows")}</b></span>
    <span>${f("بازدید کل عمر","Lifetime views")}<b>${signed(change)}</b><small>${nf(x.viewCoverage)+f(" ویدیوی قابل مقایسه"," comparable videos")}</small></span></div>
    ${note(noteText)}
    <h3>${x.channel?f("آمار کانال در این بازه","Period totals for the channel"):f("جمع ردیف‌های فهرست در بازه","Listed totals in the period")}</h3>
    ${head}${important.map(v=>line(v)).join("")}
    ${rest.length?`<details><summary>${f("سایر شاخص‌ها","Other metrics")}</summary>${rest.map(v=>line(v)).join("")}</details>`:""}
    ${items(x.onlyCurrent,f("فقط در نسخهٔ فعال","Only in active copy"))}
    ${items(x.onlyOlder,f("فقط در نسخهٔ انتخابی","Only in selected copy"))}
    ${x.ignored?note(nf(x.ignored)+f(" ردیف با شناسهٔ تکراری یا خالی تطبیق داده نشد."," rows have duplicate or blank IDs and were not matched.")):""}
    ${extra?note(f("بخش‌های دیگری که تفاوت دارند","Other differences")+" · "+extra):""}
    ${JSON.stringify(x.older.excluded)!==JSON.stringify(x.current.excluded)?note(f("بخش‌های در دسترس در این دو نسخه یکسان نیستند.","The two versions have different coverage.")):""}
    <h3>${f("ردیف‌های تغییرکرده","Changed rows")} · ${nf(x.changes.length)}</h3>
    ${x.changes.length?`<label>${f("جست‌وجو در تغییرات","Find changed content")}
    <input id="versionFind" type="search" placeholder="${f("عنوان یا شناسهٔ ویدیو","Video title or ID")}"></label>
    <div id="versionRows" aria-live="polite"></div><button id="versionMore">${f("بیشتر","Load more")}</button>`:note(f("در ردیف‌های تطبیق‌یافته اختلافی پیدا نشد.","No differences in the matched rows."))}
    ${note(f("این پیش‌نمایش چیزی را جایگزین نمی‌کند. بازیابی از صفحهٔ قبلی با تأیید جداگانه انجام می‌شود.","Preview leaves data unchanged. Restore is available on the previous screen with separate confirmation."))}
   </div>`;
 document.body.append(dlg);
 dlg.querySelector("#closeVersion").onclick=()=>dlg.close();
 dlg.addEventListener("keydown",ev=>{if(ev.key==="Escape"&&!ev.isComposing){ev.preventDefault();dlg.close()}});
 dlg.onclose=()=>{dlg.remove();if(trigger.isConnected)trigger.focus({preventScroll:true})};
 if(x.changes.length){
  const search=dlg.querySelector("#versionFind"),rows=dlg.querySelector("#versionRows"),more=dlg.querySelector("#versionMore");
  let limit=12;
  const fold=s=>s.toLowerCase().normalize("NFKC").replace(/[۰-۹]/g,c=>"۰۱۲۳۴۵۶۷۸۹".indexOf(c)).replace(/[٠-٩]/g,c=>"٠١٢٣٤٥٦٧٨٩".indexOf(c)).replace(/ي/g,"ی").replace(/ك/g,"ک").replace(/[\s‌]+/g,"");
  function paint(){
   const q=fold(search.value);
   const relevant=x.changes.filter(r=>!q||fold(r.title).includes(q)||fold(r.id).includes(q));
   rows.innerHTML=relevant.slice(0,limit).map(r=>`<article><bdi>${esc(r.title)}</bdi>
    ${r.period.length||r.lifetime.length?head:""}${r.period.map(m=>line(m,period)).join("")}${r.lifetime.map(m=>line(m,lifetime)).join("")}
    ${r.metadata.length?note(f("تغییر مشخصات","Metadata changes")+" · "+r.metadata.map(k=>names[k]).join(f("، ",", "))):""}
    </article>`).join("")||note(f("ردیفی با این عبارت پیدا نشد.","No matching rows."));
   more.hidden=relevant.length<=limit
  }
  search.oninput=()=>{limit=12;paint()};more.onclick=()=>{limit+=12;paint()};paint()
 }
 dlg.showModal()
}
