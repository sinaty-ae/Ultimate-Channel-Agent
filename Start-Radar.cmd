@echo off
setlocal
call "%~dp0Start.cmd" --radar-page %*
exit /b %errorlevel%
