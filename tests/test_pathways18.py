"""1.8: deterministic offline discovery, failure accounting and provenance."""
import unittest
from unittest.mock import patch
from datetime import datetime,timezone
import test_discovery16 as v16
from ultimate_channel_agent import app,rivals,base,google,pathways as pw,peer_review,discovery


class Routes(unittest.TestCase):
    def setUp(self):
        lab=self.lab=v16.Search16()
        self.addCleanup(lab.doCleanups)
        lab.setUp()
        self.p=lab.p
        self.call=lab.call
        self.q={"fa":"آموزش پوکر تگزاس هولدم"}

    def preview(self,**params):
        return self.call("radar_plan",**(self.q|params))

    def payload(self,z,selected=None):
        return dict(**z["queries"],budget=z["cap"],parent=z["parent"],plan_id=z["planId"],
                    step=z["selected"] if selected is None else selected,online=True)

    def start(self,z=None,selected=None):
        return self.call("radar_scout",**self.payload(z or self.preview(),selected))

    def drain(self,b):
        while b["expanded"]["pending"]:
            b=self.lab.advance(b)
        return b

    def test_preview_private_inputs_never_leave_and_cap(self):
        before=rivals.path(self.p).read_bytes()
        z=self.preview(budget=6)
        self.assertEqual(self.lab.calls,[])
        self.assertEqual(before,rivals.path(self.p).read_bytes())
        self.assertGreater(z["total"],25)
        self.assertEqual(len(z["selected"]),6)
        self.assertNotIn("private",str(z))
        self.assertTrue(all(x["lang"]=="fa" for x in z["steps"]))
        self.assertEqual(len({x["id"] for x in z["steps"]}),z["total"])
        self.assertTrue({"own","finglish","synonym","related"}<={x["source"] for x in z["steps"]})
        self.assertTrue(any(x.get("before") for x in z["steps"]))
        self.assertEqual(z["planId"],self.preview(budget=6,lang="en")["planId"])
        for bad in (7,0,-1,True,"6"):
            with self.assertRaises(ValueError):self.preview(budget=bad)
        for text in ("https://example.test/x","@handle","1234567890",""):
            with self.assertRaises(ValueError):self.preview(fa=text)

    def test_refuses_stale_tampered_and_offline(self):
        z=self.preview()
        args=self.payload(z)
        for data in [dict(online=False),dict(plan_id="unknown"),dict(fa="new"),
                     dict(step=["arbitrary"]),dict(step=[]),dict(step=z["selected"]*2),
                     dict(step=[x["id"] for x in z["steps"][:4]])]:
            with self.assertRaises(ValueError):self.call("radar_scout",**(args|data))
        self.assertFalse(self.lab.calls)
        self.assertFalse(pw.ledger_path(self.p).exists())

    def test_chain_feedback_provenance_and_exclusion(self):
        z=self.preview()
        first=self.drain(self.start(z))
        h=first["expanded"]
        self.assertEqual((h["phase"],h["calls"],h["spent"],h["saved"]),(1,3,3,20))
        self.assertEqual(len(h["new"]),20)
        self.assertEqual(h["newGroups"],{"direct":20})
        self.assertEqual(first["discoveryStats"][0]["rate"],100)
        self.assertEqual(sum(r["direct"] for r in h["steps"]),30)
        self.assertEqual(first["discoveryStats"][0]["direct"],20)
        self.assertEqual(max(len(x["routes"]) for x in h["outcomes"]),2)
        self.assertTrue(h["outcomes"][0]["routes"][0]["video"])
        calls=[q for k,q in self.lab.calls if k=="search"]
        self.assertTrue(any(q["order"]=="viewCount" and q["publishedBefore"].endswith("Z") for q in calls))
        self.assertEqual([x["term"] for x in h["steps"]],[q["q"] for q in calls])
        self.assertFalse("private" in str(self.lab.calls))
        self.assertFalse(set(h["new"])&set(rivals.state(self.p)["watched"]))
        with self.assertRaises(ValueError):self.start(z)
        follow=self.preview(parent=h["run"])
        self.assertTrue(follow["skipped"]>=3)
        self.assertEqual(follow["strategy"],"deepen")
        self.assertEqual(follow["steps"][0]["source"],"previous")
        self.assertTrue(follow["steps"][0]["proof"])
        reads=sum(k=="playlistItems" for k,q in self.lab.calls)
        before=len(self.lab.calls)
        second=self.start(follow)
        self.assertEqual([k for k,q in self.lab.calls[before:]],["search"]*3)
        j=second["expanded"]
        self.assertEqual((j["phase"],j["spent"],j["chain"]),(2,6,h["run"]))
        self.assertEqual((j["saved"],j["excluded"],j["new"]),(0,20,[]))
        self.assertIsNone(second["discoveryStats"][0]["rate"])
        self.assertEqual(sum(k=="playlistItems" for k,q in self.lab.calls),reads)
        self.assertEqual(second["history"][1],h)
        with self.assertRaises(ValueError):self.preview(parent=h["run"])
        last=self.preview(parent=j["run"])
        self.assertEqual(last["strategy"],"broaden")
        b=self.start(last)
        self.assertEqual(b["expanded"]["phase"],3)
        with self.assertRaises(ValueError):self.preview(parent=b["expanded"]["run"])

    def test_review_queue_no_repeat_and_chain_cap(self):
        z=self.preview(budget=6)
        ids=[x["id"] for x in z["steps"] if x["mode"] in ("date","archive","relevance")]
        selected=[next(x["id"] for x in z["steps"] if x["mode"]==m) for m in ("date","archive","relevance")]
        selected+= [x for x in ids if x not in selected][:3]
        b=self.start(z,selected)
        self.assertEqual(b["expanded"]["pending"],18)
        with self.assertRaises(ValueError):self.preview(parent=b["expanded"]["run"])
        b=self.drain(b)
        self.assertEqual(sum(k=="search" for k,q in self.lab.calls),6)
        self.assertEqual(len(b["expanded"]["new"]),30)
        self.assertTrue(all(x["routes"] for x in b["expanded"]["outcomes"]))
        z=self.preview(parent=b["expanded"]["run"],budget=6)
        b=self.drain(self.start(z))
        self.assertEqual(b["expanded"]["spent"],12)
        z=self.preview(parent=b["expanded"]["run"])
        self.assertEqual((z["budget"],z["selected"]),(0,[]))
        with self.assertRaises(ValueError):self.start(z)

    def test_failure_does_not_replace_receipts_or_refund_attempt(self):
        z=self.preview()
        orig=self.lab.reader
        def fail(k,**kw):
            if k=="search":raise google.GoogleError(403,"limit","quotaExceeded")
            return orig(k,**kw)
        before=rivals.path(self.p).read_bytes()
        with patch.object(rivals,"get_reader",return_value=(fail,None)):
            with self.assertRaises(google.GoogleError):self.start(z)
        self.assertEqual(rivals.path(self.p).read_bytes(),before)
        new=self.preview()
        self.assertEqual(new["used"],1)
        self.assertNotIn(z["selected"][0],[x["id"] for x in new["steps"]])
        self.lab.clock+=pw.DAY
        self.assertEqual(self.preview()["used"],0)

    def test_per_profile_limit_and_legacy_cooldown(self):
        old=self.lab.call("radar_expand",**self.q,online=True)
        z=self.preview()
        self.assertEqual(z["skipped"],3)
        self.assertTrue(any(x["mode"]=="archive" and x["term"]==self.q["fa"] for x in z["steps"]))
        base.save(pw.ledger_path(self.p),[dict(at=self.lab.clock,id=str(i)) for i in range(24)])
        self.assertEqual(self.preview()["budget"],0)
        self.assertEqual(len(self.call()["history"]),1)
        with self.assertRaises(ValueError):self.start()
        self.assertEqual(self.call()["expanded"],old["expanded"])

    def test_generic_channel_and_language(self):
        s=rivals.state(self.p)
        s.update(queries={"en":"macro photography"},uploads={"1":"Macro photography outdoors","2":"Macro photography outdoors tips"})
        rivals.save(self.p,s)
        base.set_profile("lab",dict(name="Lens",topics=["nature"],lang="en",channel_id=self.p["channel_id"],zone="UTC"),False)
        z=self.call("radar_plan",en="macro photography")
        self.assertGreaterEqual(z["total"],20)
        self.assertNotIn("poker",str(z).lower())
        self.assertTrue(all(x["lang"]=="en" for x in z["steps"]))
        self.assertTrue(any(x["source"]=="own" for x in z["steps"]))
        self.assertTrue(peer_review.persian_title("Amoozesh Poker be zabane Farsi"))
        self.assertTrue(peer_review.persian_title("Tahlil dast poker"))
        self.assertFalse(peer_review.persian_title("Poker lesson #farsi"))
        self.assertIn("poker",pw.latin("آموزش پوکر",True))

    def test_unverified_video_has_no_link(self):
        orig=self.lab.reader
        def missing(k,**kw):
            if k=="videos" and kw["id"]=="abcdefghijk":return []
            rows=orig(k,**kw)
            if k=="search":
                for r in rows:r["id"]["videoId"]="abcdefghijk"
            return rows
        with patch.object(rivals,"get_reader",return_value=(missing,None)):
            b=self.start()
        self.assertTrue(b["expanded"]["outcomes"])
        self.assertTrue(all(not r["video"] for x in b["expanded"]["outcomes"] for r in x["routes"]))

    def test_archive_example_does_not_make_a_channel_active(self):
        z=self.preview(budget=1)
        archive=next(x for x in z["steps"] if x["mode"]=="archive")
        def reader(k,**kw):
            rows=self.lab.reader(k,**kw)
            if k=="videos":
                for row in rows:
                    row["snippet"]["publishedAt"]=datetime.fromtimestamp(
                        self.lab.clock-405*pw.DAY,timezone.utc).isoformat()
            return rows
        with patch.object(rivals,"get_reader",return_value=(reader,None)):
            b=self.start(z,[archive["id"]])
        self.assertEqual(b["expanded"]["newGroups"],{"archive":10})
        self.assertEqual(b["discoveryStats"][0]["direct"],0)
        self.assertTrue(all(x["routes"][0]["video"] for x in b["expanded"]["outcomes"]))

    def test_low_yield_cooled_then_demoted_and_released(self):
        z=self.preview()
        with patch.object(rivals,"get_reader",return_value=(lambda k,**kw:[],None)):
            h=self.start(z)["expanded"]
        self.assertTrue(all(x["unseen"]==0 for x in h["steps"]))
        self.lab.clock+=pw.DAY+1
        new=self.preview()
        self.assertEqual({x["id"] for x in new["steps"] if x.get("low")},set(z["selected"]))
        self.assertTrue(set(new["selected"]).isdisjoint(z["selected"]))
        self.lab.clock+=6*pw.DAY
        self.assertFalse(any(x.get("low") for x in self.preview()["steps"]))

    def test_finglish_recognized_from_titles_without_profile_hints(self):
        z=self.preview()
        x=next(x for x in z["steps"] if x["source"]=="finglish")
        def reader(k,**kw):
            rows=self.lab.reader(k,**kw)
            if k=="videos":
                for row in rows:
                    row["snippet"]["title"]=["Amoozesh poker texas holdem","Tahlil dast poker","How to read hands"][int(row["id"][-1])]
            return rows
        with patch.object(rivals,"get_reader",return_value=(reader,None)):
            b=self.start(z,[x["id"]])
        self.assertEqual(b["languages"],{"fa":10})
        self.assertEqual(b["expanded"]["newGroups"],{"direct":10})
        self.assertFalse(any("poker poker" in s["term"] for s in self.preview()["steps"]))

    def test_persian_compounds_and_actions_with_ambiguous_controls(self):
        ctx={"poker":True}
        for title in ("ایس‌کینگ جلوئه؟","ایس کوئین", "فرزاد سِت داشت و چک کرد", "آل‌این زد"):
            self.assertEqual(peer_review.video_topic(ctx,{"title":title}),"match",title)
        for title in ("ست لباس","چک بانک را چطور بگیرم؟","ست داشت و چک بانکی گرفت","شاهنامه و شاه"):
            self.assertNotEqual(peer_review.video_topic(ctx,{"title":title}),"match",title)
        self.assertTrue(peer_review.persian_title("امشب لایو https://m.twitch.tv/user/home"))
        self.assertFalse(peer_review.persian_title("Live stream tonight #پوکر"))

    def test_recent_persian_hand_evidence_changes_replay_only(self):
        z=self.preview(budget=1)
        def reader(k,**kw):
            rows=self.lab.reader(k,**kw)
            if k=="videos":
                for row in rows:
                    index=int(row["id"][-1])
                    row["snippet"]["title"]=["ایس‌کینگ مقابل جفت","آموزش دست پوکر","تحلیل بلوف در پوکر"][index]
                    row["snippet"]["publishedAt"]=datetime.fromtimestamp(
                        self.lab.clock-(23 if index==0 else 45)*pw.DAY,timezone.utc).isoformat()
            return rows
        with patch.object(rivals,"get_reader",return_value=(reader,None)):
            b=self.start(z)
        self.assertEqual(b["expanded"]["newGroups"],{"direct":10})
        s=rivals.state(self.p)
        old=s["radar_history"][0]
        old["version"]="1.8.0"
        old["newGroups"]={"quiet":10}
        for x in old["outcomes"]:
            x.update(autoGroup="quiet",group="quiet",matching30=0)
        s["expanded"]=old
        rivals.save(self.p,s)
        before=rivals.path(self.p).read_bytes()
        replay=self.call()
        self.assertEqual(replay["comparisons"][old["run"]]["groups"],{"direct":10})
        self.assertEqual(replay["discoveryStats"][0]["direct"],0)
        self.assertEqual(rivals.path(self.p).read_bytes(),before)
