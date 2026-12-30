"""Protocol-independent editorial checks."""
import unittest
import test_production
from ultimate_channel_agent import copy_review,caption_track

class Check(unittest.TestCase):
    def draft(self,**kw):
        return dict(dict(title="کیکر",format="long",script="این متن فقط یک آزمایش است"),**kw)

    def test_incomplete_fields_are_actionable(self):
        c=self.draft(titleB="كیكر",tags="#آموزش #آموزش",description="اول\n[لینک ویدیو]",hook="{{intro}}")
        notes=copy_review.inspect(c,5)["notices"]
        self.assertIn(dict(code="placeholder",field="description",line=2),notes)
        self.assertEqual({x["code"] for x in notes},{"placeholder","same","duplicateTag"})

    def test_duplicate_sentences_and_chapters(self):
        line="هر بازیکن باید پنج کارت برتر روي میز را مشخص کند."
        c=self.draft(script=line+"\n"+line,chapters="۰۰:۰۰ مقدمه\n۰۰:۳۰ مقدمه")
        r=copy_review.inspect(c,9)
        self.assertEqual(r["chapters"],[0,30])
        self.assertEqual({x["code"] for x in r["notices"]},{"repeat","sameChapter","afterEstimate"})
        for value,key in (("۰۱:۰۰ شروع","start"),("00:00 hello\n00:00 second","order"),("00:70 here","syntax")):
            self.assertEqual(copy_review.chapter_rows(value)[1][0],key)

    def test_timing_status_changes_after_edit(self):
        c=self.draft(chapters="00:00 مقدمه\n00:12 ادامه")
        c["track"]=dict(script=caption_track.digest(c),cues=[dict(end=12100)])
        self.assertEqual(copy_review.inspect(c,1)["notices"],[])
        c["track"]["cues"][0]["end"]=12000
        self.assertEqual(copy_review.inspect(c,90)["notices"][0]["code"],"afterTrack")
        c["script"]="new line"
        self.assertEqual(copy_review.inspect(c,90)["notices"][0]["code"],"outdated")
        self.assertEqual(copy_review.inspect(dict(c,format="post"),0)["notices"],[])

    def test_detached_opening_is_an_advisory_only(self):
        for hook,expected in [("کی برنده است؟",True),("این متن",False),("این متن عالی است",False)]:
            notes=copy_review.inspect(self.draft(hook=hook),5)["notices"]
            self.assertEqual("missingHook" in [n["code"] for n in notes],expected)
