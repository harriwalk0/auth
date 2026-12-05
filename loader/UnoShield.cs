using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;

namespace UnoAuthLoader
{
    public static class UnoShield
    {
        [DllImport("kernel32.dll", SetLastError = true, ExactSpelling = true)]
        private static extern bool CheckRemoteDebuggerPresent(IntPtr hProcess, ref bool isDebuggerPresent);

        [DllImport("kernel32.dll", SetLastError = true, ExactSpelling = true)]
        private static extern bool IsDebuggerPresent();

        private static Timer? _scannerTimer;
        private static bool _isRunning = false;

        public static event Action<string>? ThreatDetected;

        // Known reverse engineering tools, dumpers, and network sniffers
        private static readonly string[] BlacklistedProcesses = new[]
        {
            "x64dbg", "x32dbg", "ida64", "ida", "cheatengine", "cheatengine-x86_64",
            "processhacker", "procmon", "procexp", "wireshark", "fiddler",
            "httpdebugger", "httpdebuggerui", "dnspy", "ilspy", "scylla",
            "ksdumper", "ollydbg", "charles", "titanhide", "dumpcap", "ghidra"
        };

        private static readonly string[] BlacklistedTitles = new[]
        {
            "cheat engine", "x64dbg", "x32dbg", "ida pro", "http debugger",
            "wireshark", "dnspy", "process hacker", "scylla", "ksdumper"
        };

        public static void Start()
        {
            if (_isRunning) return;
            _isRunning = true;

            // Perform instant check
            CheckIntegrity();

            // Run continuous scanner every 2000ms
            _scannerTimer = new Timer(_ => CheckIntegrity(), null, 2000, 2000);
        }

        public static void Stop()
        {
            _isRunning = false;
            _scannerTimer?.Dispose();
            _scannerTimer = null;
        }

        public static void CheckIntegrity()
        {
            try
            {
                // 1. Direct managed / native debugger checks
                if (Debugger.IsAttached)
                {
                    OnTrigger("Managed Debugger Attached");
                    return;
                }

                if (IsDebuggerPresent())
                {
                    OnTrigger("Native PEB Debugger Detected");
                    return;
                }

                bool isRemote = false;
                CheckRemoteDebuggerPresent(Process.GetCurrentProcess().Handle, ref isRemote);
                if (isRemote)
                {
                    OnTrigger("Remote Debugger Attached");
                    return;
                }

                // 2. Blacklisted processes scan
                var processes = Process.GetProcesses();
                foreach (var proc in processes)
                {
                    try
                    {
                        var name = proc.ProcessName.ToLowerInvariant();
                        foreach (var blacklisted in BlacklistedProcesses)
                        {
                            if (name.Contains(blacklisted))
                            {
                                OnTrigger($"Blacklisted Tool Detected: {proc.ProcessName}");
                                return;
                            }
                        }

                        // Check window title
                        if (!string.IsNullOrEmpty(proc.MainWindowTitle))
                        {
                            var title = proc.MainWindowTitle.ToLowerInvariant();
                            foreach (var blacklistedTitle in BlacklistedTitles)
                            {
                                if (title.Contains(blacklistedTitle))
                                {
                                    OnTrigger($"Suspicious Window Detected: {proc.MainWindowTitle}");
                                    return;
                                }
                            }
                        }
                    }
                    catch
                    {
                        // Some system processes deny access to ProcessName / MainWindowTitle
                    }
                }
            }
            catch
            {
                // Fail-safe
            }
        }

        private static void OnTrigger(string reason)
        {
            ThreatDetected?.Invoke(reason);

            // Default safe defense: self-terminate immediately to protect seller's binary
            Environment.Exit(0x1337);
        }
    }
}
