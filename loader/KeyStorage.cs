using System;
using System.IO;
using System.Security.Cryptography;
using System.Text;

namespace UnoAuthLoader
{
    public static class KeyStorage
    {
        private static string GetStoragePath()
        {
            var folder = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "UnoAuthLoader",
                LoaderConfig.AppId
            );

            if (!Directory.Exists(folder))
            {
                Directory.CreateDirectory(folder);
            }

            return Path.Combine(folder, "license.dat");
        }

        public static void SaveKey(string licenseKey)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(licenseKey)) return;

                byte[] rawBytes = Encoding.UTF8.GetBytes(licenseKey.Trim());
                byte[] encrypted = ProtectedData.Protect(rawBytes, null, DataProtectionScope.CurrentUser);
                File.WriteAllBytes(GetStoragePath(), encrypted);
            }
            catch
            {
                // Non-fatal if storage fails
            }
        }

        public static string? LoadKey()
        {
            try
            {
                string path = GetStoragePath();
                if (!File.Exists(path)) return null;

                byte[] encrypted = File.ReadAllBytes(path);
                byte[] decrypted = ProtectedData.Unprotect(encrypted, null, DataProtectionScope.CurrentUser);
                return Encoding.UTF8.GetString(decrypted).Trim();
            }
            catch
            {
                return null;
            }
        }

        public static void ClearKey()
        {
            try
            {
                string path = GetStoragePath();
                if (File.Exists(path)) File.Delete(path);
            }
            catch
            {
                // Non-fatal
            }
        }

        public static bool HasKey()
        {
            return File.Exists(GetStoragePath());
        }
    }
}
