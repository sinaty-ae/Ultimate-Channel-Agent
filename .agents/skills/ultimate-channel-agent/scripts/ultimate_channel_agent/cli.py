import argparse
import csv
import json
from pathlib import Path
import re
import sys
from .app import run,seed
from .base import get_profile,HOME,read
from . import VERSION

def overview_brief(result):
    """Only headlines and source stamps. Never include a draft, contact or credential settings."""
    p=result["profile"]
    c=result.get("connection") or {}
    r=result.get("report")
    local=dict(slug=p["slug"],zone=p["zone"],build=result["build"],current=c.get("current"),
               observations=c.get("observations",[]),period=None,
               usable=result["periods"]["available"],skipped=len(result["periods"]["unavailable"]))
    if r:
        stats=r.get("channel_stats") or r["groups"]["all"]["stats"]
        totals={k:stats.get(k) for k in ("views","hours","gained","lost","net")}
        local["period"]=dict(key=r["key"],start=r["start"],end=r["end"],source=r["source"],
                             observed=r.get("observed") or r.get("recorded"),reportedDays=r.get("days_with_data"),
                             basis="channel" if r.get("channel_stats") else "listed",totals=totals,
                             versions=len(r["versions"]),excludedVersions=r.get("version_issues",0))
    return local


def comparison_args(action,p,d):
    from . import metrics,revisions
    if d.get("online"):raise ValueError("This comparison only reads local data.")
    chosen=d.get("window")
    candidates=[w for w in metrics.history(p) if w.get("channel_id")==p["channel_id"] and p["channel_id"]]
    record=next((w for w in candidates if not chosen or revisions.key(w)==chosen),None)
    if record is None:raise ValueError("No matching saved interval for this channel.")
    d["channel_id"]=p["channel_id"]
    d["window"]=revisions.key(record)
    d.setdefault("expected",revisions.fingerprint(record))
    if action=="compare_revision" and not d.get("version"):
        choices=revisions.listing(p,record)
        if not choices:raise ValueError("No verified earlier snapshot in this interval.")
        d["version"]=choices[0]["id"]


def main():
    parser=argparse.ArgumentParser(prog="tools/agent.py",description="Ultimate Channel Agent · local workflows")
    parser.add_argument("--version",action="version",version=VERSION)
    parser.add_argument("action",nargs="?",default="serve",choices=["serve","production","production_review","production_pair","production_audience","production_sources","production_flow","production_retention","production_watch","production_groups","compare_revision","production_compare","production_ideas","production_lookup","ledger","growth","growth-login","pulse-worker","seed","list","hub","strategy","decisions","catalog","catalog_refresh","restore","past_analysis","create","profile","import","dashboard","period_status",
        "performance","experiment_start","experiment_finish","experiment_cancel","weekly","export","draft","check","remember","plan","audit","daily","comments","competitors","transcript","retention","sync","studio","configure","connect","refresh","status","disconnect","analyze","radar","radar_expand","radar_mark","radar_follow","radar_next","radar_recover","radar_feedback","radar_plan","radar_scout","radar_recheck","radar_lab","radar_baseline","rivals","rival_discover","rival_add","rival_scan","rival_start","rival_follow","rival_remove","rival_schedule","rival_format","rival_sources","rival_review","rival_partner_check","rival_partner_search"])
    parser.add_argument("-p","--profile",default="demo")
    parser.add_argument("-i","--input",type=Path,help="UTF-8 CSV, subtitles, comments, ideas, notes or profile JSON")
    parser.add_argument("--lang",choices=("fa","en"))
    for name in "start end window title thumb topic hook format min max axis unit duration hours".split():
        parser.add_argument("--"+name)
    parser.add_argument("--subtitles",type=Path)
    parser.add_argument("--labels",type=Path,help="Local JSON mapping of Studio content IDs to formats")
    parser.add_argument("--revision",dest="version",help="Saved revision ID for restore or past_analysis")
    parser.add_argument("--expected",help="Current revision shown in dashboard")
    parser.add_argument("--duration-band",type=int,choices=(10,25,50),dest="band")
    parser.add_argument("--group-by",dest="preset",choices=("auto","story","question","manual"),help="Group videos using title rules or a local assignment file")
    parser.add_argument("--minimum-views",dest="floor",type=int,choices=(0,100),help="Per-video cutoff for production_groups")
    parser.add_argument("--matched",action="store_true",default=None,help="Use one-to-one duration matches for production_groups")
    parser.add_argument("--curve-id",help="Local curve name from dashboard")
    parser.add_argument("--allow-repeat",action="store_true",help="Allow follow-ups to earlier topics")
    parser.add_argument("--replace",action="store_true")
    screen=parser.add_mutually_exclusive_group()
    screen.add_argument("--rivals-page",action="store_true")
    screen.add_argument("--performance-page",action="store_true")
    screen.add_argument("--radar-page",action="store_true")
    parser.add_argument("--session-id",help=argparse.SUPPRESS)
    screen.add_argument("--review-page",action="store_true",help="Rehearse with saved data on a temporary in-memory board")
    screen.add_argument("--production-page",action="store_true",help="Local production board")
    parser.add_argument("--grid-page",type=int,help="Local ledger interval map, pages start at 1 for the newest 8 intervals")
    parser.add_argument("--start-at",type=int,help="Exact start timestamp from ledger readings")
    parser.add_argument("--end-at",type=int,help="Exact end timestamp from ledger readings")
    parser.add_argument("--span",type=int,choices=(0,1,6,24,168),help="Monitor interval in hours")
    screen.add_argument("--growth-page",action="store_true",help="Local growth desk")
    screen.add_argument("--pulse-page",action="store_true",help="Learning and release monitor")
    screen.add_argument("--health-page",action="store_true",help="Local data quality and curriculum")
    screen.add_argument("--accuracy-page",action="store_true",help="Local recommendation scorecard")
    screen.add_argument("--hub-page",action="store_true",help="Local data center with opt-in release tracking")
    screen.add_argument("--today-page",action="store_true",help="Local production decisions without scheduled reads")
    parser.add_argument("--goal",choices=("subscribers","views","watch","course","balanced"))
    screen.add_argument("--strategy-page",action="store_true",help="Local content strategy without scheduled background reads")
    parser.add_argument("--scope",choices=("direct","watch","reference"),help="Source for local content strategy")
    screen.add_argument("--profiles-page",action="store_true",help="Peer profiles without scheduled background reads")
    parser.add_argument("--no-browser",action="store_true")
    parser.add_argument("--port",default=0,type=int)
    parser.add_argument("--fa",help="Public YouTube query in Persian")
    parser.add_argument("--en",help="Public YouTube query in English")
    parser.add_argument("--kind",choices=("direct","indirect"))
    parser.add_argument("--minutes",type=int,choices=(0,60,360,1440))
    parser.add_argument("--weekly",action="store_true")
    parser.add_argument("--left",help="First idea key or upload ID for production_pair")
    parser.add_argument("--right",help="Second idea key or upload ID for production_pair")
    parser.add_argument("--video")
    parser.add_argument("--days",type=int,choices=(7,14,30),help="Trend period in days")
    parser.add_argument("--activity",action="store_true",help="Saved publication comparisons for discovered direct peers (radar)")
    parser.add_argument("--stability",action="store_true",help="Reassess automatic direct peers with each saved video left out (radar)")
    parser.add_argument("--transcripts", action="store_true",help="Include local transcript mention counts on the radar")
    parser.add_argument("--market",choices=("all","fa","global"),help="All, Persian or other channel languages")
    parser.add_argument("--cursor",help="Saved review queue cursor, legacy search ID or flagged exclusion run ID")
    parser.add_argument("--choice",choices=("auto","direct","reference","practice","inspect","ignored"))
    parser.add_argument("--budget",type=int,help="Search calls for this discovery stage, 1–6")
    parser.add_argument("--plan-id",help="ID of the current local discovery preview")
    parser.add_argument("--deep",action="store_true",help="Allow one second page within selected search slots")
    parser.add_argument("--extend-links",action="store_true",help="Extend --read-links to topical public references")
    parser.add_argument("--read-links",action="store_true",help="Read one hop of public YouTube references from previewed peers")
    parser.add_argument("--adaptive",action="store_true",help="Substitute a previewed backup within the selected search cap")
    parser.add_argument("--step",action="append",help="Selected public search step from the preview")
    parser.add_argument("--parent",help="Continue a completed smart stage")
    parser.add_argument("--variant-fa",action="append",help="Additional public Persian discovery phrase (max two)")
    parser.add_argument("--variant-en",action="append",help="Additional public English discovery phrase (max two)")
    parser.add_argument("--mark",choices=("pins","read"),help="Pin a topic or acknowledge an alert")
    parser.add_argument("--item",help="Trend topic ID or alert ID")
    parser.add_argument("--enabled",action=argparse.BooleanOptionalAction,default=None)
    parser.add_argument("--metric",choices=("views","per1k","ctr","avg_pct","hours","impressions"))
    parser.add_argument("--hypothesis",help="One planned change to test on this video")
    parser.add_argument("--target",help="Absolute metric target above the baseline")
    parser.add_argument("--trial",help="Local experiment ID")
    parser.add_argument("--brief",action="store_true")
    parser.add_argument("--online",action="store_true")
    parser.add_argument("--report",action="store_true",help="Save an analysis for the newly refreshed interval")
    parser.add_argument("--client",type=Path)
    mode=parser.add_mutually_exclusive_group()
    for k in ("peer","retention-id","comments-id"): mode.add_argument("--"+k,default="")
    a=parser.parse_args()
    if a.action!="production_groups" and any(v is not None for v in (a.preset,a.floor,a.matched)):
        parser.error("Group options require production_groups")
    if a.action in ("production_groups","compare_revision") and a.online:parser.error("Local comparisons only")
    if a.grid_page is not None and (a.action!="ledger" or a.grid_page<1):
        parser.error("--grid-page requires ledger and a positive page number")
    for stream in (sys.stdout,sys.stderr):
        if hasattr(stream,"reconfigure"): stream.reconfigure(encoding="utf-8")
    try:
        if a.action=="growth-login":
            if not a.online:parser.error("--online required")
            from .login import resume
            return resume(get_profile(a.profile))
        if a.action=="pulse-worker":
            if not a.online:parser.error("--online required")
            from .monitor import worker
            return worker(a.profile,a.session_id)
        if a.action=="seed" or a.action=="serve" and not a.review_page: seed()
        if a.action=="serve":
            from .server import serve
            return serve(a.port,not a.no_browser,a.rivals_page,a.performance_page,a.radar_page,a.profiles_page,a.strategy_page,a.today_page,a.hub_page,a.accuracy_page,a.health_page,a.pulse_page,a.growth_page,a.production_page,a.review_page)
        if a.action=="configure":
            from .vault import install
            if not a.client: parser.error("Provide --client path to a Desktop client JSON")
            result=install(a.client)
        elif a.action in ("connect","refresh","status","disconnect"):
            from . import connection,sync_service
            p=get_profile(a.profile)
            connection.check_profile(p)
            if a.action in ("connect","refresh") and not a.online:parser.error("--online required")
            if a.action=="status":result=connection.status(p)
            elif a.action=="disconnect":
                from . import monitor
                with monitor.lock(60):result=connection.disconnect(p)
            else:
                if a.action=="connect":
                    connection.connect(p)
                    print("Read-only channel verified. Fetching YouTube reports...",file=sys.stderr,flush=True)
                result=sync_service.refresh(p,days=28,start=a.start or "",end=a.end or "",compare=True)
                if a.action=="connect" or a.report:
                    review=run(a.profile,"analyze",dict(window=result["window"]))
                    result["local_report"]=review["name"]
        elif a.action in ("radar_baseline","radar_lab"):
            import time
            from . import benchmark,rivals,peer_lab
            if not a.input or a.online:parser.error("Local labels file required. Use -i labels.json and --fa or --en.")
            save_labels=peer_lab.create if a.action=="radar_lab" else benchmark.install
            result=save_labels(get_profile(a.profile),read(a.input),rivals.queries({"fa":a.fa or "","en":a.en or ""}),int(time.time()))
        elif a.action=="studio":
            from .studio import import_content
            if not a.input or a.profile=="demo":
                parser.error("Use a non-demo profile and -i Content.zip")
            result=import_content(get_profile(a.profile),a.input,read(a.labels) if a.labels else {},a.replace)
        elif a.action=="sync":
            from .google import sync
            if not (a.online and a.client and a.start and a.end and a.profile!="demo"):
                parser.error("Use a non-demo profile and --online --client --start --end")
            for v in (a.comments_id,a.retention_id):
                if v and not re.fullmatch(r"[a-zA-Z0-9_-]{11}",v): parser.error("Invalid video ID")
            result=sync(get_profile(a.profile),a.client,a.start,a.end,a.replace,a.retention_id,a.peer,a.comments_id)
        else:
            d={k:v for k,v in vars(a).items() if v is not None}
            if a.action in ("production_sources","production_audience","production_flow","production_retention","production_watch"):d["channel_id"]=get_profile(a.profile)["channel_id"]
            if a.action in ("production_groups","compare_revision"):
                comparison_args(a.action,get_profile(a.profile),d)
            if a.action=="production_sources" and a.window:d["strict"]=True
            if a.action=="production_pair":d["hours"]=int(a.hours) if a.hours is not None else 24
            if a.grid_page is not None:d.update(grid=True,offset=(a.grid_page-1)*8)
            if a.input:
                if a.action=="production_groups":
                    d["assign"]=read(a.input)
                elif a.action in ("create","profile"):
                    d.update(read(a.input))
                else: d["notes" if a.action=="draft" else "text"]=a.input.read_text(encoding="utf-8-sig")
            if a.subtitles: d["subtitles"]=a.subtitles.read_text(encoding="utf-8-sig")
            if a.action=="list" and a.brief:d["inventory"]=True
            result=run(a.profile,"list" if a.action=="seed" else a.action,d)
            if a.action=="list" and a.brief:
                result["profiles"]=[p["slug"] for p in result["profiles"]]
        if a.brief and a.action=="dashboard":
            result=overview_brief(result)
        if a.brief and a.action=="production_groups":
            result.pop("basis",None)
            result["rows"]=len(result["rows"])
            result["pairs"]=len(result["pairs"])
            result["day"]={k:({key:item[key] for key in ("measured","n","value","range")} if k in ("a","b") else item)
                           for k,item in result["day"].items()}
            for group in ("rate","day"):
                for side in ("a","b"):
                    part=result[group][side]
                    if part["value"] is not None:part["value"]=round(part["value"],2)
                    if part["range"]:part["range"]=[round(v,2) for v in part["range"]]
            if result["alternative"]:result["alternative"]=[round(v,2) if v is not None else None for v in result["alternative"]]
        if a.brief and a.action=="compare_revision":
            result["changes"]=len(result["changes"])
            result["onlyCurrent"]=len(result["onlyCurrent"])
            result["onlyOlder"]=len(result["onlyOlder"])
        if a.brief and a.action=="production":
            if result.get("rescue"):
                result=dict(rescue=True,binding=bool(result.get("binding")),backups=len(result.get("keys",[])),
                            zone=result["zone"])
            else:
                result=dict(total=len(result["cards"]),scheduled=len(result["events"]),zone=result["zone"],
                            overdue=sum(x["overdue"] for x in result["events"]),revision=result["revision"],
                            scratchNeedsReview=bool(result["scratch"].get("error") or result["scratch"].get("binding")))
        if a.brief and a.action=="production_watch":
            result["videos"]=len(result["videos"])
            if result["comparison"]:result["comparison"]["peers"]=len(result["comparison"]["peers"])
        if a.brief and a.action=="production_retention" and result["view"]:
            v=result["view"]
            result["view"]=dict(samples=len(v["points"]),lines=len(v["cues"]),drop=v["drop"],firstQuestion=v["question"],
                stops=[dict(s,point=v["points"][s["index"]]) for s in v["stops"]])
        if a.brief and a.action=="production_flow" and result["flow"]:
            days=result["flow"]["daily"]
            days["rows"]=[r for r in days["rows"] if r["day"] in days["peaks"]][:3]
        if a.brief and a.action=="production_sources" and result["comparison"]:
            del result["comparison"]["videos"]
        if a.brief and a.action=="production_audience":
            result["items"]=[{k:v for k,v in item.items() if k not in ("long","short")} for item in result["items"]]
        if a.brief and a.action=="production_ideas":
            result=dict(window=result["window"],goal=result["goal"],total=len(result["ideas"]),evidence=result.get("evidence"),
                        research=result.get("research"),ownCoverage=result.get("ownCoverage"),top=[{k:x[k] for k in ("key","title","certainty","opportunity")} for x in result["ideas"][:3]])
        if a.brief and a.action=="production_lookup":
            result={k:v for k,v in result.items() if k!="items"}
        if a.brief and a.action=="production_review":
            from . import milestones,upload_sequence
            result={"sequence":upload_sequence.brief(result["sequence"]),"asOf":result["asOf"],"milestones":milestones.totals(result["videos"]),
                    "upcomingCount":len(result["upcoming"]),"nextTargets":result["upcoming"][:8],
                    "uploads":len(result["videos"]),"matched":sum(bool(x["card"]) for x in result["videos"]),
                    "withCheckpoints":sum(bool(x["measures"]) for x in result["videos"]),"trials":result.get("trials",[]),"suggestions":result.get("suggestions",[])}
        if a.brief and a.action=="ledger" and not result.get("empty"):
            result={k:result[k] for k in ("status","version","next","last","first","sessionRuns","quota","errors","quality")}|{
                "comparison":{k:v for k,v in result["comparison"].items() if k not in ("samples","items","series")}}
        if a.brief and a.action=="growth":
            from .growth import brief
            result=brief(result)
        if a.brief and a.action=="hub" and not result.get("demo"):
            result={k:result[k] for k in ("quality","scope","goal","window","analysis","checks","tracking","access")} | {
                "plan":{k:len(v) if isinstance(v,list) else v for k,v in result["plan"].items() if k!="key"},
                "learning":{k:result["learning"][k] for k in ("progress","priority","seasons","suggestions")},
                "pulse":{k:result["pulse"][k] for k in ("graded","hits","status","counts","calibration")},
                  "trends":len(result["trends"]), "accuracy":{k:v for k,v in result["accuracy"].items() if k!="rows"}}
        if a.brief and a.action=="decisions":
            result={k:result[k] for k in ("window","goal","formats","channels","notes","observed","model")} | {
                "comments":result["needs"]["total"], "projects":len(result["projects"]),
                "top":[{k:x[k] for k in ("title","opportunity","certainty","coverage","confidence","related","verified")}
                       for x in result["ideas"][:3]]}
        if a.brief and a.action=="strategy":
            result={k:result[k] for k in ("window","scope","library","channels","gaps","observed")} | {
                "peers":len(result["peers"]), "own":len(result["own"]),
                "outliers":[v["title"] for v in result["peers"] if v["flag"]=="outlier"],
                "ideas":[{k:x[k] for k in ("title","score","confidence","gap","channels","videos")} for x in result["ideas"][:5]]}
        if a.brief and a.action=="radar_plan":
            result["backupTerms"]=[x["term"] for x in result["steps"] if x["id"] in result.get("reserves",[])]
            result["forecast"]["terms"]=[x["term"] for uid in result["forecast"]["ids"] for x in result["steps"] if x["id"]==uid]
            result["steps"]=[x for x in result["steps"] if x["id"] in result["selected"]]
        elif a.brief and a.action in ("radar_baseline","radar_lab"):
            result.pop("rows",None)
        elif a.brief and a.action=="radar" and a.activity:
            from .peer_activity import brief
            from . import peer_stability
            selection=brief(result["activity"],result["days"])
            if a.stability:selection["stability"]=peer_stability.brief(result["stability"])
            result=selection
        elif a.brief and a.action=="radar" and a.stability:
            from .peer_stability import brief
            result=brief(result["stability"])
        elif a.brief and a.action.startswith("radar"):
            from .radar import brief
            result=brief(result)
        if a.brief and (a.action=="performance" or a.action.startswith("experiment_")):
            result["items"]=[{k:r[k] for k in ("id","title","format","views","per1k","state","metric","action","rank")}
                             | {"comparison":r["bench"].get(r["metric"]), "checkpoints":list(r["launch"]),
                                "at30":(r["curve"] or {}).get("at30")}
                             for r in result["items"]]
        if a.brief and (a.action=="rivals" or a.action.startswith("rival_")):
            result={k:result[k] for k in ("total","scanned","interval","next","early","signals","verified","ownTitles","error")} | {
                "channels":[ch["name"] for ch in result["channels"]],"videos":len(result["videos"]),
                "partnerLeads":len(result["partners"]["leads"]),"partnerMatches":len(result["partners"]["more"]),
                "review":result.get("review"),"references":result["references"],"topics":[x["topic"] for x in result["ideas"]],"candidates":len(result["candidates"])}
        print(result if isinstance(result,str) else json.dumps(result,ensure_ascii=False,indent=2))
    except (ValueError,TypeError,KeyError,OSError,csv.Error) as e:
        if a.brief and (a.action=="rivals" or a.action.startswith("rival_")):
            parser.exit(1, f"Competitor monitor - {e}\n")
        parser.error(str(e))

if __name__=="__main__": main()
