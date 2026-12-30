from unittest import TestCase
import test_production as fixtures
from ultimate_channel_agent import app,creator_brief,production,base


class Creator(TestCase):
    def setUp(self):
        lab=fixtures.Work()
        self.addCleanup(lab.doCleanups)
        lab.setUp()
        self.p=base.set_profile("photo",dict(name="Photography",lang="fa",
                  topics=["زاویه دید","زاويه ديد","تصویر","  ","p"*101]),create=True)

    def test_all_formats_and_approaches_offline(self):
        self.assertEqual(app.run("photo","production",{})["ownTopics"],["زاویه دید","تصویر"])
        self.assertEqual(app.run("photo","production_ideas",{})["ideas"],[])
        for lang,topic in [("fa","زاویه دید"),("en","Perspective")]:
            base.set_profile("photo",dict(lang=lang))
            for mode in ("lesson","story","compare","check"):
                for fmt in ("long","short","post"):
                    result=app.run("photo","production_brief",dict(topic=topic,mode=mode,format=fmt))
                    f=result["fields"]
                    self.assertIn(topic,f["title"])
                    self.assertEqual(result["lang"],lang)
                    self.assertEqual("hook" in f,fmt!="post")
                    self.assertEqual("description" in f,fmt=="post")
                    self.assertEqual(result["suggestSource"],mode in ("story","check"))
                    self.assertFalse({"reviewed","script","sources","opportunity","captions"}&f.keys())
                    production.clean(dict(f,format=fmt))
        self.assertFalse(production.path(self.p).exists())

    def test_saved_matching_topic_and_provisional_question(self):
        fields=dict(title="Lesson",topic="زاویه دید",format="long")
        app.run("photo","production_update",dict(op="new",expected=0,channel_id="",fields=fields))
        before=production.path(self.p).read_bytes()
        req=dict(topic="زاویه دید؟",format="short",mode="lesson")
        r=app.run("photo","production_brief",req)
        self.assertEqual(r["total"],1)
        self.assertEqual(r["fields"]["hook"],req["topic"])
        self.assertEqual(r["matched"][0]["where"],"board")
        self.assertEqual(production.path(self.p).read_bytes(),before)
        for invalid in [dict(topic="x"*101),dict(topic="؟"),dict(mode="auto"),dict(online=True)]:
            with self.assertRaises(ValueError):app.run("photo","production_brief",dict(req,**invalid))
