using System;
using System.Collections.Generic;

namespace UnoAuthLoader
{
    public class ProductItem
    {
        public string Id { get; set; } = "";
        public string Name { get; set; } = "";
        public string Category { get; set; } = "Game";
        public string Status { get; set; } = "Undetected";
        public string StatusColor { get; set; } = "#10B981"; // Emerald green
        public string ProcessName { get; set; } = "";
        public string RequiredEntitlement { get; set; } = "";
        public string Description { get; set; } = "";
        public string Version { get; set; } = "v1.0.0";
        public List<string> Features { get; set; } = new List<string>();
    }

    public static class LoaderConfig
    {
        // ====================================================================
        // Настройки продавца / разработчика софта
        // ====================================================================
        
        // App ID вашего приложения из панели unoauth.su
        public const string AppId = "app-4a363011";

        // URL сервера UnoAuth
        public const string ServerUrl = "https://unoauth.su";

        // Название вашего проекта / лоадера
        public const string AppTitle = "BlackKing Client Hub";

        // Подзаголовок
        public const string AppSubtitle = "Combat & Utilities Suite";

        // Текущая версия лоадера
        public const string Version = "2.4.0";

        // Ссылки сообщества и магазина
        public const string DiscordInviteUrl = "https://discord.gg/unoauth";
        public const string TelegramChannelUrl = "https://t.me/unoauth";
        public const string PurchaseKeyUrl = "https://unoauth.su";
        public const string ResetHwidUrl = "https://unoauth.su/profile";

        // Включить активную антиотладку и сканирование черного списка процессов
        public const bool EnableUnoShield = true;

        // Автоматически запускать продукт при входе, если доступен только 1 продукт
        public const bool AutoLaunchIfSingle = false;

        // Список поддерживаемых игр, модулей или читов
        public static readonly List<ProductItem> AvailableProducts = new List<ProductItem>
        {
            new ProductItem
            {
                Id = "cs2",
                Name = "Counter-Strike 2",
                Category = "Shooter",
                Status = "Undetected",
                StatusColor = "#10B981",
                ProcessName = "cs2",
                RequiredEntitlement = "cs2",
                Version = "v2.5.1",
                Description = "Aimbot, Wallhack ESP, RCS Recoil Control, Triggerbot & Sound ESP",
                Features = new List<string> { "Silent Aim", "Glow ESP", "Triggerbot", "Bypass VAC" }
            },
            new ProductItem
            {
                Id = "rust",
                Name = "Rust Internal Hub",
                Category = "Survival",
                Status = "Undetected",
                StatusColor = "#10B981",
                ProcessName = "RustClient",
                RequiredEntitlement = "rust",
                Version = "v1.9.4",
                Description = "Silent Aim, No Recoil, Spiderman, Debug Camera, Chams & Ore ESP",
                Features = new List<string> { "Silent Aim", "Ore/Player ESP", "Debug Cam", "EAC Safe" }
            },
            new ProductItem
            {
                Id = "gta",
                Name = "FiveM / GTA V Utility",
                Category = "Multiplayer",
                Status = "Updating",
                StatusColor = "#F59E0B",
                ProcessName = "FiveM_b2699_GTAProcess",
                RequiredEntitlement = "gta",
                Version = "v3.0.0",
                Description = "Обновление под последний патч античита. Скоро будет доступно.",
                Features = new List<string> { "Freecam", "Teleport", "Godmode", "Weapon Spawner" }
            }
        };
    }
}
