@echo off
rem Desliga o ConnexaChat (backend, frontend, Redis e banco).
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\stop-all.ps1"
pause
