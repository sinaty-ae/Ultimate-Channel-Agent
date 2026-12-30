"""Local verification of read operations, privacy defaults and release identity. No credentials."""
import hashlib
import io
import json
import re
from pathlib import Path
from unittest import TestCase
from unittest.mock import patch
from urllib.parse import urlsplit,parse_qs
import zipfile
import test_v2_assistant as helper
from tools import local_release
from ultimate_channel_agent import google,maintenance,base,metrics,assistant_lab as lab


class Contracts(TestCase):
    def setUp(self):
        self.transport=google.request
        helper.Assistant.setUp(self)

    def test_api_contract(self):
        self.assertEqual(set(google.SCOPES.split()),{
            "https://www.googleapis.com/auth/youtube.readonly","https://www.googleapis.com/auth/yt-analytics.readonly"})
        requests=[]
        def local(req,**kw):
            requests.append(req)
            return io.BytesIO(b"{}")
        # Use the bound original method only for this direct, fully intercepted client test.
        with patch.object(google,"build_opener") as client,patch("ultimate_channel_agent.comment_access.load",return_value="test-header-only"),\
             patch.object(maintenance,"reserve") as reserve:
            client.return_value.open.side_effect=local
            for name in ("channels","videos","playlistItems","search","commentThreads","comments","reports"):
                params={"videoId":"synthetic01","parentId":"parent01"} if name in ("comments","commentThreads") else {}
                url=google.ANALYTICS if name=="reports" else google.DATA+name
                self.assertEqual(self.transport(url,params,"fake"),{})
                req=requests[-1]
                target=urlsplit(req.full_url)
                self.assertEqual(req.get_method(),"GET")
                self.assertEqual(target.scheme,"https")
                self.assertEqual(target.path.split("/")[-1],name)
                self.assertIsNone(req.data)
                self.assertNotIn("test-header-only",req.full_url)
                self.assertNotIn("fake",req.full_url)
                query=parse_qs(target.query)
                if name in ("comments","commentThreads"):
                    self.assertFalse(req.has_header("Authorization"))
                    self.assertEqual(req.get_header("X-goog-api-key"),"test-header-only")
                    self.assertNotIn("author",query["fields"][0].lower())
                else:self.assertFalse(req.has_header("X-goog-api-key"))
            self.assertEqual(len(requests),7)
            self.assertEqual(reserve.call_count,7)
            self.assertEqual(sum(call.args[0] for call in reserve.call_args_list),1)

    def test_approved_artwork(self):
        files=dict(local_release.entries())
        svg=files[".agents/skills/ultimate-channel-agent/assets/ultimate.svg"]
        self.assertEqual(hashlib.sha256(svg).hexdigest(),"8188876ff67eb6887926e5f5e6351c4a0c0593293c286e91cf7832c23f3c3a30")
        for key in ["README.md","README.fa.md","Start.cmd"]:
            self.assertIn(b"Ultimate Channel Agent",files[key])
        self.assertFalse(any(k.endswith((".gguf",".safetensors",".bin",".uca",".zip")) for k in files))
        self.assertFalse(any("windows/" in k or "channels/" in k for k in files))

    def test_readme_gallery(self):
        files = dict(local_release.entries())
        for extra in ("", ".fa"):
            self.assertIn("docs/GUIDE"+extra+".md", files)
            readme = files["README"+extra+".md"].decode("utf8")
            sources = re.findall(r'!\[[^\]]+\]\(([^)]+)\)|<img\b[^>]*\bsrc="([^"]+)"', readme)
            artwork = [markdown or html for markdown, html in sources]
            self.assertCountEqual(artwork, local_release.README_MEDIA_SHA256.keys())
        for name in local_release.README_MEDIA_SHA256:
            data = files[name]
            if name.endswith(".webp"):
                self.assertEqual(data[:4] + data[8:12], b"RIFFWEBP")
            else:
                self.assertTrue(name.endswith(".gif") and data.startswith(b"GIF89a"))

    def test_profiles_and_transfer(self):
        other=base.set_profile("independent",dict(name="Second channel",channel_id="UC"+"z"*22,zone="UTC",lang="en"),True)
        lab.update(self.p,dict(op="notes",notes="one channel only",sample="",revision=0),lab.memory(self.p))
        self.assertEqual(lab.memory(other)["notes"],"")
        self.assertEqual(metrics.history(other),[])
        for name in ["youtube-state.json","oauth.json","local-key.json","pulse.json","private.json"]:
            base.save(base.profile_dir(self.p["slug"])/name,{"marker":"private-marker"})
        def unpack(p):
            with zipfile.ZipFile(io.BytesIO(maintenance.serialize(p))) as z:
                self.assertTrue(all(maintenance.allowed(k) for k in z.namelist()))
                return b" ".join(z.read(k) for k in z.namelist())
        self.assertNotIn(b"private-marker",unpack(self.p))
        self.assertIn(b"one channel only",unpack(self.p))
        self.assertNotIn(b"one channel only",unpack(other))
        self.assertNotIn(self.p["channel_id"].encode(),unpack(other))
