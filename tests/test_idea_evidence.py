"""Evidence provenance, partial packs and sparse data. No network or private writes."""
from unittest import TestCase
from unittest.mock import patch
from copy import deepcopy
import test_production as fixtures
from ultimate_channel_agent import idea_evidence as signals,production


class Evidence(TestCase):
    def evidence(self,rows):
        ids=[r["id"] for r in rows]
        idea=dict(key="topic",videos=ids,penalty=3,repeat="mention",facts=[12,10,5,0],weights=[3,1,1,0])
        return signals.explain(idea,{"model":{}},{"profile":{"channel_id":"ours"}},{v["id"]:v for v in rows})

    def row(self,i,**kw):
        base=dict(id=str(i)*11,cid="peer",title="title",channel="peer",format="short",band="8-30",n=5,
                  value=16,baseline=10,ratio=1.6,direct=["topic"],description="PRIVATE")
        return dict(base,**kw)

    def test_same_topic_and_exposure_filter(self):
        day=86400
        clip=self.row(1,at=day*50,published=day*30,value=14,baseline=50)
        group={clip["id"]:clip}
        for num,age,value in [(2,15,5),(3,20,10),(4,25,11),(5,30,360),(6,20,200),(7,20,500),(8,18,4)]:
            v=self.row(num,at=day*50,published=(50-age)*day,value=value,
                       direct=["topic"] if num==6 else [],cid="other" if num==8 else "peer")
            group[v["id"]]=v
        z=signals.alternate("topic",clip,group,{"7"*11:dict(deep=["topic"])})
        self.assertEqual((z["removed"],z["other"]["n"],z["near"]["n"]),(2,4,3))
        self.assertEqual(z["near"]["median"],10)
        self.assertTrue(z["sensitive"])
        clip.pop("at")
        self.assertIsNone(signals.alternate("topic",clip,group,{})["near"]["ratio"])

    def test_duplicates_and_non_comparable(self):
        rows=[self.row(1),self.row(1),self.row(2,direct=[]),self.row(3,format="unknown"),self.row(4,own=True),
              self.row(5,cid="ours"),self.row(6,band="early"),self.row(7,n=2),self.row(8,baseline=0)]
        info=self.evidence(rows)
        self.assertEqual(len(info["examples"]),6)
        self.assertEqual(info["direct"],5)
        self.assertEqual((info["level"],info["channels"],info["measured"]),("one",1,1))
        self.assertEqual(info["withoutLargest"],0)
        self.assertNotIn("PRIVATE",str(info))
        self.assertNotIn("examples",signals.brief(info))
        self.assertFalse(info["factors"][-1]["enabled"])
        self.assertEqual(self.evidence([self.row(1,direct=[])])["level"],"context")
        self.assertEqual(self.evidence([self.row(1,n=1)])["level"],"unmeasured")
        self.assertEqual(self.evidence([])["level"],"local")

    def test_channel_influence_and_zero(self):
        samples=[self.row(1),self.row(2),self.row(3),self.row(4,cid="two",ratio=0,value=0,format="long")]
        z=self.evidence(samples)
        self.assertEqual((z["withoutLargest"],z["channels"],z["above"]),(1,2,1))
        self.assertEqual(z["formats"],{"long":1,"short":3})
        self.assertEqual(signals.breakdown([dict(evidence=z)])["several"],1)

    def test_selection_snapshot_and_conflict(self):
        lab=fixtures.Work()
        self.addCleanup(lab.doCleanups)
        lab.setUp()
        prototype=dict(key="topic",topic="Lesson",title="First",hook="Opening",thumb="A",thumbB="B",notes="Test",
            pack=[dict(format=fmt,title="Lesson "+str(i),offset=i) for i,fmt in enumerate(["long","short","short","short","post"])],
            opportunity=50,certainty=31,coverage="missing",proof=2,scope="direct",window="w",goal="watch",
            evidence=self.evidence([self.row(1)]))
        with patch.object(production,"sources",side_effect=lambda *a,history=None:{"ideas":[deepcopy(prototype)]}):
            preview=lab.call("production_ideas")["ideas"][0]
            args=dict(proof=preview["digest"],key=prototype["key"])
            for bad in [None,False,[],[1,1],[True],[1,8],[-1],["2"]]:
                with self.assertRaises(ValueError):lab.update("pieces",indices=bad,**args)
            out=lab.update("pieces",indices=[4,2],**args)
            self.assertEqual(sorted(x["origin"]["offset"] for x in out["cards"]),[0,1])
            self.assertEqual(out["focus"]["card"]["origin"]["signal"]["measured"],1)
            self.assertEqual(out["focus"]["card"]["origin"]["plan"],preview["plan"])
            with self.assertRaises(ValueError):lab.update("bundle",**args)
            self.assertEqual(len(lab.call("production")["cards"]),2)
            result=lab.update("pieces",indices=[0,1,3],**args)
            self.assertEqual(len(result["cards"]),5)
            prototype["evidence"]["channels"]=3
            with self.assertRaises(ValueError):lab.update("idea",**args)
        self.assertFalse(lab.lab.calls)
