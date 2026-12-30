"""Disposable channels, simulated read-only monitors and local experiments."""
import unittest
from unittest.mock import patch
from datetime import datetime, timedelta, timezone
from copy import deepcopy
import test_pulse118 as fixture
from ultimate_channel_agent import (base, metrics, pulse, performance, app, growth, growth_log, monitor,
                 connection, google, login, evidence, VERSION)
DAY=86400


def period(p,offset=0):
    today=datetime.now(base.tz(p["zone"])).date()
    def entry(i,n):
        return dict(id=str(i)*11,title=["","آموزش دست","داستان پوکر","روانشناسی","درس چهارم","درس پنجم"][i],
                    format="long",views=1200 if i==1 else 600,net=n,gained=n,impressions=2000,ctr=4,
                    avg_pct=63,hours=44,published=(today-timedelta(days=34-i)).isoformat(),
                    first24=150,per1k=None)
    return dict(start=str(today-timedelta(days=29-offset)),end=str(today-timedelta(days=2-offset)),
        source="studio",channel_id=p["channel_id"],items=[entry(i,n) for i,n in enumerate([0,5,4,3,7],1)],
        channel_stats=dict(gained=32,net=26,views=3600,hours=220))


class Desk(unittest.TestCase):
    def setUp(self):
        lab=fixture.Lifecycle()
        self.addCleanup(lab.doCleanups)
        lab.setUp()
        self.lab=lab
        self.p=lab.p
        self.w=period(self.p)
        self.key=metrics.window_key(self.w)
        base.save(base.profile_dir("lab")/"windows"/"growth.json",self.w)
        self.sync()

    def sync(self):
        self.r=app.run("lab","growth",dict(window=self.key))

    def edit(self,op,**d):
        args=dict(expected=self.r["expected"],window=self.key,channel_id=self.p["channel_id"],op=op)
        self.r=app.run("lab","growth_update",dict(args,**d))
        return self.r

    def test_report_and_local_actions(self):
        self.assertEqual(self.r["attribution"]["gap"],7)
        self.assertEqual(self.r["groups"][0]["n"],5)
        self.assertTrue(self.r["top"])
        k=self.r["top"][0]
        self.assertFalse(growth.location(self.p).exists())
        old=self.r["expected"]
        self.edit("accepted",key=k)
        with self.assertRaises(ValueError):self.edit("rejected",key=k,expected=old)
        self.edit("later",key=k,days=1)
        self.assertNotIn(k,self.r["top"])
        self.lab.clock+=DAY
        self.sync()
        self.assertIn(k,self.r["top"])
        self.edit("rejected",key=k)
        self.edit("reset",key=k)
        self.edit("done",key=k,note="Reviewed")
        self.assertEqual(growth.book(self.p)["actions"][k]["note"],"Reviewed")
        self.assertEqual(len(growth.book(self.p)["audit"]),5)
        self.assertFalse(self.lab.calls)

    def test_goal_boundaries_and_disjoint_channel(self):
        for d in (dict(target=0),dict(target=True),dict(days=4),dict(channel_id="foreign"),dict(online=True)):
            with self.assertRaises(ValueError):self.edit("goal",**dict(dict(days=30,target=800),**d))
        self.edit("goal",days=30,target=850)
        self.assertEqual(self.r["outlook"]["target"],850)
        with self.assertRaises(ValueError):growth.book(dict(self.p,channel_id="bad"))
        with self.assertRaises(ValueError):app.run("lab","growth",dict(online=True))

    def test_experiment_confirm_and_measure(self):
        k=next(x["key"] for x in self.r["actions"] if x["kind"]=="yield")
        opts=dict(metric="per1k",target=1,hypothesis="Updated outro",key=k)
        self.edit("accepted",key=k)
        with self.assertRaises(ValueError):self.edit("experiment_start",**opts)
        self.edit("experiment_start",confirmed=True,**opts)
        trial=self.r["experiments"][0]
        self.assertEqual(trial["growthKey"],k)
        self.assertEqual(trial["baseline"],0)
        self.assertNotIn("candidate",trial)
        with self.assertRaises(ValueError):self.edit("experiment_finish",trial=trial["id"])
        with self.assertRaises(ValueError):self.edit("done",key=k,note="too soon")
        follow=period(self.p,30)
        follow["items"][0]["gained"]=3
        base.save(base.profile_dir("lab")/"windows"/"later.json",follow)
        class Future(datetime):
            @classmethod
            def now(cls,zone):
                return datetime.now(zone)+timedelta(days=31)
        with patch.object(performance,"datetime",Future):
            self.sync()
            self.assertTrue(self.r["experiments"][0]["candidate"]["reached"])
            self.edit("experiment_finish",trial=trial["id"])
            self.assertEqual(self.r["experiments"][0]["result"]["delta"],2.5)
            self.edit("reset",key=k)
            self.assertEqual(next(x for x in self.r["actions"] if x["key"]==k)["state"],"open")

    def test_cancellation_releases_manual_action(self):
        k=next(x["key"] for x in self.r["actions"] if x["kind"]=="yield")
        self.edit("accepted",key=k)
        self.edit("experiment_start",confirmed=True,metric="per1k",target=1,hypothesis="Updated outro",key=k)
        self.edit("experiment_cancel",trial=self.r["experiments"][0]["id"])
        self.edit("done",key=k,note="Decided after review")
        self.assertEqual(next(x for x in self.r["actions"] if x["key"]==k)["state"],"done")

    def test_partial_api_can_explicitly_use_same_dates_studio(self):
        partial=dict(self.w,days_with_data=10,source="api",daily=[],api_version=2)
        base.save(base.profile_dir("lab")/"windows"/"partial.json",partial)
        studio=self.key
        self.key=metrics.window_key(partial)
        self.sync()
        k=next(x["key"] for x in self.r["actions"] if x["kind"]=="yield")
        self.edit("accepted",key=k)
        rev=self.r["alternatives"][studio]["revision"]
        args=dict(metric="per1k",target=1,hypothesis="Updated outro",key=k,confirmed=True)
        with self.assertRaises(ValueError):self.edit("experiment_start",**args)
        with self.assertRaises(ValueError):self.edit("experiment_start",**args,baseline=studio,baselineRevision="old")
        self.edit("experiment_start",**args,baseline=studio,baselineRevision=rev)
        self.assertEqual(self.r["experiments"][0]["source"],"studio")
        self.assertEqual(self.r["experiments"][0]["growthKey"],k)

    def test_local_export_and_daily(self):
        self.edit("export")
        path=base.profile_dir("lab")/"reports"
        self.assertTrue((path/self.r["report"]).exists())
        self.lab.command("settings",**self.lab.config)
        growth.daily(self.p,self.lab.clock)
        growth.daily(self.p,self.lab.clock+600)
        self.assertEqual(len(list(path.glob("Morning-*.md"))),1)
        self.sync()
        self.assertTrue(self.r["monitor"]["morning"])
        report=app.run("lab","read_report",dict(name=self.r["monitor"]["morning"]))
        self.assertIn(self.r["window"],report)
        self.assertFalse(self.lab.calls)

    def test_receipts_and_recovery(self):
        self.lab.command("settings",**self.lab.config)
        data=pulse.book(self.p)
        with patch.object(evidence,"check_releases",side_effect=google.Offline("network")):
            monitor.refresh(self.p,data,self.lab.clock)
        self.assertEqual(data["runtime"]["releasesNext"],self.lab.clock+120)
        nxt=self.lab.clock+121
        monitor.refresh(self.p,data,nxt)
        monitor.refresh(self.p,data,nxt+60,force=True)
        log=growth_log.summary(self.p,data,nxt+60)
        self.assertEqual(log["total"],3)
        self.assertEqual(log["runs"][-1]["errors"]["releases"],"offline")
        self.assertNotIn("releases",log["errors"])
        self.assertEqual(log["change"]["views"],0)
        self.assertFalse(log["legacy"])
        self.assertNotIn("session",str(log))
        self.assertIsNone(google.monitor_counts.get())

    def test_handoff_preserves_schedule(self):
        self.lab.command("settings",**self.lab.config)
        data=pulse.book(self.p)
        data["runtime"].update(session="older",beat=self.lab.clock,releasesNext=self.lab.clock+345)
        pulse.save(self.p,data)
        d=dict(op="upgrade",channel_id=self.p["channel_id"],online=True,confirmed=True)
        with patch.object(connection,"status",return_value=dict(connected=True)),patch.object(monitor.subprocess,"Popen") as start:
            with self.assertRaises(ValueError):login.configure(self.p,dict(d,confirmed=False))
            login.configure(self.p,d)
            with self.assertRaises(ValueError):login.configure(self.p,d)
            start.assert_called_once()
        rt=pulse.book(self.p)["runtime"]
        self.assertEqual(rt["workerVersion"],VERSION)
        self.assertEqual(rt["releasesNext"],self.lab.clock+345)
        self.assertFalse(monitor.step("lab","older",self.lab.clock+30))
        self.assertFalse(self.lab.calls)

    def test_optional_login_not_implicit(self):
        d=dict(op="login",channel_id=self.p["channel_id"],enabled=True)
        with patch.object(login,"change") as change:
            with self.assertRaises(ValueError):login.configure(self.p,d)
            change.assert_not_called()
            self.assertFalse(pulse.book(self.p).get("login"))
            login.configure(self.p,dict(d,confirmed=True))
            self.assertTrue(pulse.book(self.p)["login"])
            login.configure(self.p,dict(d,confirmed=True,enabled=False))
            self.assertFalse(pulse.book(self.p)["login"])

    def test_signin_handles_recent_heartbeat_after_restart(self):
        self.lab.command("settings",**self.lab.config)
        data=pulse.book(self.p)
        data["runtime"].update(session="older",started=self.lab.clock,beat=self.lab.clock)
        pulse.save(self.p,data)
        def advance(seconds):
            self.lab.clock+=seconds
        with patch.object(login,"available",return_value=True),patch.object(login,"enabled",return_value=True), \
             patch.object(connection,"status",return_value=dict(connected=True)), \
             patch.object(login.time,"sleep",side_effect=advance),patch.object(monitor.subprocess,"Popen") as start:
            login.resume(self.p)
            start.assert_called_once()
            def tick(seconds):
                advance(seconds)
                copy=pulse.book(self.p)
                copy["runtime"]["beat"]=self.lab.clock
                pulse.save(self.p,copy)
            with patch.object(login.time,"sleep",side_effect=tick):
                login.resume(self.p)
                start.assert_called_once()

    def test_traffic_and_experiment_warnings(self):
        self.assertIsNone(growth.traffic({}))
        data=dict(breakdowns=dict(traffic=[dict(insightTrafficSourceType="A",views=18),dict(insightTrafficSourceType="B",views=4)]))
        self.assertEqual(growth.traffic(data),dict(name="A",views=18,total=22))


class Mathematics(unittest.TestCase):
    def test_changes_only_on_intersection(self):
        self.assertEqual(growth_log.delta(dict(at=44,points={"1":100,"2":50}),dict(at=34,points={"2":60,"3":25}))["views"],-10)
        self.assertIsNone(growth_log.delta(dict(at=44,points={"1":100}),dict(at=34,points={"2":60}))["views"])

    def test_scenarios_gaps_losses_and_stale(self):
        now=datetime(2026,12,28,tzinfo=timezone.utc)
        nowCount=dict(subscribers=440,at=now.timestamp())
        rows=[dict(day=str((now-timedelta(days=i)).date()),net=2,hours=1) for i in range(25,0,-1)]
        out=growth.outlook(rows,nowCount,500,30,now)
        self.assertTrue(out["ready"])
        self.assertEqual(out["scenarios"][0]["dates"][0]["days"],30)
        self.assertEqual(out["scenarios"][2]["hours"],30)
        self.assertFalse(growth.outlook(rows[-13:],nowCount,500,30,now)["ready"])
        self.assertFalse(growth.outlook(rows,dict(nowCount,at=0),500,30,now)["ready"])
        self.assertFalse(growth.outlook(rows[:-9],nowCount,500,30,now)["ready"])
        self.assertFalse(growth.outlook(rows,dict(nowCount,subscribers=None),500,30,now)["ready"])
        rows[-5]["net"]=None
        self.assertEqual(growth.outlook(rows,nowCount,500,30,now)["used"],4)
        for v in rows:v["net"]=-2
        self.assertIsNone(growth.outlook(rows,nowCount,500,30,now)["scenarios"][0]["dates"][0]["date"])

    def test_no_double_count_and_no_interpolation(self):
        w=dict(source="api",start="2026-01-01",end="2026-01-04",observed="2026-01-06",daily=[
            dict(day="2026-01-01",views=5),dict(day="2026-01-03",views=10)])
        old=dict(w,observed="2026-01-05",daily=[dict(day="2026-01-03",views=8)])
        self.assertEqual([x["views"] for x in growth.series([w,old],"2026-01-05")],[5,None,10])

    def test_missing_and_no_false_zero(self):
        self.assertIsNone(growth.attribution(dict(items=[dict(net=None)],channel_stats=dict(net=20)))["gap"])
        self.assertIsNone(growth.cohort([dict(views=400,gained=None)])["per1k"])
        self.assertIsNone(growth.cohort([dict(views=40,gained=1)])["per1k"])

    def test_diagnoses_separated(self):
        stat=lambda x:dict(n=5,median=10,ratio=x)
        v=dict(ambiguous=False,format="long",views=500,gained=6,impressions=800,ctr=2,avg_pct=30,
               bench=dict(ctr=stat(.5),views=stat(2),avg_pct=stat(.5),per1k=stat(.5)),per1k=2)
        kinds=lambda:[x["kind"] for x in growth.evaluate(v)[0]]
        self.assertIn("cover",kinds())
        self.assertIn("yield",kinds())
        v["format"]="short"
        self.assertNotIn("cover",kinds())
        v.update(format="long",curve=dict(markers={"30":40}))
        v["bench"]["ctr"]=stat(1.3)
        self.assertIn("hook",kinds())
        v["views"]=35
        self.assertFalse(kinds())
