"""Keep the whole latest verified receipt even when its count is lower."""
from datetime import datetime,timezone
from unittest import TestCase
from unittest.mock import patch
import test_production as fixtures
from ultimate_channel_agent import base,connection,growth_log


def stamp(t):
    return datetime.fromtimestamp(t,timezone.utc).isoformat(timespec="seconds")


def receipt(t,n,**kw):
    return dict(dict(at=t,points={"1"*11:10},stages=["releases"],requests=dict(data=1,analytics=0),
                     current=dict(at=t,subscribers=n,videos=4,views=200)),**kw)


class Counters(TestCase):
    def setUp(self):
        lab=fixtures.Work()
        self.addCleanup(lab.doCleanups)
        lab.setUp()
        self.p=lab.p
        base.save(connection.state_path(self.p),dict(channel_id=self.p["channel_id"],
                  current=dict(at=stamp(120),subscribers=9,videos=2,views=100,extra="not-for-client")))
        self.own=dict(id=self.p["channel_id"],at=100,videos=3,views=110,subs=50)

    def options(self,runs,**kw):
        base.save(growth_log.path(self.p),dict(channel=self.p["channel_id"],runs=runs))
        with patch.object(base,"save",side_effect=AssertionError):
            return connection.observations(self.p,self.own,clock=400,**kw)

    def test_lower_is_current_and_no_fields_blended(self):
        readings=self.options([receipt(175,4),receipt(140,12)])
        self.assertEqual(readings[0],dict(subscribers=4,views=200,videos=4,source="worker",at=stamp(175)))
        self.assertNotIn("extra",readings[1])
        self.assertEqual(connection.status(self.p)["current"],readings[0])
        self.assertEqual(self.options([receipt(175,None)])[0]["subscribers"],None)
        self.assertEqual(self.options([receipt(175,40)],include_worker=False)[0]["source"],"analytics")

    def test_reject_conflicts_future_broken_and_delayed(self):
        r=self.options([receipt(140,8),receipt(150,77),receipt(150,12),receipt(160,False),
                        receipt(170,51,errors=dict(releases="offline")),receipt(401,15),
                        receipt(380,6,current=dict(at=390,views=250,videos=45,subscribers=35))])
        self.assertEqual(r[0]["subscribers"],8)
        self.own.update(at=390,subs=3)
        self.assertEqual(self.options([receipt(360,7)])[0]["source"],"monitor")
        self.own.update(at=410)
        self.assertEqual(self.options([receipt(119,100)])[0]["source"],"analytics")

    def test_unrelated_or_corrupt_worker_never_blocks_refresh(self):
        base.save(growth_log.path(self.p),dict(channel="other",runs=[receipt(175,71)]))
        self.assertEqual(connection.latest(self.p,self.own)["source"],"analytics")
        growth_log.path(self.p).write_text("{")
        self.assertEqual(connection.status(self.p)["current"]["subscribers"],9)
        self.assertEqual(self.options([receipt(120,30)])[0]["subscribers"],9)
