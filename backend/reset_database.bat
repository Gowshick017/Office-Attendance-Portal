@echo off
setlocal
cd /d "%~dp0"
title AttendFlow AI - Reset All Data to Day 1
color 0C

echo =========================================================================
echo       TRIVIK TECHNOLOGIES - ATTENDFLOW AI
echo       DATA RESET TOOL: CLEAR ALL ATTENDANCE & START FRESH
echo =========================================================================
echo.

if exist ".venv\Scripts\python.exe" (
    set "PYTHON_EXE=.venv\Scripts\python.exe"
) else (
    set "PYTHON_EXE=python"
)

"%PYTHON_EXE%" database\init_db.py

echo.
pause
endlocal
