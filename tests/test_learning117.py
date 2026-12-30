"""Evidence tools for 1.17. Runs only against a temporary private profile."""
import unittest
from unittest.mock import patch
from pathlib import Path
import tempfile
import test_hub115 as fixtures
from ultimate_channel_agent import app,base,decisions,evidence,google,learning,sources

VID="a"*11
SRT="1\n00:00:01,000 --> 00:00:03,000\nبلوف چیست؟\n\n2\n00:00:05,000 --> 00:00:07,000\nبلوف با دست ضعیف\n\n3\n00:00:09,000 --> 00:00:11,000\nاین بلوف خوب بود؟"


class Parser(unittest.TestCase):
    def test_timing_and_markup(self):
        out=sources.transcript(SRT,VID,12)
        self.assertEqual(len(out["lines"]),3)
        self.assertEqual(out["lines"][1][0],5)
        vtt="WEBVTT\n\n00:02.000 --> 00:04.500 align:center\n<i>One</i> &amp; two\n"
        x=sources.transcript(vtt,VID)
        self.assertEqual(x["lines"],[[2,"One & two"]])
        self.assertEqual(x["mode"],"vtt")

    def test_youtube_text_and_plain(self):
        raw=f"YouTube transcript\nVideo ID: {VID}\nLanguage: fa\n[0:05] یک جمله\n[1:12] جمله بعدی"
        self.assertEqual(sources.transcript(raw,VID)["lines"][-1][0],72)
        self.assertEqual(sources.transcript("درس اول. یک جمله دیگر",VID)["words"],5)
        with self.assertRaises(ValueError):sources.transcript(raw,"b"*11)

    def test_malformed_inputs(self):
        for raw in ("", "WEBVTT", "[0:92] abc", "[1:12] earlier\n[1:05] later",
                    "a"*350001, "1\n00:02 --> 00:01\nhello", "\x00payload",SRT):
            with self.assertRaises(ValueError):sources.transcript(raw,VID,2)

    def test_exact_tab_links(self):
        self.assertEqual(sources.linked_ids(f"https://youtube.com/shorts/{VID}?feature=share\n{VID}","short"),[VID])
        self.assertEqual(sources.linked_ids(f"https://www.youtube.com/watch?v={VID}","long"),[VID])
        for bad in (f"https://www.youtube.com/watch?v={VID}",f"https://other/shorts/{VID}","fake",""):
            with self.assertRaises(ValueError):sources.linked_ids(bad,"short")

    def test_other_language_and_no_curriculum(self):
        ctx=dict(vocab={"video editing":("Video editing","profile")},needs={"topics":[]},poker=False)
        out=learning.find_gaps({"topics":["Video editing"],"lang":"en"},[],ctx)
        self.assertEqual([x["name"] for x in out[0]["checks"]],["Video editing"])

    def test_requests_and_priorities(self):
        self.assertEqual(decisions.classify_comment("منتظر ادامه اموزش دوره متوسط هستیم."),"request")
        self.assertNotEqual(decisions.classify_comment("لطفا ویدیو نساز"),"request")
        self.assertEqual(decisions.classify_comment("Why the river?"),"question")
        self.assertEqual(sources.public_lines(["https://example.test","آفرین","آفرین","@aaaa توضیح بده"],VID),["آفرین"])

    def test_separate_competitor_question_from_own_praise(self):
        items=[dict(id="mine",own=True),dict(id="other",own=False)]
        media={"mine":{"comments":"Great poker video"},"other":{"comments":"How to play poker?"}}
        needs=decisions.audience(items,media,{"poker":("Poker","profile")},lambda line:["poker"])
        result=learning.demand({"needs":needs},[])
        self.assertEqual((result[0]["own"],result[0]["peer"]),(0,1))
        self.assertEqual(result[0]["examples"][0]["id"],"other")

    def test_season_does_not_invent_publications(self):
        records=[dict(id=str(n),season=1,episode=n,topics=[],lines=0) for n in (1,3,3)]
        z=learning.find_gaps({"topics":[],"lang":"en"},records,dict(vocab={},needs={"topics":[]},poker=False))[0]
        self.assertEqual(z["missing"],[2])
        self.assertEqual(z["duplicates"],[3])

    def test_overrides_and_conflicts(self):
        v=dict(id=VID,title="Short",tabFormat="short",format="unknown")
        self.assertEqual(decisions.classify(v,{}, {})[:2],("short","channelTab"))
        self.assertEqual(decisions.classify(v,{"format":"long"}, {})[0],"long")
        v["duration"]=250
        self.assertEqual(decisions.classify(v,{}, {})[0],"long")
        results=sources.combine(v,"mine",{"transcript":"prior"},dict(cid="mine",caption=dict(lines=[[0,"next"]])))
        self.assertEqual(results["transcript"],"prior")


class Store(unittest.TestCase):
    setUp=fixtures.DataCenter.setUp
    reader=fixtures.DataCenter.reader
    call=fixtures.DataCenter.call
    start=fixtures.DataCenter.start
    public=fixtures.DataCenter.public

    def params_for(self,kind="caption",**kwargs):
        data=dict(channel_id=self.cid,revision=sources.book(self.p)["revision"],kind=kind,video="z"*11,text=SRT)
        return dict(data,**kwargs)

    def save(self,kind="caption",**kwargs):
        data=self.params_for(kind,**kwargs)
        ticket=self.call("learn_preview",**data)
        return self.call("learn_save",**data,key=ticket["key"],online=kind=="api")

    def test_preview_stale_cross_channel_and_undo(self):
        data=self.params_for()
        receipt=self.call("learn_preview",**data)
        self.assertEqual(receipt["cues"],3)
        self.assertFalse(sources.path(self.p).exists())
        for patch_data in [dict(text="different"),dict(channel_id="foreign"),dict(revision=7),
                           dict(video="bad"),dict(online=True)]:
            with self.assertRaises(ValueError):self.call("learn_save",key=receipt["key"],**dict(data,**patch_data))
        self.save()
        with self.assertRaises(ValueError):self.call("learn_save",key=receipt["key"],**data)
        hub=self.call("hub")
        self.assertEqual(hub["learning"]["progress"]["text"]["before"],0)
        self.assertEqual(hub["quality"]["transcript"],1)
        lesson=next(x for x in hub["learning"]["lessons"] if x["id"]=="z"*11)
        self.assertEqual(lesson["topics"][0]["at"],1)
        self.save("clear")
        self.assertEqual(self.call("hub")["quality"]["transcript"],0)
        self.assertFalse(self.calls)

    def test_verified_peers(self):
        rows=[v for v in self.refs.values() if not v["own"] and v["format"]=="unknown"]
        self.assertTrue(rows)
        k=rows[0]["id"]
        with self.assertRaisesRegex(ValueError,"Confirm the source tab"):self.save("short",text=k)
        self.save("short",text=k,tabConfirmed=True)
        v=next(x for x in self.call("decisions")["peers"] if x["id"]==k)
        self.assertEqual((v["format"],v["signal"]["source"]),("short","channelTab"))
        with self.assertRaises(ValueError):self.save("long",text=k,tabConfirmed=True)
        with self.assertRaises(ValueError):self.save("short",text=k+"\n"+"z"*11,tabConfirmed=True)

    def test_manual_comments_are_separate_and_matched(self):
        self.save()
        self.save("lesson",season=2,episode=1)
        self.save("comments",text="لطفا یک ویدیو درباره بلوف بساز\nلطفا یک ویدیو درباره بلوف بساز")
        self.save("comments",text="بسیار عالی")
        view=self.call("hub")
        self.assertEqual(view["needs"]["total"],2)
        self.assertEqual(view["learning"]["requests"][0]["related"],"z"*11)
        self.assertFalse(decisions.location(self.p).exists())

    def test_api_read_explicit_allowlisted_only(self):
        self.call("hub_sync",**self.params)
        data=self.params_for("api")
        ticket=self.call("learn_preview",**data)
        with self.assertRaises(ValueError):self.call("learn_save",**data,key=ticket["key"])
        with patch.object(google,"request",return_value=dict(items=[fixtures.comment("چرا رنج؟")])) as req:
            out=self.save("api")
            req.assert_called_once_with(google.DATA+"commentThreads",dict(videoId="z"*11))
        self.assertEqual(out["kept"],1)
        self.assertNotIn("NEVER SAVE",sources.path(self.p).read_text(encoding="utf-8"))

    def test_probe_timestamp_and_failure(self):
        self.call("hub_sync",**self.params)
        k="z"*11
        cache=evidence.book(self.p)
        cache["items"][k].update(commentCount=3,comments=[],commentsAt=0)
        evidence.save(self.p,cache)
        self.assertIn(k,self.call("hub")["plan"]["threads"])
        with patch.object(google,"request",return_value=dict(items=[])):
            self.save("api")
        before=sources.path(self.p).read_bytes()
        view=self.call("hub")
        self.assertNotIn(k,view["plan"]["threads"])
        self.assertTrue(next(x["commentsAt"] for x in view["archive"] if x["id"]==k))
        with patch.object(google,"request",return_value=dict(items=[None])):
            with self.assertRaises(ValueError):self.save("api")
        self.assertEqual(before,sources.path(self.p).read_bytes())

    def test_failed_or_unconfigured_api_preserves_previous(self):
        self.call("hub_sync",**self.params)
        self.save("comments",text="چرا بلوف؟")
        before=sources.path(self.p).read_bytes()
        with patch("ultimate_channel_agent.comment_access.status",return_value="missing"):
            with self.assertRaises(ValueError):self.save("api")
        with patch.object(google,"request",side_effect=google.GoogleError(403,"comments","quotaExceeded")):
            with self.assertRaises(ValueError):self.save("api")
        self.assertEqual(before,sources.path(self.p).read_bytes())

    def test_unavailable_mismatch(self):
        with self.assertRaises(ValueError):self.save("api")
        with self.assertRaises(ValueError):self.save("lesson",season=0,episode=-1)
        self.assertFalse(sources.path(self.p).exists())
        self.assertFalse(self.calls)
