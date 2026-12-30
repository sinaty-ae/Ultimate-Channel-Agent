"""Disposable desktop UI test server. No outside network or real credentials."""
import os
import tempfile
from pathlib import Path
from unittest.mock import patch
import test_connection as t
from ultimate_channel_agent import server
# Refuse to use the user's home even if this script is called manually.
with tempfile.TemporaryDirectory() as tmp, patch.object(t.base,"HOME",Path(tmp).resolve()):
    t.app.seed()
    p=t.base.set_profile("lab",dict(name="Studio Lab",channel_id=t.CID,zone="UTC",lang="fa"),True)
    config=t.base.HOME/"fixture.json"
    t.base.save(config,t.CLIENT)
    t.vault.install(config)
    t.google.request=t.Fixture()
    t.google.consent=lambda *_:dict(access_token="only-an-example",refresh_token="only-test-data",scope=t.google.SCOPES)
    bounds=t.service.window_bounds
    t.service.window_bounds=lambda *args:bounds(28,"2026-03-16","2026-03-17")
    server.serve(0,False)
