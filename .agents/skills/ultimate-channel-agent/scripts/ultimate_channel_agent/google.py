"""Google desktop consent and allowlisted reads for the CLI and local dashboard."""
import base64
import hashlib
from contextvars import ContextVar
import json
import re
import secrets
import time
import webbrowser
from http.server import BaseHTTPRequestHandler,HTTPServer
from urllib.parse import parse_qs,urlsplit,urlencode
from urllib.request import build_opener,Request,HTTPRedirectHandler
from urllib.error import URLError,HTTPError
from .base import HOME,ROOT,read,save,profile_dir
from .metrics import period,archive,videos
from . import paging

SCOPES=" ".join("https://www.googleapis.com/auth/"+s for s in ["youtube.readonly","yt-analytics.readonly"])
ANALYTICS="https://youtubeanalytics.googleapis.com/v2/reports"
DATA="https://www.googleapis.com/youtube/v3/"
TOKEN="https://oauth2.googleapis.com/token"
LOGIN="https://accounts.google.com/o/oauth2/v2/auth"

monitor_counts=ContextVar("monitor_counts",default=None)


class Offline(ValueError):
    """A temporary transport outage. No request parameters are retained."""


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args): return None

class AccessExpired(ValueError):
    pass

class GoogleError(ValueError):
    """Report only fixed labels, never Google's response text or request URLs."""
    def __init__(self,status,stage,reason="",field=""):
        self.status=status
        self.stage=stage
        self.reason=reason
        self.field=field
        hint={400:"Check the report range and metrics",403:"Check API activation, read access and quota",
              429:"Quota reached, try later"}.get(status,"Try later")
        if reason=="publicKeyRequired":
            hint="کلید نظرات را در نمای مرکز تنظیم کن. / Configure the public comments key in Overview"
        self.diagnostic=" · ".join(x for x in (f"HTTP {status}",stage,reason,field) if x)
        super().__init__(f"Google {self.diagnostic}. {hint}.")

def api_error(status,endpoint,params,body):
    stage={TOKEN:"Google sign-in",DATA+"search":"search",DATA+"channels":"channel",DATA+"videos":"video details",
           DATA+"commentThreads":"comments",DATA+"comments":"comments",DATA+"playlistItems":"playlist"}.get(endpoint,"Analytics")
    if endpoint==ANALYTICS:
        stage={"day":"daily report","video,creatorContentType":"videos by type","video":"videos",
               "country":"countries","deviceType":"devices","insightTrafficSourceType":"traffic",
               "subscribedStatus":"audience","elapsedVideoTimeRatio":"retention"}.get(params.get("dimensions"),stage)
    errors=body.get("errors") if isinstance(body,dict) else None
    item=errors[0] if isinstance(errors,list) and errors and isinstance(errors[0],dict) else {}
    reason=item.get("reason")
    field=item.get("location")
    if endpoint in (DATA+"commentThreads",DATA+"comments") and isinstance(body,dict) and isinstance(body.get("details"),list):
        known={"API_KEY_INVALID":"keyInvalid","API_KEY_EXPIRED":"keyInvalid",
               "API_KEY_SERVICE_BLOCKED":"keyRestricted","API_KEY_HTTP_REFERRER_BLOCKED":"keyRestricted",
               "API_KEY_IP_ADDRESS_BLOCKED":"keyRestricted","SERVICE_DISABLED":"accessNotConfigured",
               "RATE_LIMIT_EXCEEDED":"rateLimitExceeded","QUOTA_EXCEEDED":"quotaExceeded"}
        for detail in body["details"]:
            code=detail.get("reason") if isinstance(detail,dict) else None
            if isinstance(code,str) and code in known:
                reason=known[code]
                break
    if reason not in ("invalidParameter","invalid","badRequest","invalidValue","unsupportedQuery",
                      "commentsDisabled","videoNotFound","commentThreadNotFound","processingFailure","keyInvalid",
                      "ipRefererBlocked","keyRestricted","apiKeyInvalid","dailyLimitExceeded","forbidden","quotaExceeded","insufficientPermissions","accessNotConfigured",
                      "rateLimitExceeded","invalidFilters","invalidMetrics","invalidDimensions"):
        reason=""
    if field not in ("sort","maxResults","dimensions","metrics","ids","id","filters","startDate","endDate"):
        field=""
    return GoogleError(status,stage,reason,field)

def request(endpoint,params,token=None):
    if endpoint not in (TOKEN,ANALYTICS,DATA+"search",DATA+"channels",DATA+"videos",DATA+"playlistItems",DATA+"commentThreads",DATA+"comments"):
        raise ValueError("Invalid API endpoint")
    public=endpoint in (DATA+"commentThreads",DATA+"comments")
    if public:
        from . import comment_access
        reply=endpoint==DATA+"comments"
        if reply:
            parent=params.get("parentId","")
            if not isinstance(parent,str) or not re.fullmatch(r"[a-zA-Z0-9_\-.]{1,256}",parent):
                raise ValueError("Invalid parent")
            query_fields=dict(parentId=parent,fields="nextPageToken,items(id,snippet(videoId,parentId,textDisplay))")
        else:
            if not re.fullmatch(r"[0-9a-zA-Z_-]{11}",params.get("videoId","")):
                raise ValueError("Invalid video ID")
            query_fields=dict(videoId=params["videoId"],order="time",
                fields="nextPageToken,items(snippet(videoId,totalReplyCount,topLevelComment(id,snippet(videoId,textDisplay))))")
        if "pageToken" in params:
            cursor=params["pageToken"]
            if not isinstance(cursor,str) or not 1<=len(cursor)<=4096:
                raise ValueError("Invalid page token")
            query_fields["pageToken"]=cursor
        # Public comments never use an OAuth bearer or request author details.
        key=comment_access.load()
        if not key:raise GoogleError(0,"comments","publicKeyRequired")
        endpoint="https://youtube.googleapis.com/youtube/v3/"+("comments" if reply else "commentThreads")
        params=dict(part="snippet",maxResults=100,textFormat="plainText",**query_fields)
    query=urlencode(params)
    req=Request(endpoint,data=query.encode()) if endpoint==TOKEN else Request(endpoint+"?"+query)
    if public:req.add_header("X-Goog-Api-Key",key)
    elif token:req.add_header("Authorization","Bearer "+token)
    if endpoint!=TOKEN:
        from . import maintenance
        maintenance.reserve(endpoint==DATA+"search")
    counter=monitor_counts.get()
    if counter is not None and endpoint!=TOKEN:
        counter["analytics" if endpoint==ANALYTICS else "data"]+=1
    try:
        with build_opener(NoRedirect).open(req,timeout=30) as resp:
            return json.load(resp)
    except HTTPError as e:
        try:
            code=json.loads(e.read(8192)).get("error")
        except (ValueError,AttributeError,OSError):
            code=None
        if public:
            raise api_error(e.code,DATA+"commentThreads",params,code) from None
        if e.code==401 or (endpoint==TOKEN and code=="invalid_grant"):
            raise AccessExpired("مجوز گوگل معتبر نیست. دوباره وصل شو. / Reconnect Google.") from None
        raise api_error(e.code,endpoint,params,code) from None
    except (TimeoutError,URLError,OSError):
        raise Offline("Could not reach Google. Local mode remains available.") from None

def authorize(path):
    if path.resolve().is_relative_to(ROOT):
        raise ValueError("Keep the Desktop client JSON outside the project")
    from .vault import client_config
    return consent(client_config(read(path,{})))["access_token"]

def check_token(payload,require_scope=False):
    if (not isinstance(payload,dict) or not payload.get("access_token") or (require_scope and not payload.get("scope"))
        or not isinstance(payload.get("scope",SCOPES),str)
        or set(payload.get("scope",SCOPES).split())!=set(SCOPES.split())):
        raise AccessExpired("فقط هر دو مجوز خواندن را تأیید کن. / Both read-only scopes required, no extra scopes.")
    return payload

UPLOAD_SCOPES=" ".join("https://www.googleapis.com/auth/"+s for s in ("youtube.readonly","youtube.upload"))

def consent(client,persistent=False,*,upload=False):
    if upload and persistent:
        raise ValueError("Upload requires one-time consent")
    verifier=secrets.token_urlsafe(64)
    challenge=base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip("=")
    state=secrets.token_urlsafe(32)
    result={}
    class Callback(BaseHTTPRequestHandler):
        timeout=5
        def log_message(self,*a): pass
        def do_GET(self):
            url=urlsplit(self.path)
            q=parse_qs(url.query)
            if (self.headers.get("Host")!="127.0.0.1:"+str(self.server.server_port)
                or url.path!="/" or q.get("state")!=[state]):
                self.send_error(400); return
            result["code"]=q.get("code",[""])[0]
            self.send_response(200)
            self.send_header("Content-Type","text/plain")
            self.send_header("Cache-Control","no-store")
            self.send_header("Referrer-Policy","no-referrer")
            self.send_header("Content-Security-Policy","default-src 'none'")
            self.end_headers()
            self.wfile.write(b"Return to Ultimate Channel Agent. You can close this tab.")
    with HTTPServer(("127.0.0.1",0),Callback) as server:
        server.timeout=1
        redirect=f"http://127.0.0.1:{server.server_port}/"
        common=dict(client_id=client["client_id"],redirect_uri=redirect)
        params=dict(**common,scope=SCOPES,response_type="code",access_type="online",prompt="select_account",
                    code_challenge_method="S256",code_challenge=challenge,state=state)
        if upload:
            params.update(scope=UPLOAD_SCOPES,prompt="select_account consent",include_granted_scopes="false")
        if persistent:
            params.update(access_type="offline",prompt="select_account consent",include_granted_scopes="false")
        if not webbrowser.open(LOGIN+"?"+urlencode(params)): raise ValueError("Browser unavailable")
        end=time.monotonic()+360
        while not result and time.monotonic()<end: server.handle_request()
    if not result.get("code"): raise ValueError("Authorization cancelled or expired")
    payload=request(TOKEN,dict(**common,grant_type="authorization_code",code=result["code"],
                      client_secret=client.get("client_secret",""),code_verifier=verifier))
    if upload:
        if (not isinstance(payload,dict) or not payload.get("access_token")
                or set(str(payload.get("scope","")).split())!=set(UPLOAD_SCOPES.split())):
            raise AccessExpired("مجوز یک‌بارۀ آپلود تأیید نشد. / Missing one-time upload permission.")
        return {"access_token":payload["access_token"]}
    if persistent and not payload.get("refresh_token"):
        raise ValueError("No renewable permission. Reconnect and confirm both scopes.")
    return check_token(payload,require_scope=True)

def records(result):
    fields=[h["name"] for h in result["columnHeaders"]]
    return [dict(zip(fields,r,strict=True)) for r in result.get("rows",[])]

def sync(p,client,start,end,replace=False,retention_id="",peer="",comments_id="",transport=request,auth=authorize):
    period(start,end)
    if any(v and not re.fullmatch(r"[a-zA-Z0-9_-]{11}",v) for v in (retention_id,comments_id)):
        raise ValueError("Invalid video ID")
    if not p["channel_id"]: raise ValueError("Set the exact UC channel ID before connecting.")
    token=auth(client)
    def get(api,**params): return transport(api,params,token)
    mine=get(DATA+"channels",mine="true",part="id")["items"]
    if {x["id"] for x in mine}!={p["channel_id"]}: raise ValueError("Wrong YouTube channel. Nothing imported.")
    params=dict(ids="channel==MINE",startDate=start,endDate=end)
    private=profile_dir(p["slug"])/"imports"
    if peer:
        info=get(DATA+"channels",part="contentDetails,snippet",**({"forHandle":peer} if peer.startswith("@") else {"id":peer}))["items"]
        if not info: raise ValueError("Channel not found")
        listing=get(DATA+"playlistItems",part="contentDetails",maxResults=50,
                    playlistId=info[0]["contentDetails"]["relatedPlaylists"]["uploads"])
        ids=[i["contentDetails"]["videoId"] for i in listing["items"]]
        if not ids: raise ValueError("No visible videos")
        vs=get(DATA+"videos",part="snippet,statistics,status,contentDetails",id=",".join(ids))["items"]
        rows=[dict(channel=info[0]["snippet"]["title"],id=i["id"],title=i["snippet"]["title"],
                   published=i["snippet"]["publishedAt"],duration_iso=i["contentDetails"]["duration"],
                   views=i["statistics"]["viewCount"],format="unknown",url="https://youtu.be/"+i["id"])
              for i in vs if i["status"]["privacyStatus"]=="public" and "viewCount" in i["statistics"]]
        if not rows: raise ValueError("No public rows")
        dest=private/("peer-"+info[0]["id"]+".json")
    elif comments_id:
        res=get(DATA+"commentThreads",part="snippet",videoId=comments_id,textFormat="plainText",maxResults=100)
        txt="\n".join(x["snippet"]["topLevelComment"]["snippet"]["textDisplay"].replace("\n"," ") for x in res["items"])
        rows=txt.splitlines()
        dest=private/"comments.txt"
        rows_to_save=txt
    elif retention_id:
        rows=records(get(ANALYTICS,**params,dimensions="elapsedVideoTimeRatio",metrics="audienceWatchRatio",
                         filters="video=="+retention_id))
        if not rows: raise ValueError("Retention data unavailable")
        dest=private/f"retention-{retention_id}-{start}-{end}.json"
    else:
        vals=paging.video_rows(lambda **options: records(get(ANALYTICS,**params,
            metrics="views,subscribersGained,subscribersLost,estimatedMinutesWatched,averageViewPercentage",
            dimensions="video,creatorContentType",**options)))
        ids=list(dict.fromkeys(r["video"] for r in vals))
        if not ids: raise ValueError("No Analytics rows")
        meta={}
        for i in range(0,len(ids),50):
            for v in get(DATA+"videos",part="snippet",id=",".join(ids[i:i+50]))["items"]:
                meta[v["id"]]=v["snippet"]
        for r in vals:
            m=meta.get(r["video"],{})
            r.update(title=m.get("title",r["video"]),published=m.get("publishedAt",""))
        archive(p,videos(json.dumps(vals)),start,end,"api",replace,paged=True)
        return dict(imported=len(vals),start=start,end=end)
    if not dest.resolve().is_relative_to(private.resolve()): raise ValueError("Invalid export location")
    if dest.exists() and not replace: raise ValueError("File exists. Use --replace to overwrite it.")
    save(dest,rows_to_save if comments_id and not peer else rows)
    return dict(imported=len(rows),path=str(dest))
