"""CLI routes and first-run guide must open the right local tool."""
import io
import json
import sys
from pathlib import Path
from unittest import TestCase
from unittest.mock import patch
import test_production
from pya import cli


class Shortcuts(TestCase):
    def test_existing_sign_in_shortcut_survives_rename(self):
        import os
        from tempfile import TemporaryDirectory
        from pya import login
        channel={"slug":"sample"}
        with TemporaryDirectory() as tmp, patch.dict(os.environ, APPDATA=tmp):
            path=login.shortcut(channel)
            self.assertEqual(path.name,"Ultimate Channel Agent - sample.lnk")
            path.parent.mkdir(parents=True)
            old=path.with_name("Persian YouTube Agent - sample.lnk")
            old.touch()
            self.assertEqual(login.shortcut(channel),old)
            self.assertFalse(path.exists())

    def invoke(self,args,reply):
        with patch.object(sys,"argv",["agent.py",*args]),patch.object(sys,"stdout",new_callable=io.StringIO) as out,\
                patch.object(cli,"run",return_value=reply) as run,patch.object(sys,"stderr",new_callable=io.StringIO):
            cli.main()
            return run.call_args.args[2],json.loads(out.getvalue())

    def test_map_page_offset(self):
        for page in [1,2,7]:
            opts,data=self.invoke(["ledger","--span","6","--grid-page",str(page)],{"empty":True})
            self.assertEqual(opts["offset"],(page-1)*8)
            self.assertIs(opts["grid"],True)
        for args in [["ledger","--grid-page","0"],["production","--grid-page","1"]]:
            with self.assertRaises(SystemExit):self.invoke(args,{})

    def test_brief_damaged_board(self):
        _,data=self.invoke(["production","--brief"],dict(rescue=True,binding={"title":"private"},keys=["a"],zone="UTC"))
        self.assertEqual(data,dict(rescue=True,binding=True,backups=1,zone="UTC"))

    def test_bilingual_guide_links_and_versions(self):
        import re
        from pya import VERSION,WORKER_COMPATIBLE
        root=Path(__file__).resolve().parents[1]
        for extra in ("",".fa"):
            text=(root/("README"+extra+".md")).read_text(encoding="utf-8")
            releases=(root/("CHANGELOG"+extra+".md")).read_text(encoding="utf-8")
            self.assertIn(VERSION,releases[:250].translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹","0123456789")))
            self.assertIn("CHANGELOG"+extra+".md",text)
            links=re.findall(r"\]\(([^ )]+\.cmd)\)",text)
            self.assertGreaterEqual(len(links),6)
            for path in links:self.assertTrue((root/path).is_file(),path)
        self.assertIn("1.19.0",WORKER_COMPATIBLE)
        self.assertIn("1.114.0",WORKER_COMPATIBLE)
        self.assertNotIn("1.115.0",WORKER_COMPATIBLE)
        self.assertIn(VERSION,WORKER_COMPATIBLE)
        self.assertNotIn("1.20.0",WORKER_COMPATIBLE)
