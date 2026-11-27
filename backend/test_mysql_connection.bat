@echo off
setlocal
cd /d "%~dp0"
title AttendFlow AI - Test MySQL Connection
color 0E

echo =========================================================================
echo       TRIVIK TECHNOLOGIES - ATTENDFLOW AI
echo       MYSQL DATABASE STATUS & HEALTH CHECK
echo =========================================================================
echo.

if exist ".venv\Scripts\python.exe" (
    set "PYTHON_EXE=.venv\Scripts\python.exe"
) else (
    set "PYTHON_EXE=python"
)

"%PYTHON_EXE%" database\inspect_db.py

echo.
pause
endlocal
