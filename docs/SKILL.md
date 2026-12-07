---
name: unoauth-integration
description: "UnoAuth Integration Guide: Complete reference for integrating UnoAuth licensing, HWID binding, anti-debug shield, entitlements, and auto-updates into C++, Python, C#, Lua (Roblox), Node.js, and REST API."
category: authentication
risk: safe
source: local
date_added: "2026-10-03"
---

# UnoAuth Integration Guide (C++, Python, C#, Lua Roblox, Node.js & REST)

Official practical guide and knowledge base for integrating the licensing and protection system **UnoAuth** (`https://unoauth.su`) into client applications, loaders, cheats, desktop software, Roblox scripts, and backend services.

---

## 1. Architecture and golden security rules

### 1.1. Client SDKs vs. Developer Server API

| Entity | Where used | Allowed credentials | Available endpoints |
| :--- | :--- | :--- | :--- |
| **Client software (End-User)** | C++, C#, Python, Lua Roblox, Electron | `AppId` (slug), `HWID`, `License Key`, public server URL | `/api/v1/license/activate`, `/api/v1/roblox/activate`, `/api/v1/roblox/verify`, `/api/v1/update/check` |
| **Developer server (Admin)** | Shop backend, Telegram bot, Discord bot | `App Secret` (`uas_...`), API-tokens | `/api/v1/developer/*`, `/api/v1/seller/*`, `/api/v1/admin/*` |

> [!CAUTION]
> **The main security rule (Zero-Client-Secrets):**
> **NEVER** embed `App Secret` (`uas_...`) or private keys in client `.exe`, `.dll`, `.py`, `.lua` files! 
> Client SDKs work **exclusively with public data** (`AppId` + `The user's key` + `HWID`). The server verifies the licence itself and returns the status, expiry, and list of allowed features (Entitlements).

---

## 2. C++ integration (Header-Only `UnoAuth.hpp`)

* **Repository location:** [`sdk/UnoAuth.hpp`](file:///c:/Users/MISHA%20LITVIN/Documents/GitHub/auth/sdk/UnoAuth.hpp)
* **Compatibility:** Windows 10 / 11 (MSVC, MinGW, Clang), C++17 and above.
* **Dependencies:** No third-party libraries required. Uses only the standard Win32 API (`winhttp.lib`, `bcrypt.lib`/CryptoAPI).

### 2.1. C++ SDK features
* Automatic generation of a reliable hardware HWID (`MachineGuid` + `VolumeSerialNumber` + `ComputerName` + `SHA-256`).
* Built-in anti-debug shield **UnoShield** (`IsDebuggerPresent`, `CheckRemoteDebuggerPresent`, PEB check `BeingDebugged`, heap flags `NtGlobalFlag`).
* Licence activation over secure HTTPS (`WinHTTP`).
* Entitlement and plan feature checks (`HasEntitlement("aimbot")`).
* Automatic application update check (`CheckUpdate`).

### 2.2. Ready C++ integration example

```cpp
#include <iostream>
#include <string>
#include "sdk/UnoAuth.hpp"

// WinHTTP linking (if not specified in the project properties)
#pragma comment(lib, "winhttp.lib")

int main() {
    // 1. Initialisation (pass the App ID of your application from the unoauth.su panel)
    UnoAuthSDK::UnoAuth auth("my_cool_app", L"unoauth.su", 443, true);

    std::cout << "[UnoAuth] Your HWID: " << auth.getHWID() << std::endl;

    // 2. Debugger check (Cheat Engine, x64dbg, IDA Pro)
    if (UnoAuthSDK::UnoAuth::CheckDebuggerPresent()) {
        std::cerr << "[ERROR] Debugger detected! Terminating the process." << std::endl;
        return 1;
    }

    // 3. Request the key from the user
    std::cout << "Enter the licence key: ";
    std::string key;
    std::cin >> key;

    // 4. Licence activation and HWID binding
    std::cout << "Authorising on the unoauth.su server..." << std::endl;
    if (!auth.Login(key)) {
        std::cerr << "[ERROR] Sign-in failed: " << auth.getLastError() << std::endl;
        system("pause");
        return 1;
    }

    // 5. Successful sign-in — retrieving licence data
    const auto& lic = auth.getLicenseInfo();
    std::cout << "========================================" << std::endl;
    std::cout << " Signed in to the application successfully: " << lic.appName << std::endl;
    std::cout << " Plan: " << lic.plan << std::endl;
    std::cout << " Valid until: " << lic.expiresAt << std::endl;
    std::cout << "========================================" << std::endl;

    // 6. Checking access to individual features (Entitlements / Features)
    if (auth.HasEntitlement("vip_features")) {
        std::cout << "[+] VIP features unlocked!" << std::endl;
    } else {
        std::cout << "[-] VIP features are unavailable on your plan." << std::endl;
    }

    // 7. Update check (Auto-Updater)
    UnoAuthSDK::UpdateInfo update;
    if (auth.CheckUpdate("1.0.0", "stable", update)) {
        if (update.updateAvailable) {
            std::cout << "[!] An update to version " << update.latestVersion << std::endl;
            std::cout << "    Link: " << update.downloadUrl << std::endl;
            if (update.isMandatory) {
                std::cout << "[!] The update is mandatory. Please update!" << std::endl;
                system("pause");
                return 0;
            }
        }
    }

    std::cout << "\nStarting the main functionality of the program..." << std::endl;
    // [Your application's main code]
    system("pause");
    return 0;
}
```

---

## 3. Python integration

* **Repository location:** [`sdk/license_sdk.py`](file:///c:/Users/MISHA%20LITVIN/Documents/GitHub/auth/sdk/license_sdk.py)
* **Dependencies:** `pip install requests cryptography`

Python supports two integration options:
1. **Secure cryptographic client (`UnoAuthLicenseSDK`)** — uses ephemeral RSA-2048 keys, a Challenge-Response handshake, AES-256-GCM encryption, and request tamper protection (TamperingDetectedError).
2. **Simple lightweight REST client** — standard HTTPS request.

### 3.1. Secure client with encryption (`UnoAuthLicenseSDK`)

```python
import sys
from sdk.license_sdk import UnoAuthLicenseSDK, LicenseError, TamperingDetectedError

def main():
    # 1. Initialise the SDK with your App ID
    sdk = UnoAuthLicenseSDK(
        app_id="app-4a363011",
        server_url="https://unoauth.su",
        verify_tls=True
    )

    # 2. Get the machine's hardware HWID
    hwid = sdk.get_hwid()
    print(f"[*] Local HWID: {hwid}")

    # 3. Key input
    license_key = input("Enter the licence key: ").strip()

    try:
        # 4. Activation with cryptographic confirmation
        print("[*] Checking the licence...")
        data = sdk.activate_license(license_key=license_key, hwid=hwid)
        
        print("=" * 40)
        print(f"[+] Licence confirmed! Welcome, {data.get('appName')}")
        print(f"[+] Plan: {data.get('plan')}")
        print(f"[+] Expiry: {data.get('expiresAt')}")
        print("=" * 40)

        # 5. Entitlement check (Entitlements)
        entitlements = data.get("entitlements", [])
        if "premium" in entitlements:
            print("[+] Premium mode activated")

    except TamperingDetectedError as e:
        print(f"[CRITICAL ERROR] Server response tampering detected: {e}")
        sys.exit(1)
    except LicenseError as e:
        print(f"[-] Licence error: {e}")
        sys.exit(1)
    except Exception as e:
        print(f"[-] Connection error: {e}")
        sys.exit(1)

if __name__ == "__main__":
    main()
```

### 3.2. Lightweight option (via plain `requests`)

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
        print(f"Signed in successfully! Plan: {data.get('plan')}")
        return True, data
    else:
        print(f"Error: {data.get('error', 'Invalid key')}")
        return False, None
```

---

## 4. Integration for C# / .NET

* **Repository location:** [`sdk/UnoAuth.cs`](file:///c:/Users/MISHA%20LITVIN/Documents/GitHub/auth/sdk/UnoAuth.cs)
* **Compatibility:** .NET Framework 4.6.1+, .NET Standard 2.0, .NET 6/7/8/9 (WPF, WinForms, Console, Unity).

### 4.1. Ready C example# (.NET)

```csharp
using System;
using System.Threading.Tasks;
using UnoAuthSDK;

class Program
{
    static async Task Main(string[] args)
    {
        // 1. Creating a client instance
        var auth = new UnoAuth("my_cool_app", "https://unoauth.su");

        Console.WriteLine($"[UnoAuth] HWID device: {auth.HWID}");

        // 2. Debugger check (Anti-Debug)
        if (UnoAuth.IsDebuggerAttached())
        {
            Console.ForegroundColor = ConsoleColor.Red;
            Console.WriteLine("[UnoShield] Debugger detected. Shutting down.");
            return;
        }

        // 3. Request the key
        Console.Write("Enter your licence key: ");
        string key = Console.ReadLine()?.Trim();

        // 4. Asynchronous key validation
        Console.WriteLine("Checking the licence on unoauth.su...");
        bool success = await auth.LoginAsync(key);

        if (!success)
        {
            Console.ForegroundColor = ConsoleColor.Red;
            Console.WriteLine($"[ERROR] {auth.LastError}");
            Console.ReadKey();
            return;
        }

        // 5. Successful activation
        Console.ForegroundColor = ConsoleColor.Green;
        Console.WriteLine("========================================");
        Console.WriteLine($"Authorised! Program: {auth.License.AppName}");
        Console.WriteLine($"Plan: {auth.License.Plan}");
        Console.WriteLine($"Expiry: {auth.License.ExpiresAt}");
        Console.WriteLine("========================================");
        Console.ResetColor();

        // 6. Feature check (Entitlements)
        if (auth.HasEntitlement("aimbot"))
        {
            Console.WriteLine("[+] Aimbot module active");
        }

        // 7. Auto-update check
        var update = await auth.CheckUpdateAsync("1.0.0", "stable");
        if (update != null && update.UpdateAvailable)
        {
            Console.WriteLine($"[!] New version available: {update.LatestVersion}");
            Console.WriteLine($"    Download: {update.DownloadUrl}");
        }

        Console.WriteLine("\nApplication main thread started...");
        Console.ReadKey();
    }
}
```

### 4.2. Ready-made visual loader (C# WPF Desktop Hub)

In the folder [`loader/`](file:///c:/Users/MISHA%20LITVIN/Documents/GitHub/auth/loader) a ready desktop loader template with a frameless Cyberpunk interface is available:
* **Sign-in and activation screen:** key input, auto-login, purchase and Discord links.
* **Software catalogue:** game cards with statuses `UNDETECTED`, description, and feature list.
* **Built-in injector:** process search (`cs2.exe`, `RustClient.exe`), DLL injection or EXE launch.
* **UnoShield:** background process blacklist scanning (`x64dbg`, `cheatengine`, `ida64`, `dnspy` etc.).
* **Single-command build:** `dotnet publish -c Release -r win-x64 --self-contained false -p:PublishSingleFile=true -o ./publish` (you get `.exe` a file sized ~250 KB).

---

## 5. Lua integration / Roblox

* **Repository location:** [`sdk/UnoAuth.lua`](file:///c:/Users/MISHA%20LITVIN/Documents/GitHub/auth/sdk/UnoAuth.lua)
* **URL remote loading:** `https://unoauth.su/api/v1/roblox/sdk.lua`
* **Supported executors:** Solara, Wave, Delta, KRNL, Fluxus, Arceus X, Codex, Synapse Z etc.

### 5.1. Roblox SDK features
* Automatic collection of the executor's hardware HWID (supports the functions `gethwid()`, `syn.get_hwid`, `fluxus.get_hwid`, `RbxAnalyticsService`).
* Ready built-in dark key input UI dialog (`auth:PromptKey`) with error checking and loading animation.
* Function **AutoLogin**: automatic key saving to a file (`app-4a363011_key.txt`) and instant sign-in on the next script run without showing dialogs.
* Protection gate: the script's functionality only runs inside the confirmation callback `onApproved`.
* “Copy the key purchase link” button right in the input window.

### 5.2. Ready Roblox script example (Loader Pattern)

```lua
-- ============================================================================
-- Script loader with UnoAuth protection (Loader Gate)
-- ============================================================================

-- 1. Loading the UnoAuth SDK via HttpGet
local UnoAuth = loadstring(game:HttpGet("https://unoauth.su/api/v1/roblox/sdk.lua"))()

-- 2. Creating a client with your App ID
local auth = UnoAuth.new({
    AppId = "app-4a363011",
    ServerUrl = "https://unoauth.su",
    AppName = "My Roblox Hub"
})

-- 3. Authorisation (auto sign-in with the saved key or the input window)
auth:PromptKey({
    Title = "My Roblox Hub",
    AutoLogin = true,                -- Automatic sign-in without showing windows if the key is already saved
    GetKeyUrl = "https://unoauth.su" -- The link copied when pressing “Get key”
}, function(licenseData)
    -- ========================================================================
    -- AUTHORISATION SUCCESSFUL: THIS IS WHERE ALL THE MAIN CODE OF YOUR HUB RUNS
    -- ========================================================================
    
    auth:Notify("UnoAuth Protected", "Access granted! Plan: " .. auth:GetPlan(), 4)

    print("[+] Licence valid until:", auth.ExpiresAt)
    print("[+] Days left:", auth:GetDaysLeft())

    -- Feature entitlement check example
    if auth:HasEntitlement("esp") then
        print("[+] ESP module unlocked for this key")
    end

    -- Loading your UI (e.g. Luna, Rayfield, Fluent, Orion)
    -- [Cheat interface code / hub]

end, function(deniedReason)
    -- Action on refusal / invalid key / window close
    game.Players.LocalPlayer:Kick("Access denied: " .. tostring(deniedReason or "Invalid licence key"))
end)
```

---

## 6. Direct REST API / Node.js / cURL

If you write software in Go, Rust, Java, PHP, or plain Node.js, use the direct UnoAuth HTTP endpoints.

### 6.1. Desktop software licence activation (`/api/v1/license/activate`)

**Request:**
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

**Success response (HTTP 200):**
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

**Error response (HTTP 400 / 403):**
```json
{
  "valid": false,
  "error": "The licence key is bound to another device (HWID Mismatch)"
}
```

### 6.2. Roblox licence activation (`/api/v1/roblox/activate`)

**Request:**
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

### 6.3. Auto-update check (`/api/v1/update/check`)

**Request:**
```http
GET /api/v1/update/check?app_id=app-4a363011&current_version=1.0.0&channel=stable HTTP/1.1
Host: unoauth.su
```

**Response:**
```json
{
  "update_available": true,
  "mandatory": false,
  "latest_version": "1.1.0",
  "download_url": "https://unoauth.su/api/v1/releases/download?release_id=rel_123",
  "checksum": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  "file_size": "15420120",
  "notes": "New features added and optimisation improved"
}
```

### 6.4. Node.js example (fetch)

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
        throw new Error(result.error || "Invalid licence");
    }

    return result;
}
```

---

## 7. Pre-release checklist

1. [ ] **App ID verified:** Make sure the correct `appSlug` / `AppId` from the control panel is specified in the code `unoauth.su`.
2. [ ] **No secrets in the code:** Make sure the string `uas_...` is absent from the sources and binaries.
3. [ ] **Debugger protection enabled:** In C++ and C# projects, call the check `CheckDebuggerPresent()` / `IsDebuggerAttached()`.
4. [ ] **Client code obfuscation:** To protect against cracking, cover the compiled `.exe` / `.dll` with a protector (VMProtect, Themida) or obfuscate Python/Lua scripts before publishing.
5. [ ] **Network loss handling:** Provide a clear message to the user if they have no internet connection with `unoauth.su`.
