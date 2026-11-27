@echo off
setlocal
cd /d "%~dp0"
title AttendFlow AI - Reset Today's Attendance (For Testing)
color 0E

echo =========================================================================
echo       TRIVIK TECHNOLOGIES - ATTENDFLOW AI
echo       RESET TODAY'S ATTENDANCE FOR TESTING
echo =========================================================================
echo.
echo Clearing today's attendance record and startup completion markers...
echo.

python scripts\reset_today.py

echo.
pause
endlocal
