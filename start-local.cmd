@echo off
setlocal
cd /d "%~dp0"
if exist "node_modules\.bin\next.cmd" (
  call node_modules\.bin\next.cmd dev --hostname localhost --port 3000
) else (
  node local-server.mjs
)
if errorlevel 1 pause
