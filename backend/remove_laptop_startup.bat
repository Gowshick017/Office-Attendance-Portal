@echo off
setlocal
cd /d "%~dp0"
title AttendFlow AI - Remove Laptop Startup Auto-Attendance
color 0C

echo =========================================================================
echo       TRIVIK TECHNOLOGIES - ATTENDFLOW AI
echo       LAPTOP STARTUP AUTO-ATTENDANCE UNINSTALLER
echo =========================================================================
echo.

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\setup_startup.ps1" -Uninstall

echo.
pause
endlocal
