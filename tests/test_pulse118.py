"""Offline release lifecycle. Fixtures are in a disposable, isolated channel."""
import unittest
from unittest.mock import patch
from datetime import datetime,timezone
from copy import deepcopy
import test_hub115 as fixtures
from ultimate_channel_agent import app,base,decisions,evidence,forecast,google,monitor,performance,pulse,rivals
DAY=86400
VID="x"*11


def stamp(t):
    return datetime.fromtimestamp(t,timezone.utc).isoformat()


class Lifecycle(unittest.TestCase):
    reader=fixtures.DataCenter.reader
    call=fixtures.DataCenter.call
    start=fixtures.DataCenter.start
    public=fixtures.DataCenter.public

    def setUp(self):
        fixtures.DataCenter.setUp(self)
        self.t0=self.clock
        self.options=dict(channel_id=self.cid,scope="direct",goal="subscribers")
        self.config=dict(minutes=30,analytics=0,hour=0,zone="UTC",daily=True)
        self.controls=[dict(id=str(n)*11,title="test "+str(n),format="long",published=stamp(self.clock-DAY),
                            gained=n,views=1000,first24=100*n) for n in (3,5,7)]
        self.window(0,self.controls)

    def window(self,num,items):
        end=self.t0+(10*num-1)*DAY
        items=[dict(dict(impressions=None,ctr=None,hours=None,net=None,avg_pct=None,per1k=None),**row) for row in items]
        base.save(base.profile_dir("lab")/"windows"/(str(num)+".json"),
                  dict(source="studio",channel_id=self.cid,items=items,start=stamp(end-27*DAY)[:10],end=stamp(end)[:10]))

    def command(self,op,**d):
        args=dict(self.options,expected=pulse.book(self.p)["revision"],op=op)
        result=self.call("pulse_update",**dict(args,**d))
        return result["pulse"]

    def upload(self):
        title=pulse.book(self.p)["days"][0]["picks"][0]["title"]
        self.clock=self.t0+11*DAY
        pub=self.t0+DAY
        self.subject=dict(id=VID,title=title,format="long",published=stamp(pub),gained=9,views=1000,first24=820)
        self.window(1,[*self.controls,self.subject])
        cache=evidence.book(self.p)
        evidence.record(self.p,cache,dict(id=VID,channel="Test",own=True),
            dict(cid=self.cid,at=self.clock,title=title,views=1210,duration=530,published=pub))
        evidence.save(self.p,cache)

    def test_daily_stable_and_automatic(self):
        self.command("settings",**self.config)
        pulse.local_tick(self.p,self.clock)
        prev=pulse.book(self.p)
        self.assertEqual(len(prev["days"]),1)
        self.assertEqual(prev["days"][0]["origin"],"daily")
        pulse.local_tick(self.p,self.clock+60)
        self.assertEqual(prev,pulse.book(self.p))
        self.clock+=DAY
        pulse.local_tick(self.p,self.clock)
        cur=pulse.book(self.p)
        self.assertEqual(cur["days"][0],prev["days"][0])
        self.assertEqual(len(cur["days"]),2)
        self.assertFalse(self.calls)

    def test_capture_is_not_a_manual_forecast(self):
        result=self.command("capture")
        self.assertTrue(result["history"][0]["picks"])
        self.assertFalse(decisions.book(self.p)["projects"])
        with self.assertRaises(ValueError):self.command("capture")
        with self.assertRaises(ValueError):self.command("capture",expected=0)
        self.assertFalse(self.call("hub",goal="views")["pulse"]["history"])

    def test_review_and_audited_correction(self):
        snap=self.command("capture")
        pick=snap["history"][0]["picks"][0]
        self.upload()
        page=self.call("hub")["pulse"]
        self.assertEqual(page["pending"][0]["matches"][0]["score"],100)
        self.assertEqual(page["graded"],0)
        linked=self.command("link",video=VID,pick=pick["id"])
        self.assertEqual(linked["graded"],1)
        self.assertEqual(linked["linked"][0]["result"]["ratio"],1.8)
        self.assertEqual(self.command("unlink",video=VID)["graded"],0)
        self.assertFalse(self.command("skip",video=VID)["pending"])
        self.assertTrue(self.command("unlink",video=VID)["pending"])
        self.assertEqual(len(pulse.book(self.p)["audit"]),4)

    def test_near_never_scores(self):
        self.options["goal"]="views"
        pick=self.command("capture")["history"][0]["picks"][0]
        self.upload()
        self.subject.pop("first24")
        self.window(1,[*self.controls,self.subject])
        data=evidence.book(self.p)
        performance.observe(data["launch"],VID,self.t0+DAY,self.t0+DAY*2-30,820,"hub")
        evidence.save(self.p,data)
        result=self.command("link",video=VID,pick=pick["id"])
        self.assertEqual(result["linked"][0]["result"]["state"],"exact")
        self.subject["first24"]=821
        self.window(1,[*self.controls,self.subject])
        updated=self.command("regrade")
        self.assertEqual(updated["graded"],1)
        self.assertEqual(updated["linked"][0]["result"]["parts"][0]["median"],500)

    def test_wrong_profile_settings_and_online_flags(self):
        for d in (dict(channel_id="foreign"),dict(expected=44),dict(online=True)):
            with self.assertRaises(ValueError):self.command("capture",**d)
        with self.assertRaises(ValueError):self.command("refresh")
        with self.assertRaises(ValueError):self.command("start",**self.config)
        with self.assertRaises(ValueError):self.command("settings",**dict(self.config,minutes=1))
        self.assertFalse(pulse.path(self.p).exists())
        self.assertFalse(self.calls)

    def test_hidden_and_preexisting_not_offered(self):
        pick=self.command("capture")["history"][0]["picks"][0]
        self.upload()
        for change in (dict(published=self.t0),dict(unavailable=True),dict(cid="another"),dict(own=False)):
            data=evidence.book(self.p)
            row=deepcopy(data["items"][VID])
            data["items"][VID].update(change)
            evidence.save(self.p,data)
            with self.assertRaises(ValueError):self.command("link",video=VID,pick=pick["id"])
            data["items"][VID]=row
            evidence.save(self.p,data)
        self.assertFalse(self.calls)

    def test_release_refresh_and_ack(self):
        self.command("settings",**self.config)
        result=self.command("refresh",online=True)
        self.assertEqual([x[0] for x in self.calls],["playlistItems","videos"])
        self.assertTrue(result["runtime"]["releasesAt"])
        self.assertTrue(result["alerts"])
        alert=result["alerts"][0]
        marked=self.command("ack",alert=alert["id"])
        self.assertTrue(any(x["id"]==alert["id"] and x["read"] for x in marked["alerts"]))
        self.assertFalse(evidence.book(self.p)["tracking"].get("enabled"))

    def test_worker_stops_and_reserves_slots(self):
        with patch("ultimate_channel_agent.connection.status",return_value=dict(connected=True)),patch("ultimate_channel_agent.monitor.subprocess.Popen") as proc:
            reply=self.command("start",online=True,**self.config)
            self.assertEqual(reply["status"],"running")
            self.assertNotIn("session",reply["runtime"])
            proc.assert_called_once()
            with self.assertRaises(ValueError):self.command("start",online=True,**self.config)
        token=pulse.book(self.p)["runtime"]["session"]
        self.assertFalse(monitor.step("lab","different",self.clock))
        self.assertTrue(monitor.step("lab",token,self.clock))
        self.assertTrue(monitor.step("lab",token,self.clock+35))
        self.assertEqual(len(self.calls),2)
        self.command("stop")
        self.assertFalse(monitor.step("lab",token,self.clock+90))
        self.assertTrue(pulse.book(self.p)["days"])

    def test_quota_and_expired(self):
        for exc,error in [(google.GoogleError(403,"test","quotaExceeded"),"quota"),(google.AccessExpired(),"account")]:
            data=pulse.book(self.p)
            data["runtime"]["session"]="worker"
            with patch.object(evidence,"check_releases",side_effect=exc),patch.object(monitor.sync_service,"refresh") as fetch:
                monitor.refresh(self.p,data,self.clock)
                self.assertEqual(data["runtime"]["releasesError"],error)
                self.assertGreaterEqual(data["runtime"]["releasesNext"],self.clock+3600)
                fetch.assert_not_called()
        self.assertNotIn("session",data["runtime"])

    def test_refresh_analytics_uses_existing_read_path(self):
        with patch.object(monitor.sync_service,"refresh",return_value={"as_of":"2026-01-03"}) as api:
            view=self.command("refresh",online=True)
            api.assert_called_once_with(self.p,days=28,compare=False)
            self.assertEqual(view["runtime"]["asOf"],"2026-01-03")

    def test_disconnect_also_stops_worker(self):
        from ultimate_channel_agent import connection
        data=pulse.book(self.p)
        data["runtime"].update(session="worker",beat=self.clock)
        pulse.save(self.p,data)
        connection.disconnect(self.p)
        self.assertEqual(pulse.status(pulse.book(self.p),self.clock),"off")
        self.assertFalse(monitor.step("lab","worker",self.clock+300))
        self.assertFalse(self.calls)

    def test_withdrawn_upload_cannot_be_matched_and_can_be_unlinked(self):
        pick=self.command("capture")["history"][0]["picks"][0]
        self.upload()
        self.command("link",video=VID,pick=pick["id"])
        for privacy in ("private","unlisted"):
            data=evidence.book(self.p)
            data["items"][VID]["unavailable"]=False
            def reader(endpoint,**kw):
                if endpoint=="playlistItems":
                    return [dict(contentDetails=dict(videoId=VID))]
                return [dict(id=VID,snippet=dict(channelId=self.cid),status=dict(privacyStatus=privacy))]
            with patch.object(rivals,"get_reader",return_value=(reader,self.mine)):
                evidence.check_releases(self.p,data,self.clock)
            self.assertTrue(data["items"][VID]["unavailable"])
            evidence.save(self.p,data)
        self.assertTrue(self.call("hub")["pulse"]["linked"])
        self.assertFalse(self.command("unlink",video=VID)["linked"])
        with self.assertRaises(ValueError):
            self.command("link",video=VID,pick=pick["id"])
        self.assertFalse(self.call("hub")["pulse"]["pending"])

    def test_old_upload_cannot_be_skipped(self):
        self.command("capture")
        self.upload()
        data=evidence.book(self.p)
        data["items"][VID]["published"]=self.t0-1
        evidence.save(self.p,data)
        with self.assertRaises(ValueError):
            self.command("skip",video=VID)
        self.assertFalse(pulse.book(self.p)["links"])

    def test_immutable_profile(self):
        self.command("capture")
        with self.assertRaises(ValueError):pulse.book(dict(self.p,channel_id="bad"))
        with monitor.lock():
            with self.assertRaises(ValueError):
                with monitor.lock(0):pass


class Model(unittest.TestCase):
    def test_sufficiency_and_caps(self):
        items=dict(links={})
        for i in range(6):
            stat=pulse.calibration(items,"views","direct")
            self.assertFalse(stat["ready"])
            items["links"][str(i)]=dict(goal="views",scope="direct",above=i<3,result=dict(state="graded",ratio=2,at=i))
        self.assertEqual(pulse.calibration(items,"views","direct")["delta"],5)
        self.assertEqual(pulse.calibration(items,"watch","direct")["delta"],0)
        self.assertEqual(pulse.calibration(items,"views","reference")["delta"],0)
        for x in items["links"].values():x["result"]["ratio"]=.2
        self.assertEqual(pulse.calibration(items,"views","direct")["delta"],-5)

    def test_milestones_no_interpolation(self):
        stamp=9000000
        data={"items":{"v":dict(own=True,published=stamp)}}
        for h in performance.TARGETS:
            now=stamp+h*3600-290
            self.assertEqual(monitor.next_read(data,now,360),stamp+h*3600)
        self.assertEqual(len(performance.TARGETS),7)

    def test_surge_drop_and_small_samples(self):
        uploads={str(i):dict(id=str(i),title=str(i),published=9000000+i,format="long") for i in range(4)}
        for count,kind in [(200,"surge"),(50,"drop")]:
            samples={k:{"24":dict(views=100 if k!="3" else count,approximate=False)} for k in uploads}
            alerts,counts,due=pulse.insights(uploads,samples,9000000+DAY+10)
            self.assertIn(kind,[x["kind"] for x in alerts])
            self.assertEqual(counts["exact"],4)
            self.assertEqual(due["hours"],48)
            samples["1"]["24"]["approximate"]=True
            self.assertNotIn(kind,[x["kind"] for x in pulse.insights(uploads,samples,9000000+DAY+10)[0]])

    def test_dates_and_prior_ids(self):
        day=dict(at=20,known=["old"])
        for pub in (19,20,20+28*DAY+1):
            self.assertFalse(pulse.allowed(day,dict(id="new",published=pub)))
        self.assertFalse(pulse.allowed(day,dict(id="old",published=50)))
        self.assertTrue(pulse.allowed(day,dict(id="new",published=21)))
