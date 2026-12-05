@echo off
chcp 65001 >nul
echo ======================================================================
echo ТЕСТ ЗАЩИТЫ: Попытка запуска под Java Debugger (JDWP)
echo ======================================================================
echo Команда: java -agentlib:jdwp=transport=dt_socket,server=y,suspend=n,address=5005 EnterpriseSecretApp
echo.
java -agentlib:jdwp=transport=dt_socket,server=y,suspend=n,address=5005 EnterpriseSecretApp
echo.
echo Код выхода: %errorlevel%
pause
