@echo off
title Pixel Horde on the TV
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo   This needs Node.js, a free program that is not on this computer yet.
  echo.
  echo   1. Open https://nodejs.org and download the version marked LTS.
  echo   2. Install it, keeping every option as it is.
  echo   3. Double-click play-tv.bat again.
  echo.
  pause
  exit /b 1
)
node play-tv.mjs %*
echo.
pause
