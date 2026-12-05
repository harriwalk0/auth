using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Net.Http;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using Microsoft.Win32;

namespace UnoAuthLoader
{
    public class UpdateInfo
    {
        public bool UpdateAvailable { get; set; }
        public bool IsMandatory { get; set; }
        public string LatestVersion { get; set; } = "";
        public string DownloadUrl { get; set; } = "";
        public string ChecksumSha256 { get; set; } = "";
        public string FileSize { get; set; } = "";
        public string ReleaseNotes { get; set; } = "";
    }

    public class LicenseInfo
    {
        public bool IsValid { get; set; }
        public string Key { get; set; } = "";
        public string Plan { get; set; } = "Free";
        public string AppName { get; set; } = "";
        public string ExpiresAt { get; set; } = "";
        public List<string> Entitlements { get; set; } = new List<string>();

        public string FormattedDaysLeft
        {
            get
            {
                if (string.IsNullOrEmpty(ExpiresAt) || ExpiresAt.ToLowerInvariant().Contains("lifetime") || ExpiresAt.ToLowerInvariant().Contains("never"))
                    return "Бессрочно (Lifetime)";

                if (DateTime.TryParse(ExpiresAt, out var expDate))
                {
                    var span = expDate - DateTime.UtcNow;
                    if (span.TotalDays > 1)
                        return $"Осталось: {(int)span.TotalDays} дн. {span.Hours} ч.";
                    if (span.TotalHours > 1)
                        return $"Осталось: {(int)span.TotalHours} ч. {span.Minutes} мин.";
                    if (span.TotalMinutes > 0)
                        return $"Осталось: {(int)span.TotalMinutes} мин.";
                    return "Истёк срок действия";
                }

                return ExpiresAt;
            }
        }
    }

    public class UnoAuthClient
    {
        [DllImport("kernel32.dll", SetLastError = true, ExactSpelling = true)]
        private static extern bool CheckRemoteDebuggerPresent(IntPtr hProcess, ref bool isDebuggerPresent);

        private readonly string _appId;
        private readonly string _apiBaseUrl;
        private readonly HttpClient _httpClient;
        private readonly string _hwid;

        public LicenseInfo License { get; private set; }
        public string LastError { get; private set; } = "";
        public string HWID => _hwid;

        public UnoAuthClient(string appId, string apiBaseUrl = "https://unoauth.su")
        {
            _appId = appId ?? throw new ArgumentNullException(nameof(appId));
            _apiBaseUrl = (apiBaseUrl ?? "https://unoauth.su").TrimEnd('/');
            _httpClient = new HttpClient { Timeout = TimeSpan.FromSeconds(10) };
            _hwid = GenerateHWID();
            License = new LicenseInfo();
        }

        // Anti-Debug check
        public static bool IsDebuggerAttached()
        {
            if (Debugger.IsAttached) return true;

            try
            {
                bool isRemotePresent = false;
                CheckRemoteDebuggerPresent(Process.GetCurrentProcess().Handle, ref isRemotePresent);
                if (isRemotePresent) return true;
            }
            catch { /* non-critical */ }

            return false;
        }

        // Hardware Identifier based on MachineGuid, System Disk, and Machine Name
        private string GenerateHWID()
        {
            var raw = new StringBuilder();
            try
            {
                using var key = RegistryKey.OpenBaseKey(RegistryHive.LocalMachine, RegistryView.Registry64);
                using var subKey = key.OpenSubKey(@"SOFTWARE\Microsoft\Cryptography");
                if (subKey != null)
                {
                    var guid = subKey.GetValue("MachineGuid")?.ToString();
                    if (!string.IsNullOrEmpty(guid)) raw.Append(guid);
                }
            }
            catch { /* fallback */ }

            try
            {
                raw.Append(Environment.MachineName);
                raw.Append(Environment.UserName);
            }
            catch { /* fallback */ }

            if (raw.Length == 0) raw.Append("UNORAW_DEFAULT_DOTNET_MACHINE");

            using var sha = SHA256.Create();
            byte[] hash = sha.ComputeHash(Encoding.UTF8.GetBytes(raw.ToString()));
            string hex = BitConverter.ToString(hash).Replace("-", "").ToLowerInvariant();
            return "HWID-" + hex.Substring(0, 32);
        }

        // Authenticate / Activate License Key
        public async Task<bool> LoginAsync(string licenseKey)
        {
            if (LoaderConfig.EnableUnoShield && IsDebuggerAttached())
            {
                LastError = "[UnoShield] Обнаружен активный отладчик";
                return false;
            }

            if (string.IsNullOrWhiteSpace(licenseKey))
            {
                LastError = "Ключ лицензии не может быть пустым";
                return false;
            }

            var json = $"{{\"key\":\"{Escape(licenseKey.Trim())}\",\"hwid\":\"{Escape(_hwid)}\",\"appSlug\":\"{Escape(_appId)}\"}}";
            try
            {
                var content = new StringContent(json, Encoding.UTF8, "application/json");
                var response = await _httpClient.PostAsync($"{_apiBaseUrl}/api/v1/license/activate", content).ConfigureAwait(false);
                var respBody = await response.Content.ReadAsStringAsync().ConfigureAwait(false);

                var error = ExtractJsonString(respBody, "error");
                if (!string.IsNullOrEmpty(error))
                {
                    LastError = error;
                    return false;
                }

                bool valid = ExtractJsonBool(respBody, "valid");
                if (!valid)
                {
                    LastError = "Лицензия не прошла проверку сервером";
                    return false;
                }

                License.IsValid = true;
                License.Key = licenseKey.Trim();
                License.Plan = ExtractJsonString(respBody, "plan");
                License.AppName = ExtractJsonString(respBody, "appName");
                License.ExpiresAt = ExtractJsonString(respBody, "expiresAt");
                License.Entitlements = ExtractJsonArray(respBody, "entitlements");

                return true;
            }
            catch (Exception ex)
            {
                LastError = $"Сетевая ошибка UnoAuth: {ex.Message}";
                return false;
            }
        }

        // Check if the current license has a specific entitlement/feature
        public bool HasEntitlement(string featureKey)
        {
            if (!License.IsValid) return false;
            if (string.IsNullOrEmpty(featureKey)) return true; // Accessible to all valid users

            var target = featureKey.Trim().ToLowerInvariant();
            foreach (var ent in License.Entitlements)
            {
                if (ent.Trim().ToLowerInvariant() == target)
                    return true;
            }
            return false;
        }

        // Check for updates
        public async Task<UpdateInfo> CheckUpdateAsync(string currentVersion, string channel = "stable")
        {
            var info = new UpdateInfo();
            try
            {
                var url = $"{_apiBaseUrl}/api/v1/update/check?app_id={Uri.EscapeDataString(_appId)}&current_version={Uri.EscapeDataString(currentVersion)}&channel={Uri.EscapeDataString(channel)}";
                var response = await _httpClient.GetAsync(url).ConfigureAwait(false);
                var respBody = await response.Content.ReadAsStringAsync().ConfigureAwait(false);

                info.UpdateAvailable = ExtractJsonBool(respBody, "update_available");
                info.IsMandatory = ExtractJsonBool(respBody, "mandatory");
                info.LatestVersion = ExtractJsonString(respBody, "latest_version");
                info.DownloadUrl = ExtractJsonString(respBody, "download_url");
                info.ChecksumSha256 = ExtractJsonString(respBody, "checksum");
                info.FileSize = ExtractJsonString(respBody, "file_size");
                info.ReleaseNotes = ExtractJsonString(respBody, "notes");
            }
            catch (Exception ex)
            {
                LastError = $"Ошибка проверки обновлений: {ex.Message}";
            }
            return info;
        }

        private static string Escape(string s) => s?.Replace("\\", "\\\\")?.Replace("\"", "\\\"") ?? "";

        private static string ExtractJsonString(string json, string key)
        {
            var match = Regex.Match(json, $"\"{Regex.Escape(key)}\"\\s*:\\s*\"([^\"]*)\"");
            return match.Success ? match.Groups[1].Value : "";
        }

        private static bool ExtractJsonBool(string json, string key)
        {
            var match = Regex.Match(json, $"\"{Regex.Escape(key)}\"\\s*:\\s*(true|false)", RegexOptions.IgnoreCase);
            return match.Success && bool.Parse(match.Groups[1].Value);
        }

        private static List<string> ExtractJsonArray(string json, string key)
        {
            var list = new List<string>();
            var arrayMatch = Regex.Match(json, $"\"{Regex.Escape(key)}\"\\s*:\\s*\\[([^\\]]*)\\]");
            if (arrayMatch.Success)
            {
                var matches = Regex.Matches(arrayMatch.Groups[1].Value, "\"([^\"]*)\"");
                foreach (Match m in matches) list.Add(m.Groups[1].Value);
            }
            return list;
        }
    }
}
