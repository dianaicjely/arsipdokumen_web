@echo off
title Frontend Vite - Klasifikasi Dokumen Arsip
color 0B
echo ========================================================
echo   MENJALANKAN FRONTEND VITE - KLASIFIKASI DOKUMEN ARSIP
echo   INFOLAHTADAM IV/DIPONEGORO
echo   Port: 5173
echo ========================================================
echo.

cd /d "%~dp0"
npm run dev
if errorlevel 1 (
    echo.
    echo [ERROR] Frontend terhenti.
    pause
)
