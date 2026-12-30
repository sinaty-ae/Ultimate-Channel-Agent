@echo off
setlocal
call "%~dp0Start.cmd" --growth-page %*
exit /b %errorlevel%
