@echo off
setlocal
cd /d "%~dp0app" || goto unpack
if not exist server.mjs goto unpack
call :check
if not errorlevel 1 goto run
choice /C YN /M "SetTalk needs Node.js 24 or later. Install Node.js LTS using winget"
if errorlevel 2 exit /b
if errorlevel 1 goto install
exit /b
:install
where winget.exe >nul 2>&1 || goto manual
winget.exe install --id OpenJS.NodeJS.LTS -e --source winget
set "PATH=%ProgramFiles%\nodejs;%PATH%"
call :check
if errorlevel 1 goto manual
:run
echo Keep this window open while using SetTalk.
node.exe boot.mjs
if errorlevel 1 pause
exit /b
:check
node.exe -e "process.exit(parseInt(process.versions.node)>=24?0:1)" >nul 2>&1
exit /b %errorlevel%
:manual
echo Install Node.js LTS 24 or newer from https://nodejs.org/ and try again.
pause
exit /b 1
:unpack
echo Extract all files before starting SetTalk.
pause
exit /b 1
