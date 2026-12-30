"""Offline audio regression tests. No network, credentials or outside recordings."""
import base64
import math
from pathlib import Path
import tempfile
import shutil
import struct
import unittest
from unittest.mock import patch
import test_connection
from ultimate_channel_agent import base, content_studio as studio, studio_audio as audio


class StudioAudio(unittest.TestCase):
    def setUp(self):
        self.home=Path(self.enterContext(tempfile.TemporaryDirectory())).resolve()
        self.enterContext(patch.object(base,"HOME",self.home))
        self.p=dict(slug="soundlab",channel_id="lab")
        self.raw=dict(title="A lesson",topic="Shoes",cover="A",language="en",style="studio",format="wide",
                      scenes=[dict(text="A",caption="A",seconds=3)],voice="silent")
        self.pcm=b"".join(struct.pack("<hh",int(4200*math.sin(t*.042)),int(4100*math.sin(t*.077)))
                          for t in range(audio.RATE))
        self.chunk=dict(channel="lab",name="Own track.wav",offset=0,size=len(self.pcm),
                        chunk=base64.b64encode(self.pcm).decode("ascii"))

    def test_off_by_default(self):
        self.assertNotIn("audio",studio.clean(self.raw,True))
        self.assertFalse(audio.enabled(studio.clean(dict(self.raw,audio={}),True)))

    def test_music_chunk_is_private_and_validated(self):
        imp=lambda data:studio.run(self.p,"content_music_import",data)
        first=dict(self.chunk,chunk=base64.b64encode(self.pcm[:4000]).decode())
        ident=imp(first)["id"]
        self.assertEqual(audio.tracks(self.p),[])
        second=dict(self.chunk,id=ident,offset=4000,chunk=base64.b64encode(self.pcm[4000:]).decode())
        for data in [dict(second,name="../other"),dict(second,offset=4001),dict(second,offset=3980),
                     dict(second,channel="other"),dict(second,online=True),dict(second,id="../folder")]:
            self.assertRaises(ValueError,imp,data)
        result=imp(second)
        self.assertEqual(result["item"]["id"],ident)
        self.assertEqual(len(audio.tracks(self.p)),1)
        self.assertEqual(audio.record(self.p,ident)[1].read_bytes(),self.pcm)
        self.assertEqual(audio.tracks(dict(self.p,channel_id="new")),[])
        self.assertRaises(ValueError,imp,second)

    def test_invalid_controls(self):
        for opts in [dict(mode="cloud"),dict(mode="library"),dict(seed=0),dict(music=True),
                     dict(fx=101),dict(duck=1),dict(style="x"),dict(track="https://invalid"),dict(offset=-1)]:
            self.assertRaises(ValueError,studio.clean,dict(self.raw,audio=opts),True)
        with self.assertRaises(ValueError):
            audio.source(self.p,dict(audio=dict(mode="library",track="0"*32,music=55,offset=0)))

    def test_frame_timing_and_override(self):
        layer=dict(kind="timer",start=25,end=100,value="3")
        self.raw["scenes"][0].update(motion=dict(layers=[layer]),cueSound="hit",cueTime=0)
        data=dict(self.raw,motion=dict(enabled=True),audio=dict(effects=True))
        spec=studio.clean(data,True)
        self.assertEqual(spec,studio.clean(spec,True))
        sheet=audio.timeline(spec,[96],24)
        self.assertEqual([(v["kind"],v["frame"]) for v in sheet["events"]],
                         [("hit",0),("tick",24),("tick",48),("tick",71)])
        layer["sound"]="none"
        self.assertEqual(len(audio.timeline(studio.clean(data,True),[96],24)["events"]),1)
        layer["sound"]="remote"
        self.assertRaises(ValueError,studio.clean,data,True)

    @unittest.skipUnless(shutil.which("node") and shutil.which("ffmpeg"),"local audio runtime")
    def test_preview_repeat_and_duck(self):
        samples=b"".join(struct.pack("<h",int(5500*math.sin(j*.083)) if 3200<=j<25600 else 0)
                         for j in range(48000))
        self.raw.update(voice="recorded",pcm=base64.b64encode(samples).decode())
        def render(**opts):
            data=dict(self.raw,audio=dict(mode="score",**opts))
            clip=studio.run(self.p,"content_audio_preview",dict(project=data,channel="lab"))["clip"]
            return base64.b64decode(clip)
        default=render()
        self.assertEqual(default[:4],b"RIFF")
        self.assertEqual(default,render())
        self.assertNotEqual(default,render(seed=91))
        self.assertNotEqual(default,render(duck=False))
        self.assertEqual(audio.tracks(self.p),[])

    @unittest.skipUnless(shutil.which("node") and shutil.which("ffmpeg"),"local audio runtime")
    def test_library_loop(self):
        track=audio.import_chunk(self.p,self.chunk)["id"]
        def last(loop):
            self.raw["audio"]=dict(mode="library",track=track,loop=loop)
            result=audio.preview(self.p,studio.clean(self.raw,True),0)
            return base64.b64decode(result["clip"])[-64000:]
        self.assertTrue(any(last(True)))
        self.assertFalse(any(last(False)))
        self.raw["audio"]["offset"]=1
        self.assertRaises(ValueError,audio.source,self.p,studio.clean(self.raw,True))
