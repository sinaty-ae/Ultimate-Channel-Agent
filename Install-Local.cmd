@echo off
setlocal
cd /d "%~dp0"
set PYTHONUTF8=1
python -B local_release.py install %*
if errorlevel 1 pause
