from unittest import TestCase
from random import Random
from test_radar import radar
from ultimate_channel_agent import strategy


class PhraseIndex(TestCase):
    def test_partial_prefix_and_nested(self):
        terms={"a":"1","a b c":"2","b":"3","b c":"4","c":"5"}
        index=radar.PhraseIndex(terms,3)
        self.assertEqual(list(index("a b c a b")),[("2","a b c"),("1","a"),("3","b")])
        self.assertEqual(list(index.scan(["a","b","c"],True)),[
           ("1","a"),("2","a b c"),("3","b"),("4","b c"),("5","c")])

    def test_profile_phrases_overlap_but_do_not_leak(self):
        _,fa=strategy.vocabulary(False,[],{"topics":["نور پنجره","پنجره آبی"]},"fa")
        _,en=strategy.vocabulary(False,[],{"topics":["studio light"]},"en")
        self.assertEqual(set(fa("نور پنجره‌ آبي #کاور")),{"نور پنجره","پنجره آبی"})
        self.assertEqual(fa("studio light"),[])
        self.assertEqual(en("نور پنجره‌ آبی"),[])
        self.assertEqual(en("studio light"),["studio light"])

    def test_matches_reference_scanner(self):
        gen=Random(1701)
        terms=("دوربین","نور","blue","c","پنجره","آبی","topic")
        for _ in range(80):
            dictionary={" ".join(gen.choices(terms,k=gen.randint(1,6))):str(i) for i in range(70)}
            tokens=gen.choices(terms,k=70)
            for width,overlap in ((5,False),(4,True)):
                ref=[]
                i=0
                while i<len(tokens):
                    for size in range(min(width,len(tokens)-i),0,-1):
                        phrase=" ".join(tokens[i:i+size])
                        if phrase not in dictionary:continue
                        ref.append((dictionary[phrase],phrase))
                        if not overlap:
                            i+=size
                            break
                    else:i+=1
                match=list(radar.PhraseIndex(dictionary,width).scan(tokens,overlap))
                if overlap:self.assertCountEqual(match,ref)
                else:self.assertEqual(match,ref)
