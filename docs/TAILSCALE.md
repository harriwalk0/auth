# Руководство: Хостинг и туннелирование UnoAuth через Tailscale

Платформа **UnoAuth** полностью подготовлена для работы через защищённые туннели **Tailscale**. Вы можете хостить сервер на своём локальном компьютере и открывать доступ как приватно (только для своих устройств), так и публично (для всего интернета с автоматическим SSL-сертификатом).

---

## 🌐 Ваши сетевые параметры в Tailscale

* **Устройство:** `DESKTOP-6MJK7K1`
* **Tailscale IP:** `100.86.31.27`
* **Домен MagicDNS:** `desktop-6mjk7k1.tail993c4c.ts.net`
* **Порт сервера UnoAuth:** `3000`

---

## ⚡ Быстрый запуск в 1 клик (Windows)

В корневой папке проекта созданы готовые скрипты:

| Файл | Режим | Назначение |
| :--- | :--- | :--- |
| **`start-tailscale-serve.bat`** | **Tailscale Serve** | Приватный доступ только внутри вашей сети Tailnet (шифрование, SSL-сертификат). Доступен на ваших ПК, смартфонах, серверах. |
| **`start-tailscale-funnel.bat`** | **Tailscale Funnel** | Публичный доступ из всего интернета (`https://desktop-6mjk7k1.tail993c4c.ts.net`). Клиентам и защищаемым программам не нужен Tailscale! |
| **`stop-tailscale.bat`** | **Stop Tunnels** | Мгновенный сброс и закрытие всех активных туннелей. |

---

## 🛠️ Запуск через npm команды

В терминале проекта вы можете запускать:

```powershell
# 1. Запуск Tailscale Serve (приватный доступ)
npm run serve:tailscale

# 2. Запуск Tailscale Funnel (публичный интернет-доступ)
npm run funnel:tailscale

# 3. Проверить текущий статус туннелей
npm run tunnel:status

# 4. Остановить туннели
npm run tunnel:stop
```

Или напрямую через PowerShell:
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\tailscale-host.ps1 -Mode serve
powershell -ExecutionPolicy Bypass -File .\scripts\tailscale-host.ps1 -Mode funnel
powershell -ExecutionPolicy Bypass -File .\scripts\tailscale-host.ps1 -Mode status
powershell -ExecutionPolicy Bypass -File .\scripts\tailscale-host.ps1 -Mode stop
```

---

## 🔒 Разница между режимами Serve и Funnel

### 1. Tailscale Serve (Приватный)
* **URL:** `https://desktop-6mjk7k1.tail993c4c.ts.net` (или `http://100.86.31.27:3000`)
* **Кому доступен:** только устройствам, авторизованным в вашем аккаунте Tailscale (ваш телефон, ноутбук, удалённый сервер).
* **Для чего использовать:**
  * Управление UnoAuth Studio со смартфона или другого ПК без открытия доступа посторонним.
  * Безопасное тестирование в закрытом контуре.

### 2. Tailscale Funnel (Публичный)
* **URL:** `https://desktop-6mjk7k1.tail993c4c.ts.net`
* **Кому доступен:** любому пользователю интернета без необходимости устанавливать Tailscale.
* **Для чего использовать:**
  * Реальная работа лицензирования клиентских программ (C++, C#, Java, Python).
  * Клиенты открывают веб-сайт UnoAuth и личный кабинет из любой точки мира.
  * Автоматический валидный SSL-сертификат от Let's Encrypt (без ошибок браузера и без предупреждений антивирусов).

> [!NOTE]
> Если при запуске Funnel вы получаете сообщение о необходимости разрешить Funnel в ACL, перейдите в [Tailscale Admin Console ACLs](https://login.tailscale.com/admin/acls) и добавьте разрешение для Funnel:
> ```json
> "nodeAttrs": [
>   {
>     "target": ["autogroup:member"],
>     "attr": ["funnel"]
>   }
> ]
> ```

---

## 🛡️ Безопасность и определение реального IP (Reverse Proxy)

В `server.js` внедрена функция `getClientIp(req)`:
1. При запросах через Tailscale Serve/Funnel проверяется заголовок `X-Forwarded-For`.
2. В базу данных (`devices.ip_address`, `audit_logs`) записывается **реальный внешний IP-адрес клиента**, а не локальный адрес прокси `127.0.0.1`.
3. Модуль защиты **UnoShield Blacklist** корректно фильтрует злоумышленников по их настоящим IP-адресам.

---

## 🔌 Проверка работоспособности туннеля

После запуска туннеля вы можете проверить сетевой статус через эндпоинт:
```
https://desktop-6mjk7k1.tail993c4c.ts.net/api/system/network
```
Он возвратит JSON с информацией:
* Ваш обнаруженный IP
* Заголовки проксирования (`x-forwarded-for`, `x-forwarded-proto`)
* Статус Tailscale MagicDNS
* Аптайм сервера

---

## 💻 Интеграция в защищаемые приложения (SDK)

Когда сервер работает через Tailscale, в ваших приложениях указывайте домен MagicDNS:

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
// Запрос на:
// https://desktop-6mjk7k1.tail993c4c.ts.net/api/v1/license/activate
```

### Java (TEST Client)
В тестовом модуле `TEST/unoauth/security/UnoShield.java`:
```powershell
$env:UNOSHIELD_API_URL = "https://desktop-6mjk7k1.tail993c4c.ts.net"
.\TEST\run.bat
```
