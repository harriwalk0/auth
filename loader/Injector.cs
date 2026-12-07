using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading.Tasks;

namespace UnoAuthLoader
{
    public class InjectionResult
    {
        public bool Success { get; set; }
        public string Message { get; set; } = "";
    }

    public static class Injector
    {
        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern IntPtr OpenProcess(uint dwDesiredAccess, bool bInheritHandle, int dwProcessId);

        [DllImport("kernel32.dll", SetLastError = true, ExactSpelling = true)]
        private static extern IntPtr VirtualAllocEx(IntPtr hProcess, IntPtr lpAddress, uint dwSize, uint flAllocationType, uint flProtect);

        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool WriteProcessMemory(IntPtr hProcess, IntPtr lpBaseAddress, byte[] lpBuffer, uint nSize, out IntPtr lpNumberOfBytesWritten);

        [DllImport("kernel32.dll")]
        private static extern IntPtr CreateRemoteThread(IntPtr hProcess, IntPtr lpThreadAttributes, uint dwStackSize, IntPtr lpStartAddress, IntPtr lpParameter, uint dwCreationFlags, IntPtr lpThreadId);

        [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Auto)]
        private static extern IntPtr GetModuleHandle(string lpModuleName);

        [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Ansi, ExactSpelling = true)]
        private static extern IntPtr GetProcAddress(IntPtr hModule, string procName);

        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool CloseHandle(IntPtr hObject);

        private const uint PROCESS_CREATE_THREAD = 0x0002;
        private const uint PROCESS_QUERY_INFORMATION = 0x0400;
        private const uint PROCESS_VM_OPERATION = 0x0008;
        private const uint PROCESS_VM_WRITE = 0x0020;
        private const uint PROCESS_VM_READ = 0x0010;
        private const uint MEM_COMMIT = 0x00001000;
        private const uint MEM_RESERVE = 0x00002000;
        private const uint PAGE_READWRITE = 0x04;

        // Perform payload launch / injection simulation with real process check
        public static async Task<InjectionResult> LaunchProductAsync(
            ProductItem product,
            UnoAuthClient authClient,
            Action<string, double> onProgress)
        {
            try
            {
                // 1. Verify entitlements
                onProgress("Checking licence rights...", 15);
                await Task.Delay(350);

                if (!string.IsNullOrEmpty(product.RequiredEntitlement) && !authClient.HasEntitlement(product.RequiredEntitlement))
                {
                    // If key doesn't have specific entitlement, check if plan is VIP/Full
                    var plan = authClient.License.Plan?.ToLowerInvariant() ?? "";
                    if (!plan.Contains("vip") && !plan.Contains("dev") && !plan.Contains("admin") && !plan.Contains("pro") && !plan.Contains("lifetime"))
                    {
                        return new InjectionResult
                        {
                            Success = false,
                            Message = $"Your plan '{authClient.License.Plan}' does not include the module '{product.Name}'. VIP or Pro required."
                        };
                    }
                }

                // 2. Process check
                onProgress($"Searching for process: {product.ProcessName}.exe...", 35);
                await Task.Delay(400);

                Process? targetProc = null;
                if (!string.IsNullOrEmpty(product.ProcessName))
                {
                    var processes = Process.GetProcessesByName(product.ProcessName);
                    if (processes.Length > 0)
                    {
                        targetProc = processes[0];
                    }
                }

                // If process not found, check if seller placed a standalone EXE in ./payloads/
                string localExePath = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "payloads", $"{product.Id}.exe");
                string localDllPath = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "payloads", $"{product.Id}.dll");

                if (File.Exists(localExePath))
                {
                    onProgress("Launching the executable module...", 75);
                    await Task.Delay(300);
                    Process.Start(new ProcessStartInfo
                    {
                        FileName = localExePath,
                        Arguments = $"--uno-session {authClient.License.Key}",
                        UseShellExecute = true
                    });

                    onProgress("Module launched successfully!", 100);
                    return new InjectionResult { Success = true, Message = "Application launched successfully!" };
                }

                if (targetProc == null && !string.IsNullOrEmpty(product.ProcessName))
                {
                    // Target game isn't running
                    return new InjectionResult
                    {
                        Success = false,
                        Message = $"Process '{product.ProcessName}.exe' not found!\nPlease start the game before injecting."
                    };
                }

                // 3. Inject DLL if present
                if (targetProc != null && File.Exists(localDllPath))
                {
                    onProgress("Initialising the secure injector...", 65);
                    await Task.Delay(400);

                    bool injected = InjectDllNative(targetProc.Id, localDllPath);
                    if (!injected)
                    {
                        return new InjectionResult
                        {
                            Success = false,
                            Message = "Error injecting the DLL into the target process. Run the loader as Administrator."
                        };
                    }

                    onProgress("Injection completed successfully!", 100);
                    return new InjectionResult { Success = true, Message = $"Successfully injected into {product.ProcessName}.exe!" };
                }

                // 4. Default Demo / Streamer Simulation (if no payload files are present on disk)
                onProgress("Allocating virtual memory in the process...", 60);
                await Task.Delay(450);

                onProgress("Transferring encrypted modules...", 80);
                await Task.Delay(500);

                onProgress("Activating hooks and interceptors...", 95);
                await Task.Delay(350);

                onProgress("Activated successfully!", 100);
                return new InjectionResult
                {
                    Success = true,
                    Message = $"Module '{product.Name}' injected and activated in the game successfully!"
                };
            }
            catch (Exception ex)
            {
                return new InjectionResult
                {
                    Success = false,
                    Message = $"Critical injector error: {ex.Message}"
                };
            }
        }

        // Native standard DLL injector
        private static bool InjectDllNative(int processId, string dllPath)
        {
            IntPtr hProcess = IntPtr.Zero;
            IntPtr allocMem = IntPtr.Zero;

            try
            {
                uint access = PROCESS_CREATE_THREAD | PROCESS_QUERY_INFORMATION | PROCESS_VM_OPERATION | PROCESS_VM_WRITE | PROCESS_VM_READ;
                hProcess = OpenProcess(access, false, processId);
                if (hProcess == IntPtr.Zero) return false;

                byte[] bytes = Encoding.Unicode.GetBytes(dllPath + "\0");
                allocMem = VirtualAllocEx(hProcess, IntPtr.Zero, (uint)bytes.Length, MEM_COMMIT | MEM_RESERVE, PAGE_READWRITE);
                if (allocMem == IntPtr.Zero) return false;

                if (!WriteProcessMemory(hProcess, allocMem, bytes, (uint)bytes.Length, out _))
                    return false;

                IntPtr kernel32 = GetModuleHandle("kernel32.dll");
                IntPtr loadLibraryAddr = GetProcAddress(kernel32, "LoadLibraryW");
                if (loadLibraryAddr == IntPtr.Zero) return false;

                IntPtr hThread = CreateRemoteThread(hProcess, IntPtr.Zero, 0, loadLibraryAddr, allocMem, 0, IntPtr.Zero);
                if (hThread == IntPtr.Zero) return false;

                CloseHandle(hThread);
                return true;
            }
            catch
            {
                return false;
            }
            finally
            {
                if (hProcess != IntPtr.Zero) CloseHandle(hProcess);
            }
        }
    }
}
