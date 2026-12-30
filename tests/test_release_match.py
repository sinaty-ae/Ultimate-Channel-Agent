"""A title hint is never a channel write or a positive outcome."""
from unittest import TestCase
from unittest.mock import patch
import test_production as fixtures
from ultimate_channel_agent import release_match,release_kit,production

class Hints(TestCase):
    def setUp(self):
        self.card=dict(id="a",title="عنوان اصلی به زبان فارسی",titleB="نام دوم",format="long",known=[],created=50)
        self.v=dict(id="x"*11,title=self.card["title"],format="long",published=55)

    def test_strict_scope_and_dates(self):
        for v in (dict(self.v,published=None),dict(self.v,published=50),dict(self.v,published=101),
                  dict(self.v,format="unknown"),dict(self.v,card="linked")):
            self.assertFalse(release_match.report([self.card],[v],100))
        for c in (dict(self.card,stage="archived"),dict(self.card,known=[self.v["id"]]),
                  dict(self.card,trial=dict(known=[],at=56)),dict(self.card,format="short")):
            self.assertFalse(release_match.report([c],[self.v],100))
        self.assertEqual(release_match.report([self.card],[self.v],100)[0]["matches"][0]["reason"],"exact")

    def test_episode_numbers_considered(self):
        self.assertIsNone(release_match.match("درس بلند اول ما | قسمت ۲","درس بلند اول ما | قسمت ۳"))
        self.assertIsNone(release_match.match("آموزش | امروز","آموزش | دیروز"))
        self.assertEqual(release_match.match("One lesson about watercolor","One lesson about watercolor #paint"),"main")

    def test_ambiguity_keeps_all_candidates(self):
        second=dict(self.card,id="b",title="Tutorial",titleB=self.v["title"])
        groups=release_match.report([self.card,second],[self.v],100)
        self.assertEqual(len(groups),2)
        self.assertTrue(all(x["ambiguous"] for x in groups))
        self.assertEqual(groups[1]["matches"][0]["reason"],"alternate")

    def test_api_keeps_original_board_until_click(self):
        lab=fixtures.Work()
        self.addCleanup(lab.doCleanups)
        lab.setUp()
        lab.update("new",fields=lab.fields)
        before=production.path(lab.p).read_bytes()
        new=dict(self.v,published=lab.lab.clock+1,title=lab.fields["title"])
        lab.lab.clock+=60
        with patch.object(release_kit,"library",return_value=([],{new["id"]:new})):
            hints=lab.call("production_review")["suggestions"]
            self.assertEqual(hints[0]["id"],lab.card)
            options=lab.call("production_link_options",id=lab.card)["options"]
            self.assertTrue(options[0]["candidate"])
            self.assertEqual(production.path(lab.p).read_bytes(),before)
            linked=lab.update("link",video=new["id"])
            self.assertEqual(linked["focus"]["card"]["video"],new["id"])
            self.assertFalse(lab.call("production_review")["suggestions"])
        self.assertFalse(lab.lab.calls)
