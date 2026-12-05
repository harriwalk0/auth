@echo off
chcp 65001 >nul
title Stop UnoAuth Tailscale Tunnels
cd /d "%~dp0"
echo ========================================================
echo   Stopping UnoAuth Tailscale Tunnels
echo ========================================================
powershell -ExecutionPolicy Bypass -File "%~dp0tailscale-host.ps1" -Mode stop
pause
