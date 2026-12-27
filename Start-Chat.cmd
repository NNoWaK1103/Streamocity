@echo off
cd /d "%~dp0"
setlocal
set "NODE=node.exe"
node.exe -e "require('node:sqlite')" >nul 2>nul && goto launch
set "NODE=%CD%\.runtime\package\bin\node.exe"
if exist "%NODE%" goto launch
echo Downloading portable Node.js for Windows x64...
if not exist .runtime mkdir .runtime
powershell -NoProfile -Command "$ErrorActionPreference='Stop'; $p='.runtime/node.tgz'; Invoke-WebRequest -UseBasicParsing 'https://registry.npmjs.org/node-win-x64/-/node-win-x64-24.24.0.tgz' -OutFile $p; if([Convert]::ToBase64String([Security.Cryptography.SHA512]::Create().ComputeHash([IO.File]::ReadAllBytes($p))) -cne '3ZX45wc1m2tT3N/wBIqR2WlsmrdjJXJmjx99iR8PeYEdf0ZnYdSGPXITCanxm9fWG9fGSvi7YePeBhoiM4lqvw=='){throw 'Download verification failed'}"
if errorlevel 1 goto fail
tar -xzf .runtime\node.tgz -C .runtime
if errorlevel 1 goto fail
:launch
echo Messages and files are stored in the chat-data folder.
start "OpenStream Chat server - close to stop" "%NODE%" chat\host.cjs
timeout /t 2 /nobreak >nul
start "" http://127.0.0.1:4790/
exit /b
:fail
echo Setup failed. Install Node.js 24 and try again.
pause
