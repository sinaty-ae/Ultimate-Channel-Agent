"""Read-only Google session lifecycle. The web client never receives credentials."""
from datetime import datetime,timezone
import time
from . import base, google, vault

INTERVALS=(0,60,360,1440)
def now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")

def state_path(p):
    return base.profile_dir(p["slug"])/"youtube-state.json"

def read_state(p):
    s=base.read(state_path(p),{})
    if s.get("channel_id")!=p["channel_id"]:return {}
    return s

def update(p,**fields):
    base.save(state_path(p),{**read_state(p),"channel_id":p["channel_id"],**fields})

def observations(p,own=None,*,include_worker=True,clock=None):
    """Newest complete reading from each local source, with an explicit source label."""
    from . import receipt_review
    limit=time.time() if clock is None else clock
    stored=read_state(p).get("current")
    if own is None:
        try:
            state=base.read(base.profile_dir(p["slug"])/"rivals.json",{})
            own=state.get("own") if isinstance(state,dict) and state.get("channel_id")==p["channel_id"] else None
        except (ValueError,OSError,RuntimeError):
            own=None
    options=[]
    def add(at,row,source,subkey="subscribers"):
        if type(at) not in (int,float) or not 0<at<=limit or at>=253402300800:return
        if not all(receipt_review.count(row.get(k)) for k in ("views","videos")):return
        subs=row.get(subkey)
        if subs is not None and not receipt_review.count(subs):return
        stamp=datetime.fromtimestamp(at,timezone.utc).isoformat(timespec="seconds")
        options.append((at,dict(at=stamp,subscribers=subs,views=row["views"],videos=row["videos"],source=source)))
    if isinstance(stored,dict):
        try:
            when=datetime.fromisoformat(stored["at"].replace("Z","+00:00"))
            if when.tzinfo:add(when.timestamp(),stored,"analytics")
        except (ValueError,TypeError,KeyError,AttributeError,OverflowError,OSError):pass
    if isinstance(own,dict) and own.get("id")==p["channel_id"] and not own.get("error"):
        add(own.get("at"),own,"monitor","subs")
    if include_worker and p.get("channel_id"):
        from . import growth_log
        rows,_=receipt_review.project(p,growth_log.path(p),int(limit))
        for r in reversed(rows):
            if ("releases" not in r["stages"] or "releases" in r["errors"]
                    or "points" not in r or r.get("current",{}).get("at")!=r["at"]):continue
            add(r["at"],r["current"],"worker")
            break
    return [v for _,v in sorted(options,key=lambda pair:pair[0],reverse=True)]


def latest(p,own=None,*,include_worker=True):
    """Never combine fields from different times, or prefer a higher count."""
    rows=observations(p,own,include_worker=include_worker)
    return rows[0] if rows else None


def status(p):
    s=read_state(p)
    linked=vault.path(p).is_file()
    rows=observations(p)
    return dict(configured=vault.path().is_file(),linked=linked,connected=linked and not s.get("expired"),
                interval=s.get("interval",0) if linked else 0,last=s.get("last"),attempt=s.get("attempt"),
                error=s.get("error"),detail=s.get("detail") if s.get("error")=="refresh" else None,
                current=rows[0] if rows else None,observations=rows,days=s.get("days",28),
                title=s.get("title",""),window=s.get("window",""),next=s.get("next"))

def _selected(token):
    ch=google.request(google.DATA+"channels",dict(mine="true",part="id,snippet,statistics,contentDetails",maxResults=50),token)
    items=ch.get("items",[])
    if len(items)!=1:
        raise google.AccessExpired("یک کانال یوتیوب را انتخاب کن. / Select one YouTube channel.")
    return items[0]

def _verify(p,token):
    channel=_selected(token)
    if channel["id"]!=p["channel_id"]:
        raise google.AccessExpired("کانال انتخابی با شناسهٔ پروفایل فرق دارد. / Select the matching YouTube channel.")
    return channel

def check_profile(p):
    if p["slug"]=="demo" or not p["channel_id"]:
        raise ValueError("شناسهٔ UC کانال واقعی لازم است. / Set the real channel ID first.")

def _consent(config):
    client=vault.client_config(config) if config is not None else vault.unprotect()
    payload=google.check_token(google.consent(client,True),require_scope=True)
    return client,payload

def connect(p,config=None):
    check_profile(p)
    client,payload=_consent(config)
    ch=_verify(p,payload["access_token"])
    return _remember(p,client,payload,ch)

def connect_new(slug,fields,config=None):
    """Only a brand new profile may derive its channel ID from read-only consent."""
    client,payload=_consent(config)
    ch=_selected(payload["access_token"])
    cid=ch.get("id")
    if not cid or any(p["channel_id"]==cid for p in base.profiles()):
        raise ValueError("کانال تازه‌ای انتخاب کن یا از پنل، کانال موجود را باز کن. / Select a new channel or open the existing one in the panel.")
    name=ch.get("snippet",{}).get("title") or fields["name"]
    p=base.set_profile(slug,dict(fields,channel_id=cid,name=name),True)
    _remember(p,client,payload,ch)
    return p

def _remember(p,client,payload,ch):
    credential=dict(client=client,refresh=payload["refresh_token"])
    vault.protect(credential,p)
    if vault.unprotect(p)!=credential: raise ValueError("Windows credential storage failed")
    update(p,expired=False,error=None,title=ch.get("snippet",{}).get("title",""),interval=0,next=None)
    return status(p)

def session(p):
    check_profile(p)
    if not status(p)["connected"]:raise ValueError("ابتدا اتصال یوتیوب را برقرار کن. / Connect YouTube first.")
    credential=vault.unprotect(p)
    try:
        token=google.check_token(google.request(google.TOKEN,
            dict(**credential["client"],refresh_token=credential["refresh"],grant_type="refresh_token")))
        ch=_verify(p,token["access_token"])
        if token.get("refresh_token") and token["refresh_token"]!=credential["refresh"]:
            vault.protect(dict(credential,refresh=token["refresh_token"]),p)
        return token["access_token"],ch
    except google.AccessExpired:
        update(p,interval=0,next=None,expired=True,error="reconnect")
        raise

def disconnect(p):
    from . import pulse, rivals
    if pulse.path(p).exists():
        data=pulse.book(p)
        if data["runtime"].pop("session",None):
            data["runtime"]["stopped"]=int(time.time())
            pulse.save(p,data)
    rivals.stop(p)
    from . import evidence
    if evidence.location(p).exists():
        data=evidence.book(p)
        data["tracking"]={}
        evidence.save(p,data)
    # Local-only disconnect. Project-wide Google revocation can affect other grants.
    update(p,interval=0,next=None,expired=False,error=None,title="")
    vault.path(p).unlink(missing_ok=True)
    return status(p)

def schedule(p,minutes,days):
    check_profile(p)
    if minutes not in INTERVALS or days not in (7,28,90):raise ValueError("Invalid schedule")
    if minutes and not status(p)["connected"]:raise ValueError("Connect first")
    update(p,interval=minutes,days=days,next=int(time.time())+minutes*60 if minutes else None)
    return status(p)
