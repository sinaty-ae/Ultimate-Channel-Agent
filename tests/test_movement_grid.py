"""Local interval matrix aligns values, excludes gaps and preserves signed changes."""
from unittest import TestCase
from test_production import ledger


class Grid(TestCase):
    def matrix(self,rows,offset=0):
        runs=[dict(at=i*1800,points=x) if x else dict(at=i*1800,errors={"releases":"failed"})
              for i,x in enumerate(rows,1)]
        x=ledger.interval(runs,0,500000,{},"channel",1800,len(rows)*1800)
        return ledger.movement_grid(runs,500000,x,offset)

    def test_partial_columns_are_not_channel_totals(self):
        m=self.matrix([dict(a=0,b=9),dict(a=0,c=60),dict(a=4,c=99),dict(a=1,b=7)])
        self.assertEqual(m["rows"],[dict(id="a",values=[0,4,-3]),dict(id="b",values=[None]*3)])
        self.assertEqual([x["net"] for x in m["columns"]],[0,4,-3])
        self.assertEqual([x["matched"] for x in m["columns"]],[1,1,1])
        self.assertEqual(m["columns"][-1]["declines"],1)

    def test_failures_block_pairs_but_not_following_readings(self):
        m=self.matrix([dict(a=5),None,dict(a=6),dict(a=3)])
        self.assertEqual(m["rows"][0]["values"],[None,-3])
        self.assertIsNone(m["columns"][0]["net"])
        self.assertEqual(m["columns"][0]["gap"],"failed")

    def test_ambiguous_time_and_long_gap(self):
        runs=[dict(at=i,points={"a":v}) for i,v in [(3,1),(4,2),(4,3),(5,0),(30000,2)]]
        x=ledger.interval(runs,0,500000,{},"channel",3,30000)
        m=ledger.movement_grid(runs,500000,x)
        self.assertEqual([q["gap"] for q in m["columns"]],["failed","long"])
        self.assertEqual(m["rows"][0]["values"],[None,None])

    def test_paged_chronological_without_overlap(self):
        rows=[dict(a=i*i) for i in range(12)]
        new=self.matrix(rows)
        old=self.matrix(rows,8)
        self.assertEqual(new["older"],8)
        self.assertEqual(old["newer"],0)
        self.assertIsNone(new["newer"])
        self.assertIsNone(old["older"])
        self.assertEqual(old["rows"][0]["values"]+new["rows"][0]["values"],list(range(1,22,2)))
        self.assertEqual(old["columns"][-1]["end"],new["columns"][0]["start"])
        for raw in [True,-1,"8",2,16]:
            with self.assertRaises(ValueError):self.matrix(rows,raw)
