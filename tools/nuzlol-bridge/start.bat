@echo off
rem NuzLoL local bridge: lets the JungleDiff NuzLoL page read the League client on this PC.
title Pont NuzLoL
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js est introuvable : installe-le depuis https://nodejs.org puis relance ce fichier.
  pause
  exit /b 1
)
node "%~dp0bridge.mjs"
pause
