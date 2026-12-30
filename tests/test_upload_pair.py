"""Direct comparisons require two real uploads and comparable evidence."""
from unittest import TestCase
from unittest.mock import patch
from test_production import kit
from ultimate_channel_agent import upload_pair,sources


class Pair(TestCase):
    def setUp(self):
        self.p={"channel_id":"one"}
        self.rows=[dict(id=str(i),title=str(i),format="long",milestones={"24":dict(state="exact")},
                        measures=[dict(hours=24,source="studio",views=views,seconds=86400,approx=False)],
                        period=dict(views=views,gains=1,start="a",end="b",source="api",per1k=10))
                   for i,views in enumerate([99,140,10,20,30])]
        self.args=dict(left="0",right="1",hours=24)

    def report(self,**kw):
        docs={k:dict(cid=cid,caption=dict(mode="timed",lines=[[0,"First"],[5,"Question?"],[15,"Hidden"]]))
              for k,cid in [("0","one"),("1","other")]}
        with patch.object(sources,"book",return_value=dict(items=docs)):
            return upload_pair.inspect(self.p,self.rows,dict(self.args,**kw))

    def test_exclude_both_and_keep_separate_period(self):
        r=self.report()
        self.assertEqual((r["median"],r["peers"],r["delta"]),(20,3,-41))
        self.assertEqual([x["ratio"] for x in r["pair"]],[4.95,7])
        self.assertIsNone(r["period"]["rows"][0]["per1k"])
        self.assertEqual(r["period"]["rows"][1]["per1k"],10)
        self.assertEqual(r["pair"][0]["intro"]["text"],"First Question?")
        self.assertEqual(r["pair"][0]["intro"]["question"],5)
        self.assertIsNone(r["pair"][1]["intro"])
        self.rows[0]["period"]["start"]="earlier"
        self.assertIsNone(self.report()["period"])

    def test_optional_opening_rehearsal_and_identity(self):
        self.assertNotIn("proof",self.report()["pair"][0]["intro"])
        with self.assertRaises(ValueError):self.report(excerpt=True,channel_id="other")
        x=self.report(excerpt=True,channel_id="one")["pair"]
        self.assertIsNone(x[1]["intro"])
        self.assertEqual(x[0]["intro"]["end"],2)
        self.assertEqual(len(x[0]["intro"]["proof"]),64)
        self.rows[0]["title"]="different"
        self.assertNotEqual(x[0]["intro"]["proof"],self.report(excerpt=True,channel_id="one")["pair"][0]["intro"]["proof"])

    def test_unmatched_age_format_or_source(self):
        self.rows[2]["format"]="short"
        self.assertIsNone(self.report()["median"])
        self.rows[0]["measures"][0]["source"]="other"
        self.assertEqual(self.report()["reason"],"source")
        self.assertIsNone(self.report()["delta"])
        self.rows[0]["measures"][0]["approx"]=True
        self.assertEqual(self.report()["reason"],"age")
        self.rows[0]["format"]="short"
        self.assertEqual(self.report()["reason"],"format")
        self.assertIsNone(self.report()["period"])
        for kw in [dict(left="1"),dict(right="bad"),dict(hours=2),dict(hours=True),dict(left=[])]:
            with self.assertRaises(ValueError):self.report(**kw)

    def test_zero_views_maintained(self):
        for v in self.rows:v["measures"][0]["views"]=0
        r=self.report()
        self.assertEqual(r["delta"],0)
        self.assertEqual(r["median"],0)
        self.assertIsNone(r["pair"][0]["ratio"])

    def test_baseline_leave_one_out_and_disclosure(self):
        from statistics import median
        for seq in ([0,0,9],[1,1,2,9],[0,2,3,7,9],[3,5,7,9,10,14],[1,3,5,7,9,11,13,15,17]):
            self.rows=self.rows[:2]+[dict(self.rows[0],id=str(2+i),
                measures=[dict(self.rows[0]["measures"][0],views=v)]) for i,v in enumerate(seq)]
            r=self.report()["baseline"]
            self.assertEqual(r["median"],median(seq))
            self.assertEqual(sum(v["center"] for v in r["rows"]),2-len(seq)%2)
            for i,v in enumerate(r["rows"]):
                self.assertEqual(v["without"],median(seq[:i]+seq[i+1:]) if len(seq)>3 else None)
            self.assertEqual(r["low"],min((v["without"] for v in r["rows"] if v["without"] is not None),default=None))
            self.assertEqual(r["high"],max((v["without"] for v in r["rows"] if v["without"] is not None),default=None))

    def test_baseline_exclusions_and_id_dedup(self):
        self.rows.append(dict(self.rows[2]))
        self.assertEqual(self.report()["peers"],3)
        self.rows.pop()
        self.rows[2]["format"]="short"
        self.rows[3]["measures"][0]["approx"]=True
        self.rows[4]["measures"][0]["source"]="other"
        proof=self.report()["baseline"]
        self.assertEqual(proof["excluded"],dict(age=1,format=1,source=1))
        self.assertEqual(proof["rows"],[])
        self.rows[0]["format"]="short"
        self.assertIsNone(self.report()["baseline"])
