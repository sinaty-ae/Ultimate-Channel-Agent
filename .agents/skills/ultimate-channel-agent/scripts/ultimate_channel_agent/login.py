"""Visible, per-user Windows sign-in shortcut. Created only by explicit opt-in."""
import os
from pathlib import Path
import subprocess
import sys
import time
from . import base, connection, pulse, monitor, WORKER_COMPATIBLE


def available():
    return os.name=="nt" and bool(os.environ.get("APPDATA"))


def shortcut(p):
    # Profile lookup verifies the slug. Separate shortcuts for each channel.
    directory=Path(os.environ["APPDATA"])/"Microsoft/Windows/Start Menu/Programs/Startup"
    # Continue managing an existing opt-in without creating a duplicate at sign-in.
    legacy=directory/("Persian YouTube Agent - "+p["slug"]+".lnk")
    return legacy if legacy.is_file() else directory/("Ultimate Channel Agent - "+p["slug"]+".lnk")


def enabled(p):
    return bool(available() and shortcut(p).is_file() and pulse.book(p).get("login"))


def change(p,on):
    if not available() or type(on) is not bool:raise ValueError("Windows sign-in option unavailable")
    dest=shortcut(p)
    if dest.name not in (prefix+" - "+p["slug"]+".lnk" for prefix in ("Ultimate Channel Agent","Persian YouTube Agent")):raise ValueError("Invalid profile")
    if on and not connection.status(p)["connected"]:raise ValueError("Connect before enabling sign-in")
    if on and dest.exists() and not enabled(p):raise ValueError("Shortcut name is already in use.")
    if not on and not dest.exists():return
    if not dest.parent.is_dir():raise ValueError("Windows Startup folder unavailable")
    exe=Path(sys.executable)
    if exe.with_name("pythonw.exe").is_file():exe=exe.with_name("pythonw.exe")
    def arguments(entry):
        return subprocess.list2cmdline(["-B",str(entry),"growth-login","-p",p["slug"],"--online"])
    args=arguments(base.ROOT/"tools"/"agent.py")
    previous=arguments(base.ROOT/"agent.py")
    script="""
$ErrorActionPreference='Stop'
$link=(New-Object -ComObject WScript.Shell).CreateShortcut($env:UCA_LINK)
if(Test-Path -LiteralPath $env:UCA_LINK){
 if($link.TargetPath -ne $env:UCA_EXE -or $link.Arguments -notin @($env:UCA_ARGS,$env:UCA_PREVIOUS_ARGS)){throw 'Different shortcut'}
}
if($env:UCA_ON -eq 'yes' -and $link.Arguments -ne $env:UCA_ARGS){
 $link.TargetPath=$env:UCA_EXE
 $link.Arguments=$env:UCA_ARGS
 $link.WorkingDirectory=$env:UCA_ROOT
 $link.Description='Ultimate Channel Agent - Read-only release monitor'
 $link.Save()
}
"""
    result=subprocess.run(["powershell.exe","-NoProfile","-NonInteractive","-Command",script],
        env=dict(os.environ,UCA_LINK=str(dest),UCA_ARGS=args,UCA_PREVIOUS_ARGS=previous,UCA_EXE=str(exe),UCA_ROOT=str(base.ROOT),
                 UCA_ON="yes" if on else "no"),capture_output=True,timeout=12,creationflags=subprocess.CREATE_NO_WINDOW)
    if result.returncode or not dest.is_file():raise ValueError("Could not verify the sign-in shortcut.")
    if not on:dest.unlink()


def configure(p,d):
    if (p["slug"]=="demo" or not p.get("channel_id") or p["channel_id"]!=d.get("channel_id")
            or d.get("confirmed") is not True):raise ValueError("Check channel and confirmation")
    data=pulse.book(p)
    now=int(time.time())
    if d.get("op")=="login":
        if d.get("online"):raise ValueError("Local setting only")
        change(p,d.get("enabled"))
        data["login"]=d["enabled"]
    elif d.get("op")=="upgrade":
        if (d.get("online") is not True or pulse.status(data,now)!="running"
                or data["runtime"].get("workerVersion") in WORKER_COMPATIBLE):
            raise ValueError("پایشگر فعال قدیمی پیدا نشد. / No older running worker.")
        # Atomic handoff under the dashboard lock. The old session exits on its next wake.
        monitor.start(p,data,now,keep_schedule=True)
    else:raise ValueError("Unknown monitor option")
    pulse.save(p,data)
    return dict(ok=True)


def resume(p):
    # A fast reboot can leave a fresh-looking heartbeat for a stopped worker.
    # Release the lock while waiting for proof that an existing worker is alive.
    previous=None
    for _ in range(18):
        with monitor.lock(60):
            if not available() or not enabled(p) or not connection.status(p)["connected"]:return
            data=pulse.book(p)
            rt=data["runtime"]
            now=int(time.time())
            identity=(rt.get("session"),rt.get("beat"))
            if previous is not None and previous!=identity:return
            if pulse.status(data,now)!="running":
                monitor.start(p,data,now,keep_schedule=bool(rt.get("session")))
                pulse.save(p,data)
                return
            previous=identity
        time.sleep(15)
