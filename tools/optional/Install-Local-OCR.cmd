@echo off
setlocal
cd /d "%~dp0..\.." || exit /b 1
set "PYTHONUTF8=1"
set "PYTHONPATH=%CD%\.agents\skills\ultimate-channel-agent\scripts"
if not exist "%PYTHONPATH%\ultimate_channel_agent\vision-ocr.cjs" goto fail
set "OCRDIR="
for /f "usebackq delims=" %%D in ( `python -B -c "from ultimate_channel_agent.base import HOME; print(HOME / 'vision-runtime')"` ) do set "OCRDIR=%%D"
if not defined OCRDIR goto fail
where node >nul 2>nul || goto fail
where npm.cmd >nul 2>nul || goto fail
echo Optional download of Tesseract and Persian + English language packs from npm.
echo No channel data is sent. OCR runs locally. Restart the dashboard after installation.
choice /C YN /M "Download the optional OCR engine and language packs"
if errorlevel 2 exit /b 0
if not exist "%OCRDIR%" mkdir "%OCRDIR%" || goto fail
call npm.cmd install --prefix "%OCRDIR%" --ignore-scripts --no-audit --no-fund tesseract.js@6.0.1 @tesseract.js-data/fas@1.0.0 @tesseract.js-data/eng@1.0.0
if errorlevel 1 goto fail
echo []|node "%PYTHONPATH%\ultimate_channel_agent\vision-ocr.cjs" "%OCRDIR%"
if errorlevel 1 goto fail
echo Installed.
pause
exit /b 0
:fail
echo OCR setup incomplete. Check Python, Node.js, npm and the local data directory.
pause
exit /b 1
