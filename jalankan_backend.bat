@echo off
title Backend Flask - Klasifikasi Dokumen Arsip
color 0A
echo ========================================================
echo   MENJALANKAN BACKEND FLASK - KLASIFIKASI DOKUMEN ARSIP
echo   INFOLAHTADAM IV/DIPONEGORO
echo   Port: 5000 (Akses dari Browser / HP)
echo ========================================================
echo.

cd /d "%~dp0"

if exist "venv\Scripts\python.exe" (
    echo [INFO] Menjalankan backend dengan Python Virtualenv...
    venv\Scripts\python.exe backend\app.py
) else (
    echo [INFO] Menjalankan backend dengan Python Global...
    python backend\app.py
)

if errorlevel 1 (
    echo.
    echo [ERROR] Backend terhenti atau terjadi kesalahan.
    pause
)
