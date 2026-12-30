"""Local read of the English, unfiltered Studio Content CSV export. No credentials."""
import json
import re
from datetime import date,timedelta
from zipfile import ZipFile, BadZipFile
from .base import key,number,rows,pick,profile_dir,save
from .metrics import kind,videos,summary,history

def sheet(archive, name):
    entries=[i for i in archive.infolist() if i.filename==name]
    if len(entries)!=1 or entries[0].file_size>10_000_000:
        raise ValueError(f"Missing, duplicate or oversized Studio file: {name}")
    return rows(archive.read(entries[0]).decode("utf-8-sig"))

def parse_content(path,profile,labels):
    if not isinstance(labels,dict) or any(kind(v)=="unknown" for v in labels.values()):
        raise ValueError("Expected a mapping of content IDs to short, long, post or live")
    if not profile["channel_id"]:
        raise ValueError("Verify the channel ID in Studio and set it in the local profile first.")
    # Studio does not always put a UC ID in the CSV. Check filename + any embedded ID.
    try:
        with ZipFile(path) as archive:
            series=sheet(archive,"Totals.csv")
            table=sheet(archive,"Table data.csv")
    except (BadZipFile,RuntimeError,NotImplementedError) as e:
        raise ValueError("Unreadable Studio ZIP") from e
    dates=sorted(date.fromisoformat(d["date"]) for d in series)
    if any(b-a!=timedelta(days=1) for a,b in zip(dates,dates[1:])):
        raise ValueError("Expected continuous, unique Studio dates")
    start,end=dates[0],dates[-1]
    expected=rf"Content {start}_(?:{end}|{end+timedelta(days=1)}) {re.escape(profile['name'])}(?: \(\d+\))?\.zip"
    if not re.fullmatch(expected,path.name):
        raise ValueError("Check channel name and dates in the original Content export filename")
    if any(pick(r,"channel id",default=profile["channel_id"])!=profile["channel_id"] for r in table):
        raise ValueError("Wrong channel")
    totals=[r for r in table if r.get("content")=="Total"]
    if len(totals)!=1: raise ValueError("Expected one Studio Total row")
    t=totals[0]
    def count(r,k):
        return number(r.get(key(k)),integer=True,negative=(k=="Subscribers"))
    stats=dict(views=count(t,"Views"),hours=number(t.get("watchtimehours")),gained=count(t,"Subscribers gained"),
               lost=count(t,"Subscribers lost"),net=count(t,"Subscribers"),per1k=None,
               impressions=number(pick(t,"thumbnail impressions","impressions"),integer=True),
               ctr=number(pick(t,"thumbnail click-through rate (%)","impressions click-through rate (%)")))
    if stats["views"] is None or stats["net"] is None:
        raise ValueError("Include Views and Subscribers in the Studio export")
    if stats["ctr"] is not None and stats["ctr"]>100: raise ValueError("Invalid CTR")
    if stats["gained"] is not None and stats["lost"] is not None and stats["gained"]-stats["lost"]!=stats["net"]:
        raise ValueError("Subscription totals disagree")
    by_id={}
    unmeasured=[]
    for r in table:
        vid=r["content"].strip()
        if vid=="Total": continue
        if not vid or vid in by_id: raise ValueError("Missing or repeated Studio content ID")
        r["format"]=labels.get(vid,pick(r,"Content type","type","format"))
        by_id[vid]=r
        if count(r,"Views") is None: unmeasured.append(r)
    items=videos(json.dumps([r for r in by_id.values() if count(r,"Views") is not None]),channel_id=profile["channel_id"])
    for item in items:
        r=by_id[item["id"]]
        item.update(lost=count(r,"Subscribers lost"),engaged=count(r,"Engaged views"),comments=count(r,"Comments added"),
                    likes=count(r,"Likes"),shares=count(r,"Shares"),stayed=number(r.get("stayedtowatch")),
                    duration=r.get("duration"),avd=r.get("averageviewduration"))
    measured=summary(items)
    if measured["views"]>stats["views"]: raise ValueError("Content rows exceed Studio total")
    return dict(start=str(start),end=str(end),source="studio",channel_id=profile["channel_id"],items=items,
                channel_stats=stats,attributed_net=measured["net"],unmeasured=unmeasured,
                missing_views=stats["views"]-measured["views"])

def import_content(p,path,labels,replace=False):
    known={}
    for window in history(p):
        if window.get("channel_id")==p["channel_id"] and window["source"]=="studio":
            for i in window["items"]:
                if i["format"]!="unknown": known.setdefault(i["id"],i["format"])
    if not isinstance(labels,dict): raise ValueError("Invalid or missing labels file")
    record=parse_content(path,p,{**known,**labels})
    from . import revisions
    dest=revisions.store(p,record,replace)
    return dict(path=str(dest),stats=record["channel_stats"],unmeasured=len(record["unmeasured"]),
                unknown=[i["id"] for i in record["items"] if i["format"]=="unknown"])
