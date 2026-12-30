@echo off
setlocal
title Ultimate Channel Agent - Local rehearsal
echo Practice board only. Changes last until the review server stops.
call "%~dp0..\..\Start.cmd" --review-page
exit /b %errorlevel%
