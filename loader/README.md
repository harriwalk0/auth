# 🛡️ UnoAuth Client Loader (WPF C# .NET 8 / 9 / 10)

A ready-made, good-looking, protected desktop **loader for cheats, private software, and utilities** with licensing system integration **UnoAuth** (`https://unoauth.su`).

---

## 🚀 Features out of the box

* **Modern Cyberpunk / Dark UI:**
  * Frameless window with smooth rounded corners and neon glow.
  * Smooth window dragging by the header (Drag & Drop).
  * Custom styled minimise and close buttons.
* **Two-stage interface system:**
  * **Screen 1: Sign-in and key activation:** input field with a quick paste-from-clipboard button, server status indicator, links to buy a key, Discord, and HWID reset.
  * **Screen 2: Dashboard and cheat catalogue:** display of the plan (Lifetime VIP, 30 Days), masked key, remaining time, catalogue of modules/games with statuses (`🟢 UNDETECTED`, `🟡 UPDATING`) and an inject button.
* **Built-in UnoShield anti-debug shield:**
  * Instant debugger detection: `Debugger.IsAttached`, `CheckRemoteDebuggerPresent`, PEB `BeingDebugged`.
  * Background process blacklist scanner (every 2 seconds): `x64dbg`, `x32dbg`, `cheatengine`, `ida64`, `dnspy`, `wireshark`, `httpdebugger`, `processhacker`, `scylla`, `ksdumper` etc.
  * Scanning open window titles for forbidden utilities.
  * Automatic emergency process termination on a reverse-engineering attempt.
* **Secure key auto-save (Auto-Login):**
  * The key is encrypted via Windows DPAPI (`ProtectedData.Protect` with scope `CurrentUser`). No plaintext files on disk!
  * On the next launch the loader signs in instantly without re-entry.
* **Injector and software launch:**
  * Plan entitlement check (`HasEntitlement`).
  * Finding the game process (`cs2.exe`, `RustClient.exe`).
  * Automatic DLL injection or launching an external EXE from the folder `payloads/`.
  * A good-looking status bar with percentage progress.

---

## 🛠️ Setting it up for your project in 1 minute

All settings live in one file: **`LoaderConfig.cs`**!

Open [`LoaderConfig.cs`](./LoaderConfig.cs) and change:

```csharp
// 1. Your App ID from the unoauth.su panel
public const string AppId = "app-4a363011";

// 2. Your loader name and subtitle
public const string AppTitle = "BlackKing Client Hub";
public const string AppSubtitle = "Combat & Utilities Suite";

// 3. Your community links
public const string DiscordInviteUrl = "https://discord.gg/your_server";
public const string PurchaseKeyUrl = "https://unoauth.su";

// 4. Your games list / cheats in the catalogue
public static readonly List<ProductItem> AvailableProducts = new List<ProductItem>
{
    new ProductItem
    {
        Id = "cs2",
        Name = "Counter-Strike 2",
        Status = "Undetected",
        StatusColor = "#10B981", // Green
        ProcessName = "cs2",
        Version = "v2.5.1",
        Description = "Aimbot, ESP, RCS & Triggerbot",
        Features = new List<string> { "Silent Aim", "Glow ESP", "Triggerbot" }
    }
};
```

---

## 📦 How to compile the ready `.exe` file

You need an installed [.NET 8+ SDK](https://dotnet.microsoft.com/download).

### 1. Debug build:
```bash
dotnet build
```

### 2. Single-file build (Single-File .EXE):
Run the command in the folder `loader/`:
```bash
dotnet publish -c Release -r win-x64 --self-contained false -p:PublishSingleFile=true -o ./publish
```
When it finishes, in the folder `loader/publish/` a ready lightweight file will appear **`UnoAuthLoader.exe`** (weighs about 250 KB!).

---

## 🎮 Connecting your cheat DLL or EXE

Create a folder `payloads/` next to `UnoAuthLoader.exe`:
* If you have a cheat DLL: put it as `payloads/{product.Id}.dll` (for example: `payloads/cs2.dll`). The loader injects itself into the running game process automatically!
* If you have external software / bot: put it as `payloads/{product.Id}.exe` (for example: `payloads/cs2.exe`). The loader launches it with the session parameters.
