"""1.5 regressions. Use temporary profiles and public fixtures only."""
import unittest
from unittest.mock import patch
from pathlib import Path
import tempfile
from test_radar import ME,DIRECT,OTHER,DAY,NOW,fixture,candidate,Network
from ultimate_channel_agent import app,base,rivals,google,radar,peer_review as review


class Discovery15(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.enterContext(patch.object(base,"HOME",Path(tmp.name).resolve()))
        self.enterContext(patch.object(google,"request",side_effect=AssertionError("unexpected network")))
        self.enterContext(patch.object(rivals.time,"time",return_value=NOW))
        self.p=base.set_profile("lab",dict(name="Poker lab",lang="fa",channel_id=ME,
                              topics=["پوکر"],brand="never forward these notes",zone="UTC"),True)
        self.s=fixture(self.p,NOW)
        rivals.save(self.p,self.s)

    def call(self,action="radar",**data):
        return app.run("lab",action,data)

    def test_mixed_title_does_not_promote_a_foreign_reference(self):
        for t in ("Poker lesson ۰۵ #پوکر", "How to play poker فارسی", "۲۰۲۶ Holdem strategy"):
            self.assertFalse(review.persian_title(t))
        self.assertTrue(review.persian_title("آموزش دست‌های پوکر Texas Holdem #poker"))
        net=Network()
        def get(endpoint,**q):
            if endpoint=="search":
                return [dict(id=dict(videoId="f"*11),snippet=dict(channelId=OTHER,title="How to play poker فارسی"))]
            self.assertEqual(endpoint,"channels")
            return [net.ch(OTHER)]
        rivals.discover(self.p,self.s,{"fa":"پوکر فارسی"},get,NOW)
        item=self.s["candidates"][0]
        self.assertEqual((item["lang"],item["kind"]),("en","indirect"))

    def test_priority_distinguishes_reach_and_consistency(self):
        def row(n,days,views):
            return dict(id=str(n),published=NOW-days*DAY,views=views)
        weak=[row(i,35,1) for i in range(6)]
        strong=[row(i,31+i*7,300) for i in range(6)]
        weak[0]["views"]=10000000
        a=review.priority(94,weak,NOW)
        b=review.priority(85,strong,NOW)
        self.assertEqual(a["typical"],1)
        self.assertGreater(b["priority"],a["priority"])
        self.assertEqual(sum(b["priorityParts"].values()),b["priority"])
        self.assertEqual(review.priority(85,strong+strong,NOW),b)
        self.assertIsNone(review.priority(None,strong,NOW)["priority"])
        self.assertIsNone(review.priority(80,[row(1,91,2000)],NOW)["priority"])
        self.assertLessEqual(review.priority(100,[row(i,i*7,10**9) for i in range(8)],NOW)["priority"],100)

    def test_only_recent_matching_upload_can_restore_eligibility(self):
        ctx=review.context(self.p,self.s)
        items=[dict(id=str(i),title="آموزش پوکر",published=NOW-(30+i)*DAY,views=100) for i in range(6)]
        items.append(dict(id="other",title="آموزش شطرنج",published=NOW-1,views=90000))
        def evaluate():
            return review.evaluate(ctx,dict(name="Poker"),dict(rows=items,at=NOW),NOW)
        self.assertEqual(evaluate()["status"],"eligible")
        items[0]["published"]-=1
        self.assertEqual(evaluate()["status"],"quiet")
        self.assertEqual(evaluate()["matching30"],0)
        self.assertEqual(evaluate()["typical"],100)
        self.assertEqual(evaluate()["newest"],NOW-1)

    def test_quiet_candidates_not_followed(self):
        cid="UC"+"d"*22
        candidate(self.s,NOW,cid)
        for v in self.s["reviews"][cid]["rows"]:
            v["published"]-=40*DAY
        rivals.save(self.p,self.s)
        self.assertEqual(self.call()["peers"][0]["group"],"quiet")
        with self.assertRaises(ValueError):
            self.call("radar_follow",peer=cid)
        rivals.select_top(self.s,review.assessments(self.p,self.s,NOW))
        self.assertNotIn(cid,self.s["watched"])

    def test_markets_have_independent_evidence_and_alerts(self):
        board=self.call()
        self.assertEqual(board["growth"],1)
        for scope,cid,language in (("fa",DIRECT,"en"),("global",OTHER,"fa")):
            b=self.call(market=scope,lang=language)
            self.assertEqual(b["growth"],0)
            self.assertEqual(b["sources"],1)
            self.assertEqual(b["current"],3)
            self.assertEqual({x["cid"] for t in b["topics"] for x in t["evidence"]},{cid})
            self.assertEqual(b["segments"],board["segments"])
            self.assertFalse(any(t["gap"] and t["channels"]>=2 for t in b["topics"]))
            self.assertFalse(set(a["id"] for a in b["alerts"]) & set(a["id"] for a in board["alerts"]))
        with self.assertRaises(ValueError):self.call(market="xx")

    def test_partial_global_does_not_block_persian_comparison(self):
        self.s["watched"][OTHER]["items"]=self.s["watched"][OTHER]["items"][:4]
        rivals.save(self.p,self.s)
        self.assertEqual(self.call(market="global")["covered"],0)
        self.assertEqual(self.call(market="fa")["covered"],1)
        self.assertEqual(self.call(market="fa")["topics"][0]["status"],"single")

    def test_quiet_source_stays_in_historical_baseline(self):
        for v in self.s["watched"][DIRECT]["items"]:
            v["published"]-=35*DAY
        rivals.save(self.p,self.s)
        board=self.call(market="fa",days=30)
        self.assertEqual((board["activeSources"],board["sources"],board["current"]),(0,1,0))
        self.assertGreater(board["segments"]["fa"]["previous"],0)
        self.assertFalse(board["alerts"])

    def test_variant_caps_validate_before_network(self):
        with patch.object(rivals,"get_reader",side_effect=AssertionError("network")):
            for args in (dict(variant_fa=["a","b","c"]),dict(variant_fa="abc"),dict(variant_en=["term"]),
                         dict(variant_fa=["a"*91]),dict(variant_fa=[""])):
                with self.assertRaises(ValueError):
                    self.call("radar_expand",fa="پوکر",online=True,**args)
        self.assertEqual(radar.search_terms({"fa":"پوکر"},dict(variant_fa=["پوكر","پوکر"])) ,[])

    def test_variant_search_progress_new_and_repeat(self):
        self.s["watched"]={}
        rivals.save(self.p,self.s)
        net=Network()
        events=[]
        def get(endpoint,**q):
            result=net.request(google.DATA+endpoint,q,"stub")["items"]
            if endpoint=="search":
                for x in result:x["id"]["videoId"]=x["id"]["videoId"][:10]+"0"
            return result
        def search():
            return self.call("radar_expand",fa="پوکر",en="Poker",variant_fa=["درس پوکر","درس پوکر"],
                             variant_en=["Poker tips","Poker lesson"],online=True,
                             _progress=lambda *event:events.append(event))["expanded"]
        with patch.object(rivals,"get_reader",return_value=(get,net.ch(ME))):
            a=search()
            self.assertEqual((a["calls"],a["unique"],a["saved"]),(9,2,2))
            self.assertEqual(set(a["new"]),{DIRECT,OTHER})
            self.assertEqual(sum(a["newGroups"].values())+a["newFiltered"],2)
            self.assertEqual(len([1 for url,q in net.calls if url.endswith("/search")]),9)
            self.assertNotIn("never forward",str(net.calls))
            self.assertEqual([x[1] for x in events if x[0]=="search"],list(range(10)))
            self.assertIn(("reviews",2,2),events)
            self.assertEqual(events[-1],("ranking",2,2))
            b=search()
            self.assertEqual(b["new"],[])
            self.assertEqual(b["saved"],2)
            self.assertEqual(rivals.state(self.p)["watched"],{})
