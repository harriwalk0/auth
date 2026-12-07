package unoauth.security;

import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.lang.management.ManagementFactory;
import java.util.List;
import java.util.Scanner;

public class UnoShield {

    private static final String DEFAULT_API_ENDPOINT = "http://localhost:3000";
    private static volatile boolean authenticated = false;
    private static volatile String activeLicenseKey = null;
    private static volatile String activeHwid = null;
    private static Thread heartbeatThread = null;

    public static class LicenseSession {
        public final boolean valid;
        public final String licenseKey;
        public final String plan;
        public final String appName;
        public final String expiresAt;
        public final String hwid;

        public LicenseSession(boolean valid, String licenseKey, String plan, String appName, String expiresAt, String hwid) {
            this.valid = valid;
            this.licenseKey = licenseKey;
            this.plan = plan;
            this.appName = appName;
            this.expiresAt = expiresAt;
            this.hwid = hwid;
        }
    }

    public static LicenseSession protect(String appSlug, String licenseKey) throws SecurityException {
        System.out.println("\u001B[36m[UnoShield Core]\u001B[0m Initializing runtime integrity guard...");

        checkEnvironmentSecurity();

        String hwid = getHardwareID();
        System.out.println("\u001B[36m[UnoShield HWID]\u001B[0m Machine Fingerprint: " + hwid);

        System.out.println("\u001B[36m[UnoShield Cloud]\u001B[0m Contacting UnoAuth validation server (" + DEFAULT_API_ENDPOINT + ")...");
        LicenseSession session = authenticateCloud(appSlug, licenseKey, hwid);

        authenticated = true;
        activeLicenseKey = licenseKey;
        activeHwid = hwid;

        startHeartbeatMonitor(DEFAULT_API_ENDPOINT);

        return session;
    }

    public static void checkEnvironmentSecurity() throws SecurityException {

        List<String> jvmArgs = ManagementFactory.getRuntimeMXBean().getInputArguments();
        for (String arg : jvmArgs) {
            String lower = arg.toLowerCase();
            if (lower.contains("-xdebug") || lower.contains("jdwp") || lower.contains("-xrunjdwp") || lower.contains("java.compiler=none")) {
                throw new SecurityException("\u001B[31m[CRITICAL SECURITY ALERT] JDWP Debugger detected! (" + arg + "). Execution terminated.\u001B[0m");
            }
        }

        String os = System.getProperty("os.name").toLowerCase();
        if (os.contains("win")) {
            String[] suspiciousTools = {
                "x64dbg.exe", "cheatengine.exe", "ida64.exe", "ida.exe", 
                "wireshark.exe", "processhacker.exe", "fiddler.exe", "charles.exe", "dnspy.exe"
            };

            try {
                Process process = Runtime.getRuntime().exec("tasklist.exe /FO CSV /NH");
                BufferedReader reader = new BufferedReader(new InputStreamReader(process.getInputStream()));
                String line;
                while ((line = reader.readLine()) != null) {
                    String lineLower = line.toLowerCase();
                    for (String tool : suspiciousTools) {
                        if (lineLower.contains(tool)) {
                            throw new SecurityException("\u001B[31m[CRITICAL SECURITY ALERT] Blacklisted reverse-engineering process detected: " + tool + ". Terminating.\u001B[0m");
                        }
                    }
                }
            } catch (IOException ignored) {

            }
        }

        System.out.println("\u001B[32m[UnoShield Anti-Debug]\u001B[0m Clean environment verified (No debuggers attached).");
    }

    public static String getHardwareID() {
        StringBuilder raw = new StringBuilder();
        raw.append(System.getProperty("os.name"));
        raw.append(System.getProperty("os.arch"));
        raw.append(System.getProperty("user.name"));
        raw.append(System.getenv("COMPUTERNAME") != null ? System.getenv("COMPUTERNAME") : "PC");
        raw.append(System.getenv("PROCESSOR_IDENTIFIER") != null ? System.getenv("PROCESSOR_IDENTIFIER") : "CPU");
        raw.append(System.getenv("NUMBER_OF_PROCESSORS") != null ? System.getenv("NUMBER_OF_PROCESSORS") : "4");

        try {
            Process p = Runtime.getRuntime().exec("wmic baseboard get serialnumber");
            BufferedReader r = new BufferedReader(new InputStreamReader(p.getInputStream()));
            String line;
            while ((line = r.readLine()) != null) {
                if (!line.toLowerCase().contains("serialnumber") && !line.trim().isEmpty()) {
                    raw.append(line.trim());
                    break;
                }
            }
        } catch (Exception ignored) {}

        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(raw.toString().getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder("HWID-WIN-");
            for (int i = 0; i < 8; i++) {
                hex.append(String.format("%02X", hash[i]));
                if (i % 2 == 1 && i < 7) hex.append("-");
            }
            return hex.toString();
        } catch (Exception e) {
            return "HWID-WIN-FALLBACK-" + Math.abs(raw.toString().hashCode());
        }
    }

    private static LicenseSession authenticateCloud(String appSlug, String key, String hwid) throws SecurityException {
        if (key == null || key.trim().isEmpty()) {
            throw new SecurityException("The licence key cannot be empty.");
        }

        String jsonPayload = "{"
            + "\"key\":\"" + escapeJson(key.trim()) + "\","
            + "\"hwid\":\"" + escapeJson(hwid) + "\","
            + "\"os\":\"Windows 11 Java (JRE " + escapeJson(System.getProperty("java.version")) + ")\", "
            + "\"appSlug\":\"" + escapeJson(appSlug) + "\""
            + "}";

        try {
            URL url = new URL(DEFAULT_API_ENDPOINT + "/api/v1/license/activate");
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("POST");
            conn.setConnectTimeout(5000);
            conn.setReadTimeout(5000);
            conn.setRequestProperty("Content-Type", "application/json");
            conn.setDoOutput(true);

            try (OutputStream os = conn.getOutputStream()) {
                os.write(jsonPayload.getBytes(StandardCharsets.UTF_8));
            }

            int code = conn.getResponseCode();
            InputStream is = (code >= 200 && code < 300) ? conn.getInputStream() : conn.getErrorStream();
            String response = readStream(is);

            if (code != 200) {
                String error = extractJsonField(response, "error");
                throw new SecurityException("UnoAuth Cloud Rejected: " + (error != null ? error : "HTTP " + code));
            }

            String plan = extractJsonField(response, "plan");
            String appName = extractJsonField(response, "appName");
            String expiresAt = extractJsonField(response, "expiresAt");

            return new LicenseSession(true, key.trim(), plan != null ? plan : "Developer Pro", appName != null ? appName : "Protected App", expiresAt, hwid);

        } catch (SecurityException se) {
            throw se;
        } catch (Exception e) {
            throw new SecurityException("Communication with the UnoAuth protection server failed: " + e.getMessage());
        }
    }

    private static void startHeartbeatMonitor(final String endpoint) {
        heartbeatThread = new Thread(new Runnable() {
            @Override
            public void run() {
                while (authenticated) {
                    try {
                        Thread.sleep(10000); 
                        if (!authenticated) break;

                        URL url = new URL(endpoint + "/api/v1/license/verify");
                        HttpURLConnection conn = (HttpURLConnection) url.openConnection();
                        conn.setRequestMethod("POST");
                        conn.setConnectTimeout(4000);
                        conn.setReadTimeout(4000);
                        conn.setRequestProperty("Content-Type", "application/json");
                        conn.setDoOutput(true);

                        String payload = "{\"key\":\"" + escapeJson(activeLicenseKey) + "\",\"hwid\":\"" + escapeJson(activeHwid) + "\"}";
                        try (OutputStream os = conn.getOutputStream()) {
                            os.write(payload.getBytes(StandardCharsets.UTF_8));
                        }

                        int code = conn.getResponseCode();
                        if (code != 200) {
                            String err = readStream(conn.getErrorStream());
                            String msg = extractJsonField(err, "error");
                            System.err.println("\n\u001B[31m[CRITICAL KILLSWITCH ACTIVATED]\u001B[0m The licence was revoked on the server: " + msg);
                            System.err.println("The program will be forcibly terminated to prevent unauthorised access.");
                            System.exit(137);
                        }
                    } catch (InterruptedException e) {
                        break;
                    } catch (Exception e) {

                    }
                }
            }
        });
        heartbeatThread.setDaemon(true);
        heartbeatThread.setName("UnoShield-Heartbeat");
        heartbeatThread.start();
    }

    private static String escapeJson(String str) {
        if (str == null) return "";
        return str.replace("\\", "\\\\").replace("\"", "\\\"");
    }

    private static String readStream(InputStream is) throws IOException {
        if (is == null) return "";
        try (Scanner scanner = new Scanner(is, "UTF-8")) {
            scanner.useDelimiter("\\A");
            return scanner.hasNext() ? scanner.next() : "";
        }
    }

    private static String extractJsonField(String json, String field) {
        if (json == null) return null;
        String pattern = "\"" + field + "\"\\s*:\\s*\"([^\"]+)\"";
        java.util.regex.Pattern p = java.util.regex.Pattern.compile(pattern);
        java.util.regex.Matcher m = p.matcher(json);
        if (m.find()) {
            return m.group(1);
        }
        return null;
    }
}
