@echo off
setlocal
cd /d "%~dp0"
title AttendFlow AI - Relational Database Inspector
color 0B

echo =========================================================================
echo       TRIVIK TECHNOLOGIES - ATTENDFLOW AI
echo       RELATIONAL DATABASE INSPECTION TOOL
echo =========================================================================
echo.

python database\inspect_db.py

echo.
pause
endlocal
