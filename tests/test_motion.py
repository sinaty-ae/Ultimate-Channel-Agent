"""Motion projects use local raster data and declarative transforms."""
import unittest
from unittest.mock import patch
import test_connection
from ultimate_channel_agent import content_studio, motion

class Motion(unittest.TestCase):
    def setUp(self):
        self.layer = dict(kind="text", value="Lace the shoe", start=10, end=90,
                          keys=[dict(t=20,x=10),dict(t=80,x=65,opacity=85)])
        self.scene = dict(seconds=3,text="Example",caption="A product",
                          motion=dict(template="steps", layers=[self.layer]))
        self.data = dict(topic="Footwear", title="A shoe", cover="How",
                         language="en", style="product", format="wide", voice="silent",
                         scenes=[self.scene], motion=dict(enabled=True))

    def test_roundtrip(self):
        spec = content_studio.clean(self.data, True)
        self.assertEqual(content_studio.clean(spec,True),spec)
        self.assertEqual(spec["scenes"][0]["motion"]["layers"][0]["keys"], self.layer["keys"])
        spec["motion"]["enabled"] = False
        self.assertEqual(content_studio.clean(spec,True),spec)

    def test_classic_has_no_runtime_dependency(self):
        del self.data["motion"]
        with patch.object(motion,"runtime",side_effect=AssertionError):
            self.assertNotIn("motion",content_studio.clean(self.data, True))

    def test_keyframes_and_bounds(self):
        for bad in (dict(start=90),dict(x=float("nan")),dict(speed=0),
                    dict(keys=[dict(t=40),dict(t=30)]),dict(keys=[dict(t=3)]),
                    dict(keys=[dict(t=10),dict(t=10)]),dict(kind="image"),
                    dict(kind="script"),dict(effect="custom"),dict(scale=600)):
            with self.subTest(bad=bad):
                self.assertRaises(ValueError,motion.layer,{**self.layer,**bad},{})
        self.scene["motion"]["layers"] = [self.layer]*33
        self.assertRaises(ValueError,content_studio.clean,self.data,True)

    def test_no_external_images(self):
        for key,data in [("logo","https://example.invalid"),("a","PHN2Zz4="),
                         ("../image","AA=="),("constructor","AA==")]:
            self.data["motion"]["assets"]={key:data}
            self.assertRaises(ValueError,content_studio.clean,self.data,True)

    def test_runtime_unavailable(self):
        with patch.object(motion,"runtime",return_value=None):
            self.assertRaisesRegex(ValueError,"runtime",motion.render,None,{},[],(720,1280),24)
