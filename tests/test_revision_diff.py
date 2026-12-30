"""Saved period comparisons stay read-only and use the exact same candidate as a restore."""
from copy import deepcopy
from unittest import TestCase
from unittest.mock import patch
import test_phase12 as fixtures
from ultimate_channel_agent import app,base,revisions,metrics,window_health


class RevisionCheck(TestCase):
    def setUp(self):
        lab=fixtures.Release()
        lab.setUp()
        self.addCleanup(lab.doCleanups)
        self.p=lab.p
        self.old=lab.write(300)
        self.old["items"][0]["lifetime"]={"viewCount":400}
        self.old["observed"]="2026-03-19T13:15:00+00:00"
        self.path=revisions.target(lab.p,self.old)
        base.save(self.path,self.old)
        self.now=deepcopy(self.old)
        self.now["observed"]="2026-03-19T14:15:00+00:00"
        self.now["items"][0]["lifetime"]["viewCount"]=415
        revisions.store(lab.p,self.now,True)
        self.root=revisions.versions_dir(self.p,self.now)
        self.args=dict(channel_id=self.p["channel_id"],window=revisions.key(self.old),
                       expected=revisions.fingerprint(self.now),version=revisions.fingerprint(self.old))
        self.older=self.root/(self.args["version"]+".json")

    def compare(self,**params):
        with patch.object(base,"save",side_effect=AssertionError):
            return app.run("lab","compare_revision",dict(self.args,**params))

    def test_separate_lifetime(self):
        before=self.path.read_bytes(),self.older.read_bytes()
        x=self.compare()
        self.assertEqual((x["matched"],x["lifetimeChanged"],x["periodChanged"]),(1,1,0))
        self.assertEqual(x["lifetimeDelta"],15)
        self.assertEqual(x["summary"][0],dict(key="views",older=300,current=300,delta=0))
        self.assertEqual((self.path.read_bytes(),self.older.read_bytes()),before)

    def test_changed_period_and_coverage(self):
        self.now["items"][0].update(views=311,format="short")
        self.now["items"][0].pop("lifetime")
        self.now["items"].append(dict(id="new",title="Another",views=40,format="long"))
        base.save(self.path,self.now)
        x=self.compare(expected=revisions.fingerprint(self.now))
        self.assertEqual(x["periodChanged"],1)
        self.assertEqual(x["changes"][0]["period"][0]["delta"],11)
        self.assertIsNone(x["changes"][0]["lifetime"][0]["delta"])
        self.assertIsNone(x["lifetimeDelta"])
        self.assertIn("format",x["changes"][0]["metadata"])
        self.assertEqual(x["onlyCurrent"][0]["title"],"Another")
        self.assertEqual(x["summary"][0]["delta"],51)
        self.now["items"].append(self.now["items"][0])
        base.save(self.path,self.now)
        y=self.compare(expected=revisions.fingerprint(self.now))
        self.assertEqual((y["ignored"],y["matched"]),(3,0))

    def test_wrong_profile_or_stale(self):
        for arg in (dict(channel_id="foreign"),dict(expected="stale"),dict(version="x"),dict(version=self.args["expected"])):
            with self.assertRaises(ValueError):self.compare(**arg)
        self.now["items"][0]["views"]=333
        base.save(self.path,self.now)
        with self.assertRaises(ValueError):self.compare()

    def test_invalid_archive_cannot_take_over_or_break_active_report(self):
        source=base.read(self.older)
        for k,row in enumerate([{"data":self.old},dict(source,saved=None),dict(source,channel="foreign"),
                                dict(source,data={"unrecognized":"private"}),dict(source,saved="not a date")]):
            base.save(self.older,row)
            desk=metrics.snapshot(self.p,self.args["window"])
            self.assertEqual((desk["versions"],desk["version_issues"]),([],1),k)
            self.assertNotIn("private",str(desk))
            with self.assertRaises(ValueError):self.compare()
            with self.assertRaises(ValueError):revisions.recover(self.p,self.args["window"],self.args["version"],self.args["expected"])
            self.assertEqual(base.read(self.path),self.now)

    def test_legacy_gaps_and_bad_daily_rows(self):
        row=dict(day="2026-03-16",views=1,averageViewPercentage=121.6)
        self.assertFalse(window_health.check(self.p,dict(self.now,daily=[row,dict(day="2026-03-17",views=None)])))
        for days in ([row,row],[dict(row,views=True)],[dict(row,day="2026-03-20")],[dict(row,subscribersLost=1.5)],
                     [dict(row,estimatedMinutesWatched=-1)],[dict(row,day="2026-03-17"),row],[dict(row,day=10)]):
            bad=dict(self.old,daily=days)
            self.assertEqual(window_health.check(self.p,bad),"daily")
            with self.assertRaises(ValueError):revisions.commit(self.p,[(self.path,bad)])
        self.assertEqual(base.read(self.path),self.now)

    def test_corrupted_current_backup_does_not_replace_valid_snapshot(self):
        path=self.root/(self.args["expected"]+".json")
        base.save(path,dict(data=self.now,channel="other",saved="2026-03-19T20:20:00Z"))
        with self.assertRaises(ValueError):revisions.recover(self.p,self.args["window"],self.args["version"],self.args["expected"])
        self.assertEqual(base.read(self.path),self.now)
