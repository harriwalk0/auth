@echo off
chcp 65001 >nul
echo [Compiling UnoShield Java Protection...]
javac --release 8 -d . unoauth/security/UnoShield.java EnterpriseSecretApp.java
if %errorlevel% neq 0 (
    echo [ERROR] Compilation failed!
    pause
    exit /b %errorlevel%
)
echo [SUCCESS] Build complete! Classes generated.
