@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>&1
if errorlevel 1 (
 echo Install Node.js 20 or later, then restart this launcher.
 pause
 exit /b 1
)
if not exist "%~dp0settalk-codex.cjs" (
 echo Keep settalk-codex.cjs next to this launcher.
 pause
 exit /b 1
)
echo SetTalk subscription connector. Keep this window open. Stop with Ctrl+C.
if exist "%USERPROFILE%\.settalk\subscriptions.json" (
 node.exe "%~dp0settalk-codex.cjs" --saved
) else (
 node.exe "%~dp0settalk-codex.cjs" --save
)
pause
endlocal
