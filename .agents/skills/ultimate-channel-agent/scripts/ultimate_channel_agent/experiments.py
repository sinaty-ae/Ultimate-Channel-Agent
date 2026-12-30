"""Manual Studio observations and local two-arm experiments. No extra OAuth scopes."""
import math
from datetime import date
from uuid import uuid4
from . import channel_lab, metrics


def label(value,n=120):
    if not isinstance(value,str) or not value.strip() or len(value)>n:
        raise ValueError("نام یا مقدار معتبر وارد کن. / Enter a valid label.")
    return value.strip()


def interval(successes,n):
    if not n:return None
    if not 0<=successes<=n:raise ValueError("Invalid trial counts")
    p=successes/n
    z=1.959964
    center=(p+z*z/(2*n))/(1+z*z/n)
    margin=z*math.sqrt(p*(1-p)/n+z*z/(4*n*n))/(1+z*z/n)
    return [max(0.,center-margin),min(1.,center+margin)]


def compare(d):
    arms=[]
    for arm in ("a","b"):
        views=channel_lab.number(d.get(arm+"n"),integer=True)
        clicks=channel_lab.number(d.get(arm+"k"),integer=True)
        if not views or clicks is None or clicks>views:raise ValueError("تعداد کلیک و نمایش را بررسی کن. / Check clicks and impressions.")
        bounds=interval(clicks,views)
        arms.append(dict(name=label(d.get(arm),200),views=views,clicks=clicks,ctr=round(100*clicks/views,3),
                         interval=[round(x*100,3) for x in bounds]))
    a,b=arms
    if a["name"]==b["name"]:raise ValueError("دو نسخه باید متفاوت باشند. / Variants must differ.")
    result="uncertain"
    if d.get("randomized") is True:
        if a["interval"][0]>b["interval"][1]:result="a"
        if b["interval"][0]>a["interval"][1]:result="b"
    else:result="observed"
    return dict(arms=arms,delta=round(b["ctr"]-a["ctr"],3),result=result)


def observation(d):
    values={}
    for name in ("returning","new","plays","adPlays","publicHours","publicShorts","subs","targetHours","targetShorts","targetSubs","revenue","adCost"):
        value=channel_lab.number(d.get(name),integer=name not in ("revenue","adCost","publicHours","targetHours"),cap=10**12)
        if value is not None:values[name]=value
    if not values:raise ValueError("یک مقدار از استودیو وارد کن. / Enter at least one Studio observation.")
    if "revenue" in values or "adCost" in values:
        values["currency"]=label(d.get("currency"),8).upper()
    values["rpm"]=channel_lab.ratio(values.get("revenue"),values.get("plays"),1000)
    values["playbackCpm"]=channel_lab.ratio(values.get("adCost"),values.get("adPlays"),1000)
    values["progress"]={}
    for current,goal in (("publicHours","targetHours"),("publicShorts","targetShorts"),("subs","targetSubs")):
        if current in values and values.get(goal):
            values["progress"][current]=dict(percent=channel_lab.ratio(values[current],values[goal],100),
                                             remaining=max(0,values[goal]-values[current]))
    return values


def record(p,d,rec):
    op=d.get("op")
    if op=="trial":
        kind=d.get("kind")
        if kind not in ("title","cover"):raise ValueError("Invalid experiment type")
        if len(rec["trials"])>=500:raise ValueError("Maximum saved tests reached")
        start,end=metrics.period(d.get("start",""),d.get("end",""))
        rec["trials"].append(dict(id=uuid4().hex,kind=kind,title=label(d.get("title"),240),start=str(start),end=str(end),
                                  randomized=d.get("randomized") is True,**compare(d)))
    elif op=="studio":
        w,_=channel_lab.windows(p,label(d.get("window"),80))
        key=metrics.window_key(w)
        values=observation(d)
        if key in rec["studio"] and d.get("replace") is not True:
            raise ValueError("این بازه قبلاً ثبت شده. / Already recorded. Confirm replacement.")
        rec["studio"][key]=dict(source="manual",observed=date.fromisoformat(d["observed"]).isoformat(),**values)
    else:
        raise ValueError("Unknown record operation")
