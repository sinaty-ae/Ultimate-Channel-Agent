"""Private partial edits, isolated from the real board and other profiles."""
from unittest import TestCase
from unittest.mock import patch
import test_production as fixtures
from ultimate_channel_agent import production,scratchpad,base


class Scratch(TestCase):
    def setUp(self):
        self.lab=fixtures.Work()
        self.addCleanup(self.lab.doCleanups)
        self.lab.setUp()
        self.p=self.lab.p

    def request(self,op="save",x=None,**kw):
        args=dict(expected=self.lab.rev,channel_id=self.p["channel_id"],revision=0,id=self.lab.card,
                  fields=dict(script="   line one\n\n",format="long",captions=True,reviewed=True))
        if x:args.update(key=x["key"],revision=x["revision"])
        args.update(kw)
        return self.lab.call("production_scratch",op=op,**args)

    def test_partial_text_preserved_without_approval(self):
        x=self.request()["current"]
        self.assertEqual(self.lab.call("production")["scratch"]["items"],[x])
        self.assertEqual(x["mode"],"new")
        result=self.request("load",x)["fields"]
        self.assertEqual(result["title"],"")
        self.assertEqual(result["script"],"   line one\n\n")
        self.assertFalse(result["reviewed"] or result["captions"])
        self.assertFalse(production.path(self.p).exists())
        self.assertFalse(self.lab.lab.calls)

    def test_parallel_revisions_and_limits(self):
        x=self.request()["current"]
        y=self.request(x=x,fields=dict(title="two",format="short"))["current"]
        for invalid in [dict(x=x),dict(x=x,op="remove",confirmed=True),dict(op="remove",x=y),
                        dict(fields=dict(format="long")),dict(fields=dict(title="a"*201,format="long")),
                        dict(channel_id="foreign"),dict(online=True),dict(revision=False)]:
            with self.assertRaises(ValueError):self.request(**invalid)
        with patch.object(scratchpad,"LIMIT",1):
            with self.assertRaises(ValueError):self.request()
        self.assertEqual(self.request("load",y)["fields"]["title"],"two")
        self.assertEqual(self.request("remove",y,confirmed=True)["listing"]["items"],[])

    def test_concurrent_board_change_opens_separately(self):
        lab=self.lab
        lab.update("new",fields=lab.fields)
        x=self.request()["current"]
        self.assertEqual(self.request("load",x)["id"],lab.card)
        initial=lab.rev
        lab.update("edit",fields=dict(lab.fields,title="other"))
        result=self.request("load",x)
        self.assertEqual(result["meta"]["mode"],"fork")
        self.assertIsNone(result["id"])
        self.assertEqual(self.request(expected=initial)["current"]["mode"],"fork")
        self.assertEqual(lab.call("production")["cards"][0]["title"],"other")
        self.assertEqual(lab.call("production")["revision"],initial+1)

    def test_bad_store_not_overwritten(self):
        path=scratchpad.path(self.p)
        base.save(path,"bad")
        self.assertTrue(self.lab.call("production")["scratch"]["error"])
        with self.assertRaises(ValueError):self.request()
        self.assertEqual(path.read_text(),"bad")

    def damaged(self):
        file=scratchpad.path(self.p)
        a=self.request()["current"]
        b=self.request()["current"]
        data=base.read(file)
        data["items"][b["key"]]["at"]="yesterday"
        base.save(file,data)
        return a,file,file.read_bytes()

    def test_partial_recovery_requires_proof_and_preserves_input(self):
        a,file,raw=self.damaged()
        q=self.lab.call("production")["scratch"]["preview"]
        self.assertEqual((q["kept"],q["skipped"]),(1,1))
        for args in [{},{"proof":q["proof"]},{"confirmed":True,"proof":"stale"},{"confirmed":True,"proof":q["proof"],"channel_id":"other"}]:
            with self.assertRaises(ValueError):self.request("recover",**args)
        self.assertEqual(file.read_bytes(),raw)
        result=self.request("recover",confirmed=True,proof=q["proof"])
        self.assertEqual(base.Path(result["preserved"]).read_bytes(),raw)
        self.assertEqual(self.lab.call("production")["scratch"]["items"],[a])
        self.assertEqual(self.request("load",a)["fields"]["script"],"   line one\n\n")
        with self.assertRaises(ValueError):self.request("recover",confirmed=True,proof=q["proof"])
        self.assertFalse(production.path(self.p).exists())

    def test_changed_damaged_file_refuses_old_recovery(self):
        _,file,raw=self.damaged()
        q=self.lab.call("production")["scratch"]["preview"]
        file.write_bytes(raw+b" ")
        with self.assertRaises(ValueError):self.request("recover",confirmed=True,proof=q["proof"])
        self.assertEqual(file.read_bytes(),raw+b" ")

    def test_no_partial_recovery_of_unverifiable_files(self):
        _,file,raw=self.damaged()
        bad=base.read(file)
        for obj in [dict(bad,slug="other"),dict(bad,channel="other"),dict(bad,schema=True),
                    "{"*1800+"}"*1800,"["*1800+"]"*1800,"{}"]:
            base.save(file,obj)
            scratch=self.lab.call("production")["scratch"]
            self.assertTrue(scratch["error"])
            self.assertNotIn("preview",scratch)
            with self.assertRaises(ValueError):self.request()
        file.write_bytes(raw)
        from ultimate_channel_agent import rehearsal
        token=rehearsal.ACTIVE.set({})
        try:
            with self.assertRaises(ValueError):scratchpad.recover(self.p)
        finally:rehearsal.ACTIVE.reset(token)
        self.assertEqual(file.read_bytes(),raw)
