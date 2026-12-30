from unittest import TestCase
from unittest.mock import patch
import test_production as fixtures
from ultimate_channel_agent import audience_plan as plan,base,decisions,production


class AudiencePlan(TestCase):
    def setUp(self):
        lab=fixtures.Work()
        self.addCleanup(lab.doCleanups)
        lab.setUp()
        self.p=lab.p
        self.call=lambda **opts:lab.call("production_audience",**opts)

    def test_isolated_unsaved_outlines(self):
        comment="رنج حریف رو توضیح بده یه متن خصوصی"
        obj=decisions.book(self.p)
        obj["media"]["1"*11]=dict(comments="\n".join([comment,comment,"منتظر ادامه دوره هستم","چی میشه؟"]))
        base.save(decisions.location(self.p),obj)
        with patch.object(base,"save",side_effect=AssertionError),patch.object(plan.strategy,"report",side_effect=AssertionError):
            r=self.call(channel_id=self.p["channel_id"])
        self.assertEqual((r["count"],r["continued"],r["unassigned"]),(3,1,1))
        self.assertEqual(len(r["items"]),1)
        v=r["items"][0]
        self.assertEqual((v["name"],v["count"]),("رنج حریف",1))
        self.assertIn("شاه",v["short"]["script"])
        self.assertIn("رنج",v["long"]["title"])
        for x in ["خصوصی","منتظر","میشه","query-"]:self.assertNotIn(x,str(r))
        self.assertEqual(production.book(self.p)["revision"],0)

    def test_no_peer_inflation_or_double_count(self):
        videos=[dict(id=str(n),own=n==4) for n in range(5)]
        media={v["id"]:dict(comments="Please make a lesson") for v in videos}
        media["4"]["comments"]="Great topic\nWhy this?"
        lookup={"a":("A","dictionary"),"b":("B","dictionary")}
        r=decisions.audience(videos,media,lookup,lambda text:{"a","b"})
        self.assertEqual(r["ownDirect"],{"question":1,"multiple":1})
        for item in r["topics"]:
            direct=item["direct"]
            self.assertEqual(direct["ownKinds"],{"question":1})
            self.assertTrue(any(x["own"] for x in direct["examples"]))
            self.assertEqual(direct["peer"],4)
        media["4"]["comments"]="Great topic"
        needs=decisions.audience(videos,media,lookup,lambda text:{"a"})
        self.assertEqual(plan.project(self.p,dict(needs=needs),[])["count"],0)

    def test_lesson_with_timestamp_no_text_in_result(self):
        wanted="course"
        words={wanted:("Photography","profile")}
        vid="9"*11
        v=dict(id=vid,cid=self.p["channel_id"],format="long",own=True,title="Test lesson")
        needs=decisions.audience([v],{vid:dict(comments="How about private details?")},words,lambda x:[wanted])
        info=dict(primary=[wanted],secondary=[],explained=[wanted],first={wanted:0},matches={wanted:4},
                  title=[],lines=1,level="unknown")
        record=dict(cid=v["cid"],caption=dict(lines=[[61.2,"not for editor"]]))
        ctx=dict(videos=[v],imports=dict(items={vid:record}),cached={},book=dict(media={}),
                 vocab=words,detail={vid:info},needs=needs)
        cards=[dict(stage="writing",topic="Photography",title="Part one")]
        result=plan.project(self.p,ctx,cards)
        row=result["items"][0]
        self.assertEqual(row["duplicates"],1)
        self.assertEqual(row["related"]["at"],"01:01")
        for fmt in ("long","short"):
            self.assertIn("01:01",row[fmt]["sources"])
        self.assertNotIn("not for editor",str(result))
        self.assertNotIn("private details",str(result))
        ctx["book"]["media"][vid]=dict(transcript="my edit")
        self.assertIsNone(plan.project(self.p,ctx,[])["items"][0]["related"]["at"])
        ctx["cached"][vid]=dict(cid=v["cid"],unavailable=True)
        self.assertIsNone(plan.project(self.p,ctx,[])["items"][0]["related"])
        words[wanted]=("Unverified","phrase")
        self.assertEqual(plan.project(self.p,ctx,[])["items"],[])

    def test_wrong_channel_and_network(self):
        with self.assertRaises(ValueError):self.call(channel_id="other")
        with self.assertRaises(ValueError):self.call(channel_id=self.p["channel_id"],online=True)
