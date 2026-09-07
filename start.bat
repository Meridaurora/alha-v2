@echo off
title ALHA - Başlatılıyor...
echo.
echo  ╔══════════════════════════════════════╗
echo  ║     ALHA - AI Health Assistant       ║
echo  ╚══════════════════════════════════════╝
echo.

:: Backend'i ayrı pencerede başlat
echo  [1/2] Backend başlatılıyor (port 8000)...
:: ANTHROPIC_API_KEY ortam degiskeni set edilmisse vision ozelligi aktif olur.
:: Ayarlama: set ANTHROPIC_API_KEY=sk-ant-... komutunu bu satirin oncesine ekle.
start "ALHA Backend" cmd /k "cd /d "%~dp0" && uvicorn main:app --port 8000"

:: 2 saniye bekle backend ayağa kalksın
timeout /t 2 /nobreak >nul

:: Frontend server'ı ayrı pencerede başlat
echo  [2/2] Frontend server başlatılıyor (port 3000)...
start "ALHA Frontend" cmd /k "cd /d "%~dp0" && python -m http.server 3000"

:: 2 saniye bekle
timeout /t 2 /nobreak >nul

:: Tarayıcıda aç
echo  [3/3] Tarayıcı açılıyor...
start http://localhost:3000

echo.
echo  ✓ ALHA çalışıyor → http://localhost:3000
echo.
echo  Kapatmak için Backend ve Frontend pencerelerini kapatın.
pause
