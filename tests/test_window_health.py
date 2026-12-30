from copy import deepcopy
from unittest import TestCase
from unittest.mock import patch
import test_production as fixtures
from ultimate_channel_agent import metrics,base,revisions,connection


class PeriodInventory(TestCase):
    def setUp(self):
        lab=fixtures.Work()
        self.addCleanup(lab.doCleanups)
        lab.setUp()
        self.p,self.w,self.call=lab.p,lab.w,lab.call
        self.root=base.profile_dir("lab")/"windows"
        no_connection=patch.object(connection,"status",return_value=None)
        no_connection.start()
        self.addCleanup(no_connection.stop)

    def test_partial_and_changed_selection(self):
        (self.root/"partial.json").write_bytes(b'{"private":"not-for-ui"')
        base.save(self.root/"wrong.json",dict(self.w,channel_id="other"))
        base.save(self.root/"reversed.json",dict(self.w,start="2027-01-02",end="2027-01-01"))
        base.save(self.root/"odd.json",dict(self.w,items=[dict(self.w["items"][0],views=True)]))
        base.save(self.root/"broken.json",dict(self.w,breakdowns={"x":3}))
        before={x.name:x.read_bytes() for x in self.root.iterdir()}
        with patch.object(base,"save",side_effect=AssertionError):
            health=self.call("period_status")
            self.assertEqual(health["available"],2)
            self.assertEqual({i["reason"] for i in health["unavailable"]},{"unreadable","channel","dates","rows","shape"})
            self.assertNotIn("not-for-ui",str(health))
            with self.assertRaises(ValueError):self.call("dashboard",window="gone")
            desk=self.call("dashboard",window="gone",allow_fallback=True)
            self.assertTrue(desk["periods"]["selection_missing"])
            self.assertEqual(desk["report"]["key"],metrics.window_key(self.w))
        self.assertEqual(before,{x.name:x.read_bytes() for x in self.root.iterdir()})

    def test_duplicate_keys_do_not_win_an_arbitrary_tie(self):
        other=deepcopy(self.w)
        other["items"][0]["views"]+=10
        base.save(self.root/"copy.json",other)
        self.assertEqual(len(metrics.history(self.p)),1)
        self.assertNotEqual(metrics.window_key(metrics.history(self.p)[0]),metrics.window_key(self.w))
        desk=self.call("dashboard")
        self.assertNotEqual(desk["report"]["key"],metrics.window_key(self.w))
        self.assertEqual([x["reason"] for x in desk["periods"]["unavailable"]],["duplicate","duplicate"])

    def test_all_unavailable(self):
        for name in ("period.json","0.json"):base.save(self.root/name,[])
        desk=self.call("dashboard")
        self.assertIsNone(desk["report"])
        self.assertEqual(desk["periods"]["available"],0)

    def test_invalid_prior_not_replaced(self):
        path=revisions.target(self.p,self.w)
        for text in ("null","[]","{}"):
            path.write_text(text)
            with self.assertRaises(ValueError):revisions.commit(self.p,[(path,self.w)])
            self.assertEqual(path.read_text(),text)

    def test_partial_legacy_rows_are_readable(self):
        base.save(self.root/"period.json",dict(self.w,items=[dict(id="abc",title="Test",format="long",views=1)]))
        desk=self.call("dashboard")
        self.assertEqual(desk["periods"]["available"],2)
        self.assertIsNone(desk["report"]["groups"]["long"]["stats"]["gained"])
