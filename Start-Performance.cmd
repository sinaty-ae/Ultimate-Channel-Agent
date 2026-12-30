@echo off
setlocal
call "%~dp0Start.cmd" --performance-page %*
exit /b %errorlevel%
