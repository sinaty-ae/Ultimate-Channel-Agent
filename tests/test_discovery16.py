"""Phase 1.6 regressions. Offline profiles, no external requests."""
from collections import Counter
import copy
from datetime import datetime, timezone
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from test_radar import ME,DIRECT,NOW,DAY,candidate,fixture
from ultimate_channel_agent import app,base,rivals,google,intent,discovery


class Search16(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.enterContext(patch.object(base,"HOME",Path(tmp.name).resolve()))
        self.enterContext(patch.object(google,"request",side_effect=AssertionError("network not allowed")))
        self.clock=NOW
        self.enterContext(patch.object(rivals.time,"time",side_effect=lambda:self.clock))
        self.p=base.set_profile("lab",dict(name="Poker class",lang="fa",channel_id=ME,
                      topics=["private concept"],brand="private notes",zone="UTC"),True)
        s=fixture(self.p,NOW)
        s["uploads"]={"z"*11:"آموزش بلوف پوکر","z"*10+"1":"چطور بلوف بزنیم"}
        rivals.save(self.p,s)
        self.calls=[]
        self.ids=["UC"+str(i).zfill(22) for i in range(30)]
        self.fail=False
        self.unavailable=None
        self.enterContext(patch.object(rivals,"get_reader",return_value=(self.reader,None)))

    def reader(self,endpoint,**args):
        self.calls.append((endpoint,args))
        if endpoint=="search":
            offset={"date":10,"relevance":0,"viewCount":20}[args["order"]]
            return [dict(id=dict(videoId=cid[-10:]+"0"),snippet=dict(channelId=cid,title="درس پوکر"))
                    for cid in self.ids[offset:offset+10]]*2
        if endpoint=="channels":
            return [dict(id=cid,snippet=dict(title="ویدیوی پوکر "+cid[-2:]),statistics=dict(videoCount="3"),
                         contentDetails={"relatedPlaylists":{"uploads":cid}}) for cid in args["id"].split(",")
                    if cid!=self.unavailable or "contentDetails" not in args["part"]]
        if endpoint=="playlistItems":
            if self.fail:raise google.GoogleError(403,"limit","quotaExceeded")
            return [dict(contentDetails=dict(videoId=args["playlistId"][-10:]+str(n))) for n in range(3)]
        self.assertEqual(endpoint,"videos")
        return [dict(id=vid,status=dict(privacyStatus="public"),statistics=dict(viewCount="100"),
                     snippet=dict(title=["حالت های مختلف پوزیشن در پوکر چیست","آموزش پوکر برای مبتدی","KQ off suited"][int(vid[-1])],
                     channelId=self.ids[int(vid[:10])],publishedAt=datetime.fromtimestamp(NOW-DAY,timezone.utc).isoformat()))
                for vid in args["id"].split(",")]

    def call(self,action="radar",**data):
        return app.run("lab",action,data)

    def start(self):
        return self.call("radar_expand",fa="آموزش پوکر",online=True)

    def advance(self,board):
        return self.call("radar_next",online=True,cursor=board["queues"][0]["cursor"])

    def test_batch_resume_no_overlap_or_additional_search(self):
        b=self.start()
        self.assertEqual(b["expanded"]["pending"],18)
        self.assertEqual(b["expanded"]["newGroups"],{"direct":12})
        first=copy.deepcopy(b["expanded"]["outcomes"])
        b=self.advance(self.call())
        self.assertEqual(b["expanded"]["pending"],6)
        b=self.advance(self.call())
        h=b["history"][0]
        self.assertEqual((h["checked"],h["saved"],h["batches"],h["pending"]),(30,30,3,0))
        self.assertEqual(h["outcomes"][:12],first)
        self.assertEqual(set(h["new"]),set(self.ids))
        self.assertEqual(b["queues"],[])
        self.assertEqual(sum(k=="search" for k,q in self.calls),3)
        seen=Counter(q["playlistId"] for k,q in self.calls if k=="playlistItems")
        self.assertEqual(seen,Counter(self.ids))
        self.assertNotIn("private",str(self.calls))
        self.assertFalse(set(self.ids)&set(rivals.state(self.p)["watched"]))

    def test_failed_or_double_request_does_not_consume_queue(self):
        b=self.start()
        before=rivals.path(self.p).read_bytes()
        self.fail=True
        with self.assertRaises(google.GoogleError):self.advance(b)
        self.assertEqual(before,rivals.path(self.p).read_bytes())
        self.fail=False
        self.advance(b)
        count=len(self.calls)
        with self.assertRaises(ValueError):self.advance(b)
        with self.assertRaises(ValueError):self.call("radar_next",cursor=b["expanded"]["cursor"])
        self.assertEqual(count,len(self.calls))

    def test_interleaved_search_preserves_queue_and_skips_removed(self):
        b=self.start()
        b2=self.start()
        self.assertEqual(len(b2["queues"]),1)
        self.assertEqual(b2["queues"][0]["cursor"],b["queues"][0]["cursor"])
        s=rivals.state(self.p)
        s["hidden"].append(self.ids[-1])
        rivals.save(self.p,s)
        b=self.advance(self.advance(b))
        self.assertEqual((len(b["history"]),b["expanded"]["skipped"],b["expanded"]["saved"]),(2,1,29))
        self.assertNotIn(self.ids[-1],b["expanded"]["reviewed"])

    def test_frozen_prior_decision_local_correction_and_reset(self):
        b=self.start()
        first=b["expanded"]
        peer=b["peers"][0]
        key=peer["id"]
        count=len(self.calls)
        def change(value):
            v=self.call("radar_feedback",peer=key,choice=value)
            return next(c for c in v["peers"] if c["id"]==key)
        a=change("inspect")
        self.assertEqual((a["group"],a["autoGroup"],a["score"]),("inspect","direct",peer["priority"]-8))
        self.assertEqual(self.call()["expanded"],first)
        self.assertEqual(self.call()["replay"]["groups"],{"direct":12})
        self.assertEqual(self.call()["peers"][-1]["feedback"],"inspect")
        self.assertEqual(change("ignored")["group"],"ignored")
        with self.assertRaises(ValueError):self.call("radar_follow",peer=key)
        self.assertEqual(change("auto")["score"],peer["score"])
        self.assertNotIn(key,rivals.state(self.p)["peer_feedback"])
        with self.assertRaises(ValueError):change("bogus")
        with self.assertRaises(ValueError):self.call("radar_feedback",peer=ME,choice="reference")
        self.assertEqual(len(self.calls),count)

    def test_ordinary_discovery_respects_feedback_before_auto_selection(self):
        s=rivals.state(self.p)
        candidate(s,NOW,self.ids[0])
        rivals.save(self.p,s)
        self.call("radar_feedback",peer=self.ids[0],choice="ignored")
        s=rivals.state(self.p)
        from ultimate_channel_agent import peer_review
        ratings=peer_review.assessments(self.p,s,NOW)
        item=peer_review.shortlist(s,ratings)[0]
        self.assertEqual(item["review"]["priority"],0)
        rivals.select_top(s,ratings)
        self.assertNotIn(self.ids[0],s["watched"])
        self.assertEqual(self.call("radar_feedback",peer=self.ids[0],choice="auto")["peers"][0]["group"],"direct")

    def test_overwritten_samples_never_count_toward_old_comparison(self):
        h=self.start()["expanded"]
        b=self.start()
        self.assertEqual(b["comparisons"][h["run"]]["covered"],0)
        self.assertEqual(b["history"][1]["outcomes"],h["outcomes"])

    def test_distinct_example_titles_do_not_alter_upload_counts(self):
        s=rivals.state(self.p)
        candidate(s,NOW,self.ids[0])
        rows=s["reviews"][self.ids[0]]["rows"]
        for v in rows[:3]:v["title"]="آموزش پوکر در یک دقیقه"
        rivals.save(self.p,s)
        c=self.call()["peers"][0]
        self.assertEqual(c["matches"],5)
        self.assertEqual(len({v["title"] for v in c["examples"]}),3)

    def test_archive_cannot_be_promoted(self):
        s=rivals.state(self.p)
        candidate(s,NOW,self.ids[0])
        for v in s["reviews"][self.ids[0]]["rows"]:v["published"]-=35*DAY
        rivals.save(self.p,s)
        with self.assertRaises(ValueError):self.call("radar_feedback",peer=self.ids[0],choice="direct")
        self.assertEqual(self.call()["peers"][0]["group"],"quiet")

    def test_legacy_recovery_is_explicit_and_never_rechecks_original_twelve(self):
        h=self.start()["expanded"]
        s=rivals.state(self.p)
        s["expanded"]={k:h[k] for k in ("at","queries","variants","calls","unique","excluded","checked",
                                            "saved","reviewed","new","newGroups","newFiltered")}
        del s["radar_queues"],s["radar_history"]
        for entry in s["explore"].values(): entry.pop("run")
        rivals.save(self.p,s)
        self.calls.clear()
        before=rivals.path(self.p).read_bytes()
        info=self.call()["history"][0]
        self.assertEqual((info["version"],info["missing"]),("1.5",18))
        with self.assertRaises(ValueError):self.call("radar_recover",cursor=info["run"])
        self.assertFalse(self.calls)
        self.assertEqual(before,rivals.path(self.p).read_bytes())
        recovered=self.call("radar_recover",cursor=info["run"],online=True)
        recovered=self.advance(recovered)
        self.assertEqual(recovered["expanded"]["saved"],18)
        self.assertEqual(recovered["history"][1],info)
        self.assertEqual(recovered["comparisons"][info["run"]]["covered"],12)
        self.assertFalse(set(h["new"])&set(recovered["expanded"]["new"]))
        with self.assertRaises(ValueError):self.call("radar_recover",cursor=info["run"],online=True)

    def test_report_rejections_and_stale_replay(self):
        self.unavailable=self.ids[2]
        b=self.start()
        self.assertEqual(b["expanded"]["saved"],11)
        self.assertEqual(next(row["reasons"] for row in b["expanded"]["outcomes"] if row["id"]==self.unavailable),["unavailable"])
        self.clock+=9*DAY
        self.assertEqual(self.call()["replay"]["covered"],0)

    def test_context_and_genre_in_both_languages(self):
        for kind,titles in {"lesson":["انواع پوزیشن‌های مختلف در پوکر","AK on the river, call or fold?","When to raise preflop","شرایط مختلف در پوزیشن‌های پوکر"],
                            "ad":["پوکر با کد تخفیف","Use code for poker bonus"],
                            "fun":["چرا این دست را باختیم #طنز","Poker lessons #comedy #skit"],
                            "quiz":["Your hand vs my hand #challenge","چالش پوکر"],
                            "event":["پخش زنده مسابقات پوکر","Poker final table"],
                            "story":["داستان دو بازیکن پوکر","The poker documentary"]}.items():
            for title in titles:
                self.assertEqual(intent.classify(dict(title=title,teaching=True),True)["kind"],kind,title)
        self.assertTrue(intent.hand("KQ off suted"))
        self.assertFalse(intent.hand("new camera"))

    def test_generic_suggestions_private_profile_exclusion(self):
        d=self.call()["suggestions"]
        self.assertEqual(d["fa"][0]["count"],2)
        self.assertNotIn("private",str(d))
        g=intent.suggestions({"a":"Macro photography explained @foo","b":"Macro photography examples #test"},False,[])
        self.assertEqual(g["en"][0]["text"],"macro photography tutorial")
        self.assertEqual(g["fa"],[])
        small=intent.suggestions({"a":"آموزش عکاسی طبیعت"},False,[])
        self.assertEqual(small["fa"][0],dict(text="آموزش عکاسی طبیعت",source="phrase",count=1))
        self.assertFalse(self.calls)
