@echo off
setlocal DisableDelayedExpansion
if "%~1"=="" title Ultimate Channel Agent
pushd "%~dp0" || exit /b 1
set PYTHONUTF8=1
if not exist "tools\agent.py" goto incomplete
if not exist ".agents\skills\ultimate-channel-agent\scripts\ultimate_channel_agent\cli.py" goto incomplete

set "runner=python"
python -B -c "import sys; sys.exit(sys.version_info < (3, 11))" >nul 2>&1
if not errorlevel 1 goto launch
set "runner=py -3"
py -3 -B -c "import sys; sys.exit(sys.version_info < (3, 11))" >nul 2>&1
if not errorlevel 1 goto launch
echo Ultimate Channel Agent needs Python 3.11 or newer.
echo Install Python from https://www.python.org/downloads/windows/
echo Enable the Python launcher or add Python to PATH, then reopen Start.cmd.
goto failed

:incomplete
echo Extract the entire ZIP first, including the .agents and tools folders.
echo Open Start.cmd from the extracted folder.
goto failed

:launch
if "%~1"=="" echo Opening Ultimate Channel Agent in your browser. Keep this window open.
%runner% -B tools\agent.py serve %*
set "result=%errorlevel%"
popd
if not "%result%"=="0" if "%~1"=="" pause
exit /b %result%

:failed
popd
if "%~1"=="" pause
exit /b 1
