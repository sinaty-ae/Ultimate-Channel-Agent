"""Local, per-profile editing state and saved retention curves."""
from datetime import datetime,timezone
import json
from . import base,catalog

FIELDS=("topic","notes","hook","title","thumb")

def draft(p):
    data=base.read(base.profile_dir(p["slug"])/"draft.json",{})
    if data.get("channel_id") not in ("",p["channel_id"]):return dict(revision=0,fields={})
    return data

def update(p,d):
    old=draft(p)
    if d.get("expected")!=old["revision"] or d.get("channel_id")!=p["channel_id"]:
        raise ValueError("پیش‌نویس دیگری ذخیره شده است. متن را کپی و صفحه را تازه کن. / Draft changed. Copy your text and reload.")
    fields=d.get("fields")
    if not isinstance(fields,dict) or set(fields)!=set(FIELDS) or any(
            not isinstance(v,str) or len(v)>100000 for v in fields.values()):
        raise ValueError("Invalid draft fields")
    row=dict(fields=fields,channel_id=p["channel_id"],revision=old["revision"]+1,
             at=datetime.now(timezone.utc).isoformat())
    base.save(base.profile_dir(p["slug"])/"draft.json",row)
    return row

def curves(p,index,selected=None):
    titles={v["id"]:v["title"] for v in index["items"]}
    result=[]
    root=base.profile_dir(p["slug"])/"imports"
    for path in sorted(root.glob("curve-*.json"),reverse=True):
        if selected and path.name!=selected:continue
        if path.resolve()!=path or not path.is_file():continue
        try:
            row=base.read(path)
            if not isinstance(row,dict):continue
            vid=row.get("video","")
            if not catalog.VID.fullmatch(vid) or not row.get("curve"):continue
            if row.get("channel_id")!=p["channel_id"] and ("channel_id" in row or vid not in titles):continue
            if selected:return json.dumps(row,allow_nan=False)
            result.append(dict(id=path.name,title=titles.get(vid,row.get("title",vid)),video=vid,
                               start=row["start"],end=row["end"],duration=row.get("duration"),count=len(row["curve"])))
        except (OSError,ValueError,TypeError,KeyError):
            continue
    if selected:raise ValueError("Saved curve unavailable for this channel")
    return result
