"""Independent offline installation check. Never loads the user's original profile."""
import http.client
import json
import os
from pathlib import Path
import platform
import sys
import tempfile
from threading import Thread
from unittest.mock import patch


def require(ok,stage):
    if not ok:raise RuntimeError("Failed check: "+stage)


def check():
    if "ultimate_channel_agent" in sys.modules:raise RuntimeError("Start this check in a fresh process.")
    result={"platform":platform.system(),"python":platform.python_version(),"checks":[]}
    def passed(stage):result["checks"].append(stage)
    root=Path(__file__).resolve().parents[1]
    require(sys.version_info>=(3,11),"Python 3.11 or newer")
    sys.path.insert(0,str(root/".agents/skills/ultimate-channel-agent/scripts"))
    sys.dont_write_bytecode=True
    with tempfile.TemporaryDirectory(prefix="uca portable ") as temp,patch.dict(os.environ,{"UCA_HOME":temp}):
        from ultimate_channel_agent import app,base,metrics,market,maintenance,server,google,vault,local_models,VERSION
        result["version"]=VERSION
        require(base.HOME==Path(temp).resolve() and not base.profiles(),"isolated home")
        passed("isolated-home")
        def deny(*a,**kw):raise RuntimeError("Unexpected external operation")
        with patch.object(google,"request",deny),patch.object(vault,"transform",deny),patch.object(local_models,"_api",deny):
            app.seed()
            demo=base.get_profile("demo")
            require(demo and metrics.history(demo),"demo")
            passed("demo")
            fixture=base.set_profile("lab",dict(name="آزمایش",lang="fa",zone="UTC",channel_id="UC"+"m"*22),True)
            rows=metrics.videos("title,views,format\nآموزش نور,108,short\nفضای باز,51,long")
            w=metrics.archive(fixture,rows,"2025-01-01","2025-01-07")
            multilang=[]
            for language in ("fa","en"):
                args=dict(channel_id=fixture["channel_id"],window=metrics.window_key(w),lang=language,
                          question="بیشترین بازدید" if language=="fa" else "Most views")
                answer=app.run("lab","assist_ask",args)
                require(answer["references"][0]["views"]==108 and "[V1]" in answer["answer"],"report evidence")
                multilang.append(answer["answer"])
            require(multilang[0]!=multilang[1],"bilingual reports")
            passed("bilingual-reports")
            market_state=market.report(demo,None,{},dict(topic="نور"))
            require(market_state["synthetic"] and len(market_state["peers"])>=1,"demo channels")
            passed("public-catalogue")
            archive=maintenance.serialize(fixture)
            maintenance.import_copy(archive,"copy")
            cloned=base.get_profile("copy")
            require(metrics.history(cloned)[0]["items"]==w["items"],"profile transfer")
            passed("local-transfer")
            destination=Path(temp)/"file with spaces.bin"
            base.create_bytes(destination,b"test")
            try:base.create_bytes(destination,b"changed")
            except FileExistsError:pass
            else:raise RuntimeError("Unexpected replacement")
            require(destination.read_bytes()==b"test","exclusive write")
            passed("exclusive-write")
            with server.build() as srv:
                worker=Thread(target=srv.serve_forever,kwargs=dict(poll_interval=.05),daemon=True)
                worker.start()
                try:
                    c=http.client.HTTPConnection("127.0.0.1",srv.server_port,timeout=10)
                    try:
                        c.request("GET","/")
                        response=c.getresponse()
                        require(response.status==200 and b"Ultimate Channel Agent" in response.read(),"dashboard")
                        require(response.getheader("Cache-Control")=="no-store","dashboard storage")
                    finally:c.close()
                finally:srv.shutdown();worker.join(5)
                require(not worker.is_alive(),"server shutdown")
            passed("local-dashboard")
    require(not Path(temp).exists(),"cleanup")
    passed("cleanup")
    return result


if __name__=="__main__":
    print(json.dumps(check()))
