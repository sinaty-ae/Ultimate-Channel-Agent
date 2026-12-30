from unittest import TestCase
from unittest.mock import patch
import tempfile
import base64
from pathlib import Path
import test_agent
from ultimate_channel_agent import quality,base,channel_lab


class Quality(TestCase):
    def test_quiet_and_drops(self):
        r=quality.inspect(dict(duration=7,frames=[[0,1,0],[4,2,1],[6,233,200]],
            audio=[[0,0]]*20+[[.2,1]]*50,retention="seconds,retention\n0,100\n2,84\n6,83"))
        self.assertEqual((r["first"],r["peaks"],r["cuts"]),(2,50,1))
        self.assertEqual(r["drops"][0]["loss"],16)
        self.assertIn("still",r["drops"][0]["flags"])
        self.assertIn("quiet",r["drops"][0]["flags"])
        self.assertEqual(quality.inspect(dict(duration=2,frames=[[1,110,1]]))["peak"],None)
    def test_bad_values(self):
        for d in (dict(duration=0),dict(duration=1,frames=[[4,2,2]]),dict(duration=1,audio=[[float("nan"),1]]),
                  dict(duration=1,retention="seconds,retention\n0,100\n2,80")):
            with self.assertRaises(ValueError):quality.inspect(d)
    def test_caption(self):
        rows="\n".join(f"{i+1}\n{base.stamp(i*8,True)} --> {base.stamp(i*8+8,True)}\nمي كنم؟ نور هست.\n" for i in range(12))
        r=quality.clean_srt("fa",rows)
        self.assertIn("می‌کنم",r["srt"])
        self.assertGreaterEqual(len(r["clips"]),2)
        self.assertEqual(quality.clean_srt("fa",r["srt"])["srt"],r["srt"])
    def test_local_transcript_contract(self):
        with tempfile.TemporaryDirectory() as tmp,patch.object(base,"HOME",Path(tmp).resolve()),patch.object(quality.shutil,"which",return_value="ffmpeg"):
            p=dict(lang="fa")
            with self.assertRaises(ValueError):quality.whisper(p,{})
            models=base.HOME/"models"
            models.mkdir()
            with (models/"ggml-whisper.bin").open("wb") as file:file.truncate(10000000)
            def ff(args,**kw):
                self.assertIn("s16le",args)
                self.assertNotIn("evil",str(args))
                (Path(kw["cwd"])/"part.srt").write_text("1\n00:00:00,000 --> 00:00:00,500\nHello")
                return type("Exit",(),{"returncode":0})
            with patch.object(quality.subprocess,"run",side_effect=ff):
                r=quality.whisper(p,dict(pcm=base64.b64encode(bytes(32000)).decode(),path="evil"))
                self.assertEqual(r["segments"][0][2],"Hello")
                self.assertEqual(len(list(models.iterdir())),1)
    def test_cost(self):
        self.assertEqual(channel_lab.unit_cost(dict(hours="0",cost="0",revenue="0"))["returnPct"],None)
        self.assertEqual(channel_lab.unit_cost(dict(hours="2",cost="10",revenue="5",gained="4"))["returnPct"],-50)

    def test_mix(self):
        r=quality.mix(dict(voice=[0]*10+[.4]*15,backing=[.3]*25))
        self.assertEqual(r["review"],[[1,2.5]])
        self.assertEqual(r["overlap"],1.5)
        self.assertFalse(quality.mix(dict(voice=[.5]*20,backing=[.03]*20))["review"])
        with self.assertRaises(ValueError):quality.mix(dict(voice=[.05]*20,backing=[.1]*30))
