"""1.12 regression suite. Synthetic profiles and hard failure on external requests."""
from unittest.mock import patch
import unittest
from copy import deepcopy
import test_horizons110 as prior
from ultimate_channel_agent import peer_intel as pi, peer_lab, rivals, pathways, scout_policy as policy, base, thumbnails

DAY=86400


class Intelligence(unittest.TestCase):
    setUp=prior.Horizons.setUp
    plan=prior.Horizons.plan
    start=prior.Horizons.start

    def samples(self):
        z=self.plan(1)
        return self.start(z,[next(s["id"]for s in z["steps"] if s["mode"]=="relevance")])

    def test_journal_reversible_manual_v_auto(self):
        b=self.samples()
        cid=self.ids[0]
        self.assertIn(cid,rivals.state(self.p)["peer_journal"])
        history=deepcopy(self.call()["history"])
        for i,k in enumerate(["ignored","auto"]):
            self.lab.clock+=60
            b=self.call("radar_feedback",peer=cid,choice=k)
            row=next(x for x in b["insight"]["cards"] if x["id"]==cid)
            self.assertEqual(row["auto"],"direct")
            self.assertEqual(row["group"],"ignored" if not i else "direct")
            self.assertEqual(row["events"][-1]["group"],k)
            self.assertEqual(b["history"],history)
        self.assertNotIn(cid,rivals.state(self.p)["peer_feedback"])
        self.assertEqual(sum(r["type"]=="manual" for r in row["events"]),2)

    def test_identical_names_and_immutable_local_reads(self):
        self.samples()
        s=rivals.state(self.p)
        for k in self.ids[:2]:s["explore"][k]["candidate"]["name"]="Same"
        rivals.save(self.p,s)
        before=rivals.path(self.p).read_bytes()
        calls=len(self.lab.calls)
        cards=self.call()["insight"]["cards"]
        self.assertEqual({x["id"] for x in cards if x["name"]=="Same"},set(self.ids[:2]))
        self.assertEqual(len(self.lab.calls),calls)
        self.assertEqual(rivals.path(self.p).read_bytes(),before)

    def test_expired_data_is_not_a_current_score(self):
        self.samples()
        self.lab.clock+=10*DAY
        row=next(x for x in self.call()["insight"]["cards"] if x["id"]==self.ids[1])
        self.assertFalse(row["activity"]["fresh"])
        self.assertIsNone(row["score"])
        self.assertFalse(row["emerging"])

    def test_counters_require_distinct_times_and_preserve_losses(self):
        t=self.lab.clock
        self.assertIsNone(pi.movement([[t-3,130,52],[t,135,53]],t)["subs"])
        x=pi.movement([[t-DAY,140,110],[t,149,100]],t)
        self.assertEqual(x["subs"]["delta"],-10)
        self.assertEqual(x["views"]["delta"],9)
        self.assertIsNone(pi.movement([[t-DAY,140,None],[t,149,100]],t)["subs"])
        self.assertIsNone(pi.movement([[t-DAY,140,0],[t,149,100]],t)["subs"]["rate"])

    def test_unknown_growth_excluded_from_score(self):
        c=dict(matches=10,weeks=8,viewSamples=10,typical=9999,lang="fa",same=True,share=100,active=10,teaching=10)
        a=pi.strength(c,{})
        self.assertEqual((a["value"],a["coverage"],a["confidence"]),(100,85,"medium"))
        b=pi.strength(c,dict(subs=dict(start=1,end=1+DAY,rate=0)))
        self.assertEqual((b["value"],b["coverage"],b["confidence"]),(85,100,"high"))
        c["matches"]=1
        self.assertIsNone(pi.strength(c,{})["value"])

    def signal(self,counts,total=9):
        t=self.lab.clock
        rows=[dict(id=str(n),views=300 if n<3 else 40,published=t-DAY*(1+n//3*30)) for n in range(9)]
        subset={str(n)for n in range(9) if n%3<counts[n//3]}
        return pi.activity(rows,subset,t,total,t)

    def test_shift_and_return_require_coverage(self):
        self.assertEqual(self.signal([0,3,3])["shift"],"away")
        self.assertEqual(self.signal([3,0,3])["shift"],"return")
        self.assertEqual(self.signal([3,1,1])["shift"],"toward")
        self.assertEqual(self.signal([3,3,3])["shift"],"steady")
        self.assertIn("reach",self.signal([3,3,3])["signals"])
        self.assertIn("pace",self.signal([3,1,1])["signals"])
        self.assertNotEqual(self.signal([3,0,3],total=100)["shift"],"return")

    def test_observed_emergence_needs_two_signals(self):
        self.samples()
        s=rivals.state(self.p)
        cid=self.ids[0]
        item=s["explore"][cid]
        item["candidate"]["subs"]=120
        t=self.lab.clock
        s["peer_journal"][cid]["points"]=[[t-DAY,1000,90]]
        rivals.save(self.p,s)
        row=next(x for x in self.call()["insight"]["cards"] if x["id"]==cid)
        self.assertTrue(row["emerging"])
        self.assertIn("subs",row["activity"]["signals"])
        self.assertEqual(row["growth"]["subs"]["delta"],30)

    def test_lab_identical_samples_and_no_feedback_leak(self):
        self.samples()
        labels={cid:True for cid in self.ids[:3]}
        r=peer_lab.create(self.p,labels,self.q,self.lab.clock)
        self.assertEqual((r["total"],r["tp"],r["changes"]),(3,3,0))
        self.call("radar_feedback",peer=self.ids[1],choice="ignored")
        self.assertEqual(self.call()["insight"]["lab"],r)
        with self.assertRaises(ValueError):peer_lab.create(self.p,labels,self.q,self.lab.clock)
        snap=base.read(peer_lab.path(self.p))
        snap["data"]["cases"][0]["expected"]=False
        with self.assertRaises(ValueError):peer_lab.evaluate(self.p,snap)

    def test_forecast_when_full_never_runs(self):
        base.save(pathways.ledger_path(self.p),[dict(id=str(i),at=self.lab.clock)for i in range(24)])
        z=self.plan()
        self.assertEqual(z["selected"],[])
        self.assertEqual(len(z["forecast"]["ids"]),6)
        with self.assertRaises(ValueError):self.start(z,z["forecast"]["ids"])
        self.assertEqual(self.lab.calls,[])

    def test_learning_needs_two_distinct_votes_and_matching_scope(self):
        b=self.samples()
        h=deepcopy(b["expanded"])
        h["steps"][0]["term"]="پوکر بانکرول"
        s=rivals.state(self.p)
        def preview(n=2,query=None):
            s["peer_feedback"]={k:dict(choice="ignored")for k in self.ids[:n]}
            m=policy.learn([h],query or self.q,s,self.lab.clock)
            x=dict(id="new",lang="fa",term="درس بانکرول")
            policy.annotate([x],m)
            return x["learning"]
        self.assertLess(preview(),0)
        self.assertEqual(preview(1),0)
        self.assertEqual(preview(2,dict(fa="آموزش زبان")),0)
        self.lab.clock+=31*DAY
        self.assertEqual(preview(),0)

    def test_duplicate_trails_deferred(self):
        rows=[dict(id=str(i),mode="relevance",source=str(i),term=str(i),lang="fa") for i in range(3)]
        chosen,pairs=policy.shortlist(rows,dict(trails={"0":set("abcdef"),"1":set("abcde"),"2":set("xyz")}),2,0)
        self.assertEqual(chosen,["0","2"])
        self.assertEqual(pairs[0]["percent"],83)

    def test_media_only_explicit_verified_ids_and_local_cache(self):
        self.samples()
        cid=self.ids[2]
        raw=b"\xff\xd8\xff"+b"0"*20+b"\xff\xd9"
        self.assertIsNone(thumbnails.avatar("https://example.test/no"))
        with patch.object(thumbnails,"avatar",return_value=raw),patch.object(thumbnails,"download",return_value=raw) as get:
            with self.assertRaises(ValueError):self.call("radar_images",peer=cid)
            with self.assertRaises(ValueError):self.call("radar_images",peer=self.ids[29],online=True)
            self.assertFalse(get.called)
            r=self.call("radar_images",peer=cid,online=True)
            self.assertEqual(r["saved"],4)
            self.assertEqual(get.call_count,3)
            self.assertEqual(thumbnails.read(self.p,cid,portrait=True)[0],raw)

    def test_refresh_uses_only_saved_id_preserves_prior_evidence(self):
        def read(k,**kw):
            rows=self.lab.reader(k,**kw)
            if k=="channels":
                for row in rows:row["statistics"]["viewCount"]="300"
            return rows
        self.enterContext(patch.object(rivals,"get_reader",return_value=(read,None)))
        self.samples()
        cid=self.ids[1]
        previous=self.call()
        slot=pathways.ledger_path(self.p).read_bytes()
        t=self.lab.clock
        for payload in [dict(peer=cid),dict(peer=self.ids[29],online=True),dict(peer=cid,online=True,observed=t-1)]:
            with self.assertRaises(ValueError):self.call("radar_observe",**payload)
        self.lab.clock+=DAY
        self.lab.calls.clear()
        b=self.call("radar_observe",peer=cid,observed=t,online=True)
        self.assertEqual([k for k,_ in self.lab.calls],["channels","playlistItems","videos"])
        self.assertEqual(previous["history"],b["history"])
        self.assertEqual(slot,pathways.ledger_path(self.p).read_bytes())
        points=next(x for x in b["insight"]["cards"] if x["id"]==cid)["points"]
        self.assertEqual([x[0] for x in points],[t,t+DAY])
        self.assertLess(b["replay"]["covered"],b["replay"]["total"])
        self.lab.unavailable=cid
        before=rivals.path(self.p).read_bytes()
        with self.assertRaises(ValueError):self.call("radar_observe",peer=cid,observed=t+DAY,online=True)
        self.assertEqual(before,rivals.path(self.p).read_bytes())

    def test_feedback_across_public_title_samples_reversible(self):
        self.samples()
        s=rivals.state(self.p)
        for k in self.ids[:3]:
            for v in s["explore"][k]["proof"]["rows"]:v["title"]="sports cars driving"
        s["peer_feedback"]={k:dict(choice="ignored")for k in self.ids[:2]}
        peers=[dict(id=k,score=45,group="inspect",feedback="auto") for k in self.ids[2:4]]
        ctx=dict(terms=set())
        after=pi.personalize(deepcopy(peers),s,ctx)
        self.assertEqual(after[1]["id"],self.ids[2])
        self.assertLess(after[1]["learned"]["delta"],0)
        self.assertEqual(after[1]["score"],45)
        del s["peer_feedback"][self.ids[0]]
        self.assertEqual(pi.personalize(deepcopy(peers),s,ctx),peers)

    def test_early_exclusion_has_a_file_without_made_up_counts(self):
        z=self.plan(1)
        cid=self.ids[19]
        def one(endpoint,**kw):
            self.assertEqual(endpoint,"search")
            return [dict(id=dict(videoId="abcdefghijk"),snippet=dict(title="بازی GTA6",channelTitle="amirgta",channelId=cid))]
        with patch.object(rivals,"get_reader",return_value=(one,None)):
            b=self.start(z,[next(s["id"]for s in z["steps"] if s["mode"]=="relevance")])
        r=next(v for v in b["insight"]["cards"] if v["id"]==cid)
        self.assertEqual((r["checked"],r["group"],r["score"],r["clips"]),(0,"filtered",None,[]))
        self.assertEqual(r["events"][0]["type"],"search")

    def test_profiles_launcher_has_no_scheduler(self):
        from ultimate_channel_agent import server
        with patch.object(server,"build") as build,patch.object(server.webbrowser,"open") as start,patch.object(
                server.threading.Thread,"start") as worker:
            srv=build.return_value.__enter__.return_value
            srv.local="127.0.0.1:1234"
            server.serve(0,profiles_page=True)
            start.assert_called_once_with("http://127.0.0.1:1234/#profiles")
            worker.assert_not_called()
