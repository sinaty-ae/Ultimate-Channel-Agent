from unittest import TestCase
from unittest.mock import patch
import test_production as fixtures
from ultimate_channel_agent import archive_search as shelf, sources, release_kit, base


class LibraryTest(TestCase):
    def setUp(self):
        lab=fixtures.Work()
        self.addCleanup(lab.doCleanups)
        lab.setUp()
        self.lab=lab
        self.video="1"*11
        self.doc=dict(cid=lab.p["channel_id"],caption=dict(mode="srt",
            lines=[[0,"این درس چه چیزی یاد می‌گیریم؟"],[2.137,"با یک دست"],[4,"شروع کن"],[15,"فقط یک تمرین"]]))
        self.index={self.video:dict(id=self.video,title="درس اول",format="long",published=200),
                    "2"*11:dict(id="2"*11,title="درس دوم",format="short",published=100)}
        self.docs={self.video:self.doc,"2"*11:dict(self.doc,cid="another"),"3"*11:self.doc}

    def query(self,**params):
        with patch.object(sources,"book",return_value=dict(items=self.docs)),patch.object(release_kit,"library",return_value=([],self.index)):
            return self.lab.call("production_lookup",**params)

    def test_only_own_searched(self):
        before=self.query()
        self.assertEqual((before["total"],before["scanned"],before["timed"]),(2,1,1))
        self.assertEqual(before["items"][0]["firstQuestion"],"00:00:00,000")
        self.assertNotIn("تمرین",before["items"][0]["opening"])
        self.assertEqual(self.query(format="short")["scanned"],0)
        self.assertEqual(self.query(topic="درس اول")["found"],0)
        with self.assertRaises(ValueError):self.query(video="3"*11)
        with self.assertRaises(ValueError):self.query(online=True)
        for q in ["?",None,"e"*121]:
            with self.assertRaises(ValueError):self.query(topic=q)
        self.assertFalse(self.lab.lab.calls)

    def test_phrase_context_and_timestamps(self):
        result=self.query(topic="يك دست شروع",video=self.video)
        self.assertEqual(result["matches"],1)
        hit=result["items"][0]["hits"][0]
        self.assertEqual(hit["time"],"00:00:02,137")
        self.assertEqual(hit["before"]["time"],"00:00:00,000")
        self.assertEqual(hit["after"]["time"],"00:00:15,000")
        self.assertEqual(self.query(topic="کن فقط")["matches"],0)
        self.assertEqual(self.query(topic="دست‌ها")["matches"],0)
        self.assertEqual(self.query(topic="درس")["found"],1)

    def test_plain_text_and_invalid_sequence(self):
        self.doc["caption"]=dict(mode="txt",lines=[[None,"جفت‌ها و ۱۲ کارت"]])
        row=self.query(topic="جفت ها و 12")["items"][0]
        self.assertIsNone(row["hits"][0]["time"])
        self.assertFalse(row["timed"])
        self.assertFalse(row["opening"])
        self.doc["caption"]=dict(mode="srt",lines=[[2,"one"],[0,"two"]])
        self.assertEqual(self.query()["scanned"],0)

    def test_radar_mentions_redact_script_and_limit_to_owned_imports(self):
        with patch.object(sources,"book",return_value=dict(items=self.docs)),patch.object(release_kit,"library",return_value=([],self.index)):
            result = shelf.topic_mentions(self.lab.p, {"دست شروع":"topic1","یک دست":"topic1","دست ها":"topic2"})
            self.assertEqual((result["scanned"],result["total"]),(1,2))
            self.assertNotIn("یاد",str(result))
            self.assertEqual(result["topics"]["topic1"]["videos"],1)
            self.assertEqual(len(result["topics"]["topic1"]["terms"]),2)
            self.assertNotIn("topic2",result["topics"])
            self.doc["caption"]["lines"][2][0]=13
            self.assertFalse(shelf.topic_mentions(self.lab.p,{"دست شروع":"topic"})["topics"])
        with patch.object(sources,"book",side_effect=ValueError("private")):
            self.assertFalse(shelf.topic_mentions(self.lab.p,{"x":"x"})["available"])

    def passage(self,**params):
        with patch.object(sources,"book",return_value=dict(items=self.docs)),patch.object(release_kit,"library",return_value=([],self.index)):
            return self.lab.call("production_passage",**params)

    def test_select_context_and_keep_multiline_phrase(self):
        row=self.query(topic="دست شروع")["items"][0]
        opts=dict(video=self.video,line=2,last=3,proof=row["proof"])
        selection=self.passage(**opts)
        self.assertEqual(selection["fields"]["script"],"با یک دست\nشروع کن")
        self.assertEqual(selection["nextStart"],"00:00:15,000")
        self.assertFalse(selection["gap"])
        self.assertEqual(selection["fields"]["format"],"short")
        self.assertNotIn("reviewed",selection["fields"])
        extended=self.passage(**opts,start=1,end=4)
        self.assertTrue(extended["gap"])
        self.assertIsNone(extended["nextStart"])
        self.assertEqual([x["hit"] for x in extended["lines"]],[False,True,True,False])
        for bad in [dict(start=3),dict(end=2),dict(line=True),dict(last=4),dict(video="2"*11),dict(end=7),dict(online=True)]:
            with self.assertRaises(ValueError):self.passage(**dict(opts,**bad))
        self.doc["caption"]["lines"][1][1]="changed"
        with self.assertRaises(ValueError):self.passage(**opts)
        self.assertFalse(self.lab.lab.calls)

    def test_propose_complete_sentence_and_respect_manual_trim(self):
        self.doc["caption"]["lines"]=[[50,"درس شروع شد."],[53,"می‌خواهیم ببینیم،"],
            [55,"که کدام آوت"],[58,"دوبار حساب شده است."],[61,"در این مثال"],
            [63,"پنج دل تکراری است."],[65,"عبارت ناقص"],[89,"موضوع دیگر"]]
        row=self.query(topic="آوت")["items"][0]
        opts=dict(video=self.video,line=3,proof=row["proof"])
        r=self.passage(**opts)
        self.assertEqual((r["start"],r["bounds"]["lead"],r["bounds"]["auto"]),(2,1,True))
        self.assertTrue(any(line["hit"] and "آوت" in line["text"] for line in r["lines"]))
        trimmed=self.passage(**opts,start=3,end=4)
        self.assertEqual(trimmed["bounds"],dict(auto=False,lead=0,left="join",right="sentence"))
        self.assertEqual(trimmed["start"],3)

    def test_no_invented_end_for_untimed_text(self):
        self.doc["caption"]=dict(mode="txt",lines=[[None,"Question here?"],[None,"Answer here."]])
        row=self.query(topic="question")["items"][0]
        result=self.passage(video=self.video,proof=row["proof"],line=1)
        self.assertFalse(result["nextStart"])
        self.assertIsNone(result["at"])
        self.assertNotIn("00:",result["fields"]["sources"])
        self.assertEqual(result["fields"]["title"],"Question here?")

    def test_generic_channel_avoids_poker_examples(self):
        from ultimate_channel_agent import decisions
        item=dict(name="موقعیت دوربین",key="position",title="زاویه دید")
        self.assertNotIn("فلاپ",str(decisions.package(item,True,poker=False)))
        self.assertIn("فلاپ",str(decisions.package(item,True,poker=True)))
