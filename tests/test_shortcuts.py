"""CLI routes and first-run guide must open the right local tool."""
import io
import json
import sys
from pathlib import Path
from unittest import TestCase
from unittest.mock import patch
import test_production
from ultimate_channel_agent import cli


class Shortcuts(TestCase):
    def test_skill_entry_and_import_path(self):
        root=Path(__file__).resolve().parents[1]
        skill=root/".agents"/"skills"/"ultimate-channel-agent"
        self.assertIn("name: "+skill.name,(skill/"SKILL.md").read_text("utf8").splitlines())
        self.assertIn("$"+skill.name,(skill/"agents"/"openai.yaml").read_text("utf8"))
        self.assertEqual(Path(cli.__file__).resolve(),skill/"scripts"/"ultimate_channel_agent"/"cli.py")

    def test_private_home_upgrade_is_read_only(self):
        from tempfile import TemporaryDirectory
        from ultimate_channel_agent import base
        with TemporaryDirectory() as tmp:
            folder=Path(tmp).resolve()
            root=folder/"app"
            current=folder/"ultimate-channel-agent-private"
            legacy=folder/"pya-private"
            self.assertEqual(base.data_home(root,{}),current)
            self.assertFalse(current.exists())
            legacy.mkdir()
            (legacy/"sentinel").write_bytes(b"keep")
            self.assertEqual(base.data_home(root,{}),legacy)
            current.mkdir()
            self.assertEqual(base.data_home(root,{}),current)
            env={"PYA_HOME":str(legacy)}
            self.assertEqual(base.data_home(root,env),legacy)
            self.assertEqual(base.data_home(root,dict(env,UCA_HOME=str(current))),current)
            for key in ("UCA_HOME","PYA_HOME"):
                with self.assertRaises(ValueError):base.data_home(root,{key:str(root/"nested")})
            self.assertEqual((legacy/"sentinel").read_bytes(),b"keep")
            self.assertFalse(list(current.iterdir()))

    def test_legacy_comment_settings_remain_readable(self):
        import base64, os
        from tempfile import TemporaryDirectory
        from ultimate_channel_agent import base,comment_access
        with TemporaryDirectory() as tmp, patch.object(base,"HOME",Path(tmp).resolve()), \
                patch.dict(os.environ,{"PYA_YOUTUBE_PUBLIC_KEY":"","UCA_YOUTUBE_PUBLIC_KEY":""}):
            sample="x"*24
            comment_access.path().write_bytes(base64.b64encode(b"fixture"))
            for prefix in ("pya-public-comments:",comment_access.PREFIX):
                with patch.object(comment_access.vault,"transform",return_value=(prefix+sample).encode()):
                    self.assertEqual(comment_access.load(),sample)
            os.environ["PYA_YOUTUBE_PUBLIC_KEY"]="y"*24
            self.assertEqual(comment_access.load(),"y"*24)
            os.environ["UCA_YOUTUBE_PUBLIC_KEY"]="z"*24
            self.assertEqual(comment_access.load(),"z"*24)

    def test_existing_calendar_uids_stay_stable(self):
        from ultimate_channel_agent import agenda
        card=dict(id="a"*32,title="Draft",format="long",stage="idea",slot={"at":2000000000})
        cards=[card,dict(card,id="b"*32,calendar_uid_version=2)]
        events=agenda.agenda(cards,"UTC","UTC",1900000000)
        body=agenda.calendar(events,1900000000,1)
        self.assertIn("UID:"+card["id"]+"@pya.local",body)
        self.assertIn("UID:"+cards[1]["id"]+"@ultimate-channel-agent.local",body)

    def test_existing_sign_in_shortcut_survives_rename(self):
        import os
        from tempfile import TemporaryDirectory
        from ultimate_channel_agent import login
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
        with patch.object(sys,"argv",["tools/agent.py",*args]),patch.object(sys,"stdout",new_callable=io.StringIO) as out,\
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
        from ultimate_channel_agent import VERSION,WORKER_COMPATIBLE
        root=Path(__file__).resolve().parents[1]
        for extra in ("",".fa"):
            text=(root/("README"+extra+".md")).read_text(encoding="utf-8")
            releases=(root/"docs"/("CHANGELOG"+extra+".md")).read_text(encoding="utf-8")
            self.assertIn(VERSION,releases[:250].translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹","0123456789")))
            self.assertIn("docs/CHANGELOG"+extra+".md",text)
            links=re.findall(r"\]\(([^ )]+\.cmd)\)",text)
            self.assertEqual(set(links),{"Start.cmd"})
            self.assertTrue((root/"Start.cmd").is_file())
            self.assertNotIn("tools/optional/",text)
            guide=root/"docs"/("GUIDE"+extra+".md")
            self.assertIn("]("+guide.relative_to(root).as_posix()+"#optional-tools)",text)
            details=guide.read_text(encoding="utf-8")
            self.assertIn('id="optional-tools"',details)
            modes=re.findall(r"\]\(([^ )]+\.cmd)\)",details)
            for name in ("Start-Demo.cmd","Start-Review.cmd","Start-Local-Models.cmd"):
                self.assertIn("../tools/optional/"+name,modes)
            for path in modes:
                self.assertTrue((guide.parent/path).is_file(),path)
        self.assertIn("1.19.0",WORKER_COMPATIBLE)
        self.assertIn("1.114.0",WORKER_COMPATIBLE)
        self.assertNotIn("1.115.0",WORKER_COMPATIBLE)
        self.assertIn(VERSION,WORKER_COMPATIBLE)
        self.assertNotIn("1.20.0",WORKER_COMPATIBLE)
