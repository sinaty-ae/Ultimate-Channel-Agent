"""Offline data migration utility. Never writes to an existing profile."""
from pathlib import Path
import argparse
import base64
import sys
import os

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/".agents/skills/ultimate-channel-agent/scripts"))
from ultimate_channel_agent import base,maintenance,monitor,vault


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode",choices=("backup","restore","export","import"))
    parser.add_argument("slug",help="For restore/import: a new, unused local profile slug")
    parser.add_argument("file",nargs="?",type=Path)
    opts=parser.parse_args()
    base.profile_dir(opts.slug)
    if opts.mode!="backup" and not opts.file:parser.error("Choose a local file.")
    with monitor.lock():
        if opts.mode=="backup":
            result=maintenance.snapshot(base.get_profile(opts.slug),int(maintenance.time.time()))
            print("Verified Windows backup:",result["file"])
        elif opts.mode=="export":
            path=opts.file.expanduser().resolve()
            project=Path(__file__).resolve().parents[1]
            if path.suffix!=".zip" or project in path.parents or path==project or base.HOME/"channels" in path.parents:
                parser.error("Use a new private ZIP outside the application and channel directories.")
            blob=maintenance.serialize(base.get_profile(opts.slug))
            with os.fdopen(os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL|getattr(os,"O_BINARY",0),0o600),"wb") as file:
                file.write(blob)
            print("Local transfer archive created. Contains private reports and notes, unencrypted.")
        else:
            if opts.file.stat().st_size>100*1024*1024:parser.error("Input too large")
            raw=opts.file.read_bytes()
            if opts.mode=="restore":
                raw=vault.transform(base64.b64decode(raw,validate=True),True)
            result=maintenance.import_copy(raw,opts.slug)
            print("Created offline profile:",result["slug"],"Documents:",result["documents"])


if __name__=="__main__":
    try:main()
    except (OSError,ValueError,TypeError,KeyError,AttributeError) as err:
        raise SystemExit(str(err) if isinstance(err,ValueError) else "Cannot complete the local operation.") from None
