@echo off
setlocal
call "%~dp0Start.cmd" --strategy-page %*
exit /b %errorlevel%
