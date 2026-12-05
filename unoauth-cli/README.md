# UnoAuth CLI

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)
[![Node.js Version](https://img.shields.io/badge/node-%3E%3D18.0.0-brightgreen.svg)](https://nodejs.org/)

Official Command-Line Interface (CLI) for the **UnoAuth** Licensing, Identity & Release Management Platform.

- **Default Server**: `https://unoauth.su`
- **Zero Runtime Dependencies**: Uses native Node.js 18+ APIs (`fetch`, `crypto`, `readline`).
- **Cross-Platform**: Windows, macOS, Linux.

---

## Table of Contents

- [Installation](#installation)
- [How to Publish to NPM](#how-to-publish-to-npm)
- [How to Push to a Separate Git Repository](#how-to-push-to-a-separate-git-repository)
- [Authentication](#authentication)
- [Command Reference](#command-reference)
  - [Applications](#applications)
  - [Licenses](#licenses)
  - [Releases](#releases)
  - [Webhooks](#webhooks)
  - [Audit Logs](#audit-logs)
- [Global Options & Output](#global-options--output)
- [Configuration & Security](#configuration--security)
- [Environment Variables](#environment-variables)
- [Exit Codes](#exit-codes)
- [License](#license)

---

## Installation

### Via NPM (Global)
```bash
npm install -g unoauth-cli
```

### From Source (Local Development)
```bash
git clone https://github.com/UnoAuthOffisial/UnoAuthCli.git
cd UnoAuthCli
npm link
```
Now `unoauth` is available anywhere in your terminal.

---

## How to Publish to NPM

If you are publishing `unoauth-cli` to the npm registry for the first time:

1. **Verify your NPM account**:
   ```bash
   npm login
   ```
2. **Ensure tests pass**:
   ```bash
   npm test
   ```
3. **Publish package**:
   ```bash
   npm publish --access public
   ```
*(Optional)* If the package name `unoauth-cli` is already taken on npm, you can use a scoped name like `@unoauth/cli` in `package.json`.

---

## How to Push to a Separate Git Repository

To publish this folder into a dedicated GitHub repository:

```bash
cd UnoAuthCli
git init -b main
git add .
git commit -m "feat: initial UnoAuth CLI standalone release"
git remote add origin git@github.com:UnoAuthOffisial/UnoAuthCli.git
git push -u origin main
```

---

## Authentication

UnoAuth CLI supports three authentication methods:
1. **Interactive Login** (Password masked)
2. **Session / Bearer Token** (e.g. from developer dashboard)
3. **Developer API Key** (`uno_live_...`)

### Interactive Login
```bash
unoauth login
```
Prompts for username and password securely, verifies with `https://unoauth.su`, and stores the session token.

### Login via Token or API Key
```bash
# Save session token
unoauth login --token "<token>"

# Save developer API key
unoauth login --api-key "<key>"

# Non-interactive username & password
unoauth login -u developer -p "SecretPass123"
```

### View Status & Current User
```bash
unoauth whoami
# or
unoauth status
```

### Logout
```bash
unoauth logout
```
Revokes the active session on the server and removes local cached credentials.

---

## Command Reference

### Applications

Manage applications registered in your UnoAuth account.

```bash
# List all applications
unoauth app list

# Create a new application
unoauth app create "My Game Launcher" --platform "Windows" --version "1.0.0" --slug "my-launcher"

# Delete an application
unoauth app delete app_abc123
```

#### Flags for `app create`:
| Flag | Short | Description |
|------|-------|-------------|
| `--platform` | `-p` | Platform (`Web`, `Windows`, `Linux`, `Python`, `Android`, `iOS`) |
| `--version` | `-v` | Initial semantic version (e.g. `1.0.0`) |
| `--slug` | `-s` | Custom unique slug identifier |
| `--desc` | `-d` | Application description |

---

### Licenses

Generate, inspect, extend, and revoke software license keys.

```bash
# List licenses (optional filter by application)
unoauth license list --app app_abc123 --limit 50

# Create a new license key
unoauth license create --app app_abc123 --plan "Enterprise" --days 365 --devices 2 --customer "client@corp.com"

# Extend an existing license
unoauth license extend UNO-1234-5678-ABCD --days 30

# Revoke a compromised or refunded license
unoauth license revoke UNO-1234-5678-ABCD
```

#### Flags for `license create`:
| Flag | Short | Description | Default |
|------|-------|-------------|---------|
| `--app` | `-a` | Target application ID (**required**) | - |
| `--plan` | `-p` | License plan tier | `Default` |
| `--days` | `-d` | Validity duration in days | `30` |
| `--devices`| `-m` | Hardware activation limit (HWID locks) | `1` |
| `--customer`| `-c` | Customer name or email reference | `""` |

---

### Releases

Manage application binary releases and updates.

```bash
# List all releases
unoauth release list

# Create a new release with local binary (automatically computes SHA-256 and file size)
unoauth release create --app app_abc123 --version "1.2.0" --file "./dist/app.exe" --notes "Bugfixes and performance improvements"

# Create a release specifying precomputed SHA-256 checksum
unoauth release create --app app_abc123 --version "1.2.0" --checksum "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"

# Publish release to users
unoauth release publish rel_12345
```

---

### Webhooks

Monitor and test automated webhook notifications.

```bash
# List configured webhooks
unoauth webhook list

# Trigger an immediate test delivery ping
unoauth webhook test whk_12345
```

---

### Audit Logs

Inspect security, authentication, and tamper events.

```bash
# View recent 20 events
unoauth logs

# View last 50 security tamper events
unoauth logs --limit 50 --action "security.tamper_detected"
```

---

## Global Options & Output

All commands support the following global flags:

| Flag | Short | Description |
|------|-------|-------------|
| `--server <url>` | `-s` | Target UnoAuth server URL (default: `https://unoauth.su`) |
| `--token <jwt>` | `-t` | Provide session token for a single command |
| `--api-key <key>`| `-k` | Provide API key for a single command |
| `--json` | - | Output clean, parseable JSON for scripts & CI/CD |
| `--help` | `-h` | Display help screen |
| `--version` | `-v` | Display CLI version |

### JSON Output for Automation / CI/CD
```bash
# Fetch applications as JSON and pipe to jq
unoauth app list --json | jq '.[].name'

# Create a license and extract the key programmatically
KEY=$(unoauth license create --app app_abc123 --plan Pro --json | jq -r '.data.key')
echo "New key: $KEY"
```

---

## Configuration & Security

Credentials and configuration are saved in:
- **Unix / macOS**: `~/.unoauth/config.json`
- **Windows**: `C:\Users\<User>\.unoauth\config.json`

On Unix/macOS, the file is automatically written with restrictive **`0600`** permissions (read/write only by the current user).

```json
{
  "serverUrl": "https://unoauth.su",
  "token": "...",
  "apiKey": null,
  "user": {
    "id": "usr-abc",
    "username": "developer",
    "role": "developer"
  }
}
```

---

## Environment Variables

UnoAuth CLI respects standard CI/CD environment variables:

| Variable | Description |
|----------|-------------|
| `UNAUTH_SERVER_URL` | Override default server URL |
| `UNAUTH_TOKEN` | Provide bearer authentication token in CI/CD |
| `UNAUTH_API_KEY` | Provide Developer API Key in CI/CD |
| `UNAUTH_CONFIG_DIR` | Custom directory path for `config.json` |

Example in GitHub Actions:
```yaml
- name: UnoAuth Release Publish
  env:
    UNAUTH_API_KEY: ${{ secrets.UNAUTH_API_KEY }}
  run: |
    npm install -g unoauth-cli
    unoauth release create --app ${{ secrets.APP_ID }} --version "${{ github.ref_name }}" --file "./build/app.zip"
```

---

## Exit Codes

UnoAuth CLI returns predictable exit codes for robust shell scripting:

| Code | Meaning |
|:----:|---------|
| `0`  | **Success** |
| `1`  | **General Error** (network error, server 500, unhandled exception) |
| `2`  | **Authentication / Authorization Failure** (invalid credentials, 401, 403) |
| `3`  | **Invalid Input / Usage Error** (missing required arguments or flags) |

---

## License

[MIT](LICENSE) © 2026 UnoAuth
