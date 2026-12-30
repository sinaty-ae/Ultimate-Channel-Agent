"""Local title index, using channel + video ID. Does not combine reporting metrics."""
import re
from . import base

VID=re.compile(r"[0-9A-Za-z_-]{11}")

def path(p):
    return base.profile_dir(p["slug"])/"catalog.json"

def owned(p):
    data=base.read(path(p),{})
    if data.get("channel_id")!=p["channel_id"]:return {}
    return data

def build(p,records,state=None):
    if state is None:
        state=base.read(base.profile_dir(p["slug"])/"rivals.json",{})
    if state.get("channel_id")!=p["channel_id"] or not p["channel_id"]:state={}
    saved=owned(p)
    index={}
    def add(vid,title,fmt="unknown",published="",source="reports"):
        if not title or title==vid:return
        ident=vid or "title:"+base.key(title)
        row=index.setdefault(ident,dict(id=vid,title=title,format=fmt,published=published,aliases=[],sources=[]))
        if source not in row["sources"]:row["sources"].append(source)
        if title not in row["aliases"]:row["aliases"].append(title)
        if fmt!="unknown" and row["format"]=="unknown":row["format"]=fmt
        if published and (not row["published"] or base.local_time(published,p["zone"]) and
                          not base.local_time(row["published"],p["zone"])):
            row["published"]=published
    sources=[(saved.get("at",0),"youtube",saved.get("items",{})),
             (state.get("scanned",0),"monitor",state.get("uploads",{}))]
    for _,src,items in sorted(sources,key=lambda x:x[0] or 0, reverse=True):
        for vid,x in items.items():
            if not VID.fullmatch(vid):continue
            if isinstance(x,str):add(vid,x,published=state.get("upload_times",{}).get(vid,""),source=src)
            else:add(vid,x["title"],published=x.get("published",""),source=src)
            if vid in index:
                for alias in (state if src=="monitor" else saved).get("aliases",{}).get(vid,[]):
                    add(vid,alias,source=src)
    for rec in records:
        if rec.get("channel_id") and rec["channel_id"]!=p["channel_id"]:continue
        for v in rec["items"]:
            if v.get("format")=="post":continue
            add(v["id"],v["title"],v["format"],v.get("published",""),rec["source"])
    return dict(items=list(index.values()),at=saved.get("at"),public=saved.get("public"),
                count=len(index),checked=saved.get("checked"))

def enrich(p,items,records):
    """Match exact IDs only. Only calendar metadata and first-day counts can cross windows."""
    by_id={x["id"]:x for x in build(p,records)["items"] if VID.fullmatch(x["id"])}
    counts={}
    for rec in records:
        if rec.get("channel_id")!=p["channel_id"] or not p["channel_id"]:continue
        for v in rec["items"]:
            if v["id"] in by_id and v.get("first24") is not None:
                counts.setdefault(v["id"],v["first24"])
    out=[]
    for item in items:
        v=dict(item)
        row=by_id.get(v["id"]) if p["channel_id"] else None
        if row and v["format"]!="post":
            if not base.local_time(v.get("published"),p["zone"]) and base.local_time(row["published"],p["zone"]):
                v.update(published=row["published"],time_joined=True)
            if v.get("first24") is None and v["id"] in counts:
                v.update(first24=counts[v["id"]],first24_joined=True)
        out.append(v)
    return out

def refresh(p):
    """Explicit, paginated public upload read. Keep prior titles if an upload disappears."""
    import time
    from . import connection,google,rivals
    connection.check_profile(p)
    token,_=connection.session(p)
    def get(endpoint,**q):
        return google.request(google.DATA+endpoint,q,token)
    cid=p["channel_id"]
    result=get("channels",part="contentDetails",id=cid).get("items",[])
    if len(result)!=1 or result[0]["id"]!=cid:raise ValueError("Check channel ID")
    playlist=result[0]["contentDetails"]["relatedPlaylists"]["uploads"]
    cursor=None
    seen=set()
    fresh={}
    while True:
        params=dict(part="contentDetails",playlistId=playlist,maxResults=50)
        if cursor:params["pageToken"]=cursor
        page=get("playlistItems",**params)
        ids={v.get("contentDetails",{}).get("videoId","") for v in page.get("items",[])}
        ids=sorted(x for x in ids if VID.fullmatch(x))
        if ids:
            for v in get("videos",part="snippet,status",id=",".join(ids)).get("items",[]):
                sn=v.get("snippet",{})
                if (v["id"] in ids and sn.get("channelId")==cid and rivals.title(v)
                        and v.get("status",{}).get("privacyStatus")=="public"
                        and sn.get("liveBroadcastContent")!="upcoming"):
                    fresh[v["id"]]=dict(title=rivals.title(v),published=sn.get("publishedAt",""))
        cursor=page.get("nextPageToken")
        if not cursor:break
        if cursor in seen:raise ValueError("Repeated upload page")
        seen.add(cursor)
    old=owned(p)
    rows=old.get("items",{})
    if not fresh and rows:raise ValueError("Empty response. Saved catalog retained.")
    aliases=old.get("aliases",{})
    remember_titles(aliases,{vid:x["title"] for vid,x in rows.items()},{vid:x["title"] for vid,x in fresh.items()})
    rows.update(fresh)
    base.save(path(p),dict(channel_id=cid,items=rows,aliases=aliases,public=sorted(fresh),checked=len(fresh),at=int(time.time())))
    return dict(checked=len(fresh))

def remember_titles(aliases,previous,current):
    for vid,title in current.items():
        before=previous.get(vid)
        if before and before!=title and before not in aliases.get(vid,[]):
            aliases.setdefault(vid,[]).append(before)
