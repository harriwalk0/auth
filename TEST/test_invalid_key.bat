@echo off
chcp 65001 >nul
echo ======================================================================
echo ТЕСТ ЗАЩИТЫ: Попытка взлома с фейковым ключом UNO-FAKE-CRACKED-KEY
echo ======================================================================
java EnterpriseSecretApp UNO-FAKE-CRACKED-KEY
echo.
echo Код выхода: %errorlevel%
pause
