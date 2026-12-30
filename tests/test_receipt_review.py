"""Private journal is projected once, with no writes, even when damaged."""
import time
from unittest import TestCase
from unittest.mock import patch
import test_production as fixtures
from ultimate_channel_agent import base,connection,growth_log,ledger,pulse,receipt_review


class MonitorHistory(TestCase):
    def setUp(self):
        lab=fixtures.Work()
        self.addCleanup(lab.doCleanups)
        lab.setUp()
        self.p=lab.p
        self.path=growth_log.path(self.p)
        self.now=int(time.time())
        self.vid="1"*11

    def row(self,before,count):
        at=self.now-before
        return dict(at=at,manual=False,requests={"data":2,"analytics":0},stages=["releases"],
                    errors={},points={self.vid:count},current=dict(at=at,views=2000+count,videos=1,subscribers=count))

    def submit(self,*rows):
        base.save(self.path,dict(channel=self.p["channel_id"],runs=list(rows)))
        before=self.path.read_bytes()
        with patch.object(base,"save",side_effect=AssertionError),patch.object(connection,"latest",return_value=None):
            m=growth_log.summary(self.p,pulse.book(self.p),self.now)
            r=ledger.report(self.p,{})
        self.assertEqual(self.path.read_bytes(),before)
        self.assertEqual(r["quality"],m["quality"])
        return m,r

    def test_duplicate_and_conflict_break(self):
        a,b,d=self.row(7200,10),self.row(3600,35),self.row(0,51)
        m,r=self.submit(b,a,a,self.row(1800,40),self.row(1800,45),d,self.row(-1000,1300))
        q=r["quality"]
        self.assertEqual((q["repeated"],q["conflict"],q["future"],q["reordered"]),(1,1,1,True))
        self.assertEqual(r["readings"],[a["at"],b["at"],d["at"]])
        self.assertIsNone(m["change"])
        self.assertIsNone(m["runs"][0]["delta"])
        self.assertIsNone(m["quota"]["data"])
        self.assertEqual(r["comparison"]["samples"][-1]["gap"],"failed")
        self.assertIsNone(r["comparison"]["samples"][-1]["views"])
        self.assertEqual(r["comparison"]["trend"]["state"],"failed")

    def test_partial_points_not_treated_as_zero(self):
        a,b,d=self.row(7200,10),self.row(3600,35),self.row(0,51)
        for invalid in [True,None,-1,"50",float(1.0),2**60]:
            b["points"]["2"*11]=invalid
            m,r=self.submit(a,b,d)
            self.assertEqual(r["quality"]["partial"],1)
            self.assertEqual(r["readings"],[a["at"],d["at"]])
            self.assertEqual(r["comparison"]["views"],41)
            self.assertIsNone(m["change"])

    def test_private_extras_missing_metadata_and_bad_times(self):
        a,b,d=self.row(7200,10),self.row(3600,35),self.row(0,51)
        a.update(unknown="private-test",requests=dict(data="private-test"))
        b["current"]["private"]="private-test"
        b["errors"]={"local":"private-test"}
        d["current"]["subscribers"]=False
        m,r=self.submit(None,"bad",{"at":False},a,b,d)
        self.assertEqual(r["quality"]["invalid"],3)
        self.assertNotIn("private-test",repr(m)+repr(r))
        self.assertIsNone(m["quota"]["data"])
        self.assertEqual(r["comparison"]["current"],{})
        self.assertEqual(m["current"]["subscribers"],35)

    def test_channel_mismatch_and_bad_documents(self):
        for value,reason in [("[bad","unreadable"),([], "invalid"),(dict(channel="other",runs=[self.row(0,50)]),"channel")]:
            base.save(self.path,value)
            old=self.path.read_bytes()
            r=ledger.report(self.p,{})
            self.assertEqual(r["quality"]["state"],reason)
            self.assertEqual(r["readings"],[])
            self.assertIsNone(r["quota"]["data"])
            self.assertEqual(self.path.read_bytes(),old)
            with self.assertRaises((ValueError,TypeError)):growth_log.book(self.p)

    def test_separate_analytics_and_releases(self):
        a,b=self.row(3600,10),self.row(0,14)
        a["current"]["at"]+=40
        a["stages"].append("analytics")
        m,r=self.submit(a,b)
        self.assertEqual(r["quality"]["state"],"ok")
        self.assertEqual(m["previous"]["subscribers"],4)
        self.assertIsNone(r["comparison"]["subscribersDelta"])
        self.assertEqual(m["change"]["views"],4)
