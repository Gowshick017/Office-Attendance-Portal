@echo off
setlocal
cd /d "%~dp0"
title AttendFlow AI - Background Face Attendance Test Runner
color 0A

echo =========================================================================
echo       TRIVIK TECHNOLOGIES - ATTENDFLOW AI
echo       AUTONOMOUS BACKGROUND FACE RECOGNITION TEST
echo =========================================================================
echo.
echo Face recognition is running silently in the background:
echo   * NO camera window or website will open.
echo   * Detection & anti-spoofing run completely in memory.
echo   * Attendance is marked and verified automatically.
echo   * Laptop camera hardware is deactivated immediately after detection.
echo   * A Windows notification will appear once marked.
echo.
echo Please look towards your laptop webcam now...
echo.

call "%~dp0scripts\run_laptop_attendance.bat" --silent --force

echo.
echo =========================================================================
echo  Background recognition finished! Check your Windows desktop toast.
echo =========================================================================
echo.
pause
endlocal
