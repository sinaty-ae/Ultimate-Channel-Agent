"""UTF-8 editing exports stay in the disposable channel's private directory."""
from pathlib import Path
from unittest import TestCase
from zipfile import ZipFile
import test_production as fixtures
from ultimate_channel_agent import production,base
from test_media_review import DATA


class Kit(TestCase):
    def setUp(self):
        lab=fixtures.Work()
        self.addCleanup(lab.doCleanups)
        lab.setUp()
        self.lab=lab
        self.fields=dict(lab.fields,notes="internal-edit",sources="internal-source",titleB="private-variant",
                         title="بررسی مثال",script="فقط متن روایت.\nخط بعدی.")
        lab.update("new",fields=self.fields)

    def plan(self):return self.lab.call("production_files",id=self.lab.card)

    def test_exact_files_and_no_private_fields(self):
        p=self.plan()
        self.assertIn("estimate",p["warnings"])
        self.assertEqual(p["timing"],"estimated")
        before=production.path(self.lab.p).read_bytes()
        reply=self.lab.update("editing_kit",parts=["copy","voice","captions"],confirmed=True,proof=p["proof"])
        self.assertEqual(Path(reply["path"]).parent,base.profile_dir("lab")/"reports")
        self.assertEqual(reply["size"],Path(reply["path"]).stat().st_size)
        with ZipFile(reply["path"]) as z:
            self.assertEqual(z.namelist(),["01-Copy.txt","02-Narration.txt","04-Draft-Captions.srt"])
            for x in p["files"]:
                if x["part"]=="shots":continue
                raw=z.read(x["name"]).decode("utf-8")
                self.assertEqual(raw,x["text"])
                self.assertNotIn("internal-",raw)
                self.assertNotIn("private-variant",raw)
            self.assertEqual(z.read("02-Narration.txt").decode(),self.fields["script"]+"\n")
        self.assertEqual(before,production.path(self.lab.p).read_bytes())
        self.assertFalse(self.lab.lab.calls)

    def test_invalid_selection_or_changed_content(self):
        proof=self.plan()["proof"]
        for parts in ([],["notes"],["voice","voice"],["../file"],"all"):
            with self.assertRaises(ValueError):self.lab.update("editing_kit",parts=parts,confirmed=True,proof=proof)
        with self.assertRaises(ValueError):self.lab.update("editing_kit",parts=["copy"],proof=proof)
        self.lab.update("edit",fields=dict(self.fields,title="other"))
        with self.assertRaises(ValueError):self.lab.update("editing_kit",parts=["voice"],confirmed=True,proof=proof)
        self.assertFalse(list((base.profile_dir("lab")/"reports").glob("EditingKit-*.zip")))

    def test_timing_and_replaced_script(self):
        lab=self.lab
        r=lab.call("production_caption_preview",id=lab.card,text=DATA)
        lab.update("attach_track",proof=r["proof"],text=DATA,confirmed=True,acknowledged=True)
        p=self.plan()
        self.assertEqual(p["timing"],"timed")
        self.assertIn("notChecked",p["warnings"])
        self.assertIn("Second cue.",p["files"][-1]["text"])
        lab.update("edit",fields=dict(self.fields,script="New"))
        p=self.plan()
        self.assertEqual(p["timing"],"estimated")
        self.assertIn("stale",p["warnings"])
        self.assertNotIn("Second cue.",str(p))

    def test_post_has_only_post_fields(self):
        self.lab.update("new",fields=dict(title="A post",format="post",description="Test",script="hidden"))
        p=self.plan()
        self.assertEqual([x["part"] for x in p["files"]],["copy"])
        self.assertNotIn("hidden",p["files"][0]["text"])
