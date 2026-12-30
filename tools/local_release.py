"""Versioned, offline, no-admin install. Package only named application files."""
import argparse
import hashlib
from pathlib import Path
import os
import re
import sys
import tempfile
import zipfile

ROOT=Path(__file__).resolve().parents[1]
PROJECT="Ultimate-Channel-Agent"
SRC=ROOT/".agents/skills/ultimate-channel-agent/scripts/ultimate_channel_agent"
VERSION=re.search(r'^VERSION = "([\d.]+)"', (SRC/"__init__.py").read_text(encoding="utf-8"),re.M)[1]
MANIFEST="tools/release-files.txt"
OCR_HELPER=SRC/"vision-ocr.cjs"
# Only the reviewed demonstration artwork may travel with the offline README.
README_MEDIA_SHA256 = {
    "docs/showcase/ai-hub.webp": "8540b32958ca4a0876187bf06ccd73e79059f7ee5a0ebebdba8ab43fac70e7ec",
    "docs/showcase/analytics.webp": "9ade01a00fc6083e82e6016bf6c36ae9164d75a944d6fc9c2b94ad50542e98f8",
    "docs/showcase/assistant.gif": "834437714631cd0bfcf6b6b597fed326a439552e6fb65d5ef5c520ad3a80c3b3",
    "docs/showcase/banner.webp": "bd24370fa75847aac6916f4c9cd415c9feb30b536e02ca50cedc8a10e085e00e",
    "docs/showcase/competitors.webp": "d243582912ffb448d0f36f8a096a6eeb61cb66c884a8b115d191bcdedecc819a",
    "docs/showcase/dashboard.webp": "0c7e6990f6920110fc62582ee3a36bfda70b3f37a695e51f64c8d675c530ba77",
    "docs/showcase/languages.webp": "3322268ae5540f9729b45a777648aaa42a98b5ca2d81c0e74946506ba33662e5",
    "docs/showcase/privacy.webp": "ec8af812dc7af7093caa4b2a38ab2a3165c2c086fe97fe83e6df5d8941563d30",
    "docs/showcase/radar.gif": "60781dfebb7b86ee48823f202736837e3d462bfab87d482643c777c37375c77a",
    "docs/showcase/studio.gif": "c1fd24989dd9f3a9e6575518face99f58ef386cda15542de037143dd69f7c1ee",
    "docs/showcase/studio.webp": "d08261f3df51e92f580ed294e56c120f207d37a824eacdc67fa6ae21c6d732ec",
    "docs/showcase/tour.gif": "771bd99f86f22260f66b782420dd9bc187c7f6a00c9c4948fa5f186078e6a8c7",
    "docs/showcase/voice.webp": "3bb853f21f66ba8f7580027e380a86c21ac5f419c848c937bf3c28db1687184d",
}
FORBIDDEN=re.compile(rb'(?<![A-Za-z0-9+/])AIza[0-9A-Za-z_-]{30,}|ya29\.[\w.-]{30,}|(?<![A-Za-z0-9+/])1//[\w-]{25,}|"client_secret"\s*:\s*"[A-Za-z\d_-]{12,}"|[a-zA-Z]:[\\/]+Users[\\/]+[^\\/\s"<>]{2,}[\\/]',re.I)


def entries():
    manifest=(ROOT/MANIFEST).read_text(encoding="utf-8").splitlines()+[MANIFEST]
    if OCR_HELPER.relative_to(ROOT).as_posix() not in manifest:
        raise ValueError("Missing offline OCR helper in release manifest")
    if len(set(manifest))!=len(manifest):raise ValueError("Duplicate manifest entry")
    if not README_MEDIA_SHA256.keys() <= set(manifest):
        raise ValueError("Missing README artwork in release manifest")
    for name in sorted(manifest):
        src=ROOT/name
        if not name or Path(name).as_posix()!=name or ":" in name or not src.is_file() or ROOT not in src.resolve().parents or src.resolve()!=src or src.is_symlink():
            raise ValueError("Unexpected release file")
        if name not in README_MEDIA_SHA256 and src.name!="LICENSE" and src!=OCR_HELPER and src.suffix.lower() not in {".py",".js",".css",".html",".svg",".yaml",".ps1",".sh",".md",".cmd",".txt",".csv",".srt",".json"}:
            raise ValueError("Unsupported file in release")
        if src.suffix.lower()==".json" and name!="examples/channel.json":
            if src.parent!=SRC/"assets"/"i18n" or not re.fullmatch(r"[a-z]{2,3}(?:-[A-Z][a-z]{3})?(?:-[A-Z]{2})?\.json",src.name):
                raise ValueError("Unexpected JSON")
        raw=src.read_bytes()
        if name in README_MEDIA_SHA256 and hashlib.sha256(raw).hexdigest() != README_MEDIA_SHA256[name]:
            raise ValueError("Unreviewed README artwork: "+name)
        if FORBIDDEN.search(raw):raise ValueError("Local path or credential candidate in "+name)
        yield name,raw


def package(file):
    if file.exists() or file.suffix!=".zip" or ROOT in file.resolve().parents:raise ValueError("Use a new ZIP outside the project")
    docs=list(entries())
    with zipfile.ZipFile(file,"x",compression=zipfile.ZIP_DEFLATED) as out:
        for name,value in docs:out.writestr(PROJECT+"/"+name,value)
    with zipfile.ZipFile(file) as z:
        if z.testzip() or any(z.read(PROJECT+"/"+n)!=raw for n,raw in docs):raise ValueError("Corrupt release")
    return len(docs)


def install(prefix):
    base=prefix.expanduser().resolve()
    if base==ROOT or ROOT in base.parents:raise ValueError("Choose a separate installation folder")
    target=base/("v"+VERSION)
    if target.exists():raise ValueError("Already installed. Existing code and settings kept.")
    docs=list(entries())
    base.mkdir(exist_ok=True,parents=True)
    with tempfile.TemporaryDirectory(dir=base,prefix="staging-") as tmp:
        folder=Path(tmp)/"app"
        for name,raw in docs:
            path=folder/name
            path.parent.mkdir(parents=True,exist_ok=True)
            path.write_bytes(raw)
            if path.read_bytes()!=raw:raise ValueError("Copy verification failed")
            if path.suffix==".sh":path.chmod(0o755)
        if target.exists():raise ValueError("Destination exists")
        folder.rename(target)
    return target


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("op",choices=("install","bundle","verify"))
    parser.add_argument("destination",type=Path,nargs="?")
    q=parser.parse_args()
    if sys.version_info<(3,11):parser.error("Python 3.11+ required")
    if q.op=="verify":
        print("Checked",len(list(entries())),"allowlisted files.")
    elif q.op=="install":
        prefix=q.destination or (Path(os.environ.get("LOCALAPPDATA",Path.home()/".local/share"))/PROJECT)
        folder=install(prefix)
        print("Verified version",VERSION,"at",folder)
        print("Open Start.cmd or run sh tools/start-local.sh. Existing data was not copied.")
    elif q.destination:print("Verified package:",package(q.destination),"items.")
    else:parser.error("Specify an unused ZIP file.")


if __name__=="__main__":
    try:main()
    except (ValueError,OSError) as exc:raise SystemExit(str(exc))
