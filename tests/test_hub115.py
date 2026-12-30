"""Local-only data center regression tests. No network or user files."""
from datetime import datetime,timezone
import base64
import unittest
from unittest.mock import patch
import test_discovery16 as fixture
from ultimate_channel_agent import base,decisions,evidence,google,hub,intelligence,performance,rivals,thumbnails,vision


def comment(text):
    return dict(snippet=dict(topLevelComment=dict(snippet=dict(textDisplay=text,authorDisplayName="NEVER SAVE"))))


class DataCenter(unittest.TestCase):
    reader=fixture.Search16.reader
    call=fixture.Search16.call
    start=fixture.Search16.start

    def setUp(self):
        fixture.Search16.setUp(self)
        self.start()
        self.enterContext(patch("ultimate_channel_agent.comment_access.status",return_value="local"))
        self.calls.clear()
        self.cid=self.p["channel_id"]
        self.initial=self.call("hub",images=False)
        self.refs={x["id"]:x for x in self.initial["archive"]}
        self.params=dict(channel_id=self.cid,images=False,key=self.initial["plan"]["key"],online=True)
        self.mine=dict(id=self.cid,contentDetails=dict(relatedPlaylists=dict(uploads="UU")))
        self.enterContext(patch.object(rivals,"get_reader",return_value=(self.public,self.mine)))
        self.enterContext(patch.object(thumbnails,"download",side_effect=AssertionError))

    def public(self,endpoint,**args):
        self.calls.append((endpoint,args))
        if endpoint=="videos":
            ids=args["id"].split(",")
            self.assertLessEqual(len(ids),50)
            return [dict(id=k,snippet=dict(channelId=self.refs[k]["cid"],title="Top pair #پوکر",
                description="آموزش بلوف #poker",publishedAt=datetime.fromtimestamp(self.clock-21600,timezone.utc).isoformat()),
                status=dict(privacyStatus="public"),statistics=dict(viewCount="120",likeCount="0"),
                contentDetails=dict(duration="PT4M11S")) for k in ids]
        if endpoint=="playlistItems":
            return [dict(contentDetails=dict(videoId=k)) for k,v in self.refs.items() if v["own"]]
        self.assertEqual(endpoint,"commentThreads")
        self.assertEqual(args["textFormat"],"plainText")
        return [comment(x) for x in ["چرا بلوف؟","چرا بلوف؟","Please make a lesson about bluffing","https://bad.test"]]

    def test_preview_stale_and_offline(self):
        self.assertFalse(self.calls)
        self.assertFalse(evidence.location(self.p).exists())
        for data in (dict(online=False),dict(key="old"),dict(channel_id="foreign"),dict(limit=500),dict(limit=True)):
            with self.assertRaises(ValueError):self.call("hub_sync",**{**self.params,**data})
        self.assertFalse(self.calls)
        with self.assertRaises(ValueError):self.call("hub",online=True)

    def test_realistic_refresh_increments_and_manual_precedence(self):
        video=next(x for x,v in self.refs.items() if not v["own"])
        self.call("decision_update",op="note",video=video,format="short",transcript="فصل اول",expected=0,channel_id=self.cid)
        radar=rivals.path(self.p).read_bytes()
        out=self.call("hub_sync",**self.params)
        self.assertEqual(out["last"]["requests"],self.initial["plan"]["units"])
        self.assertEqual(out["last"]["received"],len(self.refs))
        self.assertEqual(out["last"]["comments"],2*min(len(self.refs),5))
        self.assertTrue(out["needs"]["topics"])
        self.assertFalse(out["plan"]["metadata"])
        self.assertFalse(set(out["plan"]["threads"]) & set(self.initial["plan"]["threads"]))
        self.assertEqual(self.call("decision_input",video=video)["fields"]["format"],"short")
        self.assertEqual(next(x for x in out["archive"] if x["id"]==video)["format"],"short")
        self.assertEqual(evidence.book(self.p)["items"][video]["likes"],0)
        self.assertNotIn("NEVER SAVE",str(evidence.book(self.p)))
        self.assertEqual(radar,rivals.path(self.p).read_bytes())
        self.assertTrue(self.call("hub",refresh=True)["plan"]["metadata"])
        with self.assertRaises(ValueError):self.call("hub_sync",**self.params)

    def test_disabled_comments_with_empty_page_and_partial_read(self):
        def blocked(endpoint,**args):
            if endpoint=="commentThreads":raise google.GoogleError(403,"comments","commentsDisabled")
            return self.public(endpoint,**args)
        with patch.object(rivals,"get_reader",return_value=(blocked,self.mine)):
            out=self.call("hub_sync",**self.params)
        self.assertEqual(out["last"]["failed"],len(self.initial["plan"]["threads"]))
        self.assertEqual(out["quality"]["comments"],0)
        self.assertFalse(set(self.initial["plan"]["threads"]) & set(out["plan"]["threads"]))
        self.assertEqual(out["quality"]["metadata"],len(self.refs))

    def test_new_covers_are_inspected_and_reused(self):
        preview=self.call("hub",images=True,limit=0)
        raw=b"\xff\xd8\xff"+b"x"*20+b"\xff\xd9"
        def inspect(p,ids,model):
            return {k:dict(faces=1,clutter=1,contrast=55,words=0,languages=[]) for k in ids}
        with patch.object(thumbnails,"download",return_value=raw),patch.object(vision,"engine",return_value="system"),patch.object(vision,"analyze",side_effect=inspect):
            out=self.call("hub_sync",**dict(self.params,key=preview["plan"]["key"],images=True,limit=0))
        self.assertEqual(out["quality"]["visual"],len(self.refs))
        self.assertFalse(out["plan"]["images"])
        self.assertEqual(out["plan"]["units"],0)

    def test_long_form_batches_are_bounded(self):
        refs={str(i):dict(id=str(i),own=i%2==0,cid=self.cid,image=False) for i in range(120)}
        plan=hub.make_plan(self.p,dict(limit=10),refs,evidence.book(self.p),self.clock)
        self.assertEqual(plan["batches"],3)
        self.assertEqual(plan["units"],14)
        self.assertEqual(sum(refs[k]["own"] for k in plan["threads"]),5)

    def test_quota_stops_no_search(self):
        def fail(*a,**kw):raise google.GoogleError(403,"limit","quotaExceeded")
        with patch.object(rivals,"get_reader",return_value=(fail,self.mine)):
            out=self.call("hub_sync",**self.params)
        self.assertTrue(out["last"]["quota"])
        self.assertEqual(out["last"]["requests"],2)
        self.assertEqual(out["quality"]["metadata"],0)

    def test_reject_foreign_private_upcoming(self):
        obj=self.public("videos",id=next(iter(self.refs)))[0]
        self.assertIsNone(evidence.parse(obj,"invalid",self.clock))
        cid=obj["snippet"]["channelId"]
        obj["status"]["privacyStatus"]="private"
        self.assertIsNone(evidence.parse(obj,cid,self.clock))
        obj["status"]["privacyStatus"]="public"
        obj["snippet"]["liveBroadcastContent"]="upcoming"
        self.assertIsNone(evidence.parse(obj,cid,self.clock))
        obj["snippet"]["liveBroadcastContent"]="none"
        info=evidence.parse(obj,cid,self.clock)
        self.assertEqual(info["duration"],251)
        self.assertEqual(info["hashtags"],["پوکر","poker"])
        self.assertIsNone(info["commentCount"])

    def test_tracking_opt_in_and_slot(self):
        evidence.tick()
        self.assertFalse(self.calls)
        with self.assertRaises(ValueError):self.call("hub_tracking",**dict(self.params,online=False),enabled=True)
        self.call("hub_tracking",**self.params,enabled=True)
        evidence.tick()
        count=len(self.calls)
        self.assertEqual(count,2)
        self.assertTrue(evidence.book(self.p)["launch"])
        self.assertTrue(all(x["6"]["approximate"] for x in evidence.book(self.p)["launch"].values()))
        evidence.tick()
        self.assertEqual(count,len(self.calls))
        out=self.call("hub",images=False)
        self.call("hub_tracking",**dict(self.params,key=out["plan"]["key"],online=False),enabled=False)
        self.clock+=86400
        evidence.tick()
        self.assertEqual(count,len(self.calls))

    def test_visual_cache_and_channel_isolation(self):
        vid=next(iter(self.refs))
        thumbnails.put(self.p,vid,b"\xff\xd8\xff"+b"x"*20+b"\xff\xd9")
        with patch.object(vision,"engine",return_value="system"),patch.object(vision,"analyze",return_value={
                vid:dict(faces=0,clutter=10,contrast=10,words=None,languages=[])}) as spy:
            for i in range(2):
                out=self.call("hub",images=False)
                self.call("hub_inspect",**dict(self.params,key=out["plan"]["key"],online=False))
            self.assertEqual(spy.call_count,1)
        with self.assertRaises(ValueError):evidence.book(dict(self.p,channel_id="bad"))
        self.assertFalse(self.calls)


class Signals(unittest.TestCase):
    def test_pace_real_intervals(self):
        now=1000000
        self.assertFalse(intelligence.pace([[now,200]],now))
        self.assertFalse(intelligence.pace([[now,100],[now-3600,110]],now))
        self.assertFalse(intelligence.pace([[now-100,10],[now,110]],now))
        a=intelligence.pace([[now-10800,30],[now-3600,50],[now,100]],now)
        self.assertEqual((a["speed"],a["change"]),(1200,960))

    def test_independent_channels_and_directions(self):
        now=1000000
        peers=[dict(id=str(n),cid=str(n),topics=["x"],title="test",channel="N",at=now,
               published=now-30000,views=200) for n in range(2)]
        def status(mid):
            items={v["id"]:dict(samples=[[now-7200,10],[now-3600,mid]]) for v in peers}
            return intelligence.trends(peers,items,{},now,{"x":("example",)})[0]["state"]
        self.assertEqual(status(40),"emerging")
        self.assertEqual(status(190),"fading")
        peers[1]["cid"]="0"
        self.assertEqual(status(40),"thin")

    def test_vision_unknown_not_zero(self):
        z=vision.features(base64.b64encode(bytes([255,0,0])*96*54),None,{})
        self.assertIsNone(z["words"])
        self.assertIsNone(z["faces"])
        self.assertEqual(z["palette"][0]["hex"],"#ff0000")
        self.assertEqual(z["contrast"],0)
        self.assertIsNone(z["review"])
        persian=vision.features(base64.b64encode(bytes([255,0,0])*96*54),0,{"fa-IR":"یک دو سه چهار پنج شش هفت هشت"})
        self.assertEqual(persian["words"],8)
        self.assertEqual(persian["review"],["contrast","length"])

    def test_slots_missing_and_approximate(self):
        slots={}
        for h in (1,6,24,48,168,336,672):
            performance.observe(slots,"a"*11,0,h*3600+5,0,"hub")
        self.assertEqual(len(slots["a"*11]),7)
        data=hub.checkpoints([dict(id="ab",own=True,format="short",title="x")],{},
                             dict(items={"ab":dict(published=100)},launch={}),100+7*3600)
        self.assertEqual([x["state"] for x in data[0]["cells"][:3]],["missing","missing","pending"])
