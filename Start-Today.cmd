@echo off
setlocal
call "%~dp0Start.cmd" --today-page %*
exit /b %errorlevel%
