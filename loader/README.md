# 🛡️ UnoAuth Client Loader (WPF C# .NET 8 / 9 / 10)

Готовый, красивый и защищенный десктопный **лоадер для читов, приватного софта и утилит** с интеграцией системы лицензирования **UnoAuth** (`https://unoauth.su`).

---

## 🚀 Возможности из коробки

* **Современный Cyberpunk / Dark UI:**
  * Безрамочное окно (Frameless) с гладкими скругленными углами и неоновым свечением.
  * Плавное перемещение окна за шапку (Drag & Drop).
  * Кастомные стилизованные кнопки сворачивания и закрытия.
* **Двухэтапная система интерфейса:**
  * **Экран 1: Вход и активация ключа:** поле ввода с кнопкой быстрой вставки из буфера, индикатор статуса сервера, ссылки на покупку ключа, Discord и сброс HWID.
  * **Экран 2: Дашборд и каталог читов:** отображение плана (Lifetime VIP, 30 Days), маскированного ключа, оставшегося времени, каталога модулей/игр со статусами (`🟢 UNDETECTED`, `🟡 UPDATING`) и кнопкой инжекта.
* **Встроенный антиотладочный щит UnoShield:**
  * Мгновенный детект отладчиков: `Debugger.IsAttached`, `CheckRemoteDebuggerPresent`, PEB `BeingDebugged`.
  * Фоновый сканер черного списка процессов (каждые 2 секунды): `x64dbg`, `x32dbg`, `cheatengine`, `ida64`, `dnspy`, `wireshark`, `httpdebugger`, `processhacker`, `scylla`, `ksdumper` и др.
  * Сканирование заголовков открытых окон на наличие запрещенных утилит.
  * Автоматическое экстренное завершение процесса при попытке реверса.
* **Безопасное авто-сохранение ключа (Auto-Login):**
  * Ключ шифруется через Windows DPAPI (`ProtectedData.Protect` с областью `CurrentUser`). Никаких открытых текстовых файлов на диске!
  * При повторном запуске лоадер входит мгновенно без повторного ввода.
* **Инжектор и запуск софта:**
  * Проверка прав тарифа (`HasEntitlement`).
  * Поиск процесса игры (`cs2.exe`, `RustClient.exe`).
  * Автоматический инжект DLL или запуск внешнего EXE из папки `payloads/`.
  * Красивый статус-бар с прогрессом в процентах.

---

## 🛠️ Настройка под ваш проект за 1 минуту

Все настройки вынесены в один файл: **`LoaderConfig.cs`**!

Откройте [`LoaderConfig.cs`](./LoaderConfig.cs) и измените:

```csharp
// 1. Ваш App ID из панели unoauth.su
public const string AppId = "app-4a363011";

// 2. Название вашего лоадера и подзаголовок
public const string AppTitle = "BlackKing Client Hub";
public const string AppSubtitle = "Combat & Utilities Suite";

// 3. Ссылки вашего сообщества
public const string DiscordInviteUrl = "https://discord.gg/your_server";
public const string PurchaseKeyUrl = "https://unoauth.su";

// 4. Список ваших игр / читов в каталоге
public static readonly List<ProductItem> AvailableProducts = new List<ProductItem>
{
    new ProductItem
    {
        Id = "cs2",
        Name = "Counter-Strike 2",
        Status = "Undetected",
        StatusColor = "#10B981", // Зеленый
        ProcessName = "cs2",
        Version = "v2.5.1",
        Description = "Aimbot, ESP, RCS & Triggerbot",
        Features = new List<string> { "Silent Aim", "Glow ESP", "Triggerbot" }
    }
};
```

---

## 📦 Как скомпилировать готовый `.exe` файл

Вам нужен установленный [.NET 8+ SDK](https://dotnet.microsoft.com/download).

### 1. Сборка для отладки:
```bash
dotnet build
```

### 2. Сборка единого файла (Single-File .EXE):
Выполните команду в папке `loader/`:
```bash
dotnet publish -c Release -r win-x64 --self-contained false -p:PublishSingleFile=true -o ./publish
```
После завершения в папке `loader/publish/` появится готовый легковесный файл **`UnoAuthLoader.exe`** (весит около 250 КБ!).

---

## 🎮 Подключение вашей DLL или EXE чита

Создайте папку `payloads/` рядом с `UnoAuthLoader.exe`:
* Если у вас DLL чита: положите её как `payloads/{product.Id}.dll` (например: `payloads/cs2.dll`). Лоадер автоматически внедрится в запущенный процесс игры!
* Если у вас внешний софт / бот: положите его как `payloads/{product.Id}.exe` (например: `payloads/cs2.exe`). Лоадер запустит его с параметрами сессии.
