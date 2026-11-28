@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul || (echo Please install Node.js 24 LTS. & pause & exit /b 1)
if not exist node_modules\vite\bin\vite.js (
  call npm ci || (pause & exit /b 1)
)
if not exist dist\index.html (
  call npm run build || (pause & exit /b 1)
)
powershell -NoProfile -Command "try { $r=Invoke-WebRequest -Uri 'http://127.0.0.1:4176/' -UseBasicParsing -TimeoutSec 2; if($r.Content.Contains('hyrule-cartridge')) { exit 0 } } catch {}; exit 1"
if not errorlevel 1 (
  start "" http://127.0.0.1:4176/
  exit /b 0
)
call npm run play
if errorlevel 1 pause
