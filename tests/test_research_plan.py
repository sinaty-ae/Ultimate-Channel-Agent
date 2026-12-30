"""Format gaps may suggest public queries but never schedule or submit them."""
import unittest
import test_production
from ultimate_channel_agent import research_plan as research


class Plans(unittest.TestCase):
    def setUp(self):
        self.p=dict(channel_id="owned",lang="fa")
        self.videos=[dict(id=str(n),cid="C",format="long",band="8-30",n=1,ratio=None,value=5) for n in range(2)]
        self.ctx=dict(vocab={"key":("تاپ‌پر","dictionary")},poker=True)
        self.ideas=[dict(key="key",topic="Do not copy this private label",notes="secret",
            evidence=dict(examples=[dict(id="0",match="title",format="long",cid="C",reason="small")]))]

    def get(self,h=()):
        return research.build(self.p,self.ideas,self.videos,self.ctx,h)

    def test_counts_are_per_video_and_per_format(self):
        self.videos.extend([self.videos[1],dict(id="u",cid="C",format="unknown"),
            dict(id="x",cid="owned",format="long"),dict(id="y",cid="C",format="short",value=10,ratio=1.1,n=3)])
        plan=self.get()
        self.assertEqual((plan["total"],plan["unknown"]),(4,1))
        self.assertEqual(plan["groups"]["long"]["gaps"],{"thin":2})
        self.assertEqual(plan["groups"]["short"]["measured"],1)
        self.assertEqual(plan["groups"]["short"]["suggestions"][0]["reason"],"absent")

    def test_existing_phrases_and_exhaustion(self):
        history=[]
        for _ in range(3):
            first=self.get(history)["groups"]["long"]["suggestions"][0]["term"]
            self.assertIn("پوکر",first)
            self.assertNotIn("private",first)
            history.append(dict(steps=[dict(lang="fa",term=first.replace(" ","‌"))]))
        plan=self.get(history)["groups"]["long"]
        self.assertFalse(plan["suggestions"])
        self.assertEqual(plan["skipped"],1)

    def test_context_profiles_and_links_excluded(self):
        for name,origin in (("تماس 123456789","dictionary"),("آموزش","profile"),("https://example.com","phrase"),("نام @channel","phrase")):
            self.ctx["vocab"]["key"]=(name,origin)
            self.assertFalse(self.get()["groups"]["long"]["suggestions"])
        self.ctx["vocab"]["key"]=("پوکر","phrase")
        self.ideas[0]["evidence"]["examples"][0]["match"]="context"
        self.assertFalse(self.get()["groups"]["long"]["suggestions"])

    def test_general_profile_uses_its_own_language(self):
        self.p["lang"]="en"
        self.ctx.update(poker=False,vocab={"key":("watercolor","phrase")})
        plan=self.get()
        self.assertEqual(plan["groups"]["long"]["suggestions"][0]["term"],"watercolor full tutorial")
