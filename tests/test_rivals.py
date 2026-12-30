"""Offline competitor monitor tests. Every channel, response, and counter here is synthetic."""
import json
from datetime import datetime, timezone
from pathlib import Path
import tempfile
import sys
import unittest
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/".agents/skills/ultimate-channel-agent/scripts"))
from ultimate_channel_agent import app, base, connection, google, rivals, rival_analysis as analysis

NOW=1798300800
ME="UC"+"a"*22
DIRECT="UC"+"b"*22
OTHER="UC"+"c"*22
EMPTY="UC"+"d"*22


class Network:
    def __init__(self):
        self.now=NOW
        self.calls=[]
        self.fail=""
        self.missing=False
        self.growth=0

    def ch(self, cid):
        name={ME:"Your Channel", DIRECT:"آموزش پوکر <Test>", OTHER:"Poker Lab", EMPTY:"Test"}[cid]
        data=dict(subscriberCount=str(200+self.growth),viewCount=str(40000+self.growth*10),
                  videoCount="6",hiddenSubscriberCount=cid==OTHER)
        return dict(id=cid,snippet=dict(title=name),statistics=data,contentDetails={"relatedPlaylists":{"uploads":"UU"+cid[2:]}})

    def request(self, url, q, token):
        self.calls.append((url,q))
        assert url.startswith(google.DATA)
        endpoint=url[len(google.DATA):]
        if endpoint==self.fail: raise google.GoogleError(403,endpoint,"quotaExceeded")
        if endpoint=="search":
            lang=q["relevanceLanguage"]
            cid=DIRECT if lang=="fa" else OTHER
            def hit(channel,video):
                return {"id":{"videoId":video},"snippet":{"channelId":channel,
                        "title":"آموزش پوکر فارسی" if lang=="fa" else "Poker strategy"}}
            return {"items":[hit(cid,cid[2:13])]*2+[hit(ME,"a"*11)]}
        if endpoint=="channels":
            ids=q["id"].split(",") if "id" in q else [DIRECT]
            return {"items":[self.ch(cid) for cid in ids if not (self.missing and cid==DIRECT)]}
        if endpoint=="playlistItems":
            return {"items":[{"contentDetails":{"videoId":q["playlistId"][2]*10+str(i)}} for i in range(8)]}
        assert endpoint=="videos"
        def item(vid):
            i=int(vid[-1])
            cid="UC"+vid[0]*22
            published=datetime.fromtimestamp(NOW-7200-i*60,timezone.utc).isoformat()
            return dict(id=vid,status={"privacyStatus":"private" if i==6 else "public"},
                        snippet=dict(title="کیکر" if cid==ME else
                                     ["Pot Odds <img>","Position","How to bluff","Range","Tilt","Pot odds","secret","bad"][i],
                                     channelId=cid if i!=7 else EMPTY,publishedAt=published),
                        contentDetails=dict(duration="PT5M"),
                        statistics={"viewCount":str((1200 if i==0 else 100)+self.growth)})
        return {"items":[item(vid) for vid in q["id"].split(",")]}


class Competitors(unittest.TestCase):
    def setUp(self):
        temp=tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.enterContext(patch.object(base,"HOME",Path(temp.name).resolve()))
        self.p=base.set_profile("lab",dict(name="Poker Test",channel_id=ME,brand="private notes"),True)
        self.reader=google.request
        self.net=Network()
        self.enterContext(patch.object(rivals.time,"time",side_effect=lambda:self.net.now))
        self.session=self.enterContext(patch.object(connection,"session",side_effect=lambda p:("fake",self.net.ch(ME))))
        self.enterContext(patch.object(google,"request",self.net.request))
        self.enterContext(patch.object(connection,"status",return_value=dict(connected=True)))

    def run_action(self,action,**kw):
        return app.run("lab",action,kw)

    def start(self):
        return self.run_action("rival_start",fa="آموزش پوکر",en="Poker strategy",
                               online=True,minutes=1440,weekly=True)

    def test_explicit_and_local_only(self):
        for action in rivals.ONLINE:
            with self.assertRaises(ValueError):self.run_action(action)
        self.run_action("rivals")
        self.session.assert_not_called()
        self.assertFalse(rivals.path(self.p).exists())
        self.start()
        self.assertNotIn("private notes",str(self.net.calls))
        self.assertNotIn("fake",rivals.path(self.p).read_text(encoding="utf-8"))
        self.assertEqual(set(url.split("/")[-1] for url,_ in self.net.calls),
                         {"channels","videos","search","playlistItems"})
        self.assertTrue(all(x.endswith(".readonly") for x in google.SCOPES.split()))

    def test_discovery_and_filtering(self):
        result=self.start()
        self.assertEqual(result["total"],2)
        self.assertEqual([x.get("kind") for x in result["channels"]],[None,"direct","indirect"])
        self.assertIsNone(result["channels"][2]["subs"])
        self.assertEqual(len(result["videos"]),12)
        self.assertEqual(result["signals"],2)
        self.assertEqual(result["early"],12)
        self.assertEqual(result["verified"],0)
        self.assertEqual(result["ownTitles"],6)
        self.assertEqual(result["ideas"][0]["topic"],"پات آدز")
        self.assertEqual(result["ideas"][0]["channels"],2)
        self.assertNotIn("secret",json.dumps(result))
        self.assertNotIn("bad",str(result["videos"]))
        self.assertEqual(rivals.state(self.p)["candidates"][0]["hits"],1)

    def test_no_false_growth_or_duplicate_points(self):
        self.start()
        r=self.run_action("rival_scan",online=True)
        self.assertEqual(r["channels"][1]["observations"],1)
        self.assertIsNone(r["channels"][1]["day"])
        self.net.now+=3600
        self.net.growth=10
        r=self.run_action("rival_scan",online=True)
        self.assertIsNone(r["channels"][1]["day"])
        self.assertEqual(r["videos"][0]["recent"],10)
        self.net.now=NOW+86400
        self.net.growth=25
        r=self.run_action("rival_scan",online=True)
        self.assertEqual(r["channels"][1]["day"]["perDay"],250)
        self.assertEqual(r["channels"][0]["day"]["subs"],25)
        self.assertIsNone(r["channels"][2]["day"]["subs"])
        self.assertIsNone(r["channels"][0]["week"])
        self.net.now=NOW+7*86400
        r=self.run_action("rival_scan",online=True)
        self.assertEqual(r["channels"][0]["week"]["views"],250)
        self.assertIsNone(r["channels"][0]["day"])
        self.assertFalse(r["early"])

    def test_verified_formats_do_not_mix(self):
        r=self.start()
        for v in r["videos"][:5]:
            r=self.run_action("rival_format",peer=DIRECT,video=v["id"],format="short")
        self.assertEqual(r["verified"],1)
        r=self.run_action("rival_format",peer=DIRECT,video=r["videos"][0]["id"],format="long")
        self.assertEqual(r["verified"],0)
        self.assertIsNone(r["videos"][0]["multiple"])
        with self.assertRaises(ValueError):
            self.run_action("rival_format",peer=OTHER,video=r["videos"][0]["id"],format="short")

    def test_scope_and_manual_controls(self):
        self.run_action("rival_add",online=True,peer="https://youtube.com/@test",kind="indirect")
        self.assertEqual(self.net.calls[0][1]["forHandle"],"@test")
        r=self.run_action("rival_follow",peer=DIRECT,kind="direct")
        self.assertEqual(r["channels"][0]["kind"],"direct")
        for value in (ME,"https://other.invalid/@a","foo","@../xyz"):
            with self.assertRaises(ValueError):self.run_action("rival_add",online=True,peer=value)
        self.run_action("rival_remove",peer=DIRECT)
        self.assertEqual(self.start()["total"],1)
        self.assertEqual(self.run_action("rival_follow",peer=DIRECT)["total"],2)
        s=rivals.state(self.p)
        s["channel_id"]=OTHER
        rivals.save(self.p,s)
        with self.assertRaises(ValueError):self.run_action("rivals")

    def test_failure_is_atomic_and_retry_bounded(self):
        self.start()
        old=rivals.path(self.p).read_bytes()
        self.net.fail="videos"
        with self.assertRaises(google.GoogleError):self.run_action("rival_scan",online=True)
        self.assertEqual(old,rivals.path(self.p).read_bytes())
        self.net.now+=86400
        rivals.tick()
        state=rivals.state(self.p)
        self.assertEqual(state["error"],"refresh")
        self.assertEqual(state["scanned"],NOW)
        self.assertEqual(state["next"],self.net.now+86400)
        n=len(self.net.calls)
        rivals.tick()
        self.assertEqual(len(self.net.calls),n)

    def test_schedule_weekly_no_auto_refollow(self):
        self.start()
        self.run_action("rival_remove",peer=DIRECT)
        self.net.calls.clear()
        rivals.tick()
        self.assertEqual(self.net.calls,[])
        self.net.now+=7*86400
        rivals.tick()
        self.assertEqual(sum(u.endswith("/search") for u,_ in self.net.calls),2)
        self.assertNotIn(DIRECT,rivals.state(self.p)["watched"])
        self.run_action("rival_remove",peer=OTHER)
        self.assertEqual(rivals.state(self.p)["interval"],0)

    def test_unavailable_channel_keeps_history_no_signals(self):
        self.start()
        self.net.missing=True
        r=self.run_action("rival_scan",online=True)
        self.assertEqual(r["channels"][1]["error"],"missing")
        self.assertTrue(all(v["cid"]!=DIRECT for v in r["videos"]))
        self.assertEqual(len(rivals.state(self.p)["watched"][DIRECT]["items"]),6)

    def test_gap_exclusion_and_generic_channels(self):
        row=dict(title="Pot odds in poker",signal=True,format="unknown",published=NOW,
                 multiple=3,id="x",cid=DIRECT)
        self.assertEqual(analysis.opportunities([row],["آموزش پات آدز"],True,"fa",[]),[])
        rows=[dict(row,id=str(i),title="Window light "+str(i)) for i in range(2)]
        ideas=analysis.opportunities(rows,[],False,"en",[])
        self.assertEqual(ideas[0]["topic"],"window light")
        self.assertEqual(ideas[0]["confirmed"],0)

    def test_age_buckets_and_minimum_baseline(self):
        self.start()
        w=rivals.state(self.p)["watched"][DIRECT]
        for x in w["items"][3:]:
            x["published"]-=86400
        self.assertFalse(analysis.analyze(w,{},NOW)[0]["signal"])
        w=rivals.state(self.p)["watched"][DIRECT]
        for x in w["items"][1:]:
            x["samples"][0][1]=0
        self.assertFalse(analysis.analyze(w,{},NOW)[0]["signal"])
        self.assertEqual(rivals.observe([[NOW-31*86400,1]],[NOW,2]),[[NOW,2]])

    def test_title_only_data_never_treated_as_telemetry(self):
        self.run_action("rival_add",online=True,peer=DIRECT)
        refs=[dict(channel_id=DIRECT,video_id="t"*11,title="Poker Tournament",published="2026-12-10")]
        r=self.run_action("rival_sources",text=json.dumps(refs))
        self.assertEqual(r["references"],1)
        self.assertTrue(r["ideas"][0]["source"]["reference"])
        self.assertEqual([r[k] for k in ("signals","early","verified","earlySignals")],[0]*4)
        self.assertFalse(r["videos"])
        self.assertIsNone(r["scanned"])
        refs[0]["channel_id"]=OTHER
        with self.assertRaises(ValueError):
            self.run_action("rival_sources",text=json.dumps(refs))
        self.assertEqual(self.run_action("rivals")["references"],1)
        self.assertEqual(self.run_action("rival_scan",online=True)["references"],0)
        self.run_action("rival_remove",peer=DIRECT)
        self.assertFalse(rivals.state(self.p)["references"])

    def test_opt_in_schedule_and_disconnect(self):
        self.start()
        self.run_action("rival_schedule",minutes=0)
        self.assertIsNone(rivals.state(self.p)["next"])
        with self.assertRaises(ValueError):self.run_action("rival_schedule",minutes=60)
        with self.assertRaises(ValueError):self.run_action("rival_schedule",minutes=2,online=True)
        self.run_action("rival_schedule",minutes=60,online=True)
        self.assertEqual(rivals.state(self.p)["next"],NOW+3600)
        connection.disconnect(self.p)
        self.assertFalse(rivals.state(self.p)["interval"])

    def test_no_mix_older_and_younger_and_no_self_baseline(self):
        self.start()
        w=rivals.state(self.p)["watched"][DIRECT]
        for x in w["items"][1:]:
            x["samples"].extend(x["samples"]*3)
        rows=analysis.analyze(w,{},NOW)
        self.assertEqual(rows[0]["n"],5)
        self.assertTrue(rows[0]["signal"])
        self.assertFalse(analysis.analyze(w,{},NOW+3*86400)[0]["early"])
        for x in w["items"][2:]:
            x["duration"]=65
        self.assertFalse(analysis.analyze(w,{},NOW)[0]["signal"])

    def test_scheduled_refresh_does_not_repeat_failed_weekly_search(self):
        self.start()
        self.net.now+=7*86400
        self.net.fail="search"
        rivals.tick()
        s=rivals.state(self.p)
        self.assertEqual(s["scanned"],self.net.now)
        self.assertEqual(s["searched"],NOW)
        self.assertEqual(s["error"],"refresh")
        self.assertEqual(s["next"],self.net.now+86400)
        n=len(self.net.calls)
        rivals.tick()
        self.assertEqual(n,len(self.net.calls))

    def test_search_is_a_get_through_allowlist(self):
        from unittest.mock import MagicMock
        opener=MagicMock()
        opener.open.return_value.__enter__.return_value.read.return_value=b'{"items":[]}'
        with patch.object(google,"build_opener",return_value=opener):
            self.reader(google.DATA+"search",dict(q="public",type="video"),"example")
        req=opener.open.call_args[0][0]
        self.assertEqual(req.get_method(),"GET")
        self.assertNotIn("example",req.full_url)
        self.assertIsNone(req.data)
