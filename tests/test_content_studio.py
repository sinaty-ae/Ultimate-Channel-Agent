"""No external access. Google browser, channel identity, and media transport use test doubles."""
import datetime as dt
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import test_connection as t
from ultimate_channel_agent import content_studio as studio,studio_upload as upload,studio_media as media,rehearsal


class Consent(unittest.TestCase):
    def test_interactive_permission_never_returns_refresh_token(self):
        threads=[]
        def browser(url):
            params=t.parse_qs(t.urlsplit(url).query)
            self.assertEqual(params["scope"],[t.google.UPLOAD_SCOPES])
            self.assertEqual(params["access_type"],["online"])
            self.assertEqual(params["code_challenge_method"],["S256"])
            self.assertEqual(params["include_granted_scopes"],["false"])
            def callback():
                addr=params["redirect_uri"][0]+"?"+t.urlencode({"state":params["state"][0],"code":"test-only"})
                with t.build_opener(t.ProxyHandler({})).open(addr,timeout=4) as r:r.read()
            thread=t.threading.Thread(target=callback)
            threads.append(thread)
            thread.start()
            return True
        reply=dict(access_token="fake",refresh_token="ignore",scope=t.google.UPLOAD_SCOPES)
        with patch.object(t.google.webbrowser,"open",browser),patch.object(t.google,"request",return_value=reply):
            self.assertEqual(t.google.consent({"client_id":"test"},upload=True),dict(access_token="fake"))
            self.assertRaises(ValueError,t.google.consent,{},True,upload=True)
            reply["scope"]=t.google.SCOPES
            self.assertRaises(t.google.AccessExpired,t.google.consent,{"client_id":"test"},upload=True)
        for thread in threads:thread.join(5)


class Studio(unittest.TestCase):
    def setUp(self):
        tmp = self.enterContext(tempfile.TemporaryDirectory())
        self.enterContext(patch.object(t.base,"HOME",Path(tmp).resolve()))
        self.p=t.base.set_profile("lab",dict(channel_id=t.CID,name="Studio",topics=["Example"]),True)
        self.spec=dict(topic="One example",title="Review this",description="Sample",tags="one، two",cover="A",
                       format="short",language="en",voice="silent",style="studio",
                       scenes=[dict(seconds=2,text="Test",cue="Place",caption="Test")])
        self.enterContext(patch.object(t.vault,"unprotect",return_value={"client_id":"test"}))
        self.consent=self.enterContext(patch.object(t.google,"consent",return_value={"access_token":"fake"}))
        self.channel=self.enterContext(patch.object(t.google,"request",return_value={"items":[{"id":t.CID}]}))
        self.post=self.enterContext(patch.object(upload,"post",return_value=dict(id=t.VID,status={"privacyStatus":"private"})))
        self.options=dict(visibility="private",synthetic=True,kids=False,thumbnail=True)

    def call(self,op,**d):
        return t.app.run("lab","content_"+op,dict(channel=t.CID,**d))

    def make(self):
        def fake(path,spec,data):
            t.base.save(path/"storyboard.json",spec)
            for name in ("video.mp4","cover.jpg"):
                (path/name).write_bytes(b"fixture")
            return dict(files=["video.mp4","cover.jpg"])
        with patch.object(media,"build",fake):
            return self.call("render",project=self.spec)["id"]

    def test_isolation_and_source(self):
        t.metrics.archive(self.p,t.metrics.videos(json.dumps([dict(id=t.VID,title="Test",views=120,format="short",
                    published="2026-03-16T17:00:00Z")])), "2026-03-16", "2026-03-17", "demo")
        key=self.call("save",project=self.spec)["id"]
        self.assertEqual(self.call("open",id=key)["project"]["scenes"][0]["text"],"Test")
        state=self.call("start")
        self.assertEqual(state["saved"][0]["id"],key)
        self.assertIn("profile",[r["source"] for r in state["suggestions"]])
        self.assertEqual(state["suggestions"][0]["views"],120)
        self.assertRaises(ValueError,self.call,"open",id="../../")
        self.assertRaises(ValueError,self.call,"review",id=key,**self.options)
        self.assertRaises(ValueError,t.app.run,"lab","content_open",dict(channel="",id=key))
        flag=rehearsal.ACTIVE.set({})
        try:self.assertRaises(ValueError,self.call,"save",project=self.spec)
        finally:rehearsal.ACTIVE.reset(flag)
        self.post.assert_not_called()
        self.consent.assert_not_called()

    def test_reject_unsafe_media(self):
        for bad in ([], [dict(text="x",caption="x",seconds=-5)], self.spec["scenes"]*13):
            self.assertRaises(ValueError,self.call,"render",project=dict(self.spec,scenes=bad))
        self.assertRaises(ValueError,self.call,"render",project=self.spec,frames=["x"],thumbnail="not-media")
        self.assertEqual(list(studio.folder(self.p).iterdir()),[])
        self.assertEqual(media.timestamp(24*61+12),"00:01:01,500")
        key=self.make()
        self.assertRaises(ValueError,self.call,"file",id=key,name="../profile.json")
        self.assertRaises(ValueError,self.call,"file",id=key,name="video.mp4",offset=-1)
        self.assertEqual(self.call("file",id=key,name="video.mp4")["size"],7)

    def test_only_explicit_reviewed_upload(self):
        key=self.make()
        review=self.call("review",id=key,**self.options)
        args=dict(id=key,ticket=review["ticket"])
        self.assertRaises(ValueError,self.call,"upload",**args)
        self.assertRaises(ValueError,self.call,"upload",id=key,ticket="unknown",confirm=True)
        self.consent.assert_not_called()
        result=self.call("upload",**args,confirm=True)
        self.consent.assert_called_once_with({"client_id":"test"},upload=True)
        self.assertEqual(result["cover"],"uploaded")
        self.assertEqual(result["privacy"],"private")
        self.assertEqual(result["video"],t.VID)
        self.assertEqual(self.post.call_count,2)
        url,_,mime,body=self.post.call_args_list[0].args
        self.assertIn("notifySubscribers=false",url)
        self.assertIn("multipart/related",mime)
        self.assertIn(b'"containsSyntheticMedia": true',body)
        self.assertIn(b'"selfDeclaredMadeForKids": false',body)
        self.assertNotIn("fake",(studio.folder(self.p)/key/"upload.json").read_text())
        self.assertRaises(ValueError,self.call,"upload",**args,confirm=True)
        self.assertRaises(ValueError,self.call,"review",id=key,**self.options)

    def test_schedule_and_expiration(self):
        key=self.make()
        opts=dict(self.options,visibility="schedule")
        for date in (None,"2020-03-06T14:00:00Z","2098-01-02T18:00"):
            self.assertRaises(ValueError,self.call,"review",id=key,**opts,publishAt=date)
        date=(dt.datetime.now(dt.timezone.utc)+dt.timedelta(days=2)).isoformat()
        r=self.call("review",id=key,**opts,publishAt=date)
        self.assertEqual(r["status"]["privacyStatus"],"private")
        self.assertTrue(r["status"]["publishAt"].endswith("Z"))
        with patch.object(upload.time,"monotonic",return_value=1e15):
            self.assertRaises(ValueError,self.call,"upload",id=key,ticket=r["ticket"],confirm=True)
        self.consent.assert_not_called()

    def test_change_and_wrong_account_blocked(self):
        key=self.make()
        ticket=self.call("review",id=key,**self.options)["ticket"]
        (studio.folder(self.p)/key/"video.mp4").write_bytes(b"changed")
        self.assertRaises(ValueError,self.call,"upload",id=key,ticket=ticket,confirm=True)
        self.consent.assert_not_called()
        self.channel.return_value=dict(items=[dict(id="UC"+"z"*22)])
        ticket=self.call("review",id=key,**self.options)["ticket"]
        self.assertRaises(ValueError,self.call,"upload",id=key,ticket=ticket,confirm=True)
        self.post.assert_not_called()

    def test_failures_do_not_trigger_duplicate_video(self):
        for responses,expected in [([OSError()],"uncertain"),([self.post.return_value,OSError()],"uploaded")]:
            key=self.make()
            ticket=self.call("review",id=key,**self.options)["ticket"]
            self.post.side_effect=responses
            r=self.call("upload",id=key,ticket=ticket,confirm=True)
            self.assertEqual(r["state"],expected)
            if expected=="uploaded":self.assertEqual(r["cover"],"failed")
            self.assertRaises(ValueError,self.call,"review",id=key,**self.options)
        self.assertTrue(all(k.endswith(".readonly") for k in t.google.SCOPES.split()))
