@echo off
cd /d "%~dp0"
setlocal
set "NODE=node.exe"
where node.exe >nul 2>nul && goto launch
set "NODE=%CD%\.runtime\package\bin\node.exe"
if exist "%NODE%" goto launch
echo Run Start.cmd once first to set up Node.js, close its server, then try again.
pause
exit /b 1
:launch
"%NODE%" lab.js %*
pause
