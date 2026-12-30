"""Opt-in local worker. No listener or remote logging."""
from contextlib import contextmanager
import os
import subprocess
import sys
import time
from uuid import uuid4

from . import base, connection, evidence, google, performance, pulse, sync_service, growth_log, VERSION


@contextmanager
def lock(wait=4,*,filename="dashboard.lock"):
    """Serialize writes across the worker and any running dashboard. OS releases on exit."""
    base.HOME.mkdir(exist_ok=True,parents=True)
    file=base.HOME/filename
    with file.open("a+b") as handle:
        if handle.tell()==0:
            handle.write(b"0")
            handle.flush()
        handle.seek(0)
        end=time.monotonic()+wait
        while True:
            try:
                if os.name=="nt":
                    import msvcrt
                    msvcrt.locking(handle.fileno(),msvcrt.LK_NBLCK,1)
                else:
                    import fcntl
                    fcntl.flock(handle,fcntl.LOCK_EX|fcntl.LOCK_NB)
                break
            except OSError:
                if time.monotonic()>=end:
                    raise ValueError("پایش در جریان است. کمی بعد دوباره امتحان کن. / Another update is in progress.")
                time.sleep(.15)
        yield


def start(p,data,now,keep_schedule=False):
    if not connection.status(p)["connected"]:raise ValueError("اتصال خواندنی لازم است. / Connect YouTube first.")
    if evidence.book(p)["tracking"].get("enabled"):
        raise ValueError("پایش قبلی را در «پس از انتشار» متوقف کن. / Stop release tracking in Releases first.")
    session=uuid4().hex
    rt=data["runtime"]
    rt["firstStarted"]=rt.get("firstStarted") or rt.get("started") or now
    rt.update(session=session,beat=now,started=now,workerVersion=VERSION)
    if not keep_schedule:
        rt.update(releasesNext=now,analyticsNext=now)
    cmd=[sys.executable,"-B",str(base.ROOT/"tools"/"agent.py"),"pulse-worker","--online",
         "-p",p["slug"],"--session-id",session]
    options=dict(close_fds=True,stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,
                 cwd=str(base.ROOT),env=dict(os.environ,UCA_HOME=str(base.HOME)))
    if os.name=="nt":options.update(creationflags=subprocess.CREATE_NO_WINDOW|subprocess.CREATE_NEW_PROCESS_GROUP)
    else:options.update(start_new_session=True)
    subprocess.Popen(cmd,**options)


def next_read(store,now,minutes):
    next_at=now+minutes*60
    for v in store["items"].values():
        if not v.get("own") or v.get("unavailable") or v.get("live") or not v.get("published"):continue
        for h in performance.TARGETS:
            due=v["published"]+3600*h
            if now<due<next_at:next_at=due
    return next_at


def refresh(p,data,now,force=False):
    rt=data["runtime"]
    cfg=data["schedule"]
    release=force or now>=rt.get("releasesNext",0)
    analytics=bool(cfg["analytics"]) and (force or now>=rt.get("analyticsNext",0))
    if not release and not analytics:return
    cache=evidence.book(p)
    mine=None
    stages=[]
    counter={"data":0,"analytics":0}
    for stage,due,delay in (("releases",release,cfg["minutes"]*60),("analytics",analytics,cfg["analytics"]*3600)):
        if not due:continue
        stages.append(stage)
        cookie=google.monitor_counts.set(counter)
        rt[stage+"Attempt"]=now
        rt[stage+"Next"]=now+delay
        try:
            if stage=="releases":
                before={k for k,v in cache["items"].items() if v.get("own") and v.get("published")}
                mine=evidence.check_releases(p,cache,now)
                rt["discovered"]=sum(k not in before and v.get("own") and bool(v.get("published"))
                                     for k,v in cache["items"].items())
                rt["releasesNext"]=next_read(cache,now,cfg["minutes"])
                evidence.save(p,cache)
            else:
                report=sync_service.refresh(p,days=28,compare=False)
                rt["asOf"]=report["as_of"]
            rt[stage+"At"]=now
            rt[stage+"Error"]=None
            rt[stage+"Failures"]=0
        except (OSError,ValueError,TypeError,KeyError,AttributeError) as err:
            reason=("quota" if evidence.quota(err) else "account" if isinstance(err,google.AccessExpired)
                    else "offline" if isinstance(err,google.Offline) else "connection")
            rt[stage+"Error"]=reason
            failures=rt.get(stage+"Failures",0)+1
            rt[stage+"Failures"]=failures
            pause=min(3600,120*2**min(failures-1,5)) if reason=="offline" else 3600
            rt[stage+"Next"]=now+(21600 if reason=="quota" else pause)
            if reason=="account":rt.pop("session",None)
            if reason in ("account","quota") or stage=="releases":
                rt["analyticsNext"]=max(rt.get("analyticsNext",0),rt[stage+"Next"])
                if reason=="quota":rt["releasesNext"]=rt[stage+"Next"]
                break
        finally:
            google.monitor_counts.reset(cookie)
    rt["localAttempt"]=now
    try:
        pulse.analyze(p,data,cfg["goal"],cfg["scope"],now=now)
        rt["localError"]=None
    except (OSError,ValueError,TypeError,KeyError):
        rt["localError"]="local"
    try:
        growth_log.record(p,data,cache,now,counter,mine,stages,force)
        rt["logError"]=None
    except (ValueError,OSError,KeyError,TypeError):
        rt["logError"]="local"


def step(slug,session,now):
    p=base.get_profile(slug)
    if not p.get("channel_id") or slug=="demo" or not session:return False
    data=pulse.book(p)
    rt=data["runtime"]
    if session!=rt.get("session"):return False
    due=now>=rt.get("releasesNext",0) or (data["schedule"]["analytics"] and now>=rt.get("analyticsNext",0))
    if due:
        refresh(p,data,now)
        rt["beat"]=int(time.time())
        pulse.save(p,data)
    elif now-rt.get("beat",0)>=60:
        # Heartbeats must not invalidate an editor's preview.
        rt["beat"]=now
        base.save(pulse.path(p),data)
    if not rt.get("session"):return False
    pulse.local_tick(p,int(time.time()))
    from . import growth
    growth.daily(p,int(time.time()))
    from . import maintenance
    maintenance.tick(p,now)
    return True


def worker(slug,session):
    if not session or len(session)!=32 or not session.isalnum():raise ValueError("Start monitoring in the dashboard.")
    while True:
        try:
            with lock(90):
                if not step(slug,session,int(time.time())):return
        except (ValueError,OSError,TypeError,KeyError):
            return
        time.sleep(15)
