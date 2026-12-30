"""Offline production workflow. Uses a disposable channel only."""
from copy import deepcopy
from datetime import datetime,timezone,timedelta
from unittest import TestCase
from unittest.mock import patch
import test_pulse118 as fixture
from test_growth119 import period
from ultimate_channel_agent import agenda,app,base,growth_log,ledger,production,release_kit as kit,revisions,metrics

class Work(TestCase):
    def setUp(self):
        lab=fixture.Lifecycle()
        self.addCleanup(lab.doCleanups)
        lab.setUp()
        self.lab=lab
        self.p=lab.p
        self.w=period(self.p)
        base.save(base.profile_dir("lab")/"windows"/"period.json",self.w)
        self.fields=dict(title="A sample",format="long",thumb="Choose",hook="What would you choose?",
                    script="hello "*100,cta="Learn more",description="Test",reviewed=False)
        self.rev=0
        self.card=None

    def call(self,action,**kw):
        return app.run("lab",action,kw)

    def update(self,op,**kw):
        q=dict(op=op,expected=self.rev,channel_id=self.p["channel_id"],id=self.card)
        q.update(kw)
        r=self.call("production_update",**q)
        if "revision" in r:self.rev=r["revision"]
        if "focus" in r:self.card=r["focus"]["card"]["id"]
        return r

    def test_compare_versions_read_only_and_scoped(self):
        self.update("new",fields=self.fields)
        before=self.card
        edit=self.update("edit",fields=dict(self.fields,title="Title two",script="Revision two",format="short"))
        key=edit["focus"]["versions"][0]["key"]
        old=production.path(self.p).read_bytes()
        preview=self.call("production_revision",id=self.card,version=key)
        self.assertEqual(preview["revision"],self.rev)
        self.assertEqual(preview["id"],before)
        self.assertEqual(preview["fields"][0],dict(field="title",current="Title two",previous="A sample"))
        self.assertEqual([x["field"] for x in preview["fields"]],["title","script"])
        self.assertEqual(set(preview["changes"]),{"stage","format"})
        self.assertTrue(preview["editable"])
        self.assertEqual(old,production.path(self.p).read_bytes())
        self.update("stage",stage="archived")
        self.assertFalse(self.call("production_revision",id=self.card,version=key)["editable"])
        self.update("new",fields=dict(self.fields,title="other"))
        with self.assertRaises(ValueError):self.call("production_revision",id=self.card,version=key)
        with self.assertRaises(ValueError):self.call("production_revision",id=before,version=key,online=True)

    def test_conflict_returns_exact_readonly_snapshot(self):
        self.update("new",fields=self.fields)
        before=self.rev
        self.update("edit",fields=dict(self.fields,title="other tab"))
        original=production.path(self.p).read_bytes()
        with self.assertRaises(production.EditConflict) as ctx:
            self.update("edit",expected=before,fields=dict(self.fields,title="this tab"))
        snap=ctx.exception.snapshot
        self.assertEqual(snap["channel"],self.p["channel_id"])
        self.assertEqual(snap["id"],self.card)
        self.assertEqual(snap["current"]["card"]["title"],"other tab")
        self.assertNotIn("known",snap["current"]["card"])
        self.assertEqual(snap["board"]["revision"],self.rev)
        for kw in [dict(expected=0,channel_id="other"),dict(expected=True),dict(expected=self.rev+1)]:
            with self.assertRaises(ValueError) as fault:
                self.update("edit",fields=self.fields,**kw)
            self.assertNotIsInstance(fault.exception,production.EditConflict)
        with self.assertRaises(production.EditConflict) as ctx:
            self.update("new",expected=before,fields=dict(self.fields,title="new"))
        self.assertIsNone(ctx.exception.snapshot["current"])
        self.assertEqual(original,production.path(self.p).read_bytes())

    def test_archived_and_missing_after_concurrent_edit(self):
        self.update("new",fields=self.fields)
        before=self.rev
        self.update("stage",stage="archived")
        original=production.path(self.p).read_bytes()
        with self.assertRaises(production.EditConflict) as ctx:
            self.update("edit",expected=before,fields=self.fields)
        self.assertEqual(ctx.exception.snapshot["current"]["card"]["stage"],"archived")
        with self.assertRaises(production.EditConflict) as ctx:
            self.update("edit",id="b"*32,expected=before,fields=self.fields)
        self.assertIsNone(ctx.exception.snapshot["current"])
        self.assertEqual(original,production.path(self.p).read_bytes())

    def test_queue_steps_and_required_checks_stay_aligned(self):
        for kind in ("post","long","short"):
            item=self.update("new",fields=dict(title="Question",format=kind))
            summary=item["cards"][0]["queue"]
            self.assertTrue(summary["active"])
            self.assertEqual(summary["missing"],item["focus"]["check"]["required"])
            self.assertEqual(summary["next"],"summary" if kind=="post" else "hook")
        result=self.update("edit",fields=dict(self.fields,format="short"))
        self.assertEqual(result["cards"][0]["queue"]["next"],"reviewed")
        self.update("edit",fields=dict(self.fields,format="short",reviewed=True))
        result=self.update("stage",stage="ready")
        self.assertEqual(result["cards"][0]["queue"]["next"],"plan")
        result=self.update("stage",stage="archived")
        self.assertFalse(result["cards"][0]["queue"]["active"])
        self.assertEqual(result["cards"][0]["queue"]["next"],"archived")

    def test_isolation_and_offline(self):
        self.assertFalse(self.call("production")["cards"])
        self.assertFalse(production.path(self.p).exists())
        for bad in (dict(online=True),dict(channel_id="foreign"),dict(expected=True),dict(expected=5)):
            with self.assertRaises(ValueError):self.update("new",fields=self.fields,**bad)
        self.update("new",fields=self.fields)
        with self.assertRaises(ValueError):production.book(dict(self.p,channel_id="bad"))
        with self.assertRaises(ValueError):self.update("new",fields=self.fields)
        with self.assertRaises(ValueError):self.update("edit",fields=dict(self.fields,title="b"),expected=0)
        self.assertEqual(self.call("production")["revision"],1)
        self.assertFalse(self.lab.calls)

    def test_edit_required_review_undo_and_archive(self):
        self.update("new",fields=self.fields)
        with self.assertRaises(ValueError):self.update("stage",stage="ready")
        self.update("edit",fields=dict(self.fields,reviewed=True))
        self.update("stage",stage="ready")
        edited=self.update("edit",fields=dict(self.fields,title="second",reviewed=True))["focus"]
        self.assertEqual(edited["card"]["stage"],"writing")
        self.assertFalse(edited["card"]["reviewed"])
        restored=self.update("restore",version=edited["versions"][0]["key"])
        self.assertEqual(restored["focus"]["card"]["title"],"A sample")
        self.update("stage",stage="archived")
        with self.assertRaises(ValueError):self.update("edit",fields=self.fields)
        self.update("stage",stage="writing")
        self.assertTrue(self.update("export")["content"].startswith("# A sample"))
        self.assertFalse(self.lab.calls)

    def test_kit_case_and_rtl(self):
        flags=self.call("production_preview",fields=dict(self.fields,title="آموزش دست",thumb="آموزش"))
        self.assertTrue(flags["pairs"][0]["duplicates"])
        self.assertTrue(flags["pairs"][0]["repeated"])
        self.assertGreater(flags["seconds"],0)
        self.assertEqual(kit.chapters("۰:۰۰ اول\n۰:۳۲ دوم"),[0,32])
        for bad in ("12:60 end","1:00 missing","0:00 A\n0:00 B","hello"):
            self.assertIsNone(kit.chapters(bad))
        for bad in (dict(title="!!!"),dict(captions="no"),dict(script="x"*41000)):
            with self.assertRaises(ValueError):self.call("production_preview",fields=dict(self.fields,**bad))

    def test_bundle_and_export(self):
        proposal=dict(key="k",topic="Lesson",title="First",hook="Why is this?",thumb="A",thumbB="B",notes="Test",
            pack=[dict(format=fmt,title="Lesson "+str(i),offset=i) for i,fmt in enumerate(["long","short","short","short","post"])],
            opportunity=50,certainty=31,coverage="missing",proof=2,scope="direct",window="w",goal="watch")
        with patch.object(production,"sources",return_value=dict(ideas=[proposal])):
            with self.assertRaises(ValueError):self.update("bundle",key="k",proof="stale")
            r=self.update("bundle",key="k",proof=revisions.fingerprint(proposal))
        self.assertEqual(len(r["cards"]),5)
        future=str(datetime.now(timezone.utc).date()+timedelta(days=7))
        r=self.update("slot",zone="UTC",day=future,clock="09:00",batch=True)
        self.assertEqual(len(r["events"]),5)
        self.assertFalse(r["events"][0]["conflicts"])
        digest=self.update("calendar")
        from pathlib import Path
        raw=Path(digest["path"]).read_bytes()
        self.assertEqual(raw.count(b"BEGIN:VEVENT\r\n"),5)
        self.assertEqual(raw.count(b"@ultimate-channel-agent.local"),5)
        self.assertIn(b"DTSTART:",raw)
        self.assertNotIn(b"ATTENDEE",raw)
        with self.assertRaises(ValueError):self.update("slot",zone="UTC",day=future,clock="10:00",batch=True)
        self.assertEqual(self.call("production")["revision"],self.rev)

    def test_slots_conflict_and_archive(self):
        day=str(datetime.now(timezone.utc).date()+timedelta(days=10))
        self.update("new",fields=self.fields)
        self.update("slot",zone="UTC",day=day,clock="08:30")
        self.update("new",fields=dict(self.fields,title="New"))
        result=self.update("slot",zone="UTC",day=day,clock="09:10")
        self.assertEqual(len(result["events"][0]["conflicts"]),1)
        self.assertEqual([x["queue"]["next"] for x in result["cards"]],["conflict","conflict"])
        self.assertFalse(self.update("stage",stage="archived")["events"][0]["conflicts"])
        self.assertFalse(self.lab.calls)

    def test_release_outcomes_and_linkage(self):
        self.update("new",fields=self.fields)
        for v in ("aaa","z"*11):
            with self.assertRaises(ValueError):self.update("link",video=v)
        self.update("link",video="1"*11)
        report=self.call("production_review")
        linked=next(v for v in report["videos"] if v["card"])
        self.assertFalse(linked["prospect"])
        self.assertTrue(linked["measures"])
        self.assertEqual(linked["id"],"1"*11)
        self.update("new",fields=dict(self.fields,title="More"))
        with self.assertRaises(ValueError):self.update("link",video="1"*11)
        self.update("link",video=None,id=linked["card"])
        self.assertTrue(self.call("production_review")["videos"])

    def test_copy_text_is_a_new_draft_and_diff_lists_impact(self):
        self.update("new",fields=dict(self.fields,reviewed=True,captions=True))
        first=self.card
        key=self.update("backup")["copy"]
        self.update("edit",fields=dict(self.fields,title="Newer"))
        self.update("new",fields=dict(self.fields,title="Project two"))
        before=production.path(self.p).read_bytes()
        diff=self.call("production_preview",copy=key)
        self.assertEqual((diff["drop"],diff["change"]),(1,1))
        self.assertEqual([x["action"] for x in diff["items"]],["change","drop"])
        self.assertIn("title",diff["items"][0]["keys"])
        self.assertNotIn("script",str(diff["items"][0]["prior"]))
        with self.assertRaises(ValueError):self.call("production_copy_text",copy=key,id=first,proof="wrong")
        with self.assertRaises(ValueError):self.call("production_copy_text",copy=key,id=self.card,proof=diff["proof"])
        data=self.call("production_copy_text",copy=key,id=first,proof=diff["proof"])
        self.assertEqual(set(data["fields"]),set(production.FIELDS)|{"format","captions","reviewed"})
        self.assertFalse(data["fields"]["reviewed"] or data["fields"]["captions"])
        self.assertEqual(data["fields"]["title"],"A sample")
        self.assertEqual(production.path(self.p).read_bytes(),before)
        self.assertFalse(self.lab.calls)

    def test_backup_diff_confirmation_and_rollback(self):
        self.update("new",fields=self.fields)
        key=self.update("backup")["copy"]
        self.update("edit",fields=dict(self.fields,title="Newer"))
        copy=self.call("production_preview",copy=key)
        self.assertEqual(copy["change"],1)
        with self.assertRaises(ValueError):self.update("recover",copy=key,proof=copy["proof"])
        before=self.update("recover",copy=key,proof=copy["proof"],confirmed=True)
        self.assertEqual(before["cards"][0]["title"],"A sample")
        self.assertEqual(self.call("production_preview",copy=before["before"])["change"],1)
        backup=production.snapshot_dir(self.p)/(key+".json")
        data=base.read(backup)
        data["board"]["cards"][0]["title"]="changed"
        base.save(backup,data)
        with self.assertRaises(ValueError):self.call("production_preview",copy=key)
        self.assertFalse(self.lab.calls)

    def test_draft_shot_sheet_and_srt(self):
        from pathlib import Path
        from ultimate_channel_agent import storyboard
        narration=("آیا این کارت پنجم است؟\n"+("حالا کارت‌ها رو کنار هم بذار و مقایسه کن. "*16)+"\n۳ حالت ممکن داریم.")
        saved=self.update("new",fields=dict(self.fields,script=narration))
        self.assertGreater(saved["focus"]["story"]["total"],1)
        story=self.update("story")
        sub=self.update("subtitles")
        self.assertEqual(self.call("production")["revision"],1)
        sheet=storyboard.build(self.p,saved["focus"]["card"])
        self.assertEqual(" ".join(narration.split())," ".join(" ".join(q["text"].split()) for q in sheet["cues"]))
        self.assertEqual(" ".join(narration.split())," ".join(s["text"] for s in sheet["scenes"]))
        self.assertTrue(all(y["start"]==x["end"] for x,y in zip(sheet["cues"],sheet["cues"][1:])))
        self.assertTrue(all(len(r["text"].splitlines())<=2 and max(map(len,r["text"].splitlines()))<=39 for r in sheet["cues"]))
        self.assertTrue(Path(sub["path"]).read_text(encoding="utf-8").startswith("1\n00:00:00,000 --> "))
        self.assertIn("کارت‌ها",story["content"])
        self.assertEqual(storyboard.stamp(3600101,True),"01:00:00,101")
        self.assertFalse(self.lab.calls)

    def test_drafts_do_not_invent_transcripts(self):
        for fmt,script in [("post","Hello"),("long",""),("short","...")]:
            row=self.update("new",fields=dict(self.fields,format=fmt,script=script,title=fmt))
            self.assertIsNone(row["focus"]["story"])
            with self.assertRaises(ValueError):self.update("subtitles")
            with self.assertRaises(ValueError):self.update("story")
        row=self.update("new",fields=dict(self.fields,script="X"*42))
        self.assertEqual(row["focus"]["story"]["wide"],1)
        with self.assertRaises(ValueError):self.update("subtitles")
        self.update("edit",fields=dict(self.fields,script="text --> 0"))
        with self.assertRaises(ValueError):self.update("subtitles")

    def test_recheck_after_edits(self):
        fields=dict(self.fields,captions=True,reviewed=True)
        self.update("new",fields=fields)
        self.update("stage",stage="ready")
        self.assertEqual(self.update("edit",fields=dict(fields,reviewed=False))["focus"]["card"]["stage"],"writing")
        self.update("edit",fields=fields)
        self.update("stage",stage="ready")
        c=self.update("edit",fields=dict(fields,script="New text"))["focus"]["card"]
        self.assertFalse(c["reviewed"] or c["captions"])
        self.assertEqual(c["stage"],"writing")

    def test_persian_lesson_briefs_and_single_idea(self):
        from ultimate_channel_agent import lesson_briefs
        def idea(k):
            return dict(key=k,topic=k,title="Original",hook="Opening",thumb="A",thumbB="B",notes="Test",
                pack=[dict(format=fmt,title="Lesson "+str(i),offset=i) for i,fmt in enumerate(["long","short","short","short","post"])],
                opportunity=50,certainty=31,coverage="missing",proof=2,scope="direct",window="w",goal="watch")
        untouched=idea("general")
        lesson_briefs.apply(untouched)
        self.assertEqual(untouched,idea("general"))
        titles=[]
        for k in lesson_briefs.LESSONS:
            draft=idea(k)
            lesson_briefs.apply(draft)
            self.assertEqual(draft["opportunity"],50)
            self.assertEqual(draft["title"],draft["pack"][0]["title"])
            titles.extend(x["title"] for x in draft["pack"])
        self.assertEqual(len(set(titles)),150)
        self.assertLessEqual(max(map(len,titles)),100)
        lesson=idea("top pair")
        lesson_briefs.apply(lesson)
        with patch.object(production,"sources",return_value={"ideas":[lesson]}):
            out=self.update("idea",key="top pair",proof=revisions.fingerprint(lesson))
        c=out["focus"]["card"]
        self.assertNotIn("set",c["origin"])
        self.assertTrue(c["titleB"])
        self.assertFalse(self.lab.calls)

    def test_calendar_bridge_keeps_untimed_packages_separate(self):
        from ultimate_channel_agent import decisions
        from pathlib import Path
        from datetime import date
        channel_day=str(date.today()+timedelta(days=19))
        tomorrow=str(date.fromisoformat(channel_day)+timedelta(days=1))
        # One date-only project in channel time. Confirm a UTC event on the preceding day.
        store=decisions.book(self.p)
        store["projects"]=[dict(id="fixed",title="Earlier plan",start=tomorrow,
            pack=[dict(format="long",title="Untimed",offset=0)])]
        base.save(decisions.location(self.p),store)
        self.update("new",fields=self.fields)
        self.update("slot",zone="UTC",day=channel_day,clock="23:15")
        plan=self.call("decision_agenda")
        self.assertEqual(len(plan["production"]["events"]),1)
        self.assertEqual(plan["calendar"][0]["slots"][0]["date"],tomorrow)
        localized=production.shared_agenda(dict(self.p,zone="Asia/Tehran"),plan)
        self.assertEqual(localized["production"]["events"][0]["coincidences"],1)
        self.assertEqual(localized["production"]["events"][0]["channel"][:10],tomorrow)
        self.assertNotIn("Untimed",Path(self.update("calendar")["path"]).read_text(encoding="utf-8"))
        self.update("stage",stage="archived")
        self.assertFalse(self.call("decision_agenda")["production"]["events"])
        self.assertEqual(decisions.book(self.p),store)
        self.assertFalse(self.lab.calls)

    def test_reopening_cannot_duplicate_newer_card(self):
        self.update("new",fields=self.fields)
        archived=self.card
        self.update("stage",stage="archived")
        self.update("new",fields=self.fields)
        with self.assertRaises(ValueError):self.update("stage",stage="writing",id=archived)
        self.assertEqual(len([v for v in self.call("production")["cards"] if v["stage"]=="archived"]),1)

class Observations(TestCase):
    def test_dst(self):
        with self.assertRaises(ValueError):agenda.slot("2027-03-28","02:15","Europe/Stockholm")
        with self.assertRaises(ValueError):agenda.slot("2027-10-31","02:15","Europe/Stockholm")
        values=[agenda.slot("2027-10-31","02:15","Europe/Stockholm",i) for i in ("0","1")]
        self.assertEqual(values[1]["at"]-values[0]["at"],3600)
        self.assertTrue(all(len(x.encode())<=75 for x in agenda.folded("SUMMARY:"+"تولید "*50)))

    def test_monitor(self):
        one=dict(at=5,points={"1":100,"2":50},current=dict(subscribers=12))
        two=dict(at=1805,points={"1":101,"3":25},current=dict(subscribers=16))
        three=dict(at=3605,points={"1":91,"3":35},current=dict(subscribers=18))
        result=lambda entries,h=0:ledger.interval(entries,h,4800,{},"channel")
        self.assertEqual(result([one])["state"],"waiting")
        self.assertEqual(result([one,two],1)["state"],"partial")
        r=result([one,two,three],1)
        self.assertEqual((r["matched"],r["added"],r["absent"]),(1,1,1))
        self.assertEqual(r["views"],-9)
        self.assertEqual(r["subscribersDelta"],6)
        self.assertIsNone(r["viewsDelta"])
        self.assertEqual(result([one,two,three])["views"],0)
        self.assertEqual(result([one,two,dict(three,errors={"releases":"offline"})])["views"],1)
        self.assertEqual(result([one,dict(two,points={"x":3})])["views"],None)
