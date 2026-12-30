"""Forward-only measurement on an isolated board, using a fixed clock."""
from copy import deepcopy
from datetime import datetime,timezone,timedelta
from unittest import TestCase
from unittest.mock import patch
import test_production as fixtures
from ultimate_channel_agent import pilot,production

DAY=86400

class Trial(TestCase):
    def setUp(self):
        lab=fixtures.Work()
        self.addCleanup(lab.doCleanups)
        lab.setUp()
        self.lab=lab
        self.p=lab.p
        self.now=lab.lab.clock
        self.new="Pilot-New01"
        lab.update("new",fields=dict(lab.fields,reviewed=True))
        lab.update("stage",stage="ready")
        self.ctx=pilot.context(self.p)
        mock=patch.object(pilot,"context",return_value=self.ctx)
        mock.start()
        self.addCleanup(mock.stop)

    def plan(self):
        return self.lab.call("production_trial_preview",id=self.lab.card)

    def register(self,key="day"):
        plan=self.plan()
        focus=self.lab.update("register_trial",confirmed=True,measure=key,proof=plan["proof"])["focus"]
        self.assertNotIn("trial",focus["card"])
        self.assertNotIn("known",focus["trial"])
        self.assertEqual(focus["trial"]["state"],"unlinked")
        c=production.book(self.p)["cards"][0]
        self.ctx[1][self.new]=dict(title=c["title"],format=c["format"],published=self.now+10)
        return dict(c,video=self.new,stage="linked")

    def grade(self,c,days=2):
        return pilot.result(self.p,c,self.now+days*DAY,self.ctx)

    def test_confirmation_and_locking(self):
        x=self.plan()
        self.assertEqual(len(x["choices"]),6)
        self.assertFalse(x["choices"][1]["eligible"])
        for key,proof,confirmed in (("bad",x["proof"],True),("day","bad",True),("week",x["proof"],True),("day",x["proof"],False)):
            with self.assertRaises(ValueError):
                self.lab.update("register_trial",measure=key,proof=proof,confirmed=confirmed)
        self.ctx[1]["y"*11]=dict(title="prior",format="long",published=self.now)
        with self.assertRaises(ValueError):
            self.lab.update("register_trial",measure="day",proof=x["proof"],confirmed=True)
        self.register()
        with self.assertRaises(ValueError):self.plan()
        self.assertEqual(len(self.lab.call("production_review")["trials"]),1)
        self.lab.update("stage",stage="archived")
        with self.assertRaises(ValueError):self.lab.update("withdraw_trial",confirmed=True)
        self.lab.update("stage",stage="writing")
        self.lab.update("withdraw_trial",confirmed=True)
        self.assertEqual(self.lab.call("production_review")["trials"],[])

    def test_exact_checkpoint_only(self):
        c=self.register()
        base=c["trial"]["plan"]["reference"]
        self.assertEqual(self.grade(c,1)["state"],"waiting")
        self.assertEqual(self.grade(c)["state"],"exact")
        self.ctx[2][self.new]={"24":dict(seconds=DAY,views=200,approximate=True,source="monitor")}
        self.assertEqual(self.grade(c)["state"],"exact")
        for views,above in [(0,False),(int(base),False),(int(base)+1,True)]:
            self.ctx[2][self.new]["24"].update(views=views,approximate=False,source=c["trial"]["plan"]["source"])
            result=self.grade(c)
            self.assertEqual(result["state"],"graded")
            self.assertEqual(result["above"],above)
            self.assertEqual(result["median"],base)
        self.ctx[2][self.new]["24"]["views"]=-1
        self.assertEqual(self.grade(c)["state"],"exact")
        self.assertFalse(self.lab.lab.calls)

    def test_new_target_locks_source_and_honors_legacy(self):
        c=self.register()
        expected=c["trial"]["plan"]["source"]
        self.assertTrue(expected)
        self.ctx[2][self.new]={"24":dict(seconds=DAY,views=200,approximate=False,source="other")}
        self.assertEqual(self.grade(c)["state"],"source")
        self.assertNotIn("ratio",self.grade(c))
        c["trial"]["plan"].pop("source")
        self.assertEqual(self.grade(c)["state"],"graded")

    def test_exact_sources_cannot_be_pooled(self):
        items={str(i):dict(format="long",published=self.now-4*DAY) for i in range(6)}
        marks={vid:{"24":dict(seconds=DAY,views=100 if int(vid)<3 else 400,
                       source="studio" if int(vid)<3 else "api",approximate=False)} for vid in items}
        def day():return pilot.options(self.p,dict(format="long"),self.now,([],items,marks))[0]
        self.assertEqual((day()["source"],day()["n"],day()["reference"]),("studio",3,100))
        del marks["0"]
        self.assertEqual((day()["source"],day()["reference"]),("api",400))
        del marks["4"]
        self.assertEqual((day()["n"],day()["eligible"]),(2,False))

    def test_unrelated_or_unverified_uploads(self):
        c=self.register()
        for change,state in ((dict(format="unknown"),"format"),(dict(title="another"),"title"),
                             (dict(published=0),"date"),(dict(published=self.now),"historical")):
            v=self.ctx[1][self.new]
            with patch.dict(v,change):self.assertEqual(self.grade(c)["state"],state)
        self.assertEqual(self.grade(dict(c,script="new"))["state"],"changed")
        self.assertEqual(self.grade(dict(c,stage="archived"))["state"],"archived")
        c["trial"]["known"].append(self.new)
        self.assertEqual(self.grade(c)["state"],"historical")
        with self.assertRaises(ValueError):pilot.register(self.p,c,dict(op="withdraw_trial",confirmed=True),self.now)

    def test_no_mixed_or_near_peers(self):
        rows,items,points=deepcopy(self.ctx)
        for i,k in enumerate(k for k in items if k in points):
            if i>=3:items[k]["format"]="short"
            elif i==2:points[k]["24"]["approximate"]=True
        option=pilot.options(self.p,self.lab.fields,self.now,(rows,items,points))[0]
        self.assertFalse(option["eligible"])
        self.assertEqual(option["n"],2)

    def test_period_locks_age_source_and_size(self):
        c=self.register("gain")
        w=deepcopy(self.lab.w)
        end=datetime.fromtimestamp(self.now,timezone.utc).date()+timedelta(days=9)
        w.update(start=str(end-timedelta(days=27)),end=str(end),source="api")
        w["items"][0].update(id=self.new,views=1000,gained=20)
        for i,r in enumerate(w["items"][1:]):
            r.pop("published",None)
            r.update(views=1000,gained=10)
            self.ctx[1][r["id"]]=dict(published=self.now-i*DAY,format="long")
        self.ctx[0].insert(0,w)
        self.assertEqual(self.grade(c,12)["state"],"period")
        w.update(source="studio")
        self.assertEqual(self.grade(c,7)["state"],"period")
        self.assertEqual(self.grade(c,12)["ratio"],2)
        w["items"][0]["views"]=99
        self.assertEqual(self.grade(c,12)["state"],"period")
        w["items"][0]["views"]=1000
        for row in w["items"][1:3]:self.ctx[1][row["id"]]["published"]=self.now-10*DAY
        self.assertEqual(self.grade(c,12)["state"],"period")
