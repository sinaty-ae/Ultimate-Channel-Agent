"""Upcoming event preview and explicit selection without publication."""
from pathlib import Path
from unittest import TestCase
from datetime import datetime,timezone,timedelta
from unittest.mock import patch
import test_production as fixtures
from ultimate_channel_agent import agenda,base,production


class CalendarSelection(TestCase):
    def setUp(self):
        self.lab=fixtures.Work()
        self.addCleanup(self.lab.doCleanups)
        self.lab.setUp()
        self.p=self.lab.p
        self.now=self.lab.lab.clock
        for i in [3,9]:
            self.lab.update("new",fields=dict(self.lab.fields,title="درس "+str(i)))
            day=str(datetime.fromtimestamp(self.now,timezone.utc).date()+timedelta(days=i))
            self.lab.update("slot",zone="UTC",day=day,clock="07:00")
        self.before=production.path(self.p).read_bytes()
        self.report=self.lab.call("production_calendar_preview",expected=self.lab.rev,channel_id=self.p["channel_id"])
        self.selected=[{k:v[k] for k in ("id","proof")} for v in self.report["events"]]

    def test_exact_bytes_and_no_changes_to_board(self):
        self.assertEqual(len(self.selected),2)
        result=self.lab.update("calendar",selection=self.selected[:1])
        raw=Path(result["path"]).read_bytes()
        self.assertEqual(raw.count(b"BEGIN:VEVENT"),1)
        self.assertNotIn(b"\n",raw.replace(b"\r\n",b""))
        self.assertIn("درس 3".encode(),raw)
        self.assertNotIn("درس 9".encode(),raw)
        self.assertEqual(self.before,production.path(self.p).read_bytes())

    def test_stale_repeated_and_wrong_channel(self):
        row=self.selected[0]
        for choice in [[],None,[row,row],[dict(row,proof="bad")],[dict(row,id="other")],["id"]]:
            with self.assertRaises(ValueError):self.lab.update("calendar",selection=choice)
        events=self.report["events"]
        raw=[{k:v for k,v in x.items() if k!="proof"} for x in events]
        for change in [dict(at=0),dict(stage="linked"),dict(title="changed"),dict(stage="archived")]:
            with self.assertRaises(ValueError):
                agenda.chosen(self.p,[dict(raw[0],**change),raw[1]],self.now,self.lab.rev,self.selected)
        for now,version in [(events[0]["at"]+1,self.lab.rev),(self.now,self.lab.rev+1)]:
            with self.assertRaises(ValueError):agenda.chosen(self.p,raw,now,version,self.selected)
        with self.assertRaises(ValueError):
            self.lab.call("production_calendar_preview",expected=self.lab.rev,channel_id="wrong")
        self.assertFalse(list(base.profile_dir("lab").rglob("*.ics")))
        self.assertEqual(self.before,production.path(self.p).read_bytes())

    def test_interruption_does_not_leave_partial_file(self):
        with patch.object(base.os,"fsync",side_effect=OSError("interrupted")):
            with self.assertRaises(OSError):self.lab.update("calendar",selection=self.selected)
        self.assertFalse(list(base.profile_dir("lab").rglob("*.ics")))
        self.assertEqual(self.before,production.path(self.p).read_bytes())
