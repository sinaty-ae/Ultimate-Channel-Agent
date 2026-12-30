"""Voice Studio contracts. Synthetic, offline, zero model downloads."""
import tempfile
import unittest
import wave
from pathlib import Path
from unittest.mock import patch
import test_connection
from ultimate_channel_agent import content_studio, studio_voice, studio_media, voice_worker, director


def project(**kw):
    d=dict(topic="test",language="fa",style="studio",voice="reza",format="short",title="title",cover="cover",
           scenes=[dict(text="دو دل",caption="دو دل",seconds=3),dict(text="سکوت کن",caption="سکوت کن",seconds=3,speaker="mana")],
           speech=dict(tone="story",speed=100,words=True))
    return dict(d,**kw)


class VoiceStudio(unittest.TestCase):
    def test_roundtrip(self):
        for style in ("ad","lesson","energy","story"):
            data=project(speech=dict(tone=style,speed=91,words=False))
            clean=content_studio.clean(data,True)
            self.assertEqual(clean["speech"],data["speech"])
            self.assertEqual(clean["scenes"][1]["speaker"],"mana")
            self.assertEqual(clean,content_studio.clean(clean,True))

    def test_language_and_compatibility(self):
        for language,voices in [("en",("en_f","en_m")),("sv",("sv_f","sv_m")),("fa",("reza","piper","mana"))]:
            for voice in voices:
                d=project(language=language,voice=voice)
                d["scenes"][1]["speaker"]=voices[0]
                self.assertEqual(content_studio.clean(d,True)["voice"],voice)
        for v in ("silent","recorded","slt","rms","piper"):
            data=project(voice=v)
            del data["speech"]
            self.assertNotIn("speech",content_studio.clean(data,False))

    def test_reject_input(self):
        bad=[project(voice="other"),project(voice="sv_f"),project(speech=42),project(speech={"tone":"custom"}),
             project(speech={"words":0}),project(speech={"speed":False}),project(speech={"speed":79}),project(speech={"speed":121})]
        bad.append(project())
        bad[-1]["scenes"][1]["speaker"]="en_m"
        for d in bad:
            self.assertRaises(ValueError,content_studio.clean,d,True)

    def test_preview_fails_closed(self):
        p={"channel_id":"unit"}
        d=dict(channel="unit",project=project())
        with patch.object(studio_voice,"available",return_value=[]),patch.object(studio_voice.subprocess,"run") as run:
            for x in (dict(d,online=True),dict(d,channel="other"),dict(d,index=4),d):
                self.assertRaises(ValueError,content_studio.run,p,"content_voice_preview",x)
            run.assert_not_called()

    def test_director_auto_voice(self):
        p={"channel_id":"x","name":"studio"}
        for lang,key in (("fa","reza"),("sv","sv_m"),("en","en_f")):
            with patch.object(director,"status",return_value=True),patch.object(director,"plan",return_value={}),\
                 patch.object(director,"polish",return_value=({},True)),patch.object(director,"compile_project") as build,\
                 patch.object(studio_media,"capabilities",return_value={"voices":[key],"persian":False,"english":False}):
                director.direct(p,dict(brief=dict(topic="test",language=lang)))
                self.assertEqual(build.call_args.args[3],key)

    def test_timebase_and_countdown(self):
        p=project(motion=dict(enabled=True),director={"model":director.offline_engines.QWEN})
        p["scenes"][1]["motion"]=dict(layers=[dict(kind="timer",value="3")])
        spec=content_studio.clean(p,True)
        rows=[dict(words=[dict(word="a",start=.1,end=.3,aligned=True)],wait=None,rate=24000),
              dict(words=[dict(word="b",start=.2,end=.5,aligned=True)],wait=1,rate=24000)]
        with tempfile.TemporaryDirectory() as d,patch.object(studio_voice,"takes",return_value=rows),patch.object(studio_media,"ff"):
            path=Path(d)
            for i in range(2):(path/f"take-{i}.raw").write_bytes(bytes(1024))
            (path/"line.raw").write_bytes(bytes(4*48000))
            frames=studio_media.narration(path,path,spec)
            self.assertEqual(frames,[96,96])
            timer=spec["scenes"][1]["motion"]["layers"][0]
            self.assertEqual((timer["start"],timer["end"]),(25,100))
            self.assertIn("00:00:04,200 --> 00:00:04,500",studio_voice.subtitles(spec,frames,24))
            with wave.open(str(path/"narration.wav")) as audio:
                self.assertEqual(audio.getnframes(),sum(frames)*1000)

    def test_merged_words(self):
        from types import SimpleNamespace
        def a(p,n):return SimpleNamespace(phoneme=p,num_samples=n)
        marks=[a("^",120),a("b",60),a(" ",80),a("a",60),a("$",30)]
        spans,exact=voice_worker.word_spans(marks,[("b","b"),("a","a")],350)
        self.assertTrue(exact)
        self.assertEqual(spans,[(120,180),(260,320)])
        spans,exact=voice_worker.word_spans(marks,[("baa","baa")],350)
        self.assertFalse(exact)
        self.assertEqual(spans,[(120,320)])
        self.assertEqual(voice_worker.tokens("۱۳ تا","fa")[0],["۱۳","سیزده"])

    def test_synchronized_reveal(self):
        layer=dict(kind="text",value="۹",keys=[],start=0,end=100)
        studio_voice.sync_reveals(dict(motion=dict(layers=[layer])),[dict(word="۹",start=2110)],4)
        self.assertAlmostEqual(layer["start"],50)
