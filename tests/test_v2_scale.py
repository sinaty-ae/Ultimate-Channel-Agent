"""Repeatable local calculation scale checks. No external benchmarks or analytics access."""
from time import perf_counter
from unittest import TestCase
import json
import test_agent
from ultimate_channel_agent import channel_lab,assistant_lab as lab,craft


def sample(size):
    items=[dict(id=str(n).zfill(11),title=("درس نور و پنجره " if n%2 else "طراحی تصویر ")+str(n),
                views=n+50,gained=n%12,format="short" if n%2 else "long",
                published="2025-01-03",ctr=1+n%5,impressions=200+n,avg_pct=30+n%40)
           for n in range(size)]
    return dict(items=items,channel_id=test_agent.CID,start="2026-01-01",end="2026-01-28",source="csv")


def bench(size):
    w=sample(size)
    start=perf_counter()
    a=channel_lab.analyze(w,None)
    refs=lab.archive_search(w,"نور")
    opts=craft.strategy(dict(plans=[]),w)
    return dict(rows=size,ms=round(1000*(perf_counter()-start),1),views=a["views"],refs=len(refs),
                controls=len(opts["options"]),payload=len(json.dumps(a).encode()))


class Scale(TestCase):
    def test_scales(self):
        for size in (100,1000,10000):
            with self.subTest(rows=size):
                r=bench(size)
                self.assertEqual(r["views"],size*50+size*(size-1)//2)
                self.assertEqual(r["refs"],6)
                self.assertLessEqual(r["controls"],1500)
                self.assertLess(r["payload"],50000)


if __name__=="__main__":
    for n in (100,1000,10000):print(json.dumps(bench(n)))
