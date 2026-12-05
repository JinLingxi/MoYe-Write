@echo off
chcp 65001 >nul
cd /d "%~dp0"
if exist "node.exe" (
  ".\node.exe" server.mjs
  pause
  exit /b
)
where node >nul 2>&1 || (echo Install Node.js 24 LTS first. & pause & exit /b 1)
if not exist node_modules\.package-lock.json (
  call npm ci --ignore-scripts --no-audit || (pause & exit /b 1)
)
node server.mjs
pause
