@echo off
setlocal
call "%~dp0Start.cmd" --profiles-page %*
exit /b %errorlevel%
