"""1.11 offline regressions. All Google results generated inside fixtures."""
from unittest.mock import patch
import unittest
from copy import deepcopy
import test_horizons110 as prior
from ultimate_channel_agent import discovery_health as dh, pathways, horizons, rivals, base, google, connection


read_public=rivals.get_reader


class Discovery111(unittest.TestCase):
    setUp=prior.Horizons.setUp
    plan=prior.Horizons.plan
    start=prior.Horizons.start

    def test_quality_rescues_two_filtered_terms(self):
        z=self.plan()
        calls=[]
        def get(k,**kw):
            if k=="search":
                calls.append(kw["q"])
                if kw["type"]=="channel":
                    return [dict(id=dict(channelId=self.ids[25]),snippet=dict(title="amirpoker 78",description="some text"))]
                if len(calls) in (3,4):
                    n=15 if len(calls)==3 else 3
                    return [dict(id=dict(videoId=str(i).zfill(11)),
                                snippet=dict(channelId="UC"+str(i).zfill(22),channelTitle="Other",title="تحلیل تکنیکال چارت فارکس"))
                            for i in range(100*len(calls),100*len(calls)+n)]
            return self.lab.reader(k,**kw)
        with patch.object(rivals,"get_reader",return_value=(get,None)):
            b=self.start(z,adaptive=True)
        h=b["expanded"]
        self.assertEqual(len(calls),6)
        self.assertEqual(h["reads"]["search"],6)
        self.assertEqual(h["earlyReasons"]["drift"],18)
        self.assertEqual([x.get("action") for x in h["steps"][2:4]],["backup","backup"])
        self.assertEqual([x["cause"] for x in h["steps"][2:4]],["filtered","filtered"])
        self.assertEqual(b["health"]["runs"][0]["swaps"],2)
        self.assertEqual(len(set(h["new"])),len(h["new"]))

    def test_partial_loss_threshold_and_final_slot(self):
        self.assertEqual(dh.opportunity(5,1),"weak")
        self.assertIsNone(dh.opportunity(3,1))
        self.assertEqual(dh.opportunity(0,0),"repeat")
        self.assertEqual(dh.opportunity(3,0),"filtered")
        self.assertIsNone(dh.opportunity(6,2))
        one=[dict(lang="fa",cause="filtered",id="1",mode="relevance",term="x")]
        dh.next_slot(one,0,[],{"1":"token"},True)
        self.assertEqual(len(one),1)

    def test_brand_rules_and_bad_context(self):
        for name in ("amirpoker 78","MiniPokerAcademy","آموزشپوکر","پوکرباز","Poker_Farsi","aMiRp0Ker"):
            self.assertTrue(dh.brand(name),name)
        for name in ("Poker Face","Pokémon","music_pokerface","فیس"):
            self.assertFalse(dh.brand(name),name)
        cid=self.ids[0]
        ctx=dict(poker=True,block=True)
        def why(name,title):
            return dh.gate(cid,{cid:{None:("fa",name)}},{cid:name},{cid:name+" "+title},{},self.q,ctx)
        self.assertIsNone(why("amirpoker 78","welcome"))
        self.assertEqual(why("amirpoker 78","crypto signals"),"drift")
        self.assertEqual(why("PokerCasino","آموزش پوکر"),"promotion")
        self.assertEqual(why("PokerFace","song"),"topic")
        self.assertFalse(dh.drift("چارت شروع در پوکر"))
        for t in ("بازی پوکر در پابجی","تحلیل قیمت بیت کوین","فارکس","crypto signals","tradingview forex"):
            self.assertTrue(dh.drift(t))
        self.assertIsNone(dh.gate(cid,{cid:{"x":("en","forex charts")}}, {},{},{},{"en":"forex"},dict(poker=False,block=False)))

    def test_direct_channel_compound_still_requires_upload_language(self):
        z=self.plan()
        def get(k,**kw):
            if k=="search":
                return [dict(id=dict(channelId=self.ids[1]),snippet=dict(title="amirpoker 78",description="some text"))]
            rows=self.lab.reader(k,**kw)
            if k=="videos":
                for row in rows:row["snippet"]["title"]="Poker lesson in English"
            return rows
        with patch.object(rivals,"get_reader",return_value=(get,None)):
            b=self.start(z,[next(x["id"]for x in z["steps"] if x["mode"]=="channel")])
        self.assertEqual(b["expanded"]["late"],1)
        self.assertEqual(b["expanded"]["early"],0)
        self.assertEqual(b["expanded"]["newGroups"],{})

    def test_expiry_sliding_partial_and_day_boundary(self):
        now=self.lab.clock
        rows=[dict(at=now-86400+60*(i//2+1),id=str(i)) for i in range(24)]
        base.save(pathways.ledger_path(self.p),rows)
        a=self.plan()
        self.assertEqual(a["budget"],0)
        self.assertEqual(a["availability"]["windows"][2]["at"],now+180)
        self.assertEqual(a["availability"]["releases"][0]["amount"],2)
        self.lab.clock+=60
        self.assertEqual(self.plan()["budget"],2)
        self.assertEqual(self.plan()["availability"]["windows"][0]["at"],0)
        self.lab.clock+=120
        self.assertEqual(self.plan()["budget"],6)
        self.assertEqual(self.lab.calls,[])

    def test_later_page_provenance_no_saved_cursor_or_added_calls(self):
        z=self.plan(2)
        normal=[x["id"] for x in z["steps"] if x["mode"]=="relevance"][:2]
        seq=[]
        def get(k,**kw):
            if k!="search":return self.lab.reader(k,**kw)
            seq.append(kw.copy())
            if kw.get("pageToken"):
                return rivals.SearchPage(dict(items=self.lab.reader(k,**dict(kw,order="date")),nextPageToken="no-more"))
            return rivals.SearchPage(dict(items=self.lab.reader(k,**kw),nextPageToken="opaque-page"))
        with patch.object(rivals,"get_reader",return_value=(get,None)):
            b=self.start(z,normal,deep=True)
        self.assertEqual(len(seq),2)
        self.assertEqual(seq[1],dict(seq[0],pageToken="opaque-page"))
        self.assertEqual(b["expanded"]["steps"][1]["page"],2)
        self.assertEqual(len(b["expanded"]["new"]),20)
        self.assertEqual(len(pathways.attempts(self.p,self.lab.clock)),2)
        self.assertNotIn("opaque-page",str(rivals.state(self.p)))
        self.assertEqual(b["health"]["runs"][0]["pages"],1)

    def test_next_page_getter_stays_read_only(self):
        with patch.object(connection,"session",return_value=(None,{})),patch.object(
                google,"request",return_value={"items":[{"x":1}],"nextPageToken":"in-memory"}) as req:
            get,_=read_public(self.p)
            rows=get("search",q="sample")
            self.assertEqual(rows.next_page,"in-memory")
            self.assertEqual(rows,[{"x":1}])
            self.assertEqual(req.call_args.args[0],google.DATA+"search")

    def test_page_disabled_or_missing_and_page_failure(self):
        z=self.plan(2)
        normal=[x["id"] for x in z["steps"] if x["mode"]=="relevance"][:2]
        def get(k,**kw):
            if k!="search":return self.lab.reader(k,**kw)
            if "pageToken" in kw:raise google.GoogleError(403,"limit","quotaExceeded")
            return rivals.SearchPage(dict(items=self.lab.reader(k,**kw),nextPageToken="opaque"))
        before=rivals.path(self.p).read_bytes()
        with patch.object(rivals,"get_reader",return_value=(get,None)):
            with self.assertRaises(google.GoogleError):self.start(z,normal,deep=True)
            self.assertEqual(rivals.path(self.p).read_bytes(),before)
            self.assertEqual(len(pathways.attempts(self.p,self.lab.clock)),2)
            self.lab.clock+=86401
            b=self.start(self.plan(2),normal,deep=False)
            self.assertEqual(b["health"]["runs"][0]["pages"],0)

    def test_two_hop_network_has_boundary_and_source(self):
        seeds=[dict(id=self.ids[0],name="Coach",videos=[],more=[])]
        calls=[]
        def get(k,**kw):
            self.assertEqual(k,"channels")
            calls.append(kw["id"])
            i=self.ids.index(kw["id"])
            return [dict(id=self.ids[i],snippet=dict(title="آموزش پوکر",description="https://youtube.com/channel/"+self.ids[i+1]))]
        stats={}
        rows,count=horizons.linked(get,seeds,self.p["channel_id"],set(),extend=True,
                     context=dict(poker=True,block=True),queries=self.q,stats=stats)
        self.assertEqual(calls,self.ids[:3])
        self.assertEqual(len(rows),2)
        self.assertEqual(count,2)
        self.assertEqual(stats["second"],1)
        self.assertEqual(rows[1][1]["source"],self.ids[1])
        self.assertEqual(rows[1][1]["root"],self.ids[0])

    def test_no_expansion_on_unrelated_channel_or_cycle(self):
        def get(k,**kw):
            cid=kw["id"]
            desc="https://youtube.com/channel/"+(self.ids[1] if cid==self.ids[0]else self.ids[2])
            return [dict(id=cid,snippet=dict(title="crypto poker",description=desc))]
        rows,_=horizons.linked(get,[dict(id=self.ids[0],name="Poker",videos=[])],self.p["channel_id"],set(),
                    extend=True,context=dict(poker=True,block=True),queries=self.q)
        self.assertEqual(len(rows),1)

    def test_recheck_only_flagged_preserves_history_no_search(self):
        z=self.plan(1)
        with patch.object(rivals,"get_reader",return_value=(lambda k,**kw:[],None)):
            self.start(z)
        s=rivals.state(self.p)
        h=s["radar_history"][0]
        h["rejected"]=[dict(id=self.ids[i],name=n,reason="topic",steps=[h["steps"][0]["id"]])
                         for i,n in enumerate(["amirpoker 78","Minecraft","CasinoPoker","PokerFace"])]
        s["expanded"]=deepcopy(h)
        rivals.save(self.p,s)
        self.assertEqual([x["name"]for x in self.call()["health"]["leads"]],["amirpoker 78"])
        ledger=pathways.ledger_path(self.p).read_bytes()
        for cid,run,ok in [(self.ids[0],h["run"],False),(self.ids[0],"missing",True),(self.ids[1],h["run"],True)]:
            with self.assertRaises(ValueError):self.call("radar_recheck",peer=cid,cursor=run,online=ok)
        self.assertEqual(self.lab.calls,[])
        args=dict(peer=self.ids[0],cursor=h["run"],online=True)
        b=self.call("radar_recheck",**args)
        self.assertEqual(b["history"][0],h)
        self.assertEqual(b["health"]["rechecks"][0]["group"],"direct")
        self.assertEqual(b["health"]["leads"],[])
        self.assertEqual(ledger,pathways.ledger_path(self.p).read_bytes())
        self.assertFalse(any(k=="search"for k,kw in self.lab.calls))
        with self.assertRaises(ValueError):self.call("radar_recheck",**args)

    def test_duplicates_only_reenter_when_evidence_improves(self):
        z=self.plan(3)
        normal=[x["id"] for x in z["steps"] if x["mode"]=="relevance"][:3]
        seq=iter(["دستور پخت کیک","دستور پخت کیک","درس پوکر برای مبتدیان"])
        def get(k,**kw):
            if k!="search":return self.lab.reader(k,**kw)
            title=next(seq)
            return [dict(id=dict(videoId="0000000000"+v),snippet=dict(
                title=title,channelId=self.ids[0],channelTitle="example")) for v in ("1" if "پوکر" in title else "0")]
        with patch.object(rivals,"get_reader",return_value=(get,None)):
            b=self.start(z,normal)
        r=b["health"]["runs"][0]
        self.assertEqual([(x["fresh"],x["passed"],x["cause"]) for x in r["routes"]],
                         [(1,0,"filtered"),(0,0,"repeat"),(1,1,None)])
        self.assertEqual((r["total"],r["reviewed"]),(1,1))

    def test_drifts_do_not_bleed_into_other_channel_topics(self):
        seeds=[dict(id=self.ids[0],name="Markets",videos=[])]
        def get(k,**kw):
            self.assertEqual(k,"channels")
            i=self.ids.index(kw["id"])
            return [dict(id=kw["id"],snippet=dict(title="Forex academy",
                         description="https://youtube.com/channel/"+self.ids[i+1]))]
        rows,_=horizons.linked(get,seeds,self.p["channel_id"],set(),extend=True,
                     context=dict(poker=False,block=False),queries=dict(en="forex"))
        self.assertEqual([x["id"] for x,_ in rows],self.ids[1:3])

    def test_legacy_and_health_flags_never_modify_receipt(self):
        h=dict(run="saved",at=1,version="1.10.0",unique=30,known=10,early=18,saved=2,
               steps=[dict(id="k",unseen=15,early=15,term="t",mode="relevance",found=20)])
        before=deepcopy(h)
        r=dh.diagnose(h)
        self.assertEqual((r["fresh"],r["failed"],r["routes"][0]["passed"]),(20,1,0))
        self.assertTrue(r["routes"][0]["legacy"])
        self.assertEqual(h,before)
        self.assertTrue(dh.drift("online trading course"))
        self.assertTrue(dh.drift("بازی و گیمینگ"))

    def test_underperforming_step_cannot_take_other_language_or_specialist_slot(self):
        steps=[dict(id=str(n),lang=lang,mode=mode,term=str(n),passed=0,cause="filtered")
               for n,(lang,mode) in enumerate([("fa","relevance"),("en","relevance"),("fa","rising"),("fa","channel")])]
        before=deepcopy(steps)
        dh.next_slot(steps,0,[dict(id="b",lang="fa",mode="relevance",term="reserve")],{},True)
        self.assertEqual(steps,before)
