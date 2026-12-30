from unittest import TestCase
from unittest.mock import patch
import test_production
from ultimate_channel_agent import idea_history as history,pilot


class History(TestCase):
    def setUp(self):
        self.items,self.points,self.details={},{},{}
        self.add("lesson",100,title=True)
        self.add("other",0,explained=True)
        self.add("mention",500,mentions=1)
        for i in [3,20,47]:self.add(str(i),i)

    def add(self,vid,views,title=False,explained=False,mentions=0,fmt="long",**kw):
        self.items[vid]=dict(title=vid,format=fmt,published=1)
        point=dict(views=views,source="studio",seconds=86400,approximate=False)
        point.update(kw)
        self.points[vid]={"24":point}
        self.details[vid]=dict(title=["topic"] if title else [],explained=["topic"] if explained else [],
            deep=["topic"] if mentions or explained else [],matches=dict(topic=mentions))

    def result(self):
        return history.evidence("topic",self.items,self.points,self.details,90000)

    def test_exact_same_source_other_topics_only(self):
        self.add("short",999,fmt="short")
        self.add("post",999,fmt="post")
        self.add("otherSource",999,source="api")
        self.add("near",999,approximate=True)
        self.add("early",999,seconds=86000)
        self.add("notDue",999)
        self.items["notDue"]["published"]=88000
        self.add("bad",True)
        r=self.result()
        self.assertEqual((r["direct"],r["measured"]), (2,2))
        a,b,c=r["videos"]
        self.assertEqual(a["mark"]["ratio"],0)
        self.assertEqual(b["mark"],dict(views=100,source="studio",n=3,median=20,ratio=5))
        self.assertIsNone(c["mark"])

    def test_time_cut_and_transcripts_change_conclusion(self):
        for i in ("3","20","47"):
            self.items[i]["published"]=10
        self.items["lesson"]["published"]=90000
        for i in (260,300,400):
            self.add(str(i),i)
            self.items[str(i)]["published"]=93000
            self.details[str(i)]["speech"]=True
        data=history.evidence("topic",self.items,self.points,self.details,200000)
        v=next(x for x in data["videos"] if x["id"]=="lesson")
        q=v["reference"]
        self.assertEqual(q["past"],dict(n=3,median=20,ratio=5))
        self.assertEqual(q["speech"],dict(n=3,median=300,ratio=.333))
        self.assertTrue(q["sensitive"])
        self.assertEqual(v["mark"]["n"],6)
        self.items["47"]["published"]=None
        current=history.evidence("topic",self.items,self.points,self.details,200000)
        sample=next(x for x in current["videos"] if x["id"]=="lesson")
        self.assertIsNone(sample["reference"]["past"]["ratio"])

    def test_overlapping_uploads_count_once(self):
        one=dict(mark=dict(ratio=1),id="a",also=["Another"],reference=dict(past=dict(ratio=2),sensitive=True))
        data=history.coverage({k:dict(measured=1,videos=[one]) for k in ("topic","another")})
        self.assertEqual(data,dict(topics=2,uploads=1,matches=2,shared=1,earlier=1,sensitive=1))

    def test_zero_median_and_two_peers_never_grade(self):
        self.points["20"]["24"]["views"]=self.points["3"]["24"]["views"]=0
        self.assertEqual(self.result()["measured"],0)
        self.details.pop("20")
        self.assertIsNone(self.result()["videos"][0]["mark"]["median"])
        self.assertEqual(self.result()["videos"][0]["mark"]["n"],2)

    def test_own_only_no_title_guess_for_trial(self):
        ctx=dict(videos=[dict(id=k,own=k!="lesson",cid="mine" if k!="other" else "outside")
                         for k in self.items],detail=self.details)
        trials=[dict(origin=dict(key=k),trial=True,id=k) for k in ("topic","different")]
        with patch.object(pilot,"context",return_value=([],self.items,self.points)),patch.object(
                pilot,"result",return_value=dict(state="waiting")) as calculate:
            r=history.report(dict(channel_id="mine"),[dict(key="topic")],ctx,trials,90000)
            self.assertEqual(len(r["topic"]["videos"]),1)
            self.assertEqual(r["topic"]["trials"],[dict(state="waiting")])
            calculate.assert_called_once()
