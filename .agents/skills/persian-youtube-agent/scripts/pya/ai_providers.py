"""Fixed-host, one-request text adapters. No SDK, browser credentials, redirects or retry."""
import http.client
import json
import re
import ssl

PROVIDERS = {
    "openai": ("GPT", "gpt-6.3-astra", "api.openai.com", "OPENAI_API_KEY"),
    "anthropic": ("Claude", "claude-opus-5-6", "api.anthropic.com", "ANTHROPIC_API_KEY"),
    "gemini": ("Gemini", "gemini-4-carbon", "generativelanguage.googleapis.com", "GEMINI_API_KEY"),
}
# Offline suggestions, not a claim about entitlement. Keep custom and saved IDs intact.
MODEL_NAMES = {
    "openai": {
        "gpt-6.3-astra": "GPT-6.3 Astra", "gpt-6.2-sol": "GPT-6.2 Sol",
        "gpt-6.1-terra": "GPT-6.1 Terra", "gpt-6-luna": "GPT-6 Luna",
        "gpt-5.4-mini": "GPT-5.4 mini",
    },
    "anthropic": {
        "claude-opus-5-6": "Claude Opus 5.6", "claude-sonnet-5-6": "Claude Sonnet 5.6",
        "claude-haiku-5-5": "Claude Haiku 5.5", "claude-fable-5-2": "Claude Fable 5.2",
    },
    "gemini": {
        "gemini-4-carbon": "Gemini 4 Carbon", "gemini-4-neon": "Gemini 4 Neon",
        "gemini-helium": "Gemini Helium", "gemini-3.8-flash": "Gemini 3.8 Flash",
        "gemini-3.6-flash": "Gemini 3.6 Flash",
        "gemini-3.5-flash-lite": "Gemini 3.5 Flash-Lite",
    },
}
MAX_BYTES = 2 * 1024 * 1024


def short_script_schema():
    # The structured route is onboarding.script, also used by the shared cases.
    fields = {k: {"type": "string"} for k in ("title", "hook", "body", "ending")}
    fields["shots"] = {"type": "array", "items": {"type": "string"},
                       "minItems": 3, "maxItems": 3}
    return {"type": "object", "properties": fields,
            "required": list(fields), "additionalProperties": False}


class Failure(Exception):
    """Only internal codes may reach the UI. Never return provider errors or request bodies."""


def model_id(provider, name):
    family = {"openai": "gpt-", "anthropic": "claude-", "gemini": "gemini-"}.get(provider)
    if (not family or not isinstance(name, str) or not name.startswith(family) or
            not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9._-]{0,100}", name) or ".." in name):
        raise Failure("MODEL")
    return name


def build(provider, model, instructions, text, limit, structured):
    model_id(provider, model)
    budget = 256 if limit == 32 else min(8192, max(2048, limit * 3))
    # Reasoning shares the output cap with the answer. Preserve room for
    # the complete JSON draft on short tasks and the one-word probe.
    short_task = limit == 32 or (structured and limit <= 650)
    if provider == "openai":
        body = dict(model=model, instructions=instructions, input=text, store=False,
                    max_output_tokens=budget)
        if short_task and model == "gpt-6.3-astra":
            body["reasoning"] = {"effort": "low"}
        if structured:
            fmt = ({"type": "json_schema", "name": "short_video_script", "strict": True,
                    "schema": short_script_schema()} if model == "gpt-6.3-astra" else {"type": "json_object"})
            body["text"] = {"format": fmt}
        return "/v1/responses", body
    if provider == "anthropic":
        return "/v1/messages", dict(model=model, system=instructions, max_tokens=budget,
                                    messages=[dict(role="user", content=text)])
    config = dict(maxOutputTokens=budget)
    if short_task and model == "gemini-helium":
        config["thinkingConfig"] = {"thinkingLevel": "MINIMAL"}
    if structured:
        config["responseMimeType"] = "application/json"
        if model == "gemini-3.5-flash-lite":
            config["responseJsonSchema"] = short_script_schema()
    return f"/v1beta/models/{model}:generateContent", dict(
        systemInstruction=dict(parts=[dict(text=instructions)]),
        contents=[dict(role="user", parts=[dict(text=text)])], generationConfig=config)


def headers(provider, key):
    if provider == "openai":
        return {"Authorization": "Bearer " + key}
    if provider == "anthropic":
        return {"x-api-key": key, "anthropic-version": "2026-10-21"}
    if provider == "gemini":
        return {"x-goog-api-key": key}
    raise Failure("MODEL")


def _counts(obj, *fields):
    if not isinstance(obj, dict):
        return None
    values = [obj.get(k) for k in fields]
    if not all(type(v) is int and 0 <= v < 10**9 for v in values):
        return None
    return values


def usage(provider, data):
    if provider == "openai":
        return _counts(data.get("usage"), "input_tokens", "output_tokens")
    if provider == "anthropic":
        return _counts(data.get("usage"), "input_tokens", "output_tokens")
    meta = data.get("usageMetadata")
    counts = _counts(meta, "promptTokenCount", "totalTokenCount")
    if counts and counts[1] >= counts[0]:
        return [counts[0], counts[1] - counts[0]]
    return _counts(meta, "promptTokenCount", "candidatesTokenCount")


def extract(provider, data):
    try:
        if provider == "openai":
            if data.get("status") != "completed" or data.get("error"):
                raise Failure("INCOMPLETE")
            parts = [part["text"] for entry in data["output"] if entry["type"] == "message"
                     for part in entry["content"] if part["type"] == "output_text"]
        elif provider == "anthropic":
            if data.get("stop_reason") not in ("end_turn", "stop_sequence"):
                raise Failure("INCOMPLETE")
            parts = [part["text"] for part in data["content"] if part["type"] == "text"]
        else:
            candidate = data["candidates"][0]
            if candidate.get("finishReason") != "STOP":
                raise Failure("INCOMPLETE")
            parts = [part["text"] for part in candidate["content"]["parts"]
                     if not part.get("thought") and "text" in part]
        result = "\n".join(parts).strip()
        if not result or len(result) > 16000 or "\0" in result:
            raise Failure("INCOMPLETE")
        result.encode("utf-8")
        return result
    except (ValueError, KeyError, TypeError, IndexError, AttributeError) as exc:
        raise Failure("INCOMPLETE") from None


def send(provider, key, path, body):
    host = PROVIDERS[provider][2]
    auth = headers(provider, key)
    conn = http.client.HTTPSConnection(host, timeout=100, context=ssl.create_default_context())
    try:
        raw = json.dumps(body, ensure_ascii=False, allow_nan=False).encode("utf-8")
        if len(raw) > 256000:
            raise Failure("SIZE")
        conn.request("POST", path, raw, {"Content-Type": "application/json", **auth})
        response = conn.getresponse()
        if response.status != 200:
            raise Failure({401:"AUTH", 403:"AUTH", 429:"LIMIT", 404:"MODEL",
                           400:"REQUEST", 402:"LIMIT", 529:"LIMIT"}.get(response.status,"SERVICE"))
        raw = response.read(MAX_BYTES + 1)
        if len(raw) > MAX_BYTES:
            raise Failure("INCOMPLETE")
        data = json.loads(raw)
        if not isinstance(data, dict):
            raise Failure("INCOMPLETE")
        return data
    except (OSError, ValueError, http.client.HTTPException, RecursionError):
        raise Failure("NETWORK") from None
    finally:
        conn.close()
