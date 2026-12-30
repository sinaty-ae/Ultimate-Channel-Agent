@echo off
setlocal
call "%~dp0Start.cmd" --hub-page %*
exit /b %errorlevel%
