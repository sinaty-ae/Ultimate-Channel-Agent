"""Only synthetic local samples. No contact with Google."""
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from datetime import datetime, timezone
import test_rivals as fake
from ultimate_channel_agent import app, base, partners, rivals, google


class CollaborationTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.enterContext(patch.object(base, "HOME", Path(temp.name).resolve()))
        self.enterContext(patch.object(rivals.time, "time", return_value=fake.NOW))
        self.p = base.set_profile("lab", dict(name="Poker Class", lang="fa", channel_id=fake.ME,
                                 avoid="بدون تبلیغ سایت شرط‌بندی", brand="Private"), True)
        s = rivals.state(self.p)
        s.update(queries={"fa":"آموزش پوکر"}, searched=fake.NOW, reviewed=fake.NOW,
                 candidates=[dict(id=fake.DIRECT, name="Card Lab", lang="fa", kind="direct",
                                 video="z"*11, example="آموزش پوکر", hits=1, subs=123)])
        rows = [dict(id="f"*10+str(i), title=title, views=views, published=fake.NOW-age*86400)
                for i,(title,age,views) in enumerate([("آموزش شطرنج", 2, 99999), ("آموزش پوکر", 500, 300),
                     ("ترفند پوکر", 600, 8000), ("شعبده #پوکر", 91, 30000)])]
        s.update(reviews={fake.DIRECT:dict(at=fake.NOW, name="Card Lab", rows=rows)})
        rivals.save(self.p, s)
        self.original = rivals.path(self.p).read_bytes()
        self.calls = []
        self.reader = self.enterContext(patch.object(rivals, "get_reader", return_value=(self.get, {})))

    def get(self, endpoint, **params):
        self.calls.append((endpoint,params))
        if endpoint == "channels":
            ch = fake.Network().ch(fake.DIRECT)
            ch["snippet"]["title"] = "Card Lab"
            return [ch]
        if endpoint == "search":
            return [{"id":{"videoId":v*11},"snippet":{"channelId":fake.DIRECT}} for v in "zyx"]
        if endpoint == "playlistItems":
            return [{"contentDetails":{"videoId":v*11}} for v in "yx"]
        self.assertEqual(endpoint, "videos")
        return [dict(id=v, snippet=dict(channelId=fake.OTHER if v.startswith("x") else fake.DIRECT,
                      title="آموزش پوکر", publishedAt=datetime.fromtimestamp(fake.NOW-80000,timezone.utc).isoformat()),
                      status=dict(privacyStatus="private" if v.startswith("y") else "public"),
                      statistics=dict(viewCount="1982")) for v in params["id"].split(",")]

    def saved(self, **kw):
        base.save(partners.path(self.p), dict(channel_id=fake.ME, leads=[dict(handle="@cards", **kw)]))

    def test_archive_survives_recent_topic_change(self):
        view = app.run("lab", "rivals")
        self.assertEqual(view["candidates"][0]["review"]["status"], "offtopic")
        lead, = view["partners"]["more"]
        self.assertEqual(lead["best"]["views"], 8000)
        self.assertEqual(lead["count"], 2)
        self.assertNotIn("views", lead["hit"])
        self.assertEqual(view["total"], 0)
        self.reader.assert_not_called()
        self.assertFalse(partners.path(self.p).exists())

    def test_verified_handles_merge_without_follow_or_write_to_rivals(self):
        self.saved(id=fake.DIRECT)
        result = app.run("lab", "rival_partner_check", dict(online=True))
        lead, = result["partners"]["leads"]
        self.assertEqual(lead["hit"]["views"], 1982)
        self.assertEqual(lead["verified"], fake.NOW)
        self.assertEqual(result["partners"]["more"], [])
        self.assertEqual(result["total"], 0)
        self.assertEqual(self.calls[0][1]["forHandle"], "@cards")
        self.assertNotIn("search", [call[0] for call in self.calls])
        self.assertNotIn("Private", str(self.calls))
        self.assertEqual(rivals.path(self.p).read_bytes(), self.original)
        snapshot = partners.book(self.p)["leads"][0]["snapshot"]
        self.assertEqual([x["id"] for x in snapshot["items"]], ["z"*11])

    def test_ordered_search_omits_nonpublic_and_wrong_owner(self):
        result = app.run("lab", "rival_partner_search", dict(online=True,topic="آموزش پوکر"))
        self.assertEqual(self.calls[0][1]["order"], "viewCount")
        self.assertEqual(self.calls[0][1]["relevanceLanguage"], "fa")
        self.assertEqual(result["partners"]["more"][0]["hit"]["views"], 1982)
        self.assertEqual(len(partners.book(self.p)["popular"][0]["items"]), 1)
        self.assertEqual(rivals.path(self.p).read_bytes(), self.original)

    def test_handle_change_and_rollback(self):
        self.saved(id=fake.OTHER)
        result = app.run("lab", "rival_partner_check", dict(online=True))
        self.assertEqual(result["partners"]["leads"][0]["issue"], "changed")
        self.assertEqual(partners.book(self.p)["leads"][0]["id"], fake.OTHER)
        self.assertEqual(len(self.calls), 1)
        raw = partners.path(self.p).read_bytes()
        self.reader.side_effect = google.GoogleError(403, "quota")
        with self.assertRaises(google.GoogleError):
            app.run("lab", "rival_partner_check", dict(online=True,peer="@second"))
        self.assertEqual(raw, partners.path(self.p).read_bytes())

    def test_profile_and_blocked_channels(self):
        self.saved(id=fake.DIRECT)
        s = rivals.state(self.p)
        s["candidates"][0]["name"] = "Testbet"
        rivals.save(self.p, s)
        result = app.run("lab", "rivals")["partners"]
        self.assertEqual(result["leads"]+result["more"], [])
        other = base.set_profile("other", dict(name="Test",lang="en",channel_id=fake.OTHER),True)
        self.assertEqual(app.run("other", "rivals")["partners"]["leads"], [])
        base.save(partners.path(other), partners.book(self.p))
        self.assertTrue(app.run("other","rivals")["partners"]["error"])
        self.reader.assert_not_called()

    def test_invalid_queries_and_handles_do_not_connect(self):
        for action,args in [("rival_partner_search",dict(topic="  ")),("rival_partner_check",dict(peer="bad")),
                            ("rival_partner_check",dict(peer="https://other.example/@x"))]:
            with self.assertRaises(ValueError):
                app.run("lab", action, dict(online=True, **args))
        self.reader.assert_not_called()
