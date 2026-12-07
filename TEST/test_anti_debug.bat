@echo off
chcp 65001 >nul
echo ======================================================================
echo PROTECTION TEST: Attempting launch under a Java Debugger (JDWP)
echo ======================================================================
echo Command: java -agentlib:jdwp=transport=dt_socket,server=y,suspend=n,address=5005 EnterpriseSecretApp
echo.
java -agentlib:jdwp=transport=dt_socket,server=y,suspend=n,address=5005 EnterpriseSecretApp
echo.
echo Exit code: %errorlevel%
pause
