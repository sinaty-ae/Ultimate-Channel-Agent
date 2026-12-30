from contextlib import redirect_stdout,redirect_stderr
from io import StringIO
import json
import sys
from unittest import TestCase
from unittest.mock import patch
import test_phase12 as fixtures
from ultimate_channel_agent import cli,base


class SavedReports(TestCase):
    def setUp(self):
        lab=fixtures.Release()
        lab.setUp()
        self.addCleanup(lab.doCleanups)
        self.old=lab.write(300)
        self.new=lab.write(380)
        self.root=lab.root
        self.p=lab.p

    def run_local(self,action,*args):
        buf=StringIO()
        with patch.object(sys,"argv",["tools/agent.py",action,"-p","lab","--brief",*args]),redirect_stdout(buf),redirect_stderr(StringIO()),patch.object(base,"save",side_effect=AssertionError):
            cli.main()
        return json.loads(buf.getvalue())

    def test_brief_has_no_workspace_or_titles(self):
        data=self.run_local("dashboard")
        self.assertNotIn("workspace",data)
        self.assertNotIn("Local title",json.dumps(data))
        self.assertNotIn("linked",data)
        self.assertEqual(data["period"]["versions"],1)
        self.assertEqual(data["period"]["totals"]["views"],380)

    def test_latest_revision(self):
        data=self.run_local("compare_revision")
        self.assertEqual(data["changes"],1)
        self.assertEqual(data["summary"][0]["delta"],80)
        with self.assertRaises(SystemExit):self.run_local("compare_revision","--expected","old")

    def test_group_options(self):
        result=self.run_local("production_groups","--matched","--group-by","manual","--minimum-views","100")
        self.assertEqual(result["preset"],"manual")
        self.assertTrue(result["matched"])
        self.assertEqual(result["floor"],100)
        self.assertNotIn("Local title",json.dumps(result))
        self.assertNotIn("basis",result)
        for action,args in [("dashboard",["--matched"]),("compare_revision",["--online"]),
                            ("production_groups",["--online"]),("production_groups",["--window","wrong"])]:
            with self.assertRaises(SystemExit):self.run_local(action,*args)
