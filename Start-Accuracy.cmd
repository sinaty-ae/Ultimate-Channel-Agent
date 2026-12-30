@echo off
setlocal
call "%~dp0Start.cmd" --accuracy-page %*
exit /b %errorlevel%
