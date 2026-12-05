@echo off
chcp 65001 >nul
title UnoAuth + Tailscale Serve (Private Tailnet)
cd /d "%~dp0"
echo ========================================================
echo   Starting UnoAuth with Tailscale Serve (Tailnet)
echo ========================================================
powershell -ExecutionPolicy Bypass -File "%~dp0tailscale-host.ps1" -Mode start-all
pause
