"""Leave one upload out without changing the saved sample, grades or feedback."""
import tempfile
import unittest
from copy import deepcopy
from pathlib import Path
from unittest.mock import patch
from test_radar import fixture, candidate, ME, NOW, DAY
from ultimate_channel_agent import app, base, google, rivals, peer_stability, peer_review


class Stability(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.enterContext(patch.object(base, "HOME", Path(tmp.name).resolve()))
        self.enterContext(patch.object(rivals.time, "time", return_value=NOW))
        self.enterContext(patch.object(google, "request", side_effect=AssertionError("network")))
        self.p = base.set_profile("lab", dict(name="Poker lab",lang="fa",channel_id=ME,
                                             avoid="betting sites",zone="UTC"),True)
        self.cid = "UC"+"d"*22
        self.s = fixture(self.p, NOW)
        candidate(self.s, NOW, self.cid)
        self.proof = self.s["reviews"][self.cid]
        self.rows = self.proof["rows"]

    def audit(self):
        rivals.save(self.p, self.s)
        before = rivals.path(self.p).read_bytes()
        usual = app.run("lab", "radar", {})
        result = app.run("lab", "radar", {"stability":True})
        self.assertEqual(before, rivals.path(self.p).read_bytes())
        self.assertNotIn("stability", usual)
        self.assertEqual(usual["peers"], result["peers"])
        return result["stability"]

    def test_exact_time_boundaries(self):
        for i, v in enumerate(self.rows):
            v["published"] = NOW-(30+i)*DAY
        self.rows[-1]["published"] = NOW-90*DAY-1
        x, = self.audit()["peers"]
        self.assertEqual((x["status"],x["flips"],x["lastActive"],len(x["rows"])), ("single",1,NOW,4))
        self.assertEqual(x["rows"][0]["group"], "quiet")
        self.assertEqual(x["rows"][0]["id"], self.rows[0]["id"])
        self.assertEqual(x["until"], NOW+peer_review.FRESH)

    def test_repeated_titles_do_not_hide_dependency(self):
        self.rows[:] = self.rows[:3]
        self.rows[0]["title"]="آموزش استراتژی پوکر #shorts"
        self.rows[1]["title"]="آموزش استراتژی پوکر! #جدید"
        x, = self.audit()["peers"]
        self.assertEqual((x["status"], x["flips"]), ("repeat",0))
        self.assertEqual(set(x["repeats"][0]["ids"]), {v["id"] for v in self.rows[:2]})

    def test_duplicate_sources_remove_id_everywhere(self):
        self.rows[:] = self.rows[:2]
        self.s["explore"] = {self.cid:dict(proof=deepcopy(self.proof),candidate=self.s["candidates"][0])}
        x, = self.audit()["peers"]
        self.assertEqual((x["status"], x["flips"],len(x["rows"])), ("single",2,2))
        self.assertTrue(all(v["group"]=="inspect" for v in x["rows"]))

    def test_stale_proof_never_backfilled(self):
        self.proof["at"] = NOW-peer_review.FRESH
        self.assertEqual(self.audit()["peers"], [])

    def test_manual_addition_excluded(self):
        self.rows[:] = self.rows[:1]
        self.s["peer_feedback"] = {self.cid:dict(choice="direct",at=NOW)}
        x = self.audit()
        self.assertEqual((x["peers"], x["manual"]), ([],1))

    def test_presence_not_same_as_first_verdict(self):
        x = peer_stability.lineage([
          dict(at=9,version="3",outcomes=[dict(id=self.cid,autoGroup="direct")]),
          dict(at=2,version="1",new=[self.cid]),
          dict(at=6,version="2",outcomes=[dict(id=self.cid,autoGroup="quiet",group="direct")])],self.cid)
        self.assertEqual(x["first"],dict(at=2,version="1",fresh=True))
        self.assertEqual(x["rated"],dict(at=6,version="2",fresh=False,group="quiet"))
        self.assertIsNone(peer_stability.lineage([],self.cid)["first"])

    def test_hidden_and_feedback(self):
        self.s["hidden"] = [self.cid]
        self.assertFalse(self.audit()["peers"])
        self.s["hidden"] = []
        self.s["peer_feedback"] = {self.cid:dict(choice="ignored",at=NOW)}
        self.assertEqual(self.audit()["trials"],0)
