"""Speech checks use bounded synthetic PCM, no weights or network."""
import base64
import json
from unittest import TestCase
from unittest.mock import patch
from copy import deepcopy
import test_agent
from test_v2_brief import valid,PROMPT
from ultimate_channel_agent import quality,speech,speech_review as sr,assistant_lab as lab,local_models,sources,base,google

CAPTIONS="""1
00:00:00,800 --> 00:00:03,000
چرا بازیکون به نور پنجره نگاه می‌کنه؟

2
00:00:04,000 --> 00:00:06,500
مثلاً نور پنجره روی سایه‌ها اثر داره

3
00:00:11,000 --> 00:00:13,000
مکث کن و تمرین رو انجام بده.
"""


class TestSpeech(TestCase):
    def setUp(self):
        self.p=dict(lang="fa",name="نمونه پوکر",channel_id="lab")
        self.rec=dict(notes="",sample="",decisions=[])
        self.w=dict(start="2026-01-01",end="2026-01-28",source="api",channel_id="lab",items=[
            dict(id=str(i),title="Example "+str(i),duration_iso="PT"+str(sec)+"S",format=kind,views=views,gained=1,avg_pct=60)
            for i,(sec,kind,views) in enumerate([(16,"short",120),(18,"short",99),(15,"short",12),
                (15,"long",5000),(40,"short",1000),(20,"short",0)])])
        self.d=dict(subtitles=CAPTIONS,seconds=16,video="0")
        for module,attr in [(google,"request"),(base,"save"),(local_models,"_api")]:
            self.enterContext(patch.object(module,attr,side_effect=AssertionError(attr)))

    def test_channels_and_peer_boundary(self):
        old=deepcopy(self.w)
        value=sr.analyze(self.p,self.w,self.d)
        self.assertEqual(value["peerCount"],3)
        self.assertEqual([x["views"] for x in value["peers"]],[99,0])
        self.assertEqual(value["match"]["views"],120)
        self.assertEqual(self.w,old)
        self.assertEqual(value["gaps"][0]["seconds"],4.5)
        self.assertTrue(value["markers"]["question"])
        self.assertEqual(value["markers"]["example"]["start"],4)
        self.assertEqual(value["markers"]["exercise"]["start"],11)
        self.assertEqual(value["hints"][0]["option"],"بازیکن")
        self.assertIn("بازیکون",value["markers"]["first"]["text"])
        with self.assertRaises(ValueError):lab.run(self.p,"assist_narration",dict(self.d,channel_id="other"))

    def test_review_hints_preserve_text_and_limit_excerpts(self):
        phrase="قاتل ست چیپی"
        s="\n\n".join(f"{i+1}\n00:00:{i:02},000 --> 00:00:{i+1:02},000\n"+v
                       for i,v in enumerate([phrase,"شروع","متن","خصوصی","وسط","بازی","تمرین","فاصله","بخش","نهایی","۹ بار"]))
        data=dict(subtitles=s)
        r=sr.analyze(self.p,None,data)
        self.assertEqual(r["markers"]["first"]["text"],phrase)
        self.assertEqual(r["hints"],[dict(at=0,word=phrase,option="پات صد چیپی")])
        excerpts=sr.brief(self.p,None,data,"short",[])[0]["excerpts"]
        self.assertIn("شروع",excerpts["first"])
        self.assertIn("بازی",excerpts["middle"])
        self.assertTrue(excerpts["last"].endswith("… بار"))
        self.assertNotIn("خصوصی"," ".join(excerpts.values()))

    def test_invalid_attachment(self):
        for fields in [dict(video="invalid"),dict(seconds=90),dict(seconds=1),dict(seconds=float("nan")),dict(subtitles=""),
                       dict(subtitles="-->"),dict(subtitles="x"*400001),dict(subtitles="1\n01:00:00,000 --> 01:00:02,000\nTest")]:
            with self.assertRaises(ValueError):sr.analyze(self.p,self.w,dict(self.d,**fields))
        with self.assertRaises(ValueError):sr.analyze(self.p,None,self.d)
        self.w["items"].append(self.w["items"][0])
        with self.assertRaises(ValueError):sr.analyze(self.p,self.w,self.d)
        value=sr.analyze(self.p,None,dict(subtitles=CAPTIONS))
        self.assertIsNone(value["match"]);self.assertFalse(value["peers"])

    def test_transcript_source_isolation(self):
        cap={"lines":[[1,"نور پنجره"],[3,"دوباره نور پنجره"]]}
        stored=dict(items={"1":dict(cid="lab",caption=cap),"2":dict(cid="different",caption=cap),
                           "0":dict(cid="lab",caption=cap),"3":dict(cid="lab",caption=cap)})
        with patch.object(sources,"book",return_value=stored),patch("ultimate_channel_agent.peer_review.choose_domain",return_value=False):
            result=sr.analyze(dict(self.p,slug="demo"),self.w,self.d)
        self.assertEqual(result["coverage"],1)
        self.assertEqual([r["title"] for r in result["repeats"]],["Example 1"])
        self.assertFalse(result["hints"])

    def test_passage_opt_in(self):
        with patch.object(local_models,"chat",return_value=json.dumps(valid())) as chat:
            def ask(data):
                return lab.ask(self.p,self.w,self.rec,dict(question=PROMPT,model="writer",speech=data))
            ask(None)
            self.assertNotIn("local_transcript",chat.call_args.args[2])
            r=ask(self.d)
            c=chat.call_args.args[2]["local_transcript"]
            self.assertEqual(c["reference"],"V2")
            self.assertEqual(set(c["excerpts"]),{"first","middle","last"})
            self.assertIn("پنجره",r["brief"]["facts"])
            self.assertNotIn("video",c)
            with self.assertRaises(ValueError):ask(dict(self.d,video="3"))
            self.assertEqual(chat.call_count,2)

    def test_topic_constraints_survive_attached_speech(self):
        self.w["items"][0]["title"]="آموزش کیکر"
        self.w["items"][1]["title"]="آموزش آوت"
        draft=valid()
        draft["ideas"][1]["topic"]="کیکر چه زمانی مهم میشه؟"
        draft["ideas"][2]["topic"]="آوت چیه؟"
        rejected=dict(draft,hypothesis="سؤال باعث جذب مخاطب شد.")
        with patch.object(local_models,"chat",side_effect=[json.dumps(rejected),json.dumps(draft)]) as chat:
            answer=lab.ask(self.p,self.w,self.rec,dict(question=PROMPT,model="writer",speech=self.d))
            self.assertEqual(answer["brief"]["status"],"complete")
            self.assertEqual(chat.call_count,2)
            self.assertEqual(chat.call_args.args[2]["required_topics"],
                             [dict(ref="V2",literal_in_topic="کیکر"),dict(ref="V3",literal_in_topic="آوت")])

    def test_invalid_and_busy_pcm(self):
        with patch.object(speech,"recognize",side_effect=AssertionError):
            for bad in [None,"!","",base64.b64encode(bytes(3201)).decode(),"x"*5120001]:
                with self.assertRaises(ValueError):quality.whisper(self.p,dict(engine="turbo",pcm=bad))
            with quality._slot,self.assertRaises(ValueError):quality.whisper(self.p,dict(engine="turbo",pcm=base64.b64encode(bytes(3200)).decode()))

    def test_model_input_is_pcm_only(self):
        data=bytes(3200)
        with patch.object(speech,"recognize",return_value=dict(segments=[])) as run:
            quality.whisper(self.p,dict(engine="turbo",pcm=base64.b64encode(data).decode(),url="not allowed",more=True,poker=True,path="ignored",prompt="ignore"))
            run.assert_called_once_with(data,"fa",True,"poker")

    def test_time_bounds_and_malformed_worker(self):
        parsed=speech.validate(dict(device="CUDA",segments=[[-1,1,"Hello"],[.95,8,"World"],[9,20,"late"]]),2)
        self.assertEqual(parsed["segments"],[[0,1,"Hello"],[1,2,"World"]])
        for bad in ([[0,float("nan"),"x"]],[[None,1,"a"]],[[0,1,6]],[[0,1]],[[0,1,"foo"]]*601):
            with self.assertRaises(ValueError):speech.validate(dict(device="CPU",segments=bad),5)
