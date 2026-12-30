"""Channel memory, corrections and format comparisons in a disposable local profile."""
import json
from pathlib import Path
from unittest import TestCase
from unittest.mock import patch
from tempfile import TemporaryDirectory
from copy import deepcopy
import test_agent
from test_v2_brief import valid,PROMPT
from ultimate_channel_agent import (base,metrics,sources,google,assistant_lab as lab,speech_review as sr,
                 story_memory as mem,story_patterns as patterns,poker_terms as terms,local_models)

TEXT="""1
00:00:00,000 --> 00:00:03,000
چرا پکر، پکر و پکرها؟

2
00:00:04,000 --> 00:00:07,000
مثلاً این نمونهٔ تکزاس هولدن

3
00:00:58,000 --> 00:00:59,500
پایان تمرین امروز
"""

class Stories(TestCase):
    def setUp(self):
        tmp=self.enterContext(TemporaryDirectory())
        self.enterContext(patch.object(base,"HOME",Path(tmp).resolve()))
        for obj,key in [(google,"request"),(local_models,"_api")]:
            self.enterContext(patch.object(obj,key,side_effect=AssertionError("network")))
        self.p=dict(slug="study",name="پوکر نمونه",channel_id="abc",lang="fa")
        self.rec=dict(notes="",sample="",decisions=[])
        self.w=dict(start="2026-01-01",end="2026-01-28",source="api",channel_id="abc",items=[
            dict(id=str(i)*11,title=title,format=kind,views=views,avg_pct=avg,duration_iso=f"PT{seconds}S",published="2026-01-03")
            for i,(title,kind,views,avg,seconds) in enumerate([
                ("مرور و مقایسه","short",105,80,60),("پنجره آفتابی","short",90,42,75),
                ("یک موضوع متفاوت","long",500,7,60),("باغ بزرگ و روشن","short",3,1,69),
                ("قاب و رنگ بنفش","short",94,9,120)])])
        self.enterContext(patch.object(metrics,"history",return_value=[self.w]))
        self.d=dict(channel_id="abc",video="0"*11,subtitles=TEXT,seconds=60,confirmed=True)
    def save(self,op="store",**kw):
        return lab.run(self.p,"assist_story_edit",dict(dict(self.d,revision=0,op=op),**kw))
    def report(self,**kw):
        return lab.run(self.p,"assist_story",dict(channel_id="abc",**kw))
    def test_literal_occurrences_and_proof(self):
        r=sr.analyze(self.p,self.w,self.d)
        self.assertEqual(len(r["edits"]),3)
        corrected=mem.correct(self.p,dict(self.d,selected=[1,2],proof=r["proof"]))
        self.assertIn("پکر، پوکر و پکرها",corrected["subtitles"])
        self.assertIn("تگزاس هولدم",corrected["subtitles"])
        self.assertEqual([x[:2] for x in sr.read(TEXT)],[x[:2] for x in sr.read(corrected["subtitles"])])
        for bad in ([],[0,0],[True],[-1],[3]):
            with self.assertRaises(ValueError):mem.correct(self.p,dict(self.d,selected=bad,proof=r["proof"]))
        self.save("terms",terms="پکر = پوکرنو")
        with self.assertRaises(ValueError):mem.correct(self.p,dict(self.d,selected=[1],proof=r["proof"]))
        self.assertEqual(sr.analyze(self.p,self.w,self.d)["edits"][0]["option"],"پوکرنو")
    def test_vocab_and_general(self):
        for text in ("۱ = <b>","a = b\nA = c","a = a","foo","*=a","a = b = c","a"*64+" = b"):
            with self.assertRaises(ValueError):terms.parse(text)
        self.assertFalse(terms.find(dict(self.p,lang="en"),TEXT))
        base.save(base.profile_dir("study")/"topic-mode.json",dict(channel="abc",mode="general"))
        self.assertFalse(terms.find(self.p,TEXT))
        self.assertFalse(terms.find(self.p,"1\n00:00:00,100 --> 00:00:01,000\nپکر"))
    def test_custom_revision_and_delete(self):
        previous=deepcopy(self.w)
        self.assertEqual(self.save()["revision"],1)
        self.assertFalse(sources.path(self.p).exists())
        self.assertEqual(self.report()["captions"],1)
        with self.assertRaises(ValueError):self.save(replace=True)
        with self.assertRaises(ValueError):self.save(revision=1)
        with self.assertRaises(ValueError):self.save("forget",confirmed=False,revision=1)
        self.assertEqual(self.save("forget",revision=1)["items"],[])
        self.assertEqual(self.report()["captions"],0)
        self.assertEqual(previous,self.w)
    def test_source_guards(self):
        for fields in (dict(confirmed=False),dict(seconds=18),dict(channel_id="other"),dict(video=""),
                       dict(video="bad"),dict(online=True),dict(subtitles=TEXT+"\n-->")):
            with self.assertRaises(ValueError):self.save(**fields)
        self.assertFalse(mem.path(self.p).exists())
        self.save()
        with self.assertRaises(ValueError):mem.read(dict(self.p,channel_id="new"))
    def test_isolation_and_topic_matching(self):
        base.save(sources.path(self.p),dict(channel="abc",items={"0"*11:dict(cid="else",caption=dict(lines=[[1,"محتوای دیگر"]]))}))
        self.assertEqual(self.report()["captions"],0)
        self.save()
        self.assertEqual(self.report(topic="چرا پکر، پکر و پکرها")["matches"][0]["kind"],"speech")
        self.save("reserve",topic="خورشید و مهتاب روی دیوار",revision=1)
        r=self.report(topic="خورشید و مهتاب روی دیوار؟")["matches"][0]
        self.assertEqual((r["kind"],r["duplicate"]),("held",True))
        self.save("release",topic=r["title"],revision=2)
        self.assertFalse(self.report(topic=r["title"])["matches"])
    def test_pair_and_missing_curve(self):
        self.save()
        self.save(revision=1,seconds=75,video="1"*11)
        cmp=self.report()["comparison"]
        self.assertEqual(cmp["pair"],(0,2))
        self.assertEqual((cmp["curves"],cmp["eligible"],cmp["style"]["questions"]),(0,2,2))
        self.assertEqual(len(self.report(format="long")["comparison"]["rows"]),1)
        for key,bad in (("avg_pct",None),("avg_pct",92),("views",1),("published","2026-02-01"),("duration_iso","PT76S")):
            with patch.dict(self.w["items"][1],{key:bad}):self.assertIsNone(self.report()["comparison"]["pair"])
    def test_curve_exact_window_and_channel(self):
        self.save()
        path=base.profile_dir("study")/"imports"/("curve-"+"0"*11+"-2026-01-01-2026-01-28.json")
        raw=dict(video="0"*11,start=self.w["start"],end=self.w["end"],duration=60,channel_id="abc",
                 curve=[[i/60,1.3-i/100] for i in range(60)],title="test")
        base.save(path,raw)
        view=self.report()["comparison"]["rows"][0]["curve"]
        self.assertTrue(view["over"])
        self.assertLess(view["drop"]["pp"],0)
        self.assertTrue(view["drop"]["text"])
        for bad in (dict(video="1"*11),dict(channel_id="other"),dict(duration=99),dict(end="2026-01-20"),dict(curve=[])):
            base.save(path,dict(raw,**bad))
            self.assertEqual(self.report()["comparison"]["curves"],0)
    def test_model_opt_in_no_ids_or_stats(self):
        self.save()
        with patch.object(local_models,"chat",return_value=json.dumps(valid())) as chat:
            for opt in (False,True):
                data=dict(question=PROMPT,model="writer",useStories=opt)
                b=lab.ask(self.p,self.w,self.rec,data)["brief"]
                self.assertEqual(b["status"],"complete")
                ctx=chat.call_args.args[2]
                self.assertEqual("channel_style" in ctx,opt)
            content=json.dumps(ctx["channel_style"],ensure_ascii=False)
            self.assertIn("پکر",content)
            self.assertNotIn("0"*11,content)
            self.assertNotIn("views",content)
    def test_duplicate_rejection_and_retry(self):
        self.save("reserve",topic=valid()["ideas"][0]["topic"])
        with patch.object(local_models,"chat",return_value=json.dumps(valid())) as chat:
            b=lab.ask(self.p,self.w,self.rec,dict(question=PROMPT,model="writer",useStories=True))["brief"]
            self.assertEqual(chat.call_count,2)
            self.assertEqual(b["status"],"rejected")
            self.assertNotIn("draft",b)
    def test_long_copy_spans_cues(self):
        draft=valid()
        vals=draft["script"].split()
        lines=[[i," ".join(vals[i:i+4])] for i in range(0,len(vals),4)]
        entries=mem.index(self.p,self.rec,mem.read(self.p),{"v":dict(title="گذشته",lines=lines)})
        self.assertTrue(patterns.duplicates(draft,entries))
