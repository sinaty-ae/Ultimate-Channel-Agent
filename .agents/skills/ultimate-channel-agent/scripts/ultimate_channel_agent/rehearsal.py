"""An explicitly launched, server-lifetime practice board. No scheduler or file exports."""
from contextvars import ContextVar
from copy import deepcopy
from uuid import uuid4
from . import base

ACTIVE = ContextVar("ultimate_channel_agent.rehearsal",default=None)
READS = frozenset({
    "list","dashboard","review_guide","review_counters","compare_revision","ledger","production_groups","production_sources","production_flow","production_retention","production_watch","production_index","production_calendar_preview","radar","radar_plan","production","production_hand",
    "production_ideas","production_compare","production_open","production_review","production_lookup","production_audience","production_brief","production_passage","production_revision",
    "production_pair","production_opening","production_preview","production_timing","production_trial_preview","production_slot_preview",
    "production_link_options","production_files","production_caption_preview"
})
EDITS = frozenset({"new","bundle","pieces","idea","slot","edit","stage","link",
                   "attach_track","detach_track","restore","register_trial","withdraw_trial"})
STOP = "این کار در تمرین غیرفعال است. / Unavailable in rehearsal."


class Session:
    def __init__(self):
        self.items = {}
        self.guides = {}
        self.blank = None

    def call(self,run,slug,action,data):
        if action=="appearance":return True
        if data.get("online") or data.get("copy") or not (action in READS or
                action=="production_scratch" or action=="production_update" and data.get("op") in EDITS):
            raise ValueError(STOP)
        if action=="list":
            inventory=run(slug,action,{"inventory":True})
            profiles=inventory["profiles"]
            if not profiles and self.blank is None:
                # A session-only identity, independent of any saved or abandoned demo.
                self.blank=dict(base.profile_defaults("practice-"+uuid4().hex[:12]),
                    name="تمرین شخصی · Practice")
            if self.blank and not any(p["slug"]==self.blank["slug"] for p in profiles):
                profiles=[*profiles,deepcopy(self.blank)]
            if data.get("inventory"):return dict(inventory,profiles=profiles)
            return profiles
        blank=bool(self.blank and self.blank["slug"]==slug)
        if blank and base.profile_dir(slug).exists():raise ValueError(STOP)
        profile=deepcopy(self.blank) if blank else base.get_profile(slug)
        from . import production,scratchpad
        key=(slug,profile["channel_id"])
        if action=="review_counters":
            if not key[1] or blank or slug=="demo" or data.get("channel_id")!=key[1]:raise ValueError(STOP)
            from . import connection
            rows=connection.observations(profile)
            return dict(channel_id=key[1],current=rows[0] if rows else None,observations=rows)
        if action=="review_guide":
            # A checkbox can change only its own step, never a project or a file.
            step=data.get("step")
            allowed=("write","board","agenda") if blank or slug=="demo" or not key[1] else (
                "peers","recall","clip","write","agenda","results","session","audience",
                "accounting","matrix","series","compareUploads","targets","flows","sources","retention","totals")
            if data.get("channel_id")!=key[1] or step not in allowed or type(data.get("done")) is not bool:
                raise ValueError(STOP)
            guide=self.guides.setdefault(key,dict(revision=0,done=[]))
            items=set(guide["done"])
            if data["done"]:items.add(step)
            else:items.discard(step)
            guide.update(revision=guide["revision"]+1,done=sorted(items))
            return deepcopy(guide)
        # Start from an empty board, never from a saved plan or unfinished draft.
        files=self.items.setdefault(key,{production.path(profile):None,scratchpad.path(profile):None})
        if blank:files[base.profile_dir(slug)/"profile.json"]=profile
        token=ACTIVE.set(files)
        try:
            result=run(slug,action,data)
            if action=="dashboard":
                simple=blank or profile["slug"]=="demo" or not profile["channel_id"]
                status=result.get("connection") or {}
                readings=dict(current=status.get("current"),observations=status.get("observations",[]))
                result.update(rehearsal=True,blankRehearsal=simple,temporaryProfile=blank,
                              review_totals=None if simple else readings,
                              guide=deepcopy(self.guides.get(key,dict(revision=0,done=[]))),
                              connection=None,workspace=None,reports=[])
            if action=="production_ideas":result["draft"]={}
            return result
        finally:
            ACTIVE.reset(token)


def write(files,path,data):
    if path not in files or path.name=="profile.json":raise ValueError(STOP)
    files[path]=deepcopy(data)
