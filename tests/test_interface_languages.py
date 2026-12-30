"""The interface loads from packaged files only. No account or model necessary."""
import html
import json
from pathlib import Path
import re
import sys
import tempfile
import threading
import unittest
from unittest.mock import patch
from urllib.request import build_opener, ProxyHandler, Request
from urllib.error import HTTPError

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/".agents/skills/ultimate-channel-agent/scripts"))
from ultimate_channel_agent import base, languages, server


class InterfaceLanguages(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        home = patch.object(base, "HOME", Path(temp.name).resolve())
        home.start()
        self.addCleanup(home.stop)
        self.addCleanup(languages.catalogue.cache_clear)

    def test_packs(self):
        languages.catalogue.cache_clear()
        locales, files = languages.catalogue()
        self.assertTrue({"ar","da","de","en","es","fa","fi","fr","ja","nb","pt-BR","sv","zh-Hans"} <= set(locales))
        self.assertEqual(len(files), len(locales)-2)
        keys = None
        for tag in sorted(set(locales)-set(languages.DEFAULTS)):
            with self.subTest(tag=tag):
                messages = json.loads(files["/i18n/"+tag+".json"])
                self.assertEqual(locales[tag]["dir"], "rtl" if tag == "ar" else "ltr")
                if keys is None:
                    keys = set(messages)
                self.assertEqual(set(messages), keys)
                for key in ("Overview","Your next video","Guided start","Channel settings","Content language","Close"):
                    self.assertNotEqual(messages[key],key)
                for key, value in messages.items():
                    self.assertEqual(sorted(re.findall(r"@\d+",key)),sorted(re.findall(r"@\d+",value)),(key,value))
                    self.assertNotRegex(value,r'[<>"\0]')
                    self.assertTrue(value.strip())

    def test_preference_and_validation(self):
        def selected():
            return json.loads(html.unescape(languages.page_settings().decode()))["selected"]
        self.assertEqual(selected(),"auto")
        languages.save("sv")
        self.assertEqual(selected(),"sv")
        for invalid in [None, [], {}, "bad-tag", "fr.json", "../fr", "EN"]:
            with self.assertRaises(ValueError):
                languages.save(invalid)
        self.assertEqual(selected(),"sv")
        self.assertFalse((base.HOME/"channels").exists())
        languages.save("auto")
        self.assertEqual(selected(),"auto")
        (base.HOME/"interface-language.json").write_text("bad",encoding="utf-8")
        self.assertEqual(selected(),"auto")

    def test_bad_pack_does_not_break_startup(self):
        with patch.object(languages, "ROOT", base.HOME):
            languages.catalogue.cache_clear()
            for filename, text in [("de.json","invalid"),("ja.json","{}"),("sv.json",'{"name":0}'),("en.json","[]")]:
                (base.HOME/filename).write_text(text,encoding="utf-8")
            self.assertEqual(languages.catalogue(),(languages.DEFAULTS,{}))

    def test_server(self):
        with server.build() as srv:
            origin = "http://"+srv.local
            conn = build_opener(ProxyHandler({}))
            t = threading.Thread(target=srv.serve_forever,daemon=True)
            t.start()
            try:
                def request(action,locale):
                    body=json.dumps({"action":action,"data":{"locale":locale}}).encode()
                    return Request(origin+"/api",data=body,headers={"X-Local":srv.nonce,
                        "Content-Type":"application/json","Origin":origin})
                with conn.open(origin+"/i18n/sv.json",timeout=5) as r:
                    self.assertEqual(json.load(r)["Overview"],"Översikt")
                with self.assertRaises(HTTPError) as err:
                    conn.open(origin+"/i18n/unknown.json",timeout=5)
                self.assertEqual(err.exception.code,404)
                with conn.open(request("interface_language","ar"),timeout=5) as r:
                    self.assertTrue(json.load(r))
                with conn.open(origin+"/",timeout=5) as r:
                    page = html.unescape(r.read().decode())
                    self.assertIn('"selected": "ar"',page)
                    self.assertNotIn("__LANGUAGES__",page)
                    self.assertLess(page.index("/i18n.js"),page.index("/app.js"))
                with self.assertRaises(HTTPError) as err:
                    conn.open(request("interface_language","unknown"),timeout=5)
                self.assertEqual(err.exception.code,400)
            finally:
                srv.shutdown()
                t.join(3)
