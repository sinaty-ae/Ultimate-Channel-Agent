"""Offline regression and interface tests. No account or running server required."""
import csv
import json
from pathlib import Path
import sys
import tempfile
import threading
import unittest
from unittest.mock import patch
from urllib.request import build_opener, ProxyHandler, Request
from urllib.error import HTTPError

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/".agents/skills/ultimate-channel-agent/scripts"))
from ultimate_channel_agent import app,base,metrics,media,editor,google,server

SRT="\n\n".join(f"{i+1}\n00:00:{i*6:02d},000 --> 00:00:{i*6+5:02d},000\n{t}" for i,t in enumerate(
 ["اگه نور کم باشه چی کار می‌کنی؟","رو به پنجره بایست.","بیا با هم آزمایش کنیم.","سایه را ببین.","کادر دوربین عوض شد.","همین کافیه."]))
DATES=("2026-11-02","2026-11-08")
CSV="Video title,Views,Impressions,Impressions click-through rate (%),Subscribers gained,Watch time (hours),format\nOne,1000,2000,3,12,10,long\nTwo,2000,8000,6,4,50,long"
CID="UC"+"a"*22

class Offline(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        home=patch.object(base,"HOME",Path(tmp.name).resolve())
        home.start()
        self.addCleanup(home.stop)
        self.p=base.set_profile("alpha",dict(zone="UTC",name="نمونه",channel_id=CID,topics=["نور صبح","نور عصر","دوربین دستی"]),True)
    def test_persian(self):
        self.assertEqual(base.norm("پُوكَر ۳۵۱"),"پوکر 351")
        self.assertEqual(base.number("۴٫۵٪"),4.5)
        self.assertEqual(base.number("۳٬۲۰۰"),3200)
        self.assertEqual(base.words("می‌تونی؟"),["میتونی"])
    def test_opening(self):
        a,b=editor.hook("سلام به استودیو خوش اومدین"),editor.hook("اگه دو تا آس داری و حریفت آل‌این کرد، کِی باید فولد کنی؟")
        self.assertGreater(b["score"],a["score"])
        self.assertGreater(b["words"],10)
        self.assertEqual(editor.hook("Why should you choose a new lens?")["parts"]["question"],20)
    def test_package(self):
        self.assertTrue(editor.package("حریفت چی داره؟","حريفت چي داره؟","fa")["repeated"])
        self.assertFalse(editor.package("Rivers at dawn","Watch the mist","en")["repeated"])
    def test_profile(self):
        with self.assertRaises(ValueError): base.profile_dir("../beta")
        with self.assertRaises(ValueError): base.set_profile("alpha",dict(channel_id="UC"+"b"*22))
        with self.assertRaises(ValueError): base.set_profile("alpha",{},True)
    def test_isolation(self):
        base.set_profile("beta",{},True)
        editor.remember(self.p,"پایان درس")
        self.assertEqual(editor.known(base.get_profile("beta")),[])
        self.assertTrue(editor.similar("پايان درس",editor.known(self.p)))
    def test_csv(self):
        s=metrics.summary(metrics.videos(CSV))
        self.assertEqual((s["ctr"],s["views"],s["gained"],s["per1k"],s["hours"]),(5.4,3000,16,5.33,60))
        self.assertIsNone(s["net"])
    def test_locales(self):
        i=metrics.videos("\ufeffمحتوا;عنوان ویدیو;بازدید;مشترکین;نرخ کلیک;نوع\nمجموع;;۵;۰;;\nabc;شروع;۳٬۵۰۰;-۳;۳٫۵٪;شورت")[0]
        self.assertEqual((i["views"],i["net"],i["format"],i["ctr"]),(3500,-3,"short",3.5))
        self.assertIsNone(i["per1k"])
        self.assertEqual(metrics.videos("title;views;ctr\nTest;0;2,5")[0]["ctr"],2.5)
    def test_missing(self):
        v=metrics.videos("title,views,gained\nA,0,0\nB,4,")
        s=metrics.summary(v)
        self.assertIsNone(s["per1k"]); self.assertIsNone(s["ctr"]);self.assertIsNone(s["gained"])
        self.assertEqual(v[0]["format"],"unknown")
    def test_invalid_csv(self):
        for text in ["title,views\na,NaN","title,views\nb,-3","title,views\nX,1\nX,3","title,views,ctr\na,1,112","title,views\nx,1,0","title,c\nA,2",""]:
            with self.subTest(text=text),self.assertRaises(ValueError): metrics.videos(text)
    def test_channel(self):
        with self.assertRaises(ValueError): metrics.videos("title,views,channel_id\nA,2,other",channel_id=CID)
    def test_snapshot(self):
        metrics.archive(self.p,metrics.videos(CSV),*DATES)
        with self.assertRaises(ValueError): metrics.archive(self.p,[],*DATES)
        self.assertIsNone(metrics.snapshot(self.p)["groups"]["all"]["previous"])
        metrics.archive(self.p,metrics.videos(CSV),"2026-11-09","2026-11-15")
        self.assertEqual(metrics.snapshot(self.p)["groups"]["long"]["previous"]["ctr"],5.4)
        metrics.archive(self.p,metrics.videos(CSV),"2026-11-16","2026-11-22","api")
        self.assertIsNone(metrics.snapshot(self.p)["groups"]["all"]["previous"])
    def test_weekly(self):
        app.seed()
        data=app.run("demo","dashboard")
        self.assertEqual(set(data["report"]["groups"]),{"all","long","short"})
        self.assertGreater(data["report"]["groups"]["long"]["stats"]["hours"],0)
        result=app.run("demo","export",{"lang":"en"})
        self.assertTrue(Path(result["path"]).is_file())
        self.assertIn("Synthetic",result["report"])
    def test_timing(self):
        app.seed()
        g=app.run("demo","dashboard")["report"]["groups"]
        self.assertEqual(g["long"]["timing"][0]["hour"],19)
        self.assertFalse(g["all"]["timing"])
        self.assertFalse(metrics.timing(g["long"]["items"][:5],self.p))
    def test_peer(self):
        vs=metrics.outliers("channel,title,views,format\na,Y,11,long\na,Z,10,long\na,P,12,long\na,K,100,long\na,B,1000,short\nb,K,200,long")
        self.assertEqual(len(vs["skipped"]),2)
        self.assertEqual(vs["outliers"][0]["multiple"],8.7)
    def test_plan(self):
        editor.remember(self.p,"نور صبح")
        r=editor.plan(self.p,"",DATES[0],4)
        self.assertEqual(r["remaining"],0)
        self.assertEqual(r["skipped"][0]["topic"],"نور صبح")
        self.assertNotEqual(editor.daily(self.p,DATES[0])["topic"],"نور صبح")
    def test_template(self):
        self.assertEqual(len(editor.EN),21);self.assertEqual(len(editor.FA),21)
        d=editor.draft(self.p,dict(topic="عکاسی",notes="یک چراغ\nیک میز"))
        self.assertEqual(len(d["hooks"]),5);self.assertEqual(len(d["script"]),4)
        self.assertFalse(d["needs_facts"])
        self.assertEqual(editor.comments(self.p,"درست بود\nچرا؟\nhttps://invalid")[1]["category"],"question")
    def test_srt(self):
        result=media.analyze(SRT,"fa")
        self.assertTrue(result["chapter_ready"])
        self.assertEqual(result["chapters"][0][:5],"00:00")
        self.assertTrue(20<=result["clips"][0]["to"]-result["clips"][0]["from"]<=55)
        self.assertEqual(len(media.cues("WEBVTT\n\n"+SRT.replace(",","."))),6)
    def test_bad_subtitles(self):
        with self.assertRaises(ValueError): media.cues("00:05 --> 00:04\nx")
        with self.assertRaises(ValueError): media.cues("empty")
    def test_retention(self):
        r=media.retention("seconds,retention\n0,100\n15,85\n45,65\n50,105",50,SRT)
        self.assertEqual(r["at30"],75)
        self.assertEqual(r["drops"][0]["pp"],-20)
        self.assertTrue(r["drops"][0]["text"])
        self.assertEqual(r["spikes"][0]["pp"],40)
    def test_units(self):
        r=media.retention("elapsedVideoTimeRatio,audienceWatchRatio\n0,1\n0.5,0.61\n1,0.3",60)
        self.assertEqual(r["at30"],61)
        self.assertEqual(media.retention("percent,retention\n0%,99\n50%,76",60)["at30"],76)
        with self.assertRaises(ValueError): media.retention("percent,retention\n0,99\n50,76")
        with self.assertRaises(ValueError): media.retention("seconds,retention\n7,96\n4,90")
    def test_api_contract(self):
        def fake(url,params,token):
            self.assertEqual(token,"test")
            if url.endswith("/channels"): return {"items":[{"id":CID}]}
            if url==google.ANALYTICS:
                self.assertEqual(params["startDate"],DATES[0])
                return {"columnHeaders":[{"name":k} for k in ("video","creatorContentType","views","subscribersGained","subscribersLost","estimatedMinutesWatched","averageViewPercentage")],
                        "rows":[["v","SHORTS",99,4,1,120,105]]}
            self.assertTrue(url.endswith("/videos"))
            return {"items":[{"id":"v","snippet":{"title":"First","publishedAt":"2026-10-12T10:00:00Z"}}]}
        google.sync(self.p,None,*DATES,transport=fake,auth=lambda _: "test")
        v=metrics.snapshot(self.p)["groups"]["short"]["items"][0]
        self.assertEqual((v["hours"],v["net"],v["avg_pct"],v["title"]),(2,3,105,"First"))
        self.assertIsNone(v["ctr"])
        self.assertTrue(all(s.endswith(".readonly") for s in google.SCOPES.split()))
    def test_mismatch(self):
        with self.assertRaises(ValueError):
            google.sync(self.p,None,*DATES,auth=lambda _: "test",transport=lambda *args:{"items":[{"id":"other"}]})
        self.assertEqual(metrics.history(self.p),[])
    def test_studio_reports(self):
        app.seed()
        report=app.run("demo","export")
        name=Path(report["path"]).name
        self.assertIn(name,app.run("demo","dashboard")["reports"])
        self.assertEqual(app.run("demo","read_report",dict(name=name)),report["report"])
        with self.assertRaises(ValueError): app.run("alpha","read_report",dict(name=name))
        self.assertEqual(app.run("demo","audit")["sample_size"],10)
    def test_daily_signal(self):
        src="channel,title,views,format\na,نور صبح جمعه,250,long\na,One,20,long\na,Two,40,long\na,Three,52,long"
        d=app.run("alpha","daily",dict(text=src,start=DATES[0]))
        self.assertEqual(d["topic"],"نور صبح")
        self.assertEqual(d["evidence"][2],"multiple")
    def test_desktop_callback(self):
        from urllib.parse import parse_qs,urlsplit,urlencode
        path=base.HOME/"test-client.json"
        base.save(path,{"installed":{"client_id":"test.apps.googleusercontent.com"}})
        threads=[]
        def local_browser(url):
            params=parse_qs(urlsplit(url).query)
            self.assertEqual(params["scope"],[google.SCOPES])
            self.assertEqual(params["code_challenge_method"],["S256"])
            def callback():
                addr=params["redirect_uri"][0]+"?"+urlencode({"state":params["state"][0],"code":"test-only"})
                with build_opener(ProxyHandler({})).open(addr,timeout=4) as r:r.read()
            t=threading.Thread(target=callback)
            threads.append(t)
            t.start()
            return True
        with patch.object(google.webbrowser,"open",local_browser),patch.object(google,"request",return_value={"access_token":"sample","scope":google.SCOPES}) as stub:
            self.assertEqual(google.authorize(path),"sample")
            self.assertEqual(stub.call_args.args[0],google.TOKEN)
        for t in threads:t.join()
    def test_peer_import(self):
        def fake(url,params,token):
            if params.get("mine"):return {"items":[{"id":CID}]}
            if url.endswith("/channels"):return {"items":[{"id":CID,"snippet":{"title":"Trial"},"contentDetails":{"relatedPlaylists":{"uploads":"ABC"}}}]}
            if url.endswith("/playlistItems"):return {"items":[{"contentDetails":{"videoId":"video"}}]}
            return {"items":[{"id":"video","status":{"privacyStatus":"public"},"snippet":{"title":"Testing","publishedAt":"2026-04-04T00:00:00Z"},"statistics":{"viewCount":"251"},"contentDetails":{"duration":"PT4M"}}]}
        result=google.sync(self.p,None,*DATES,peer="@example",auth=lambda _:"test",transport=fake)
        self.assertEqual(base.read(Path(result["path"]))[0]["views"],"251")
    def test_retention_import(self):
        def fake(url,params,token):
            if params.get("mine"):return {"items":[{"id":CID}]}
            return {"columnHeaders":[{"name":"elapsedVideoTimeRatio"},{"name":"audienceWatchRatio"}],"rows":[[0.01,1],[0.5,0.82],[1,0.66]]}
        res=google.sync(self.p,None,*DATES,retention_id="example_123",auth=lambda _:"test",transport=fake)
        self.assertEqual(media.retention(Path(res["path"]).read_text(),60)["at30"],82)
    def test_comments_import(self):
        def fake(url,params,token):
            if params.get("mine"):return {"items":[{"id":CID}]}
            return {"items":[{"snippet":{"topLevelComment":{"snippet":{"textDisplay":"why\nthis?"}}}}]}
        result=google.sync(self.p,None,*DATES,comments_id="example_123",auth=lambda _:"test",transport=fake)
        self.assertEqual(Path(result["path"]).read_text(),"why this?")
    def test_local_http(self):
        with server.build() as srv:
            t=threading.Thread(target=srv.serve_forever,daemon=True);t.start()
            try:
                url="http://"+srv.local
                conn=build_opener(ProxyHandler({}))
                with conn.open(url,timeout=3) as r: self.assertIn(srv.nonce,r.read().decode())
                req=Request(url+"/api",data=b'{"slug":"alpha","action":"list"}',headers={"Content-Type":"application/json","Origin":url})
                with self.assertRaises(HTTPError):conn.open(req,timeout=3)
                req.add_header("X-Local",srv.nonce)
                with conn.open(req,timeout=3) as r: self.assertEqual(json.load(r)[0]["slug"],"alpha")
            finally:srv.shutdown();t.join()

if __name__=="__main__":unittest.main()
