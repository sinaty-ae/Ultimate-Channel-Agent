"""Offline release checks. No external API or private channel data required."""
from pathlib import Path
from unittest.mock import patch
from copy import deepcopy
import json
import datetime as dt
import tempfile
import unittest
from test_connection import CID,VID,Fixture,INTERVAL
from ultimate_channel_agent import app,base,catalog,connection,editor,google,media,metrics,peer_review,revisions,rivals,sync_service,workspace

class Release(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.enterContext(patch.object(base,"HOME",Path(tmp.name).resolve()))
        self.p=base.set_profile("lab",dict(name="Local",channel_id=CID,zone="Europe/Stockholm"),True)
        self.root=base.profile_dir("lab")
        self.request=self.enterContext(patch.object(google,"request",side_effect=AssertionError("network not allowed")))
        self.enterContext(patch.object(sync_service.thumbnails,"enqueue"))
        self.channel=dict(id=CID,statistics=dict(viewCount="500",videoCount="2",subscriberCount="40"))
        self.session=self.enterContext(patch.object(connection,"session",return_value=("only-an-example",self.channel)))
    def run_app(self,action,**kw):
        return app.run("lab",action,kw)
    def write(self,views,source="csv"):
        data=metrics.videos(json.dumps([dict(id=VID,title="Local title",views=views,format="long")]))
        return metrics.archive(self.p,data,"2026-03-16","2026-03-17",source,True)
    def test_select_latest_complete_bound_counters(self):
        when=dt.datetime(2026,1,1,tzinfo=dt.timezone.utc)
        now=int(when.timestamp())
        state=rivals.state(self.p)
        state["own"]=dict(at=now+120,id=CID,name="test",subs=29,views=380,videos=3)
        rivals.save(self.p,state)
        current=dict(at=when.isoformat(),subscribers=32,views=400,videos=3)
        connection.update(self.p,current=current)
        for expected in [29,27]:
            self.assertEqual(self.run_app("dashboard")["connection"]["current"]["subscribers"],expected)
            self.assertEqual(self.run_app("rivals")["channels"][0]["subs"],expected)
            current.update(at=(when+dt.timedelta(seconds=180)).isoformat(),subscribers=27)
            connection.update(self.p,current=current)
        state["own"].update(at=now+190,views=None)
        rivals.save(self.p,state)
        self.assertEqual(self.run_app("rivals")["channels"][0]["subs"],27)
        state["own"].update(views=450,id="UC"+"b"*22)
        rivals.save(self.p,state)
        self.assertEqual(connection.status(self.p)["current"]["subscribers"],27)
        self.assertEqual(connection.read_state(self.p)["current"],current)
    def test_source_separation_and_legacy(self):
        studio=self.write(24,"studio")
        other=self.write(25)
        self.assertNotEqual(metrics.window_key(studio),metrics.window_key(other))
        self.assertEqual(len(metrics.history(self.p)),2)
        self.assertEqual(metrics.snapshot(self.p,metrics.window_key(studio))["groups"]["all"]["stats"]["views"],24)
        with self.assertRaises(ValueError):
            self.run_app("compare",window=metrics.window_key(other),other=metrics.window_key(studio))
        self.write(70,"api")
        self.assertEqual(len({metrics.window_key(x) for x in metrics.history(self.p)}),3)
    def test_partial_days_do_not_replace_complete_downward_revision_allowed(self):
        fixture=Fixture()
        self.request.side_effect=fixture
        def sync():
            return sync_service._refresh(self.p,start=INTERVAL["start"],end=INTERVAL["end"])
        key=sync()["window"]
        before=metrics.snapshot(self.p,key)
        self.assertEqual(before["channel_stats"]["views"],300)
        def request(url,q,token):
            data=fixture(url,q,token)
            if q.get("dimensions")=="day":
                if miss is not None:data["rows"].pop(miss)
                else:data["rows"][0][1]=89
            return data
        self.request.side_effect=request
        for miss in (0,1):
            with self.assertRaisesRegex(ValueError,"complete report"):sync()
            self.assertEqual(metrics.snapshot(self.p,key)["revision"],before["revision"])
        miss=None
        sync()
        after=metrics.snapshot(self.p,key)
        self.assertEqual(after["view_delta"],-1)
        self.assertEqual(after["versions"][0]["id"],before["revision"])
        self.assertEqual(after["channel_stats"]["views"],289)
    def test_missing_breakdowns(self):
        old=dict(api_version=1,daily=[],items=[],unavailable=[])
        self.assertTrue(revisions.regression(old,dict(old,unavailable=["devices"])))
    def test_revision_and_analysis_recovery(self):
        key=metrics.window_key(self.write(700))
        original=metrics.snapshot(self.p,key)
        report=self.run_app("analyze",window=key)
        self.assertEqual(metrics.snapshot(self.p,key)["analysis_state"],"current")
        self.write(600)
        newer=metrics.snapshot(self.p,key)
        self.assertEqual(newer["analysis_state"],"stale")
        self.run_app("analyze",window=key)
        older=metrics.snapshot(self.p,key)["analysis_versions"][0]
        self.assertEqual(self.run_app("past_analysis",window=key,version=older["id"]),report["report"])
        with self.assertRaises(ValueError):
            self.run_app("restore",window=key,version=original["revision"],expected=original["revision"])
        self.run_app("restore",window=key,version=original["revision"],expected=newer["revision"])
        restored=metrics.snapshot(self.p,key)
        self.assertEqual(restored["revision"],original["revision"])
        self.assertEqual(restored["versions"][0]["id"],newer["revision"])
        self.assertEqual(restored["analysis_state"],"stale")
    def test_failed_pair_keeps_both_windows(self):
        records=[self.write(400),self.write(500,"studio")]
        targets=[revisions.target(self.p,r) for r in records]
        incoming=deepcopy(records)
        for r in incoming:r["items"][0]["views"]=20
        save=base.save
        def fail(path,data):
            if path==targets[1]:raise OSError("test")
            save(path,data)
        with patch.object(base,"save",side_effect=fail),self.assertRaises(OSError):
            revisions.commit(self.p,list(zip(targets,incoming)))
        self.assertEqual([base.read(t) for t in targets],records)
    def test_catalog_paging_public_only_and_duplicates(self):
        ids=[f"v{x:010}" for x in range(54)]
        calls=[]
        def request(url,q,token):
            calls.append(url)
            if url==google.DATA+"channels":
                return dict(items=[dict(id=CID,contentDetails=dict(relatedPlaylists={"uploads":"list"}))])
            if url==google.DATA+"playlistItems":
                return dict(items=[dict(contentDetails=dict(videoId=i)) for i in
                         (ids[50:] if q.get("pageToken") else ids[:50])],nextPageToken=None if q.get("pageToken") else "next")
            self.assertEqual(url,google.DATA+"videos")
            return dict(items=[dict(id=x,snippet=dict(channelId="foreign" if x==ids[51] else CID,
                title="Lens techniques "+x,publishedAt="2026-01-03T11:00:00Z",
                liveBroadcastContent="upcoming" if x==ids[52] else "none"),
                status=dict(privacyStatus="private" if x==ids[53] else "public")) for x in q["id"].split(",")])
        self.request.side_effect=request
        with self.assertRaises(ValueError):self.run_app("catalog_refresh")
        self.session.assert_not_called()
        self.assertEqual(self.run_app("catalog_refresh",online=True)["checked"],51)
        self.assertEqual(calls.count(google.DATA+"playlistItems"),2)
        self.assertEqual(set(self.run_app("catalog")["public"]),set(ids[:51]))
        title="Lens techniques "+ids[50]
        self.assertTrue(self.run_app("draft",topic=title)["duplicates"])
        plan=dict(text=title,start="2026-12-01")
        self.assertTrue(self.run_app("plan",**plan)["skipped"])
        self.assertTrue(self.run_app("plan",**plan,allow_repeat=True)["slots"])
        self.request.side_effect=ValueError("incomplete")
        with self.assertRaises(ValueError):self.run_app("catalog_refresh",online=True)
        self.assertEqual(self.run_app("catalog")["checked"],51)
    def test_shared_titles_and_timing_join(self):
        title="مثال برای یادگیری"
        state=rivals.state(self.p)
        state.update(uploads={VID:title+" | فصل اول"},upload_times={VID:"2026-03-02T03:00:00Z"})
        rivals.save(self.p,state)
        a=self.write(20)
        b=self.write(300,"studio")
        b["items"][0].update(first24=75,published="Mar 2, 2026")
        base.save(revisions.target(self.p,b),b)
        snap=metrics.snapshot(self.p,metrics.window_key(a))
        self.assertEqual(snap["timed_count"],1)
        self.assertEqual(snap["groups"]["all"]["stats"]["views"],20)
        self.assertFalse(snap["groups"]["long"]["timing"])
        self.assertTrue(self.run_app("draft",topic=title+" #موضوع")["duplicates"])
        self.assertEqual(self.run_app("catalog")["count"],1)
        self.assertIsNone(base.read(revisions.target(self.p,a))["items"][0]["first24"])
    def test_draft_persists_profile_and_locale_and_conflicts(self):
        fields={k:k+" متن" for k in workspace.FIELDS}
        row=self.run_app("save_draft",fields=fields,expected=0,channel_id=CID)
        self.assertEqual(self.run_app("dashboard",lang="en")["workspace"],row)
        other=base.set_profile("other",dict(channel_id="UC"+"b"*22),True)
        self.assertFalse(workspace.draft(other)["fields"])
        with self.assertRaises(ValueError):self.run_app("save_draft",fields=fields,expected=0,channel_id=CID)
        with self.assertRaises(ValueError):self.run_app("save_draft",fields=fields,expected=1,channel_id=other["channel_id"])
        self.assertEqual(workspace.draft(base.get_profile("lab"))["fields"],fields)
    def test_relevance_is_per_video(self):
        ctx=dict(poker=True,block=True)
        for title,reason in [("Poker face official audio","music"),("Pot odds","match"),("CS2 tournament","other"),("New single","uncertain")]:
            self.assertEqual(peer_review.video_topic(ctx,dict(title=title)),reason)
        self.assertEqual(peer_review.video_topic(ctx,dict(title="Poker cards",music=True)),"music")
        general=dict(poker=False,block=False,terms={"نور"},vocabulary=set())
        self.assertEqual(peer_review.video_topic(general,dict(title="تنظیم نور")),"match")
        self.assertEqual(peer_review.video_topic(general,dict(title="Poker hands")),"uncertain")
    def test_saved_curve_and_subtitle_parity(self):
        item=dict(video=VID,duration=74,curve=[[i/100,(101-i)/100] for i in range(1,101)],
                  channel_id=CID,start="2026-03-01",end="2026-03-02")
        name="curve-example.json"
        base.save(self.root/"imports"/name,item)
        srt="1\n00:00:00,000 --> 00:01:14,000\nنمونه\n"
        result=self.run_app("retention",curve_id=name,subtitles=srt)
        raw=media.retention(json.dumps(item),subtitles=srt)
        self.assertEqual(raw,result)
        self.assertEqual(raw["at30"],60.46)
        self.assertEqual(raw["drops"][0]["text"],"نمونه")
        base.save(self.root/"imports"/name,dict(item,channel_id="other"))
        with self.assertRaises(ValueError):self.run_app("retention",curve_id=name)
        for pts in ([[.2,1.1],[.1,1.0]],[[.1,1],[1.5,2]],[[.1,1],[.3,float("nan")]]):
            with self.assertRaises(ValueError):media.retention(dict(item,curve=pts))
    def test_title_warnings_and_calendar_order(self):
        data=[dict(title="guaranteed lesson "+str(k),published="Dec "+str(k)+", 2026") for k in range(1,11)]
        data.append(dict(title="guaranteed old",published="Nov 30, 2025"))
        r=editor.audit(dict(self.p,lang="en"),{"groups":{"all":{"items":data}}})
        self.assertEqual(r["title_reviews"][0]["item"],"guaranteed lesson 10")
        self.assertNotIn("guaranteed old",[i["item"] for i in r["title_reviews"]])
        self.assertEqual(r["title_reviews"][0]["issues"],["Substantiate or narrow the claim"])
        self.assertFalse(base.local_time("Dec 1, 2026","UTC"))
    def test_renamed_video_title_keeps_one_identity(self):
        state=rivals.state(self.p)
        old={VID:"آموزش اصول نورپردازی"}
        new={VID:"عکاسی حرفه‌ای از پنجره"}
        aliases={}
        catalog.remember_titles(aliases,old,new)
        state.update(aliases=aliases,uploads=new)
        rivals.save(self.p,state)
        self.assertEqual(self.run_app("catalog")["count"],1)
        for t in (new[VID],old[VID]):
            result=self.run_app("check",title=t)
            self.assertEqual(result["duplicates"][0]["source"],"upload")
            self.assertEqual(result["duplicates"][0]["id"],VID)
        self.assertEqual(len(self.run_app("draft",topic=old[VID],title=new[VID])["duplicates"]),1)
    def test_age_matched_comparisons(self):
        data=[dict(channel="a",format="long",title=str(n),views=n,published="2026-01-01") for n in (10,11,12,13,800)]
        data[-1]["published"]="2018-01-01"
        now=dt.datetime(2026,1,8,tzinfo=dt.timezone.utc).timestamp()
        self.assertFalse(metrics.outliers(json.dumps(data),as_of=now)["outliers"])
        for v in data:v.pop("published")
        result=metrics.outliers(json.dumps(data),as_of=now)
        self.assertEqual(result["undated"],5)
        self.assertFalse(result["outliers"][0]["age_checked"])
