"""The offline voice bank. Only tools/optional/Install-Voice.cmd calls install()."""
from pathlib import Path
import hashlib

BANK = {
    "reza": ("fa","fa_IR-reza_ibrahim-medium",None),
    "piper": ("fa", "fa_IR-amir-medium", None),
    "mana": ("fa", "fa_IR-mana-medium", None),
    "en_m": ("en", "en_US-libritts_r-medium", 5),
    "en_f": ("en", "en_US-libritts_r-medium", 0),
    "sv_m": ("sv", "sv_SE-nst-medium", None),
    "sv_f": ("sv", "sv_SE-alma-medium", None),
}
# Pinned model AND phoneme table. Never load a model path supplied by a project.
CHECKSUMS = {
    "fa_IR-reza_ibrahim-medium": ("2651a4faf8cd2ccc3c66d2bfee165a3513e7ad65aabea99773bb756aab7b51ec",
                                 "cf082030ba08b2fa75feab74fdcd924f3a3d17e48dbfd4a47b56db645245a6ad"),
    "fa_IR-amir-medium": ("e8c2f4c8381bec787bec81cedf6d0b32ddeb5eaeb136cc1c554014614eefe443",
                          "fd8f253ea8b1233416d13fecc224ac72aede19e6eaf10a8ec9002dae46969130"),
    "fa_IR-mana-medium": ("e390c0e74ba71fd97c49ba662ee0c6e1724b462ba2d4561698af4f564840f126",
                          "d102276a05436613a05e1fbad8f125abcf8f56759aaf4fd36adf216653949997"),
    "en_US-libritts_r-medium": ("10bb85e071d616fcf4071f369f1799d0491492ab3c5d552ec19fb548fac13195",
                                "b471dc60d2d8335e819c393d196d6fbf792817f40051257b269878505bc9afb3"),
    "sv_SE-nst-medium": ("df011f56825a59dd1efc080c38a65a1ef70407e60f63050e9246f43a3d7e471e",
                         "d45dd74cbb4eca58694bf04a97e243044092476f28a55ae26424f0653086980a"),
    "sv_SE-alma-medium": ("f75455eb6afeb1db9e2905d5bd7e4115afcd3710e0d399b6a40981766d32fedc",
                          "6924380892f769afa92fc6b28ff91d558690d7fb4e3ef8cbf821cefadc8f38fe"),
}


def digest(path):
    with path.open("rb") as f:
        h = hashlib.sha256()
        for block in iter(lambda: f.read(1024 * 1024), b""):
            h.update(block)
        return h.hexdigest()


def install(home):
    import tempfile
    import urllib.request
    for model, hashes in CHECKSUMS.items():
        locale, name, size = model.split("-")
        base = ("MahtaFetrat/Mana-Persian-Piper/resolve/main" if name == "mana" else
                f"rhasspy/piper-voices/resolve/main/{locale[:2]}/{locale}/{name}/{size}")
        for suffix, sha in zip((".onnx", ".onnx.json"), hashes):
            dest = home / (model + suffix)
            if dest.exists():
                if digest(dest) != sha:
                    raise ValueError(f"Different file already present. Preserved: {dest}")
                continue
            print("Downloading", dest.name, flush=True)
            with tempfile.TemporaryDirectory(dir=home) as tmp:
                src = Path(tmp) / dest.name
                url = "https://huggingface.co/" + base + "/" + dest.name
                with urllib.request.urlopen(url, timeout=120) as conn, src.open("xb") as f:
                    for part in iter(lambda: conn.read(1024 * 512), b""):
                        if f.tell() + len(part) > 85_000_000:
                            raise ValueError("Unexpected file size")
                        f.write(part)
                if digest(src) != sha:
                    raise ValueError("Model verification failed")
                src.rename(dest)


if __name__ == "__main__":
    import sys
    if sys.argv[1:] != ["--install"] or Path(sys.prefix).name != "studio-voice":
        raise SystemExit("Use tools/optional/Install-Voice.cmd")
    install(Path(sys.prefix))
