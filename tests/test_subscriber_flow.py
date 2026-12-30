from copy import deepcopy
from unittest import TestCase
from unittest.mock import patch
import test_production as fixtures
from ultimate_channel_agent import subscriber_flow as flow,metrics,base


class Movements(TestCase):
    def setUp(self):
        lab=fixtures.Work()
        self.addCleanup(lab.doCleanups)
        lab.setUp()
        self.p=lab.p
        self.call=lambda **opts:lab.call("production_flow",channel_id=self.p["channel_id"],**opts)
        self.w=dict(start="2026-01-01",end="2026-01-05",channel_stats=dict(gained=15,lost=11,net=4),
          source="api",api_version=2,channel_id=self.p["channel_id"],
          items=[dict(id="1"*11,gained=1,lost=2,net=-1,format="long"),
                 dict(id="2"*11,gained=3,lost=0,net=3,format="short")],
          daily=[dict(day="2026-01-02",subscribersGained=5,subscribersLost=1),
                 dict(day="2026-01-03",subscribersGained=10,subscribersLost=10)])

    def test_same_net_different_activity(self):
        r=flow.details(self.w)
        self.assertEqual(r["remaining"],dict(gained=11,lost=9,net=2))
        self.assertEqual(r["groups"]["long"]["net"],-1)
        self.assertEqual(r["daily"]["missing"],3)
        self.assertEqual(r["daily"]["peaks"],["2026-01-03"])
        self.assertEqual(r["daily"]["rows"][-1]["net"],0)
        self.assertEqual(r["daily"]["difference"],dict(gained=0,lost=0,net=0))

    def test_absence_is_not_zero(self):
        self.w["daily"].extend([self.w["daily"][0],dict(day="2026-01-12"),None,
                                dict(day="2026-01-05",subscribersGained=20,subscribersLost=False)])
        del self.w["items"][0]["lost"]
        r=flow.details(self.w)
        self.assertEqual(r["daily"]["invalid"],5)
        self.assertEqual(r["daily"]["missing"],4)
        self.assertIsNone(r["content"]["lost"])
        self.assertIsNone(r["remaining"]["lost"])
        self.assertEqual(r["remaining"]["net"],2)
        self.w["items"].append(self.w["items"][0])
        self.assertIsNone(flow.details(self.w)["remaining"]["net"])

    def test_inconsistent_rows_withheld(self):
        self.w["channel_stats"]["net"]=6
        self.w["items"][0].update(net=500)
        r=flow.details(self.w)
        self.assertTrue(r["disagree"])
        self.assertEqual(r["invalid"],1)
        self.assertIsNone(r["remaining"]["net"])
        self.assertIsNone(r["groups"]["long"]["net"])

    def test_ambiguous_window_never_crosses_channels(self):
        k=metrics.window_key(self.w)
        with patch.object(base,"save",side_effect=AssertionError),patch.object(metrics,"history",
                return_value=[self.w,dict(self.w,channel_id="foreign")]):
            self.assertEqual(self.call(window=k)["flow"]["overall"]["net"],4)
            self.assertIsNone(self.call(window="missing")["flow"])
            with self.assertRaises(ValueError):self.call(online=True)
        with patch.object(metrics,"history",return_value=[self.w,deepcopy(self.w)]):
            r=self.call()
            self.assertEqual(r["ambiguous"],1)
            self.assertIsNone(r["flow"])

    def test_compare_to_other_days_only(self):
        for day,g,l,v in [(1,9,3,121),(4,2,7,0),(5,1000,998,400)]:
            self.w["daily"].append(dict(day="2026-01-0"+str(day),subscribersGained=g,
                                        subscribersLost=l,views=v))
        rows=flow.details(self.w)["daily"]["rows"]
        self.assertEqual(rows[-1]["context"],dict(share=round(199800/2045,2),typical=10.5,others=4,without_net=5))
        self.assertEqual(rows[1]["context"]["typical"],16)
        self.assertEqual(rows[3]["context"]["without_net"],12)
        self.assertIsNone(rows[1]["views"])
        self.assertEqual(rows[3]["views"],0)

    def test_tied_values_and_small_samples(self):
        from statistics import median
        for seq in ([2,2,2,4],[0,2,3,3,6],[1,1,1,1,2,2]):
            for i,value in enumerate(seq):
                self.assertEqual(flow.other_median(seq,value),median(seq[:i]+seq[i+1:]))
        self.w["daily"]=[dict(day="2026-01-01",subscribersGained=0,subscribersLost=0,views=True)]
        row=flow.details(self.w)["daily"]["rows"][0]
        self.assertIsNone(row["views"])
        self.assertEqual(row["context"],dict(share=None,typical=None,others=0,without_net=None))
