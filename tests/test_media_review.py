"""Timing review is read only and accepts no media upload."""
from unittest import TestCase
import test_production as fixtures
from ultimate_channel_agent import production

DATA="1\n00:00:00,000 --> 00:00:02,456\nFirst cue.\n\n2\n00:00:03,000 --> 00:00:05,123\nSecond cue.\n"


class Preview(TestCase):
    def setUp(self):
        lab=fixtures.Work()
        self.addCleanup(lab.doCleanups)
        lab.setUp()
        lab.update("new",fields=lab.fields)
        self.lab=lab

    def test_isolated_saved_timing(self):
        lab=self.lab
        def get(mode):return lab.call("production_timing",mode=mode,id=lab.card)
        self.assertTrue(get("draft")["cues"])
        for bad in ("other","timed"):
            with self.assertRaises(ValueError):get(bad)
        preview=lab.call("production_caption_preview",id=lab.card,text=DATA,offset=100)
        self.assertEqual(preview["cues"][1]["end"],5223)
        lab.update("attach_track",proof=preview["proof"],text=DATA,offset=100,confirmed=True,acknowledged=True)
        self.assertEqual(get("timed"),dict(revision=lab.rev,cues=preview["cues"]))
        self.assertEqual(production.book(lab.p)["revision"],lab.rev)
        lab.update("edit",fields=dict(lab.fields,script="changed"))
        with self.assertRaises(ValueError):get("timed")
        self.assertEqual(get("draft")["cues"][0]["text"],"changed")
        self.assertFalse(lab.lab.calls)

    def test_no_post_or_missing_project(self):
        lab=self.lab
        lab.update("new",fields=dict(title="A post",format="post"))
        for uid in (lab.card,None,"missing"):
            with self.assertRaises(ValueError):lab.call("production_timing",id=uid,mode="draft")
        with self.assertRaises(ValueError):lab.call("production_timing",id=lab.card,mode="draft",online=True)
