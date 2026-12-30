"""Fresh disposable first-run workspace; real dashboard, importer, sync and board."""
import json
import os
import sys
import tempfile
from pathlib import Path

with tempfile.TemporaryDirectory() as tmp:
    os.environ["UCA_HOME"] = str(Path(tmp).resolve())
    import test_connection as t
    from ultimate_channel_agent import server, thumbnails, local_models
    t.app.seed()
    mode = sys.argv[1]
    if mode in ("existing", "ai-hub"):
        lab = t.base.set_profile("lab", {"name":"My existing workspace", "lang":"fa"}, True)
    if mode == "studio-upload":
        from ultimate_channel_agent import studio_upload
        lab = t.base.set_profile("lab", {"name":"Offline channel", "lang":"fa","channel_id":t.CID}, True)
        t.vault.path = lambda *a: Path(__file__)
        t.vault.unprotect = lambda: {"client_id":"test"}
        def fake_post(resource, token, mime, body):
            assert token=="fixture" and resource.startswith("videos?") and "publishAt" in body[:1600].decode(errors="ignore")
            return dict(id=t.VID,status={"privacyStatus":"private","publishAt":"2099-01-01T14:00:00Z"})
        studio_upload.post=fake_post
    if mode == "ai-hub":
        from ultimate_channel_agent import ai_providers
        from test_ai_hub import response, KEY
        t.metrics.archive(lab, t.metrics.videos(json.dumps([dict(id=t.VID,title="Test light",views=120,
            format="short",published="2026-03-16T17:00:00Z")])), "2026-03-16", "2026-03-17", "demo")
        def assistant_answer(source, brief):
            if "question" in brief:
                return source+" try the lighting [V1]"
            if "comment" in brief:
                return source+" thanks for your question"
            if "notes" in brief and "topic" in brief:
                return source+" use a window.\nCheck the light."
        for _, _, _, variable in ai_providers.PROVIDERS.values():
            os.environ.pop(variable, None)
        def fake_send(provider, key, path, body):
            assert key == KEY
            if provider == "openai":
                text = body["input"]
            elif provider == "anthropic":
                text = body["messages"][0]["content"]
            else:
                text = body["contents"][0]["parts"][0]["text"]
            brief = json.loads(text)
            if answer := assistant_answer(provider, brief):
                return response(provider, answer)
            answer = "OK" if brief.get("test") else json.dumps(
                dict(title="<em>"+provider+"</em>", hook=brief["topic"], body="Test draft",
                     ending=brief["goal"] or "Done", shots=["A", "B", "C"]))
            return response(provider, answer)
        ai_providers.send = fake_send
    if mode == "light":
        t.base.save(t.base.HOME/"appearance.json", {"theme":"light"})
    # Stub only external services, not HTTP routes. Keep all test tokens in this disposable home.
    fixture = t.Fixture()
    def google_response(url, params, token=None):
        result = fixture(url, params, token)
        if url == t.google.ANALYTICS and mode == "empty":
            result["rows"] = []
        if url == t.google.DATA+"videos":
            result["items"][0]["snippet"]["title"] = "Understanding facts"
        return result

    def consent(client, persist):
        if mode == "denied":
            raise ValueError("Access denied")
        return dict(access_token="only-an-example",refresh_token="only-test-data",scope=t.google.SCOPES)

    t.google.request = google_response
    t.google.consent = consent
    if mode == "studio-upload":
        t.google.consent = lambda *a,**k:dict(access_token="fixture")
        t.google.request = lambda *a,**k:dict(items=[dict(id=t.CID)])
    bounds = t.service.window_bounds
    t.service.window_bounds = lambda *args: bounds(28,"2026-03-16","2026-03-17")
    thumbnails.download = lambda *a, **k: None
    thumbnails.avatar = lambda *a, **k: None
    if mode in ("youtube", "empty", "denied"):
        config=t.base.HOME/"fixture.json"
        t.base.save(config,t.CLIENT)
        t.vault.install(config)
    if mode == "local-model" and os.environ.get("TEST_MODEL_PORT"):
        # Point this disposable fixture at an isolated loopback Ollama instance.
        # Product builds still use their fixed local address.
        from types import SimpleNamespace
        from http.client import HTTPConnection
        def isolated(host, port, **kwargs):
            assert (host, port) == ("127.0.0.1", 11434)
            return HTTPConnection(host, int(os.environ["TEST_MODEL_PORT"]), **kwargs)
        local_models.http = SimpleNamespace(client=SimpleNamespace(HTTPConnection=isolated,
                                             HTTPException=local_models.http.client.HTTPException))
    if mode != "local-model":
        def writers():
            if mode == "no-model" or (mode == "recheck" and not writers.checked):
                writers.checked = True
                return []
            return ["qwen-offline-test", "other-local"]
        writers.checked = False
        local_models.writing_models = writers
        if mode == "ai-hub":
            local_models.available = lambda: dict(running=True, names=writers(),
                                                  textOnly=writers(), embeddingOnly=[])
        def delayed_model(name, instructions, brief, **kwargs):
            assert name == ("other-local" if mode == "switch" else "qwen-offline-test")
            if mode == "ai-hub" and (answer := assistant_answer("qwen", brief)):
                return answer
            assert set(brief) == {"topic","purpose","audience","goal","tone","language"}
            assert kwargs["structured"]
            if mode in ("csv", "youtube"):
                assert "reverse image" not in brief["purpose"]
            if mode == "lesson":
                assert "reverse image" in brief["purpose"]
            if mode == "custom":
                assert "Product demonstration" in brief["purpose"]
            if mode == "fallback":
                return "malformed output"
            if mode == "unsourced":
                return json.dumps(dict(title="Example", hook="A", body="۱۵ دقیقه", ending="C",
                                       shots=["First","Next","End"]))
            if mode == "light":
                assert brief["language"] == "Swedish" and brief["tone"] == "story"
                return json.dumps(dict(title="Morgon i Stockholm", hook="I morse gick jag till kajen.",
                                       body="En båt gled förbi.", ending=brief["goal"],
                                       shots=["Visa kajen", "Följ båten", "Visa staden"]))
            if mode == "slow":
                import time
                time.sleep(2)
                return json.dumps(dict(title="Late result", hook="A", body="B", ending="C",
                                       shots=["First","Next","End"]))
            topic = brief["topic"]
            return json.dumps(dict(title=topic, hook=topic, body="Example · "+topic,
                                   ending=brief["goal"] or "Closing · "+topic,
                                   shots=[label+" · "+topic for label in ["A", "B", "C"]]))
        local_models.chat = delayed_model
    with server.build(0) as srv:
        print("http://"+srv.local,flush=True)
        srv.serve_forever()
