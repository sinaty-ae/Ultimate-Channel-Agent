"""Offline desktop hub tests with disposable data and a stubbed HTTPS transport."""
import json
import os
import unittest
from unittest.mock import patch
import test_v2_assistant as fixture
from ultimate_channel_agent import ai_hub as hub, ai_providers as api, app, base, local_models, rehearsal, vault


KEY = "offline-placeholder-key"


def response(provider, text):
    counters = dict(input_tokens=10, output_tokens=5)
    if provider == "openai":
        return dict(status="completed", output=[dict(type="message", content=[
            dict(type="output_text", text=text)])], usage=counters)
    if provider == "anthropic":
        return dict(stop_reason="end_turn", content=[dict(type="text", text=text)], usage=counters)
    return dict(candidates=[dict(finishReason="STOP", content=dict(parts=[
        dict(thought=True, text="ignored"), dict(text=text)]))],
        usageMetadata=dict(promptTokenCount=10, totalTokenCount=15, candidatesTokenCount=4))


class Hub(unittest.TestCase):
    def setUp(self):
        fixture.Assistant.setUp(self)
        self.client = self.enterContext(patch.object(api.http.client, "HTTPSConnection"))
        self.http = self.client.return_value
        self.resp = self.http.getresponse.return_value
        self.resp.status = 200
        self.enterContext(patch.dict(os.environ, {v[3]: KEY for v in api.PROVIDERS.values()}))

    def configure(self, provider="openai", **extra):
        data = dict(provider=provider, model=api.PROVIDERS[provider][1], environment=True,
                    inputRate=2, outputRate=5)
        return app.run("lab", "ai_configure", {**data, **extra})

    def review(self, action="ai_sample", **fields):
        self.http.request.reset_mock()
        result = app.run("lab", action, fields)
        self.http.request.assert_not_called()
        self.assertNotIn(KEY, json.dumps(result))
        return result["ai_review"]

    def complete(self, action, provider, answer, **fields):
        data = dict(model="@"+provider, **fields)
        review = self.review(action, **data)
        self.resp.read.return_value = json.dumps(response(provider, answer)).encode()
        result = app.run("lab", action, dict(data, ai_ticket=review["ticket"]))
        self.http.request.assert_called_once()
        self.assertNotIn(KEY, json.dumps(result))
        self.assertEqual(result["ai_receipt"]["tokens"], [10, 5])
        return result, review

    def test_suggested_models_are_routable_and_do_not_replace_saved_ids(self):
        examples = {"openai":("gpt-6.3-astra","gpt-5.4-mini"),
                    "anthropic":("claude-opus-5-6","claude-sonnet-5-6"),
                    "gemini":("gemini-4-carbon","gemini-3.6-flash")}
        for p in app.run("lab", "ai_catalog")["providers"]:
            name = p["id"]
            default, saved = examples[name]
            self.assertEqual(p["model"], default)
            self.assertIn(default, p["models"])
            self.assertIn(saved, p["models"])
            for model in p["models"]:
                path, body = api.build(name, model, "Return JSON", "{}", 650, True)
                self.assertIn(model, path if name == "gemini" else body["model"])
            self.configure(name, model=saved)
            review = self.review("ai_probe", model="@"+name)
            self.assertEqual(review["model"], saved)
            old = next(row for row in hub.catalog()["providers"] if row["id"] == name)
            self.assertEqual(old["model"], saved)
        self.client.assert_not_called()

    def test_short_tasks_leave_room_for_the_answer(self):
        for limit, structured in [(32, False), (650, True), (850, True), (650, False)]:
            short = limit == 32 or (structured and limit == 650)
            for model in ("gemini-helium", "gemini-4-carbon", "gemini-custom"):
                _, payload = api.build("gemini", model, "Return JSON", "{}", limit, structured)
                config = payload["generationConfig"]
                expected = {"thinkingLevel": "MINIMAL"} if short and model == "gemini-helium" else None
                self.assertEqual(config.get("thinkingConfig"), expected)
                self.assertEqual("responseMimeType" in config, structured)
            for model in ("gpt-6.3-astra", "gpt-custom"):
                _, payload = api.build("openai", model, "Return JSON", "{}", limit, structured)
                expected = {"effort": "low"} if short and model == "gpt-6.3-astra" else None
                self.assertEqual(payload.get("reasoning"), expected)
                self.assertFalse(payload["store"])
                if not structured:
                    self.assertNotIn("text", payload)
                elif model == "gpt-custom":
                    self.assertEqual(payload["text"]["format"], {"type": "json_object"})

    def test_exact_body_and_origin_on_all_adapters(self):
        for name, (_, model, host, var) in api.PROVIDERS.items():
            with self.subTest(provider=name):
                self.configure(name)
                goal = hub.CASES["product"]["goal"]
                draft = json.dumps(dict(title="نمونه", hook="اول", body="دوم", ending=goal,
                                        shots=["کیف", "کلید", "کارت"]))
                out, review = self.complete("ai_sample", name, draft, case="product", private="EXCLUDED")
                self.assertTrue(out["closing"])
                self.assertEqual(self.client.call_args.args[0], host)
                self.assertEqual(review["host"], host)
                method, path, raw, headers = self.http.request.call_args.args
                self.assertEqual(method, "POST")
                self.assertNotIn(KEY, path + raw.decode())
                self.assertNotIn("EXCLUDED", raw.decode())
                self.assertIn(KEY, str(headers))
                payload = json.loads(raw)
                if name == "openai":
                    self.assertFalse(payload["store"])
                    self.assertEqual(path, "/v1/responses")
                    fmt = payload["text"]["format"]
                    self.assertEqual(fmt["type"], "json_schema")
                    self.assertTrue(fmt["strict"])
                    schema = fmt["schema"]
                    self.assertFalse(schema["additionalProperties"])
                    self.assertEqual(set(schema["required"]), {"title", "hook", "body", "ending", "shots"})
                    self.assertEqual(set(schema["required"]), set(schema["properties"]))
                    shots = schema["properties"]["shots"]
                    self.assertEqual((shots["minItems"], shots["maxItems"]), (3, 3))
                    sent = payload["instructions"], payload["input"]
                elif name == "anthropic":
                    self.assertEqual(path, "/v1/messages")
                    sent = payload["system"], payload["messages"][0]["content"]
                else:
                    self.assertEqual(path, f"/v1beta/models/{model}:generateContent")
                    sent = payload["systemInstruction"]["parts"][0]["text"], payload["contents"][0]["parts"][0]["text"]
                self.assertEqual(sent, (review["instructions"], review["input"]))
                used = next(p for p in hub.catalog()["providers"] if p["id"] == name)["usage"]
                self.assertAlmostEqual(used["usd"], 45/1000000)
        meter = (base.HOME/"ai-hub"/"usage.json").read_text("utf-8")
        self.assertNotIn(KEY, meter)
        self.assertNotIn("topic", meter)

    def test_missing_key_and_no_implicit_env_or_cloud(self):
        self.assertFalse(any(p["configured"] for p in app.run("lab", "ai_catalog")["providers"]))
        with self.assertRaisesRegex(ValueError, "AI_KEY"):
            app.run("lab", "ai_probe", dict(model="@gemini"))
        with patch.object(local_models, "chat", return_value="OK") as local:
            self.assertTrue(app.run("lab", "ai_probe", dict(model="qwen"))["ok"])
            local.assert_called_once()
        self.client.assert_not_called()

    def test_four_writing_routes_use_only_the_chosen_model(self):
        self.configure()
        self.configure("gemini", model="gemini-3.5-flash-lite")
        shared = dict(channel_id=self.p["channel_id"], window=self.key)
        draft = dict(title="نور", hook="چطوری؟", body="کنار پنجره", ending="امتحان کن",
                     shots=["پنجره", "دوربین", "تصویر نهایی"])
        cases = {
            "welcome_script": (hub.CASES["product"], json.dumps(draft), "title", draft["title"]),
            "assist_ask": (dict(shared, question="other"), "Review [V1]", "answer", "Review [V1]"),
            "assist_reply": (dict(shared, text="سلام"), "سپاس", "text", "سپاس"),
            "assist_script": (dict(shared, subject="نورپردازی", facts="دوربین کنار پنجره باشد.\nنور را بررسی کن."),
                              "نور را بررسی کن.\nکنار پنجره بایست.", None, "کنار پنجره بایست."),
        }
        for action, (fields, answer, field, expected) in cases.items():
            for name in ("openai", "gemini", "local"):
                with self.subTest(action=action, provider=name):
                    self.http.request.reset_mock()
                    with patch.object(local_models, "chat", return_value=answer) as local:
                        if name == "local":
                            out = app.run("lab", action, dict(fields, model="qwen3.6-local:27b"))
                            local.assert_called_once()
                            self.assertEqual(local.call_args.args[0], "qwen3.6-local:27b")
                            self.http.request.assert_not_called()
                            self.assertNotIn("ai_receipt", out)
                        else:
                            out, review = self.complete(action, name, answer, **fields)
                            local.assert_not_called()
                            self.assertEqual(review["host"], api.PROVIDERS[name][2])
                            self.assertEqual(out["ai_receipt"]["provider"], name)
                            self.assertEqual(review["model"], "gemini-3.5-flash-lite" if name == "gemini"
                                             else "gpt-6.3-astra")
                        if field:
                            self.assertEqual(out[field], expected)
                        else:
                            self.assertIn(expected, json.dumps(out, ensure_ascii=False))

    def test_same_script_shape_on_all_three_selected_models(self):
        _, gpt = api.build("openai", "gpt-6.3-astra", "Write JSON", "{}", 650, True)
        _, gem = api.build("gemini", "gemini-3.5-flash-lite", "Write JSON", "{}", 650, True)
        expected = gpt["text"]["format"]["schema"]
        self.assertEqual(gem["generationConfig"]["responseJsonSchema"], expected)
        _, plain = api.build("gemini", "gemini-3.5-flash-lite", "Answer", "{}", 850, False)
        self.assertNotIn("responseJsonSchema", plain["generationConfig"])
        with patch.object(local_models, "_require"), patch.object(local_models, "_api") as ollama:
            ollama.return_value = {"message": {"content": "OK"}, "done": True}
            local_models.chat("qwen3.6-local:27b", "Write JSON", {}, structured=True)
            self.assertEqual(ollama.call_args.args[1]["format"], expected)
            local_models.chat("qwen3.6-local:27b", "Plain text", {})
            self.assertNotIn("format", ollama.call_args.args[1])
        self.client.assert_not_called()

    def test_demo_without_channel_field_is_not_a_linked_channel(self):
        from ultimate_channel_agent import channel_lab, metrics
        legacy = dict(start="2026-12-14", end="2026-12-20", source="demo")
        key = metrics.window_key(legacy)
        with patch.object(metrics, "history", return_value=[legacy]):
            self.assertEqual(channel_lab.windows({"channel_id": ""}, key), (legacy, None))
            with self.assertRaisesRegex(ValueError, "Interval unavailable"):
                channel_lab.windows({"channel_id": "linked"}, key)

    def test_slow_local_writer_does_not_slow_discovery(self):
        with patch.object(local_models.http.client, "HTTPConnection") as factory:
            response = factory.return_value.getresponse.return_value
            response.status = 200
            response.read.return_value = b"{}"
            for operation, payload, expected in (
                    ("tags", None, 2), ("chat", {"model":"small"}, 120),
                    ("chat", {"model":"qwen3.6-local:27b"}, 240),
                    ("chat", {"format":api.short_script_schema()}, 240)):
                local_models._api(operation, payload)
                self.assertEqual(factory.call_args.kwargs["timeout"], expected)

    def test_expiry_edits_replay_and_profile_bound(self):
        self.configure()
        fields = dict(model="@openai", case="product")
        def rejected(slug="lab", change=None, **edits):
            ticket = self.review(**fields)["ticket"]
            if change:
                change()
            with self.assertRaisesRegex(ValueError, "AI_EXPIRED"):
                app.run(slug, "ai_sample", {**fields, **edits, "ai_ticket":ticket})
            self.http.request.assert_not_called()
        rejected(case="lesson")
        rejected(slug="other")
        rejected(change=self.configure)
        with patch.object(hub.time, "monotonic") as clock:
            clock.return_value = 100
            rejected(change=lambda: setattr(clock, "return_value", 401))
        _, review = self.complete("ai_probe", "openai", "OK")
        with self.assertRaisesRegex(ValueError, "AI_EXPIRED"):
            app.run("lab", "ai_probe", dict(model="@openai", ai_ticket=review["ticket"]))
        self.http.request.assert_called_once()

    @unittest.skipUnless(os.name == "nt", "Windows DPAPI")
    def test_windows_storage_reopen_disconnect(self):
        self.assertNotIn(KEY, json.dumps(self.configure(environment=False, key=KEY)))
        path = base.HOME/"ai-hub"/"settings.json"
        self.assertNotIn(KEY, path.read_text("utf8"))
        self.complete("ai_probe", "openai", "OK")
        choices = dict.fromkeys(hub.TASKS, "@openai")
        self.assertEqual(app.run("lab", "ai_routes", dict(routes=choices))["routes"], choices)
        clear = app.run("lab", "ai_configure", dict(provider="openai", remove=True))
        self.assertEqual(set(clear["routes"].values()), {"auto"})
        self.assertNotIn("protected", path.read_text("utf8"))
        with self.assertRaisesRegex(ValueError, "AI_MODEL"):
            app.run("lab", "ai_routes", dict(routes=choices))

    def test_no_plaintext_fallback_or_bad_destination(self):
        for provider, prefix in (("gemini","sk-"), ("openai","sk-ant-"), ("anthropic","AIza")):
            with self.assertRaisesRegex(ValueError, "^AI_KEY$"):
                self.configure(provider, environment=False, key=prefix+KEY)
        with patch.object(vault, "transform", side_effect=ValueError(KEY)):
            with self.assertRaisesRegex(ValueError, "^AI_STORAGE$"):
                self.configure(environment=False, key=KEY)
        for model in (KEY, "gpt-x/other", "gpt-..", "https://example.test", "gpt-"+KEY):
            with self.assertRaisesRegex(ValueError, "^AI_MODEL$"):
                self.configure(model=model)
        self.assertFalse((base.HOME/"ai-hub"/"settings.json").exists())
        self.client.assert_not_called()

    def test_tools_and_grounding(self):
        self.configure()
        shared = dict(channel_id=self.p["channel_id"], window=self.key)
        out, _ = self.complete("assist_ask", "openai", "Review [V1]", question="other", **shared)
        self.assertEqual(out["answer"], "Review [V1]")
        out, _ = self.complete("assist_reply", "openai", "سپاس", text="سلام", **shared)
        self.assertEqual(out["text"], "سپاس")
        self.complete("assist_script", "openai", "نور را بررسی کن.\nکنار پنجره بایست.",
                      subject="نورپردازی", facts="دوربین کنار پنجره باشد.\nنور را بررسی کن.", **shared)
        with self.assertRaises(ValueError):
            self.complete("assist_ask", "openai", "Invented 999 [V55]", question="other", **shared)
        self.http.request.assert_called_once()

    def test_no_redirect_retry_or_leaked_error(self):
        self.configure()
        for code, label in ((302, "SERVICE"), (401, "AUTH"), (429, "LIMIT")):
            self.resp.status = code
            with self.assertRaisesRegex(ValueError, "^AI_"+label+"$"):
                self.complete("ai_probe", "openai", KEY)
            self.http.request.assert_called_once()
        self.resp.status = 200
        with self.assertRaisesRegex(ValueError, "^AI_INCOMPLETE$"):
            self.complete("ai_probe", "openai", KEY)
        for name in api.PROVIDERS:
            with self.assertRaises(api.Failure):
                api.extract(name, {})

    def test_practice_and_demo_disabled(self):
        with patch.dict(os.environ, UCA_TEMPORARY_DEMO="1"), self.assertRaises(ValueError):
            app.run("lab", "ai_catalog")
        reset = rehearsal.ACTIVE.set("fixture")
        try:
            with self.assertRaises(ValueError):
                self.configure()
        finally:
            rehearsal.ACTIVE.reset(reset)
        self.client.assert_not_called()
