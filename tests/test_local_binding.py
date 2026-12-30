"""Onboarding an offline-only creator without writing to other profiles."""
from pathlib import Path
from unittest import TestCase
from unittest.mock import patch
import test_production as fixtures
from ultimate_channel_agent import app,base,production,rehearsal,scratchpad


class Binding(TestCase):
    def setUp(self):
        lab=fixtures.Work()
        self.addCleanup(lab.doCleanups)
        lab.setUp()
        self.home=base.set_profile("fresh",dict(name="Home lessons",topics=["زاویه دید"],lang="fa"),create=True)
        self.file=production.path(self.home)
        self.temp=scratchpad.path(self.home)
        out=self.call("production_update",op="new",expected=0,channel_id="",fields=lab.fields)
        self.uid=out["cards"][0]["id"]
        self.backup=self.call("production_update",op="backup",expected=1,channel_id="")["copy"]
        self.call("production_scratch",channel_id="",op="save",revision=0,expected=1,id=self.uid,fields=lab.fields)
        self.raw=self.file.read_bytes()
        self.cid="UC"+"R"*22
        self.p=base.set_profile("fresh",dict(channel_id=self.cid))

    def call(self,action,**kw):
        return app.run("fresh",action,kw)

    def transfer(self,q,**extra):
        req=dict(kind=q["kind"],channel_id=self.cid,confirmed=True,proof=q["proof"])
        return self.call("production_bind",**dict(req,**extra))

    def test_confirm_separate_files_and_preserve_sources(self):
        self.assertTrue(self.call("decision_agenda")["production"]["pending"])
        screen=self.call("production")
        self.assertTrue(screen["rescue"])
        q=screen["binding"]
        self.assertEqual((q["kind"],q["titles"],q["channel"]),("board",["A sample"],self.cid))
        self.assertEqual(self.raw,self.file.read_bytes())
        raw_temp=self.temp.read_bytes()
        a=self.transfer(q)
        self.assertEqual(Path(a["preserved"]).read_bytes(),self.raw)
        desk=self.call("production")
        self.assertEqual(desk["cards"][0]["id"],self.uid)
        self.assertEqual(desk["revision"],2)
        self.assertEqual(self.temp.read_bytes(),raw_temp)
        b=self.transfer(desk["scratch"]["binding"])
        self.assertEqual(Path(b["preserved"]).read_bytes(),raw_temp)
        self.assertEqual(self.call("production")["scratch"]["items"][0]["mode"],"edit")
        self.assertEqual(base.read(self.file)["channel"],self.cid)
        preview=self.call("production_preview",copy=self.backup)
        self.assertTrue(preview["unassigned"])
        self.assertEqual(preview["same"],1)
        with self.assertRaises(ValueError):self.transfer(q)

    def test_no_adoption_after_changes_or_without_confirmation(self):
        q=self.call("production")["binding"]
        for opts in [dict(confirmed=1),dict(channel_id=""),dict(proof=""),dict(kind="scratch"),dict(online=True)]:
            with self.assertRaises(ValueError):self.transfer(q,**opts)
        self.assertEqual(self.file.read_bytes(),self.raw)
        self.file.write_bytes(self.raw+b" ")
        with self.assertRaises(ValueError):self.transfer(q)
        self.assertEqual(self.file.read_bytes(),self.raw+b" ")

    def test_reject_other_profiles_channels_or_video_links(self):
        q=self.call("production")["binding"]
        db=base.read(self.file)
        for obj in [dict(db,slug="other"),dict(db,channel="UC"+"X"*22),dict(db,schema=2),
                    dict(db,cards=[dict(db["cards"][0],stage="linked",video="v"*11)])]:
            base.save(self.file,obj)
            with self.assertRaises(ValueError):self.transfer(q)
            with self.assertRaises(ValueError):self.call("production")
            self.assertEqual(base.read(self.file),obj)

    def test_rehearsal_private_and_failed_writes_recoverable(self):
        session=rehearsal.Session()
        q=self.call("production")["binding"]
        self.assertEqual(session.call(app.run,"fresh","production",{})["cards"],[])
        with self.assertRaises(ValueError):session.call(app.run,"fresh","production_bind",q)
        with patch.object(base,"save",side_effect=OSError("test interrupted write")):
            with self.assertRaises(OSError):self.transfer(q)
        self.assertEqual(self.raw,self.file.read_bytes())
        self.transfer(q)
        self.assertEqual(self.call("production")["revision"],2)
