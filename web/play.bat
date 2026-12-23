@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Please install Node.js from https://nodejs.org & pause & exit /b 1)
start "" http://localhost:8080
node serve.mjs 8080
pause
