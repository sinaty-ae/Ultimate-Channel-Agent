"""Disposable browser fixture with local-only responses."""
import tempfile
import time
from pathlib import Path
from unittest.mock import patch
import test_rivals as t
from ultimate_channel_agent import server

class Demo(t.Network):
    def request(self, url, q, token):
        data = super().request(url, q, token)
        if url.endswith("/search"):
            for hit in data["items"]:
                hit["id"]["videoId"] = hit["id"]["videoId"][:10]+"0"
        return data


net = Demo()
t.NOW=net.now=int(time.time())
with tempfile.TemporaryDirectory() as tmp, patch.object(t.base, "HOME", Path(tmp).resolve()):
    t.app.seed()
    p=t.base.set_profile("lab",dict(name="Poker Example",channel_id=t.ME,lang="fa",zone="UTC"),True)
    with patch.object(t.google, "request", net.request), \
         patch.object(t.connection, "session", lambda p:("fake",net.ch(t.ME))), \
         patch.object(t.connection, "status", lambda p:dict(connected=True,interval=0,days=28,window="")):
        server.serve(0,False)
