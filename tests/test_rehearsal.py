"""An isolated practice server cannot modify the real production board or export."""
from unittest import TestCase
from unittest.mock import patch
import test_production as fixtures
from ultimate_channel_agent import app,base,production,rehearsal,server


class Practice(TestCase):
    def setUp(self):
        lab=fixtures.Work()
        self.addCleanup(lab.doCleanups)
        lab.setUp()
        self.lab=lab
        self.p=lab.p
        self.s=rehearsal.Session()

    def call(self,action,**kw):
        return self.s.call(app.run,"lab",action,kw)

    def test_read_only_totals(self):
        new=self.call("dashboard")
        self.assertIsNone(new["connection"])
        self.assertEqual(set(new["review_totals"]),{"current","observations"})
        with patch.object(base,"save",side_effect=AssertionError):
            data=self.call("review_counters",channel_id=self.p["channel_id"])
            self.assertEqual(set(data),{"current","observations","channel_id"})
        with self.assertRaises(ValueError):self.call("review_counters",channel_id="other")
        for action in ("restore","export","analyze","yt_status","yt_refresh","catalog_refresh"):
            with self.assertRaisesRegex(ValueError,"Unavailable in rehearsal"):self.call(action)

    def test_memory_only_separate_from_disk_and_other_servers(self):
        self.lab.update("new",fields=self.lab.fields)
        before=production.path(self.p).read_bytes()
        self.assertTrue(self.call("dashboard")["rehearsal"])
        self.assertFalse(self.call("production")["cards"])
        data=self.call("production_update",op="new",fields=dict(self.lab.fields,title="Practice"),
                       channel_id=self.p["channel_id"],expected=0)
        data["cards"][0]["title"]="changed"
        self.assertEqual(self.call("production")["cards"][0]["title"],"Practice")
        self.assertFalse(rehearsal.Session().call(app.run,"lab","production",{})["cards"])
        self.assertEqual(self.lab.call("production")["cards"][0]["title"],"A sample")
        self.assertEqual(before,production.path(self.p).read_bytes())
        self.assertIsNone(rehearsal.ACTIVE.get())
        self.assertFalse(self.lab.lab.calls)

    def test_actions_that_need_disk_or_network_not_available(self):
        for action,args in [("refresh",{}),("profile",{}),("radar_scout",{}),
                            ("radar",dict(online=True)),("production_preview",dict(copy="any")),
                            ("production_copies",{}),("growth_monitor",{}),("pulse_update",{})]:
            with self.assertRaises(ValueError):self.call(action,**args)
        for op in ("calendar","editing_kit","export","backup","recover","timed_srt"):
            with self.assertRaises(ValueError):self.call("production_update",op=op)
        target=base.profile_dir("lab")/"should-not-exist.json"
        def accidental_write(*_):base.save(target,{"test":True})
        with self.assertRaises(ValueError):self.s.call(accidental_write,"lab","production",{})
        self.assertFalse(target.exists())
        self.assertIsNone(rehearsal.ACTIVE.get())

    def test_guide_steps_survive_reload_but_not_server_stop(self):
        cid=self.p["channel_id"]
        args=dict(step="accounting",done=True,channel_id=cid)
        with patch.object(base,"save",side_effect=AssertionError):
            a=self.call("review_guide",**args)
            a["done"].clear()
            self.call("review_guide",**dict(args,step="audience"))
            self.assertEqual(self.call("dashboard")["guide"]["done"],["accounting","audience"])
            for edit in (dict(step="bogus"),dict(done=1),dict(channel_id="foreign"),dict(online=True)):
                with self.assertRaises(ValueError):self.call("review_guide",**{**args,**edit})
            self.call("review_guide",**dict(args,done=False))
            self.assertEqual(self.call("dashboard")["guide"]["done"],["audience"])
            s=rehearsal.Session()
            self.assertEqual(s.call(app.run,"lab","dashboard",{})["guide"]["done"],[])
            self.assertNotIn("guide",self.lab.call("dashboard"))

    def test_standalone_review_has_no_scheduler(self):
        with patch.object(server.LocalServer,"serve_forever"),patch.object(server.threading.Thread,"start") as launch:
            server.serve(0,browser=False,review_page=True)
        launch.assert_not_called()

    def test_fresh_home_practice_can_write_in_memory_only(self):
        from tempfile import TemporaryDirectory
        from pathlib import Path
        with TemporaryDirectory() as root,patch.object(base,"HOME",Path(root).resolve()),patch.object(app,"HOME",Path(root).resolve()):
            session=rehearsal.Session()
            a=session.call(app.run,"demo","list",{})[0]
            key=a["slug"]
            self.assertTrue(session.call(app.run,key,"dashboard",{})["blankRehearsal"])
            self.assertEqual(session.call(app.run,key,"production",{})["revision"],0)
            session.call(app.run,key,"production_update",dict(op="new",channel_id="",expected=0,
                         fields=dict(format="long",title="First project")))
            self.assertEqual(session.call(app.run,key,"production",{})["cards"][0]["title"],"First project")
            self.assertEqual(session.call(app.run,key,"list",{})[0]["slug"],key)
            other=rehearsal.Session()
            b=other.call(app.run,"demo","list",{})[0]
            self.assertNotEqual(b["slug"],key)
            self.assertEqual(other.call(app.run,b["slug"],"production",{})["cards"],[])
            self.assertEqual(list(Path(root).rglob("*")),[])
            with self.assertRaises(ValueError):
                session.call(app.run,key,"production_update",dict(op="export"))
            base.profile_dir(key).mkdir(parents=True)
            with self.assertRaises(ValueError):session.call(app.run,key,"production",{})

    def test_two_profile_sessions_remain_independent(self):
        base.set_profile("lab2",dict(name="Second channel"),create=True)
        profiles=self.call("list")
        self.assertIn("lab2",[v["slug"] for v in profiles])
        self.assertIsNone(self.s.blank)
        self.call("production_update",op="new",fields=self.lab.fields,channel_id=self.p["channel_id"],expected=0)
        self.assertEqual(self.s.call(app.run,"lab2","production",{})["cards"],[])
        self.assertEqual(len(self.call("production")["cards"]),1)

    def test_title_index_cannot_show_real_projects_or_raw_text(self):
        cid=self.p["channel_id"]
        self.lab.update("new",fields=self.lab.fields)
        args=dict(channel_id=cid,section="projects")
        self.assertEqual(self.call("production_index",**args),[])
        project=self.lab.call("production_index",**args)[0]
        self.assertEqual(set(project),{"id","title","format","stage"})
        releases=self.call("production_index",channel_id=cid,section="uploads")
        self.assertTrue(releases)
        self.assertEqual(set(releases[0]),{"id","title","format"})
        self.call("production_update",op="new",fields=dict(self.lab.fields,title="Practice only"),channel_id=cid,expected=0)
        self.assertEqual(self.call("production_index",**args)[0]["title"],"Practice only")
        self.assertEqual(self.lab.call("production_index",**args)[0],project)
        with self.assertRaises(ValueError):self.call("production_index",section="projects",channel_id="other")
        with self.assertRaises(ValueError):self.call("production_index",section="all",channel_id=cid)
