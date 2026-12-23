@echo off
cd /d "%~dp0"
setlocal
set "NODE=node.exe"
where node.exe >nul 2>nul && goto launch
set "NODE=%CD%\.runtime\package\bin\node.exe"
if exist "%NODE%" goto launch
echo Downloading portable Node.js for Windows x64...
if not exist .runtime mkdir .runtime
powershell -NoProfile -Command "$ErrorActionPreference='Stop'; $p='.runtime/node.tgz'; Invoke-WebRequest -UseBasicParsing 'https://registry.npmjs.org/node-win-x64/-/node-win-x64-24.24.0.tgz' -OutFile $p; if([Convert]::ToBase64String([Security.Cryptography.SHA512]::Create().ComputeHash([IO.File]::ReadAllBytes($p))) -cne '3ZX45wc1m2tT3N/wBIqR2WlsmrdjJXJmjx99iR8PeYEdf0ZnYdSGPXITCanxm9fWG9fGSvi7YePeBhoiM4lqvw=='){throw 'Download verification failed'}"
if errorlevel 1 goto fail
tar -xzf .runtime\node.tgz -C .runtime
if errorlevel 1 goto fail
:launch
start "OpenStream server - close to stop" "%NODE%" host.cjs
timeout /t 2 /nobreak >nul
if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" (
 start "" "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" --app=http://127.0.0.1:4780/
) else (
 start "" http://127.0.0.1:4780/
)
exit /b
:fail
echo Setup failed. Install Node.js 24 and try again.
pause
