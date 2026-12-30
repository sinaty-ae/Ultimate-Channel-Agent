"""An elapsed window, a near-time read and an exact analytics row are distinct."""
from unittest import TestCase
from unittest.mock import patch
from test_production import kit
from ultimate_channel_agent import milestones,performance


class Milestones(TestCase):
    def test_boundaries(self):
        for hours,tolerance in performance.TARGETS.items():
            due=100+hours*3600
            for offset,key in [(-tolerance*60-1,"waiting"),(-tolerance*60,"open"),
                               (0,"open"),(tolerance*60,"open"),(tolerance*60+1,"missing")]:
                r=milestones.milestone(100,hours,due+offset,None)
                self.assertEqual(r["state"],key)
                self.assertEqual(r["due"],due)
        self.assertEqual(milestones.milestone(0,24,500,None)["state"],"unknown")

    def test_explicit_and_near_time_offsets(self):
        exact=dict(views=0,approximate=False,seconds=86400,source="studio")
        self.assertEqual(milestones.milestone(100,24,86500,exact)["state"],"exact")
        sample=dict(exact,approximate=True,seconds=86390,at=86490,published=100)
        x=milestones.milestone(100,24,86490,sample)
        self.assertEqual((x["state"],x["offset"]),("near",-10))
        for bad in [dict(exact,views=True),dict(exact,views=-1),dict(exact,seconds=86399),
                    dict(sample,at=91000),dict(sample,published=20),dict(exact,approximate=None)]:
            self.assertEqual(milestones.milestone(100,24,86510,bad)["state"],"conflict")
        self.assertEqual(milestones.milestone(100,24,86499,exact)["state"],"conflict")

    def test_exclude_inconsistent_peers_and_keep_48h(self):
        items={str(i):dict(id=str(i),title=str(i),format="long",published=100) for i in range(6)}
        obs={k:{"48":dict(seconds=172800,views=int(k)*3,source="studio",approximate=False)}
             for k in items}
        obs["4"]["48"]["approximate"]=True
        obs["5"]["48"]["seconds"]=86400
        with patch.object(kit,"library",return_value=([],items)),patch.object(performance,"checkpoints",return_value=obs):
            rows=kit.results(dict(channel_id="test"),[],180000)
        self.assertEqual(milestones.totals(rows)["48"],dict(exact=4,near=1,conflict=1))
        self.assertEqual(rows[0]["measures"][0]["n"],3)
        self.assertEqual(rows[4]["measures"][0]["n"],0)
        self.assertEqual(rows[5]["measures"],[])

    def test_api_unix_seconds_with_fractions_and_inconsistent_values(self):
        sample=dict(seconds=86402.125,at=86502.625,published=100.5,source="api",views=1,approximate=True)
        self.assertEqual(milestones.milestone(100,24,86600,sample)["state"],"near")
        for bad in [dict(sample,seconds=float("nan")),dict(sample,at=True),dict(sample,seconds=float("inf")),
                    dict(sample,source=None),dict(sample,at=86504.5),dict(sample,published=111.5)]:
            self.assertEqual(milestones.milestone(100,24,86600,bad)["state"],"conflict")

    def test_upcoming_retains_open_window_and_skips_sampled_or_unknown(self):
        now=10*86400
        rows=[]
        for i,offset in enumerate([20,-100,72*3600+1,72*3600,600,0,1800]):
            mark=milestones.milestone(now+offset-168*3600,168,now,None)
            if i==4:mark.update(state="near")
            if i==5:mark.update(state="unknown",due=None)
            if i==6:mark.update(state="conflict")
            rows.append(dict(id=str(i),milestones={"168":mark}))
        todo=milestones.upcoming(rows,now)
        self.assertEqual([x["id"] for x in todo],["1","0","3"])
        self.assertEqual(todo[0]["state"],"open")
        self.assertEqual(todo[0]["hours"],168)
