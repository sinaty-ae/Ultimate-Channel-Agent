"""Check the exact public source tree. Offline. Never display matched contents."""
from pathlib import Path, PurePosixPath
import argparse
import os
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from tools import local_release


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def expected():
    desktop = (ROOT / local_release.MANIFEST).read_text("utf8").splitlines()
    extra = (ROOT / "tools/source-files.txt").read_text("utf8").splitlines()
    entries = desktop + extra
    require(len(entries) == len(set(entries)), "Duplicate entry")
    for name in entries:
        path = PurePosixPath(name)
        require(name and path.as_posix() == name and not path.is_absolute()
                and ".." not in path.parts and not set("\\:\0").intersection(name),
                "Invalid manifest path")
    require({"LICENSE","docs/PRIVACY.md","docs/TERMS.md","docs/SECURITY.md","docs/THIRD_PARTY_NOTICES.md",
             "README.fa.md","README.md","tools/optional/Install-Local-OCR.cmd"} <= set(desktop),
            "Missing distribution documents or installer")
    require({"tools/source-files.txt",local_release.MANIFEST,".gitignore","tools/check_source.py"} <= set(extra),
            "Missing source controls")
    require({"Start.cmd","tools/agent.py","tools/uca.py","tools/local_release.py","tools/requirements.txt",
             "tools/start-local.sh","tools/maintenance.py"} <= set(desktop), "Missing launcher or support files")
    launchers = {name for name in entries if "/" not in name and
                 Path(name).suffix.lower() in {".cmd",".bat",".py",".ps1",".sh",".exe"}}
    require(launchers == {"Start.cmd"}, "Keep optional launchers under tools")
    return set(entries)


def disk_files():
    for directory, dirs, names in os.walk(ROOT):
        parent = Path(directory)
        for folder in list(dirs):
            path = parent / folder
            if (parent == ROOT and folder == ".git") or folder == "__pycache__":
                dirs.remove(folder)
            else:
                require(not path.is_symlink() and path.resolve() == path, "Unexpected linked directory")
        for name in names:
            path = parent / name
            if path == ROOT / ".git":
                continue
            require(not path.is_symlink() and path.resolve() == path, "Unexpected linked file")
            yield path.relative_to(ROOT).as_posix()


def check_index(wanted):
    def git(*args):
        return subprocess.check_output(["git","-C",str(ROOT),*args])
    require(Path(git("rev-parse","--show-toplevel").decode().strip()).resolve() == ROOT, "Wrong Git root")
    records = git("ls-files","--stage","-z").decode("utf8").split("\0")
    names = set()
    for entry in filter(None, records):
        meta, name = entry.split("\t",1)
        mode, _, stage = meta.split()
        require(mode in ("100644","100755") and stage == "0", "Only ordinary staged files are permitted")
        names.add(name)
    require(names == wanted, "Git index differs from the public manifests")
    git("diff","--quiet","--")


def check(index=False):
    wanted = expected()
    actual = set(disk_files())
    require(wanted == actual, "Unlisted files: %d. Missing files: %d." %
            (len(actual-wanted),len(wanted-actual)))
    desktop = dict(local_release.entries())
    personal = re.compile(rb"(?:[a-z]:[\\/]+Users[\\/]+[^\s\\/]+[\\/]|/home/[\w.-]+/|/Users/[\w.-]+/)",re.I)
    sensitive = re.compile(rb"(?:-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|"
                           rb"(?:sk-(?:proj-|ant-)?|github_pat_|ghp_)[A-Za-z0-9_-]{24,}|"
                           rb"(?i:refresh_token|access_token)[\"']?\s*[:=]\s*[\"'][A-Za-z0-9._-]{32,})")
    for name in sorted(wanted):
        data = (ROOT/name).read_bytes()
        if name in local_release.README_MEDIA_SHA256:
            # entries() has verified the exact bytes against the approved digest.
            require(data == desktop.get(name), "README artwork differs from release: "+name)
        else:
            require(b"\x00" not in data, "Unexpected binary file: "+name)
            data.decode("utf8")
        if name not in desktop:
            require(not local_release.FORBIDDEN.search(data), "Review text in "+name)
        require(not personal.search(data) and not sensitive.search(data), "Review text in "+name)
    if index:
        check_index(wanted)
    print("Verified %d source files and %d desktop files%s." %
          (len(wanted),len(desktop)," including Git index" if index else ""))


if __name__ == "__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--index",action="store_true",help="also check staged files and reject unstaged edits")
    try:
        check(parser.parse_args().index)
    except (OSError,ValueError,subprocess.CalledProcessError) as err:
        raise SystemExit(str(err)) from None
