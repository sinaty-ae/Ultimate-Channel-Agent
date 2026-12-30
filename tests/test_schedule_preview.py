"""Dry run of local time conversion and collision handling."""
from copy import deepcopy
from unittest import TestCase
import test_production as fixtures
from ultimate_channel_agent import production

class Schedule(TestCase):
    def setUp(self):
        lab=fixtures.Work()
        self.addCleanup(lab.doCleanups)
        lab.setUp()
        self.lab=lab
        self.p=lab.p
        self.first=lab.update("new",fields=lab.fields)["focus"]["card"]["id"]

    def preview(self,clock,**kw):
        args=dict(expected=self.lab.rev,id=self.lab.card,channel_id=self.p["channel_id"],clock=clock,
            day="2031-02-01",zone="Europe/Stockholm",fold="auto")
        args.update(kw)
        return self.lab.call("production_slot_preview",**args)

    def test_midnight_and_dst(self):
        result=self.preview("22:30")
        zones={x["zone"]:x["day"] for x in result["times"][0]["times"]}
        self.assertEqual(zones["Asia/Tehran"],"2031-02-02 01:00")
        self.assertIsNone(production.book(self.p)["cards"][0]["slot"])
        with self.assertRaises(ValueError):self.preview("02:30",day="2031-03-30")
        with self.assertRaises(ValueError):self.preview("02:30",day="2031-10-26")
        first,second=[self.preview("02:30",day="2031-10-26",fold=i)["times"][0]["at"] for i in ("0","1")]
        self.assertEqual(second-first,3600)

    def test_conflicts_before_save_and_alternatives(self):
        lab=self.lab
        lab.update("slot",day="2031-02-01",zone="Europe/Stockholm",clock="11:00")
        lab.update("new",fields=dict(lab.fields,title="other"))
        unchanged=production.path(self.p).read_bytes()
        result=self.preview("11:10")
        self.assertEqual(result["conflicts"],1)
        self.assertEqual(result["times"][0]["conflicts"],["A sample"])
        for x in result["alternatives"]:
            self.assertEqual(self.preview(x["clock"],fold=x["fold"])["conflicts"],0)
        self.assertEqual(len(result["alternatives"]),3)
        self.assertEqual(self.preview("12:00")["conflicts"],0)
        for arg in (dict(expected=0),dict(channel_id="foreign"),dict(day=""),dict(batch=True),dict(online=True)):
            with self.assertRaises(ValueError):self.preview("12:00",**arg)
        self.assertEqual(unchanged,production.path(self.p).read_bytes())
        self.assertFalse(lab.lab.calls)

    def test_two_item_dry_run_never_mutates_board(self):
        lab=self.lab
        lab.update("new",fields=dict(lab.fields,title="second"))
        db=production.book(self.p)
        for index,c in enumerate(db["cards"]):
            c["origin"]=dict(set="set",index=index,offset=index,size=2)
        original=deepcopy(db)
        result=production.slot_preview(self.p,db,dict(expected=lab.rev,id=lab.card,channel_id=self.p["channel_id"],
            clock="08:30",day="2031-03-29",zone="Europe/Stockholm",batch=True),lab.lab.clock)
        self.assertEqual(len(result["times"]),2)
        self.assertEqual(result["times"][1]["at"]-result["times"][0]["at"],23*3600)
        self.assertEqual(db,original)
