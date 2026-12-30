"""Private projects must not be required for short-form teaching drafts."""
import unittest
from math import comb
import test_production
from ultimate_channel_agent import base,copy_review,lesson_briefs,lesson_hands,production


class Narration(unittest.TestCase):
    def test_all_thirty_drafts_have_three_distinct_narrations(self):
        seen=set()
        for key in lesson_briefs.LESSONS:
            draft=dict(key=key,topic=key,pack=[dict(format=fmt) for fmt in ("long","short","short","short","post")])
            lesson_briefs.apply(draft)
            for x in draft["pack"][1:4]:
                prepared=production.clean(x)
                self.assertFalse(prepared["reviewed"])
                self.assertFalse(prepared["captions"])
                self.assertTrue(x["hook"] and x["script"].startswith(x["hook"]))
                self.assertGreater(len(base.words(x["script"])),25)
                self.assertFalse(copy_review.inspect(prepared,0)["notices"])
                self.assertNotIn(base.key(x["script"]),seen)
                seen.add(base.key(x["script"]))
        self.assertEqual(len(seen),90)

    def test_example_arithmetic(self):
        remaining=[r+s for r in lesson_hands.RANKS for s in lesson_hands.SUITS if r+s not in ("8H","9H","6H","7S","2H")]
        complete=[c for c in remaining if c[1]=="H" or c[0] in "5T"]
        self.assertEqual(len(remaining),47)
        self.assertEqual(len(complete),15)
        self.assertEqual(round(100*(1-comb(38,2)/comb(47,2))),35)
        self.assertEqual(round(100*9/47),19)
        self.assertEqual(comb(4,2)-comb(3,2),3)
        self.assertEqual(50/(100+50+50),.25)

    def test_hand_examples(self):
        for cards,first,second,expected in [
            ("Ah 8h 3h Tc 4c","Kh 5h","Qh Jh","first"),
            ("Ah Kh 9h 7h 4h","3h 2s","Qc Jc","tie"),
            ("Ah Kh 9h 7h 4h","3h 2s","Th Jc","second"),
            ("5s 6h Kc 2d 7s","8c 9c","3d 4d","first"),
            ("5s 6h 7c 8d 9s","Ac As","Th Jd","second")]:
            x=lesson_hands.compare(dict(board=cards,first=first,second=second))
            self.assertEqual(x["winner"],expected)
