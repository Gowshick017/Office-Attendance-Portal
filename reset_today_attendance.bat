@echo off
setlocal
cd /d "%~dp0backend"
call reset_today_attendance.bat
endlocal
