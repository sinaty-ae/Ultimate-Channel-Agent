from unittest import TestCase
from unittest.mock import patch
import test_production as fixtures
from ultimate_channel_agent import duration_peers as peers,base,metrics


class Duration(TestCase):
    def setUp(self):
        lab=fixtures.Work()
        self.addCleanup(lab.doCleanups)
        lab.setUp()
        self.cid=lab.p["channel_id"]
        self.call=lambda **kw:lab.call("production_watch",channel_id=self.cid,**kw)
        def vid(i,dur,pct,views=200):
            return dict(id=str(i)*11,format="short",title="Test",duration=dur,
                        avg_pct=pct,views=views,avd="0:00:32")
        self.items=[vid(1,"80",80,400),vid(2,"60",65),vid(3,"100",110),vid(4,"65",55),
                    vid(5,"101",21),vid(6,"90",50,99),dict(vid(7,"80",40),format="long"),
                    vid(8,"75",75)]
        self.window=dict(lab.w,items=self.items)

    def test_import_retains_lengths_for_both_comparators(self):
        src=("id,title,format,views,duration,avd,avg_pct\n"
             "11111111111,Short,short,101,01:20,00:40,\n"
             "22222222222,Clip,short,110,PT90S,0,\n"
             "33333333333,Third,short,200,۰۰:۵۰,00:30,62\n"
             "44444444444,Unknown,short,130,,,80\n"
             "55555555555,No data,short,90,PT0S,,")
        rows=metrics.videos(src)
        self.assertEqual([(r["duration"],r["avd_seconds"],r["avg_pct"]) for r in rows],
                         [(80,40,50),(90,0,0),(50,30,62),(None,None,80),(None,None,None)])
        included,skipped=peers.sample(rows)
        self.assertEqual((len(included),skipped),(3,2))
        self.assertEqual(peers.seconds(rows[2],"duration"),50)

    def test_api_studio_units_and_unknown(self):
        self.assertEqual(peers.seconds(dict(duration_iso="PT1H10M5S"),"duration"),4205)
        self.assertEqual(peers.seconds(dict(duration="1:03:09"),"duration"),3789)
        self.assertEqual(peers.seconds(dict(avd_seconds=0),"avd"),0)
        for value in (True,"PT","00:72","PT0S",None,-1,1e9):
            self.assertIsNone(peers.seconds(dict(duration_iso=value),"duration"))

    def test_exclude_self_length_threshold_and_format(self):
        with patch.object(metrics,"history",return_value=[self.window]),patch.object(base,"save",side_effect=AssertionError):
            data=self.call()
            r=data["comparison"]
            self.assertEqual((r["format_count"],r["eligible_count"],r["over"]),(6,5,1))
            self.assertEqual([x["id"][0] for x in r["peers"]],["8","4","2","3"])
            self.assertEqual(r["stats"]["matching"]["pct"],dict(n=4,median=70,delta=10))
            self.assertEqual(r["stats"]["under"]["pct"]["median"],65)
            self.assertIsNone(self.call(band=10)["comparison"]["stats"]["matching"]["pct"]["median"])
            self.assertIsNone(self.call(video="6"*11)["comparison"]["stats"]["matching"]["pct"]["delta"])
            self.assertIsNone(self.call(window="missing")["comparison"])
            with self.assertRaises(ValueError):self.call(band=11)
            with self.assertRaises(ValueError):self.call(online=True)

    def test_distinct_counts_and_duplicates(self):
        del self.items[1]["avd"]
        del self.items[2]["avd"]
        items=peers.sample(self.items)[0]
        x=peers.compare(items,items[0],25)
        self.assertEqual(x["stats"]["matching"]["avd"],dict(n=2,median=None,delta=None))
        choices,missing=peers.sample([*self.items,self.items[1]])
        self.assertEqual(missing,2)
        self.assertNotIn("2"*11,[v["id"] for v in choices])

    def test_keep_sources_separate(self):
        other=dict(self.window,source="api",api_version=2,items=self.items[:1])
        with patch.object(metrics,"history",return_value=[other,self.window]):
            self.assertEqual(len(self.call()["videos"]),1)
            self.assertEqual(len(self.call(window=metrics.window_key(self.window))["videos"]),8)
