from unittest import TestCase,skipUnless
from unittest.mock import patch
import os,io,zipfile,base64
import test_v2_assistant as helper
from ultimate_channel_agent import maintenance as ops,base,vault,metrics,assistant_lab as assistant


class Operations(TestCase):
    def setUp(self):
        helper.Assistant.setUp(self)
        self.root=base.profile_dir("lab")
    def test_move(self):
        base.save(self.root/"youtube-state.json",dict(private=True))
        base.save(self.root/"pulse.json",dict(runtime=dict(session="fixture")))
        (self.root/"test.tmp").write_bytes(b"abc")
        self.assertEqual(ops.storage(self.p)["temporary"],3)
        data=ops.serialize(self.p)
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            self.assertNotIn("youtube-state.json",z.namelist())
            self.assertNotIn("pulse.json",z.namelist())
        ops.import_copy(data,"imported")
        self.assertEqual(metrics.history(base.get_profile("imported"))[0]["items"],self.window["items"])
        with self.assertRaises(ValueError):ops.import_copy(data,"imported")
        self.assertEqual(ops.serialize(self.p)[:2],b"PK")
    def test_bad_path(self):
        raw=io.BytesIO()
        with zipfile.ZipFile(raw,"w") as z:z.writestr("../test","{}")
        with self.assertRaises(ValueError):ops.import_copy(raw.getvalue(),"new")
        self.assertFalse(base.profile_dir("new").exists())
    def test_limits(self):
        ops.reserve(True)
        self.assertFalse(ops.budget_path().exists())
        ops.set_budget(dict(maxCalls="3",maxSearch="1"))
        ops.reserve(True)
        with self.assertRaises(ValueError):ops.reserve(True)
        ops.reserve(False)
        ops.reserve(False)
        with self.assertRaises(ValueError):ops.reserve(False)
        self.assertEqual(ops.get_budget()["calls"],3)
    @skipUnless(os.name=="nt","DPAPI requires Windows")
    def test_dpapi(self):
        now=1798459200
        ops.tick(self.p,now)
        self.assertFalse(ops.path(self.p).exists())
        ops.run(self.p,dict(op="auto",enable=True),self.window)
        ops.tick(self.p,now)
        target=self.root/"protected"/ops.record(self.p)["lastName"]
        raw=target.read_bytes()
        self.assertNotIn(b"Studio",raw)
        ops.import_copy(vault.transform(base64.b64decode(raw),True),"recovery")
        ops.tick(self.p,now+7200)
        self.assertEqual(len(list(target.parent.glob("*.uca"))),1)
        ops.tick(self.p,now+90000)
        self.assertEqual(len(list(target.parent.glob("*.uca"))),2)
        ops.run(self.p,dict(op="auto",enable=False),self.window)
        ops.tick(self.p,now+180000)
        self.assertEqual(len(list(target.parent.glob("*.uca"))),2)
    def test_reports(self):
        day=dict(day=self.window["end"],views=70,subscribersGained=4,subscribersLost=2)
        rpt=ops.status(self.p,dict(self.window,daily=[day]))
        self.assertEqual(rpt["periods"][0]["net"],2)
        self.assertIsNone(rpt["periods"][1]["views"])
        self.assertIn("partial",rpt["alerts"])

    def test_resume_requires_online(self):
        from ultimate_channel_agent import sync_service as service,connection
        with patch.object(connection,"status",return_value=dict(connected=True)),patch.object(service,"_refresh",side_effect=OSError("interrupted")):
            with self.assertRaises(OSError):service.refresh(self.p,days=7,compare=True)
        ticket=ops.status(self.p,self.window)["pending"]
        self.assertTrue(ticket)
        with patch.object(service,"refresh") as retry:
            with self.assertRaises(ValueError):ops.run(self.p,dict(op="retry",ticket=ticket),self.window)
            with self.assertRaises(ValueError):ops.run(self.p,dict(op="retry",ticket="x",online=True),self.window)
            retry.assert_not_called()
        with patch.object(connection,"status",return_value=dict(connected=True)),patch.object(service,"_refresh",return_value={}) as fetch:
            ops.run(self.p,dict(op="retry",ticket=ticket,online=True),self.window)
            fetch.assert_called_once_with(self.p,days=7,compare=True,start="",end="")
        self.assertIsNone(ops.status(self.p,self.window)["pending"])
