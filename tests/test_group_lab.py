from copy import deepcopy
from unittest import TestCase
from unittest.mock import patch
import test_production as fixtures
from ultimate_channel_agent import group_lab as gl,app,revisions,base


def sample(views=500,gained=1,first=240):
    return dict(views=views,gained=gained,first24=first,seconds=50,lost=0)


class Compare(TestCase):
    def setUp(self):
        lab=fixtures.Work()
        lab.setUp()
        self.addCleanup(lab.doCleanups)
        self.p,self.w=lab.p,lab.w

    def inspect(self,**params):
        body=dict(channel_id=self.p["channel_id"],window=revisions.key(self.w),expected=revisions.fingerprint(self.w))
        with patch.object(base,"save",side_effect=AssertionError):
            return app.run("lab","production_groups",dict(body,**params))

    def test_explicit_net_including_zero_without_inventing_gains(self):
        rows=[dict(sample(),net=n,gained=None,lost=None) for n in (0,-2,1)]
        group=gl.group(rows,"rate")
        self.assertEqual(group["net"],-1)
        self.assertIsNone(group["value"])
        self.assertIsNone(group["gained"])
        self.assertIsNone(gl.attributed_net(dict(gained=1,lost=0,net=0)))
        self.assertIsNone(gl.attributed_net(dict(gained=1,net=2)))
        self.assertIsNone(gl.attributed_net(dict(lost=2,net=-3)))
        self.assertIsNone(gl.attributed_net(dict(gained=0,net=True)))
        self.assertEqual(gl.attributed_net(dict(gained=1,lost=2)),-1)
        self.assertEqual(self.inspect(preset="story")["rate"]["a"]["net"],9)

    def test_sensitivity_and_weighted_totals(self):
        a=[sample(gained=1) for i in range(3)]+[sample(views=1500,gained=45,first=1000)]
        b=[sample(gained=3,first=100) for i in range(4)]
        self.assertEqual(gl.compare(a,b,"rate")["state"],"sensitive")
        self.assertEqual(gl.compare(a,b,"rate")["a"]["value"],16)
        self.assertEqual(gl.compare(a,b,"day")["state"],"same")
        self.assertEqual(gl.compare(a,b[:3],"day")["state"],"limited")
        self.assertEqual(gl.compare(a,a,"day")["state"],"tie")
        a[0]["gained"]=None
        self.assertIsNone(gl.compare(a,b,"rate")["a"]["value"])
        self.assertIsNone(gl.compare(a,b,"rate")["a"]["net"])
        self.assertEqual(gl.compare(a,b,"rate")["state"],"small")

    def test_day_one_single_source_and_conflicts(self):
        api=deepcopy(self.w)
        api["source"]="api"
        api["items"][0]["first24"]=999
        ids=[v["id"] for v in self.w["items"]]
        source,pool=gl.first_day(ids,[api,self.w],"long")
        self.assertEqual((source,pool[ids[0]]),("studio",150))
        api["source"]="studio"
        self.assertNotIn(ids[0],gl.first_day(ids,[api,self.w],"long")[1])
        self.assertFalse(gl.first_day(ids,[api,self.w],"short")[1])

    def test_temporary_groups(self):
        x=self.inspect(preset="manual",assign={"2"*11:"a","3"*11:"b"})
        self.assertEqual(x["day"]["state"],"small")
        self.assertEqual(x["rate"]["a"]["n"],1)
        self.assertEqual(x["rate"]["b"]["n"],1)
        self.assertEqual(self.inspect(preset="manual")["rate"]["a"]["n"],0)
        x=self.inspect(preset="story")
        self.assertEqual(x["rate"]["a"]["n"],2)
        self.assertEqual(x["rate"]["b"]["n"],3)

    def test_eligibility(self):
        for bad in (dict(floor=True),dict(floor=1),dict(format="unknown"),dict(expected="stale"),dict(online=True),
                    dict(assign={"other":"a"}),dict(assign={"1"*11:"c"}),dict(channel_id="foreign")):
            with self.assertRaises(ValueError):self.inspect(**bad)
        self.w["items"][0]["views"]=0
        self.w["items"][1]["views"]=99
        self.w["items"].append(self.w["items"][2])
        base.save(base.profile_dir("lab")/"windows"/"period.json",self.w)
        x=self.inspect(floor=100)
        self.assertEqual(x["discarded"],2)
        self.assertEqual(x["omitted"],2)

    def test_pairs_by_length_never_by_outcome(self):
        def video(i,seconds):
            return dict(id=str(i),seconds=seconds,views=i,gained=i)
        a=[video(1,74),video(2,82),video(3,152),video(4,165)]
        b=[video(10,61),video(11,70),video(12,73),video(13,78),video(14,145),video(15,None)]
        raw=gl.by_duration(a,b)
        self.assertEqual(len(raw),3)
        best=gl.closest(a,b,raw)
        self.assertEqual([(x["seconds"],y["seconds"]) for x,y in best],[(74,73),(82,78),(152,145)])
        self.assertEqual(len(set(x["id"] for pair in best for x in pair)),6)
        for v in b:v["views"]=0;v["gained"]=100
        self.assertEqual(gl.closest(a[::-1],b[::-1],raw),best)
        self.assertFalse(gl.by_duration([video(5,100)],[video(6,125.01)]))
        self.assertTrue(gl.by_duration([video(5,100)],[video(6,125)]))

    def test_paired_first_day_requires_both_readings(self):
        self.w["items"]=[dict(id=str(n)*11,title="Video",format="long",duration_iso="PT1M",
            views=100,gained=1,first24=5 if n!=3 else None) for n in range(1,7)]
        base.save(base.profile_dir("lab")/"windows"/"period.json",self.w)
        x=self.inspect(preset="manual",assign={str(n)*11:"a" if n<=3 else "b" for n in range(1,7)},matched=True)
        self.assertEqual(x["day"]["state"],"small")
        self.assertEqual(x["day"]["a"]["measured"],2)
        self.assertEqual(x["day"]["b"]["measured"],2)
        self.assertEqual(x["rate"]["b"]["n"],3)
        with self.assertRaises(ValueError):self.inspect(matched=1)
    def test_first_day_boundaries_and_stale_preview(self):
        stamp=1800000000
        key=self.w["items"][0]["id"]
        for age,usable in ((86399,False),(86400,True),(86401,True)):
            _,pool=gl.first_day([key],[self.w],"long",{key:stamp-age},stamp)
            self.assertEqual(key in pool,usable)
        with self.assertRaises(ValueError):self.inspect(basis="old")
