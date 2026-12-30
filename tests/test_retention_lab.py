from unittest import TestCase
from unittest.mock import patch
import test_production as fixtures
from ultimate_channel_agent import retention_lab as watch,base,sources

class Viewer(TestCase):
    def setUp(self):
        lab=fixtures.Work()
        self.addCleanup(lab.doCleanups)
        lab.setUp()
        self.cid=lab.p["channel_id"]
        self.sample=dict(video="1"*11,start=lab.w["start"],end=lab.w["end"],duration=20,
                         curve=[[i/20,1.3-.04*i] for i in range(1,21)])
        self.path=base.profile_dir("lab")/"imports"/"curve-test.json"
        self.call=lambda **opts:lab.call("production_retention",channel_id=self.cid,**opts)

    def test_exact_legacy_match_and_question(self):
        base.save(self.path,self.sample)
        doc=dict(cid=self.cid,caption=dict(mode="srt",lines=[[0,"آغاز"],[2.2,"سؤال؟"]]))
        with patch.object(sources,"book",return_value=dict(items={"1"*11:doc})),patch.object(base,"save",side_effect=AssertionError):
            data=self.call()
            self.assertTrue(data["legacy"])
            view=data["view"]
            self.assertTrue(view["over"])
            self.assertEqual(view["stops"][-1],dict(key="question",at=2.2,index=1))
            self.assertEqual(view["drop"]["pp"],-20)
            self.assertNotIn("end",view["cues"][0])
            self.assertIn("proof",view)
            doc["cid"]="another"
            self.assertFalse(self.call()["view"]["cues"])
        base.save(self.path,dict(self.sample,start="2001-01-01"))
        self.assertTrue(self.call()["unavailable"])

    def test_wrong_owner_and_unsupported_curve(self):
        self.assertIsNone(self.call()["view"])
        with self.assertRaises(ValueError):self.call(online=True)
        with self.assertRaises(ValueError):self.call(curve_id="not-saved")
        base.save(self.path,dict(self.sample,channel_id="foreign"))
        self.assertFalse(self.call()["choices"])
        base.save(self.path,dict(self.sample,channel_id=self.cid,curve=[[1,1],[.5,.9]]))
        self.assertTrue(self.call()["unavailable"])

    def test_gap_cannot_create_a_sustained_drop_or_fake_marker(self):
        self.sample.update(curve=[[i/20,1 if i<5 else .2] for i in [1,2,3,4,18,19,20]])
        row=watch.evaluate(self.sample,[(25,"late?",[])])
        self.assertIsNone(row["drop"])
        self.assertEqual(row["breaks"],[4])
        self.assertNotIn("15",[s["key"] for s in row["stops"]])
        self.assertEqual(row["cues"],[])
        with self.assertRaises(ValueError):watch.evaluate(dict(self.sample,duration=True),[])

    def test_channel_tagged_curve_and_untimed_text(self):
        base.save(self.path,dict(self.sample,channel_id=self.cid,start="2001-01-01"))
        doc=dict(cid=self.cid,caption=dict(mode="text",lines=[[None,"متن"]]))
        with patch.object(sources,"book",return_value=dict(items={"1"*11:doc})):
            data=self.call(curve_id=self.path.name)
            self.assertFalse(data["legacy"])
            self.assertFalse(data["view"]["cues"])
