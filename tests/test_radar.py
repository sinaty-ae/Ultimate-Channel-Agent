"""Local deterministic evidence for the 1.4 monitor. Never calls Google."""
import unittest
from unittest.mock import patch
from pathlib import Path
import tempfile
from test_rivals import ME, DIRECT, OTHER, NOW, Network
from ultimate_channel_agent import app, base, google, connection, rivals, radar

DAY = 86400


def fixture(p, now):
    s=rivals.state(p)
    s.update(scanned=now, queries={"fa":"آموزش پوکر","en":"poker strategy"},
             uploads={"z"*11:"آموزش پوکر برای مبتدی‌ها"}, reviewed=now)
    for letter, cid in (("b",DIRECT),("c",OTHER)):
        items=[]
        for i, days in enumerate((.1,1,3,7,10,20,35,65)):
            subject = ("بلوف" if letter=="b" else "Bluffing") if i<3 or i==4 and letter=="b" else "پوزیشن"
            title = "آموزش پوکر "+subject if letter=="b" else subject+" Poker lesson"
            vid=letter*10+str(i)
            samples=[[now-7200,10],[now-3600,40],[now,150]] if i==0 else [[now,150]]
            items.append(dict(id=vid,title=title,teaching=True,live=False,views=150,
                              duration=240,published=now-int(days*DAY),samples=samples))
        s["watched"][cid]=dict(id=cid,kind="direct" if letter=="b" else "indirect",name="Poker "+letter,
            at=now,items=items,videos=len(items),history=[[now,1200,120]],views=1200,subs=120)
    return s


def candidate(s,now,cid,name="آموزش پوکر",prefix="d"):
    s["candidates"].append(dict(id=cid,name=name,kind="direct",hits=2,query="آموزش پوکر"))
    s.setdefault("reviews",{})[cid]=dict(at=now,name=name,rows=[
        dict(id=prefix*10+str(i),title="آموزش پوکر بلوف "+str(i),views=100,teaching=True,
             published=now-DAY*(i+1)) for i in range(5)])


class Radar(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.enterContext(patch.object(base,"HOME",Path(tmp.name).resolve()))
        self.p=base.set_profile("lab",dict(name="Poker lab",lang="fa",channel_id=ME,brand="private notes",
                                          avoid="betting sites",zone="UTC"),True)
        self.clock=NOW
        self.enterContext(patch.object(rivals.time,"time",side_effect=lambda:self.clock))
        self.enterContext(patch.object(google,"request",side_effect=AssertionError("network not allowed")))
        self.s=fixture(self.p,NOW)
        rivals.save(self.p,self.s)

    def call(self,action="radar",**kw):
        return app.run("lab",action,kw)

    def test_windows_aliases_distinct_sources_gap_readonly(self):
        original=rivals.path(self.p).read_bytes()
        b=self.call()
        self.assertEqual((b["current"],b["videos"],b["covered"]),(6,10,2))
        t=next(t for t in b["topics"] if t["name"]=="بلوف")
        self.assertEqual((t["current"],t["previous"],t["channels"],t["status"]),(6,1,2,"rising"))
        self.assertTrue(t["gap"])
        self.assertEqual(sum(t["series"][:7]),1)
        self.assertEqual(sum(t["series"][7:]),6)
        self.assertEqual(rivals.path(self.p).read_bytes(),original)
        self.s["uploads"]["a"*11]="۷ اشتباه در بلوف"
        rivals.save(self.p,self.s)
        self.assertFalse(next(x for x in self.call(lang="en")["topics"] if x["id"]==t["id"])["gap"])

    def test_status_with_truncation_stale_and_failures(self):
        w=self.s["watched"][DIRECT]
        w["items"]=w["items"][:5]
        rivals.save(self.p,self.s)
        topic=next(t for t in self.call()["topics"] if t["name"]=="بلوف")
        self.assertEqual(topic["status"],"partial")
        self.assertIsNone(topic["delta"])
        self.clock+=36*3600
        self.assertFalse(self.call()["fresh"])
        self.assertEqual(self.call()["alerts"],[])
        self.clock=NOW
        self.s["error"]="refresh"
        rivals.save(self.p,self.s)
        self.assertFalse(self.call()["topics"])

    def test_single_channel_duplicates_formats_and_live(self):
        del self.s["watched"][OTHER]
        items=self.s["watched"][DIRECT]["items"]
        items.append(items[1].copy())
        items[0]["live"]=True
        items[1]["duration"]=40
        items[1]["short_hint"]=True
        rivals.save(self.p,self.s)
        self.assertEqual(self.call()["current"],2)
        self.assertEqual(self.call()["growth"],0)
        self.assertFalse(self.call(format="short")["topics"])
        self.assertEqual(self.call(format="unknown")["current"],1)
        self.s["formats"][items[1]["id"]]="short"
        rivals.save(self.p,self.s)
        self.assertEqual(self.call(format="short")["current"],1)
        with self.assertRaises(ValueError):self.call(days=90)

    def test_spread_one_source_does_not_make_a_trend(self):
        b = self.call(market="fa")
        row = next(t for t in b["topics"] if t["name"]=="بلوف")
        s = row["spread"]
        self.assertEqual((s["verdict"], s["leaderShare"], s["persian"]), ("single",100,3))
        self.assertFalse(s["rows"][0]["without"]["grows"])
        self.assertEqual(s["rows"][0]["without"]["previous"], 0)

    def test_spread_retests_every_source_and_prior_window(self):
        markets = dict(a="fa", b="global", c="global", d="fa")
        def group(now, previous=""):
            return [dict(cid=cid, channel="Same name", covered=True, current=recent,
                         origin="hint" if cid=="c" else "manual")
                    for label, recent in [(now, True),(previous, False)] for cid in label]
        s = radar.topic_spread(group("aabbcc", "ad"), markets, True)
        self.assertEqual((s["verdict"],s["persian"],s["uncertain"]), ("broad",2,2))
        self.assertEqual(len(s["rows"]),4)
        self.assertEqual(s["rows"][-1]["without"]["previous"],1)
        s = radar.topic_spread(group("aaaabc", "aa"), markets, True)
        self.assertEqual(s["verdict"], "sensitive")
        self.assertEqual(s["rows"][0]["without"],dict(previous=0,current=2,channels=2,grows=False))
        self.assertTrue(s["rows"][1]["without"]["grows"])
        s = radar.topic_spread(group("abc","ab"), markets, True)
        self.assertEqual((s["verdict"],s["missing"]), ("watch",1))
        s = radar.topic_spread(group("abcc"), markets, False)
        self.assertEqual((s["verdict"],s["missing"]), ("incomplete",None))
        self.assertTrue(all(c["without"] is None for c in s["rows"]))

    def test_coverage_audit_shortest_complete_window(self):
        w = self.s["watched"][DIRECT]
        w["items"] = w["items"][:6]
        rivals.save(self.p, self.s)
        b = self.call(days=30)
        self.assertEqual((b["sources"], b["covered"], b["coverage"]["shorter"]), (2,1,7))
        self.assertEqual(b["coverage"]["rows"][0]["id"], DIRECT)
        self.assertEqual(sum(r["current"] for r in b["coverage"]["rows"]),b["current"])
        fa = self.call(market="fa",days=14)
        self.assertEqual([r["id"] for r in fa["coverage"]["rows"]], [DIRECT])
        self.assertEqual(fa["coverage"]["shorter"], 7)
        self.assertTrue(self.call(days=7)["coverage"]["rows"][0]["covered"])
        w["at"] -= 1
        rivals.save(self.p,self.s)
        fa = self.call(market="fa",days=14)
        self.assertIsNone(fa["coverage"]["rows"][0]["current"])
        self.assertIsNone(fa["coverage"]["shorter"])

    def test_time_coverage_exact_limit_and_bad_timestamp(self):
        w = dict(items=[dict(id="a",published=NOW-14*DAY)],videos=2)
        self.assertTrue(radar.window_coverage(w,NOW,7)["covered"])
        self.assertFalse(radar.window_coverage(w,NOW,14)["covered"])
        w["videos"]=1
        self.assertTrue(radar.window_coverage(w,NOW,30)["whole"])
        w["items"][0]["published"]=0
        self.assertFalse(radar.window_coverage(w,NOW,7)["covered"])

    def test_speed_floors_and_corrections(self):
        self.assertEqual([x["kind"] for x in self.call()["alerts"]].count("velocity"),2)
        for pts in ([[0,0],[3600,40]],[[0,1],[3600,0],[7200,410]],[[0,0],[40,100],[100,500]],
                    [[0,0],[3600,5],[7200,30]],[[0,0],[3600,40],[50000,5000]]):
            self.assertIsNone(radar.acceleration(dict(samples=pts)))
        self.assertFalse(radar.acceleration(dict(samples=[[0,0],[3600,50],[7200,149]]))["alert"])

    def test_pins_read_state_reversible(self):
        b=self.call()
        t=b["topics"][0]["id"]
        a=b["alerts"][0]["id"]
        self.call("radar_mark",mark="pins",item=t,enabled=True)
        self.assertTrue(self.call(lang="en")["topics"][0]["pinned"])
        self.call("radar_mark",mark="read",item=a,enabled=True)
        self.assertEqual(self.call()["unreviewed"],b["unreviewed"]-1)
        self.call("radar_mark",mark="read",item=a,enabled=False)
        self.assertEqual(self.call()["unreviewed"],b["unreviewed"])
        with self.assertRaises(ValueError):self.call("radar_mark",mark="pins",item="fake",enabled=True)

    def test_candidate_language_overlap_and_blocks(self):
        cid="UC"+"d"*22
        candidate(self.s,NOW,cid)
        candidate(self.s,NOW,"UC"+"f"*22,"testbet","f")
        candidate(self.s,NOW,"UC"+"g"*22,"Other","g")
        self.s["hidden"].append("UC"+"g"*22)
        rivals.save(self.p,self.s)
        pool=self.call(lang="en")["peers"]
        self.assertEqual([x["id"] for x in pool],[cid])
        self.assertEqual(pool[0]["group"],"direct")
        before=rivals.state(self.p)["next"]
        self.call("radar_follow",peer=cid)
        self.assertEqual(rivals.state(self.p)["watched"][cid]["kind"],"direct")
        self.assertEqual(rivals.state(self.p)["next"],before)
        with self.assertRaises(ValueError):self.call("radar_follow",peer=cid)

    def test_learning_general_topics(self):
        rows=[dict(title="Macro photography lesson",cid=c) for c in ("foo","bar")]
        known,hits=radar.vocabulary(False,rows,"en")
        self.assertEqual(known["macro photography"][1],"phrase")
        self.assertTrue(list(hits("Macro Photography tips")))
        self.assertNotIn("macro photography",radar.vocabulary(False,rows[:1],"en")[0])

    def test_search_opt_in_bound_atomic_and_separate(self):
        with self.assertRaises(ValueError):self.call("radar_expand",fa="آموزش پوکر")
        self.s["watched"]={}
        rivals.save(self.p,self.s)
        net=Network()
        def get(endpoint,**q):
            result=net.request(google.DATA+endpoint,q,"stub")["items"]
            if endpoint=="search":
                for x in result:x["id"]["videoId"]=x["id"]["videoId"][:10]+"0"
            return result
        with patch.object(rivals,"get_reader",return_value=(get,net.ch(ME))):
            b=self.call("radar_expand",fa="آموزش پوکر",en="Poker lesson",online=True)
            self.assertEqual(b["expanded"]["checked"],2)
            self.assertEqual({q["order"] for u,q in net.calls if u.endswith("/search")},{"date","viewCount","relevance"})
            self.assertNotIn("private notes",str(net.calls))
            self.assertEqual(len(rivals.state(self.p)["explore"]),2)
            for k in ("watched","candidates","queries","next","interval","scanned"):
                self.assertEqual(rivals.state(self.p)[k],self.s[k])
            before=rivals.path(self.p).read_bytes()
            net.fail="videos"
            with self.assertRaises(google.GoogleError):self.call("radar_expand",fa="پوکر",online=True)
            self.assertEqual(rivals.path(self.p).read_bytes(),before)

    def test_expanded_search_highlight_is_not_activity(self):
        # A creator whose recent uploads are unrelated still has an older public tutorial.
        self.s["watched"]={}
        rivals.save(self.p,self.s)
        net=Network()
        def get(endpoint,**q):
            if endpoint=="search":
                vid={"date":"0","relevance":"1","viewCount":"2"}[q["order"]]
                return [dict(id=dict(videoId="x"*10+vid),snippet=dict(channelId=DIRECT,title="آموزش پوکر"))]
            if endpoint=="playlistItems":
                return []
            if endpoint=="videos":
                return [dict(id=vid,status=dict(privacyStatus="private" if vid[-1]=="0" else "public"),
                             snippet=dict(title="آموزش پوکر بلوف",publishedAt="2024-01-15T12:00:00Z",
                                          channelId=OTHER if vid[-1]=="1" else DIRECT),
                             statistics=dict(viewCount="500")) for vid in q["id"].split(",")]
            return net.request(google.DATA+endpoint,q,"stub")["items"]
        with patch.object(rivals,"get_reader",return_value=(get,net.ch(ME))):
            b=self.call("radar_expand",fa="آموزش پوکر",online=True)
        self.assertEqual(len(b["peers"]),1)
        c=b["peers"][0]
        self.assertEqual((c["group"],c["score"],c["matches"]),("archive",None,0))
        self.assertEqual([x["id"] for x in c["examples"]],["x"*10+"2"])
        self.assertTrue(c["examples"][0]["extra"])
        with self.assertRaises(ValueError):self.call("radar_follow",peer=DIRECT)
        self.clock+=8*DAY
        self.assertFalse(self.call()["peers"])

    def test_partial_channel_without_a_topic_cannot_certify_growth(self):
        items=self.s["watched"][OTHER]["items"]
        items[:]=items[:3]
        # Missing baseline in a third, otherwise eligible channel.
        import copy
        cid="UC"+"h"*22
        third=copy.deepcopy(self.s["watched"][OTHER])
        third.update(id=cid,name="Poker practice")
        for i,v in enumerate(third["items"]):
            v.update(id="h"*10+str(i),title="Poker strategy position")
        self.s["watched"][cid]=third
        self.s["watched"][OTHER]["videos"]=3
        rivals.save(self.p,self.s)
        b=self.call()
        self.assertEqual((b["sources"],b["covered"]),(3,2))
        t=next(x for x in b["topics"] if x["name"]=="بلوف")
        self.assertEqual((t["status"],t["required"]),("partial",None))
        self.assertFalse(any(x["kind"]=="topic" for x in b["alerts"]))
