from unittest import TestCase
import test_production
from ultimate_channel_agent import idea_compare as compare


def video(vid,views=5,cid="a",band="8-30",fmt="short",match="title",reason="ok"):
    return dict(id=vid,cid=cid,channel="Identical name",views=views,title=vid,format=fmt,
                reason=reason,band=band,match=match)


def idea(key,*rows):
    return dict(key=key,topic=key,opportunity=50,coverage="missing",evidence=dict(examples=list(rows)))


class Pair(TestCase):
    def test_shared_ids_removed_and_context_never_paired(self):
        a=idea("a",video("common"),video("common"),video("no",match="context"))
        b=idea("b",video("common"),video("b"))
        out=compare.pair(a,b,"short")
        self.assertEqual(len(out["shared"]),1)
        self.assertEqual((out["left"]["direct"],out["left"]["unique"],out["right"]["unique"]),(1,0,1))
        self.assertEqual(out["state"],"none")
        self.assertEqual(out["groups"],[])

    def test_keyed_by_channel_age_and_format(self):
        a=idea("a",video("a",0),video("a2",4),video("a3",cid="b"),video("a4",cid="b",band="31-90"))
        b=idea("b",video("b1",fmt="long"),video("b2",band="31-90"),video("b3",cid="b",reason="small"))
        self.assertEqual(compare.pair(a,b,"short")["state"],"none")
        b["evidence"]["examples"].extend([video("b4"),video("b5",cid="b",band="31-90")])
        out=compare.pair(a,b,"short")
        self.assertEqual((out["state"],out["channels"]),("several",2))
        self.assertEqual(out["groups"][0]["left"]["median"],2)
        self.assertEqual(out["left"]["paired"],3)
        self.assertEqual(compare.pair(a,b,"long")["state"],"none")

    def test_preferences_and_stale_request(self):
        a=idea("a",video("a"))
        b=idea("b",video("a"))
        c=idea("c",video("c"))
        rows=[a,b,c]
        choices=compare.options(rows)
        self.assertEqual([x["key"] for x in choices["short"]["a"]],["c","b"])
        self.assertFalse(choices["long"]["a"])
        for request in [dict(left="a",right="b",digests=[]),dict(left="a",right="a"),
                        dict(left="a",right="c",format="all"),dict(left="a",right="missing")]:
            with self.assertRaises(ValueError):compare.compare(rows,request)
