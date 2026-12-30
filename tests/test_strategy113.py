"""Local-only content strategy, privacy, comparability and missing evidence."""
import unittest
from unittest.mock import patch
import test_discovery16 as fixture
from ultimate_channel_agent import app, base, strategy as st, rivals


def row(i, value, *, cid="a", fmt="unknown", age=12, title="آموزش بلوف پوکر", own=False):
    return dict(id=str(i).zfill(11), title=title, cid=cid, age=age, views=value,
                own=own, format=fmt, first24=None)


class Evidence(unittest.TestCase):
    def test_self_excluded_age_channel_and_format_isolated(self):
        target = row(0,200)
        rows = [target]+[row(i,x) for i,x in enumerate([20,10,40,30],1)]
        rows += [row(6,999,fmt="long"), row(7,999,cid="b"),row(8,999,age=31)]
        st.benchmark(rows)
        self.assertEqual((target["n"],target["baseline"],target["ratio"]),(4,25,8))
        self.assertEqual(target["flag"],"outlier")
        self.assertTrue(target["tentative"])
        self.assertEqual(sum(r["flag"]=="thin" for r in rows),3)

    def test_zeros_missing_data_and_first_day_are_not_spikes(self):
        for pool in ([0,0,0,1],[9,9,None,None],[20,20]):
            rows=[row(0,200)]+[row(i+1,x) for i,x in enumerate(pool)]
            st.benchmark(rows)
            self.assertIsNone(next(v["ratio"] for v in rows if v["views"]==200))
        rows=[row(i,2**i,age=0) for i in range(10)]
        st.benchmark(rows)
        self.assertTrue(all(v["flag"]=="thin" for v in rows))

    def test_small_baselines_and_variable_samples(self):
        for pool in ([1,1,1,1,6], [1,2,100,101,110]):
            rows=[row(i,x) for i,x in enumerate(pool)]
            st.benchmark(rows)
            self.assertFalse(any(v["flag"]=="outlier" for v in rows))

    def test_launch_views_do_not_fall_back_per_video(self):
        rows=[dict(row(i,9000,fmt="long",own=True),first24=x)
              for i,x in enumerate([10,10,15,20,125,None])]
        st.benchmark(rows)
        self.assertEqual(rows[0]["metric"],"first24")
        self.assertEqual(rows[0]["ratio"],10)
        self.assertIsNone(rows[-1]["ratio"])
        self.assertEqual(rows[-1]["views"],9000)

    def test_locale_alias_and_independent_coverage(self):
        profile={"topics":["مدیریت سرمایه"]}
        library=[dict(id="x",title="تغییر نام",aliases=["بانک‌رول و مديريت سرمايه"])]
        videos=[row(1,111,title="Bankroll Management #MDF"),row(2,0,title="MDF در پوکر")]
        st.benchmark(videos)
        result=st.ideas_for(profile,library,[],videos,True,"fa")
        bank=next(v for v in result if v["key"]=="bankroll management")
        self.assertFalse(bank["gap"])
        self.assertEqual(bank["parts"]["fit"],10)
        mdf=next(v for v in result if v["key"]=="minimum defence")
        self.assertEqual(len(mdf["videos"]),1)
        self.assertTrue(mdf["gap"])
        self.assertTrue(all(x["gap"] is None for x in st.ideas_for(profile,[],[],videos,True,"en")))

    def test_non_poker_channel_learns_a_repeated_phrase(self):
        rows=[row(i,100,title="How to cook saffron rice",cid=i) for i in range(2)]
        st.benchmark(rows)
        result=st.ideas_for({"topics":[]},[],[],rows,False,"en")
        idea=next(a for a in result if a["name"]=="saffron rice")
        self.assertEqual(idea["channels"],2)
        self.assertNotIn("poker",idea["title"])
        self.assertEqual(idea["score"],sum(idea["parts"].values()))
        self.assertEqual(idea["confidence"],"limited")

    def test_mixed_results_and_no_double_credit_for_one_channel(self):
        rows=[dict(row(i,10,title="پوزیشن",cid=cid),ratio=ratio,tentative=False)
              for i,(cid,ratio) in enumerate([("a",30),("a",40),("b",.4)])]
        result=st.ideas_for({"topics":[]},[],[],rows,True,"fa")[0]
        self.assertEqual(result["confidence"],"mixed")
        self.assertEqual(result["parts"]["lift"],12)
        self.assertEqual(result["measuredChannels"],2)
        rows[-1]["ratio"]=None
        result=st.ideas_for({"topics":[]},[],[],rows,True,"fa")[0]
        self.assertEqual(result["confidence"],"limited")
        self.assertLessEqual(result["parts"]["lift"],10)
        self.assertLess(result["parts"]["breadth"],20)

    def test_pattern_requires_control_group(self):
        rows=[row(i,110+i,title="چرا ۲؟") for i in range(6)]
        st.benchmark(rows)
        stats=st.title_patterns(rows)
        self.assertEqual(stats[0]["count"],6)
        self.assertFalse(any(x["ready"] for x in stats))
        for v in rows[:3]:v["title"]="نمونه"
        self.assertTrue(st.title_patterns(rows)[0]["ready"])

    def test_peers_deduplicated_stale_promoted_and_unqualified_skipped(self):
        now=100*st.DAY
        videos=[dict(row(i,100),published=now-20*st.DAY) for i in range(7)]
        videos[1]["promotion"]=True
        videos[3]["music"]=True
        videos[4]["published"]=now-91*st.DAY
        videos[5]["published"]=now+1
        proof=dict(at=now,rows=videos[:6])
        old=dict(at=now-st.review.FRESH,rows=videos)
        direct=dict(id="z",name="A",group="direct",matchIds=[x["id"] for x in videos])
        with patch.object(st.peer_intel,"records",return_value=[({},proof),({},old),({},proof)]):
            out=st.peer_rows({}, {}, [direct,dict(direct,group="ignored")],"direct",now,{videos[2]["id"]})
            self.assertEqual([x["id"] for x in out],[videos[0]["id"]])
            self.assertEqual(st.peer_rows({}, {}, [direct],"reference",now,set()),[])


class Local(unittest.TestCase):
    setUp=fixture.Search16.setUp
    reader=fixture.Search16.reader
    call=fixture.Search16.call
    start=fixture.Search16.start

    def test_discovery_integration_repeatable_read_no_writes(self):
        self.start()
        self.calls.clear()
        before={p:p.read_bytes() for p in base.HOME.rglob("*") if p.is_file()}
        out=self.call("strategy")
        self.assertGreaterEqual(out["channels"],12)
        self.assertTrue(out["ideas"])
        self.assertEqual(out,self.call("strategy"))
        self.assertEqual(self.calls,[])
        self.assertEqual(before,{p:p.read_bytes() for p in base.HOME.rglob("*") if p.is_file()})
        self.assertFalse(set(x["cid"] for x in out["peers"]) & set(rivals.state(self.p)["watched"]))
        self.assertEqual(out["channels"],self.call("strategy",lang="en")["channels"])

    def test_window_isolation_and_empty_profile(self):
        base.set_profile("fresh",dict(name="A",lang="en",topics=[],zone="UTC"),True)
        out=app.run("fresh","strategy")
        self.assertFalse(out["ideas"] or out["own"] or out["peers"])
        for d in [dict(online=True),dict(scope="ignored"),dict(window="missing")]:
            with self.assertRaises(ValueError):self.call("strategy",**d)
        a=dict(start="2026-01-01",end="2026-01-28",source="studio",
               items=[row(3,3,fmt="post"),row(4,4,fmt="long")])
        b=dict(a,api_version=1,source="api",items=[row(4,300,fmt="long")])
        with patch.object(st.metrics,"history",return_value=[a,b]):
            self.assertEqual([v["views"] for v in self.call("strategy")["own"]],[4])
            out=self.call("strategy",window=st.metrics.window_key(b))
            self.assertEqual([v["views"] for v in out["own"]],[300])
