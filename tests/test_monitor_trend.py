"""Comparisons must be based on continuous, uncorrected matched readings."""
from unittest import TestCase
import test_production
from ultimate_channel_agent import ledger,monitor_trend


class Trend(TestCase):
    def series(self,*points,times=None):
        stamps=times or range(1000,1000+1800*len(points),1800)
        return [dict(at=t,points=x,current=dict(views=400,subscribers=10))
            for t,x in zip(stamps,points)]

    def compare(self,rows,h=0):
        return ledger.interval(rows,h,999999,{},"channel")

    def test_channel_residual_and_entering_counters_are_separate(self):
        rows=self.series(dict(a=100,b=5,c=200),dict(a=99,b=9),dict(a=103,b=9,d=60))
        x=ledger.interval(rows,0,999999,{},"channel",1000,4600)
        q=x["reconcile"]
        self.assertEqual((q["incoming"],q["outgoing"],q["membership"]),(60,200,-140))
        self.assertEqual(q["moves"],dict(uploads=2,up=8,down=-1,net=7))
        self.assertEqual(q["sample"],q["matched"]+q["membership"])
        self.assertEqual(q["residual"],133)
        self.assertEqual(q["channel"],q["residual"]+q["sample"])
        self.assertEqual(q["before"]["residual"],95)
        self.assertEqual(q["after"]["residual"],228)

    def test_channel_difference_requires_matched_observation(self):
        rows=self.series(dict(a=95),dict(a=110))
        rows[1]["current"]["at"]=123
        q=self.compare(rows)["reconcile"]
        self.assertIsNone(q["residual"])
        self.assertEqual(q["matched"],15)
        self.assertIsNone(q["channel"])
        rows.insert(1,dict(at=2200,errors=dict(releases="offline")))
        self.assertIsNone(self.compare(rows)["reconcile"]["moves"])
        z=self.compare(self.series(dict(a=2),dict(b=5)))["reconcile"]
        self.assertIsNone(z["matched"])
        self.assertIsNone(z["moves"])
        self.assertEqual(z["sample"],3)

    def test_series_uses_fixed_cohort_and_reports_hidden_counts(self):
        rows=self.series(dict(a=0,b=5,c=1),dict(a=0,b=7),dict(a=6,b=4,c=2),dict(a=7,b=6,c=3))
        rows[1]["current"]["subscribers"]=None
        rows[2]["current"]["subscribers"]=0
        rows.insert(1,dict(at=2200,errors=dict(releases="offline")))
        x=ledger.interval(rows,0,999999,{},"channel",1000,6400)
        self.assertEqual([q["stable"] for q in x["series"]],[0,0,6,7])
        self.assertEqual([q["subscribers"] for q in x["series"]],[10,None,0,10])
        self.assertEqual([q["breakBefore"] for q in x["series"]],[None,"failed",None,None])

    def test_series_without_stable_videos_preserves_clock_gap(self):
        rows=self.series(dict(a=4),dict(b=3),times=[100,50000])
        x=self.compare(rows)
        self.assertIsNone(x["series"][0]["stable"])
        self.assertEqual(x["series"][1]["breakBefore"],"long")

    def test_positive_net_can_include_multiple_drops(self):
        rows=self.series(dict(a=0,b=5,c=1),dict(a=3,b=3),dict(a=4,b=10,c=1),dict(a=5,b=9,c=0))
        x=ledger.interval(rows,0,999999,{},"channel",1000,6400)
        self.assertEqual(x["cohorts"],dict(stable=dict(n=1,net=5),revised=dict(n=1,net=4),missing=dict(n=1,net=-1)))
        self.assertEqual(sum(v["net"] for v in x["cohorts"].values()),x["views"])
        self.assertEqual([q["continuous"] for q in x["series"]],[5,6,14,14])
        self.assertEqual([q["stable"] for q in x["series"]],[0,3,4,5])
        self.assertEqual(next(v["drops"] for v in x["items"] if v["id"]=="b"),dict(count=2,amount=3,last=6400))

    def test_equal_periods_preserve_zero(self):
        rows=self.series(dict(a=4,b=10),dict(a=4,b=12),dict(a=11,b=12))
        x=self.compare(rows)
        self.assertEqual(x["relation"],"flat")
        self.assertEqual(x["trend"]["direction"],"up")
        self.assertEqual(x["trend"]["previousRate"],4)
        self.assertEqual(x["trend"]["currentRate"],14)
        self.assertEqual(x["trend"]["changes"],dict(up=1,down=1))
        self.assertEqual(x["items"][0]["share"],100)
        self.assertEqual(x["items"][0]["trend"]["before"],0)

    def test_no_interpolated_gaps_or_corrections(self):
        rows=self.series(dict(a=4,b=5,c=1),dict(a=5,b=7),dict(a=6,b=4,c=2),dict(a=7,b=6,c=3),dict(a=12,b=9,c=4))
        x=self.compare(rows,1)
        self.assertEqual(x["trend"]["common"],1)
        self.assertEqual(x["trend"]["revised"],1)
        self.assertEqual(x["trend"]["excluded"],2)
        self.assertEqual(x["trend"]["before"],2)
        self.assertEqual(x["trend"]["after"],6)
        self.assertEqual(x["matched"],3)
        self.assertEqual(len([v for v in x["items"] if "trend" in v]),1)
        rows.insert(1,dict(at=2200,errors=dict(releases="offline")))
        self.assertEqual(self.compare(rows,1)["trend"]["state"],"failed")

    def test_insufficient_evidence(self):
        rows=self.series(dict(a=10),dict(a=16),dict(a=18))
        self.assertEqual(self.compare(rows[:2])["trend"]["state"],"history")
        self.assertEqual(self.compare(rows,6)["trend"]["state"],"partial")
        rows[-1]["at"]-=1350
        self.assertEqual(self.compare(rows)["trend"]["state"],"short")
        rows[-1]["at"]+=600
        self.assertEqual(self.compare(rows)["trend"]["state"],"length")
        self.assertEqual(monitor_trend.direction(1,1,1803,1800),"level")

    def test_negative_changes_do_not_inflate_shares(self):
        rows=self.series(dict(a=1,b=1,c=3),dict(a=2,b=2,c=9),dict(a=4,b=8,c=1))
        x=self.compare(rows)
        self.assertEqual((x["positive"],x["negative"],x["views"]),(8,-8,0))
        self.assertEqual([i["share"] for i in x["items"]],[75,25,None])
        self.assertEqual(x["trend"]["common"],2)

    def test_exact_run_pair_excludes_later_corrections(self):
        rows=self.series(dict(a=2,b=1),dict(a=3,b=3),dict(a=6,b=4),dict(a=0,b=9))
        x=ledger.interval(rows,0,10000,{},"channel",2800,4600)
        self.assertEqual((x["start"],x["end"],x["views"]),(2800,4600,4))
        self.assertTrue(x["custom"])
        self.assertEqual(x["trend"]["common"],2)
        self.assertEqual(x["continuity"]["views"],4)
        self.assertEqual(x["samples"][-1]["at"],4600)
        for start,end in [(1000,None),(None,4600),(1000,1000),(2800,1000),(1100,2800),(True,2800),(1000,6400)]:
            with self.assertRaises(ValueError):ledger.interval(rows,0,5000,{},"channel",start,end)
        with self.assertRaises(ValueError):ledger.interval(rows,1,10000,{},"channel",1000,4600)

    def test_audit_missing_revisions_ambiguous_stamps(self):
        rows=self.series(dict(a=4,b=10,c=1),dict(a=7,c=2),dict(a=6,b=11,c=9))
        x=ledger.interval(rows,0,5000,{},"channel",1000,4600)
        self.assertEqual(x["views"],11)
        self.assertEqual(x["continuity"],dict(readings=3,continuous=2,missing=1,revised=1,stable=1,views=8))
        rows.append(rows[1].copy())
        self.assertEqual(len(ledger.readings(rows,5000)),3)
        rows.append(dict(rows[1],points=dict(a=90)))
        self.assertEqual(len(ledger.readings(rows,5000)),2)
        with self.assertRaises(ValueError):ledger.interval(rows,0,5000,{},"channel",2800,4600)

    def test_trace_observed_only(self):
        rows=self.series(dict(a=2),dict(a=3),dict(a=12),dict(a=10),dict(a=15),dict(a=16))
        rows.insert(2,dict(at=3000,errors=dict(releases="offline")))
        rows.insert(5,dict(at=6600,points=dict(b=3)))
        x=ledger.interval(rows,0,12000,{},"channel",1000,10000)
        trace=ledger.video_trace(rows,12000,x,"a")
        self.assertEqual([v["state"] for v in trace["points"]],
                         ["first","gain","failed","resumed","revised","missing","resumed","gain"])
        self.assertEqual([v["delta"] for v in trace["points"]],[None,1,None,None,-2,None,None,1])
        self.assertEqual((trace["delta"],trace["revisions"],trace["gaps"]),(14,1,2))
        self.assertEqual(trace["fastest"],1)
        with self.assertRaises(ValueError):ledger.video_trace(rows,12000,x,"b")

    def test_trace_suppresses_rates_on_tiny_and_large_intervals(self):
        rows=self.series(dict(a=1),dict(a=11),dict(a=100),times=[100,200,83000])
        x=ledger.interval(rows,0,85000,{},"channel",100,83000)
        trace=ledger.video_trace(rows,85000,x,"a")
        self.assertIsNone(trace["fastest"])
        self.assertEqual(trace["points"][-1]["delta"],89)
        self.assertIsNone(trace["points"][-1]["rate"])

    def test_counter_drop_and_recovery(self):
        def read(values,at=None):
            return ledger.counter_moves([dict(at=i+1,n=n,breakBefore=i==at) for i,n in enumerate(values)],"n")
        r=read([452,454,457,459,461,462,464,464,465,467,466,466,459])
        self.assertEqual((r["increases"],r["decreases"],r["net"]),(15,-8,7))
        self.assertEqual((r["fall"]["delta"],r["decline"]["delta"]),(-7,-8))
        self.assertIsNone(r["decline"]["recovered"])
        r=read([6,9,9,7,5,7,9,8])
        self.assertEqual((r["decline"]["start"],r["decline"]["end"],r["decline"]["recovered"]),(3,5,7))
        self.assertIsNone(read([5,4,9],at=2)["decline"]["recovered"])
        r=read([200,90,4,6],at=2)
        self.assertEqual((r["net"],r["decline"]["delta"]),(-108,-110))
        self.assertIsNone(read([100,None,1]))
        self.assertIsNone(read([4,4,9])["decline"])

    def test_latest_change_and_repeated_values(self):
        rows=self.series(*[dict(a=i) for i in range(5)])
        for row,v in zip(rows,[5,9,7,7,7]):row["current"]["subscribers"]=v
        x=ledger.interval(rows,0,999999,{},"channel",1000,8200)
        s=x["counters"]["subscribers"]
        self.assertEqual((s["peak"],s["low"],s["up"],s["down"],s["flat"]),(9,5,1,1,2))
        self.assertEqual((s["last"]["delta"],s["last"]["end"],s["same"],s["sameFrom"]),(-2,4600,3,4600))
        self.assertEqual(x["counters"]["views"]["flat"],4)
        self.assertIsNone(x["counters"]["views"]["last"])

    def test_misaligned_counter_and_breaks_are_not_activity(self):
        rows=self.series(*[dict(a=i) for i in range(4)])
        rows[1]["current"]["at"]=2820
        rows.insert(3,dict(at=5000,errors=dict(releases="offline")))
        x=ledger.interval(rows,0,999999,{},"channel",1000,6400)
        s=x["counters"]["views"]
        self.assertEqual((s["observed"],s["unmeasured"],s["same"],s["flat"]),(3,3,1,0))
        self.assertIsNone(x["series"][1]["views"])
        self.assertIsNone(x["samples"][-1]["views"])
        self.assertIsNone(x["samples"][0]["subscribers"])
        rows[-1]["current"]["subscribers"]=-1
        self.assertIsNone(self.compare(rows)["subscribersDelta"])
