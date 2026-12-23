@echo off
title Teachify
cd /d "%~dp0"
py -3 --version >nul 2>&1 && (py -3 serve.py --open & goto end)
python --version >nul 2>&1 && (python serve.py --open & goto end)
echo Teachify needs Python, which is free.
echo.
echo 1. Download it from https://www.python.org/downloads/
echo 2. In the installer, tick "Add python.exe to PATH".
echo 3. Open this file again.
:end
echo.
pause
