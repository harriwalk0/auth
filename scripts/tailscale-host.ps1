<#
.SYNOPSIS
    Tailscale Host Automation for UnoAuth Platform
.DESCRIPTION
    Controls Tailscale Serve and Tailscale Funnel tunnels for hosting UnoAuth.
    Complies with powershell-windows strict safety rules (ASCII only, parentheses around conditions).
.PARAMETER Mode
    Operation mode: 'serve', 'funnel', 'status', 'stop', 'start-all'
.PARAMETER Port
    Local server port (default: 3000)
#>

[CmdletBinding()]
param (
    [Parameter(Position = 0)]
    [ValidateSet('serve', 'funnel', 'status', 'stop', 'start-all')]
    [string]$Mode = 'status',

    [Parameter()]
    [int]$Port = 3000
)

$ErrorActionPreference = 'Continue'
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = Split-Path -Parent $ScriptDir

function Write-Info([string]$Message) {
    Write-Host "[INFO] $Message" -ForegroundColor Cyan
}

function Write-Ok([string]$Message) {
    Write-Host "[OK]   $Message" -ForegroundColor Green
}

function Write-Warn([string]$Message) {
    Write-Host "[WARN] $Message" -ForegroundColor Yellow
}

function Write-Err([string]$Message) {
    Write-Host "[!]    $Message" -ForegroundColor Red
}

function Test-TailscaleCli {
    $cmd = Get-Command "tailscale" -ErrorAction SilentlyContinue
    if ($cmd) {
        return $true
    }
    return $false
}

function Get-TailscaleNodeInfo {
    try {
        $raw = tailscale status --json 2>$null
        if ($raw) {
            $parsed = $raw | ConvertFrom-Json
            return $parsed.Self
        }
    } catch {
        # ignore parse errors
    }
    return $null
}

function Test-PortOpen([int]$CheckPort) {
    try {
        $client = New-Object System.Net.Sockets.TcpClient
        $asyncResult = $client.BeginConnect('127.0.0.1', $CheckPort, $null, $null)
        $wait = $asyncResult.AsyncWaitHandle.WaitOne(500, $false)
        if ($wait) {
            $client.EndConnect($asyncResult)
            $client.Close()
            return $true
        }
        $client.Close()
    } catch {
        # port not listening
    }
    return $false
}

function Show-TunnelStatus {
    Write-Host "=======================================================" -ForegroundColor DarkGray
    Write-Host "         UnoAuth Tailscale Network Status             " -ForegroundColor White
    Write-Host "=======================================================" -ForegroundColor DarkGray

    $self = Get-TailscaleNodeInfo
    if ($self) {
        $rawDns = $self.DNSName
        $dns = ""
        if ($rawDns) {
            $dns = $rawDns.TrimEnd('.')
        }
        $ips = $self.TailscaleIPs -join ', '
        $hostName = $self.HostName

        Write-Ok "Tailscale Node:    $hostName"
        Write-Ok "MagicDNS Domain:   $dns"
        Write-Ok "Tailscale IPs:     $ips"
        if ($dns) {
            Write-Ok "HTTPS Serve URL:   https://$dns"
            Write-Ok "HTTPS Funnel URL:  https://$dns"
        }
    } else {
        Write-Warn "Tailscale is not running or not authenticated."
    }

    $serverRunning = Test-PortOpen -CheckPort $Port
    if ($serverRunning) {
        Write-Ok "UnoAuth Local:     http://localhost:$Port (ACTIVE)"
    } else {
        Write-Warn "UnoAuth Local:     http://localhost:$Port (NOT RUNNING)"
    }

    Write-Host "`n--- Tailscale Serve Config ---" -ForegroundColor Gray
    tailscale serve status

    Write-Host "`n--- Tailscale Funnel Config ---" -ForegroundColor Gray
    tailscale funnel status
    Write-Host "=======================================================" -ForegroundColor DarkGray
}

function Stop-AllTunnels {
    Write-Info "Resetting Tailscale Funnel configuration..."
    tailscale funnel reset 2>$null
    Write-Info "Resetting Tailscale Serve configuration..."
    tailscale serve reset 2>$null
    Write-Ok "All Tailscale tunnels have been reset and stopped."
}

function Start-ServeTunnel {
    Write-Info "Configuring Tailscale Serve on port $Port..."
    tailscale serve --bg $Port
    if ($LASTEXITCODE -eq 0) {
        Write-Ok "Tailscale Serve configured successfully!"
        $self = Get-TailscaleNodeInfo
        if ($self) {
            $rawDns = $self.DNSName
            if ($rawDns) {
                $cleanDns = $rawDns.TrimEnd('.')
                Write-Host "`n[+] Private Tailnet URL: https://$cleanDns" -ForegroundColor Green
                Write-Host "[+] Private Dashboard:   https://$cleanDns/dashboard.html`n" -ForegroundColor Green
            }
        }
    } else {
        Write-Err "Failed to start Tailscale Serve (Exit Code: $LASTEXITCODE)."
    }
}

function Start-FunnelTunnel {
    Write-Info "Configuring Tailscale Funnel on port $Port (Public Internet)..."
    tailscale funnel --bg $Port
    if ($LASTEXITCODE -eq 0) {
        Write-Ok "Tailscale Funnel configured successfully!"
        $self = Get-TailscaleNodeInfo
        if ($self) {
            $rawDns = $self.DNSName
            if ($rawDns) {
                $cleanDns = $rawDns.TrimEnd('.')
                Write-Host "`n[+] Public Internet URL: https://$cleanDns" -ForegroundColor Green
                Write-Host "[+] Public Dashboard:    https://$cleanDns/dashboard.html" -ForegroundColor Green
                Write-Host "[+] Public API Endpoint: https://$cleanDns/api/v1/license/activate`n" -ForegroundColor Green
            }
        }
    } else {
        Write-Warn "Tailscale Funnel exited with code $LASTEXITCODE."
        Write-Warn "If Funnel is disabled in ACL, enable 'funnel' in your Tailscale Admin Console:"
        Write-Warn "https://login.tailscale.com/admin/acls"
    }
}

function Start-FullStack([string]$TunnelType) {
    $serverRunning = Test-PortOpen -CheckPort $Port
    if (-not $serverRunning) {
        Write-Info "Starting UnoAuth server in background on port $Port..."
        Start-Process -FilePath "node" -ArgumentList "server.js" -WorkingDirectory $ProjectRoot
        Start-Sleep -Seconds 2
    } else {
        Write-Ok "UnoAuth server is already running on port $Port."
    }

    if ($TunnelType -eq 'funnel') {
        Start-FunnelTunnel
    } else {
        Start-ServeTunnel
    }

    Show-TunnelStatus
}

# --- Main Entry Point ---

if (-not (Test-TailscaleCli)) {
    Write-Err "Tailscale CLI is not installed or not found in system PATH."
    Write-Err "Install Tailscale from: https://tailscale.com/download/windows"
    exit 1
}

switch ($Mode) {
    'serve' {
        Start-ServeTunnel
        Show-TunnelStatus
    }
    'funnel' {
        Start-FunnelTunnel
        Show-TunnelStatus
    }
    'status' {
        Show-TunnelStatus
    }
    'stop' {
        Stop-AllTunnels
        Show-TunnelStatus
    }
    'start-all' {
        Start-FullStack -TunnelType 'serve'
    }
}
