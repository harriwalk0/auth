# Guide: Hosting and tunnelling UnoAuth via Tailscale

The platform **UnoAuth** is fully prepared to run through secure tunnels **Tailscale**. You can host the server on your local computer and expose it either privately (only for your own devices) or publicly (to the whole internet with an automatic SSL certificate).

---

## 🌐 Your network parameters in Tailscale

* **Device:** `DESKTOP-6MJK7K1`
* **Tailscale IP:** `100.86.31.27`
* **MagicDNS domain:** `desktop-6mjk7k1.tail993c4c.ts.net`
* **UnoAuth server port:** `3000`

---

## ⚡ Quick start in 1 click (Windows)

Ready-made scripts are created in the project root folder:

| File | Mode | Purpose |
| :--- | :--- | :--- |
| **`start-tailscale-serve.bat`** | **Tailscale Serve** | Private access only within your Tailnet network (encryption, SSL certificate). Available on your PCs, smartphones, and servers. |
| **`start-tailscale-funnel.bat`** | **Tailscale Funnel** | Public access from the whole internet (`https://desktop-6mjk7k1.tail993c4c.ts.net`). Clients and protected programs do not need Tailscale! |
| **`stop-tailscale.bat`** | **Stop Tunnels** | Instant reset and closure of all active tunnels. |

---

## 🛠️ Running via npm commands

In the project terminal you can run:

```powershell
# 1. Start Tailscale Serve (private access)
npm run serve:tailscale

# 2. Start Tailscale Funnel (public internet access)
npm run funnel:tailscale

# 3. Check the current tunnel status
npm run tunnel:status

# 4. Stop the tunnels
npm run tunnel:stop
```

Or directly via PowerShell:
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\tailscale-host.ps1 -Mode serve
powershell -ExecutionPolicy Bypass -File .\scripts\tailscale-host.ps1 -Mode funnel
powershell -ExecutionPolicy Bypass -File .\scripts\tailscale-host.ps1 -Mode status
powershell -ExecutionPolicy Bypass -File .\scripts\tailscale-host.ps1 -Mode stop
```

---

## 🔒 Difference between Serve and Funnel modes

### 1. Tailscale Serve (Private)
* **URL:** `https://desktop-6mjk7k1.tail993c4c.ts.net` (or `http://100.86.31.27:3000`)
* **Who can access it:** only devices authorised in your Tailscale account (your phone, laptop, remote server).
* **What to use it for:**
  * Managing UnoAuth Studio from a smartphone or another PC without exposing access to outsiders.
  * Secure testing in a closed environment.

### 2. Tailscale Funnel (Public)
* **URL:** `https://desktop-6mjk7k1.tail993c4c.ts.net`
* **Who can access it:** any internet user without needing to install Tailscale.
* **What to use it for:**
  * Real-world licensing operation for client programs (C++, C#, Java, Python).
  * Clients open the UnoAuth website and personal dashboard from anywhere in the world.
  * Automatic valid SSL certificate from Let's Encrypt (no browser errors and no antivirus warnings).

> [!NOTE]
> If, when starting Funnel, you get a message about needing to allow Funnel in the ACL, go to [Tailscale Admin Console ACLs](https://login.tailscale.com/admin/acls) and add permission for Funnel:
> ```json
> "nodeAttrs": [
>   {
>     "target": ["autogroup:member"],
>     "attr": ["funnel"]
>   }
> ]
> ```

---

## 🛡️ Security and real IP detection (Reverse Proxy)

In `server.js` the function is built in `getClientIp(req)`:
1. For requests via Tailscale Serve/Funnel the header is checked `X-Forwarded-For`.
2. In the database (`devices.ip_address`, `audit_logs`) the real external IP address of the client is written **rather than the local proxy address**, The protection module `127.0.0.1`.
3. filters attackers correctly by their real IP addresses. **UnoShield Blacklist** Checking tunnel health

---

## 🔌 After starting the tunnel you can check the network status via the endpoint:

It returns JSON with information:
```
https://desktop-6mjk7k1.tail993c4c.ts.net/api/system/network
```
Your detected IP
* Proxying headers (
* Tailscale MagicDNS status`x-forwarded-for`, `x-forwarded-proto`)
* Server uptime
* Integration into protected applications (SDK)

---

## 💻 When the server runs via Tailscale, specify the MagicDNS domain in your applications:

Request to:

### C# / .NET
```csharp
using var http = new HttpClient { 
    BaseAddress = new Uri("https://desktop-6mjk7k1.tail993c4c.ts.net") 
};
var payload = new { 
    key = "UNO-XXXX-XXXX-XXXX", 
    hwid = GetHwidHash(), 
    os = "Windows", 
    appSlug = "your-app" 
};
var res = await http.PostAsJsonAsync("/api/v1/license/activate", payload);
```

### C++ / Win32
```cpp
// In the test module
// https://desktop-6mjk7k1.tail993c4c.ts.net/api/v1/license/activate
```

### Java (TEST Client)
In the test module `TEST/unoauth/security/UnoShield.java`:
```powershell
$env:UNOSHIELD_API_URL = "https://desktop-6mjk7k1.tail993c4c.ts.net"
.\TEST\run.bat
```
