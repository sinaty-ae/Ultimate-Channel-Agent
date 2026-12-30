"""1.7: title evidence, queue priority and version-safe replay. No Google calls."""
import unittest
from unittest.mock import patch
from pathlib import Path
import tempfile
from test_radar import ME,NOW,DAY,fixture,candidate
from ultimate_channel_agent import app,base,rivals,google,intent,radar,discovery
import test_discovery16 as previous


class TitleTasks(unittest.TestCase):
    def test_bilingual_exercises(self):
        for kind,titles in {
            "decision":["Would you just call with ace-queen?", "Would you slowplay this set? #poker",
                        "How big would you raise over two limpers?", "Would you bet small into two callers?",
                        "Full House on the River: Bet, Shove or Check?", "Top Pair روی River؛ Call یا Fold؟",
                        "فلاپ دو آس داری، کال می‌کنی؟", "کال یا تری‌بت؟", "روی ریور چقدر بت بزنم؟",
                        "I Rivered a Full House. How Do I Get His Last 22 BB?"],
            "odds":["How often do you flop a set?", "What are the odds of hitting a one-outer?",
                    "احتمال فلاش و استریت در پوکر چقدره؟"],
            "hand":["Pocket aces all in. Do you want one caller or four?", "Ace-jack or seven-two against ace-king?",
                    "Can kings beat aces?", "جفت آس یا فلاش، کی می‌بره؟"],
            "choice":["روی ریور نوبت تو، کدوم گزینه؟"]
        }.items():
            for title in titles:
                with self.subTest(title=title):
                    label=intent.evidence(dict(title=title,teaching=True),True)
                    self.assertEqual(label.get("practice"),kind)
                    self.assertEqual(label["kind"],"drill")
                    self.assertTrue(label["practiceCue"])

    def test_guided_overlap_and_generic_profiles(self):
        a=intent.evidence(dict(title="کال یا فولد؟ | آموزش پوکر به زبان ساده"),True)
        self.assertEqual((a["kind"],a["practice"],a["guided"]),("lesson","decision",True))
        self.assertEqual(intent.evidence(dict(title="Which one would you choose?"),False)["practice"],"choice")
        self.assertNotIn("practice",intent.evidence(dict(title="Call or fold?"),False))

    def test_weak_cues_and_other_genres_do_not_create_exercises(self):
        for title in ("Would you call a taxi? #poker","What would you do? #poker","How many people play poker?",
                      "Call or fold? #comedy","آموزش کال یا فولد؟ کد تخفیف","کال یا فولد؟ #طنز","کال یا فولد؟ چالش",
                      "Would you bet on football? #poker","شما هم پوکر بازی می‌کنی؟","پوکر یا حکم؟","How was your day?",
                      "Would you fold a shirt?","Call or fold? #quiz","Would you bluff here? #blackjack"):
            self.assertNotIn("practice",intent.evidence(dict(title=title),True),title)
        for flag in ("music","promotion"):
            self.assertNotIn("practice",intent.evidence({"title":"Call or fold?",flag:True},True))


class PracticeSources(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.enterContext(patch.object(base,"HOME",Path(tmp.name).resolve()))
        self.enterContext(patch.object(google,"request",side_effect=AssertionError("network not allowed")))
        self.enterContext(patch.object(rivals.time,"time",return_value=NOW))
        self.p=base.set_profile("lab",dict(name="Poker class",lang="fa",channel_id=ME,zone="UTC"),True)
        self.s=fixture(self.p,NOW)
        self.cid="UC"+"e"*22
        candidate(self.s,NOW,self.cid,"Poker lab")
        self.rows=self.s["reviews"][self.cid]["rows"]
        for v,title in zip(self.rows,["Would you check with pocket nines?", "Call or fold?", "Pocket aces vs pocket jacks?",
                                      "Would you bet your top pair?", "How often do you flop a set?"]):
            v["title"]=title

    def save(self):
        rivals.save(self.p,self.s)
        before=rivals.path(self.p).read_bytes()
        b=app.run("lab","radar",{})
        self.assertEqual(before,rivals.path(self.p).read_bytes())
        return b["peers"][0]

    def test_no_automatic_direct_classification_or_subscription(self):
        c=self.save()
        self.assertEqual((c["group"],c["matches"],c["teaching"],c["practiceCount"]),("practice",5,0,5))
        self.assertEqual(c["practiceTypes"],dict(decision=3,hand=1,odds=1))
        self.assertEqual(len(c["practiceExamples"]),3)
        self.assertEqual(c["practice30"],5)
        self.assertNotIn(self.cid,rivals.state(self.p)["watched"])
        brief=radar.brief(app.run("lab","radar",{}))["peers"][0]
        self.assertEqual(brief["practiceCount"],5)
        self.assertNotIn("practiceExamples",brief)
        app.run("lab","radar_follow",dict(peer=self.cid))
        self.assertEqual(rivals.state(self.p)["watched"][self.cid]["kind"],"indirect")

    def test_manual_choice_and_revert(self):
        self.save()
        for choice,group in [("reference","reference"),("practice","practice"),("ignored","ignored"),("auto","practice")]:
            c=app.run("lab","radar_feedback",dict(peer=self.cid,choice=choice))["peers"][0]
            self.assertEqual((c["group"],c["autoGroup"]),(group,"practice"))

    def test_guided_lessons_take_precedence(self):
        for v in self.rows:v["title"]="آموزش پوکر به زبان ساده | کال یا فولد؟ "+v["id"][-1]
        c=self.save()
        self.assertEqual((c["group"],c["teaching"],c["practiceCount"],c["explicit"]),("direct",5,5,5))

    def test_repeated_titles_quiet_and_old_exercises(self):
        for v in self.rows:v["published"]-=31*DAY
        self.assertEqual(self.save()["group"],"quiet")
        self.rows[0].update(published=NOW-DAY,title="Poker session",teaching=False)
        self.assertEqual(self.save()["group"],"inspect")
        for i,v in enumerate(self.rows):v.update(published=NOW-DAY,title="Would you bet top pair? #tag"+str(i))
        self.assertEqual(self.save()["group"],"inspect")

    def test_small_share_and_excluded_genres(self):
        for v in self.rows[1:]:v.update(title="Poker comedy skit",teaching=False)
        self.assertEqual(self.save()["group"],"inspect")
        for v in self.rows[1:]:v.update(title="Poker vlog",teaching=False)
        self.assertEqual(self.save()["group"],"inspect")


class QueueLanguage(unittest.TestCase):
    def test_preferred_language_before_novelty_and_score(self):
        rows=[dict(id=k,lang=l,score=score,kind="direct") for k,l,score in
              [("other","en",99),("seen","fa",55),("fresh","fa",5)]]
        order=lambda l:[v["id"] for v in discovery.prioritized(rows,{"seen"},l)]
        self.assertEqual(order("fa"),["fresh","seen","other"])
        self.assertEqual(order("en"),["other","fresh","seen"])

    def test_actual_sample_can_disagree_with_search_and_replay_expires(self):
        lab=previous.Search16()
        self.addCleanup(lab.doCleanups)
        lab.setUp()
        orig=lab.reader
        def reader(endpoint,**args):
            data=orig(endpoint,**args)
            if endpoint=="search":
                for row in data:
                    if row["snippet"]["channelId"]!=lab.ids[-1]:
                        row["snippet"]["title"]="Poker lesson"
            return data
        with patch.object(rivals,"get_reader",return_value=(reader,None)):
            b=lab.call("radar_expand",fa="پوکر",en="poker",lang="en",online=True)
            self.assertEqual(b["expanded"]["preferred"],"fa")
            self.assertEqual(b["expanded"]["reviewed"][0],lab.ids[-1])
            self.assertEqual(b["languages"],dict(fa=12))
            s=rivals.state(lab.p)
            for x in s["explore"].values():x["run"]="overwritten"
            rivals.save(lab.p,s)
            self.assertEqual(lab.call()["languages"],dict(unknown=12))
            self.assertEqual(lab.call()["replay"]["covered"],0)

    def test_language_of_single_query_and_no_extra_online_work(self):
        lab=previous.Search16()
        self.addCleanup(lab.doCleanups)
        lab.setUp()
        b=lab.call("radar_expand",en="poker",online=True)
        self.assertEqual(b["expanded"]["preferred"],"en")
        self.assertEqual(sum(k=="search" for k,q in lab.calls),3)
        lab.clock+=9*DAY
        self.assertEqual(lab.call()["languages"],dict(unknown=12))
        self.assertEqual(b["expanded"],lab.call()["expanded"])
