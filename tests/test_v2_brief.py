"""Briefs only read the selected period. Model responses in this suite are synthetic."""
from copy import deepcopy
import json
from unittest import TestCase
from unittest.mock import patch
import test_agent
from ultimate_channel_agent import assistant_lab as lab, assistant_brief as brief, semantic, local_models

PROMPT="آمار شورت‌هام رو بررسی کن و سه موضوع، عنوان، سناریو، کپشن، هشتگ و ایده تامبنیل بده."


def valid():
    return dict(hypothesis="شاید تضاد نور و سایه جذاب بوده باشد.",
                test="روایت را با سؤال شروع کن و پس از زمان یکسان مشاهده را مقایسه کن.",
                ideas=[dict(topic=t,ref=k) for t,k in [("نور در سایه","V1"),("تاریکی شب","V2"),("نور نرم","V3")]],
                reason="امتحان کردنش در خانه ساده است.",title="پنجره چه فرقی ایجاد می‌کند؟",
                hook="چرا تصویر تاره؟",script="فرض کن کنار پنجره ایستادی. یه بار پشت به پنجره عکس بگیر و یه بار رو به پنجره. به سایه روی صورت دقت کن. کدوم عکس سایه کمتری روی صورت داره؟",
                close="این تمرین را با دوستت انجام بده.",caption="امروز با نور پنجره تمرین کن.",
                hashtags=["#نور","#عکس","#سایه"],cover="سایه رو ببین",visual="نور از سمت چپ می‌تابد.")


class Brief(TestCase):
    def setUp(self):
        self.p=dict(lang="fa",name="Studio",voice="casual",audience="photo",brand="Blue",avoid="ads")
        self.rec=dict(notes="keep local",sample="Sample",decisions=[])
        self.w=dict(start="2026-01-01",end="2026-01-10",source="api",channel_stats={"views":20000},
            items=[dict(id=str(n),format="short",views=n,title="لنز "+str(n),gained=10-n,avg_pct=30+n,
                        lifetime=dict(viewCount=100000)) for n in range(1,11)]+[
                dict(id="long",format="long",title="نور",views=9999,gained=30),
                dict(id="post",format="post",title="خبر",views=9946)])
        self.enterContext(patch.object(local_models,"_api",side_effect=AssertionError("not allowed")))

    def ask(self,q=PROMPT,model=""):
        return lab.ask(self.p,self.w,self.rec,dict(question=q,model=model))

    def test_selected_format_and_all_rows(self):
        r=self.ask()
        b=r["brief"]
        self.assertEqual(b["status"],"needs_model")
        self.assertEqual((b["stats"]["views"],b["stats"]["median"],b["stats"]["count"]),(55,5.5,10))
        self.assertEqual(b["stats"]["channelViews"],20000)
        self.assertEqual(len(r["references"]),6)
        self.assertEqual([x["views"] for x in r["references"]],list(range(10,4,-1)))
        self.assertNotIn("100000",r["answer"])
        self.assertTrue(all(x["format"]=="short" for x in r["references"]))

    def test_metric_scope_and_persian_forms(self):
        with patch.object(local_models,"chat",side_effect=AssertionError):
            for q in ["کدوم شورت‌ها بیشترین بازدید رو گرفتن؟","کدوم شورت ویو بیشتری گرفت؟","Which Shorts got the most views?"]:
                self.assertEqual(self.ask(q,"mock")["references"][0]["id"],"10",q)
            self.assertEqual(self.ask("کدوم شورتها بیشترین جذب مشترک رو داشتن؟")["references"][0]["id"],"1")
            self.assertEqual(self.ask("بیشترین بازدید ویدیوی بلند")["references"][0]["id"],"long")
            self.assertEqual(self.ask("آمار شورت‌ها چطوره؟")["brief"]["status"],"report")
            self.assertEqual(self.ask("شورت با موضوع ناموجود بیشترین بازدید")["references"],[])

    def test_summary_topic_filter(self):
        self.w["items"][0]["title"]="قاب تصویر"
        self.assertEqual(self.ask("مجموع بازدید شورت‌های قاب")["brief"]["stats"]["views"],1)
        self.assertFalse(self.ask("میانه بازدید شورت‌های ناموجود")["references"])
        self.assertEqual(self.ask("مجموع بازدید شورت‌هام چنده؟")["brief"]["stats"]["views"],55)

    def test_count_and_requested_sections(self):
        for phrase in ("سه موضوع","٣ تا ایده","۳ پیشنهاد","three ideas"):
            self.assertEqual(brief.idea_count(phrase),3)
        self.assertEqual(brief.idea_count("دو تا موضوع"),2)
        self.assertTrue(brief.wants_brief("Review my Shorts and suggest three topics and a caption"))
        self.assertFalse(brief.wants_brief("کدوم عنوان بیشترین بازدید رو داشته؟"))
        self.assertFalse(brief.wants_brief("برای آموزش نور یک ایده بده"))
        self.assertEqual(semantic.project("کیکر و پوزیشن"),"kicker position")
        self.assertEqual(semantic.project("آل‌این و هم‌خال"),"allin suited")

    def test_unavailable_and_ambiguous(self):
        with patch.object(local_models,"chat",side_effect=AssertionError):
            for question in ("سناریو و تیتر بنویس","برای شورت و ویدیوی بلند ایده و سناریو", "برای شورت ۹ موضوع و عنوان"):
                self.assertEqual(self.ask(question,"local")["brief"]["status"],"unavailable")
            self.w["items"]=[self.w["items"][-1]]
            self.assertFalse(self.ask(model="local")["references"])
            self.w=None
            self.assertFalse(self.ask(model="local")["references"])

    def test_missing_and_duplicate_not_zero(self):
        rows=self.w["items"]
        rows[0]["views"]=None
        rows[1]["views"]=0
        rows[2]["views"]=True
        rows[3]["id"]=rows[4]["id"]
        rows[5]["views"]=-2
        rows[6]["title"]=""
        rows[7]["views"]=float("nan")
        stats=self.ask()["brief"]["stats"]
        self.assertEqual((stats["excluded"],stats["count"],stats["views"],stats["median"]),(7,3,19,9))

    def test_all_sections_and_isolated_context(self):
        w=deepcopy(self.w)
        with patch.object(local_models,"chat",return_value=json.dumps(valid())) as chat:r=self.ask(model="mock")
        self.assertEqual(self.w,w)
        self.assertEqual(r["brief"]["status"],"complete")
        self.assertEqual(len(r["brief"]["sections"]),12)
        self.assertEqual(r["verification"]["citations"],["V1","V2","V3"])
        ctx=chat.call_args.args[2]
        self.assertEqual(ctx["voice"],"casual")
        self.assertEqual(ctx["editorial_guide"],"")
        self.assertEqual(set(ctx["examples"][0]),{"title_cue","ref"})
        self.assertNotIn("20000",json.dumps(ctx))
        self.assertNotIn("lifetime",json.dumps(ctx))
        self.assertTrue(all(x in r["answer"] for x in ("[V1]","[V2]","[V3]","#نور","فرض کن")))

    def test_poker_guide_respects_the_leading_topic(self):
        refs=self.ask()["references"]
        channel={**self.p,"name":"آموزش پوکر"}
        def guide(title):
            return brief.context(channel,self.rec,{"question":PROMPT},[dict(refs[0],title=title)],1,"short")["editorial_guide"]
        self.assertIn("استک مؤثر",guide("باخت و برد"))
        self.assertNotIn("استک مؤثر",guide("شمارش آوت"))

    def test_poker_followups_need_correct_term_and_source(self):
        self.p["name"]="آموزش پوکر"
        self.w["items"][8]["title"]="آموزش | شمارش آوت در پوکر"
        self.w["items"][7]["title"]="درس کیکر"
        fixed=valid()
        fixed["ideas"][1]["topic"]="آوت مشترک کدام است؟"
        fixed["ideas"][2]["topic"]="چه وقت کیکر نقشی ندارد؟"
        with patch.object(local_models,"chat",side_effect=[json.dumps(valid()),json.dumps(fixed)]) as chat:
            answer=self.ask(model="mock")
            self.assertEqual(answer["brief"]["status"],"complete")
            self.assertEqual(chat.call_count,2)
            self.assertIn("شمارش آوت",chat.call_args.args[2]["examples"][1]["title_cue"])
            self.assertIn("کارت",chat.call_args.args[2]["editorial_guide"])
        with self.assertRaises(ValueError):brief.check_lessons(dict(fixed,caption="فقط کارت‌ها مهم‌ن."),answer["references"],3)
        fixed["ideas"][1]["topic"]="چطور بفهمی حریفت واقعاً آوت است؟"
        with self.assertRaises(ValueError):brief.check_lessons(fixed,answer["references"],3)

    def test_reject_unsafe_and_incomplete(self):
        refs=self.ask()["references"]
        for change in (dict(title="۳۰۰ بازدید"),dict(hook="کارت تضمینی"),dict(test="صدها بازدید"),
                       dict(hook="https://example.test"),dict(script="ناقص"),dict(close=""),dict(ideas=[]),
                       dict(script=valid()["script"]+" پایان و کپشن رو به همین تمرین وصل کن."),
                       dict(hashtags=["#نور"]*3),dict(hypothesis="«جعل»"),dict(notes="توضیح اضافی")):
            with self.assertRaises(ValueError,msg=str(change)):
                brief.validate(json.dumps({**valid(),**change}),refs,3,"fa",lab.verify_draft,[])
        for code in ("V9","V2","[V1]","V0"):
            v=valid()
            v["ideas"][0]["ref"]=code
            with self.assertRaises(ValueError):brief.validate(json.dumps(v),refs,3,"fa",lab.verify_draft,[])

    def test_retry_or_report(self):
        broken=valid()
        broken["ideas"][0]["topic"]="عدد ساختگی 999"
        with patch.object(local_models,"chat",side_effect=[json.dumps(broken),json.dumps(valid())]) as chat:
            self.assertEqual(self.ask(model="mock")["brief"]["status"],"complete")
            rules=chat.call_args.args[1]
            self.assertIn("فیلد topic",rules)
            self.assertNotIn("999",rules)
        with patch.object(local_models,"chat",side_effect=["{}",json.dumps(valid())]) as chat:
            self.assertEqual(self.ask(model="mock")["brief"]["status"],"complete")
            self.assertEqual(chat.call_count,2)
        with patch.object(local_models,"chat",return_value='{"title":"FAKE"}') as chat:
            r=self.ask(model="mock")
            self.assertEqual(chat.call_count,2)
            self.assertNotIn("FAKE",str(r))
            self.assertEqual(r["brief"]["status"],"rejected")
            self.assertEqual(r["brief"]["stats"]["views"],55)
        with patch.object(local_models,"chat",side_effect=ValueError("private message")):
            r=self.ask(model="mock")
            self.assertNotIn("private message",str(r))
            self.assertEqual(r["brief"]["status"],"model_error")
