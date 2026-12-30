"""Local production times and calendar exports. Never publishes or notifies."""
from datetime import datetime,timezone,timedelta
from uuid import uuid4
import re
from . import base

UTC=timezone.utc

def zones(p,zone):
    return list(dict.fromkeys([zone,p["zone"],"UTC","Europe/Stockholm","Asia/Tehran","Europe/London",
        "Europe/Berlin","Asia/Dubai","America/New_York","America/Los_Angeles","America/Toronto","Australia/Sydney"]))


def slot(day,clock,zone,fold=None):
    if not day and not clock:return None
    if not re.fullmatch(r"20\d\d-\d\d-\d\d",day) or not re.fullmatch(r"\d\d:\d\d",clock):
        raise ValueError("تاریخ و ساعت را با هم انتخاب کن. / Both date and time are required.")
    local=datetime.fromisoformat(day+"T"+clock)
    tz=base.tz(zone)
    choices={}
    for i in [0,1]:
        moment=local.replace(tzinfo=tz,fold=i)
        check=moment.astimezone(UTC).astimezone(tz)
        if check.replace(tzinfo=None)==local and check.fold==i:
            choices[i]=int(moment.timestamp())
    if not choices:raise ValueError("این ساعت در تغییر ساعت تابستانی وجود ندارد. / Skipped local hour.")
    if len(choices)>1 and fold not in ("0","1"):
        raise ValueError("ساعت تکراری است. نوبت اول یا دوم را مشخص کن. / Choose first or second occurrence.")
    which=int(fold) if len(choices)>1 else 0
    return dict(at=choices[which],day=day,clock=clock,zone=zone,fold=str(which))


def agenda(cards,zone,profile_zone,now):
    rows=[]
    for c in cards:
        x=c.get("slot")
        if not x or c["stage"]=="archived":continue
        row=dict(id=c["id"],title=c["title"],stage=c["stage"],format=c["format"],at=x["at"],conflicts=[])
        if c.get("calendar_uid_version")!=2:row["legacy_uid"]=True
        for name,tz in [("local",zone),("channel",profile_zone)]:
            row[name]=datetime.fromtimestamp(x["at"],base.tz(tz)).strftime("%Y-%m-%d %H:%M")
        row["overdue"]=x["at"]<now and c["stage"]!="linked"
        rows.append(row)
    rows.sort(key=lambda x:x["at"])
    for i,x in enumerate(rows):
        for other in rows[i+1:]:
            if other["at"]-x["at"]>=3600:break
            if "linked" not in (other["stage"],x["stage"]):
                x["conflicts"].append(other["id"])
                other["conflicts"].append(x["id"])
    return rows


def folded(s):
    out=[]
    part=""
    for ch in s:
        if len((part+ch).encode("utf-8"))>75:
            out.append(part)
            part=" "
        part+=ch
    return out+[part]


def upcoming(p,events,now,version):
    from . import revisions
    return [dict(row,proof=revisions.fingerprint([p["slug"],p["channel_id"],version,row]))
            for row in events if row["stage"] not in ("linked","archived") and row["at"]>=now]


def chosen(p,events,now,version,selection):
    valid={r["id"]:r["proof"] for r in upcoming(p,events,now,version)}
    error="موعدها عوض شده‌اند یا انتخاب معتبر نیست. پیش‌نمایش را دوباره باز کن. / Check the calendar preview again."
    if not isinstance(selection,list) or not 1<=len(selection)<=len(valid):raise ValueError(error)
    ids=set()
    for item in selection:
        if not isinstance(item,dict) or not isinstance(item.get("id"),str):raise ValueError(error)
        key=item["id"]
        if key in ids or key not in valid or item.get("proof")!=valid[key]:raise ValueError(error)
        ids.add(key)
    return [row for row in events if row["id"] in ids]


def calendar(rows,now,version):
    def utc(t):
        return datetime.fromtimestamp(t,UTC).strftime("%Y%m%dT%H%M%SZ")
    lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Ultimate Channel Agent//Creator Calendar//EN","CALSCALE:GREGORIAN"]
    events=[x for x in rows if x["stage"] not in ("linked","archived") and x["at"]>=now]
    if not events:raise ValueError("برنامهٔ آینده خالی است. / No upcoming plans.")
    for x in events:
        title=" ".join(x["title"].split()).replace("\\","\\\\").replace(",","\\,").replace(";","\\;")
        lines+=["BEGIN:VEVENT","UID:"+x["id"]+("@pya.local" if x.get("legacy_uid") else "@ultimate-channel-agent.local"),"DTSTAMP:"+utc(now),"SEQUENCE:"+str(version),
                "DTSTART:"+utc(x["at"]),"DTEND:"+utc(x["at"]+1800),"SUMMARY:"+title,
                "STATUS:TENTATIVE","TRANSP:TRANSPARENT","END:VEVENT"]
    lines.append("END:VCALENDAR")
    return "\r\n".join(k for line in lines for k in folded(line))+"\r\n"


def export(p,stem,content,ext="md"):
    root=base.profile_dir(p["slug"])/"reports"
    if root.resolve()!=root:raise ValueError("Invalid reports folder")
    root.mkdir(exist_ok=True)
    name=stem+"-"+datetime.now(UTC).strftime("%Y%m%d-%H%M%S")+"-"+uuid4().hex[:8]+"."+ext
    dest=root/name
    base.create_bytes(dest,content.encode("utf-8"))
    return dict(name=name,path=str(dest),content=content if ext=="md" else None)
