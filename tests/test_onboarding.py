"""First-run data boundaries. No accounts, external APIs or model installations."""
from pathlib import Path
from unittest.mock import patch
import json
import tempfile
import unittest

import test_connection as t
from ultimate_channel_agent import app, base, google, local_models, vault


class FirstDraft(unittest.TestCase):
    def setUp(self):
        home = self.enterContext(tempfile.TemporaryDirectory())
        self.enterContext(patch.object(base, "HOME", Path(home).resolve()))
        self.owner = "studio-first"
        self.form = dict(name="Study group", zone="UTC", lang="fa", channel_id="",
                         start="2026-03-16", end="2026-03-17", text="Video title,Views\nWalk,60\nNews,50")

    def test_preview_requires_confirmation_for_exact_input(self):
        review = app.run(self.owner, "welcome_preview", self.form)
        self.assertEqual(review["examples"][1], dict(title="News", views=50))
        self.assertEqual(review["summary"]["views"], 110)
        payload = dict(self.form, proof=review["proof"])
        for change in (dict(name="Changed"), dict(start="2026-03-15"), dict(replace=True),
                       dict(text="Video title,Views\nDifferent,200"), dict(channel_id=t.CID)):
            with self.assertRaises(ValueError):
                app.run(self.owner, "welcome_import", dict(payload, **change))
        self.assertFalse(base.profile_dir(self.owner).exists())
        result = app.run(self.owner, "welcome_import", payload)
        self.assertEqual(result["profile"]["name"], self.form["name"])
        self.assertTrue(result["window"].endswith("_csv"))
        with self.assertRaises(ValueError):
            app.run(self.owner, "welcome_import", payload)
        self.assertEqual(len(base.profiles()), 1)

    def test_bad_file_does_not_create_workspace(self):
        for text in ("Video title,Duration\nNo views,1", "Video title,Views,channel_id\nA,5,X\nB,6,Y"):
            with self.assertRaises(ValueError):
                app.run(self.owner, "welcome_preview", dict(self.form, text=text))
        self.assertFalse(base.profile_dir(self.owner).exists())

    def test_consent_is_explicit_and_never_targets_existing_profiles(self):
        base.set_profile("lab", {"name":"My channel","channel_id":t.CID}, True)
        with patch.object(google, "consent", side_effect=ValueError("denied")) as consent:
            for field in (None, False, "true", 1):
                with self.assertRaises(ValueError):
                    app.run(self.owner, "welcome_connect", dict(self.form, online=field))
            consent.assert_not_called()
            with self.assertRaisesRegex(ValueError, "denied"):
                app.run(self.owner, "welcome_connect", dict(self.form, online=True, client=t.CLIENT))
            with self.assertRaises(ValueError):
                app.run("lab", "welcome_connect", dict(self.form, online=True, client=t.CLIENT))
            consent.assert_called_once()
        self.assertEqual([x["slug"] for x in base.profiles()], ["lab"])

    def test_channel_selection_is_verified_before_creation(self):
        options = dict(self.form, online=True, client=t.CLIENT)
        base.set_profile("lab", {"channel_id":t.CID}, True)
        auth = dict(access_token="only-an-example", refresh_token="only-test-data", scope=google.SCOPES)
        with patch.object(google, "consent", return_value=auth), patch.object(vault, "protect") as write:
            for rows in ([], [dict(id="bad-id")], [dict(id=t.CID)], [dict(id=t.CID),dict(id=t.CID)]):
                with patch.object(google, "request", return_value={"items":rows}):
                    with self.assertRaises(ValueError):
                        app.run(self.owner, "welcome_connect", options)
            write.assert_not_called()
        self.assertFalse(base.profile_dir(self.owner).exists())

    def test_writer_discovery_checks_local_completion_and_prefers_qwen_without_writing(self):
        names = ["another", "vector", "qwen3.6-local:27b", "qwen-web", "broken", "cloud-writer"]
        def metadata(route, payload=None, *, timeout=None):
            if route == "tags":
                return {"models":[dict(name=name, size=2000000) for name in names]}
            self.assertEqual(route, "show")
            self.assertEqual(timeout, 5)
            model = payload["model"]
            self.assertNotEqual(model, "cloud-writer")
            if model == "broken":
                raise ValueError("unavailable")
            return dict(model_info={"general.architecture":"fixture"},
                        capabilities=["embedding" if model=="vector" else "completion"],
                        remote_host="remote" if model=="qwen-web" else "")
        with patch.object(local_models, "_api", side_effect=metadata), \
             patch.object(local_models.loopback_text, "paths", return_value=None):
            self.assertEqual(app.run(self.owner, "welcome_models", {})["names"],
                             ["qwen3.6-local:27b", "another"])
            with self.assertRaises(ValueError):
                app.run(self.owner, "welcome_models", {"online":True})
            with patch.object(local_models, "models", return_value=dict(names=[], running=False)):
                self.assertEqual(local_models.writing_models(), [])
                with patch.object(local_models.loopback_text, "paths", return_value=True):
                    self.assertEqual(local_models.writing_models(), [local_models.engines.QWEN])
        self.assertFalse(base.profile_dir(self.owner).exists())

    def test_unsupplied_durations_and_doses_are_not_delivered_as_advice(self):
        brief = dict(model="local", purpose="education", topic="Example", audience="",
                     goal="", tone="clear", language="fa")
        draft = dict(title="Topic", hook="Opening", body="Body", ending="Close",
                     shots=["First", "Middle", "Last"])
        with patch.object(local_models, "chat") as model:
            for value in ("۱۵ دقیقه", "20 minutes", "6 timmar", "۵۰٪", "5 mg", "1.5 μg", "7 IU"):
                model.return_value = json.dumps(dict(draft, body=value))
                with self.subTest(value=value), self.assertRaisesRegex(ValueError, "UNSOURCED_QUANTITY"):
                    app.run(self.owner, "welcome_script", brief)
            model.return_value = json.dumps(dict(draft, shots=["A", "B", "۱۵ دقیقه"]))
            with self.assertRaisesRegex(ValueError, "UNSOURCED_QUANTITY"):
                app.run(self.owner, "welcome_script", dict(brief, topic="15 ساعت"))
            accepted = app.run(self.owner, "welcome_script", dict(brief, topic="15 دقیقه"))
            self.assertEqual(accepted["shots"][2], "۱۵ دقیقه")
            for topic in ("15-minute walk", "15 minuter"):
                translated = app.run(self.owner, "welcome_script", dict(brief, topic=topic))
                self.assertEqual(translated["shots"][2], "۱۵ دقیقه")
            model.return_value = json.dumps(dict(draft, body="50%"))
            self.assertEqual(app.run(self.owner, "welcome_script", dict(brief, topic="۵۰٪"))["body"], "50%")
        self.assertFalse(base.profile_dir(self.owner).exists())

    def test_local_script_uses_only_brief_and_requires_complete_answer(self):
        values=dict(model="local", purpose="media", topic="När?", audience="Students",
                    goal="Learn", tone="clear", language="sv", raw="NOT_FOR_MODEL")
        draft=dict(title="Titel",hook="När?",body="Nu",ending="Tack",
                   shots=["Visa urtavlan", "Följ visaren", "Markera tiden"])
        with patch.object(local_models, "chat", return_value=json.dumps(draft)) as model:
            self.assertEqual(app.run(self.owner, "welcome_script", values), draft)
            self.assertNotIn("NOT_FOR_MODEL", str(model.call_args))
            self.assertEqual(model.call_args.args[2]["language"], "Swedish")
            self.assertIn("bildbeskrivningarna", model.call_args.args[1])
            self.assertTrue(model.call_args.kwargs["structured"])
            for shots in (None, "ABC", [], ["One","Two"], ["A","B","C","D"],
                          ["One", " ", "Three"], ["A","A","B"], ["A", 2, "B"], ["A","B","x"*351]):
                model.return_value = json.dumps(dict(draft, shots=shots))
                with self.subTest(shots=shots), self.assertRaises(ValueError):
                    app.run(self.owner, "welcome_script", values)
            for field in draft:
                model.return_value = json.dumps({k:v for k,v in draft.items() if k != field})
                with self.subTest(missing=field), self.assertRaises(ValueError):
                    app.run(self.owner, "welcome_script", values)
            model.return_value='{"title":"Only the title"}'
            with self.assertRaises(ValueError):
                app.run(self.owner, "welcome_script", values)
            with self.assertRaises(ValueError):
                app.run(self.owner, "welcome_script", dict(values,online=True))
        self.assertFalse(base.profile_dir(self.owner).exists())
