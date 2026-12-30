"""Local entry point. Run python agent.py --help for the command line."""
import sys
from pathlib import Path

if __name__ == "__main__":
    sys.dont_write_bytecode = True
    sys.path.insert(0, str(Path(__file__).resolve().parent / ".agents/skills/persian-youtube-agent/scripts"))
    from pya.cli import main
    main()
