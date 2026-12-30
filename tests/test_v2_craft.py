from unittest import TestCase
from unittest.mock import patch
import test_v2_assistant as helper
from ultimate_channel_agent import craft,local_models,assistant_lab as assistant

class Creator(TestCase):
    def setUp(self):
        helper.Assistant.setUp(self)
        self.rec=assistant.memory(self.p)
    def test_scripts(self):
        for lang,subject,facts in (("fa","نور","پنجره را باز کن.\nجای دوربین را تغییر بده."),("en","Knitting","Prepare yarn.\nMake a loop.")):
            r=craft.craft({**self.p,"lang":lang},self.window,self.rec,dict(subject=subject,facts=facts))
            self.assertEqual(len(r["drafts"]),3)
            self.assertEqual(r["series"][1]["before"],facts.splitlines()[0])
            self.assertIn(subject,r["titles"][0])
            self.assertTrue(r["hashtags"])
            for draft in r["drafts"]:
                last=0
                for x in draft["scenes"]:
                    self.assertEqual(x["start"],last)
                    last=x["end"]
                    for col in ("image","video","sound"):self.assertIn(x["line"],x[col])
                self.assertEqual(last,draft["duration"])
    def test_incomplete(self):
        with self.assertRaises(ValueError):craft.craft(self.p,self.window,self.rec,dict(subject="city",facts="alone"))
        with patch.object(local_models,"chat",return_value="40%\nclaim"):
            with self.assertRaises(ValueError):craft.craft(self.p,self.window,self.rec,dict(subject="city",facts="a\nb",model="test"))
    def test_match(self):
        r=craft.match(self.p,dict(title="3 روش نور",caption="3 نکته",body="نور را از پنجره بگیر."))
        self.assertIn("3",r["numbers"])
        self.assertIn("نکته",r["missing"])
    def test_outcome(self):
        r=dict(op="strategy",revision=0,topic="نور",video=self.window["items"][0]["id"],window=self.key)
        rec=assistant.update(self.p,r,self.rec)
        self.assertFalse(craft.strategy(rec,self.window)["signals"])
        trial=dict(self.window)
        trial["items"]=[dict(self.window["items"][0],id=str(i)*11,views=200,gained=20 if i==0 else 1) for i in range(7)]
        self.assertEqual(craft.strategy(rec,trial)["signals"][0]["weight"],1)
        self.assertFalse(assistant.update(self.p,dict(r,revision=1,remove=True),rec)["plans"])

    def test_offline_image_adapter(self):
        from ultimate_channel_agent import local_art,base
        from io import BytesIO
        root=base.HOME/"models"/"cover"
        root.mkdir(parents=True)
        with self.assertRaises(ValueError):local_art.background(dict(prompt="portrait"))
        with patch.object(local_art,"capabilities",return_value=dict(model=True,installed=True)),patch.object(local_art.subprocess,"run") as worker:
            worker.return_value.returncode=1
            with self.assertRaises(ValueError):local_art.background(dict(prompt="portrait"))
            args,kwargs=worker.call_args
            self.assertEqual(kwargs["env"]["HF_HUB_OFFLINE"],"1")
            self.assertNotIn("portrait",str(args))
            self.assertNotIn("channel",str(kwargs["input"]))
