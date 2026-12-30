"""Ultimate Channel Agent desktop entry. The existing agent.py CLI remains supported."""
from pathlib import Path
import os
import runpy
import sys
import tempfile

def main():
    entry=Path(__file__).with_name("agent.py")
    sys.dont_write_bytecode=True
    if len(sys.argv)>1 and sys.argv[1]=="demo":
        with tempfile.TemporaryDirectory(prefix="uca-demo-") as home:
            os.environ["PYA_HOME"]=home
            os.environ["UCA_TEMPORARY_DEMO"]="1"
            sys.argv=[str(entry),"serve"]+sys.argv[2:]
            runpy.run_path(str(entry),run_name="__main__")
    else:
        runpy.run_path(str(entry),run_name="__main__")


if __name__=="__main__":main()
