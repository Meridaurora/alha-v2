@echo off
title ALHA (Node.js) - Starting...
echo.
echo  ALHA - AI Health Assistant (Node.js + PostgreSQL backend)
echo.

:: Backend (Express) on port 8000 — reads DATABASE_URL from backend-node\.env
echo  [1/3] Starting backend on port 8000...
start "ALHA Backend (Node)" cmd /k "cd /d "%~dp0backend-node" && npm start"

timeout /t 3 /nobreak >nul

:: Frontend (unchanged) on port 3000
echo  [2/3] Starting frontend on port 3000...
start "ALHA Frontend" cmd /k "cd /d "%~dp0" && python -m http.server 3000"

timeout /t 2 /nobreak >nul

echo  [3/3] Opening browser...
start http://localhost:3000

echo.
echo  ALHA is running at http://localhost:3000
echo  Close the Backend and Frontend windows to stop it.
pause
