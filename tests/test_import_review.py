from unittest import TestCase
from unittest.mock import patch
import test_production as fixtures
from ultimate_channel_agent import metrics,base


class Review(TestCase):
    def setUp(self):
        lab=fixtures.Work()
        self.addCleanup(lab.doCleanups)
        lab.setUp()
        self.p=lab.p
        self.call=lab.call
        self.form=dict(start="2026-01-01",end="2026-01-07",channel_id=self.p["channel_id"],
                       text="title,views,gained,lost,channel_id\nTest,20,7,9,"+self.p["channel_id"])

    def test_preview_write_and_replace(self):
        with patch.object(base,"save",side_effect=AssertionError):
            a=self.call("import_preview",**self.form)
        self.assertEqual(a["matched"],1)
        self.assertEqual(a["summary"]["net"],-2)
        self.assertIsNone(a["previous"])
        saved=self.call("import_checked",proof=a["proof"],**self.form)
        self.assertEqual(saved["report"]["groups"]["all"]["items"][0]["lost"],9)
        b=self.call("import_preview",**self.form)
        self.assertEqual(b["previous"],a["summary"])
        with self.assertRaises(ValueError):
            self.call("import_checked",proof=b["proof"],**self.form)
        self.form.update(replace=True,text="title,views\nNew,10")
        c=self.call("import_preview",**self.form)
        self.assertEqual(c["matched"],0)
        self.assertIsNone(c["summary"]["lost"])
        next_report=self.call("import_checked",proof=c["proof"],**self.form)["report"]
        self.assertEqual(len(next_report["versions"]),1)

    def test_reject_stale_preview_and_modified_inputs(self):
        self.form["replace"]=True
        a=self.call("import_preview",**self.form)
        for fields in [dict(end="2026-01-10"),dict(channel_id="foreign"),dict(text="title,views\nOther,12"),
                       dict(replace=False),dict(online=True)]:
            with self.assertRaises(ValueError):
                self.call("import_checked",proof=a["proof"],**dict(self.form,**fields))
        self.call("import_checked",proof=a["proof"],**self.form)
        with self.assertRaises(ValueError):
            self.call("import_checked",proof=a["proof"],**self.form)
        self.assertEqual(len([w for w in metrics.history(self.p) if w["source"]=="csv" and w["start"]==self.form["start"]]),1)

    def test_wrong_channel_net_and_unreadable_previous(self):
        for text in ["title,views,gained,lost,net\nX,1,1,3,7","title,views,channel_id\nX,34,other"]:
            with self.assertRaises(ValueError):
                self.call("import_preview",**dict(self.form,text=text))
        old=base.profile_dir(self.p["slug"])/"windows"/"2026-01-01_2026-01-07_csv.json"
        old.write_text("null")
        with self.assertRaises(ValueError):
            self.call("import_preview",**self.form)
        self.assertEqual(old.read_text(),"null")
