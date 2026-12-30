"""Local public-title discovery plans, bounded manual execution and per-run provenance."""
from collections import Counter, defaultdict
from datetime import datetime, timezone
import re
from . import base, intent, peer_review, revisions, rival_analysis, precision, horizons, discovery_health

DAY=86400
LIMIT=24                   # rolling search attempts per profile, not a Google quota estimate
CHAIN=12
PHASES=3
MAX_STEPS=6
FA_FORMS=(
    ("آموزش","amoozesh","amozesh","amuzesh","یادگیری","یاد گرفتن"),
    ("مقدماتی","mobtadi","مبتدی","از صفر","مبتدیان"),
    ("تحلیل","tahlil","بررسی"),
    ("ترفند","ترفندها","نکات","نکته","ترفندهای"),
    ("تمرین","tamrin","تمرینات"),("در","dar"),("بازی","bazi"),("انتخاب","entekhab"),
    ("فارسی","farsi","persian"),
    ("عکاسی","akkasi","akasi"),("آشپزی","ashpazi"),("زبان","zaban"),
    ("موسیقی","music","moosighi"),("برنامه نویسی","barname nevisi"))
POKER_FORMS=(
    ("پوکر","poker","pooker","پوکر بازی","پوکر‌بازی"),
    ("تگزاس هولدم","texas holdem","texas hold em","هولدم","هولد ام","هولدِم","هولدم تگزاس"),
    ("پوزیشن","position","موقعیت بازیکن","pozishen","پوزیشـن"),
    ("بلوف","bluff","bolof","beloof"),("رنج","range","renj"),
    ("پری فلاپ","preflop","pre flop","پری‌فلاپ"),
    ("پات آدز","pot odds","پات ادز","پات اودز","پات آدس"),("مدیریت سرمایه","bankroll management","مدیریت بانکرول"),
    ("شمارش آوت","counting outs","شمارش اوت","آوت شماری"),
    ("تحلیل دست","hand analysis","tahlil dast","آنالیز دست"),("تری بت","3bet","three bet","تری‌بت"),
    ("فولد","fold"),("چک ریز","check raise","چک‌ریز"),("فول هاوس","full house","فول‌هاوس"),("جفت آس","pocket aces","پاکت آس","پاکت ایس"),("ریور","river"),("باتن","button"),("دست شروع","starting hands","دست اولیه"),
    ("پات جانبی","side pot","ساید پات"),("بلایند","blind","بلایندها"),("بلایند بزرگ","big blind","بیگ بلایند"),("شرط ادامه‌دار","continuation bet","سی بت","کانتینیوشن بت"))
EN_FORMS=(("tutorial","lesson","how to","guide"),("beginners","beginner","basics","from scratch"))
LATIN=dict(zip("آابپتثجچحخدذرزژسشصضطظعغفقکگلمنوهی",
               ("a","a","b","p","t","s","j","ch","h","kh","d","z","r","z","zh","s","sh","s","z","t","z","","gh","f","gh","k","g","l","m","n","v","h","i")))


def norm(text):
    return " ".join(base.words(re.sub(r"[\u064b-\u065f\u0640]","",text.replace("\u200c"," "))))


def key(lang,text,mode):
    return (lang,norm(text),mode)


def forms(poker):
    return FA_FORMS+(POKER_FORMS if poker else ())


def replace_tokens(text,aliases):
    table={}
    for group in aliases:
        for word in group:
            table[norm(word)]=norm(group[0])
    pattern=r"(?<!\w)(?:"+"|".join(re.escape(x) for x in sorted(table,key=len,reverse=True))+r")(?!\w)"
    return re.sub(pattern,lambda m:table[m.group()],norm(text))


def latin(text,poker):
    mapping={norm(g[0]):g[1] for g in forms(poker)}
    words=replace_tokens(text,forms(poker))
    for k in sorted(mapping,key=len,reverse=True):
        words=re.sub(r"(?<!\w)"+re.escape(k)+r"(?!\w)",mapping[k],words)
    return " ".join("".join(LATIN.get(c,c) for c in words).split())


def safe_title(text):
    raw=intent.HASHTAG.sub(" ",text)
    if re.search(r"@|https?://|www\.|\d{7}",raw,re.I) or intent.ADS.search(norm(raw)) or peer_review.CTA.search(norm(raw)):
        return ""
    return norm(raw)


def seeds(s,board,parent):
    """Use public uploads and retained qualifying peers. Never mine a private profile field."""
    sources=[]
    for title in s.get("uploads",{}).values():
        if isinstance(title,str) and (clean:=safe_title(title)):
            sources.append(("own","",clean))
    previous=set(parent.get("new",[])) if parent else set()
    for c in board["peers"]:
        cid=c["id"]
        if c["group"] not in ("direct","reference","practice") or not c["matching30"]:
            continue
        if c["feedback"]=="auto" and c["group"]!="direct" and cid not in previous:
            continue
        origin="previous" if cid in previous else "peer"
        for v in c["examples"]+c["practiceExamples"]:
            if v.get("extra") or v.get("kind") in ("ad","fun","story","event","quiz"):
                continue
            if (clean:=safe_title(v["title"])):
                sources.append((origin,c["name"],clean))
    return list(dict.fromkeys(sources))


def topics(s,board,parent,poker,dictionary,q):
    rows=seeds(s,board,parent)
    found=defaultdict(list)
    if poker:
        for fa,en,alias,*_ in dictionary:
            words={norm(x) for x in [fa,en,*alias.split("|")] if x}
            for group in POKER_FORMS:
                if norm(group[0]) in words:
                    words.update(map(norm,group))
            for origin,name,t in rows:
                if any(" "+word+" " in " "+t+" " for word in words):
                    found[(fa,en)].append((origin,name))
    # Repeated pairs from public titles work outside the domain dictionary too.
    stop=rival_analysis.STOP|peer_review.STOP|set(base.words("روی همین فقط بهترین جدید اول باید قبل after from need learn new now tutorial beginners درس ساده کانال"))
    context=set(base.words(" ".join(q.values())))-stop
    for origin,name,t in ([] if poker else rows):
        words=t.split()
        if not context.intersection(words):
            continue
        for a,b in sorted(set(zip(words,words[1:]))):
            if not (a.isalpha() and b.isalpha() and min(len(a),len(b))>=3 and a not in stop and b not in stop):
                continue
            pair=a+" "+b
            if {a,b}<=context:
                continue
            if re.fullmatch(r"[\u0600-\u06ff ]+",pair):
                found[(pair,"")].append((origin,name))
            elif re.fullmatch("[a-z ]+",pair):
                found[("",pair)].append((origin,name))
    result=[]
    for (fa,en),hits in found.items():
        support=Counter(k for k,n in hits)
        names=sorted({n for k,n in hits if n})
        if not (fa and en) and len(hits)<2:continue
        origin="previous" if support["previous"] else "peer" if names else "own"
        result.append(dict(fa=fa,en=en,source=origin,proof=names[:3],support=len(hits),
                           rank=5*len(names)+len(hits)+8*bool(support["previous"])))
    return sorted(result,key=lambda x:(-x["rank"],x["fa"],x["en"]))


def variants(q,learned,poker):
    out={}
    def add(lang,term,source,topic,mode="relevance",proof=(),support=0):
        term=" ".join(term.split())
        if not 2<=len(term)<=90 or not norm(term):return
        k=key(lang,term,mode)
        if k not in out:
            out[k]=dict(id=revisions.fingerprint(k)[:16],lang=lang,term=term,mode=mode,source=source,
                        topic=topic,proof=list(proof),support=support)
    for lang,raw in q.items():
        fa=lang=="fa"
        aliases=forms(poker) if fa else EN_FORMS
        canonical=replace_tokens(raw,aliases)
        root=re.sub(r"^(?:آموزش|یادگیری|مقدماتی|تحلیل|tutorial|guide|learn|how to) ","",canonical) or canonical
        root=re.sub(r" (?:tutorial|guide|lessons|beginners|for beginners)$","",root) or root
        bare=("پوکر" if fa else "poker") if poker else root
        for mode in ("relevance","archive","date","viewCount"):
            add(lang,raw,"seed",root,mode)
        for group in aliases:
            stem=norm(group[0])
            if " "+stem+" " not in " "+canonical+" ":continue
            for alt in group:
                if fa and (alt.isascii() or norm(alt)=="پوکر بازی"):continue
                term=(" "+canonical+" ").replace(" "+stem+" "," "+alt+" ").strip()
                add(lang,term,"synonym",root)
        if fa:
            add(lang,latin(canonical,poker),"finglish",root)
            add(lang,"amoozesh "+latin(bare,poker)+" farsi","finglish",bare)
            add(lang,latin(bare,poker)+" be zabane farsi","finglish",bare)
        for t in learned[:24]:
            label=t[lang]
            if not label:continue
            suffix=bare if norm(bare) not in norm(label) else ""
            if not poker and suffix:
                suffix=" ".join(w for w in bare.split() if norm(w) not in norm(label).split())
            if fa:
                term=("آموزش "+label+(" در "+suffix if suffix else ""))
                if not poker:
                    term=("آموزش "+suffix+" "+label).strip()
                elif label=="اشتباه‌های رایج":
                    term="اشتباهات رایج بازیکنان پوکر"
                elif label=="رنگ":
                    term="آموزش دست رنگ یا فلاش در پوکر"
                elif label.startswith("بازی در "):
                    term="استراتژی "+label.removeprefix("بازی در ")+" در پوکر"
            else:
                term=suffix+" "+label+" tutorial"
            add(lang,term,t["source"],label,"relevance",t["proof"],t["support"])
            add(lang,term,t["source"],label,"archive",t["proof"],t["support"])
            if fa and poker:
                # The dictionary has community spellings for terms that lose vowels in transliteration.
                words=norm(t["en"]) or latin(label,True)
                add(lang,"amoozesh "+words+("" if "poker" in words.split() else " poker")+" farsi",
                    "finglish",label,"relevance",t["proof"],t["support"])
        templates=(["آموزش {} از صفر","{} به زبان ساده","دوره کامل {}","ترفندهای {}","{} برای مبتدیان",
                    "اشتباهات رایج {}","آموزش پیشرفته {}","آموزش تصویری {}","کلاس {} فارسی","تمرین {}",
                    "پرسش و پاسخ {}","اصول {}","آموزش گام به گام {}","آموزش {} قسمت اول","یادگیری {}",
                    "راهنمای جامع {}","آموزش مقدماتی {}","نکات مهم {}","بهترین روش یادگیری {}","{} از پایه"]
                   if fa else ["{} for beginners","{} explained","{} walkthrough","{} training","learn {}",
                    "{} common mistakes","{} masterclass","advanced {}","{} challenge","{} tips",
                    "{} lessons","{} Q and A","{} from scratch","{} examples","intro to {}","{} step by step",
                    "{} practice","{} basics","{} course","{} essentials"])
        if poker:
            specific=(["تحلیل دست پوکر فارسی","آموزش هولدم بدون محدودیت","پوکر کش گیم فارسی","ریاضیات پوکر",
                       "خواندن دست حریف در پوکر","تورنمنت پوکر فارسی","آموزش تگزاس هولد ام","آموزش پوکر فارسی"]
                      if fa else ["Texas hold em lessons","poker hand review","poker math","poker tournament strategy"])
            for x in specific:add(lang,x,"related",bare)
        for i,tmpl in enumerate(templates):
            term=tmpl.format(root if i%2 else bare)
            add(lang,term,"related",root)
            if i%4==0:add(lang,term,"related",root,"archive")
    return list(out.values())

def ledger_path(p):
    return base.profile_dir(p["slug"])/"search-attempts.json"


def attempts(p,now):
    rows=base.read(ledger_path(p),[])
    return [x for x in rows if now-x["at"]<DAY]


def debit(p,step,now):
    # Debit before requesting. A transport failure can still consume a search.
    rows=attempts(p,now)
    if len(rows)>=LIMIT or any(x["id"]==step["id"] for x in rows):
        raise ValueError("بودجه یا برنامه تغییر کرد. پیش‌نمایش را تازه کن. / Refresh search plan.")
    base.save(ledger_path(p),rows+[dict(id=step["id"],at=now)])


def quality(h):
    fresh=set(h.get("new",[]))
    automatic=[x for x in h.get("outcomes",[]) if x["id"] in fresh and x.get("autoGroup")=="direct"]
    direct=len(automatic) if "outcomes" in h else h.get("newGroups",{}).get("direct")
    calls=h.get("calls",0)
    return dict(new=len(fresh),direct=direct,saved=h["saved"],pending=h.get("pending",0),
                rate=round(100*direct/h["saved"],1) if direct is not None and h["saved"] else None,
                perCall=round(direct/calls,2) if calls and direct is not None else None)


def public_summary(board,p,now):
    logs=board["history"]
    board["discoveryStats"]=[dict(run=h["run"],at=h["at"],version=h["version"],calls=h.get("calls",0),
                                  excluded=h.get("excluded"),unique=h.get("unique"),**quality(h)) for h in logs]
    records=attempts(p,now)
    board["searchBudget"]=dict(limit=LIMIT,used=len(records),chain=CHAIN,phases=PHASES,maxSteps=MAX_STEPS,
                               **discovery_health.schedule(records,LIMIT))
    return board


def past_steps(log):
    if log.get("steps"):
        return log["steps"]
    return ([dict(lang=l,term=t,mode=m) for l,t in log.get("queries",{}).items() for m in ("relevance","date","viewCount")]
            +[dict(lang=l,term=t,mode="relevance") for l,t in log.get("variants",[])])


def plan(p,s,d,board,now,dictionary):
    from . import rivals
    logs=board["history"]
    parent=None
    phase,spent=1,0
    if d.get("parent"):
        parent=next((h for h in logs if h["run"]==d["parent"] and h.get("steps")),None)
        if not parent or parent.get("pending") or parent["phase"]>=PHASES or any(h.get("parent")==d["parent"] for h in logs):
            raise ValueError("این مرحله قابل ادامه نیست. / Stage is no longer available.")
        phase=parent["phase"]+1
        spent=parent["spent"]
        q=parent["queries"]
    else:
        q=rivals.queries(d)
    if any(not norm(t) or re.search(r"@|https?://|www\.|\d{7}",t,re.I) for t in q.values()):
        raise ValueError("فقط موضوع عمومی بدون لینک یا اطلاعات تماس وارد کن. / Use a public topic without links or contact details.")
    cap=d.get("budget",3)
    if type(cap)!=int or not 1<=cap<=MAX_STEPS:
        raise ValueError("بودجه بین ۱ تا ۶ است. / Choose 1–6 searches.")
    ctx=peer_review.context(p,s)
    poker=ctx["poker"] and bool(re.search(r"\b(?:پوکر\w*|poker|pooker|holdem|هولدم|هولد ام|texas|تگزاس)\b",norm(" ".join(q.values())))
                                 or any(peer_review.POKER.search(norm(v)) or intent.TERMS.search(norm(v)) for v in q.values()))
    learned=topics(s,board,parent,poker,dictionary,q)
    all_steps=variants(q,learned,poker)
    sources=horizons.extend(all_steps,board['peers'],q,poker,learned)
    exact,families=precision.learning(logs,now,q,board["comparisons"])
    precision.followups(exact,all_steps,lambda lang,text,mode:revisions.fingerprint(key(lang,text,mode))[:16])
    from . import scout_policy
    memory=scout_policy.learn(logs,q,s,now)
    cold_terms={(g["lang"],norm(g["term"])) for g in exact.values()
                if g['found']==0 or (g['fresh']>=3 and g['score']<10)}
    rows=attempts(p,now)
    attempted={x["id"] for x in rows}
    cooled=set()
    weak=set()
    for h in logs:
        for st in past_steps(h):
            k=key(st["lang"],st["term"],st["mode"])
            if now-h["at"]<DAY or (parent and h.get("chain")==parent["chain"]):cooled.add(k)
            if now-h["at"]<7*DAY and not h.get("pending") and st.get("unseen")==0:weak.add(k)
    budget=min(cap,max(0,LIMIT-len(rows)),max(0,CHAIN-spent))
    cutoff=datetime.fromtimestamp(now-365*DAY,timezone.utc).strftime("%Y-%m-%dT00:00:00Z")
    pools=defaultdict(list)
    skipped=0
    for step in all_steps:
        k=key(step["lang"],step["term"],step["mode"])
        if k in cooled or step["id"] in attempted:
            skipped+=1
            continue
        if step["mode"]=="archive":step["before"]=cutoff
        bucket="archive" if step["mode"]=="archive" else step["source"]
        past=exact.get(step["id"])
        group=families.get(precision.family(step))
        if past:
            step["priorScore"]=past["score"]
            if past["fresh"]>=3 and past["score"]<10:weak.add(k)
        if group is not None:
            step["familyScore"]=group
            if group<10 and not past and bucket not in ("previous","seed","finglish"):
                bucket="defer"
        if (step["lang"],norm(step["term"])) in cold_terms and not past:
            step["coldTerm"]=True
        repeat=horizons.repetition(step,exact)
        if repeat is not None:
            step["repeat"]=repeat
            if repeat>=70 and not (past and past["direct"]):step["coldTerm"]=True
        if past and past["fresh"]>=3 and past.get("early",0)*5>=4*past["fresh"]:
            weak.add(k)
        if k in weak:bucket="low"
        pools[(step["lang"],bucket)].append(step)
    # Subsequent stages exploit a productive branch and diversify a fruitless one.
    productive=bool(parent and any(x.get("autoGroup") in ("direct","reference","practice")
                                   and x["id"] in parent["new"] for x in parent["outcomes"]))
    order=(["previous","peer","own","finglish","archive","related","synonym","seed"] if productive else
           ["related","finglish","archive","previous","synonym","peer","own","seed"] if parent else
           ["peer","finglish","archive","own","related","synonym","seed","previous"])
    # Keep one place for an untried family, including after several unproductive stages.
    order.insert(1 if productive else 0,"successful")
    order.extend(["pattern","channel","rising","focused","defer"])
    scout_policy.annotate(all_steps,memory)
    for group in pools.values():
        group.sort(key=lambda x:-x["preference"])
    languages=sorted(q,key=lambda k:k!=ctx["lang"])
    available=[]
    def take(lang,bucket):
        group=pools[lang,bucket]
        if group:available.append(group.pop(0))
    if len(q)>1:
        for lang in languages:
            for bucket in ["previous","peer","own","related","seed"]:
                if pools[lang,bucket]:
                    take(lang,bucket)
                    break
    while any(pools[lang,bucket] for lang in languages for bucket in order):
        for bucket in order:
            for lang in languages:take(lang,bucket)
    for lang in languages:
        for item in pools[lang,"low"]:
            item["low"]=True
            available.append(item)
    eligible=[x for x in available if not x.get("low")]
    # Reserve coverage for both languages before applying family feedback.
    offset=min(len(q),len(eligible)) if len(q)>1 else 0
    eligible[offset:]=sorted(eligible[offset:],key=lambda x:(
        0 if productive and x["source"]=="previous" else 1,
        x.get("coldTerm",False),-x["preference"]))
    # Preserve a traditional three-query plan. Larger runs reserve distinct routes.
    lost=any(g["fresh"]>=3 and g.get("early",0)*5>=4*g["fresh"] for g in exact.values())
    future=min(cap,max(0,CHAIN-spent))
    diverse=future>=4
    if diverse:
        def priority(x):
            if x.get("coldTerm"):return 6
            if x["source"]=="previous" and productive:return 0
            if x["source"]=="focused" and lost:return 3
            return {"channel":1,"rising":2,"pattern":4,"successful":5}.get(x["source"],6)
        eligible[offset:]=sorted(eligible[offset:],key=priority)
    draft,overlap=scout_policy.shortlist(eligible,memory,future,offset)
    recommended=draft[:budget]
    positions={v:i for i,v in enumerate(recommended)}
    available.sort(key=lambda x:positions.get(x["id"],len(recommended)))
    info=dict(phase=phase,spent=spent,remaining=CHAIN-spent,limit=LIMIT,used=len(rows),cap=cap,budget=budget,
              parent=parent["run"] if parent else None,chain=parent["chain"] if parent else None,
              strategy=("deepen" if productive else "broaden") if parent else "start",queries=q,
              total=len(all_steps),skipped=skipped,learned=learned[:24],steps=available,selected=recommended)
    info["availability"]=discovery_health.schedule(rows,LIMIT)
    info["forecast"]=dict(ids=draft,runs=memory["runs"],overlap=overlap or scout_policy.history_overlap(logs,memory),
                          adapted=sum(bool(x["learning"]) for x in available),horizon=30,
                          gaps=list(dict.fromkeys(x.get("topic") or x["term"] for x in eligible
                                                if x["untested"] and x["source"] in ("pattern","peer","own","focused")))[:6])
    for src in sources:
        proof=s.get("explore",{}).get(src["id"],{}).get("proof",{})
        src["more"]=[v["id"] for v in proof.get("rows",[]) if v["id"] not in src["videos"]
                     and 0<=now-v["published"]<=peer_review.WINDOW and not v.get("promotion")
                     and safe_title(v.get("title","")) and peer_review.video_topic(ctx,v)=="match"][:5]
    info["sources"]=sources
    info["reserves"]=horizons.reserves(available,recommended)
    info["quality"]=dict(repeat=sum(x.get("repeat",0)>=70 for x in available),strict=set(q)=={"fa"},history=len(exact),
                         demoted=sum(x.get("low",False) or x.get("coldTerm",False) or x.get("familyScore",15)<10 for x in available))
    info["planId"]=revisions.fingerprint([p["channel_id"],info])[:24]
    return info


def validate(preview,d):
    ids=d.get("step")
    if (preview["planId"]!=d.get("plan_id") or not isinstance(ids,list) or
        not 1<=len(ids)<=preview["budget"] or any(not isinstance(i,str) for i in ids) or
        len(set(ids))!=len(ids)):
        raise ValueError("برنامه تغییر کرده یا انتخاب نامعتبر است. / Refresh the preview and select within budget.")
    by_id={x["id"]:x for x in preview["steps"]}
    if not all(i in by_id for i in ids):raise ValueError("عبارت نامعتبر / Invalid search step")
    return [dict(by_id[i]) for i in ids]


def attach(job,steps,preview,found,excluded):
    for step in steps:
        ids={c["id"] for c in found["candidates"] if step["id"] in c.get("routes",{})}
        ids.update(cid for cid,routes in found["seen_routes"].items() if step["id"] in routes)
        cuts={cid for cid,info in found.get("cut",{}).items() if step["id"] in info["routes"]}
        step.update(found=len(ids)+len(cuts),unseen=len(ids-excluded)+len(cuts),early=len(cuts))
    if "cut" in found:
        job["rejected"]=[dict(id=cid,name=x.get("name") or cid,reason=x["reason"],steps=list(x["routes"]),
                              source=x.get("source"),sample=x.get("sample")) for cid,x in found["cut"].items()]
        job["network"]=found.get("network")
    job.update(steps=steps,calls=len(steps),phase=preview["phase"],chain=preview["chain"] or job["run"],
               parent=preview["parent"],spent=preview["spent"]+len(steps),strategy=preview["strategy"])


def annotate(s,job,reviewed):
    if not job.get("steps"):return
    fresh=set(job["new"])
    for x in job["outcomes"]:
        if x["id"] in reviewed:
            item=s["explore"][x["id"]]
            proof=item["proof"]
            verified={v["id"]:v for v in proof.get("rows",[])+proof.get("highlights",[])}
            if item["candidate"].get("linked"):x["linked"]=item["candidate"]["linked"]
            x["routes"]=[dict(step=k, video=vid if vid in verified else None,
                               title=verified[vid]["title"] if vid in verified else None)
                         for k,vid in item["candidate"].get("routes",{}).items() if k!="network"]
    for step in job["steps"]:
        matches=[x for x in job["outcomes"] if any(r["step"]==step["id"] for r in x.get("routes",[]))]
        step.update(reviewed=len(matches),direct=sum(x["id"] in fresh and x.get("autoGroup")=="direct" for x in matches))
