---
name: unoauth-integration
description: "UnoAuth Integration Guide: Complete reference for integrating UnoAuth licensing, HWID binding, anti-debug shield, entitlements, and auto-updates into C++, Python, C#, Lua (Roblox), Node.js, and REST API."
category: authentication
risk: safe
source: local
date_added: "2026-10-03"
---

# UnoAuth Integration Guide (C++, Python, C#, Lua Roblox, Node.js & REST)

Официальное практическое руководство и база знаний по интеграции системы лицензирования и защиты **UnoAuth** (`https://unoauth.su`) в клиентские приложения, загрузчики (лоадеры), читы, десктопный софт, скрипты Roblox и бэкенд-сервисы.

---

## 1. Архитектура и золотые правила безопасности

### 1.1. Клиентские SDK vs. Серверный API разработчика

| Сущность | Где используется | Допустимые реквизиты | Доступные эндпоинты |
| :--- | :--- | :--- | :--- |
| **Клиентский софт (End-User)** | C++, C#, Python, Lua Roblox, Electron | `AppId` (slug), `HWID`, `License Key`, публичный URL сервера | `/api/v1/license/activate`, `/api/v1/roblox/activate`, `/api/v1/roblox/verify`, `/api/v1/update/check` |
| **Сервер разработчика (Admin)** | Бэкенд магазина, Telegram-бот, Discord-бот | `App Secret` (`uas_...`), API-токены | `/api/v1/developer/*`, `/api/v1/seller/*`, `/api/v1/admin/*` |

> [!CAUTION]
> **Главное правило безопасности (Zero-Client-Secrets):**
> **НИКОГДА** не зашивайте `App Secret` (`uas_...`) или приватные ключи в клиентские `.exe`, `.dll`, `.py`, `.lua` файлы! 
> Клиентские SDK работают **исключительно с публичными данными** (`AppId` + `Ключ пользователя` + `HWID`). Сервер сам верифицирует лицензию и возвращает статус, срок действия и список разрешённых фич (Entitlements).

---

## 2. Интеграция C++ (Header-Only `UnoAuth.hpp`)

* **Расположение в репозитории:** [`sdk/UnoAuth.hpp`](file:///c:/Users/MISHA%20LITVIN/Documents/GitHub/auth/sdk/UnoAuth.hpp)
* **Совместимость:** Windows 10 / 11 (MSVC, MinGW, Clang), C++17 и выше.
* **Зависимости:** Не требует сторонних библиотек. Использует только стандартный Win32 API (`winhttp.lib`, `bcrypt.lib`/CryptoAPI).

### 2.1. Возможности C++ SDK
* Автоматическая генерация надежного аппаратного HWID (`MachineGuid` + `VolumeSerialNumber` + `ComputerName` + `SHA-256`).
* Встроенный антиотладочный щит **UnoShield** (`IsDebuggerPresent`, `CheckRemoteDebuggerPresent`, проверка PEB `BeingDebugged`, флаги кучи `NtGlobalFlag`).
* Активация лицензий через защищённый HTTPS (`WinHTTP`).
* Проверка прав и тарифных фич (`HasEntitlement("aimbot")`).
* Автоматическая проверка обновлений приложения (`CheckUpdate`).

### 2.2. Готовый пример интеграции C++

```cpp
#include <iostream>
#include <string>
#include "sdk/UnoAuth.hpp"

// Линковка WinHTTP (если не указано в свойствах проекта)
#pragma comment(lib, "winhttp.lib")

int main() {
    // 1. Инициализация (передаем App ID вашего приложения из панели unoauth.su)
    UnoAuthSDK::UnoAuth auth("my_cool_app", L"unoauth.su", 443, true);

    std::cout << "[UnoAuth] Ваш HWID: " << auth.getHWID() << std::endl;

    // 2. Проверка на наличие отладчиков (Cheat Engine, x64dbg, IDA Pro)
    if (UnoAuthSDK::UnoAuth::CheckDebuggerPresent()) {
        std::cerr << "[ОШИБКА] Обнаружен отладчик! Завершение процесса." << std::endl;
        return 1;
    }

    // 3. Запрос ключа у пользователя
    std::cout << "Введите лицензионный ключ: ";
    std::string key;
    std::cin >> key;

    // 4. Активация лицензии и привязка к HWID
    std::cout << "Авторизация на сервере unoauth.su..." << std::endl;
    if (!auth.Login(key)) {
        std::cerr << "[ОШИБКА] Не удалось войти: " << auth.getLastError() << std::endl;
        system("pause");
        return 1;
    }

    // 5. Успешный вход — получение данных лицензии
    const auto& lic = auth.getLicenseInfo();
    std::cout << "========================================" << std::endl;
    std::cout << " Успешный вход в приложение: " << lic.appName << std::endl;
    std::cout << " Тарифный план: " << lic.plan << std::endl;
    std::cout << " Действителен до: " << lic.expiresAt << std::endl;
    std::cout << "========================================" << std::endl;

    // 6. Проверка доступа к отдельным функциям (Entitlements / Фичи)
    if (auth.HasEntitlement("vip_features")) {
        std::cout << "[+] VIP функции разблокированы!" << std::endl;
    } else {
        std::cout << "[-] VIP функции недоступны для вашего тарифа." << std::endl;
    }

    // 7. Проверка обновлений (Auto-Updater)
    UnoAuthSDK::UpdateInfo update;
    if (auth.CheckUpdate("1.0.0", "stable", update)) {
        if (update.updateAvailable) {
            std::cout << "[!] Доступно обновление до версии " << update.latestVersion << std::endl;
            std::cout << "    Ссылка: " << update.downloadUrl << std::endl;
            if (update.isMandatory) {
                std::cout << "[!] Обновление обязательно. Пожалуйста, обновитесь!" << std::endl;
                system("pause");
                return 0;
            }
        }
    }

    std::cout << "\nЗапуск основного функционала программы..." << std::endl;
    // [Основной код вашего приложения]
    system("pause");
    return 0;
}
```

---

## 3. Интеграция Python

* **Расположение в репозитории:** [`sdk/license_sdk.py`](file:///c:/Users/MISHA%20LITVIN/Documents/GitHub/auth/sdk/license_sdk.py)
* **Зависимости:** `pip install requests cryptography`

В Python поддерживается два варианта интеграции:
1. **Защищенный криптографический клиент (`UnoAuthLicenseSDK`)** — использует эфемерные ключи RSA-2048, Challenge-Response рукопожатие, шифрование AES-256-GCM и защиту от подделки запросов (TamperingDetectedError).
2. **Простой легковесный REST-клиент** — стандартный HTTPS запрос.

### 3.1. Защищенный клиент с шифрованием (`UnoAuthLicenseSDK`)

```python
import sys
from sdk.license_sdk import UnoAuthLicenseSDK, LicenseError, TamperingDetectedError

def main():
    # 1. Инициализация SDK с вашим App ID
    sdk = UnoAuthLicenseSDK(
        app_id="app-4a363011",
        server_url="https://unoauth.su",
        verify_tls=True
    )

    # 2. Получение аппаратного HWID машины
    hwid = sdk.get_hwid()
    print(f"[*] Локальный HWID: {hwid}")

    # 3. Ввод ключа
    license_key = input("Введите лицензионный ключ: ").strip()

    try:
        # 4. Активация с криптографическим подтверждением
        print("[*] Проверка лицензии...")
        data = sdk.activate_license(license_key=license_key, hwid=hwid)
        
        print("=" * 40)
        print(f"[+] Лицензия подтверждена! Добро пожаловать, {data.get('appName')}")
        print(f"[+] Тариф: {data.get('plan')}")
        print(f"[+] Окончание: {data.get('expiresAt')}")
        print("=" * 40)

        # 5. Проверка прав (Entitlements)
        entitlements = data.get("entitlements", [])
        if "premium" in entitlements:
            print("[+] Премиум режим активирован")

    except TamperingDetectedError as e:
        print(f"[КРИТИЧЕСКАЯ ОШИБКА] Обнаружена попытка подделки ответов сервера: {e}")
        sys.exit(1)
    except LicenseError as e:
        print(f"[-] Ошибка лицензии: {e}")
        sys.exit(1)
    except Exception as e:
        print(f"[-] Ошибка подключения: {e}")
        sys.exit(1)

if __name__ == "__main__":
    main()
```

### 3.2. Легковесный вариант (через чистый `requests`)

```python
import requests
import hashlib
import subprocess

def get_hwid():
    try:
        cmd = 'powershell "(Get-CimInstance -Class Win32_ComputerSystemProduct).UUID"'
        uuid = subprocess.check_output(cmd, shell=True).decode().strip()
        return "HWID-" + hashlib.sha256(uuid.encode()).hexdigest()[:32]
    except Exception:
        return "HWID-DEFAULT-CLIENT"

def login_unoauth(app_id, license_key):
    hwid = get_hwid()
    resp = requests.post(
        "https://unoauth.su/api/v1/license/activate",
        json={"appSlug": app_id, "key": license_key, "hwid": hwid},
        timeout=8
    )
    data = resp.json()
    if data.get("valid"):
        print(f"Успешный вход! План: {data.get('plan')}")
        return True, data
    else:
        print(f"Ошибка: {data.get('error', 'Неверный ключ')}")
        return False, None
```

---

## 4. Интеграция C# / .NET

* **Расположение в репозитории:** [`sdk/UnoAuth.cs`](file:///c:/Users/MISHA%20LITVIN/Documents/GitHub/auth/sdk/UnoAuth.cs)
* **Совместимость:** .NET Framework 4.6.1+, .NET Standard 2.0, .NET 6/7/8/9 (WPF, WinForms, Console, Unity).

### 4.1. Готовый пример C# (.NET)

```csharp
using System;
using System.Threading.Tasks;
using UnoAuthSDK;

class Program
{
    static async Task Main(string[] args)
    {
        // 1. Создание экземпляра клиента
        var auth = new UnoAuth("my_cool_app", "https://unoauth.su");

        Console.WriteLine($"[UnoAuth] HWID устройства: {auth.HWID}");

        // 2. Проверка на запущенный отладчик (Anti-Debug)
        if (UnoAuth.IsDebuggerAttached())
        {
            Console.ForegroundColor = ConsoleColor.Red;
            Console.WriteLine("[UnoShield] Обнаружен отладчик. Завершение работы.");
            return;
        }

        // 3. Запрос ключа
        Console.Write("Введите ваш ключ лицензии: ");
        string key = Console.ReadLine()?.Trim();

        // 4. Асинхронная валидация ключа
        Console.WriteLine("Проверка лицензии на unoauth.su...");
        bool success = await auth.LoginAsync(key);

        if (!success)
        {
            Console.ForegroundColor = ConsoleColor.Red;
            Console.WriteLine($"[Ошибка] {auth.LastError}");
            Console.ReadKey();
            return;
        }

        // 5. Успешная активация
        Console.ForegroundColor = ConsoleColor.Green;
        Console.WriteLine("========================================");
        Console.WriteLine($"Авторизовано! Программа: {auth.License.AppName}");
        Console.WriteLine($"Тариф: {auth.License.Plan}");
        Console.WriteLine($"Срок действия: {auth.License.ExpiresAt}");
        Console.WriteLine("========================================");
        Console.ResetColor();

        // 6. Проверка фич (Entitlements)
        if (auth.HasEntitlement("aimbot"))
        {
            Console.WriteLine("[+] Модуль Aimbot активен");
        }

        // 7. Проверка авто-обновления
        var update = await auth.CheckUpdateAsync("1.0.0", "stable");
        if (update != null && update.UpdateAvailable)
        {
            Console.WriteLine($"[!] Доступна новая версия: {update.LatestVersion}");
            Console.WriteLine($"    Скачать: {update.DownloadUrl}");
        }

        Console.WriteLine("\nОсновной поток приложения запущен...");
        Console.ReadKey();
    }
}
```

### 4.2. Готовый визуальный лоадер (C# WPF Desktop Hub)

В папке [`loader/`](file:///c:/Users/MISHA%20LITVIN/Documents/GitHub/auth/loader) доступен готовый шаблон десктопного лоадера с безрамочным Cyberpunk-интерфейсом:
* **Экран входа и активации:** ввод ключа, авто-логин, ссылки на покупку и Discord.
* **Каталог софта:** карточки игр со статусами `UNDETECTED`, описанием и списком фич.
* **Встроенный инжектор:** поиск процесса (`cs2.exe`, `RustClient.exe`), внедрение DLL или запуск EXE.
* **UnoShield:** фоновое сканирование черного списка процессов (`x64dbg`, `cheatengine`, `ida64`, `dnspy` и др.).
* **Сборка одной командой:** `dotnet publish -c Release -r win-x64 --self-contained false -p:PublishSingleFile=true -o ./publish` (получается `.exe` файл размером ~250 КБ).

---

## 5. Интеграция Lua / Roblox

* **Расположение в репозитории:** [`sdk/UnoAuth.lua`](file:///c:/Users/MISHA%20LITVIN/Documents/GitHub/auth/sdk/UnoAuth.lua)
* **URL удаленной загрузки:** `https://unoauth.su/api/v1/roblox/sdk.lua`
* **Поддерживаемые исполнители (Executors):** Solara, Wave, Delta, KRNL, Fluxus, Arceus X, Codex, Synapse Z и др.

### 5.1. Возможности Roblox SDK
* Автоматический сбор аппаратного HWID исполнителя (поддерживает функции `gethwid()`, `syn.get_hwid`, `fluxus.get_hwid`, `RbxAnalyticsService`).
* Готовый встроенный тёмный UI-диалог ввода ключа (`auth:PromptKey`) с проверкой ошибок и анимацией загрузки.
* Функция **AutoLogin**: автоматическое сохранение ключа в файл (`app-4a363011_key.txt`) и мгновенный вход при повторном запуске скрипта без показа диалоговых окон.
* Защитный шлюз: функционал скрипта запускается только внутри коллбэка подтверждения `onApproved`.
* Кнопка «Скопировать ссылку на покупку ключа» прямо в окне ввода.

### 5.2. Готовый пример скрипта для Roblox (Loader Pattern)

```lua
-- ============================================================================
-- Загрузчик скрипта с защитой UnoAuth (Loader Gate)
-- ============================================================================

-- 1. Загрузка SDK UnoAuth через HttpGet
local UnoAuth = loadstring(game:HttpGet("https://unoauth.su/api/v1/roblox/sdk.lua"))()

-- 2. Создание клиента с вашим App ID
local auth = UnoAuth.new({
    AppId = "app-4a363011",
    ServerUrl = "https://unoauth.su",
    AppName = "My Roblox Hub"
})

-- 3. Авторизация (авто-вход по сохраненному ключу или окно ввода)
auth:PromptKey({
    Title = "My Roblox Hub",
    AutoLogin = true,                -- Автоматический вход без показа окон, если ключ уже сохранён
    GetKeyUrl = "https://unoauth.su" -- Ссылка, которая скопируется при нажатии "Получить ключ"
}, function(licenseData)
    -- ========================================================================
    -- АВТОРИЗАЦИЯ УСПЕШНА: ЗДЕСЬ ЗАПУСКАЕТСЯ ВЕСЬ ОСНОВНОЙ КОД ВАШЕГО ХАБА
    -- ========================================================================
    
    auth:Notify("UnoAuth Protected", "Доступ открыт! Тариф: " .. auth:GetPlan(), 4)

    print("[+] Лицензия действительна до:", auth.ExpiresAt)
    print("[+] Осталось дней:", auth:GetDaysLeft())

    -- Пример проверки прав на фичу
    if auth:HasEntitlement("esp") then
        print("[+] Модуль ESP разблокирован для данного ключа")
    end

    -- Загрузка вашего UI интерфейса (например, Luna, Rayfield, Fluent, Orion)
    -- [Код интерфейса чита / хаба]

end, function(deniedReason)
    -- Действие при отказе / неверном ключе / закрытии окна
    game.Players.LocalPlayer:Kick("Доступ запрещен: " .. tostring(deniedReason or "Неверный ключ лицензии"))
end)
```

---

## 6. Прямой REST API / Node.js / cURL

Если вы пишете софт на Go, Rust, Java, PHP или чистом Node.js, используйте прямые HTTP эндпоинты UnoAuth.

### 6.1. Активация лицензии десктопного софта (`/api/v1/license/activate`)

**Запрос:**
```http
POST /api/v1/license/activate HTTP/1.1
Host: unoauth.su
Content-Type: application/json

{
  "appSlug": "app-4a363011",
  "key": "UNO-XXXX-XXXX-XXXX",
  "hwid": "HWID-A1B2C3D4E5F60718"
}
```

**Ответ при успехе (HTTP 200):**
```json
{
  "valid": true,
  "key": "UNO-XXXX-XXXX-XXXX",
  "plan": "Developer Pro",
  "appName": "My Cool App",
  "expiresAt": "2027-01-01T00:00:00.000Z",
  "entitlements": ["aimbot", "esp", "vip"]
}
```

**Ответ при ошибке (HTTP 400 / 403):**
```json
{
  "valid": false,
  "error": "Лицензионный ключ привязан к другому устройству (HWID Mismatch)"
}
```

### 6.2. Активация лицензии Roblox (`/api/v1/roblox/activate`)

**Запрос:**
```http
POST /api/v1/roblox/activate HTTP/1.1
Host: unoauth.su
Content-Type: application/json

{
  "appId": "app-4a363011",
  "key": "UNO-XXXX-XXXX-XXXX",
  "hwid": "WAVE-HWID-9921",
  "roblox_user": "RobloxPlayer123",
  "roblox_id": 123456789,
  "executor": "Wave"
}
```

### 6.3. Проверка авто-обновлений (`/api/v1/update/check`)

**Запрос:**
```http
GET /api/v1/update/check?app_id=app-4a363011&current_version=1.0.0&channel=stable HTTP/1.1
Host: unoauth.su
```

**Ответ:**
```json
{
  "update_available": true,
  "mandatory": false,
  "latest_version": "1.1.0",
  "download_url": "https://unoauth.su/api/v1/releases/download?release_id=rel_123",
  "checksum": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  "file_size": "15420120",
  "notes": "Добавлены новые функции и улучшена оптимизация"
}
```

### 6.4. Пример на Node.js (fetch)

```javascript
async function verifyLicense(appId, licenseKey, hwid) {
    const response = await fetch("https://unoauth.su/api/v1/license/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            appSlug: appId,
            key: licenseKey,
            hwid: hwid
        })
    });

    const result = await response.json();
    if (!result.valid) {
        throw new Error(result.error || "Недействительная лицензия");
    }

    return result;
}
```

---

## 7. Чек-лист проверки перед релизом

1. [ ] **Проверен App ID:** Убедитесь, что в коде указан правильный `appSlug` / `AppId` из панели управления `unoauth.su`.
2. [ ] **Никаких секретов в коде:** Убедитесь, что строка `uas_...` отсутствует в исходниках и бинарниках.
3. [ ] **Включена защита от отладчиков:** В C++ и C# проектах вызывайте проверку `CheckDebuggerPresent()` / `IsDebuggerAttached()`.
4. [ ] **Обфускация клиентского кода:** Для защиты от вскрытия накройте скомпилированный `.exe` / `.dll` протектором (VMProtect, Themida) или обфусцируйте Python/Lua скрипты перед публикацией.
5. [ ] **Обработка разрыва сети:** Предусмотрите показ понятного сообщения пользователю, если у него отсутствует интернет-соединение с `unoauth.su`.
