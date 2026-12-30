"""Bounded per-report caches must be invisible between runs."""
import itertools
from unittest import TestCase
import test_production
from ultimate_channel_agent import base,intent


class Isolation(TestCase):
    def test_returned_collections_cannot_change_cached_results(self):
        title="چند آوت داری؟"
        @base.text_analysis
        def inner():
            self.assertTrue(base.label_cache())
            self.assertEqual(base.words(title),["چند","آوت","داری"])
            self.assertNotEqual(intent.evidence(dict(title=title),True)["kind"],"mutated")

        @base.text_analysis
        def outer():
            base.words(title).clear()
            intent.evidence(dict(title=title),True)["kind"]="mutated"
            inner()
            raise ValueError("unwind")

        with self.assertRaises(ValueError):outer()
        self.assertIsNone(base.label_cache())

    def test_flags_and_subject_all_included(self):
        cases=[(dict(title=t,teaching=a,music=b,promotion=c),d)
            for t in ("Example","پات آدز","تو کدوم دست رو انتخاب می‌کنی؟","Poker analysis")
            for a,b,c,d in itertools.product((False,True),repeat=4)]
        def batch():return [intent.evidence(row,poker) for row,poker in cases]
        expected=batch()
        self.assertEqual(base.text_analysis(batch)(),expected)
        self.assertEqual(base.text_analysis(batch)(),expected)
        self.assertIsNone(base.label_cache())
