"""Local entry point. Run python tools/agent.py --help for the command line."""
import sys
from pathlib import Path

if __name__ == "__main__":
    sys.dont_write_bytecode = True
    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / ".agents/skills/ultimate-channel-agent/scripts"))
    from ultimate_channel_agent.cli import main
    main()
