"""An unavailable channel must not lock every other local workspace."""
from pathlib import Path
from unittest import TestCase
from unittest.mock import patch
from tempfile import TemporaryDirectory
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/".agents/skills/ultimate-channel-agent/scripts"))
from ultimate_channel_agent import app,base,rehearsal


class Inventory(TestCase):
    def setUp(self):
        lab=TemporaryDirectory()
        self.addCleanup(lab.cleanup)
        home=patch.object(base,"HOME",Path(lab.name).resolve())
        home.start()
        self.addCleanup(home.stop)

    def test_bad_entries_are_isolated_and_not_exposed(self):
        p=base.set_profile("good",{"name":"Sample"},True)
        base.save(base.profile_dir("lost")/"previous.json","not a profile")
        base.save(base.profile_dir("demo")/"profile.json",'[{"private":"incomplete')
        base.save(base.profile_dir("mixed")/"profile.json",dict(p,slug="elsewhere"))
        base.save(base.profile_dir("list")/"profile.json",["only a list"])
        before={k:k.read_bytes() for k in base.HOME.rglob("*.json")}
        app.seed()
        self.assertEqual(app.run("good","list"),[p])
        report=app.run("good","list",dict(inventory=True))
        self.assertEqual({x["slug"]:x["reason"] for x in report["unavailable"]},
                       dict(demo="invalid",lost="missing",mixed="invalid",list="invalid"))
        self.assertNotIn("private",str(report))
        self.assertEqual("good",app.run("good","dashboard")["profile"]["slug"])
        for slug in ("demo","lost","mixed","list"):
            with self.assertRaises(ValueError):base.set_profile(slug,{},True)
        self.assertEqual(before,{k:k.read_bytes() for k in base.HOME.rglob("*.json")})

    def test_unusable_fields_do_not_prevent_switching(self):
        for i,bad in enumerate([{"wpm":False},{"zone":4},{"topics":{}},{"topics":[0]},
                               {"channel_id":"invalid"},{"name":[]},{"lang":"bad"},{"zone":"wrong/zone"}]):
            slug="bad"+str(i)
            base.save(base.profile_dir(slug)/"profile.json",dict(base.profile_defaults(slug),**bad))
        self.assertEqual([],base.profiles())
        self.assertEqual(8,len(base.profile_inventory()["unavailable"]))
        base.set_profile("normal",dict(topics="one,two"),True)
        self.assertEqual(base.profiles()[0]["topics"],["one","two"])

    def test_demo_without_marker_is_never_reseeded(self):
        lost=base.profile_dir("demo")/"archive.json"
        base.save(lost,"leave this alone")
        app.seed()
        self.assertEqual([lost],list(lost.parent.iterdir()))
        session=rehearsal.Session()
        report=session.call(app.run,"demo","list",{"inventory":True})
        temp=report["profiles"][0]
        self.assertEqual("missing",report["unavailable"][0]["reason"])
        self.assertTrue(session.call(app.run,temp["slug"],"dashboard",{})["blankRehearsal"])
        self.assertEqual("leave this alone",lost.read_text())

    def test_one_io_failure_only_skips_affected_profile(self):
        for slug in ("first","other"):base.set_profile(slug,{},True)
        read=base.read
        def unreadable(path,default=None):
            if path.parent.name=="first":raise PermissionError("hidden")
            return read(path,default)
        with patch.object(base,"read",unreadable):
            state=base.profile_inventory()
            self.assertEqual(state["unavailable"],[dict(slug="first",reason="unreadable")])
            self.assertEqual([p["slug"] for p in state["profiles"]],["other"])
        self.assertEqual(len(base.profiles()),2)

    def test_unlinked_practice_keeps_the_saved_profile(self):
        base.set_profile("local",dict(name="Local studio"),True)
        session=rehearsal.Session()
        report=session.call(app.run,"local","dashboard",{})
        self.assertTrue(report["blankRehearsal"])
        self.assertFalse(report["temporaryProfile"])
        self.assertEqual(report["profile"]["name"],"Local studio")

    def test_edit_preserves_but_never_returns_foreign_properties(self):
        p=base.set_profile("lab",dict(name="Channel"),True)
        path=base.profile_dir("lab")/"profile.json"
        extra={"future":{"unrecognized":[1,2,"secret marker"]}}
        base.save(path,{**p,**extra})
        r=app.run("lab","profile",dict(expected_profile=p,brand="new",future={},unrelated=True))
        self.assertEqual(r,dict(p,brand="new"))
        self.assertEqual(base.read(path),{**r,**extra})
        self.assertEqual(base.get_profile("lab"),r)
        self.assertNotIn("marker",str(base.profile_inventory()))
        before=path.read_bytes()
        with self.assertRaises(base.ProfileChanged) as stale:
            app.run("lab","profile",dict(expected_profile=p,voice="stale"))
        self.assertEqual(stale.exception.snapshot,r)
        self.assertEqual(before,path.read_bytes())

    def test_invalid_edit_never_damages_existing_profile(self):
        p=base.set_profile("lab",{},True)
        path=base.profile_dir("lab")/"profile.json"
        before=path.read_bytes()
        for bad in [dict(wpm=135.2),dict(name=0),dict(channel_id=None),dict(lang=[]),
                    dict(topics={"a":1}),dict(topics=[None]),dict(wpm=None)]:
            with self.assertRaises(ValueError):base.set_profile("lab",bad)
            self.assertEqual(path.read_bytes(),before)
        self.assertEqual(base.set_profile("lab",dict(wpm="۱۳۵",expected_profile=p)),p)
