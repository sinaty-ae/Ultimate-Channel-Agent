@echo off
setlocal
cd /d "%~dp0..\.." || exit /b 1
set PYTHONUTF8=1
python -B tools\uca.py demo
if errorlevel 1 pause
