from unittest import TestCase
from unittest.mock import patch
from collections import Counter
import test_v2_assistant as helper
from ultimate_channel_agent import market,base,rivals,peer_intel,assistant_lab as assistant


class Market(TestCase):
    def setUp(self):
        helper.Assistant.setUp(self)
        self.now=1798459200
        self.s=rivals.state(self.p)
        self.cid="UC"+"b"*22
        for n in range(5):
            cid="UC"+chr(98+n)*22
            rows=[dict(id=str(n)*10+str(i),title="فن نورپردازی آتلیه " +str(i),
                published=self.now-3000*(i+1),views=300,duration=44,live=False,teaching=True,
                music=False,promotion=False,short_hint=True) for i in range(3)]
            self.s["watched"][cid]=dict(id=cid,name="Studio "+str(n),kind="direct",items=rows,
                    history=[[self.now-90000,10,5],[self.now,18,8]],subs=8,views=18,at=self.now)
        rivals.save(self.p,self.s)
    def report(self,**params):
        return market.report(self.p,self.window,assistant.memory(self.p),dict(topic="نور",**params),self.now)
    def test_trend(self):
        r=self.report()
        self.assertEqual(r["eligible"],5)
        self.assertTrue(r["peers"][0]["rising"])
        self.assertTrue(all(any(x[k] for x in r["topics"]) for k in ("emerging","gap","crowded")))
        self.assertTrue(all(0<=x["score"]<=100 for x in r["peers"]))
        self.assertTrue(market.signature("7 helpful tips?")["question"])
        self.assertFalse(any(c["rising"] for c in self.report(ceiling=5)["peers"]))
    def test_feedback_and_hide(self):
        a=assistant.update(self.p,dict(revision=0,op="peerVote",peer=self.cid,choice="skip"),assistant.memory(self.p))
        r=self.report()
        self.assertEqual(r["eligible"],4)
        self.assertLess(r["peers"][0]["adjust"],0)
        self.assertEqual(r["peers"][-1]["vote"],"skip")
        assistant.update(self.p,dict(revision=1,op="peerVote",peer=self.cid,choice="reset"),a)
        self.assertEqual(self.report()["peers"][0]["adjust"],0)
        self.s["hidden"]=[self.cid]
        rivals.save(self.p,self.s)
        self.assertEqual(self.report()["total"],4)
    def test_embeddings(self):
        with patch.object(market.local_models,"vectors",return_value=[[1,0]]*6):
            self.assertEqual(self.report(embed="example")["peers"][0]["semantic"],100)
    def test_capacity(self):
        for i in range(5,24):
            rivals.follow(self.s,dict(id="UC"+str(i).zfill(22),name="test"),"direct")
        with self.assertRaises(ValueError):rivals.follow(self.s,dict(id="UC"+"a"*22,name="test"),"direct")
        self.s["watched"][self.cid]["history"]=[[self.now-i*3600,1,1] for i in range(120,0,-1)]
        peer_intel.remember(self.s,self.now)
        self.assertGreater(len(self.s["peer_journal"][self.cid]["points"]),90)
    def test_aliases(self):
        with self.assertRaises(ValueError):market.dictionary([["lens","tele"],["photo","tele"]])
        base.save(base.profile_dir("lab")/"topics-v1.json",dict(version=1,channel=self.p["channel_id"],groups=[["lens","optics"]]))
        self.assertEqual(market.extensions(self.p)["optics"],"lens")

    def test_domain_override(self):
        from ultimate_channel_agent import strategy,peer_review
        lib=[dict(title="poker") for _ in range(5)]
        self.assertTrue(strategy.poker_domain(self.p,self.s,lib))
        def switch(prev,new):
            return assistant.run(self.p,"assist_domain",dict(channel_id=self.p["channel_id"],mode=new,previous=prev))
        switch("auto","general")
        self.assertFalse(strategy.poker_domain(self.p,self.s,lib))
        with self.assertRaises(ValueError):switch("auto","poker")
        switch("general","poker")
        self.assertTrue(peer_review.context(self.p,self.s)["poker"])
        switch("poker","auto")
        self.assertFalse(peer_review.context(self.p,self.s)["poker"])

    def test_demo_never_mixes(self):
        from ultimate_channel_agent import app
        app.seed()
        p=base.get_profile("demo")
        r=market.report(p,None,assistant.memory(p),dict(topic="نور"),self.now)
        self.assertTrue(r["synthetic"])
        self.assertTrue(all(v["name"].startswith("Demo") for v in r["peers"]))
        self.assertFalse(self.report()["synthetic"])
        self.assertTrue(all(not v["name"].startswith("Demo") for v in self.report()["peers"]))
