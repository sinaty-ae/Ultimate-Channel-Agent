"""Separate current discovery samples from the watchlist and from one another."""
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from test_radar import ME, NOW, DAY, candidate, fixture
from ultimate_channel_agent import app, base, google, rivals, peer_activity


class Activity(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.enterContext(patch.object(base,"HOME",Path(tmp.name).resolve()))
        self.enterContext(patch.object(rivals.time,"time",return_value=NOW))
        self.enterContext(patch.object(google,"request",side_effect=AssertionError("network")))
        self.p=base.set_profile("lab",dict(name="Poker lab",lang="fa",channel_id=ME,zone="UTC"),True)
        self.s=fixture(self.p,NOW)
        self.cids=["UC"+x*22 for x in "de"]
        for cid in self.cids:
            candidate(self.s,NOW,cid,prefix=cid[-1])
            self.s["candidates"][-1]["videos"]=5
        self.one,self.two=[self.s["reviews"][k] for k in self.cids]

    def read(self):
        rivals.save(self.p,self.s)
        before=rivals.path(self.p).read_bytes()
        regular=app.run("lab","radar",{})
        x=app.run("lab","radar",dict(activity=True))
        self.assertNotIn("activity",regular)
        self.assertEqual(regular["topics"],x["topics"])
        self.assertEqual(regular["peers"],x["peers"])
        self.assertEqual(before,rivals.path(self.p).read_bytes())
        return x["activity"]

    def test_complete_channels_and_single_topic(self):
        result=self.read()
        a=result["periods"][0]
        self.assertEqual((a["current"],a["previous"],a["delta"]),(10,0,10))
        self.assertTrue(a["complete"])
        self.assertEqual(a["signals"][0]["status"],"up")
        self.s["hidden"]=[self.cids[1]]
        a=self.read()["periods"][0]
        self.assertEqual((a["current"],a["signals"][0]["status"]),(5,"single"))

    def test_anchor_and_half_open_boundaries(self):
        anchor=self.one["at"]=NOW-7200
        # A later review includes an upload after the common cutoff.
        for v,offset in zip(self.two["rows"],[1,0,-7*DAY,-14*DAY,-7*DAY+1]):
            v["published"]=anchor+offset
        result=self.read()
        self.assertEqual(result["at"],anchor)
        a=result["periods"][0]
        self.assertEqual((a["current"],a["previous"],a["delta"]),(7,1,6))
        self.assertTrue(all(v["published"]<=anchor for v in result["clips"]))

    def test_span_and_fallback(self):
        self.s["candidates"][1]["videos"]=55
        self.two["rows"][-1]["published"]=NOW-28*DAY
        a,b,c=self.read()["periods"]
        self.assertTrue(a["complete"] and b["complete"])
        self.assertEqual((c["complete"],c["delta"],c["signals"][0]["status"]),(False,None,"partial"))
        self.assertIsNone(c["signals"][0]["required"])

    def test_dedup_and_ambiguous_channel(self):
        self.one["rows"].append(dict(self.one["rows"][0]))
        self.assertEqual(self.read()["periods"][0]["current"],10)
        self.two["rows"][0]["id"]=self.one["rows"][0]["id"]
        a=self.read()["periods"][0]
        self.assertEqual((a["current"],a["complete"],a["delta"]),(8,False,None))

    def test_empty_never_falls_back_to_watchlist(self):
        self.s["hidden"]=self.cids
        x=self.read()
        self.assertEqual(peer_activity.brief(x,7),dict(at=None,peers=0,activity=None))

    def test_profile_uploads_and_unavailable(self):
        self.s["uploads"][self.one["rows"][0]["id"]]="owned"
        from ultimate_channel_agent import evidence
        with patch.object(evidence,"book",return_value=dict(items={self.two["rows"][0]["id"]:dict(unavailable=True)})):
            a=self.read()["periods"][0]
        self.assertEqual(a["current"],8)
        self.assertFalse(a["complete"])

    def test_compare_fixed_subset_without_changing_population(self):
        cid="UC"+"f"*22
        candidate(self.s,NOW,cid,prefix="f")
        self.s["candidates"][-1]["videos"]=80
        for row in self.one["rows"][:4]:
            row["published"]=NOW-34*DAY
        report=self.read()
        long=report["periods"][-1]
        self.assertIsNone(long["direction"])
        self.assertEqual((long["current"],long["previous"],long["delta"]),(11,4,None))
        sub=long["comparable"]
        self.assertEqual((sub["current"],sub["previous"],sub["delta"]),(6,4,2))
        self.assertEqual(sub["signals"][0]["current"],6)
        self.assertEqual([x["id"] for x in sub["channels"]],self.cids)
        self.assertEqual(sub["direction"]["reversed"],1)
        self.assertEqual((sub["direction"]["low"],sub["direction"]["high"]),(-3,5))
        self.assertEqual(sub["direction"]["trials"][0]["id"],self.cids[1])
        self.assertEqual((sub["prior"],sub["start"]),(long["prior"],long["start"]))

    def test_subset_needs_two_and_no_false_comparisons(self):
        self.s["candidates"][1]["videos"]=100
        report=self.read()
        for row in report["periods"]:
            self.assertNotIn("comparable",row)
            self.assertIsNone(row["direction"])
        self.s["hidden"]=[self.cids[1]]
        self.assertIsNone(self.read()["periods"][0]["direction"])

    def test_prior_only_topics_and_flat_direction(self):
        for row in self.one["rows"][:4]:
            row.update(published=NOW-10*DAY,title="آموزش پوکر پوزیشن")
        data=self.read()["periods"][0]
        self.assertTrue(any(x["previous"]==4 and not x["current"] for x in data["earlier"]))
        rows=[dict(id=str(i),name="Example",current=x,previous=y)
              for i,(x,y) in enumerate([(2,1),(1,3),(1,0)])]
        result=peer_activity.direction(rows,4,4)
        self.assertEqual((result["changed"],result["reversed"]),(3,0))
        self.assertEqual((result["low"],result["high"]),(-1,2))
