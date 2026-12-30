@echo off
setlocal
if "%~1"=="" title Ultimate Channel Agent
cd /d "%~dp0"
set PYTHONUTF8=1
python -B agent.py serve %*
if errorlevel 1 pause
