"""Offline search, filtering, scoring and cohort regression tests."""
import copy
import unittest
from unittest.mock import patch
import test_discovery16 as v16
from ultimate_channel_agent import precision as iq, rivals, intent, peer_review, pathways

DAY=iq.DAY

class Quality(unittest.TestCase):
    def setUp(self):
        lab=self.lab=v16.Search16()
        self.addCleanup(lab.doCleanups)
        lab.setUp()
        self.q=dict(fa="آموزش پوکر تگزاس هولدم")
        self.now=lab.clock
        self.call=lab.call

    def execute(self,z=None,budget=1):
        z=z or self.call("radar_plan",**self.q,budget=budget)
        return self.call("radar_scout",**z["queries"],parent=z["parent"],plan_id=z["planId"],
                         budget=z["cap"],step=z["selected"],online=True)

    def test_strict_language_and_domain_gates(self):
        def why(title,name=""):
            return iq.gate([title],name,self.q,True,True)
        for t in ["آموزش پوکر","تکنیک ساید پات","ایس‌کینگ جلوئه؟","پاکت کوئین یا آس؟",
                  "آموزش پات اودز","amoozeshe poker","Tahlile dast poker","پوکر برای مبتدی"]:
            self.assertIsNone(why(t),t)
        for t in ["How to play poker #فارسی","poker #پوکر","تعليم البوكر poker","آموزش خرید تتر",
                  "ترفند جی تی ای","ست لباس","رد دد و تقلب","Lady Gaga Poker Face"]:
            self.assertIsNotNone(why(t),t)
        self.assertEqual(why("آموزش پوکر","casinoBet"),"promotion")
        self.assertTrue(intent.hand("با پاکت کوئین چیکار می‌کنی؟"))
        self.assertEqual(peer_review.video_topic({"poker":True},{"title":"پات اودز چیست؟"}),"match")
        self.assertFalse(iq.persian("https://example.test/فارسی #پوکر"))
        self.assertFalse(iq.sample_language({"rows":[]},self.now)["passed"])

    def test_cross_niche_and_languages(self):
        self.assertIsNone(iq.gate(["macro lens tutorial"],"",{"en":"macro photography"},False,False))
        self.assertEqual(iq.gate(["football tutorial"],"",{"en":"macro photography"},False,False),"topic")
        self.assertIsNone(iq.gate(["آموزش عکاسی"],"",{"fa":"عکاسی"},False,False))
        self.assertIsNone(iq.gate(["Texas Hold'em poker"],"",dict(**self.q,en="poker"),True,True))
        self.assertEqual(iq.gate(["How to play poker"],"",self.q,True,True),"language")

    def test_pre_filter_and_verified_upload_language(self):
        def get(k,**kw):
            rows=self.lab.reader(k,**kw)
            if k=="search":
                for row in rows:
                    index=int(row["snippet"]["channelId"][-2:])
                    row["snippet"]["title"]=["How to play poker","آموزش ویندوز","ایس‌کینگ چطور؟"][min(2,index)]
            if k=="channels":
                for cid in self.lab.ids[:2]:self.assertNotIn(cid,kw["id"])
                for row in rows:row["snippet"]["publishedAt"]="2025-03-01T10:00:00Z"
            if k=="videos":
                for row in rows:
                    if row["snippet"]["channelId"]==self.lab.ids[2]:
                        row["snippet"]["title"]="How to play poker #پوکر"
            return rows
        with patch.object(rivals,"get_reader",return_value=(get,None)):
            b=self.execute()
        h=b["expanded"]
        self.assertEqual((h["unique"],h["early"],h["late"],h["saved"]),(10,2,1,8))
        self.assertEqual(h["earlyReasons"],dict(language=1,topic=1))
        self.assertEqual(h["newGroups"],dict(direct=7))
        self.assertEqual(h["grades"][0]["score"],70)
        self.assertEqual(h["steps"][0]["unseen"],10)
        self.assertNotIn(self.lab.ids[2],{x["id"] for x in b["peers"]})
        self.assertEqual(b["languages"],{"fa":7,"global":1})
        self.assertTrue(all(c["lang"]=="fa" for c in b["peers"] if c.get("originRun")==h["run"]))
        self.assertTrue(b["chains"][0]["full"])
        self.assertEqual(b["versions"][0]["direct"],7)

    def test_empty_search_uses_no_metadata_and_no_secret(self):
        def get(k,**kw):
            self.assertEqual(k,"search")
            rows=self.lab.reader(k,**kw)
            for r in rows:r["snippet"]["title"]="Other video #poker"
            return rows
        with patch.object(rivals,"get_reader",return_value=(get,None)):
            b=self.execute()
        self.assertEqual(b["expanded"]["early"],10)
        self.assertEqual(b["chains"][0]["fresh"],0)
        self.assertNotIn("Other video",str(b["expanded"]))
        self.assertNotIn("private",str(b["chains"]))

    def test_parallel_terms_chain_and_immutable_comparison(self):
        b=self.execute(budget=3)
        self.assertFalse(b["chains"][0]["full"])
        self.assertTrue(all(x["score"] is None for x in b["chains"][0]["grades"]))
        b=self.lab.advance(b)
        saved=copy.deepcopy(b["expanded"])
        z=self.call("radar_plan",parent=saved["run"],budget=3)
        b=self.execute(z)
        h=b["chains"][0]
        self.assertEqual(len(h["stages"]),2)
        self.assertEqual(h["calls"],6)
        self.assertEqual(h["fresh"],20)
        self.assertEqual(h["active"],20)
        self.assertEqual(len(h["screened"]),20)
        self.assertEqual(b["versions"][0]["perCall"],3.33)
        self.assertEqual(saved,b["history"][1])
        before_calls=len(self.lab.calls)
        self.call()
        self.assertEqual(before_calls,len(self.lab.calls))
        before=rivals.path(self.lab.p).read_bytes()
        self.lab.clock+=9*DAY
        b=self.call()
        self.assertFalse(b["chains"][0]["full"])
        self.assertIsNone(b["chains"][0]["active"])
        self.assertEqual(before,rivals.path(self.lab.p).read_bytes())

    def test_failed_queries_demoted_without_touching_other_topics(self):
        z=self.call("radar_plan",**self.q,budget=1)
        def get(k,**kw):
            self.assertEqual(k,"search")
            return [dict(id=dict(videoId=cid[-10:]+"0"),snippet=dict(channelId=cid,title="soccer")) for cid in self.lab.ids[:5]]
        with patch.object(rivals,"get_reader",return_value=(get,None)):
            self.execute(z)
        self.lab.clock+=DAY+10
        new=self.call("radar_plan",**self.q,budget=1)
        self.assertNotEqual(z["selected"],new["selected"])
        self.assertTrue(next(x["low"] for x in new["steps"] if x["id"]==z["selected"][0]))
        self.assertEqual(self.call("radar_plan",fa="سایز شرط در پوکر")["quality"]["history"],0)

    def test_growth_requires_dates_and_coverage(self):
        z=self.now
        items=[dict(id=str(n),published=z-n*DAY) for n in (1,6,9,15,37)]
        proof=dict(rows=items,at=z)
        v=iq.pulse(dict(subs=35,videos=90),proof,items,z)
        self.assertTrue(v["small"])
        self.assertFalse(v["new"] or v["covered"] or v["rising"])
        v=iq.pulse(dict(created=z-45*DAY,subs=None,videos=5),proof,items,z)
        self.assertTrue(v["new"] and v["rising"])
        self.assertEqual((v["current"],v["previous"],v["change"]),(4,1,300))
        self.assertIsNone(iq.created({"publishedAt":"2026-99-99"},z))
        self.assertIsNone(iq.created({"publishedAt":"2300-12-30T00:00:00Z"},z))
        self.assertTrue(iq.created({"publishedAt":"2015-03-06T00:00:00Z"},z))
        subs={"watched":{"x":{"name":"Named","history":[[z-DAY,100,30],[z,200,45]]}}}
        self.assertEqual(iq.subscribers(subs,z)[0]["delta"],15)
        subs["watched"]["x"]["history"][0][0]+=1
        self.assertFalse(iq.subscribers(subs,z))

    def test_followups_match_scope_and_repeat_only_once(self):
        z=self.call("radar_plan",**self.q,budget=1)
        self.execute(z)
        new=self.call("radar_plan",**self.q,budget=3)
        proven=[x for x in new["steps"] if x["source"]=="successful"]
        self.assertTrue(proven)
        self.assertTrue(any(x["id"] in new["selected"] for x in proven))
        self.assertEqual(len(set(x["id"] for x in new["steps"])),len(new["steps"]))
        self.assertFalse(any(x["source"]=="successful" for x in self.call("radar_plan",fa="قانون پوکر")["steps"]))
        self.assertFalse(any(x["source"]=="successful" for x in self.call("radar_plan",en="poker")["steps"]))
        self.assertNotIn("private",str(proven))

    def test_comparison_preserves_versions_and_conditions(self):
        first=self.execute()
        lab=self.lab
        s=rivals.state(lab.p)
        h=s["radar_history"][0]
        h["version"]="1.8.0"
        for k in ("precision","early","late","strict"):h.pop(k,None)
        for cid in h["new"][:2]:
            s["explore"][cid]["candidate"]["example"]="ترانه روز"
            x=next(x for x in h["outcomes"] if x["id"]==cid)
            for route in x["routes"]:route["title"]="ترانه روز"
        s["expanded"]=h
        rivals.save(lab.p,s)
        before=rivals.path(lab.p).read_bytes()
        res=self.call()
        self.assertEqual(res["chains"][0]["pre"],2)
        self.assertEqual(res["chains"][0]["active"],10)
        self.assertEqual(res["chains"][0]["kept"],8)
        self.assertEqual(res["versions"][0]["version"],"1.8.0")
        self.assertEqual(res["versions"][0]["direct"],10)
        self.assertEqual(before,rivals.path(lab.p).read_bytes())
        self.assertEqual(res["history"][0]["outcomes"],h["outcomes"])

    def test_counts_are_per_query_and_per_unique_channel(self):
        first=self.execute(budget=3)
        b=self.lab.advance(first)
        c=b["chains"][0]
        self.assertEqual(sum(g["direct"] for g in c["grades"]),30)
        self.assertEqual(c["recorded"],20)
        self.assertEqual(c["kept"],20)
        self.assertTrue(all(g["score"]==100 for g in c["grades"]))
        self.assertEqual(len(set(x["id"] for x in c["screened"])),20)
        self.assertTrue(any(len(x["stepIds"])>1 for x in c["screened"]))
