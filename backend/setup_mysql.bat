@echo off
setlocal
cd /d "%~dp0"
title AttendFlow AI - MySQL Database Setup & Migration Tool
color 0A

echo =========================================================================
echo       TRIVIK TECHNOLOGIES - ATTENDFLOW AI
echo       MYSQL WORKBENCH / MYSQL SERVER SETUP TOOL
echo       Target Schema: attendance_flow
echo =========================================================================
echo.

if exist ".venv\Scripts\python.exe" (
    set "PYTHON_EXE=.venv\Scripts\python.exe"
) else (
    set "PYTHON_EXE=python"
)

"%PYTHON_EXE%" database\init_db.py

echo.
echo =========================================================================
pause
endlocal
