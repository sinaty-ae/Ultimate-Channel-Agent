"""Read-only API integration under a disposable profile. No Google traffic."""
from pathlib import Path
import tempfile
import json
import sys
import os
import unittest
from unittest.mock import patch
import threading
from urllib.parse import parse_qs,urlsplit,urlencode
from urllib.request import build_opener,ProxyHandler
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/".agents/skills/ultimate-channel-agent/scripts"))
from ultimate_channel_agent import app,base,google,metrics,connection as auth,sync_service as service,vault

CID="UC"+"a"*22
VID="abcdefghijk"
CLIENT={"installed":dict(client_id="test.apps.googleusercontent.com",client_secret="example-test-only",project_id="unit")}
INTERVAL={"online":True,"start":"2026-03-16","end":"2026-03-17","compare":True}

def response(columns,rows):
    return {"columnHeaders":[{"name":k} for k in columns],"rows":rows}

class Fixture:
    def __init__(self):
        self.channel=CID
        self.fail=""
        self.calls=[]
    def __call__(self,url,q,token=None):
        self.calls.append(url)
        if url==google.TOKEN:
            assert q["grant_type"]=="refresh_token" and q["refresh_token"]=="only-test-data"
            if self.fail=="token":raise google.AccessExpired("expired")
            return dict(access_token="only-an-example",scope=google.SCOPES)
        assert token=="only-an-example"
        if url==google.DATA+"channels":
            assert q["mine"]=="true"
            return {"items":[dict(id=self.channel,snippet={"title":"Test"},statistics={"subscriberCount":"123","viewCount":"900","videoCount":"10"})]}
        if url==google.DATA+"videos":
            return {"items":[dict(id=VID,snippet={"title":"عنوان <video>","channelId":self.channel},statistics={"viewCount":"900","likeCount":"80"},contentDetails={"duration":"PT1M2S"})]}
        if url==google.DATA+"commentThreads":
            assert q["videoId"]==VID and q["textFormat"]=="plainText"
            return {"items":[{"snippet":{"topLevelComment":{"snippet":{"textDisplay":"hi <script>test</script>","authorDisplayName":"not needed"}}}}]}
        assert url==google.ANALYTICS and q["ids"]=="channel==MINE"
        d=q["dimensions"]
        if self.fail==d: raise ValueError("unavailable")
        cols=d.split(",")+q["metrics"].split(",")
        if d=="day":
            vals=[["2026-03-"+str(day),v,120,7,1,5,1,2,45,65.1] for day,v in [(14,20),(15,30),(16,100),(17,200)]]
            return response(cols,[row for row in vals if q["startDate"]<=row[0]<=q["endDate"]])
        if d=="video,creatorContentType":
            assert q["sort"]=="-views" and q["maxResults"]==200
            return response(cols,[[VID,"SHORTS",290 if q["endDate"]=="2026-03-17" else 45,100,3,1,4,0,1,45,65.7]])
        if d=="elapsedVideoTimeRatio":
            assert q["filters"]=="video=="+VID
            return response(cols,[[0.01,1.08],[0.2,0.5]])
        assert d in service.BREAKDOWNS.values()
        return response(cols,[["EXAMPLE",20,5]])

@unittest.skipUnless(os.name=="nt","Windows DPAPI")
class LocalIntegration(unittest.TestCase):
    def setUp(self):
        temp=tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.enterContext(patch.object(base,"HOME",Path(temp.name).resolve()))
        self.p=base.set_profile("lab",dict(channel_id=CID,zone="UTC",name="Local"),True)
        path=base.HOME/"fixture.json"
        base.save(path,CLIENT)
        vault.install(path,"unit")
        self.fake=Fixture()
        self.enterContext(patch.object(google,"request",self.fake))
        self.enterContext(patch.object(google,"consent",return_value=dict(access_token="only-an-example",refresh_token="only-test-data",scope=google.SCOPES)))
        auth.connect(self.p)
    def test_local_vault_bound(self):
        self.assertNotIn("only-test-data",vault.path(self.p).read_text())
        self.assertNotIn("example-test-only",vault.path().read_text())
        alt=base.set_profile("other",dict(channel_id="UC"+"b"*22),True)
        self.assertFalse(auth.status(alt)["linked"])
        vault.path(alt).write_bytes(vault.path(self.p).read_bytes())
        with self.assertRaises(ValueError):vault.unprotect(alt)
        self.assertNotIn("only-test-data",json.dumps(app.run("lab","dashboard")))
    def test_connect_wrong_channel(self):
        self.fake.channel="UC"+"b"*22
        auth.disconnect(self.p)
        with self.assertRaises(google.AccessExpired):auth.connect(self.p)
        self.assertFalse(vault.path(self.p).exists())
        self.assertFalse(metrics.history(self.p))
    def test_refresh_analysis_compare(self):
        rows=metrics.videos('[{"id":"abcdefghijk","title":"Old","views":1,"format":"short"}]')
        metrics.archive(self.p,rows,INTERVAL["start"],INTERVAL["end"],"studio")
        before=(base.profile_dir("lab")/"windows"/"2026-03-16_2026-03-17.json").read_bytes()
        z=app.run("lab","yt_refresh",INTERVAL)
        self.assertEqual(z["current"]["subscribers"],123)
        r=metrics.snapshot(self.p,z["window"])
        self.assertEqual(len(r["windows"]),3)
        self.assertEqual(r["key"],"2026-03-16_2026-03-17_api")
        self.assertEqual(r["attributed_net"],2)
        self.assertEqual(r["groups"]["all"]["stats"]["net"],12)
        self.assertEqual(r["groups"]["short"]["stats"]["net"],2)
        self.assertEqual(r["groups"]["all"]["previous"]["views"],50)
        self.assertEqual(r["missing_views"],10)
        self.assertEqual(r["breakdowns"]["countries"][0]["views"],20)
        self.assertEqual(r["groups"]["short"]["items"][0]["lifetime"]["likeCount"],80)
        compare=app.run("lab","compare",{"window":r["key"],"other":r["prior_key"]})
        self.assertEqual(compare["rows"][0]["change"],250)
        with self.assertRaises(ValueError):app.run("lab","compare",dict(window=r["key"],other=r["key"][:-4]))
        report=app.run("lab","analyze",{"window":r["key"]})
        self.assertIn("300",report["report"])
        self.assertEqual(report["report"],app.run("lab","read_report",{"name":report["name"]}))
        self.assertNotIn("only-an-example",str(r))
        self.assertEqual((base.profile_dir("lab")/"windows"/"2026-03-16_2026-03-17.json").read_bytes(),before)
    def test_daily_and_video_query_fallback(self):
        def limited(url,q,token=None):
            d=q.get("dimensions")
            if d=="day":
                self.assertNotIn("sort",q)
                self.assertNotIn("maxResults",q)
                fields=q["metrics"]
                if fields not in (service.WATCH,service.SUBS):
                    raise google.GoogleError(400,"daily report")
                rows=[["2026-03-16",100,120],["2026-03-17",200,60]] if fields==service.WATCH else [
                    ["2026-03-17",7,1],["2026-03-16",2,3]]
                return response(["day"]+fields.split(","),rows)
            if d=="video,creatorContentType":raise google.GoogleError(400,"videos by type")
            if d=="video":return response(["video"]+q["metrics"].split(","),[[VID,290,100,3,1,4,0,1,45,65.7]])
            return self.fake(url,q,token)
        with patch.object(google,"request",limited):
            z=app.run("lab","yt_refresh",INTERVAL)
        r=metrics.snapshot(self.p,z["window"])
        self.assertEqual(r["channel_stats"]["net"],5)
        self.assertEqual(r["channel_stats"]["views"],300)
        self.assertIsNone(r["channel_stats"]["likes"])
        self.assertEqual(r["daily"][0]["subscribersLost"],3)
        self.assertEqual(r["groups"]["unknown"]["items"][0]["net"],2)
        self.assertEqual(z["unavailable"],["dailyEngagement","creatorContentType"])
        self.assertIn("300",app.run("lab","analyze",{"window":z["window"]})["report"])
    def test_optional_details_and_protect_snapshot(self):
        def limited(url,q,token=None):
            if q.get("dimensions","").startswith("video"):raise google.GoogleError(400,"videos")
            return self.fake(url,q,token)
        with patch.object(google,"request",limited):
            z=app.run("lab","yt_refresh",INTERVAL)
            self.assertIn("videos",z["unavailable"])
            self.assertEqual(z["views"],300)
            self.assertIn("300",app.run("lab","analyze",{"window":z["window"]})["report"])
        z=app.run("lab","yt_refresh",INTERVAL)
        before=metrics.history(self.p)
        with patch.object(google,"request",limited),self.assertRaises(ValueError):
            app.run("lab","yt_refresh",INTERVAL)
        self.assertEqual(metrics.history(self.p),before)
    def test_failed_api_no_retry_for_quota(self):
        calls=[]
        def limited(url,q,token=None):
            if q.get("dimensions"):
                calls.append(q["dimensions"])
                raise google.GoogleError(403,"daily report","quotaExceeded")
            return self.fake(url,q,token)
        with patch.object(google,"request",limited),self.assertRaises(google.GoogleError):
            app.run("lab","yt_refresh",INTERVAL)
        self.assertEqual(calls,["day"])
        self.assertIn("quotaExceeded",auth.status(self.p)["detail"])
        self.assertFalse(metrics.history(self.p))
        app.run("lab","yt_refresh",INTERVAL)
        self.assertIsNone(auth.status(self.p)["detail"])
    def test_refresh_command_report(self):
        import io
        from ultimate_channel_agent import cli
        args=["tools/agent.py","refresh","-p","lab","--online","--report","--start",INTERVAL["start"],"--end",INTERVAL["end"]]
        with patch.object(sys,"argv",args),patch.object(sys,"stdout",new_callable=io.StringIO) as out,patch.object(google,"consent") as oauth:
            cli.main()
            result=json.loads(out.getvalue())
            oauth.assert_not_called()
        self.assertIn("_api",result["local_report"])
        self.assertIn("300",app.run("lab","read_report",{"name":result["local_report"]}))
        self.assertEqual(auth.status(self.p)["window"],result["window"])
    def test_video_metadata_rejected(self):
        def limited(url,q,token=None):
            if url==google.DATA+"videos":raise google.GoogleError(400,"video details")
            return self.fake(url,q,token)
        with patch.object(google,"request",limited):
            z=app.run("lab","yt_refresh",INTERVAL)
        self.assertIn("videoDetails",z["unavailable"])
        report=metrics.snapshot(self.p,z["window"])
        self.assertEqual(report["groups"]["short"]["stats"]["views"],290)
        self.assertEqual(report["groups"]["short"]["items"][0]["title"],VID)
    def test_wrong_on_refresh(self):
        self.fake.channel="UC"+"b"*22
        with self.assertRaises(google.AccessExpired):app.run("lab","yt_refresh",INTERVAL)
        self.assertFalse(auth.status(self.p)["connected"])
        self.assertFalse(metrics.history(self.p))
    def test_missing_data_and_delay(self):
        self.fake.fail="country"
        result=service.refresh(self.p,start="2026-03-16",end="2026-03-19")
        self.assertEqual(result["as_of"],"2026-03-17")
        self.assertEqual(result["unavailable"],["countries"])
        rec=metrics.history(self.p)[0]
        self.assertEqual(rec["requested_end"],"2026-03-19")
        self.fake.fail="video,creatorContentType"
        with self.assertRaises(ValueError):app.run("lab","yt_refresh",INTERVAL)
        self.assertEqual(metrics.history(self.p),[rec])
    def test_detail_and_ownership(self):
        result=app.run("lab","yt_refresh",INTERVAL)
        d={"window":result["window"],"video":VID,"mode":"retention","online":True}
        detail=app.run("lab","yt_detail",d)
        self.assertEqual(detail["duration"],62)
        self.assertEqual(detail["curve"][0],[0.01,1.08])
        c=app.run("lab","yt_detail",{**d,"mode":"comments"})
        self.assertNotIn("not needed",str(c))
        self.assertIn("<script>",str(c))
        with self.assertRaises(ValueError):app.run("lab","yt_detail",{**d,"video":"BBBBBBBBBBB"})
    def test_default_off_and_disconnect(self):
        self.assertEqual(auth.status(self.p)["interval"],0)
        auth.schedule(self.p,60,7)
        with patch.object(service,"refresh") as job:
            service.tick(0)
            job.assert_not_called()
            service.tick(auth.status(self.p)["next"])
            job.assert_called_once_with(self.p,days=7)
            auth.disconnect(self.p)
            service.tick(10**12)
            self.assertEqual(job.call_count,1)
        self.assertFalse(vault.path(self.p).exists())
        self.assertTrue(vault.path().exists())
    def test_expired_pauses_auto(self):
        auth.schedule(self.p,60,7)
        self.fake.fail="token"
        with self.assertRaises(google.AccessExpired):app.run("lab","yt_refresh",INTERVAL)
        s=auth.status(self.p)
        self.assertFalse(s["connected"])
        self.assertEqual(s["interval"],0)
        self.assertEqual(s["error"],"reconnect")
    def test_opt_in_only(self):
        self.fake.calls.clear()
        for action in ("yt_detail","yt_refresh","yt_connect"):
            with self.assertRaises(ValueError):app.run("lab",action)
        with self.assertRaises(ValueError):auth.schedule(self.p,1,7)
        app.run("lab","dashboard")
        self.assertEqual(self.fake.calls,[])

class Contract(unittest.TestCase):
    def test_reject_broader_or_partial_grant(self):
        for scopes in (google.SCOPES+" https://www.googleapis.com/auth/youtube",google.SCOPES.split()[0],""):
            with self.assertRaises(google.AccessExpired):google.check_token({"access_token":"x","scope":scopes},True)
    def test_read_only(self):
        class Reply:
            def __enter__(self):return self
            def __exit__(self,*args):pass
            def read(self):return b"{}"
        with patch.object(google,"build_opener") as client, patch("ultimate_channel_agent.comment_access.load",return_value="fixture"):
            client.return_value.open.return_value=Reply()
            for url in (google.ANALYTICS,google.DATA+"videos",google.DATA+"channels",google.DATA+"commentThreads"):
                public=url.endswith("commentThreads")
                google.request(url,{"videoId":"synthetic01"} if public else {"id":"synthetic"},"test")
                req=client.return_value.open.call_args.args[0]
                if public:
                    self.assertFalse(req.has_header("Authorization"))
                    self.assertNotIn("fixture",req.full_url)
                    self.assertEqual(req.get_header("X-goog-api-key"),"fixture")
                else:self.assertEqual(req.get_header("Authorization"),"Bearer test")
                self.assertEqual(client.return_value.open.call_args.args[0].get_method(),"GET")
            with self.assertRaises(ValueError):google.request("https://example.org",{})
    def test_large_report_no_gap_or_overlap(self):
        from datetime import date,timedelta
        start=date(2024,1,1)
        end=start+timedelta(days=731)
        def get(url,**q):
            first,last=map(date.fromisoformat,[q["startDate"],q["endDate"]])
            self.assertLess((last-first).days,90)
            return response(["day"],[[str(first+timedelta(days=i))] for i in range((last-first).days+1)])
        rows=service.daily_rows(get,start,end)
        self.assertEqual([r["day"] for r in rows],[str(start+timedelta(days=i)) for i in range(732)])
    def test_safe_google_diagnostic(self):
        import io
        body={"error":{"message":"private response","errors":[{"reason":"invalidParameter","location":"metrics",
                "message":"private response"}]}}
        err=google.HTTPError("https://example.invalid/?private",400,"private",{},io.BytesIO(json.dumps(body).encode()))
        with patch.object(google,"build_opener") as client:
            client.return_value.open.side_effect=err
            with self.assertRaises(google.GoogleError) as caught:google.request(google.ANALYTICS,{"dimensions":"day"})
        self.assertNotIn("private",str(caught.exception))
        self.assertEqual(caught.exception.diagnostic,"HTTP 400 · daily report · invalidParameter · metrics")
    def test_persistent_consent(self):
        threads=[]
        def browser(url):
            q=parse_qs(urlsplit(url).query)
            self.assertEqual(q["scope"],[google.SCOPES])
            self.assertEqual(q["access_type"],["offline"])
            self.assertEqual(q["include_granted_scopes"],["false"])
            self.assertEqual(q["code_challenge_method"],["S256"])
            def redirect():
                uri=q["redirect_uri"][0]+"?"+urlencode({"state":q["state"][0],"code":"test-only"})
                with build_opener(ProxyHandler({})).open(uri,timeout=4) as resp:resp.read()
            t=threading.Thread(target=redirect)
            threads.append(t)
            t.start()
            return True
        payload=dict(access_token="sample",refresh_token="fake",scope=google.SCOPES)
        with patch.object(google.webbrowser,"open",browser),patch.object(google,"request",return_value=payload):
            self.assertEqual(google.consent(CLIENT["installed"],True)["refresh_token"],"fake")
        for t in threads:t.join()
