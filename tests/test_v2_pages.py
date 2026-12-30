"""Read-only acquisition tested with deterministic, offline transports."""
import io
from unittest import TestCase
from unittest.mock import patch
import test_agent
from ultimate_channel_agent import paging, google, sync_service


class Acquisition(TestCase):
    def test_paged_video_reports(self):
        for count in (0,1,199,200,201,481,2500):
            offsets=[]
            def query(dimensions, fields, **options):
                self.assertEqual(options["maxResults"],200)
                start=options.get("startIndex",1)-1
                offsets.append(start)
                return [{"video":str(k).zfill(11),"views":count-k} for k in range(start,min(count,start+200))]
            result=sync_service.top_videos({},query,[])
            self.assertEqual(offsets,list(range(0,count+1,200)))
            self.assertEqual(len(result),count)

    def test_overlap_limit_and_late_error(self):
        page=[{"video":str(k)} for k in range(200)]
        with self.assertRaisesRegex(ValueError,"Overlapping"):
            paging.video_rows(lambda **options:page)
        with patch.object(paging,"VIDEO_MAX_PAGES",1),self.assertRaisesRegex(ValueError,"shorter interval"):
            paging.video_rows(lambda **options:page)
        def unstable(*args,**kw):
            if "startIndex" in kw:raise google.GoogleError(400,"videos")
            return page
        with self.assertRaisesRegex(ValueError,"Next page"):
            sync_service.top_videos({},unstable,[])

    def test_threads_are_private_and_scoped(self):
        def read(endpoint,**params):
            if endpoint.endswith("commentThreads"):
                if params.get("pageToken"):
                    return {"items":[]}
                return {"nextPageToken":"a","items":[{"snippet":dict(totalReplyCount=2,topLevelComment=dict(
                    id="p",snippet=dict(textDisplay="why?",authorDisplayName="private")))}]}
            self.assertEqual(params["parentId"],"p")
            if params.get("pageToken"):
                return dict(items=[dict(id="r2",snippet=dict(parentId="p",textDisplay="two"))])
            return dict(nextPageToken="x",items=[dict(id="r1",snippet=dict(parentId="p",textDisplay="one"))])
        report=paging.conversations(read,"a"*11)
        self.assertEqual(report["calls"],4)
        self.assertFalse(report["partial"])
        self.assertEqual(report["threads"],[dict(text="why?",replyCount=2,replies=["one","two"])])
        self.assertNotIn("private",str(report))
        report=paging.conversations(read,"a"*11,pages=2,budget=3)
        self.assertTrue(report["partial"])
        self.assertEqual(report["replies"],1)
        self.assertEqual(report["calls"],3)

    def test_public_read_transport(self):
        with patch("ultimate_channel_agent.comment_access.load",return_value="fixture"),patch.object(google,"build_opener") as client:
            client.return_value.open.return_value.__enter__.return_value=io.BytesIO(b'{}')
            google.request(google.DATA+"comments",dict(parentId="p",pageToken="x",fields="author"),"token")
            req=client.return_value.open.call_args.args[0]
            self.assertEqual(req.get_method(),"GET")
            self.assertFalse(req.has_header("Authorization"))
            self.assertIn("pageToken=x",req.full_url)
            for s in ("fixture","author","token"):self.assertNotIn(s,req.full_url)
            with self.assertRaises(ValueError):google.request(google.DATA+"comments",dict(parentId="../a"))
            client.return_value.open.assert_called_once()

    def test_repeated_token_and_wrong_video(self):
        with self.assertRaisesRegex(ValueError,"Repeated"):
            paging.conversations(lambda *a,**q:dict(nextPageToken="x"),"a"*11)
        with self.assertRaisesRegex(ValueError,"Unexpected"):
            paging.conversations(lambda *a,**q:dict(items=[dict(snippet=dict(videoId="b"*11))]),"a"*11)
