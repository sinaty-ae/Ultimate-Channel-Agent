"""Offline production workflow with an isolated home."""
from unittest import TestCase
from unittest.mock import patch
from copy import deepcopy
import test_production as fixtures
from ultimate_channel_agent import app,base,creator_brief,editorial,lesson_briefs,narration,production,revisions,rehearsal,server


def example(key="counting outs"):
    x=dict(key=key,topic="شمارش آوت",opportunity=43,certainty=15,proof=0,goal="course",window="",scope="direct",
           pack=[dict(format=fmt,offset=i) for i,fmt in enumerate(("long","short","short","short","post"))])
    lesson_briefs.apply(x)
    return x


def upload(fmt="long",**kw):
    return dict(dict(id="1"*11,title="چند آوت داریم؟",format=fmt,inTitle=True,direct=True,
                reference=dict(sensitive=False),mark=dict(views=30,n=5,median=10,ratio=3)),**kw)


class Studio(TestCase):
    def setUp(self):
        self.lab=fixtures.Work()
        self.addCleanup(self.lab.doCleanups)
        self.lab.setUp()
        self.p=dict(self.lab.p,name="کانال نمونه",lang="fa",brand="میز سبز")

    def test_lessons_and_delivery(self):
        self.assertEqual(set(lesson_briefs.LESSONS),set(narration.EXERCISES))
        scripts=set()
        for key in lesson_briefs.LESSONS:
            x=example(key)
            before=x["title"]
            narration.lesson(self.p,x)
            head=x["pack"][0]
            self.assertEqual(before,head["title"])
            self.assertIn(self.p["name"],head["script"])
            self.assertIn(self.p["brand"],head["notes"])
            self.assertNotIn(self.p["brand"],head["script"])
            self.assertGreater(len(head["script"].split()),180)
            self.assertTrue(head["cta"])
            self.assertFalse(any(s["script"].startswith(s["hook"]) for s in x["pack"][1:4]))
            scripts.add(head["script"])
            for piece in x["pack"]:production.clean(piece)
        self.assertEqual(len(scripts),len(lesson_briefs.LESSONS))
        with patch.object(production,"sources",return_value=dict(ideas=[x])):
            saved=self.lab.update("bundle",key=x["key"],proof=revisions.fingerprint(x))
        self.assertEqual(len(saved["cards"]),5)
        for k in ("script","description","cta","notes"):
            self.assertEqual(saved["focus"]["card"][k],head[k])
        self.assertFalse(saved["focus"]["card"]["reviewed"])

    def test_personal_points_both_languages(self):
        topic="تفاوت بلوف و نیمه‌بلوف با یک مثال روی فلاپ"
        req=dict(topic=topic,format="long",mode="lesson")
        example_fields=creator_brief.outline(self.p,req)
        self.assertEqual(example_fields["title"],topic)
        self.assertEqual(example_fields["titleB"].count("مثال"),1)
        self.assertNotEqual(example_fields["title"],example_fields["titleB"])
        for lang in ("fa","en"):
            p=dict(self.p,lang=lang)
            for mode in ("lesson","story","compare","check"):
                for fmt in ("long","short","post"):
                    args=dict(req,topic=topic if lang=="fa" else "How to frame a photo",format=fmt,mode=mode)
                    self.assertNotIn("script",creator_brief.outline(p,args))
                    fields=creator_brief.outline(p,dict(args,points="first\nsecond\nthird"))
                    body=fields["description" if fmt=="post" else "script"]
                    self.assertLess(body.index("first"),body.index("second"))
                    self.assertLess(body.index("second"),body.index("third"))
                    self.assertNotIn("sources",fields)
                    production.clean(dict(fields,format=fmt))
        for value in ("one\ntwo","one\ntwo\nthree\nfour",{},None,"x"*3001):
            with self.assertRaises(ValueError):creator_brief.outline(self.p,dict(req,points=value))

    def test_evidence_separation(self):
        x=example()
        def rank(videos,cards=()):
            return editorial.rank(self.p,[x],{x["key"]:dict(videos=videos)},cards)[x["key"]]
        ignored=[upload(direct=False),upload(inTitle=False),upload(mark=None),upload(reference=dict(sensitive=True))]
        self.assertFalse(rank(ignored)["angles"])
        weak=upload("short",id="2"*11,mark=dict(views=2,n=4,median=10,ratio=.2))
        r=rank([*ignored,upload(),weak])
        self.assertEqual(r["angles"]["long"]["style"],"question")
        self.assertEqual(r["angles"]["short"]["style"],"exercise")
        self.assertFalse(rank([upload(),dict(weak,format="long")])["angles"])
        self.assertEqual(r["score"],51)
        card=dict(stage="writing",topic=x["topic"])
        self.assertEqual(rank([upload(),weak],[card])["score"],26)
        self.assertEqual(rank([upload(),weak],[dict(card,stage="archived")])["score"],51)

    def test_alternate_keeps_original_and_deduplicates(self):
        x=example()
        x["bundleId"]=revisions.fingerprint(x["pack"])
        narration.lesson(self.p,x)
        k=x["key"]
        priority=editorial.rank(self.p,[x],{k:dict(videos=[upload()])},[])
        a=priority[k]["angles"]["long"]
        args=dict(key=k,indices=[0],proof=revisions.fingerprint(x),angle="long",angleProof=a["proof"])
        self.assertNotEqual(a["title"],x["title"])
        with patch.object(production,"sources",return_value=dict(ideas=[x],priority=priority)):
            with self.assertRaises(ValueError):self.lab.update("pieces",**dict(args,angleProof="stale"))
            with self.assertRaises(ValueError):self.lab.update("pieces",**dict(args,indices=[1]))
            c=self.lab.update("pieces",**args)["focus"]["card"]
            self.assertEqual((c["title"],c["hook"],c["titleB"]),(a["title"],a["hook"],x["title"]))
            self.assertEqual(c["script"],x["pack"][0]["script"])
            with self.assertRaises(ValueError):self.lab.update("idea",key=k,proof=args["proof"])

    def test_practice_keeps_real_board_and_review_server_separate(self):
        with server.build() as srv,server.build(review=True) as old:
            self.assertIsNone(old.lab)
            self.assertIsNone(srv.practice)
            session=srv.lab
            real=deepcopy(production.book(self.p))
            session.call(app.run,"lab","production_update",dict(channel_id=self.p["channel_id"],expected=0,
                 op="new",fields=self.lab.fields))
            self.assertEqual(len(session.call(app.run,"lab","production",{})["cards"]),1)
            self.assertFalse(old.practice.call(app.run,"lab","production",{})["cards"])
            self.assertEqual(production.book(self.p),real)
            for action in ("stop","yt_refresh","export"):
                with self.assertRaises(ValueError):session.call(app.run,"lab",action,{})
