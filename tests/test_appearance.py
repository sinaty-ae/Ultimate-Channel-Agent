"""Offline checks for appearance persistence and the local thumbnail cache."""
import json
from pathlib import Path
import sys
import tempfile
import threading
import unittest
from unittest.mock import patch
from urllib.request import build_opener, ProxyHandler, Request

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/".agents/skills/ultimate-channel-agent/scripts"))
from ultimate_channel_agent import base, server, thumbnails

CID = "UC" + "t"*22
VID = "Aaaabbbc-01"
IMAGE = b"\xff\xd8\xff" + b"test-thumbnail-only" + b"\xff\xd9"


class AppearanceTests(unittest.TestCase):
    def setUp(self):
        tmp = self.enterContext(tempfile.TemporaryDirectory())
        self.enterContext(patch.object(base, "HOME", Path(tmp).resolve()))
        self.profile = base.set_profile("lab",dict(name="Test",channel_id=CID,zone="UTC"),True)

    def test_isolation_and_fallback(self):
        thumbnails.put(self.profile,VID,IMAGE)
        self.assertEqual(thumbnails.read(self.profile,VID),(IMAGE,"image/jpeg"))
        self.assertIsNone(thumbnails.read(self.profile,VID.lower()))
        self.assertIsNone(thumbnails.read(dict(self.profile,channel_id="UC"+"b"*22),VID))
        self.assertIsNone(thumbnails.read(dict(self.profile,slug="other"),VID))
        for value in ("../profile.json","bad", "A"*12):
            with self.assertRaises(ValueError):
                thumbnails.read(self.profile,value)
        for data in (b"<svg><script>alert()</script></svg>",IMAGE+b"x"*thumbnails.LIMIT):
            with self.assertRaises(ValueError):
                thumbnails.put(self.profile,VID,data)
        self.assertEqual(thumbnails.read(self.profile,VID)[0],IMAGE)

    def test_cache_worker(self):
        with patch("ultimate_channel_agent.connection.status",return_value={"connected":True}), patch.object(thumbnails,"download",return_value=IMAGE) as fetch:
            for _ in range(2):
                thumbnails.enqueue(self.profile,[VID,VID])
                worker=thumbnails._worker
                if worker:worker.join(timeout=3)
            fetch.assert_called_once_with(VID)
        self.assertEqual(thumbnails.read(self.profile,VID)[0],IMAGE)
        with patch("ultimate_channel_agent.connection.status",return_value={"connected":False}), patch.object(thumbnails,"download") as fetch:
            thumbnails.enqueue(self.profile,[VID.lower()])
            worker=thumbnails._worker
            if worker:worker.join(timeout=3)
            fetch.assert_not_called()

    def test_picture_delivery_and_theme_survive_restart(self):
        thumbnails.put(self.profile,VID,IMAGE)
        http=build_opener(ProxyHandler({}))
        for expected in ("dark","light"):
            with server.build() as srv:
                thread=threading.Thread(target=srv.serve_forever,daemon=True)
                thread.start()
                try:
                    url="http://"+srv.local
                    with http.open(url,timeout=3) as r:
                        self.assertIn('data-theme="'+expected+'"', r.read().decode())
                    req=Request(url+"/thumb/lab/"+VID,headers={"Sec-Fetch-Site":"same-origin","Sec-Fetch-Dest":"image"})
                    with http.open(req,timeout=3) as r:
                        self.assertEqual(r.headers.get_content_type(),"image/jpeg")
                        self.assertEqual(r.read(),IMAGE)
                    req=Request(url+"/api",data=json.dumps({"action":"appearance","data":{"theme":"light"}}).encode(),
                                headers={"Content-Type":"application/json","Origin":url,"X-Local":srv.nonce})
                    with http.open(req,timeout=3) as r:
                        self.assertTrue(json.load(r))
                finally:
                    srv.shutdown()
                    thread.join(timeout=3)
