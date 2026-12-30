@echo off
setlocal
cd /d "%~dp0..\.." || exit /b 1
set PYTHONUTF8=1
set "PYTHONPATH=%CD%\.agents\skills\ultimate-channel-agent\scripts"
echo AI Voice Studio - seven Persian, English and Swedish voices. PyPI and Hugging Face.
echo Voice files about 396 MB, plus Piper, ONNX and Python dependencies.
echo No YouTube files, scripts or API keys will be sent.
choice /C YN /M "Download the offline voice engine and voices"
if errorlevel 2 exit /b
for /f "usebackq delims=" %%D in ( `python -B -c "from ultimate_channel_agent.base import HOME; print(HOME / 'studio-voice')"` ) do set "VOICEDIR=%%D"
if not defined VOICEDIR goto fail
python -B -m venv "%VOICEDIR%" || goto fail
"%VOICEDIR%\Scripts\python.exe" -I -m pip install "piper-tts==1.9.3" "onnx>=1.17,<2" || goto fail
"%VOICEDIR%\Scripts\python.exe" -I -B "%CD%\.agents\skills\ultimate-channel-agent\scripts\ultimate_channel_agent\voice_models.py" --install || goto fail
echo Voices installed. Reopen Content Studio to use them.
pause
exit /b 0
:fail
echo Installation incomplete. Check free space and the error above. No channel data was sent.
pause
exit /b 1
