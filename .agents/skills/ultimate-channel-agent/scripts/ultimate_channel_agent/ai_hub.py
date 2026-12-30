"""Text routing and private settings for the Windows desktop app."""
from contextvars import ContextVar
from hashlib import sha256
import base64
import json
import math
import os
import re
import secrets
import threading
import time
from . import ai_providers as api, base, local_models, vault

_LOCK = threading.RLock()
_REQUEST = ContextVar("ai_request", default=None)
_PENDING = {}
TASKS = ("default", "guide", "craft", "ask", "comments")
ACTIONS = ("welcome_script", "assist_script", "assist_reply", "assist_ask", "ai_sample", "ai_probe")
CASES = {
    "product": dict(topic="یک کیف پارچه‌ای با دو جیب برای خرید روزانه", language="fa",
                    purpose="Demonstrate the two pockets in use. No claims about materials beyond the brief, closures or durability.",
                    audience="کسی که خرید روزانه می‌کند", goal="تو جیب دوم چی می‌ذاری؟", tone="friendly"),
    "lesson": dict(topic="How to compare publication dates of reposted videos", language="en",
                   purpose="Compare matching frames and upload dates. Explain why an upload date does not prove a recording date.",
                   audience="New creators", goal="Check the original before sharing.", tone="clear"),
    "story": dict(topic="En morgon vid vattnet i Stockholm", language="sv",
                  purpose="A short observational story involving a ferry and a cup of coffee.",
                  audience="Stadsbor", goal="Var brukar du stanna upp en stund?", tone="story"),
}


class Review(Exception):
    pass


def cloud(model):
    return isinstance(model, str) and model.startswith("@")


def _path(filename):
    path = base.HOME / "ai-hub" / filename
    if path.resolve() != path or path.is_relative_to(base.ROOT):
        raise api.Failure("STORAGE")
    return path


def _provider(name):
    if not isinstance(name, str) or name not in api.PROVIDERS:
        raise api.Failure("MODEL")
    return name


def _settings():
    return base.read(_path("settings.json"), {"connections": {}, "routes": {"default": "auto"}})


def _key(provider, record):
    try:
        if record.get("source") == "environment":
            value = os.environ.get(api.PROVIDERS[provider][3], "")
        else:
            obj = json.loads(vault.transform(base64.b64decode(record["protected"], validate=True), True))
            if obj["purpose"] != "ai-hub/" + provider:
                raise api.Failure("KEY")
            value = obj["value"]
        return _valid_key(provider, value)
    except (ValueError, KeyError, TypeError, OSError):
        raise api.Failure("KEY") from None


def _valid_key(provider, key):
    if not isinstance(key, str) or not re.fullmatch(r"[!-~]{12,1024}", key):
        raise api.Failure("KEY")
    # Catch common copy/paste mistakes before a key is sent to the wrong service.
    for prefix, owner in (("sk-ant-", "anthropic"), ("sk-", "openai"), ("AIza", "gemini")):
        if key.startswith(prefix):
            if provider != owner:
                raise api.Failure("KEY")
            break
    return key


def _rate(value):
    if value in ("", None):
        return None
    if type(value) not in (int, float) or not 0 <= value <= 100000 or not math.isfinite(value):
        raise api.Failure("RATE")
    return value


def catalog():
    with _LOCK:
        settings = _settings()
        providers = []
        usage = base.read(_path("usage.json"), {})
        for name, (label, model, host, var) in api.PROVIDERS.items():
            row = settings["connections"].get(name, {})
            env = bool(os.environ.get(var))
            configured = bool(row.get("protected")) or (row.get("source") == "environment" and env)
            selected = row.get("model", model)
            providers.append(dict(id=name, name=label, host=host, model=selected, configured=configured,
                                  models=dict(api.MODEL_NAMES[name]),
                                  source=row.get("source",""), env=env, variable=var,
                                  rates=row.get("rates",[None,None]), usage=usage.get(name,{})))
        return dict(providers=providers, routes=settings["routes"], cases=CASES)


def configure(d):
    provider = _provider(d.get("provider"))
    with _LOCK:
        settings = _settings()
        connections = settings["connections"]
        old = connections.get(provider, {})
        if d.get("remove") is True:
            connections.pop(provider, None)
            for task, chosen in list(settings["routes"].items()):
                if chosen == "@" + provider:
                    settings["routes"][task] = "auto"
        else:
            record = dict(old, model=api.model_id(provider, d.get("model")),
                          rates=[_rate(d.get("inputRate")), _rate(d.get("outputRate"))],
                          revision=secrets.token_hex(12))
            if d.get("environment") is True:
                record.pop("protected", None)
                record["source"] = "environment"
            elif d.get("key"):
                key = _valid_key(provider, d["key"])
                try:
                    blob = vault.transform(json.dumps(dict(purpose="ai-hub/"+provider,value=key)).encode())
                except (ValueError, OSError):
                    raise api.Failure("STORAGE") from None
                record.update(protected=base64.b64encode(blob).decode("ascii"), source="windows")
            elif record.get("source") == "environment":
                raise api.Failure("KEY")
            if _key(provider, record) in record["model"]:
                raise api.Failure("MODEL")
            connections[provider] = record
        base.save(_path("settings.json"), settings)
        return catalog()


def routes(d):
    with _LOCK:
        settings = _settings()
        choices = d.get("routes")
        if not isinstance(choices, dict) or set(choices) != set(TASKS):
            raise api.Failure("MODEL")
        options = {"auto", "local"} | {"@"+p["id"] for p in catalog()["providers"] if p["configured"]}
        for task, choice in choices.items():
            if not isinstance(choice,str) or choice not in options:
                raise api.Failure("MODEL")
        settings["routes"] = choices
        base.save(_path("settings.json"), settings)
        return catalog()


def _meter(provider, rates, counts):
    # No prompts, keys, channel identifiers or generated text in the meter.
    with _LOCK:
        path = _path("usage.json")
        usage = base.read(path, {})
        row = usage.setdefault(provider, dict(requests=0, input=0, output=0, usd=0, unpriced=0))
        row["requests"] += 1
        if counts:
            row["input"] += counts[0]
            row["output"] += counts[1]
        if counts and None not in rates:
            row["usd"] += sum(n*r for n,r in zip(counts,rates))/1_000_000
        else:
            row["unpriced"] += 1
        base.save(path, usage)


def _approve(state, provider, record, body, instructions, text):
    # Rebuild the prompt at send time. Changing the data or model invalidates the preview.
    identity = [str(base.HOME), state["slug"], state["action"], provider, record["revision"], body]
    signature = sha256(json.dumps(identity, sort_keys=True, ensure_ascii=False).encode()).digest()
    now = time.monotonic()
    with _LOCK:
        for ticket in list(_PENDING):
            if _PENDING[ticket][0] <= now:
                del _PENDING[ticket]
        token = state["ticket"]
        if token is None:
            if len(_PENDING) >= 48:
                del _PENDING[next(iter(_PENDING))]
            ticket = secrets.token_urlsafe(24)
            _PENDING[ticket] = (now+300, signature)
            raise Review(dict(ticket=ticket, provider=provider, host=api.PROVIDERS[provider][2],
                              model=record["model"], instructions=instructions, input=text))
        if not isinstance(token,str) or _PENDING.pop(token,(0,None))[1] != signature:
            raise api.Failure("EXPIRED")
        state["sent"] = True


def chat(model, instructions, context, *, limit=850, structured=False):
    if not cloud(model):
        if structured:
            return local_models.chat(model, instructions, context, limit=limit, structured=True)
        return local_models.chat(model, instructions, context, limit=limit)
    provider = _provider(model[1:])
    state = _REQUEST.get()
    if not state or state["sent"] or state["model"] != model:
        raise api.Failure("CONSENT")
    text = json.dumps(context, ensure_ascii=False, allow_nan=False)
    with _LOCK:
        record = _settings()["connections"].get(provider)
        if not record:
            raise api.Failure("KEY")
        path,body = api.build(provider, record["model"], instructions, text, limit, structured)
        _approve(state,provider,record,body,instructions,text)
        key = _key(provider,record)
    data = api.send(provider,key,path,body)
    counts = api.usage(provider,data)
    try:
        _meter(provider,record["rates"],counts)
    except (OSError,ValueError,TypeError):
        state["meterError"] = True
    state["receipt"] = dict(provider=provider, model=record["model"], tokens=counts,
                            meterError=state.get("meterError",False))
    result = api.extract(provider,data)
    if key in result:
        raise api.Failure("INCOMPLETE")
    return result


def sample(case, model):
    from . import onboarding
    if not isinstance(case,str) or case not in CASES:
        raise api.Failure("MODEL")
    start = time.monotonic()
    draft = onboarding.script(dict(CASES[case],model=model))
    spoken = " ".join(draft[k] for k in ("hook","body","ending"))
    return dict(case=case, model=model, draft=draft, seconds=round(time.monotonic()-start,1),
                words=len(spoken.split()), closing=draft["ending"].endswith(CASES[case]["goal"]))


def _execute(action,d,run):
    if action == "ai_catalog":
        return catalog()
    if action == "ai_configure":
        return configure(d)
    if action == "ai_routes":
        return routes(d)
    if action == "ai_sample":
        return sample(d.get("case"),d["model"])
    if action == "ai_probe":
        answer = chat(d["model"],"Return only the word OK.",{"test":"connection"},limit=32)
        if answer.strip().upper() != "OK":
            raise api.Failure("INCOMPLETE")
        return {"ok": True}
    return run()


def route(slug,action,d,run=None):
    from .rehearsal import ACTIVE
    if ACTIVE.get() is not None or os.environ.get("UCA_TEMPORARY_DEMO") == "1":
        raise ValueError("AI Hub is disabled in practice and demo.")
    if d.get("online") or (action not in ACTIONS and action not in ("ai_catalog","ai_routes","ai_configure")):
        raise ValueError("Invalid AI Hub request")
    state = dict(slug=slug, action=action, model=d.get("model"), ticket=d.get("ai_ticket"),sent=False)
    reset = _REQUEST.set(state)
    try:
        result = _execute(action,d,run)
        if "receipt" in state and isinstance(result,dict):
            result["ai_receipt"] = state["receipt"]
        return result
    except Review as pending:
        return {"ai_review":pending.args[0]}
    except api.Failure as exc:
        raise ValueError("AI_"+str(exc)) from None
    except (OSError, KeyError, TypeError, AttributeError):
        raise ValueError("AI_STORAGE") from None
    finally:
        _REQUEST.reset(reset)
