"""Small invented Studio exports. Keep channel data out of this project."""
from pathlib import Path
import tempfile
import sys
import unittest
from unittest.mock import patch
from zipfile import ZipFile

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/".agents/skills/ultimate-channel-agent/scripts"))
from ultimate_channel_agent import app,base,studio

TABLE="""Content,Video title,Views,Subscribers gained,Subscribers lost,Subscribers,Watch time (hours),Thumbnail impressions,Thumbnail click-through rate (%)
Total,,103,25,10,15,2.1,150,4.0
 -aaaaaaaaaa,One,100,3,1,2,2,140,4.29
bbbbbbbbbbb,Two,3,0,0,0,0.1,0,
ccccccccccc,Three,,,,,,10,0
"""
SERIES="Date,Views\n2026-03-16,100\n2026-03-17,3\n"
class ContentZip(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        home=patch.object(base,"HOME",Path(tmp.name).resolve())
        home.start()
        self.addCleanup(home.stop)
        self.p=base.set_profile("lab",dict(name="Studio Lab",channel_id="UC"+"b"*22),True)
        self.path=base.HOME/"Content 2026-03-16_2026-03-18 Studio Lab.zip"
        self.labels={"-aaaaaaaaaa":"short","bbbbbbbbbbb":"post"}
        self.write()
    def write(self,table=TABLE,series=SERIES):
        with ZipFile(self.path,"w") as archive:
            archive.writestr("Table data.csv",table.encode("utf-8-sig"))
            archive.writestr("Totals.csv",series)
    def test_inclusive_dates_and_channel_total(self):
        result=studio.import_content(self.p,self.path,self.labels)
        self.assertEqual(result["unknown"],[])
        raw=base.read(Path(result["path"]))
        self.assertEqual((raw["start"],raw["end"]),("2026-03-16","2026-03-17"))
        self.assertEqual((raw["items"][0]["id"],raw["items"][0]["impressions"]),("-aaaaaaaaaa",140))
        self.assertEqual(raw["items"][0]["ctr"],4.29)
        self.assertEqual(len(raw["unmeasured"]),1)
        self.assertEqual(raw["attributed_net"],2)
        report=app.run("lab","dashboard")["report"]
        self.assertIn("post",report["groups"])
        stats=report["groups"]["all"]["stats"]
        self.assertEqual([stats[k] for k in ("views","ctr","impressions","net","gained","lost","per1k")],[103,4,150,15,25,10,None])
        self.assertIn("| خالص | 15 |",app.run("lab","weekly"))
        with self.assertRaises(ValueError):studio.import_content(self.p,self.path,self.labels)
        self.assertEqual(studio.import_content(self.p,self.path,{},True)["unknown"],[])
    def test_previous_channel_total(self):
        studio.import_content(self.p,self.path,self.labels)
        self.path=base.HOME/"Content 2026-03-18_2026-03-20 Studio Lab.zip"
        self.write(TABLE.replace("25,10,15","30,10,20"),"Date,Views\n2026-03-18,100\n2026-03-19,3\n")
        studio.import_content(self.p,self.path,{})
        group=app.run("lab","dashboard")["report"]["groups"]["all"]
        self.assertEqual((group["stats"]["net"],group["previous"]["net"]),(20,15))
    def test_wrong_profile_dates_and_rows(self):
        for p in ({**self.p,"channel_id":""},{**self.p,"name":"Other"}):
            with self.assertRaises(ValueError):studio.parse_content(self.path,p,{})
        for table,series in [(TABLE,SERIES.replace("-17","-19")),(TABLE.replace("25,10,15","25,10,3"),SERIES),
                (TABLE.replace("bbbbbbbbbbb","-aaaaaaaaaa"),SERIES),(TABLE.replace("103,25","99,25"),SERIES)]:
            self.write(table,series)
            with self.assertRaises(ValueError):studio.import_content(self.p,self.path,{})
        self.assertIsNone(app.run("lab","dashboard")["report"])
    def test_missing_format_not_guessed(self):
        self.assertEqual(len(studio.import_content(self.p,self.path,{})["unknown"]),2)
    def test_not_zip(self):
        self.path.write_bytes(b"bad")
        with self.assertRaises(ValueError):studio.parse_content(self.path,self.p,{})
