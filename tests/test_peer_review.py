"""Read-only, offline checks of the review, selection, and breakout workflows."""
import datetime as dt
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
import test_rivals as old
from ultimate_channel_agent import app,base,rivals,peer_review as review,rival_analysis as analysis,google


def channel(i):
    return "UC"+str(i).zfill(22)


def clip(i):
    return str(i).zfill(11)


class ReviewLab(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.enterContext(patch.object(base,"HOME",Path(folder.name).resolve()))
        self.p = base.set_profile("lab",dict(name="Poker Class",lang="fa",channel_id=old.ME,
                      topics=["تگزاس هولدم","پوکر"],avoid="بدون تبلیغ سایت شرط‌بندی"),True)
        self.enterContext(patch.object(rivals.time,"time",return_value=old.NOW))
        self.queries={"fa":"آموزش پوکر تگزاس هولدم","en":"poker strategy"}
        self.s = rivals.state(self.p)
        self.s.update(queries=self.queries,searched=old.NOW-100)
        self.ctx=review.context(self.p,self.s)

    def evaluate(self, name, titles, age=2, lang="fa", ctx=None):
        items=[dict(id=clip(i),title=t,views=200,published=old.NOW-(age+i)*86400) for i,t in enumerate(titles)]
        c=dict(name=name,lang=lang,example=titles[0] if titles else "")
        return review.evaluate(ctx or self.ctx,c,review.review_sample(c,items,old.NOW),old.NOW)

    def test_domain_and_language_independent_of_ui(self):
        titles=["آموزش پوکر","چطور تگزاس بازی کنیم","استراتژی پوکر"]
        a=self.evaluate("آکادمی پوکر",titles)
        b=self.evaluate("Class",["تعمیر خودرو","آموزش رانندگی","درس اول"])
        self.assertEqual(a["status"],"eligible")
        self.assertEqual(b["status"],"offtopic")
        self.assertGreater(a["similarity"],b["similarity"])
        self.assertEqual(sum(a["parts"].values()),a["similarity"])
        self.assertLessEqual(a["similarity"],100)
        self.assertEqual(review.context(dict(self.p,lang="en"),self.s)["lang"],"fa")
        self.assertEqual(self.evaluate("Lab",["Poker strategy","How to play poker"],lang="en")["suggested"],"indirect")

    def test_operator_and_promo_are_profile_specific(self):
        titles=["آموزش پوکر","آموزش پوزیشن در پوکر"]
        for name in ("Gorgbet | سایت گرگ بت","hezar bet","BetForward","Betland Channel","betirani"):
            rating=self.evaluate(name,titles)
            self.assertEqual(rating["status"],"blocked",name)
            self.assertIsNone(rating["similarity"])
        self.assertEqual(self.evaluate("hezar bet",titles,ctx=dict(self.ctx,block=False))["status"],"eligible")
        for name in ("3-bet strategy","Better Poker","Bet sizing lessons","درس تری بت در پوکر"):
            self.assertEqual(self.evaluate(name,titles)["status"],"eligible",name)
        self.assertEqual(self.evaluate("Club",["لینک سایت شرط بندی","ثبت نام در سایت جدید"]+titles)["status"],"blocked")

    def test_unknown_stale_empty_and_single_upload_are_not_auto_selected(self):
        c={"name":"Poker Lab","lang":"en","example":"New poker strategy"}
        for proof in (None,{"at":old.NOW-9*86400,"rows":[]}):
            a=review.evaluate(self.ctx,c,proof,old.NOW)
            self.assertIsNone(a["similarity"])
            self.assertIsNone(a["active"])
            self.assertEqual(a["status"],"pending")
        self.assertEqual(self.evaluate("Lab",[])["status"],"empty")
        self.assertEqual(self.evaluate("Lab",["آموزش پوکر"],age=90)["status"],"thin")
        self.assertEqual(self.evaluate("Lab",["آموزش پوکر"],age=91)["status"],"inactive")
        self.assertEqual(self.evaluate("Lab",["پوکر","پوکر"] )["status"],"review")

    def test_format_provenance(self):
        v=dict(id=clip(1),title="hand",live=False,duration=180)
        self.assertEqual(analysis.classify(v,{}),("unknown","unknown","u180"))
        self.assertEqual(analysis.classify(dict(v,duration=181),{}),("long","duration","long"))
        self.assertEqual(analysis.classify(dict(v,title="Tips #SHORTS"),{})[:2],("short","hint"))
        self.assertEqual(analysis.classify(v,{clip(1):"long"})[:2],("long","manual"))
        self.assertEqual(analysis.classify(dict(v,live=True),{clip(1):"long"})[0],"live")
        self.assertTrue(review.public_flags({"tags":["Shorts"]})["short_hint"])
        self.assertFalse(review.public_flags({"title":"Short stacked poker"})["short_hint"])

    def test_small_or_noisy_group_and_old_observations(self):
        def case(views,previous=None,age=7200):
            vs=[]
            for i,n in enumerate(views):
                samples=[[old.NOW,n]]
                if i==0 and previous is not None:samples.insert(0,[old.NOW-3600,previous])
                vs.append(dict(id=clip(i),title="Poker",duration=900,live=False,views=n,
                               published=old.NOW-(7200 if i==0 else age),samples=samples))
            return dict(id=old.DIRECT,name="Test",items=vs,at=old.NOW)
        def first(w,t=old.NOW):
            return analysis.analyze(w,{},t)[0]
        self.assertFalse(first(case([220]+[100]*4))["signal"])
        self.assertTrue(first(case([220]+[100]*6))["signal"])
        self.assertFalse(first(case([250,5,10,20,180,190,195]))["signal"])
        self.assertFalse(first(case([800]+[100]*5,800))["signal"])
        self.assertFalse(first(case([800]+[100]*5),old.NOW+40*3600)["signal"])
        self.assertFalse(first(case([800]+[100]*5,age=4000))["signal"])
        self.assertTrue(first(case([800]+[100]*5))["signal"])

    def test_review_34_results_no_new_search_or_clobbering(self):
        self.s["candidates"]=[dict(id=channel(i),name="Lab "+str(i),lang="fa",hits=1,kind="direct",
                                    example="آموزش پوکر") for i in range(34)]
        self.s.update(interval=1440,next=old.NOW+86400,weekly=True,hidden=[channel(2)])
        rivals.save(self.p,self.s)
        requests=[]
        def get(endpoint,**q):
            requests.append((endpoint,q))
            if endpoint=="channels":
                return [dict(id=cid,snippet=dict(title="hezar bet" if cid==channel(1) else "Lab"),
                             contentDetails={"relatedPlaylists":{"uploads":"UU"+cid[2:]}})
                        for cid in q["id"].split(",")]
            if endpoint=="playlistItems":
                self.assertEqual(q["maxResults"],24)
                i=int(q["playlistId"][2:])
                if i==33: raise google.GoogleError(404,"playlist")
                return [{"contentDetails":{"videoId":clip(100*i+k)}} for k in range(5)]
            self.assertEqual(endpoint,"videos")
            def video(vid):
                i=int(vid)//100
                date=dt.datetime.fromtimestamp(old.NOW-(100 if i==0 else 4)*86400,dt.timezone.utc)
                return dict(id=vid,status={"privacyStatus":"private" if int(vid)%100==4 else "public"},
                            snippet={"title":"آموزش پوکر","channelId":channel(i),"publishedAt":date.isoformat(),
                                     "description":"Unnecessary description","tags":["Shorts"]},
                            contentDetails={"duration":"PT30S"},statistics={"viewCount":"120"})
            return [video(vid) for vid in q["id"].split(",")]
        with patch.object(rivals,"get_reader",return_value=(get,{})) as auth:
            with self.assertRaises(ValueError):app.run("lab","rival_review")
            auth.assert_not_called()
            result=app.run("lab","rival_review",{"online":True})
        self.assertEqual(result["review"]["checked"],34)
        self.assertEqual(len([u for u,_ in requests if u=="playlistItems"]),34)
        self.assertEqual(result["review"]["states"],{"eligible":31,"blocked":1,"inactive":1,"unavailable":1})
        loaded=rivals.state(self.p)
        self.assertEqual(loaded["next"],self.s["next"])
        self.assertEqual(loaded["watched"],{})
        self.assertEqual(len(loaded["reviews"][channel(5)]["rows"]),4)
        self.assertNotIn("Unnecessary description",str(loaded))
        with self.assertRaises(ValueError):app.run("lab","rival_follow",dict(peer=channel(1)))
        ratings=review.assessments(self.p,loaded,old.NOW)
        rivals.select_top(loaded,ratings)
        self.assertEqual(len(loaded["watched"]),3)
        self.assertFalse(set(loaded["watched"]) & {channel(i) for i in (0,1,2,33)})

    def test_failed_review_preserves_previous_file(self):
        self.s.update(candidates=[dict(id=channel(1),name="Lab")],reviewed=old.NOW-1)
        rivals.save(self.p,self.s)
        old_file=rivals.path(self.p).read_bytes()
        def fail(*args,**kwargs):raise google.GoogleError(403,"channels","quotaExceeded")
        with patch.object(rivals,"get_reader",return_value=(fail,{})):
            with self.assertRaises(google.GoogleError):
                app.run("lab","rival_review",{"online":True})
        self.assertEqual(rivals.path(self.p).read_bytes(),old_file)


    def test_existing_launcher_checks_saved_list_before_search(self):
        net=old.Network()
        self.s.update(scanned=old.NOW-1200, interval=360, next=old.NOW+60, weekly=False)
        self.s["candidates"]=[dict(id=old.DIRECT,name="آموزش پوکر",hits=1,lang="fa",kind="direct",
                                    example="آموزش پوکر",query="آموزش پوکر")]
        self.s["own"]={"id":old.ME,"name":"Lab","history":[[old.NOW-1200,39500,199]]}
        rivals.save(self.p,self.s)
        def read(endpoint,**q):
            return net.request(google.DATA+endpoint,q,"unit")["items"]
        with patch.object(rivals,"get_reader",return_value=(read,net.ch(old.ME))):
            result=app.run("lab","rival_start",dict(online=True,minutes=1440,weekly=True))
        self.assertFalse(any(u.endswith("/search") for u,_ in net.calls))
        self.assertEqual(result["review"]["batch"],1)
        self.assertEqual(result["review"]["sampled"],6)
        self.assertEqual(result["review"]["tracked"]["eligible"],1)
        saved=rivals.state(self.p)
        self.assertEqual(saved["own"]["history"][0],[old.NOW-1200,39500,199])
        self.assertEqual((saved["next"],saved["weekly"],saved["interval"]),(old.NOW+60,False,360))

    def test_inactive_and_blocked_history_remains_out_of_recommendations(self):
        self.s["watched"]={old.DIRECT:dict(id=old.DIRECT,name="hezar bet",kind="direct",at=old.NOW,
                         history=[[old.NOW,12,4]],items=[dict(id=clip(1),title="Poker range guide",
                         published=old.NOW-86400,views=12,duration=700,live=False,samples=[[old.NOW,12]])])}
        rivals.save(self.p,self.s)
        r=app.run("lab","rivals")
        self.assertEqual(r["review"]["tracked"]["blocked"],1)
        self.assertFalse(r["ideas"])
        self.assertFalse(r["videos"])
        self.assertEqual(rivals.state(self.p),self.s)
        with self.assertRaises(ValueError):
            app.run("lab","rival_follow",{"peer":old.DIRECT})
