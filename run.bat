@echo off
setlocal
cd /d "%~dp0"
title StyleAR - Virtual Fitting Room
if not exist "backend\venv\Scripts\python.exe" (
    echo Missing backend virtual environment. No packages were installed.
    pause
    exit /b 1
)
"backend\venv\Scripts\python.exe" -B "backend\launch_local.py"
if errorlevel 1 (
    pause
    exit /b 1
)
