"""1.14 daily decisions. Offline fixtures with isolated profiles and no YouTube calls."""
import unittest
from unittest.mock import patch
import test_discovery16 as fixture
from ultimate_channel_agent import app,base,catalog,decisions as d,metrics,peer_review,performance,rivals


class Logic(unittest.TestCase):
    def test_format_signals_and_corrections(self):
        v=dict(id="a"*11,title="lesson #shorts",format="unknown")
        self.assertEqual(d.classify(v,{},{} )[:2],("unknown","likelyShort"))
        self.assertEqual(d.classify(v,dict(duration=180),{})[0],"unknown")
        self.assertEqual(d.classify(v,dict(duration=181),{})[0],"long")
        self.assertEqual(d.classify(dict(v,live=True),{},{} )[0],"live")
        self.assertEqual(d.classify(v,dict(format="short",duration=195),{})[1],"manual")
        self.assertEqual(d.classify(dict(v,format="short",origin="hint"),{},{} )[0],"unknown")
        self.assertEqual(d.classify(v,{}, {v["id"]:"long"})[0],"long")

    def test_next_review_retains_signal_only(self):
        sample=peer_review.review_sample({"name":"subject"},[dict(id="a"*11,title="a",duration=45,
            short_hint=True,live=False,description="private",samples=[1,2],views=200)],111)
        v=sample["rows"][0]
        self.assertEqual(v["duration"],45)
        self.assertTrue(v["short_hint"])
        self.assertNotIn("description",v)
        self.assertNotIn("samples",v)

    def test_depth_and_fa_en_feedback(self):
        known,tags=d.st.vocabulary(True,[],{"topics":[]},"en")
        source=dict(description="beginners and pot odds",transcript="WEBVTT\n1\n00:00 --> 00:01\nبلوف اول\nبلوف دوم\nبلوف سوم")
        info=d.depth({"title":"دوره"},source,tags)
        self.assertIn("bluffing",info["explained"])
        self.assertIn("pot odds",info["secondary"])
        self.assertEqual(info["level"],"basic")
        group=d.audience([dict(id="x",own=True),dict(id="y",own=False)],{
            "x":{"comments":"چرا بلوف؟\nچرا بلوف؟\nPlease make a lesson on pot odds\nhttps://example.test"},
            "y":{"comments":"I am confused about bluffing\nعالی بود"}},known,tags)
        self.assertEqual(group["total"],4)
        self.assertEqual(group["excluded"],2)
        self.assertEqual(group["topics"][0]["videos"],2)
        self.assertEqual(group["types"]["request"],1)
        self.assertEqual(group["types"]["difficulty"],1)

    def test_goal_threshold_and_format_isolation(self):
        rows=[dict(id=str(i),format="long",views=n,gained=g) for i,(n,g) in
              enumerate([(100,2),(100,1),(100,1),(100,4),(25,20)])]
        result=d.own_signals({"items":rows+[dict(id="s",format="short",views=1000,gained=100)]})
        self.assertEqual(result["0"]["per1k"],2)
        self.assertNotIn("per1k",result["4"])
        self.assertNotIn("s",result)

    def test_28_day_windows_and_evidence(self):
        samples={}
        performance.observe(samples,"a"*11,0,672*3600+60,250,"api")
        performance.observe(samples,"b"*11,0,672*3600-13*3600,110,"api")
        self.assertTrue(samples["a"*11]["672"]["approximate"])
        self.assertNotIn("b"*11,samples)
        videos=[dict(id=i,format="long") for i in "ABC"]
        launch={v["id"]:{"24":dict(views=40,approximate=False)} for v in videos}
        base_at_save=d.baseline(videos,launch)
        self.assertEqual(base_at_save["long-24-0"]["value"],40)
        project=dict(video="D",baseline=base_at_save)
        launch["D"]={"24":dict(views=100,approximate=False)}
        out=d.outcomes([project],videos+[dict(id="D",format="long")],launch)[0]
        self.assertEqual([x["ratio"] for x in out["checkpoints"]],[2.5,None,None])
        launch["D"]["24"]["approximate"]=True
        self.assertIsNone(d.outcomes([project],videos+[dict(id="D",format="long")],launch)[0]["checkpoints"][0]["ratio"])
        self.assertIn("first672",metrics.videos("id,title,views,format,first672\nabcdefghijk,Lesson,30,long,22","long","")[0])

    def test_calibration_only_after_independent_matched_releases(self):
        projects=[dict(video=str(i),format="short",goal="views",prospective=True,peerHigh=i<3,
                  checkpoints=[dict(ratio=2 if i<3 else .5,approximate=False,hours=24)]) for i in range(6)]
        self.assertEqual(d.learn(projects,"views")["adjustment"],5)
        self.assertEqual(sum(d.learn(projects,"views")["weights"]),100)
        self.assertEqual(d.learn(projects,"watch")["adjustment"],0)
        for last in [dict(projects[-1],video="4"),dict(projects[-1],prospective=False),
                     dict(projects[-1],format="long"),
                     dict(projects[-1],checkpoints=[dict(ratio=2,approximate=False,hours=168)]),
                     dict(projects[-1],checkpoints=[dict(ratio=2,approximate=True,hours=24)])]:
            self.assertFalse(d.learn(projects[:-1]+[last],"views")["ready"])


class Daily(unittest.TestCase):
    setUp=fixture.Search16.setUp
    reader=fixture.Search16.reader
    call=fixture.Search16.call
    start=fixture.Search16.start

    def change(self,op,version=0,**data):
        return self.call("decision_update",op=op,channel_id=self.p["channel_id"],expected=version,**data)

    def test_no_writes_or_network_for_read_actions(self):
        self.start()
        self.calls.clear()
        before={p:p.read_bytes() for p in base.HOME.rglob("*") if p.is_file()}
        for goal in d.GOALS:
            out=self.call("decisions",goal=goal)
            self.assertEqual(out["goal"],goal)
            self.assertTrue(all(0<=v["certainty"]<=100 and 0<=v["opportunity"]<=100 for v in out["ideas"]))
        self.call("decision_input",video=out["peers"][0]["id"])
        self.call("decision_agenda")
        self.assertFalse(self.calls)
        self.assertEqual(before,{p:p.read_bytes() for p in base.HOME.rglob("*") if p.is_file()})

    def test_note_and_override_persist_without_mutating_radar(self):
        self.start()
        prev=rivals.path(self.p).read_bytes()
        first=self.call("decisions")
        vid=first["peers"][0]["id"]
        result=self.change("note",video=vid,format="short",transcript="مدیریت سرمایه",comments="چرا باید بلوف بزنیم؟")
        self.assertEqual(result["formats"]["short"],1)
        self.assertEqual(result["needs"]["total"],1)
        self.assertTrue(any(x["key"]=="bankroll management" for x in result["ideas"]))
        self.assertEqual(rivals.path(self.p).read_bytes(),prev)
        cleared=self.change("note",1,video=vid,format="auto",transcript="",comments="")
        self.assertEqual(cleared["formats"],first["formats"])
        self.assertEqual(cleared["needs"]["total"],0)

    def test_comments_create_idea_even_without_peer_topic(self):
        out=self.change("note",video="z"*11,comments="Please make a video on bankroll management",
                        transcript="مدیریت سرمایه")
        idea=next(x for x in out["ideas"] if x["key"]=="bankroll management")
        self.assertEqual(idea["coverage"],"partial")
        self.assertEqual(idea["origin"],"audience")
        self.assertEqual(len(idea["pack"]),5)
        self.assertNotIn("Please make",idea["title"])

    def test_calendar_and_frozen_record(self):
        self.start()
        result=self.call("decisions")
        x=result["ideas"][0]
        result=self.change("save",key=x["key"],start="2026-12-30")
        project=result["projects"][0]
        self.assertEqual(project["opportunity"],x["opportunity"])
        slots=self.call("decision_agenda")["calendar"][0]["slots"]
        self.assertEqual(slots[-1]["date"],"2027-01-03")
        self.assertEqual([v["format"] for v in slots],["long","short","short","short","post"])
        with self.assertRaises(ValueError):self.change("save",1,key=x["key"])
        with self.assertRaises(ValueError):self.change("link",1,project=project["id"],video="a"*11)
        result=self.change("link",1,project=project["id"],video="z"*11)
        self.assertFalse(result["projects"][0]["prospective"])
        self.assertFalse(self.change("schedule",2,project=project["id"],start=None)["calendar"])
        self.assertFalse(self.change("remove",3,project=project["id"])["projects"])

    def test_revision_and_profile_boundaries(self):
        self.change("goal",goal="course")
        with self.assertRaises(ValueError):self.change("goal",goal="views")
        with self.assertRaises(ValueError):self.change("note",1,video="x"*11,description="abc")
        with self.assertRaises(ValueError):self.call("decisions",online=True)
        with self.assertRaises(ValueError):self.call("decision_update",op="goal",expected=1,channel_id="bad",goal="watch")
        self.assertEqual(self.call("decisions")["goal"],"course")
        base.set_profile("other",dict(name="Second channel",lang="en",topics=[],zone="UTC"),True)
        fresh=app.run("other","decisions")
        self.assertFalse(fresh["projects"] or fresh["ideas"])
        self.assertEqual(fresh["revision"],0)
