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
        // Vendor settings / software developer
        // ====================================================================
        
        // App ID your application from the unoauth.su panel
        public const string AppId = "app-4a363011";

        // URL UnoAuth server
        public const string ServerUrl = "https://unoauth.su";

        // Your project name / loader
        public const string AppTitle = "BlackKing Client Hub";

        // Subtitle
        public const string AppSubtitle = "Combat & Utilities Suite";

        // Current loader version
        public const string Version = "2.4.0";

        // Community and store links
        public const string DiscordInviteUrl = "https://discord.gg/unoauth";
        public const string TelegramChannelUrl = "https://t.me/unoauth";
        public const string PurchaseKeyUrl = "https://unoauth.su";
        public const string ResetHwidUrl = "https://unoauth.su/profile";

        // Enable active anti-debug and blacklist process scanning
        public const bool EnableUnoShield = true;

        // Automatically launch the product on sign-in when only 1 product is available
        public const bool AutoLaunchIfSingle = false;

        // List of supported games, modules, or cheats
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
                Description = "Update for the latest anti-cheat patch. Coming soon.",
                Features = new List<string> { "Freecam", "Teleport", "Godmode", "Weapon Spawner" }
            }
        };
    }
}
