/**
 * ============================================================================
 * UnoAuth Native C++ SDK (Header-Only)
 * Production-ready Zero-Trust Licensing, HWID Validation & Anti-Debug Protection
 * Compatible with Windows 10/11 (MSVC, MinGW, Clang)
 * ============================================================================
 */

#pragma once

#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <winhttp.h>
#include <string>
#include <vector>
#include <sstream>
#include <iomanip>
#include <iostream>

#pragma comment(lib, "winhttp.lib")

namespace UnoAuthSDK {

struct UpdateInfo {
    bool updateAvailable = false;
    bool isMandatory = false;
    std::string latestVersion;
    std::string downloadUrl;
    std::string checksumSha256;
    std::string fileSize;
    std::string releaseNotes;
};

struct LicenseInfo {
    bool isValid = false;
    std::string key;
    std::string plan;
    std::string appName;
    std::string expiresAt;
    std::vector<std::string> entitlements;
};

class UnoAuth {
private:
    std::wstring m_serverHost;
    int m_serverPort = 443;
    bool m_useHttps = true;
    std::string m_appId;
    std::string m_hwid;
    std::string m_lastError;
    LicenseInfo m_license;

    // Fast SHA256 helper via Windows BCrypt / CryptoAPI
    static std::string ComputeHash(const std::string& input) {
        HCRYPTPROV hProv = 0;
        HCRYPTHASH hHash = 0;
        if (!CryptAcquireContextW(&hProv, NULL, NULL, PROV_RSA_AES, CRYPT_VERIFYCONTEXT)) {
            return input;
        }
        if (!CryptCreateHash(hProv, CALG_SHA_256, 0, 0, &hHash)) {
            CryptReleaseContext(hProv, 0);
            return input;
        }
        CryptHashData(hHash, (const BYTE*)input.c_str(), (DWORD)input.length(), 0);
        DWORD cbHash = 32;
        BYTE rgbHash[32];
        std::stringstream ss;
        if (CryptGetHashParam(hHash, HP_HASHVAL, rgbHash, &cbHash, 0)) {
            for (DWORD i = 0; i < cbHash; i++) {
                ss << std::hex << std::setw(2) << std::setfill('0') << (int)rgbHash[i];
            }
        }
        CryptDestroyHash(hHash);
        CryptReleaseContext(hProv, 0);
        return ss.str();
    }

    // Hardware ID Generator (Machine GUID + Volume Serial)
    std::string GenerateHWID() {
        std::string rawData = "";
        
        // 1. MachineGuid from Windows Registry
        HKEY hKey;
        if (RegOpenKeyExA(HKEY_LOCAL_MACHINE, "SOFTWARE\\Microsoft\\Cryptography", 0, KEY_READ | KEY_WOW64_64KEY, &hKey) == ERROR_SUCCESS) {
            char guid[256] = {0};
            DWORD size = sizeof(guid);
            if (RegQueryValueExA(hKey, "MachineGuid", NULL, NULL, (LPBYTE)guid, &size) == ERROR_SUCCESS) {
                rawData += guid;
            }
            RegCloseKey(hKey);
        }

        // 2. System Root Drive Volume Serial Number
        DWORD volumeSerial = 0;
        if (GetVolumeInformationA("C:\\", NULL, 0, &volumeSerial, NULL, NULL, NULL, 0)) {
            rawData += std::to_string(volumeSerial);
        }

        // 3. Computer Name
        char compName[MAX_COMPUTERNAME_LENGTH + 1] = {0};
        DWORD compSize = sizeof(compName);
        if (GetComputerNameA(compName, &compSize)) {
            rawData += compName;
        }

        if (rawData.empty()) {
            rawData = "UNORAW_FALLBACK_DEFAULT_MACHINE";
        }

        return "HWID-" + ComputeHash(rawData).substr(0, 32);
    }

    // Simple JSON value extractor
    static std::string ExtractJsonString(const std::string& json, const std::string& key) {
        std::string search = "\"" + key + "\":\"";
        size_t start = json.find(search);
        if (start == std::string::npos) {
            // Check numeric or boolean
            std::string searchRaw = "\"" + key + "\":";
            start = json.find(searchRaw);
            if (start == std::string::npos) return "";
            start += searchRaw.length();
            while (start < json.length() && (json[start] == ' ' || json[start] == '"')) start++;
            size_t end = json.find_first_of(",}\" \r\n", start);
            if (end == std::string::npos) return "";
            return json.substr(start, end - start);
        }
        start += search.length();
        size_t end = json.find("\"", start);
        if (end == std::string::npos) return "";
        return json.substr(start, end - start);
    }

    static bool ExtractJsonBool(const std::string& json, const std::string& key) {
        std::string search = "\"" + key + "\":true";
        return json.find(search) != std::string::npos;
    }

    static std::vector<std::string> ExtractJsonArray(const std::string& json, const std::string& key) {
        std::vector<std::string> result;
        std::string search = "\"" + key + "\":[";
        size_t start = json.find(search);
        if (start == std::string::npos) return result;
        start += search.length();
        size_t end = json.find("]", start);
        if (end == std::string::npos) return result;
        std::string content = json.substr(start, end - start);
        
        size_t pos = 0;
        while ((pos = content.find("\"", pos)) != std::string::npos) {
            size_t close = content.find("\"", pos + 1);
            if (close == std::string::npos) break;
            result.push_back(content.substr(pos + 1, close - pos - 1));
            pos = close + 1;
        }
        return result;
    }

    // Performs HTTPS Request via WinHTTP
    bool HttpRequest(const std::wstring& method, const std::wstring& path, const std::string& jsonBody, std::string& outResponse) {
        HINTERNET hSession = WinHttpOpen(L"UnoAuth-Native-Cpp/1.0", WINHTTP_ACCESS_TYPE_DEFAULT_PROXY, WINHTTP_NO_PROXY_NAME, WINHTTP_NO_PROXY_BYPASS, 0);
        if (!hSession) {
            m_lastError = "Failed to initialise WinHttp";
            return false;
        }

        HINTERNET hConnect = WinHttpConnect(hSession, m_serverHost.c_str(), (INTERNET_PORT)m_serverPort, 0);
        if (!hConnect) {
            m_lastError = "Connection to the UnoAuth server failed";
            WinHttpCloseHandle(hSession);
            return false;
        }

        DWORD flags = m_useHttps ? WINHTTP_FLAG_SECURE : 0;
        HINTERNET hRequest = WinHttpOpenRequest(hConnect, method.c_str(), path.c_str(), NULL, WINHTTP_NO_REFERER, WINHTTP_DEFAULT_ACCEPT_TYPES, flags);
        if (!hRequest) {
            m_lastError = "Failed to create the HTTP request";
            WinHttpCloseHandle(hConnect);
            WinHttpCloseHandle(hSession);
            return false;
        }

        std::wstring headers = L"Content-Type: application/json\r\nAccept: application/json\r\n";
        BOOL bResults = WinHttpSendRequest(
            hRequest,
            headers.c_str(),
            (DWORD)headers.length(),
            jsonBody.empty() ? WINHTTP_NO_ADDITIONAL_DATA : (LPVOID)jsonBody.c_str(),
            (DWORD)jsonBody.length(),
            (DWORD)jsonBody.length(),
            0
        );

        if (bResults) {
            bResults = WinHttpReceiveResponse(hRequest, NULL);
        }

        if (bResults) {
            DWORD dwSize = 0;
            DWORD dwDownloaded = 0;
            std::string respBuffer;

            do {
                dwSize = 0;
                if (!WinHttpQueryDataAvailable(hRequest, &dwSize)) break;
                if (dwSize == 0) break;

                std::vector<char> tempBuf(dwSize + 1, 0);
                if (WinHttpReadData(hRequest, tempBuf.data(), dwSize, &dwDownloaded)) {
                    respBuffer.append(tempBuf.data(), dwDownloaded);
                }
            } while (dwSize > 0);

            outResponse = respBuffer;
        } else {
            m_lastError = "The UnoAuth server did not answer the network request (Error: " + std::to_string(GetLastError()) + ")";
        }

        WinHttpCloseHandle(hRequest);
        WinHttpCloseHandle(hConnect);
        WinHttpCloseHandle(hSession);

        return bResults;
    }

public:
    UnoAuth(const std::string& appId, const std::wstring& serverHost = L"unoauth.su", int serverPort = 443, bool useHttps = true)
        : m_appId(appId), m_serverHost(serverHost), m_serverPort(serverPort), m_useHttps(useHttps) {
        m_hwid = GenerateHWID();
    }

    const std::string& getHWID() const { return m_hwid; }
    const std::string& getLastError() const { return m_lastError; }
    const LicenseInfo& getLicenseInfo() const { return m_license; }

    // Anti-Debug and Memory Integrity Shield
    static bool CheckDebuggerPresent() {
        // 1. Win32 API
        if (IsDebuggerPresent()) return true;

        // 2. Remote Debugger
        BOOL isRemote = FALSE;
        CheckRemoteDebuggerPresent(GetCurrentProcess(), &isRemote);
        if (isRemote) return true;

        // 3. PEB BeingDebugged & NtGlobalFlag check (x64 / x86)
#if defined(_WIN64)
        unsigned char* peb = (unsigned char*)__readgsqword(0x60);
        if (peb && peb[2] != 0) return true; // BeingDebugged
        DWORD* ntGlobalFlag = (DWORD*)(peb + 0xBC);
        if (*ntGlobalFlag & 0x70) return true; // FLG_HEAP_ENABLE_TAIL_CHECK | FREE_CHECK | VALIDATE_PARAMETERS
#elif defined(_M_IX86)
        unsigned char* peb = (unsigned char*)__readfsdword(0x30);
        if (peb && peb[2] != 0) return true;
        DWORD* ntGlobalFlag = (DWORD*)(peb + 0x68);
        if (*ntGlobalFlag & 0x70) return true;
#endif

        // 4. Hardware Breakpoints check via thread context (DR0 - DR3)
        CONTEXT ctx = { 0 };
        ctx.ContextFlags = CONTEXT_DEBUG_REGISTERS;
        HANDLE hThread = GetCurrentThread();
        if (GetThreadContext(hThread, &ctx)) {
            if (ctx.Dr0 || ctx.Dr1 || ctx.Dr2 || ctx.Dr3) {
                return true;
            }
        }

        return false;
    }

    // Authenticate / Activate License Key
    bool Login(const std::string& licenseKey) {
        if (CheckDebuggerPresent()) {
            m_lastError = "[UnoShield] A third-party debugger was detected in the process memory";
            return false;
        }

        std::string jsonBody = "{\"key\":\"" + licenseKey + "\",\"hwid\":\"" + m_hwid + "\",\"appSlug\":\"" + m_appId + "\"}";
        std::string response;

        if (!HttpRequest(L"POST", L"/api/v1/license/activate", jsonBody, response)) {
            return false;
        }

        std::string error = ExtractJsonString(response, "error");
        if (!error.empty()) {
            m_lastError = error;
            return false;
        }

        bool isValid = ExtractJsonBool(response, "valid");
        if (!isValid) {
            m_lastError = "The licence key failed validation";
            return false;
        }

        m_license.isValid = true;
        m_license.key = licenseKey;
        m_license.plan = ExtractJsonString(response, "plan");
        m_license.appName = ExtractJsonString(response, "appName");
        m_license.expiresAt = ExtractJsonString(response, "expiresAt");
        m_license.entitlements = ExtractJsonArray(response, "entitlements");

        return true;
    }

    // Check if the authenticated license possesses a feature flag (Entitlement)
    bool HasEntitlement(const std::string& featureKey) const {
        if (!m_license.isValid) return false;
        for (const auto& ent : m_license.entitlements) {
            if (ent == featureKey) return true;
        }
        return false;
    }

    // Check for application releases and auto-updates
    bool CheckUpdate(const std::string& currentVersion, const std::string& channel, UpdateInfo& outInfo) {
        std::wstring path = L"/api/v1/update/check?app_id=";
        std::wstring wideApp(m_appId.begin(), m_appId.end());
        std::wstring wideVer(currentVersion.begin(), currentVersion.end());
        std::wstring wideChan(channel.begin(), channel.end());
        path += wideApp + L"&current_version=" + wideVer + L"&channel=" + wideChan;

        std::string response;
        if (!HttpRequest(L"GET", path, "", response)) {
            return false;
        }

        outInfo.updateAvailable = ExtractJsonBool(response, "update_available");
        outInfo.isMandatory = ExtractJsonBool(response, "mandatory");
        outInfo.latestVersion = ExtractJsonString(response, "latest_version");
        outInfo.downloadUrl = ExtractJsonString(response, "download_url");
        outInfo.checksumSha256 = ExtractJsonString(response, "checksum");
        outInfo.fileSize = ExtractJsonString(response, "file_size");
        outInfo.releaseNotes = ExtractJsonString(response, "notes");

        return true;
    }
};

} // namespace UnoAuthSDK
