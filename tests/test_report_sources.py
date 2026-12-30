from copy import deepcopy
from unittest import TestCase
from unittest.mock import patch
import test_production as fixtures
from ultimate_channel_agent import app,base,metrics,report_sources


class IdenticalPeriods(TestCase):
    def setUp(self):
        lab=fixtures.Work()
        self.addCleanup(lab.doCleanups)
        lab.setUp()
        self.p=lab.p
        self.studio=deepcopy(lab.w)
        self.api=dict(deepcopy(lab.w),source="api",api_version=2)
        self.check=lambda **opts:app.run("lab","production_sources",dict(channel_id=self.p["channel_id"],**opts))

    def test_strict_scope(self):
        with patch.object(metrics,"history",return_value=[self.studio,self.api]):
            self.assertIsNone(self.check(strict=True,window="other")["comparison"])
            for report in [self.studio,self.api]:
                current=self.check(window=metrics.window_key(report),strict=True)
                self.assertEqual(current["comparison"]["shared"],5)
                self.assertEqual(len(current["choices"]),1)
            with self.assertRaises(ValueError):self.check(period="other")
            with self.assertRaises(ValueError):self.check(online=True)
            with self.assertRaises(ValueError):app.run("lab","production_sources",dict(channel_id="foreign"))
        for changes in [dict(source="csv"),dict(channel_id="other"),dict(channel_id=""),dict(start="2019-01-01")]:
            with patch.object(metrics,"history",return_value=[self.api,dict(self.studio,**changes)]):
                self.assertIsNone(self.check()["comparison"])
        with patch.object(metrics,"history",return_value=[self.api,self.api,self.studio]):
            self.assertEqual(self.check()["ambiguous"],1)
            self.assertIsNone(self.check()["comparison"])

    def test_identity_zero_and_missing(self):
        self.api["items"][0].update(views=0,net=-4,impressions=None,ctr=None,title="different")
        self.studio["items"][0].update(views=1,net=-1,impressions=123,ctr=1.23)
        self.api["items"].append(dict(id="bad",title="same",views=1))
        self.api["items"].append(deepcopy(self.api["items"][1]))
        self.api["channel_stats"]["hours"]=320.18
        self.studio["channel_stats"]["hours"]=320.2728
        r=report_sources.compare(self.api,self.studio)
        self.assertEqual(r["shared"],4)
        self.assertEqual((r["api"]["unkeyed"],r["api"]["duplicate"]),(1,2))
        self.assertEqual(r["stats"]["views"]["delta"],-1)
        self.assertEqual(r["stats"]["net"]["delta"],-3)
        self.assertEqual(r["stats"]["impressions"]["missing"],1)
        self.assertEqual(r["channel"]["hours"]["delta"],-.0928)
        self.assertNotIn("delta",r["stats"]["ctr"])
        self.assertIsNone(r["videos"][0]["metrics"]["impressions"]["delta"])
        self.assertEqual(r["videos"][1]["present"],"studio")

    def test_local_saved_pair_without_writes_or_relabeling(self):
        path=base.profile_dir("lab")/"windows"/"api.json"
        base.save(path,self.api)
        raw=path.read_bytes()
        with patch.object(base,"save",side_effect=AssertionError):
            z=self.check()
            self.assertEqual(z["comparison"]["channel"]["views"]["delta"],0)
        self.assertEqual(path.read_bytes(),raw)

    def test_reject_invalid_values(self):
        for bad in (-1,True,"3",3.3,float("inf"),None):
            self.assertIsNone(report_sources.number({"views":bad},"views"))
        self.assertEqual(report_sources.number(dict(net=-3),"net"),-3)
