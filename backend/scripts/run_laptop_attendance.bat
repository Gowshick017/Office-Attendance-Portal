@echo off
setlocal
cd /d "%~dp0\.."

REM Detect Python interpreter with verified biometric AI packages
set "PY_BIN="

if exist "%~dp0..\.venv\Scripts\python.exe" (
    "%~dp0..\.venv\Scripts\python.exe" -c "import cv2, insightface" >nul 2>nul
    if not errorlevel 1 (
        set "PY_BIN=%~dp0..\.venv\Scripts\python.exe"
    )
)

if not defined PY_BIN (
    if exist "%LOCALAPPDATA%\Programs\Python\Python310\python.exe" (
        "%LOCALAPPDATA%\Programs\Python\Python310\python.exe" -c "import cv2, insightface" >nul 2>nul
        if not errorlevel 1 (
            set "PY_BIN=%LOCALAPPDATA%\Programs\Python\Python310\python.exe"
        )
    )
)

if not defined PY_BIN (
    if exist "%~dp0..\.venv\Scripts\python.exe" (
        set "PY_BIN=%~dp0..\.venv\Scripts\python.exe"
    ) else (
        set "PY_BIN=python"
    )
)

"%PY_BIN%" scripts\laptop_startup_attendance.py %*
endlocal
