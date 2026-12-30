"""1.3. All writes below are in an isolated profile, all counts are synthetic."""
from copy import deepcopy
from datetime import datetime, timezone
from pathlib import Path
from unittest.mock import patch
import json
import tempfile
import unittest

from test_connection import CID, VID
from ultimate_channel_agent import app, base, google, metrics, performance as perf, revisions


class Clock(datetime):
    today_iso = "2026-03-20"

    @classmethod
    def now(cls, tz=None):
        return cls.fromisoformat(cls.today_iso+"T12:00:00+00:00").astimezone(tz)


class Performance(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.enterContext(patch.object(base, "HOME", Path(tmp.name).resolve()))
        self.enterContext(patch.object(google, "request", side_effect=AssertionError("network")))
        self.enterContext(patch.object(perf, "datetime", Clock))
        Clock.today_iso = "2026-03-20"
        self.p = base.set_profile("lab", dict(name="Lab", channel_id=CID, zone="UTC"), True)
        self.root = base.profile_dir("lab")
        self.raw = [dict(id=VID if not i else "v"+str(i).zfill(10), title="Title "+str(i), views=v,
            format=fmt, gained=g, impressions=1000, ctr=ctr, avg_pct=50,
            first1=22, first24=50+i, first48=60+i, first7d=100+i)
            for i,(fmt,v,g,ctr) in enumerate([
                ("long",1000,21,6),("long",200,2,6),("long",200,1,6),("long",500,4,6),
                ("long",50,4,6),("short",9000,50,5),("post",99999,0,9),("live",0,0,0),
                ("unknown",900,40,9)])]
        self.w = self.save(self.raw)
        self.key = revisions.key(self.w)

    def save(self, data, start="2026-03-01", end="2026-03-07", source="csv"):
        return metrics.archive(self.p, metrics.videos(json.dumps(data)), start, end, source, True)

    def run_app(self, action="performance", **d):
        return app.run("lab", action, {"window":self.key, **d})

    def start(self):
        return self.run_app("experiment_start", video=VID, expected=self.run_app()["expected"],
                            metric="per1k", target="۲۵", hypothesis="Change one CTA")

    def test_self_exclusion_ties_and_rank(self):
        rows = self.run_app()["items"]
        self.assertEqual(len(rows), 8)
        row = self.run_app(video=VID)["items"][0]
        self.assertEqual(row["bench"]["views"],dict(median=200,mean=237.5,n=4,ratio=5,rank=1))
        self.assertEqual(row["bench"]["per1k"]["n"], 3)
        self.assertEqual(row["rank"]["per1k"], 1)
        self.assertEqual(row["state"],"strong")
        self.assertEqual([x["bench"]["views"]["rank"] for x in rows if x["views"]==200],[3,3])
        self.assertTrue(all(x["state"]=="sample" for x in rows if x["format"] in ("live","short")))
        self.assertEqual(next(x for x in rows if x["format"]=="unknown")["bench"],{})
        self.assertNotIn("per1k",next(x for x in rows if x["views"]==50)["bench"])

    def test_no_false_zero_no_cross_format(self):
        self.raw[0].update(impressions=0, ctr=0, gained=None, net=5, first1=None)
        self.save(self.raw)
        v = self.run_app(video=VID)["items"][0]
        self.assertIsNone(v["per1k"])
        self.assertIsNone(v["ctr"])
        self.assertNotIn("1",v["launch"])
        self.assertEqual(v["launch"]["24"]["bench"]["n"],4)
        self.assertEqual(v["launch"]["168"]["views"],100)

    def test_release_tolerance_and_precedence(self):
        state = {}
        for minutes in (10,47,51,59,68,1410,2820,10100):
            perf.observe(state,VID,10,10+minutes*60,minutes,"monitor")
        self.assertEqual(state[VID]["1"]["views"],59)
        self.assertEqual(set(state[VID]),{"1","24","48","168"})
        base.save(self.root/"rivals.json",dict(channel_id=CID,launch_samples=state))
        self.raw[0].update(first1=None)
        self.save(self.raw)
        lane = self.run_app(video=VID)["items"][0]["launch"]
        self.assertFalse(lane["24"]["approximate"])
        self.assertTrue(lane["1"]["approximate"])
        self.assertEqual(lane["1"]["bench"]["n"],0)
        base.save(self.root/"rivals.json",dict(channel_id="foreign",launch_samples=state))
        self.assertNotIn("1",self.run_app(video=VID)["items"][0]["launch"])

    def test_api_elapsed_counter_not_period(self):
        record = dict(api_version=1,observed="2026-03-08T10:01:00+00:00",items=[
            dict(id=VID,published="2026-03-07T10:00:00Z",views=999,lifetime={"viewCount":123})])
        out={}
        perf.collect_api(out,record)
        self.assertEqual(out[VID]["24"]["views"],123)
        record["observed"]="2026-03-09T15:00:00Z"
        perf.collect_api(out,record)
        self.assertEqual(len(out[VID]),1)

    def test_read_only_and_curve_window(self):
        f = self.root/"imports"/"curve-test.json"
        curve = dict(video=VID,channel_id=CID,start=self.w["start"], end="2026-03-08",
                     duration=60,curve=[[0,1.05],[.25,.84],[.75,.6],[1,.65]])
        base.save(f,curve)
        r=self.run_app(video=VID)["items"][0]
        self.assertIsNone(r["curve"])
        self.assertEqual(r["other_curves"],1)
        curve.update(end=self.w["end"])
        base.save(f,curve)
        row = self.run_app(video=VID)["items"][0]["curve"]
        self.assertEqual(row["markers"]["30"],72)
        self.assertEqual(row["drops"][0]["pp"],-24)
        self.assertFalse(perf.store_path(self.p).exists())

    def test_trial_rejects_stale_unknown_or_invalid_target(self):
        orig = self.run_app()["expected"]
        for d in [dict(expected="stale"),dict(target=0),dict(target=101,metric="ctr"),
                  dict(video="nonexistent"),dict(hypothesis=""),dict(metric="net")]:
            with self.assertRaises(ValueError):
                self.run_app("experiment_start",**(dict(video=VID,expected=orig,metric="ctr",target=9,hypothesis="a")|d))
        self.assertFalse(perf.store_path(self.p).exists())
        trial = self.start()["experiments"][0]
        with self.assertRaises(ValueError):self.start()
        self.assertEqual(trial["earliest"],"2026-03-21")
        self.assertEqual(trial["through"],"2026-03-27")
        with self.assertRaises(ValueError):
            self.run_app("experiment_finish",trial=trial["id"],expected=self.run_app()["expected"])
        canceled=self.run_app("experiment_cancel",trial=trial["id"],expected=self.run_app()["expected"])
        self.assertIn("closed",canceled["experiments"][0])
        self.assertNotIn("result",canceled["experiments"][0])

    def test_trial_matching_and_frozen_outcome(self):
        trial=self.start()["experiments"][0]
        Clock.today_iso="2026-04-04"
        self.save(self.raw,"2026-03-19","2026-03-25")
        self.save(self.raw,"2026-03-21","2026-03-27","studio")
        self.save(self.raw,"2026-03-21","2026-03-22")
        self.save([dict(self.raw[0],format="short")],"2026-03-22","2026-03-28")
        self.save([dict(self.raw[0],views=20)],"2026-03-23","2026-03-29")
        self.assertNotIn("candidate", self.run_app()["experiments"][0])
        self.raw[0]["gained"]=26
        self.save(self.raw,"2026-03-25","2026-03-31")
        self.save(self.raw)
        fresh=self.run_app()
        cand=fresh["experiments"][0]["candidate"]
        self.assertEqual(cand["delta"],5)
        self.assertTrue(cand["reached"])
        self.run_app("experiment_finish",trial=trial["id"],expected=fresh["expected"])
        self.raw[0]["gained"]=1
        self.save(self.raw,"2026-03-25","2026-03-31")
        self.assertEqual(self.run_app()["experiments"][0]["result"], cand)

    def test_sustained_drop_uses_observations(self):
        points=[[i,100-4*i if i<=5 else 80] for i in range(12)]
        drop=perf.sustained_drop(points)
        self.assertEqual((drop["first"],drop["last"],drop["pp"]),(0,5,-20))
        self.assertIsNone(perf.sustained_drop([[x,90] for x in range(20)]))
        self.assertIsNone(perf.sustained_drop([[x*20,100-x] for x in range(8)]))

    def test_source_switch_checks_exact_video_and_ctr(self):
        new=self.save([dict(self.raw[0],ctr=None),dict(self.raw[1])],"2026-03-08","2026-03-14","studio")
        a=self.run_app()["items"]
        self.assertIsNone(next(x for x in a if x["id"]==VID)["studio_window"])
        self.assertEqual(next(x for x in a if x["id"]==self.raw[1]["id"])["studio_window"],revisions.key(new))
        self.assertEqual(set(self.run_app()["leaderboard"]),{"long","short"})

    def test_monitor_new_checkpoint_without_extra_requests(self):
        from ultimate_channel_agent import rivals
        from test_rivals import Network, ME, DIRECT, NOW
        net=Network()
        state=dict(watched={DIRECT:dict(items=[],history=[])},own={},formats={},interval=0)
        rivals.scan(state,lambda end,**q:net.request(google.DATA+end,q,"fake")["items"],net.ch(ME),NOW-3600)
        self.assertEqual(len(net.calls),5)
        self.assertEqual(len(state["launch_samples"]),6)
        self.assertEqual(state["launch_samples"]["a"*10+"0"]["1"]["views"],1200)
