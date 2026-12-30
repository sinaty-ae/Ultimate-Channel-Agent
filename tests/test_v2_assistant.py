"""Assistant smoke and unit tests. No models or YouTube service required."""
import tempfile
from pathlib import Path
from unittest import TestCase
from unittest.mock import patch
from datetime import date,timedelta
import test_agent as fixture
from ultimate_channel_agent import app,base,metrics,channel_lab as lab,assistant_lab as assistant,experiments,local_models,audience_lab


class Assistant(TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.enterContext(patch.object(base,"HOME",Path(tmp.name).resolve()))
        self.p=base.set_profile("lab",dict(name="Studio",channel_id=fixture.CID,zone="UTC",voice="casual"),True)
        rows=metrics.videos(fixture.CSV)
        for i,r in enumerate(rows):
            r.update(id=str(i)*11,title=["نورپردازی با پنجره","درس دوم درباره دیافراگم"][i])
        self.window=metrics.archive(self.p,rows,*fixture.DATES)
        self.key=metrics.window_key(self.window)
        self.enterContext(patch("ultimate_channel_agent.google.request",side_effect=AssertionError("network")))
    def run_lab(self,action,**kw):
        return app.run("lab","assist_"+action,{"channel_id":self.p["channel_id"],"window":self.key,**kw})
    def test_isolated_state(self):
        self.assertEqual(self.run_lab("overview")["state"]["revision"],0)
        self.assertFalse(assistant.state_path(self.p).exists())
        self.run_lab("save",op="notes",notes="short",sample="hello world. just testing.",revision=0)
        self.assertEqual(self.run_lab("overview")["style"]["sentence"],2)
        with self.assertRaises(ValueError):self.run_lab("save",op="notes",revision=0)
        with self.assertRaises(ValueError):self.run_lab("overview",channel_id="wrong")
        self.run_lab("save",op="feedback",topic="درس",result="skip",revision=1)
        self.assertEqual(self.run_lab("overview")["state"]["decisions"][0]["result"],"skip")
        self.assertEqual(self.run_lab("save",op="clear",revision=2)["notes"],"")
        self.assertFalse(assistant.memory({**self.p,"slug":"other"})["decisions"])
    def test_ask_local_and_search(self):
        with patch.object(local_models,"_api",side_effect=AssertionError("unexpected model")):
            r=self.run_lab("ask",question="آموزش نور")
            self.assertTrue(r["matched"])
            self.assertEqual(r["references"][0]["views"],1000)
            self.assertIn("2,000",self.run_lab("ask",question="بیشترین بازدید")["answer"])
            self.assertIn("1,000",self.run_lab("ask",question="بازدید نور")["answer"])
            self.assertFalse(self.run_lab("ask",question="zzzz")["matched"])
    def test_model_rejection(self):
        with patch.object(local_models,"_api",return_value=dict(models=[dict(name="bad:cloud",size=5000000),
                dict(name="bad",remote_host="elsewhere",size=5000000)])) as remote:
            with self.assertRaises(ValueError):self.run_lab("ask",question="x",model="bad")
            self.assertEqual(remote.call_count,1)
        with patch.object(local_models,"chat",return_value="عدد ۱۲۳"):
            with self.assertRaises(ValueError):self.run_lab("ask",question="x",model="local")
        with patch.object(local_models,"chat",return_value="[V55]"):
            with self.assertRaises(ValueError):self.run_lab("ask",question="x",model="local")
    def test_ollama_simulation(self):
        def fake(api,payload=None):
            if api=="tags":return {"models":[dict(name="unit",size=1500000)]}
            if api=="show":return dict(model_info={"general.architecture":"example"},capabilities=["completion","embedding"])
            if api=="embed":return dict(embeddings=[[0,1],[0,1],[1,0]])
            self.assertEqual(api,"chat")
            return dict(done=True,message=dict(content="Review [V1]"))
        with patch.object(local_models,"_api",side_effect=fake):
            r=self.run_lab("ask",question="other",model="unit",embed="unit")
            self.assertEqual(r["answer"],"Review [V1]")
            self.assertEqual(r["references"][0]["views"],2000)
            self.assertEqual(self.run_lab("reply",text="question",model="unit")["text"],"Review [V1]")
    def test_sentiment_flags_missing_replies(self):
        r=self.run_lab("audience",entries=[dict(text="آموزش نور برای مبتدی؟",replyCount=0),
             dict(text="درس نورپردازی برای مقدماتی؟"),dict(text="خوب نیست"),dict(text="عالی بود"),dict(text="سود تضمینی https://example.test")])
        self.assertEqual((r["noReplies"],r["unknown"],r["flags"]),(1,1,1))
        self.assertEqual(r["groups"][0]["count"],2)
        self.assertEqual(r["sentiment"]["negative"],1)
        self.assertEqual(r["sentiment"]["positive"],1)
        self.assertEqual(len(r["groups"]),1)
    def test_capacity(self):
        for budget in (0,10,60,61,239,240,480,10080):
            r=self.run_lab("capacity",start="2026-03-26",minutes=budget)
            self.assertEqual([x["days"] for x in r["horizons"]],[30,60,90])
            for start in range(1,90,7):
                self.assertLessEqual(sum(x["minutes"] for x in r["schedule"] if start<=x["day"]<start+7),budget)
            self.assertTrue(all(x["day"]<=90 for x in r["schedule"]))
        self.assertEqual(self.run_lab("roi",hours=0,views=200,gained=5,cost=100,revenue=150),dict(perHour=None,viewsHour=None,perSub=20,returnPct=50))
        with self.assertRaises(ValueError):self.run_lab("capacity",start="2026-03-26",minutes="nan")
    def test_ab(self):
        q=dict(kind="cover",title="demo",start="2026-02-01",end="2026-02-02",a="one",b="two",an=1000,bn=1000,ak=100,bk=500)
        self.assertEqual(experiments.compare(q)["result"],"observed")
        self.assertEqual(experiments.compare(dict(q,randomized=True,bk=101))["result"],"uncertain")
        t=self.run_lab("save",revision=0,op="trial",randomized=True,**q)
        self.assertEqual(t["trials"][0]["result"],"b")
        with self.assertRaises(ValueError):experiments.compare(dict(q,bk=1111))
    def test_manual_studio_kept_separate(self):
        q=dict(op="studio",observed="2026-03-26",revenue=20,plays=2000,adCost=50,adPlays=500,currency="sek",subs=50,targetSubs=200)
        r=self.run_lab("save",revision=0,**q)["studio"][self.key]
        self.assertEqual((r["rpm"],r["playbackCpm"],r["progress"]["subs"]["remaining"]),(10,100,150))
        with self.assertRaises(ValueError):self.run_lab("save",revision=1,**q)
        self.assertIsNone(experiments.observation(dict(new=0))["rpm"])
        self.assertNotIn("revenue",metrics.history(self.p)[0])
    def test_forecast(self):
        rows=[dict(day=str(date(2026,1,1)+timedelta(days=i)),subscribersGained=5,subscribersLost=2) for i in range(14)]
        r=lab.outlook(rows,"2026-01-14")
        self.assertEqual((r["p10"],r["p50"],r["p90"]),(90,90,90))
        self.assertEqual(lab.outlook(rows[:8]+rows[9:],"2026-01-14")["issue"],"coverage")
    def test_revival_and_change(self):
        entries=[dict(id=str(i),title=str(i),published="2025-01-01",avg_pct=60,views=150,format="long",ctr=1 if i==0 else 6,
                      impressions=900,per1k=4) for i in range(5)]
        w=dict(end="2026-01-01",items=entries)
        self.assertEqual(lab.opportunities(w)[0]["action"],"cover")
        old=dict(items=[dict(r,views=160,impressions=1000) for r in entries])
        move=lab.movement(w,old)
        self.assertEqual(move["delta"],-50)
        self.assertEqual(move["declines"][0]["hints"][0]["metric"],"impressions")
        self.assertEqual(lab.movement(w,None)["issue"],"prior")

    def test_style_reply(self):
        self.run_lab("save",op="notes",notes="رسمی",revision=0)
        r=self.run_lab("reply",text="چرا؟",notes="تفاوت به نور بستگی دارد.")
        self.assertIn("شما",r["text"])
        self.run_lab("save",op="notes",notes="خودمونی",sample="تو چی میگی؟",revision=1)
        self.assertIn("مرسی",self.run_lab("reply",text="چرا؟")["text"])
        with self.assertRaises(ValueError):self.run_lab("reply",text="https://example.test")
    def test_overlap_embedding(self):
        with patch.object(local_models,"vectors",return_value=[[1,0],[1,0],[0,1]]):
            r=self.run_lab("audience",entries=[dict(text=q) for q in ["درس نور؟","فتوگرافی؟","تعرفه؟"]],embed="unit")
        self.assertEqual([x["count"] for x in r["groups"]],[2,1])
