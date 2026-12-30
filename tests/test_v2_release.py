"""Offline release checks. Temporary prefixes including spaces, distinct homes, no account."""
from datetime import date,timedelta
from pathlib import Path
import tempfile,unittest,os,zipfile,subprocess,sys
from unittest.mock import patch
import test_agent
from tools import local_release
from ultimate_channel_agent import channel_lab,assistant_lab,base,google,market,craft,poker_topics,radar


class Release(unittest.TestCase):
    def test_release(self):
        with tempfile.TemporaryDirectory(prefix="uca release ") as work:
            folder=Path(work)
            (folder/"v1.107.0").mkdir()
            (folder/"v1.107.0"/"sentinel").write_bytes(b"keep")
            copy=local_release.install(folder)
            self.assertEqual((copy/local_release.OCR_HELPER.relative_to(local_release.ROOT)).read_bytes(),
                             local_release.OCR_HELPER.read_bytes())
            with self.assertRaises(ValueError):local_release.install(folder)
            self.assertEqual((folder/"v1.107.0"/"sentinel").read_bytes(),b"keep")
            home=folder/"channel files"
            env={**os.environ,"UCA_HOME":str(home),"PYTHONUTF8":"1"}
            env.pop("PYA_HOME",None)
            def run(*cmd):
                return subprocess.run([sys.executable,"-B",*cmd],cwd=copy,capture_output=True,env=env,check=True)
            self.assertEqual({p.name for p in copy.iterdir() if p.is_file()},
                             {"Start.cmd","README.md","README.fa.md","AGENTS.md","LICENSE"})
            if os.name=="nt":
                result=subprocess.run([os.environ["COMSPEC"],"/d","/c","Start.cmd","--help"],
                                      cwd=copy,env=env,capture_output=True,timeout=30,check=True)
                self.assertIn(b"--no-browser",result.stdout)
                self.assertFalse(home.exists())
            self.assertIn(local_release.VERSION.encode(),run("tools/agent.py","--version").stdout)
            run("tools/uca.py","seed")
            self.assertTrue((home/"channels"/"demo"/"profile.json").is_file())
            self.assertIn(b"demo",run("tools/agent.py","dashboard","-p","demo","--brief").stdout)
            self.assertEqual([p.name for p in (home/"channels").iterdir()],["demo"])
            n=local_release.package(folder/"bundle.zip")
            with zipfile.ZipFile(folder/"bundle.zip") as z:
                self.assertEqual(n,len(z.namelist()))
                self.assertFalse(any("ultimate-channel-agent-private" in s or "pya-private" in s or "/windows/" in s or s.endswith(".uca") for s in z.namelist()))
                self.assertTrue(any(s.endswith("assistant.js") for s in z.namelist()))
                self.assertTrue(any(s.endswith("/assets/poker_cover.js") for s in z.namelist()))
                self.assertEqual([Path(s).name for s in z.namelist() if s.endswith(".cjs")],["vision-ocr.cjs"])
    def test_rules(self):
        self.assertTrue(local_release.FORBIDDEN.search(b"AIza"+b"0"*35))
        self.assertTrue(local_release.FORBIDDEN.search(b"1//"+b"0"*34))
        self.assertTrue(local_release.FORBIDDEN.search(b"C:" + b"\\Users\\fixture\\data"))
        self.assertGreater(len(poker_topics.POKER),2)
        clean,aliases=radar.vocabulary(False,[],"fa")[:2]
        self.assertFalse(clean)
    def test_supplement(self):
        w=dict(channel_id="x",source="api",api_version=1,start="2026-01-01",end="2026-01-04",daily=[])
        def row(day,total):return dict(day="2026-01-0"+str(day),subscribersGained=2,subscribersLost=1,views=total)
        rows=[dict(w,daily=[row(1,320),row(2,150)]),dict(w,daily=[row(2,151)]),
                dict(w,source="csv",daily=[row(3,303)]),dict(w,channel_id="other",daily=[row(4,404)])]
        result,details=channel_lab.fill_days(w,rows)
        self.assertFalse(w["daily"])
        self.assertEqual(result["daily"],[row(1,320)])
        self.assertEqual(details["conflicts"],["2026-01-02"])
    def test_draft(self):
        with tempfile.TemporaryDirectory() as tmp,patch.object(base,"HOME",Path(tmp).resolve()):
            p=base.set_profile("lab",dict(channel_id=test_agent.CID,name="Demo"),True)
            updated=assistant_lab.update(p,dict(op="resume",tab="craft",values=dict(Facts="local",secret="skip"),revision=0),assistant_lab.memory(p))
            self.assertNotIn("secret",updated["resume"]["values"])
            self.assertEqual(assistant_lab.memory(p)["resume"]["values"]["Facts"],"local")
            self.assertNotIn("resume",assistant_lab.update(p,dict(op="resume",clear=True,revision=1),updated))
            with self.assertRaises(ValueError):assistant_lab.update(p,dict(op="widgets",order=["junk"],revision=2),updated)
    def test_poker_cover_resume_only_saves_text_and_layout(self):
        with tempfile.TemporaryDirectory() as tmp,patch.object(base,"HOME",Path(tmp).resolve()):
            p=base.set_profile("lab",dict(channel_id=test_agent.CID,name="Demo"),True)
            fields=dict(CoverMode="poker",PcTitle="کدام دست؟",PcLead="مثال",PcHand="J♥ 10♥",
                        PcBoard="7D ۶H ۲S",PcMark="DM",PcName="Studio",PcFormat="tall")
            extras=dict(PcImage="not saved",PcPrompt="not saved",PcLogo="not saved",Narration="not saved")
            state=assistant_lab.update(p,dict(op="resume",tab="covers",revision=0,values={**fields,**extras}),assistant_lab.memory(p))
            self.assertEqual(assistant_lab.memory(p)["resume"]["values"],fields)
            with self.assertRaises(ValueError):
                assistant_lab.update(p,dict(op="resume",tab="covers",revision=1,values={**fields,"PcTitle":"X"*61}),state)
            self.assertEqual(assistant_lab.memory(p)["resume"]["values"],fields)
            old=assistant_lab.update(p,dict(op="resume",tab="covers",revision=1,values=dict(CaptionA="test",PcTitle="hidden")),state)
            self.assertEqual(old["resume"]["values"],dict(Headline="",CaptionA="test",CaptionB="",Narration=""))
    def test_multiple_industries(self):
        for topic in ["نور", "الفبای موسیقی","Baking","Gardening","Photography","Svensk historia"]:
            p=dict(base.profile_defaults("lab"),lang="en" if topic.isascii() else "fa")
            r=craft.craft(p,None,dict(sample="",notes=""),dict(subject=topic,facts="Sample one.\nSample two."))
            self.assertTrue(all(topic in d["hook"] for d in r["drafts"]))
            self.assertFalse(any("poker" in d["text"].lower() or "پوکر" in d["text"] for d in r["drafts"]))
