@echo off
chcp 65001 >nul
echo ======================================================================
echo PROTECTION TEST: Crack attempt with a fake key UNO-FAKE-CRACKED-KEY
echo ======================================================================
java EnterpriseSecretApp UNO-FAKE-CRACKED-KEY
echo.
echo Exit code: %errorlevel%
pause
