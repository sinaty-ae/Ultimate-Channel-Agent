@echo off
setlocal
call "%~dp0Start.cmd" --pulse-page %*
exit /b %errorlevel%
