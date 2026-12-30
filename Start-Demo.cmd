@echo off
setlocal
cd /d "%~dp0"
set PYTHONUTF8=1
python -B uca.py demo
if errorlevel 1 pause
