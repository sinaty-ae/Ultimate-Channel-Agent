@echo off
setlocal
cd /d "%~dp0..\.." || exit /b 1
set PYTHONUTF8=1
python -B tools\local_release.py install %*
if errorlevel 1 pause
