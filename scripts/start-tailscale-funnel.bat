@echo off
chcp 65001 >nul
title UnoAuth + Tailscale Funnel (Public Internet)
cd /d "%~dp0"
echo ========================================================
echo   Starting UnoAuth with Tailscale Funnel (Public Internet)
echo ========================================================
powershell -ExecutionPolicy Bypass -File "%~dp0tailscale-host.ps1" -Mode funnel
pause
