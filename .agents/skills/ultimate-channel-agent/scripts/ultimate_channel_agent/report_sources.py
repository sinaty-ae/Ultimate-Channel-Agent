"""Cross-check only saved Studio and API windows with matching dates and channel IDs."""
from collections import defaultdict
from decimal import Decimal
import math
from . import catalog,metrics

TOTALS=("views","hours","gained","lost","net","likes","comments","shares","impressions","ctr")
VIDEO=TOTALS+("avg_pct",)


def number(item,k):
    value=item.get(k)
    if type(value) not in (int,float) or not -1e15<=value<=1e15 or not math.isfinite(value):return None
    if value<0 and k!="net":return None
    if k not in ("hours","ctr","avg_pct") and value!=int(value):return None
    return value


def difference(a,b):
    if a is None or b is None:return None
    if type(a) is type(b) is int:return a-b
    return float(Decimal(str(a))-Decimal(str(b)))


def pair(a,b,k):
    x,y=number(a,k),number(b,k)
    return dict(api=x,studio=y,delta=difference(x,y))


def index(rows):
    groups=defaultdict(list)
    unkeyed=0
    for v in rows:
        key=v.get("id") if isinstance(v,dict) else None
        if not isinstance(key,str) or not catalog.VID.fullmatch(key):
            unkeyed+=1
        else:groups[key].append(v)
    unique={k:v[0] for k,v in groups.items() if len(v)==1}
    return unique,dict(total=len(rows),unkeyed=unkeyed,duplicate=sum(len(x) for x in groups.values() if len(x)>1),
                       unique=len(unique))


def compare(api,studio):
    a,one=index(api["items"])
    b,two=index(studio["items"])
    keys=a.keys()&b.keys()
    stats={}
    for k in VIDEO:
        pairs=[pair(a[vid],b[vid],k) for vid in keys]
        known=[x for x in pairs if x["delta"] is not None]
        stats[k]=dict(comparable=len(known),changed=sum(x["delta"]!=0 for x in known),
                      missing=len(keys)-len(known))
        if k not in ("ctr","avg_pct") and known:
            for name in ("api","studio","delta"):
                stats[k][name]=round(math.fsum(x[name] for x in known),8)
    rows=[]
    for vid in sorted(a.keys()|b.keys()):
        x,y=a.get(vid,{}),b.get(vid,{})
        title=x.get("title") or y.get("title")
        rows.append(dict(id=vid,title=title if isinstance(title,str) else vid,
                    present="both" if vid in keys else "api" if vid in a else "studio",
                    metrics={k:pair(x,y,k) for k in VIDEO}))
    totals={k:pair(api.get("channel_stats") or {},studio.get("channel_stats") or {},k) for k in TOTALS}
    return dict(start=api["start"],end=api["end"],channel=totals,stats=stats,
                api=one,studio=two,shared=len(keys),videos=rows)


def review(p,d):
    cid=p.get("channel_id")
    if not cid or p["slug"]=="demo" or d.get("channel_id")!=cid or d.get("online"):
        raise ValueError("کانال را بررسی کن. / Check current channel.")
    by_date=defaultdict(lambda:defaultdict(list))
    for w in metrics.history(p):
        if w.get("channel_id")!=cid or w.get("source") not in ("api","studio"):continue
        if not isinstance(w.get("items"),list) or not isinstance(w.get("channel_stats") or {},dict):continue
        try:a,b=metrics.period(w["start"],w["end"])
        except (ValueError,TypeError,KeyError):continue
        by_date[(str(a),str(b))][w["source"]].append(w)
    choices=[]
    pairs={}
    ambiguous=0
    for (start,end),sources in sorted(by_date.items(),key=lambda x:x[0][::-1],reverse=True):
        if not all(sources.get(s) for s in ("api","studio")):continue
        if any(len(group)!=1 for group in sources.values()):
            ambiguous+=1
            continue
        key=start+"_"+end
        choices.append(dict(key=key,start=start,end=end))
        pairs[key]=(sources["api"][0],sources["studio"][0])
    selected=d.get("period","")
    window=d.get("window","")
    if selected and selected not in pairs:raise ValueError("این بازه در هر دو منبع نیست. / No exact window pair.")
    if not selected:
        selected=next((k for k,ws in pairs.items() if window in (k,*(metrics.window_key(v) for v in ws))),"")
    if not selected and not d.get("strict") and choices:selected=choices[0]["key"]
    return dict(choices=choices,ambiguous=ambiguous,key=selected,
                comparison=compare(*pairs[selected]) if selected else None)
