@echo off
rem Double-click to enter the Drime token. It stays invisible and goes to the Windows Credential Manager.
cd /d "%~dp0.."
where node >nul 2>nul || (echo Node.js 22 or newer is needed: https://nodejs.org & pause & exit /b 1)
if not exist dist\index.js (
  call npm ci || (pause & exit /b 1)
  call npm run build || (pause & exit /b 1)
)
node dist\index.js setup
pause
