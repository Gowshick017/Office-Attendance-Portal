@echo off
setlocal
cd /d "%~dp0"
title AttendFlow AI - Setup Laptop Startup Face Attendance
color 0B

echo =========================================================================
echo       TRIVIK TECHNOLOGIES - ATTENDFLOW AI
echo       LAPTOP STARTUP AUTO-ATTENDANCE INSTALLER
echo =========================================================================
echo.
echo Registering automatic face recognition attendance when you turn on your laptop...
echo.

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\setup_startup.ps1"

echo.
echo =========================================================================
echo  [SUCCESS] LAPTOP STARTUP FACE ATTENDANCE CONFIGURED SUCCESSFULLY!
echo =========================================================================
echo.
echo What happens now?
echo  1. Every time you turn on your laptop and log in, the system will:
echo     - Check if your attendance is already marked today.
echo     - If not marked, activate your laptop webcam automatically.
echo     - Scan and verify your face with anti-spoofing liveness protection.
echo     - Mark your attendance and issue an authenticated session token.
echo     - Instantly turn off the camera hardware.
echo     - Display a native Windows Toast notification and play a success chime!
echo.
echo  2. To test the face recognition immediately, run:
echo     test_face_recognition.bat
echo.
echo  3. To disable auto-startup at any time, run:
echo     remove_laptop_startup.bat
echo =========================================================================
echo.
pause
endlocal
