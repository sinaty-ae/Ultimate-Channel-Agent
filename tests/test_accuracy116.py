"""Local-only phase 1.16 evaluation and read-contract regressions."""
from datetime import datetime, timezone
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import test_hub115 as fixtures
from ultimate_channel_agent import base,comment_access,decisions,evidence,forecast,google,hub,intelligence,relevance,rivals

class Checks(unittest.TestCase):
    def test_blind_format_separation(self):
        for size,hint,label in [(55,False,"possibleShort"),(90,True,"likelyShort"),(155,False,"unknown"),(200,True,"long")]:
            v=dict(id="a"*11,title="sample",format="unknown",hint=hint,duration=size)
            v["format"],v["formatReason"],_=decisions.classify(v,{}, {})
            signal=relevance.format_signal(v)
            self.assertEqual(signal["label"],label)
            self.assertEqual(signal["confirmed"],size>180)
        rows=[dict(id=str(n),cid="c",views=100,age=7,own=False,format="unknown",signal={"label":k})
              for n,k in enumerate(["likelyShort"]*3+["unknown"])]
        decisions.st.benchmark(rows)
        self.assertTrue(all(v["ratio"] is None for v in rows))

    def test_incidental_repeated_and_promotional_text(self):
        tags=lambda x:["flop"] if "flop" in x else []
        self.assertEqual(relevance.central("flop in a hashtag #flop\nflop in a hashtag #flop",tags),set())
        self.assertEqual(relevance.central("flop in this hand.\nour second flop example",tags),{"flop"})
        self.assertFalse(relevance.central("remember the #flop\nsubscribe to flop lessons",tags))

    def test_previous_lesson_and_duplicate(self):
        idea=dict(title="مثال تشخیص رنج حریف",key="ranges",name="رنج حریف",outline=[""])
        v=dict(id="x",title=idea["title"],own=True)
        ctx=dict(videos=[v],profile={"lang":"fa"},detail={"x":dict(title=["ranges"],explained=[],primary=["ranges"],secondary=[])})
        self.assertEqual(relevance.review(idea,ctx,[]),26)
        self.assertEqual(idea["repeat"],"duplicate")
        self.assertNotEqual(idea["title"],v["title"])
        self.assertEqual(idea["prior"][0]["match"],100)

    def test_visual_persists_when_first_metadata_arrives(self):
        p={"channel_id":"owner"}
        ref=dict(id="f"*11,channel="peer",own=False)
        data=dict(items={ref["id"]:dict(cid="peer",visual={"sig":"local"})},launch={})
        row=evidence.record(p,data,ref,dict(cid="peer",published=123,views=5,at=900))
        self.assertEqual(row["visual"]["sig"],"local")
        row=evidence.record(p,data,ref,dict(cid="another",published=123,views=5,at=902))
        self.assertNotIn("visual",row)

    def test_key_unconfigured_no_http(self):
        with patch("ultimate_channel_agent.comment_access.load",return_value=None),patch.object(google,"build_opener") as client:
            with self.assertRaises(google.GoogleError) as fail:
                google.request(google.DATA+"commentThreads",dict(videoId="a"*11),"test")
            self.assertEqual(fail.exception.reason,"publicKeyRequired")
            client.assert_not_called()

    def test_public_key_storage_and_forget(self):
        with tempfile.TemporaryDirectory() as tmp,patch.object(base,"HOME",Path(tmp).resolve()),patch.dict("os.environ",{"UCA_YOUTUBE_PUBLIC_KEY":""}):
            p=dict(slug="test",channel_id="abc")
            secret="unit_test_key_"+"a"*32
            with patch("ultimate_channel_agent.vault.transform",side_effect=lambda x,*args:bytes(b^123 for b in x)):
                out=comment_access.configure(p,dict(channel_id="abc",value=secret))
                self.assertEqual(out,{"access":"local"})
                self.assertNotIn(secret,comment_access.path().read_text())
                self.assertEqual(comment_access.load(),secret)
                self.assertEqual(comment_access.configure(p,dict(channel_id="abc",forget=True)),{"access":"missing"})

    def test_structured_comment_errors_are_sanitized(self):
        for cause,expected in [("API_KEY_INVALID","keyInvalid"),("SERVICE_DISABLED","accessNotConfigured"),
                               ("API_KEY_SERVICE_BLOCKED","keyRestricted"),("unrecognized","")]:
            body={"message":"excluded","details":[{"reason":cause,"metadata":{"key":"excluded"}}]}
            error=google.api_error(403,google.DATA+"commentThreads",{},body)
            self.assertEqual(error.reason,expected)
            self.assertNotIn("excluded",str(error))

    def test_sanitized_error_and_no_empty_budget(self):
        error=google.api_error(403,google.DATA+"commentThreads",{},{"errors":[{"reason":"commentsDisabled","message":"secret"}]})
        self.assertEqual(error.reason,"commentsDisabled")
        self.assertNotIn("secret",str(error))
        with patch.object(comment_access,"status",return_value="missing"):
            p=hub.make_plan({"channel_id":"c"},{"limit":50},{"x":dict(cid="c",own=False,image=True)},
                             dict(items={"x":dict(cid="c",at=400)},revision=0),410)
            self.assertEqual(p["units"],0)

class Evaluation(unittest.TestCase):
    def setUp(self):
        self.p=dict(channel_id="me",zone="UTC")
        self.library={"v":dict(id="v",published="2026-01-03T10:00:00Z")}
        self.rows=[dict(id=str(k),format="long",published="2026-01-02T00:00:00Z",gained=k,views=1000) for k in (3,5,7)]
        self.rows.append(dict(id="v",format="long",gained=9,views=1000))
        self.rec=dict(source="studio",start="2026-01-01",end="2026-01-28",items=self.rows,channel_id="me")
        self.project=dict(goal="subscribers",video="v",format="long",prospective=True,created=1700000000,
                          forecast=dict(above=True,measure=["per1k"],days=28,source="studio"))
        self.now=datetime(2026,1,29,12,tzinfo=timezone.utc).timestamp()

    def calc(self):
        return forecast.evaluate(self.p,self.project,[self.rec],self.library,{},self.now)

    def test_valid_subscriber_assessment(self):
        result=self.calc()
        self.assertEqual(result["ratio"],1.8)
        self.assertTrue(result["hit"])
        self.rows[-1]["gained"]=1
        self.assertFalse(self.calc()["hit"])
        self.rows[-1]["views"]=50
        self.assertEqual(self.calc()["state"],"awaiting")

    def test_no_mixed_or_prospective_leaks(self):
        self.project["prospective"]=False
        self.assertEqual(self.calc()["state"],"historical")
        self.project["prospective"]=True
        self.rec["source"]="api"
        self.assertEqual(self.calc()["state"],"awaiting")
        self.rec["source"]="studio"
        self.rows[0]["format"]="short"
        self.assertEqual(self.calc()["state"],"awaiting")
        self.rows[0]["format"]="long"
        self.now-=2*86400
        self.assertEqual(self.calc()["state"],"awaiting")

    def test_exact_milestone_only(self):
        self.project.update(goal="views",checkpoints=[dict(hours=24,views=125,approximate=True,
                            reference=dict(n=3,value=100),ratio=1.25)])
        self.assertEqual(self.calc()["state"],"awaiting")
        self.project["checkpoints"][0]["approximate"]=False
        self.assertEqual(self.calc()["ratio"],1.25)
        self.project.pop("forecast")
        self.assertEqual(self.calc()["state"],"legacy")

class Integration(unittest.TestCase):
    setUp=fixtures.DataCenter.setUp
    reader=fixtures.DataCenter.reader
    call=fixtures.DataCenter.call
    start=fixtures.DataCenter.start
    public=fixtures.DataCenter.public

    def test_stability_and_prediction_receipt(self):
        preview=self.call("hub")
        self.assertTrue(preview["checks"])
        self.assertIsNone(preview["accuracy"]["rate"])
        for x in preview["checks"]:
            self.assertEqual(len(x["drops"]),preview["quality"]["channels"])
            self.assertEqual(x["retained"],sum(bool(t["rank"] and t["rank"]<=5) for t in x["drops"]))
        x=preview["checks"][0]
        self.call("decision_update",op="save",channel_id=self.cid,expected=0,key=x["key"])
        d=self.call("hub")
        self.assertEqual(d["accuracy"]["states"],{"unlinked":1})
        self.assertEqual(d["accuracy"]["rows"][0]["plan"]["rank"],1)
        self.assertFalse(self.calls)

    def test_refresh_if_preview_changed(self):
        x=self.call("hub")["checks"][0]
        preview={k:x[k] for k in ("opportunity","title","rank","support")}
        with self.assertRaises(ValueError):
            self.call("decision_update",op="save",channel_id=self.cid,expected=0,key=x["key"],
                      preview=dict(preview,rank=0))
        self.assertEqual(self.call("hub")["accuracy"]["total"],0)
        self.call("decision_update",op="save",channel_id=self.cid,expected=0,key=x["key"],preview=preview)
        self.assertEqual(self.call("hub")["accuracy"]["rows"][0]["key"],x["key"])

    def test_follow_new_upload_across_windows(self):
        day=86400
        start=self.clock
        def stamp(t):
            return datetime.fromtimestamp(t,timezone.utc).isoformat()
        def window(num,rows):
            end=start+(num*10-1)*day
            base.save(base.profile_dir("lab")/"windows"/(str(num)+".json"),
                      dict(source="studio",channel_id=self.cid,items=rows,
                           start=stamp(end-27*day)[:10],end=stamp(end)[:10]))
        def sample(vid,pub,n):
            return dict(id=vid,title="lesson "+vid,format="long",published=stamp(pub),gained=n,views=1000)
        controls=[sample(str(i)*11,start-day,i) for i in [3,5,7]]
        window(0,controls)
        x=self.call("hub")["checks"][0]
        receipt=self.call("decision_update",op="save",channel_id=self.cid,expected=0,key=x["key"])["projects"][0]
        self.clock+=11*day
        subject=sample("X"*11,start+day,9 if receipt["forecast"]["above"] else 3)
        window(1,[*controls,subject])
        self.call("decision_update",op="link",channel_id=self.cid,expected=1,project=receipt["id"],video=subject["id"])
        outcomes=self.call("hub")["accuracy"]
        self.assertEqual(outcomes["rows"][0]["plan"],receipt["forecast"])
        self.assertEqual((outcomes["rate"],outcomes["hits"],outcomes["graded"]),(100,1,1))
        self.assertEqual(outcomes["versions"][0]["version"],forecast.VERSION)
        self.assertEqual(self.call("hub",goal="views")["accuracy"]["total"],0)
        self.assertFalse(self.calls)

    def test_exact_troubleshooting(self):
        def blocked(endpoint,**args):
            if endpoint=="commentThreads":raise google.GoogleError(403,"comments","keyInvalid")
            return self.public(endpoint,**args)
        with patch.object(rivals,"get_reader",return_value=(blocked,self.mine)):
            out=self.call("hub_sync",**self.params)
        self.assertEqual(out["last"]["issues"][0]["reason"],"keyInvalid")
        self.assertEqual(out["last"]["issues"][0]["status"],403)
        self.assertEqual(out["last"]["failed"],1)
        self.assertEqual(out["last"]["skipped"],4)
