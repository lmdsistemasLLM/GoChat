@echo off
rem Liga o ConnexaChat (banco, Redis, backend e frontend). Pode criar um atalho deste arquivo na Area de Trabalho.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start-all.ps1"
pause
