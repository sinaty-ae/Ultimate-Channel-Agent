"""Read local capability metadata only. Never return paths, tokens, channel names or model text."""
import os
import platform
import sys
from . import VERSION,google,local_art,local_models,offline_engines,loopback_text,quality


def inspect():
    voice=quality.speech_capabilities()
    art=local_art.capabilities()
    status=local_models.models()
    # This is a local configuration check, not an OAuth request or a legal approval.
    expected={"https://www.googleapis.com/auth/youtube.readonly","https://www.googleapis.com/auth/yt-analytics.readonly"}
    return dict(build=VERSION,platform=platform.system(),python=".".join(map(str,sys.version_info[:3])),
                readonlyScopes=set(google.SCOPES.split())==expected,windows=os.name=="nt",
                ollama=dict(running=status["running"],count=len(status["names"])),
                bge=bool(offline_engines.bge_folder()),qwen=bool(loopback_text.paths()),
                comfy=bool(offline_engines.image_paths()),diffusers=all(art.values()),voice=voice)
