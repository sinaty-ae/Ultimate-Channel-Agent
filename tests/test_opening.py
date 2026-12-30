"""An opening rehearsal does not modify production or trust other channels."""
from unittest import TestCase
from unittest.mock import patch
import test_production as fixtures
from ultimate_channel_agent import opening,sources,release_kit,production,caption_track


class Intro(TestCase):
    def setUp(self):
        lab=fixtures.Work()
        self.addCleanup(lab.doCleanups)
        lab.setUp()
        self.lab=lab
        self.p=lab.p
        self.body=dict(format="long",hook="کدام برنده است؟",script="سلام به کلاس ما خوش آمدید! کدام برنده است؟")
        self.lib={str(i)*11:dict(format="long" if i!=5 else "short",title="lesson") for i in range(1,8)}
        good=[[0,"سلام به کلاس"],[2,"ما خوش آمدید!"]]
        self.docs={str(i)*11:dict(cid=self.p["channel_id"] if i!=2 else "foreign",
                caption=dict(lines=lines)) for i,lines in enumerate([good,good,[[7,"سلام به کلاس ما خوش آمدید"]],
                [[None,"سلام به کلاس ما خوش آمدید"]],good,[[0,"سلام به کلاس"],[10,"ما خوش آمدید"]],
                [[0,"سلام به کلاس"],[30,"ما خوش آمدید"]]],1)}

    def inspect(self,prior=None,**kw):
        with patch.object(sources,"book",return_value=dict(items=self.docs)),patch.object(release_kit,"library",return_value=([],self.lib)):
            return opening.inspect(self.p,dict(self.body,**kw),prior or {})

    def test_reorder_same_words_same_timing_method(self):
        text="دو نفر.  نفر اول کمتر بازی کرد!\nبرنده کی بود؟\n\nبقیهٔ روایت."
        r=self.inspect(script=text,hook="دو نفر.")["variants"]
        self.assertEqual((r["text"],r["number"]),("برنده کی بود؟",3))
        original,first,second=r["cases"]
        self.assertEqual(original["script"],text)
        self.assertEqual(first["script"],"برنده کی بود؟  دو نفر.\nنفر اول کمتر بازی کرد!\n\nبقیهٔ روایت.")
        self.assertEqual(second["script"],"دو نفر.  برنده کی بود؟\nنفر اول کمتر بازی کرد!\n\nبقیهٔ روایت.")
        self.assertEqual((original["position"],first["position"],second["position"]),("start","later","start"))
        self.assertEqual(first["question"],0)
        self.assertLess(second["question"],original["question"])
        self.assertEqual(len(self.inspect(script="Two players. Who won?")["variants"]["cases"]),2)

    def test_do_not_offer_incomplete_or_leading_question(self):
        for body in ("Who won? Two players.","This is a test.","Two. What?missing end","Two. ?","A. "*12+"What?"):
            self.assertIsNone(self.inspect(script=body)["variants"])

    def test_phrase_uses_only_owned_matching_openings(self):
        x=self.inspect()
        self.assertEqual(x["source"],"estimate")
        self.assertEqual(x["hook"],dict(state="later",word=7))
        self.assertEqual(x["matches"]["eligible"],6)
        self.assertEqual(x["matches"]["scanned"],3)
        self.assertEqual([v["id"] for v in x["matches"]["hits"]],["1"*11])
        self.assertEqual(self.inspect(dict(video="1"*11))["matches"]["total"],0)
        self.assertEqual(self.inspect(format="short")["matches"]["total"],1)
        self.assertGreater(x["question"],0)

    def test_exact_or_partial_word_boundaries(self):
        pos=opening.hook_position
        self.assertEqual(pos("كی برنده است؟","کی برنده است!")["state"],"start")
        self.assertEqual(pos("کی برنده است؟","کی برنده خواهد شد")["state"],"partial")
        self.assertEqual(pos("او","داور می‌گوید")["state"],"missing")
        self.assertEqual(pos("می‌دانی؟","می دانی")["state"],"start")
        self.assertEqual(self.inspect(script="")["source"],"none")
        self.assertEqual(pos("?!","a")["state"],"empty")

    def test_cue_times_are_not_estimated_or_bridged(self):
        track=dict(script=caption_track.digest(self.body),cues=[
            dict(start=4900,text="سلام به کلاس"),dict(start=15000,text="ما خوش آمدید!"),
            dict(start=30000,text="کی؟")])
        r=self.inspect(dict(track=track))
        self.assertEqual(r["source"],"track")
        self.assertEqual([v["words"] for v in r["windows"]],[3,3,6])
        self.assertFalse(r["matches"]["checked"])
        self.assertEqual(r["question"],30)
        self.assertEqual(r["captionHook"]["state"],"missing")
        self.assertEqual(self.inspect(dict(track=track),script="متن جدید")["source"],"estimate")

    def test_no_saved_drafts_or_online_actions(self):
        self.lab.call("production_opening",**self.body)
        self.assertFalse(production.path(self.p).exists())
        self.assertFalse(self.lab.lab.calls)
        for kw in [dict(hook=[],script="x"),dict(format="post"),dict(script="a"*40001),
                   dict(script="",hook=""),dict(online=True),dict(id="not-there")]:
            with self.assertRaises(ValueError):self.lab.call("production_opening",**dict(self.body,**kw))
