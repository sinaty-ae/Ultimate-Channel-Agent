"""Fictional lesson examples. No gameplay or account access."""
import unittest
from itertools import permutations
import test_production
from ultimate_channel_agent import lesson_hands as h


class Hands(unittest.TestCase):
    def test_examples(self):
        rows=[h.compare(x) for x in h.examples()]
        self.assertEqual([x["winner"] for x in rows],["first","tie","first","second","tie"])
        self.assertEqual([x["decisive"] for x in rows[:3]],[["K","Q"],[],["8","7"]])
        self.assertEqual(rows[3]["left"]["cards"][-1],"AC")
        self.assertEqual(rows[4]["left"]["used"],0)
        self.assertEqual(rows[4]["right"]["used"],0)

    def test_categories_order_and_permutations(self):
        labels=["Ac 2D 3H 4C 9D","Ac As 3H 4C 9D","Ac As 3H 3C 9D","Ac As Ah 3C 9D","Ac 2D 3H 4C 5D",
                "Ac 2C 3C 4C 9C","Ac As Ah 3C 3D","Ac As Ah Ad 3D","۱۰♥ J♥ Q♥ K♥ A♥"]
        for i,row in enumerate(labels):
            scores={h.five(group) for group in permutations(h.parse(row,5))}
            self.assertEqual(len(scores),1)
            self.assertEqual(scores.pop()[0],i)
        self.assertGreater(h.five(h.parse("2H 3D 4C 5S 6D",5)),h.five(h.parse(labels[4],5)))

    def test_two_trips_and_flush_tiebreak(self):
        result=h.compare(dict(board="As Ad Kc Kd 3D",first="Ah Ks",second="Kh 2c"))
        self.assertEqual(result["left"]["rank"],[14,13])
        self.assertEqual(result["right"]["rank"],[13,14])
        self.assertEqual(result["winner"],"first")
        result=h.compare(dict(board="Ah Qh 8h 4h 2s",first="3H 9s",second="5h 9c"))
        self.assertEqual(result["winner"],"second")
        self.assertEqual(result["left"]["kind"],"flush")
        self.assertEqual(result["decisive"],["4","5"])

    def test_invalid_or_duplicate_cards(self):
        for text in ("Ac 2D","Ac Ac","KX Qd","2H","6♠ 6S","AJC QS"):
            with self.assertRaises(ValueError):h.compare(dict(h.examples()[0],first=text))
