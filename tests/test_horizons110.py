"""Offline contracts for 1.10. All IDs and responses here are fixtures."""
import unittest
from unittest.mock import patch
import test_discovery16 as v16
from ultimate_channel_agent import horizons as hz, rivals, benchmark, pathways, discovery, base


class Horizons(unittest.TestCase):
    def setUp(self):
        lab=self.lab=v16.Search16()
        self.addCleanup(lab.doCleanups)
        lab.setUp()
        self.p=lab.p
        self.call=lab.call
        self.ids=lab.ids
        self.q=dict(fa="آموزش پوکر تگزاس هولدم")

    def plan(self,budget=6):
        return self.call("radar_plan",**self.q,budget=budget)

    def start(self,z,selection=None,**flags):
        b=self.call("radar_scout",**z["queries"],budget=z["cap"],step=selection or z["selected"],
                    online=True,plan_id=z["planId"],**flags)
        while b["expanded"]["pending"]:b=self.lab.advance(b)
        return b

    def test_diversity_typed_search_and_small(self):
        z=self.plan()
        self.assertEqual(len(z["selected"]),6)
        self.assertTrue({"rising","channel"}<={s["mode"] for s in z["steps"] if s["id"] in z["selected"]})
        def get(k,**kw):
            if k=="search" and kw["type"]=="channel":
                self.assertEqual(kw["order"],"relevance")
                return [dict(id=dict(channelId=cid),snippet=dict(title="Poker ABC",description="آموزش پوکر"))
                       for cid in [self.ids[1],self.p["channel_id"],self.ids[1]]]
            if k=="search":
                self.assertIn("publishedAfter",kw)
                self.assertEqual(kw["order"],"date")
            rows=self.lab.reader(k,**kw)
            if k=="channels":
                for c in rows:c["statistics"]["subscriberCount"]="19"
            return rows
        with patch.object(rivals,"get_reader",return_value=(get,None)):
            b=self.start(z,z["selected"][:2])
        h=b["expanded"]
        self.assertEqual(h["reads"]["search"],2)
        self.assertEqual((h["saved"],h["unique"]),(11,11))
        self.assertTrue(any(c.get("pulse",{}).get("instructor") for c in b["peers"]))
        x=next(x for x in h["outcomes"] if x["id"]==self.ids[1])
        self.assertIsNone(x["routes"][0]["video"])
        self.assertEqual(h["steps"][0]["direct"],1)
        self.assertEqual(len(self.plan()["sources"][0]["videos"]),3)

    def test_repair_uses_listed_spare_within_cap(self):
        z=self.plan()
        used=[]
        def get(k,**kw):
            if k=="search":
                used.append(kw["q"])
                if len(used)==1:return []
            return self.lab.reader(k,**kw)
        with patch.object(rivals,"get_reader",return_value=(get,None)):
            h=self.start(z,adaptive=True)["expanded"]
        replacements=[x for x in h["steps"] if "trigger" in x]
        self.assertTrue(replacements)
        self.assertTrue(all(x["id"] in z["reserves"] for x in replacements))
        self.assertEqual(used,[x["term"] for x in h["steps"]])
        self.assertEqual(len(used),h["spent"])
        self.assertEqual(h["spent"],6)
        self.assertEqual(len(pathways.attempts(self.p,self.lab.clock)),6)
        self.assertEqual(h["reads"]["search"],6)

    def test_last_slot_never_creates_a_retry(self):
        z=self.plan(1)
        with patch.object(rivals,"get_reader",return_value=(lambda k,**kw:[],None)):
            h=self.start(z,adaptive=True)["expanded"]
        self.assertEqual(h["reads"],{"search":1})
        self.assertEqual(h["calls"],1)
        self.assertNotIn("replaced",h["steps"][0])

    def test_rejection_names_steps_and_reason(self):
        z=self.plan(1)
        def get(k,**kw):
            rows=self.lab.reader(k,**kw)
            if k=="search":
                for r in rows:
                    if r["snippet"]["channelId"]==self.ids[0]:
                        r["snippet"].update(channelTitle="Window tips",title="آموزش ویندوز")
            if k=="videos":
                for r in rows:
                    if r["snippet"]["channelId"]==self.ids[2]:
                        r["snippet"]["title"]="How to play poker"
            return rows
        with patch.object(rivals,"get_reader",return_value=(get,None)):
            h=self.start(z)["expanded"]
        self.assertEqual(h["rejected"][0]["name"],"Window tips")
        self.assertEqual(h["rejected"][0]["steps"],z["selected"])
        self.assertEqual([x["reason"] for x in h["rejected"]],["topic","sample"])
        self.assertEqual(self.call()["history"][0]["rejected"],h["rejected"])
        self.assertEqual(h["reads"]["playlistItems"],9)

    def test_reference_is_fixed_and_profile_bound(self):
        h=self.start(self.plan(1))["expanded"]
        labels={h["new"][0]:True,h["new"][1]:False}
        r=benchmark.install(self.p,labels,self.q,self.lab.clock)
        self.assertEqual([r[k] for k in ("tp","fp","fn","precision","recall")],[1,1,0,50,100])
        with self.assertRaises(ValueError):benchmark.install(self.p,labels,self.q,self.lab.clock)
        before=benchmark.path(self.p).read_bytes()
        self.lab.clock+=90*86400
        self.assertEqual(self.call()["benchmark"],r)
        self.assertEqual(benchmark.path(self.p).read_bytes(),before)
        self.assertTrue(benchmark.report(dict(self.p,channel_id=self.ids[4]))["error"])
        m=benchmark.metrics([dict(id="a",expected=True)],set(),0,"fixed")
        self.assertEqual(m["fn"],1)
        self.assertIsNone(m["precision"])

    def test_repetition_is_specific_to_scope_mode_and_history(self):
        x=dict(id="new",lang="fa",mode="channel",term="test",source="channel")
        raw=dict(x,found=10,fresh=1)
        self.assertIsNone(hz.repetition(x,{"x":dict(raw,id="old",term="another")}))
        self.assertEqual(hz.repetition(x,{"x":raw}),90)
        self.assertIsNone(hz.repetition(x,{"x":dict(raw,lang="en")}))
        self.assertIsNone(hz.repetition(x,{"x":dict(raw,mode="date")}))

    def test_public_urls_only(self):
        url="https://youtube.com/channel/"+self.ids[0]
        self.assertEqual(list(hz.references("x@y.test @nobody https://notyoutube.com/@fake https://youtube.com.evil/@fake "+url+
                         " http://youtu.be/0123456789A https://www.youtube.com/@MyTutor/videos")),
                         [("channel",self.ids[0]),("video","0123456789A"),("handle","@MyTutor")])

    def test_bounded_verified_hop(self):
        seeds=[dict(id=self.ids[0],name="Coach",videos=["abcdefghijk","0123456789A"])]
        keys=[]
        def get(k,**kw):
            keys.append((k,kw))
            if k=="channels" and "forHandle" in kw:return [dict(id=self.ids[4])]
            if k=="channels" and kw["id"]==self.ids[0]:
                return [dict(id=self.ids[0],snippet=dict(description="youtube.com/channel/"+self.ids[1]+
                      " youtube.com/watch?v=99999999999 "+" ".join("youtube.com/@user"+str(i) for i in range(10))))]
            if k=="videos" and kw["id"]=="99999999999":
                return [dict(id="99999999999",snippet=dict(channelId=self.ids[5]),status=dict(privacyStatus="public"))]
            if k=="videos":
                return [dict(id="abcdefghijk",status=dict(privacyStatus="private"),
                         snippet=dict(channelId=self.ids[0],description="youtube.com/channel/"+self.ids[2])),
                        dict(id="0123456789A",status=dict(privacyStatus="public"),
                         snippet=dict(channelId=self.ids[0],description="youtube.com/channel/"+self.ids[3]))]
            return [dict(id=cid)for cid in kw["id"].split(",")]
        rows,n=hz.linked(get,seeds,self.p["channel_id"],{self.ids[1]})
        self.assertEqual({x["id"] for x,r in rows},set(self.ids[3:6]))
        self.assertEqual(n,13)
        self.assertEqual(sum("forHandle" in q for k,q in keys),4)
        self.assertFalse(any(k=="search" for k,q in keys))

    def test_network_receipt_no_link_to_unverified_video(self):
        self.start(self.plan(1))
        z=self.plan()
        self.assertTrue(z["sources"])
        self.assertTrue(any(x["source"]=="pattern" and x["proof"] for x in z["steps"]))
        def get(k,**kw):
            if k=="search":return []
            rows=self.lab.reader(k,**kw)
            if k=="channels" and kw["part"]=="snippet":
                for r in rows:r["snippet"]["description"]="youtube.com/channel/"+self.ids[27]+" unneeded text"
            return rows
        with patch.object(rivals,"get_reader",return_value=(get,None)):
            h=self.start(z,z["selected"][:1],read_links=True)["expanded"]
        self.assertEqual(h["new"],[self.ids[27]])
        self.assertEqual(h["network"]["resolved"],1)
        self.assertEqual(h["reads"]["search"],1)
        self.assertEqual(h["outcomes"][0]["routes"],[])
        self.assertTrue(h["outcomes"][0]["linked"]["source"])
        self.assertNotIn("unneeded text",str(h))
        self.assertEqual(h["grades"][0]["fresh"],0)
        v=self.call()["versions"][0]
        self.assertEqual((v["fresh"],v["linksOnly"],v["perCall"]),(11,1,5.0))

    def test_overlap_with_links_is_attributed_once(self):
        self.start(self.plan(1))
        z=self.plan()
        def get(k,**kw):
            rows=self.lab.reader(k,**kw)
            if k=="channels" and kw["part"]=="snippet":
                for x in rows:x["snippet"]["description"]="youtube.com/channel/"+self.ids[12]
            return rows
        selected=[next(x["id"] for x in z["steps"] if x["mode"]=="rising")]
        with patch.object(rivals,"get_reader",return_value=(get,None)):
            b=self.start(z,selected,read_links=True)
        self.assertEqual(b["versions"][0]["linksOnly"],0)
        self.assertEqual(b["expanded"]["unique"],10)
        self.assertEqual(b["expanded"]["reads"]["playlistItems"],10)
        self.assertEqual(len([v for v in b["expanded"]["outcomes"] if v.get("linked")]),1)

    def test_explicit_controls_off_and_missing_channel(self):
        self.start(self.plan(1))
        z=self.plan()
        def get(k,**kw):
            if k=="search" and kw["type"]=="channel":
                return [dict(id=dict(channelId=self.ids[25]),snippet=dict(title="کانال پوکر",description=""))]
            if k=="search" or k=="channels" and kw["part"]=="snippet,statistics":return []
            self.fail("Unexpected link lookup")
        with patch.object(rivals,"get_reader",return_value=(get,None)):
            h=self.start(z,adaptive=False,read_links=False)["expanded"]
        self.assertEqual(h["reads"],dict(search=6,channels=1))
        self.assertIsNone(h["network"])
        self.assertEqual([x["id"] for x in h["steps"]],z["selected"])
        self.assertEqual(h["rejected"][0]["reason"],"unavailable")

    def test_repairs_do_not_replace_specialist_or_other_language_slots(self):
        steps=[dict(lang="fa",mode="relevance",id="a",term="الف"),
               dict(lang="fa",mode="channel",id="b",term="ب"),
               dict(lang="fa",mode="rising",id="c",term="پ"),
               dict(lang="en",mode="date",id="d",term="a")]
        hz.repair(steps,0,[dict(lang="fa",mode="relevance",id="e",term="ت")])
        self.assertEqual([x["id"] for x in steps],list("abcd"))
