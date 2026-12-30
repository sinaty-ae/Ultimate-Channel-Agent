"""AI Director contract tests with local model replies. No external requests."""
from unittest.mock import patch
import json
import unittest
import test_connection
from ultimate_channel_agent import content_studio, director, director_stage


class Director(unittest.TestCase):
    def setUp(self):
        self.p=dict(channel_id="test",slug="test",name="Studio")
        self.request=dict(channel="test",brief=dict(topic="One shoe",language="en"))
        self.plan={"title":"Lacing shoes","cover":"Two looks","music":"bright","palette":"blue","scenes":[
            dict(line="Lace option "+str(i),tag="How to lace",detail="Shoes",visual=v,seconds=4)
            for i,v in enumerate(["shoe","lacesCross","lacesBar","lacesBoth","shoe"])]}

    def call(self,d):
        return content_studio.run(self.p,"content_direct",d)

    def test_isolation(self):
        with patch.object(director.loopback_text,"complete") as llm:
            for d in [dict(self.request,online=True),dict(self.request,model="@openai"),
                      dict(self.request,channel="other"),dict(self.request,brief=dict(topic=""))]:
                self.assertRaises(ValueError,self.call,d)
            with patch.object(director,"status",return_value=False):
                self.assertRaises(ValueError,self.call,self.request)
            llm.assert_not_called()

    def test_short_topic_and_local_only(self):
        data=director.brief(dict(topic="دربارهٔ مکث"))
        self.assertEqual(data["fact1"],"")
        with patch.object(director,"status",return_value=True), \
             patch.object(director.studio_media,"capabilities",return_value={"persian":False,"english":True}), \
             patch.object(director.loopback_text,"complete",return_value=json.dumps(self.plan)) as llm, \
             patch.object(director,"assets",side_effect=lambda parts,*a: {n:"mock" for n in parts}), \
             patch.object(director.motion,"graphic",return_value=1):
            result=self.call(self.request)
            self.assertEqual(llm.call_count,2)
            self.assertNotIn("channel",llm.call_args_list[0].args[0][1]["content"])
            spec=result["project"]
            self.assertEqual(spec["voice"],"slt")
            self.assertEqual(spec["audio"]["style"],"bright")
            self.assertEqual(spec,content_studio.clean(spec,True))
            self.assertTrue(spec["motion"]["enabled"])
            self.assertEqual(spec["scenes"][1]["motion"]["layers"][1]["asset"],"x0")
            self.assertEqual(spec["scenes"][2]["motion"]["layers"][1]["asset"],"b0")

    def test_bad_reply_never_executes(self):
        with patch.object(director.loopback_text,"complete",return_value="invalid") as llm:
            self.assertRaises(ValueError,director.plan,director.brief(dict(topic="ماهی")))
            self.assertEqual(llm.call_count,2)
        self.plan["scenes"][0].update(visual="../../file",seconds=600,sound="not-sound")
        clean=director.decode(json.dumps(self.plan),"en")["scenes"][0]
        self.assertEqual(clean["visual"],"focus")
        self.assertEqual(clean["sound"],"auto")
        self.assertLessEqual(clean["seconds"],7)
        self.plan["scenes"][0]["line"]="<script>"
        self.assertRaises(ValueError,director.decode,json.dumps(self.plan),"en")

    def test_invalid_claim_and_repeated_caption(self):
        p={"scenes":[dict(caption="guaranteed results",seconds=4)]}
        self.assertRaises(ValueError,director.check,p)
        self.plan["scenes"][1]["line"]=self.plan["scenes"][0]["line"]
        self.assertRaises(ValueError,director.decode,json.dumps(self.plan),"en")

    def test_illustration_coverage(self):
        for fmt in ("wide","short"):
            for kind in director.VISUALS:
                for s in self.plan["scenes"]:s["visual"]=kind
                shots=director.decode(json.dumps(self.plan),"en")["scenes"]
                b=director.brief(dict(topic="Example",language="en",format=fmt))
                theme,parts,scenes=director_stage.storyboard(b,shots,"")
                for s in scenes:
                    self.assertLessEqual(len(s["motion"]["layers"]),32)
                    self.assertTrue(s["motion"]["layers"] or s["motion"]["template"]!="stage")
                    for layer in s["motion"]["layers"]:
                        director.motion.layer(layer,{k:"local" for k in parts})
                        self.assertTrue(0<layer["x"]<100 and 0<layer["y"]<100)
