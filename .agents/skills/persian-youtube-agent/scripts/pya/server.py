"""A same-origin, loopback-only desktop dashboard with no remote assets."""
import csv
import json
import os
import secrets
import threading
import webbrowser
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from .app import run
from .production import EditConflict
from . import base, sync_service, thumbnails, rivals, pulse, monitor, languages
import time

ASSETS=Path(__file__).with_name("assets")
MUTEX=threading.Lock()

def appearance():
    try:
        if base.read(base.HOME/"appearance.json", {}).get("theme") == "light":
            return "light"
    except (OSError, ValueError, AttributeError):
        pass
    return "dark"

class LocalServer(ThreadingHTTPServer):
    def handle_error(self,request,client_address):
        # Never log OAuth responses or local request bodies.
        pass

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*a): pass
    def reply(self,status,data,mime="application/json",cache="no-store"):
        raw=data if isinstance(data,bytes) else json.dumps(data,ensure_ascii=False,allow_nan=False).encode()
        self.send_response(status)
        self.send_header("Content-Type",mime if mime.startswith("image/") else mime+"; charset=utf-8")
        self.send_header("Content-Length",str(len(raw)))
        self.send_header("Cache-Control",cache)
        self.send_header("X-Content-Type-Options","nosniff")
        self.send_header("Referrer-Policy","no-referrer")
        self.send_header("Content-Security-Policy","default-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' blob:")
        self.end_headers()
        self.wfile.write(raw)
    def do_GET(self):
        if self.headers.get("Host")!=self.server.local: return self.reply(403,{})
        if self.path.startswith("/i18n/"):
            pack=languages.catalogue()[1].get(self.path)
            return self.reply(200,pack) if pack is not None else self.reply(404,{})
        if self.path.startswith(("/thumb/","/portrait/")):
            if self.headers.get("Sec-Fetch-Site") != "same-origin" or self.headers.get("Sec-Fetch-Dest") != "image":
                return self.reply(403,{})
            try:
                _, _, slug, vid = self.path.split("/")
                img = thumbnails.read(base.get_profile(slug), vid, portrait=self.path.startswith("/portrait/"))
                if img:
                    return self.reply(200,*img,cache="private, max-age=300")
            except (OSError, ValueError, KeyError, TypeError):
                pass
            return self.reply(204,b"")
        assets={"/smart-home.js":("smart-home.js","text/javascript"),"/smart-home.css":("smart-home.css","text/css"),
                "/ai-hub.js":("ai-hub.js","text/javascript"),"/ai-hub.css":("ai-hub.css","text/css"),
                "/onboarding.js":("onboarding.js","text/javascript"),"/onboarding.css":("onboarding.css","text/css"),
                "/onboarding-art.js":("onboarding-art.js","text/javascript"),
                "/assistant_extensions.js":("assistant_extensions.js","text/javascript"),"/assistant.js":("assistant.js","text/javascript"),"/assistant.css":("assistant.css","text/css"),
                "/poker_cover.js":("poker_cover.js","text/javascript"),
                "/group_lab.js":("group_lab.js","text/javascript"),
                "/revision_diff.js":("revision_diff.js","text/javascript"),
                "/retention_lab.js":("retention_lab.js","text/javascript"),
                "/report_sources.js":("report_sources.js","text/javascript"),
                "/finder.js":("finder.js","text/javascript"),
                "/upload_pair.js":("upload_pair.js","text/javascript"),
                "/opening.js":("opening.js","text/javascript"),
                "/cover.js":("cover.js","text/javascript"),
                "/production.js":("production.js","text/javascript"),"/production.css":("production.css","text/css"),
                "/growth.js":("growth.js","text/javascript"),"/growth.css":("growth.css","text/css"),
                "/pulse.js":("pulse.js","text/javascript"),"/pulse.css":("pulse.css","text/css"),
                "/learning.js":("learning.js","text/javascript"),"/learning.css":("learning.css","text/css"),
                "/accuracy.js":("accuracy.js","text/javascript"),"/accuracy.css":("accuracy.css","text/css"),
                "/center.js":("center.js","text/javascript"),"/center.css":("center.css","text/css"),
                "/today.js":("today.js","text/javascript"),"/today.css":("today.css","text/css"),
                "/strategy.js":("strategy.js","text/javascript"),"/strategy.css":("strategy.css","text/css"),
                "/intel.js":("intel.js","text/javascript"),"/intel.css":("intel.css","text/css"),"/":("index.html","text/html"),"/app.js":("app.js","text/javascript"),"/style.css":("style.css","text/css"),
                "/radar.js":("radar.js","text/javascript"),"/radar.css":("radar.css","text/css"),
                "/performance.js":("performance.js","text/javascript"),"/performance.css":("performance.css","text/css")}
        assets.update({"/content-studio.js":("content-studio.js","text/javascript"),
                       "/studio-sound.js":("studio-sound.js","text/javascript"),
                       "/motion.js":("motion.js","text/javascript"),"/motion-editor.js":("motion-editor.js","text/javascript"),
                       "/content-studio.css":("content-studio.css","text/css")})
        assets.update({"/i18n.js":("i18n.js","text/javascript"),"/i18n.css":("i18n.css","text/css")})
        integrated=self.path=="/practice/" and self.server.lab is not None
        if integrated:assets["/practice/"]=assets["/"]
        if self.path not in assets: return self.reply(404,{})
        name,mime=assets[self.path]
        raw=(ASSETS/name).read_bytes()
        if name=="index.html":
            raw=raw.replace(b"__LANGUAGES__",languages.page_settings())
            mode=b"practice" if integrated else b"standalone" if self.server.practice is not None else b"main"
            if mode==b"main":
                if os.environ.get("UCA_TEMPORARY_DEMO")!="1":
                    raw=raw.replace(b"</head>",b'<link rel="stylesheet" href="/content-studio.css"><script defer src="/motion.js"></script><script defer src="/studio-sound.js"></script><script defer src="/motion-editor.js"></script><script defer src="/content-studio.js"></script></head>')
                    raw=raw.replace(b'<script defer src="/app.js">',b'<link rel="stylesheet" href="/ai-hub.css"><script defer src="/ai-hub.js"></script><script defer src="/app.js">')
                    raw=raw.replace(b'<script defer src="/app.js">',b'<link rel="stylesheet" href="/onboarding.css"><script defer src="/onboarding-art.js"></script><script defer src="/onboarding.js"></script><script defer src="/app.js">')
                raw=raw.replace(b'<script defer src="/app.js">',b'<script defer src="/smart-home.js"></script><script defer src="/app.js">')
                raw=raw.replace(b"</head>",b'<link rel="stylesheet" href="/assistant.css"><script defer src="/poker_cover.js"></script><script defer src="/assistant_extensions.js"></script><script defer src="/assistant.js"></script><link rel="stylesheet" href="/smart-home.css"></head>')
            raw=raw.replace(b"__DESK__",mode)
            nonce=self.server.lab_nonce if integrated else self.server.nonce
            raw=raw.replace(b"__NONCE__",nonce.encode()).replace(b"__THEME__",appearance().encode())
        self.reply(200,raw,mime)
    def do_POST(self):
        integrated=self.path=="/practice/api" and self.server.lab is not None
        practice=self.server.lab if integrated else self.server.practice
        if ((self.path!="/api" and not integrated) or self.headers.get("Host")!=self.server.local
            or self.headers.get("Origin")!="http://"+self.server.local
            or self.headers.get("X-Local")!=(self.server.lab_nonce if integrated else self.server.nonce)
            or self.headers.get_content_type()!="application/json"):
            # Drain a small rejected request before closing so Windows can deliver the 403.
            length=self.headers.get("Content-Length","")
            if length.isascii() and length.isdecimal() and len(length)<=5 and int(length)<=65536:
                self.connection.settimeout(1)
                try:self.rfile.read(int(length))
                except OSError:pass
            return self.reply(403,{})
        try:
            n=int(self.headers.get("Content-Length","0"))
            if not 0<n<=8*1024*1024: raise ValueError("Maximum 8 MB")
            req=json.loads(self.rfile.read(n))
            if req["action"]=="stop" and not integrated:
                self.reply(200,True)
                threading.Thread(target=self.server.shutdown,daemon=True).start()
                return
            if not isinstance(req.get("data",{}),dict) or not isinstance(req["action"],str):
                raise ValueError("Invalid request")
            if practice is not None:
                if req["action"].startswith(("welcome_","ai_","content_")):
                    raise ValueError("Main workspace only")
                with MUTEX:
                    res=practice.call(run,req.get("slug"),req["action"],req.get("data",{}))
                return self.reply(200,res)
            if req["action"].startswith("content_"):
                return self.reply(200,run(req["slug"],req["action"],req.get("data",{})))
            # Private, stateless model reads must not block the sync or production writer.
            if req["action"] in ("assist_ask","assist_models","assist_device","assist_audience","assist_reply","assist_script","assist_background","assist_market","assist_scan","assist_srt","assist_speech","assist_transcribe","assist_narration"):
                return self.reply(200,run(req["slug"],req["action"],req.get("data",{})))
            # Read-only progress polling bypasses the writer lock. Expose counters only.
            if req["action"] in ("hub_sync","hub_inspect","radar_progress","radar_expand","radar_next","radar_recover","radar_scout","radar_recheck"):
                payload=req.setdefault("data",{})
                operation=payload.get("operation","")
                if not isinstance(operation,str) or len(operation)>80 or not isinstance(req.get("slug"),str):
                    raise ValueError("Invalid search ID")
                key=(req["slug"],operation)
                if req["action"]=="radar_progress":
                    self.reply(200,self.server.progress.get(key,{}))
                    return
            if req["action"] in ("welcome_models","welcome_script") or req["action"].startswith("ai_"):
                return self.reply(200,run(req["slug"],req["action"],req.get("data",{})))
            with MUTEX,monitor.lock():
                if req["action"] in ("hub_sync","hub_inspect","radar_expand","radar_next","radar_recover","radar_scout","radar_recheck"):
                    def report(stage,done,total):
                        self.server.progress[key]=dict(stage=stage,done=done,total=total)
                    payload["_progress"]=report
                    try:
                        res=run(req["slug"],req["action"],payload)
                    finally:
                        self.server.progress.pop(key,None)
                elif req["action"]=="interface_language":
                    languages.save(req.get("data",{}).get("locale"))
                    res=True
                elif req["action"]=="appearance":
                    theme=req.get("data",{}).get("theme")
                    if theme not in ("light","dark"):
                        raise ValueError("Invalid theme")
                    base.save(base.HOME/"appearance.json", {"theme":theme})
                    res=True
                else:
                    res=run(req["slug"],req["action"],req.get("data"))
            self.reply(200,res)
        except (EditConflict,base.ProfileChanged) as e:
            self.reply(409,{"error":str(e),"review":e.snapshot})
        except (ValueError,TypeError,KeyError,OSError,AttributeError,IndexError,csv.Error) as e:
            self.reply(400,{"error":str(e)[:250] if isinstance(e,ValueError) else "درخواست نامعتبر یا ناقص است. / Invalid or incomplete request."})
        except Exception:
            self.reply(500,{"error":"عملیات انجام نشد. / Local operation failed."})

def build(port=0,review=False):
    server=LocalServer(("127.0.0.1",port),Handler)
    server.local=f"127.0.0.1:{server.server_port}"
    from .rehearsal import Session
    server.practice=Session() if review else None
    server.lab=None if review else Session()
    server.lab_nonce=secrets.token_urlsafe(24)
    server.progress={}
    server.nonce=secrets.token_urlsafe(24)
    return server

def serve(port,browser=True,rivals_page=False,performance_page=False,radar_page=False,profiles_page=False,strategy_page=False,today_page=False,hub_page=False,accuracy_page=False,health_page=False,pulse_page=False,growth_page=False,production_page=False,review_page=False):
    with build(port,review=review_page) as server:
        url="http://"+server.local+"/"
        print("Ultimate Channel Agent · "+url+"\nCtrl+C to stop",flush=True)
        if browser: webbrowser.open(url+("#production" if production_page or review_page else "#growth" if growth_page else "#pulse" if pulse_page else "#health" if health_page else "#accuracy" if accuracy_page else "#hub" if hub_page else "#today" if today_page else "#strategy" if strategy_page else "#profiles" if profiles_page else "#radar" if radar_page else "#performance" if performance_page else "#rivals" if rivals_page else ""))
        if review_page:
            print("Rehearsal only. No exports, scheduled tasks or real board changes.",flush=True)
            try:server.serve_forever()
            except KeyboardInterrupt:pass
            finally:server.practice.items.clear()
            return
        stop=threading.Event()
        def scheduler():
            while not stop.wait(30):
                try:
                    with MUTEX,monitor.lock():
                        if not stop.is_set():
                            from . import evidence
                            for profile in base.profiles():
                                if profile.get("channel_id") and profile["slug"]!="demo":
                                    pulse.local_tick(profile,int(time.time()))
                                    from . import growth
                                    growth.daily(profile,int(time.time()))
                                    from . import maintenance
                                    maintenance.tick(profile,int(time.time()))
                            if not (production_page or growth_page or pulse_page):evidence.tick()
                            if not (hub_page or accuracy_page or health_page or pulse_page or growth_page or production_page):
                                sync_service.tick()
                                rivals.tick()
                except Exception:
                    continue
        thread=threading.Thread(target=scheduler,name="Local YouTube refresh",daemon=True)
        if not (profiles_page or strategy_page or today_page):thread.start()
        try: server.serve_forever()
        except KeyboardInterrupt: pass
        finally:
            stop.set()
            if server.lab is not None:server.lab.items.clear()
            if not (profiles_page or strategy_page or today_page):thread.join(timeout=2)
