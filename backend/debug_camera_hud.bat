@echo off
setlocal
cd /d "%~dp0"
title AttendFlow AI - Camera Debug HUD (Viewfinder Mode)
color 0B

echo =========================================================================
echo       TRIVIK TECHNOLOGIES - ATTENDFLOW AI
echo       CAMERA DEBUG HUD (VISUAL VIEWFINDER MODE)
echo =========================================================================
echo.
echo Launching camera with visual HUD overlay for alignment / testing...
echo (Note: Startup and automatic background mode do NOT open this window).
echo Press 'Q' or ESC in the camera window to dismiss.
echo.

call "%~dp0scripts\run_laptop_attendance.bat" --gui --force

pause
endlocal
