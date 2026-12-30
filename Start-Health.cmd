@echo off
setlocal
call "%~dp0Start.cmd" --health-page %*
exit /b %errorlevel%
