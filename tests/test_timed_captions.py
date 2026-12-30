from unittest import TestCase
from pathlib import Path
import test_production as fixtures
from ultimate_channel_agent import caption_track as track,production

SRT="\ufeff1\r\n00:00:00,130 --> 00:00:02,453\r\nفقط یک کارت مونده.\r\n\r\n2\r\n00:00:05,900 --> 00:00:09,411\r\nکدوم کارت؟\r\n"
VTT="WEBVTT\n\nNOTE comment\n\nsample\n00:00.130 --> 00:02.453 align:start\n<b>فقط</b> یک کارت مونده.\n\n00:05.900 --> 00:09.411\nکدوم کارت؟"


class Captions(TestCase):
    def setUp(self):
        lab=fixtures.Work()
        self.addCleanup(lab.doCleanups)
        lab.setUp()
        self.lab=lab
        self.fields=dict(lab.fields,script="فقط یک کارت مونده. کدوم کارت؟")
        lab.update("new",fields=self.fields)

    def preview(self,text=SRT,offset=0):
        return self.lab.call("production_caption_preview",id=self.lab.card,text=text,offset=offset)

    def attach(self,text=SRT,offset=0,**kw):
        return self.lab.update("attach_track",proof=self.preview(text,offset)["proof"],confirmed=True,
                               text=text,offset=offset,**kw)

    def test_roundtrip(self):
        preview=self.preview()
        self.assertEqual(preview["count"],2)
        self.assertEqual(preview["pauses"],1)
        self.assertEqual(preview["match"]["similarity"],100)
        self.assertEqual(self.lab.rev,1)
        self.assertTrue(self.preview(VTT)["plain"])
        self.assertEqual(self.preview(VTT)["lines"],preview["lines"])
        detail=self.attach(VTT)["focus"]
        self.assertNotIn("track",detail["card"])
        self.assertFalse(detail["card"]["captions"])
        self.assertFalse(detail["track"]["changed"])
        self.assertEqual(detail["card"]["script"],self.fields["script"])
        data=Path(self.lab.update("timed_srt")["path"]).read_text(encoding="utf-8")
        self.assertEqual(data.strip(),SRT.lstrip("\ufeff").replace("\r","").strip())
        shots=self.lab.update("timed_shots")["content"]
        for stamp in ("00:00:00,130","00:00:02,453","00:00:05,900","00:00:09,411"):
            self.assertIn(stamp,shots)
        self.assertFalse(self.lab.lab.calls)

    def test_offsets_and_bad_text(self):
        self.assertEqual(self.preview(offset=100)["start"],"00:00:00,230")
        self.assertEqual(self.preview(offset=-130)["end"],"00:00:09,281")
        for value in (True,9.3,-131,-60001,60001):
            with self.assertRaises(ValueError):self.preview(offset=value)
        for text in ("",None,"123",SRT+" --> ",SRT.replace("09,411","05,900"),SRT.replace("00,130","00,1304"),
                     SRT.replace("\r\n\r\n","\r\n"),SRT.replace("02,453","60,453"),"no cues\n\n"+SRT,"X"*250001):
            with self.assertRaises(ValueError):self.preview(text)
        collision=SRT.replace("05,900","02,452")
        self.assertEqual(self.preview(collision)["stats"]["overlap"],1)
        with self.assertRaises(ValueError):self.attach(collision)
        self.assertEqual(self.lab.rev,1)

    def test_stale_preview_and_revisions(self):
        lab=self.lab
        first=self.preview()
        with self.assertRaises(ValueError):
            lab.update("attach_track",text=SRT,offset=1,proof=first["proof"],confirmed=True)
        with self.assertRaises(ValueError):
            lab.update("attach_track",text=SRT,proof=first["proof"])
        detail=self.attach()["focus"]
        with self.assertRaises(ValueError):lab.update("edit",fields=dict(self.fields,format="post"))
        edited=lab.update("edit",fields=dict(self.fields,script="دوباره"))["focus"]
        self.assertTrue(edited["track"]["changed"])
        with self.assertRaises(ValueError):lab.update("timed_srt")
        with self.assertRaises(ValueError):self.attach()
        self.assertFalse(self.attach(acknowledged=True)["focus"]["track"]["changed"])
        restored=lab.update("restore",version=detail["versions"][0]["key"])
        self.assertIsNone(restored["focus"]["track"])
        self.attach()
        with self.assertRaises(ValueError):lab.update("detach_track")
        removed=lab.update("detach_track",confirmed=True)["focus"]
        self.assertIsNone(removed["track"])
        back=lab.update("restore",version=removed["versions"][0]["key"])["focus"]
        self.assertEqual(back["track"]["count"],2)

    def test_readability_and_preservation(self):
        data="1\n00:00:00,200 --> 00:00:00,700\n۷\nیک\n"+"خط"*24
        flags=self.preview(data)["stats"]
        self.assertTrue(all(flags[x]==1 for x in ("brief","speed","lines","wide")))
        self.assertIn("۷\n",self.preview(data)["lines"][0]["text"])
        self.assertFalse(self.preview(data)["match"]["exact"])
        self.assertIsNone(track.match("",[]))
        self.assertNotEqual(track.match("الف ب ج د",[dict(text="ج د ب الف")])["similarity"],100)
