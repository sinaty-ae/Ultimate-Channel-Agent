@echo off
setlocal
call "%~dp0Start.cmd" --production-page %*
exit /b %errorlevel%
