"""Destructive cases are restricted to the test fixture's disposable fake channel."""
from unittest import TestCase
from unittest.mock import patch
from copy import deepcopy
from pathlib import Path
import test_production as fixtures
from ultimate_channel_agent import production,board_recovery,base,revisions


class Restore(TestCase):
    def setUp(self):
        lab=fixtures.Work()
        self.addCleanup(lab.doCleanups)
        lab.setUp()
        self.assertEqual(lab.p["slug"],"lab")
        self.lab=lab
        self.p=lab.p
        lab.update("new",fields=lab.fields)
        lab.update("edit",fields=dict(lab.fields,title="Later title"))
        self.board=production.book(self.p)
        self.key=lab.update("backup")["copy"]
        self.dest=production.path(self.p)
        self.copy=production.snapshot_dir(self.p)/(self.key+".json")
        self.raw=b"broken\xff"
        self.dest.write_bytes(self.raw)

    def call(self,op="preview",**kw):
        args=dict(channel_id=self.p["channel_id"],copy=self.key,op=op)
        args.update(kw)
        return self.lab.call("production_rescue",**args)

    def test_explicit_recovery_only(self):
        alert=self.lab.call("production")
        self.assertTrue(alert["rescue"])
        self.assertEqual(alert["keys"],[self.key])
        preview=self.call()
        self.assertEqual(preview["titles"],["Later title"])
        self.assertEqual(self.dest.read_bytes(),self.raw)
        for args in (dict(proof="wrong",confirmed=True),dict(proof=preview["proof"]),dict(channel_id="foreign"),
                dict(copy="../other"),dict(online=True)):
            with self.assertRaises(ValueError):self.call("restore",**args)
        with self.assertRaises(ValueError):self.lab.update("new",fields=self.lab.fields)
        self.assertEqual(self.dest.read_bytes(),self.raw)
        result=self.call("restore",confirmed=True,proof=preview["proof"])
        self.assertEqual(Path(result["preserved"]).read_bytes(),self.raw)
        db=production.book(self.p)
        self.assertEqual(db["cards"],self.board["cards"])
        self.assertEqual(db["history"],self.board["history"])
        self.assertGreater(db["revision"],self.board["revision"])
        with self.assertRaises(ValueError):self.call("restore",confirmed=True,proof=preview["proof"])
        self.assertFalse(self.lab.lab.calls)

    def test_preview_stale_or_failed_replace(self):
        preview=self.call()
        base.save(self.dest,"changed garbage")
        with self.assertRaises(ValueError):self.call("restore",confirmed=True,proof=preview["proof"])
        preview=self.call()
        with patch.object(base,"save",side_effect=OSError("disk")):
            with self.assertRaises(OSError):self.call("restore",confirmed=True,proof=preview["proof"])
        self.assertEqual(self.dest.read_bytes(),b"changed garbage")
        self.assertEqual(len(list(self.copy.parent.glob("original-*.bin"))),1)

    def test_wrong_profile_or_newer_version_cannot_be_replaced(self):
        for db in (dict(self.board,schema=2),dict(self.board,channel="different"),dict(self.board,slug="other")):
            base.save(self.dest,db)
            with self.assertRaises(ValueError):self.lab.call("production")
            with self.assertRaises(ValueError):self.call()
            self.assertEqual(base.read(self.dest),db)

    def test_malformed_nested_records(self):
        for bad in (dict(track={}),dict(slot=dict(at=5)),dict(trial=dict(at=5)),dict(stage="linked"),dict(id="bad")):
            row=deepcopy(self.board)
            row["cards"][0].update(bad)
            with self.assertRaises(board_recovery.Damaged):board_recovery.validate(self.p,row)
        invalid=deepcopy(self.board)
        invalid["history"][self.lab.card][0]["card"].update(track={"mode":"vtt"})
        base.save(self.dest,invalid)
        self.assertTrue(self.lab.call("production")["rescue"])
        # Even with an internally consistent digest, malformed history must be rejected.
        data=base.read(self.copy)
        data.update(board=invalid,digest=revisions.fingerprint(invalid))
        base.save(self.copy,data)
        with self.assertRaises(ValueError):self.call()
        self.assertEqual(base.read(self.dest),invalid)
