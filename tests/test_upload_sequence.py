"""Temporal batches match evidence type and format, with explicit gaps."""
from unittest import TestCase
from unittest.mock import patch
from test_production import kit
from ultimate_channel_agent import performance,upload_sequence as seq


def sample(i,n,kind="short",src="studio",state="exact"):
    return dict(id=str(i),published=100+i,format=kind,title="Row "+str(i),milestones={"24":dict(state=state)},
                measures=[dict(hours=24,views=n,source=src,approx=state=="near")])


class Series(TestCase):
    def setUp(self):
        self.rows=[sample(i,n) for i,n in enumerate([1,1,1,2,20,20,20,9,10,11])]

    def test_equal_counts_and_latest_evidence(self):
        report=seq.report([self.rows[0],*reversed(self.rows)])
        self.assertEqual(len(report),1)
        small,large=report[0]["pairs"]
        self.assertEqual((small["prior"]["median"],small["recent"]["median"],small["above"]),(20,10,0))
        self.assertEqual((large["prior"]["median"],large["recent"]["median"],large["above"]),(1,11,5))
        self.assertEqual(large["prior"]["ids"],list("01234"))
        self.assertEqual(large["recent"]["ids"],list("56789"))
        self.assertEqual(seq.brief(report)[0]["comparisons"][0]["n"],3)

    def test_split_sources_skipped_gaps_and_unknowns(self):
        rows=self.rows+[sample(10,555,state="near"),sample(11,222,src="api"),sample(12,99,kind="long")]
        rows[6]["published"]=None
        rows[7]["milestones"]["24"]["state"]="conflict"
        series=seq.report(rows)[0]
        self.assertEqual((series["total"],len(series["pairs"])),(8,1))
        pair=series["pairs"][0]
        self.assertEqual((pair["newer"],pair["between"]),(2,1))
        self.assertNotIn("7",pair["recent"]["ids"])
        self.assertFalse(seq.report(rows[-6:]))

    def test_tied_cutoff_withheld_and_zero_median(self):
        self.rows[5]["published"]=self.rows[4]["published"]
        self.assertEqual([x["size"] for x in seq.report(self.rows)[0]["pairs"]],[3])
        self.rows[3]["published"]=self.rows[4]["published"]
        self.assertEqual(seq.report(self.rows),[])
        rows=[sample(i,0) for i in range(6)]
        self.assertIsNone(seq.report(rows)[0]["pairs"][0]["ratio"])

    def test_measurement_ratios_do_not_pool_sources(self):
        videos={v["id"]:v for v in self.rows}
        points={k:{"24":dict(seconds=86400,views=5,approximate=False,source="one" if int(k)<3 else "two")}
                for k in videos}
        with patch.object(kit,"library",return_value=([],videos)),patch.object(performance,"checkpoints",return_value=points):
            result={v["id"]:v["measures"][0] for v in kit.results(dict(channel_id="test"),[],90000)}
        self.assertEqual((result["0"]["n"],result["0"]["median"]),(2,None))
        self.assertEqual((result["9"]["n"],result["9"]["median"]),(6,5))
