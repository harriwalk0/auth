# UnoAuth Developer CLI — Developer guide

The official command-line utility `unoauth` is designed for automating the management of applications, licences, releases, webhooks, and security auditing on the platform **UnoAuth** without using a browser.

CLI works exclusively through the **public Developer REST API** and has no third-party npm dependencies (Zero External Dependencies).

---

## 📑 Contents

1. [Installation and launch](#installation-and-launch)
2. [Security architecture and configuration](#security-architecture-and-configuration)
3. [Environment variables](#environment-variables)
4. [Global flags](#global-flags)
5. [Exit codes](#exit-codes)
6. [Command reference](#command-reference)
   - [Authentication (`login`, `logout`)](#1-authentication)
   - [Applications (`app`)](#2-applications)
   - [Licences (`license`)](#3-licences)
   - [Releases (`release`)](#4-releases)
   - [Webhooks (`webhook`)](#5-webhooks)
   - [Audit log (`logs`)](#6-audit-log)
7. [Automation and CI examples/CD](#automation-and-cicd-examples)

---

## Installation and launch

### Global installation via npm
In the project directory, run:
```bash
npm link
# Now the command `unoauth` is available globally on the system:
unoauth --version
```

### Running directly without a global install
```bash
node ./bin/unoauth.js --help
```

---

## Security architecture and configuration

### Configuration file `~/.unoauth/config.json`
By default the CLI stores the session and settings in the user profile directory:
- **Linux / macOS**: `~/.unoauth/config.json`
- **Windows**: `C:\Users\<User>\.unoauth\config.json`
- The path can be overridden with the environment variable `UNAUTH_CONFIG`.

### Security principles:
1. **No plaintext passwords**: CLI never stores entered passwords in configuration files or logs. Only the session JWT or API key is stored.
2. **Restricted file permissions (chmod 0600)**: On POSIX-compatible systems the file is created with the permission mask `0600` (read/write allowed only to the owner of the current process), and the parent folder — with the mask `0700`.
3. **Secure interactive password entry**: When calling `unoauth login` without parameters, the password is requested in hidden terminal mode (characters masked with asterisks `*`, Backspace and clean Ctrl+C interruption are supported).
4. **Token cleanup on sign-out**: The command `unoauth logout` revokes the token on the server and erases the credentials from the local file.

---

## Environment variables

CLI supports seamless integration into headless environments (Docker, CI/CD, Kubernetes) via environment variables:

| Variable | Description | Default value |
|------------|----------|------------------------|
| `UNAUTH_API_URL` | URL-UnoAuth platform server address | `http://127.0.0.1:3000` |
| `UNAUTH_TOKEN` | Bearer JWT-authorisation token (takes priority over the config) | — |
| `UNAUTH_API_KEY` | Personal developer API key | — |
| `UNAUTH_CONFIG` | Custom path to the file `config.json` | `~/.unoauth/config.json` |

---

## Global flags

Flags can be passed to any CLI command:

- `--json` — output the result in machine-readable JSON (no ANSI colouring, ideal for parsing `jq`).
- `--api-url <url>` — set the UnoAuth API base URL for the current call.
- `--token <token>` — use a specific JWT for authorising the call.
- `--api-key <key>` — use a specific API key for authorising the call.
- `--help`, `-h` — show contextual help for commands and parameters.
- `--version`, `-v` — print the current CLI version.

---

## Exit codes

For reliable integration into Bash/PowerShell scripts, the CLI returns standardised exit codes:

| Code | Symbolic name | Description |
|:---:|-------------------|----------|
| **0** | `SUCCESS` | Command completed successfully. |
| **1** | `GENERAL_ERROR` | Server error (HTTP 500, network failure, connection refused, 400 validation). |
| **2** | `ARG_ERROR` | Invalid command-line parameters, unknown command, or missing required argument. |
| **3** | `UNAUTHORIZED` | Authentication required (HTTP 401: missing, invalid, or expired token / API-key). |
| **4** | `FORBIDDEN` | Insufficient access rights to the requested resource (HTTP 403 Forbidden). |
| **5** | `NOT_FOUND` | The requested resource (application, licence, release) was not found (HTTP 404). |

---

## Command reference

### 1. Authentication

#### `unoauth login`
Sign in to the developer account.

```bash
# Interactive sign-in (login and hidden password entry):
unoauth login

# Passing credentials via flags (convenient for CI/CD):
unoauth login --username developer@company.com --password "SecurePass123!"

# Sign-in with an existing token:
unoauth login --token "eyJhbGciOi..."

# Sign-in with a static developer API key:
unoauth login --api-key "uno_live_sec_abc123"

# Output the authentication result as JSON:
unoauth login --username dev --password pass --json
```

#### `unoauth logout`
End the session and remove tokens from the local machine.
```bash
unoauth logout
```

---

### 2. Applications

#### `unoauth app list`
View the list of registered applications.

```bash
# As a formatted ASCII table:
unoauth app list

# Filter by search string:
unoauth app list --search "Desktop"

# Output as JSON:
unoauth app list --json
```

#### `unoauth app create <name>`
Register a new protected application.

```bash
unoauth app create "CyberShield Guard" --platform "Windows / Linux" --version "v1.0.0"

# With a short description and slug:
unoauth app create "Mobile Authenticator" --platform "Android" --version "2.1.0" --desc "TOTP client"
```

#### `unoauth app delete <id>`
Delete an application by its identifier.

```bash
unoauth app delete app-a1b2c3d4
```

---

### 3. Licences

#### `unoauth license list`
List licences with client data, status, devices, and expiry dates.

```bash
# All licences:
unoauth license list

# Licences of a specific application:
unoauth license list --app app-a1b2c3d4

# Machine output for parsing:
unoauth license list --json
```

#### `unoauth license create`
Generate a new licence key.

```bash
# Basic issue for 30 days and 1 device:
unoauth license create --app app-a1b2c3d4

# Advanced parameters:
unoauth license create \
  --app app-a1b2c3d4 \
  --plan "Enterprise Tier" \
  --days 365 \
  --devices 5 \
  --customer "Acme Corp Ltd" \
  --notes "Invoice #8849"
```

#### `unoauth license revoke <id|key>`
Immediate licence revocation (by ID or key serial number).

```bash
# Revoke by key:
unoauth license revoke UNO-7905-2D22-C1F4-44F4

# Revoke by internal ID:
unoauth license revoke lic_0987654321
```

#### `unoauth license extend <id|key>`
Extend the licence validity by the specified number of days.

```bash
unoauth license extend UNO-7905-2D22-C1F4-44F4 --days 90
```

---

### 4. Releases

#### `unoauth release list`
List application versions and distributions with checksums and download statistics.

```bash
unoauth release list

# Releases of a specific application:
unoauth release list --app app-a1b2c3d4
```

#### `unoauth release create`
Create a new release (by default the status `draft`).

```bash
unoauth release create \
  --app app-a1b2c3d4 \
  --version "v2.5.0" \
  --checksum "sha256:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855" \
  --size "34.2 MB"
```

#### `unoauth release publish <id>`
Publish a prepared release (switch the status to `published`).

```bash
unoauth release publish rel_a1b2c3d4
```

---

### 5. Webhooks

#### `unoauth webhook list`
View the configured webhook endpoints and system event subscriptions.

```bash
unoauth webhook list
```

#### `unoauth webhook test <id>`
Send a test connectivity event to the specified webhook endpoint.

```bash
unoauth webhook test whk_fedcba9876
```

---

### 6. Audit log

#### `unoauth logs`
View the developer security audit log entries (sign-ins, key generation, application changes).

```bash
# The last 25 entries:
unoauth logs

# Output the last 50 entries filtered by event type:
unoauth logs --limit 50 --type "license.created"

# Get raw logs as JSON:
unoauth logs --json
```

---

## Automation and CI examples/CD

### 1. Automatic release in GitHub Actions
```yaml
name: UnoAuth Release CI

on:
  push:
    tags:
      - 'v*'

jobs:
  publish:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 22

      - name: Install UnoAuth CLI
        run: npm link

      - name: Build and Package Binaries
        run: |
          npm run build
          # Compute the artifact's SHA-256
          CHECKSUM=$(sha256sum dist/app.bin | cut -d ' ' -f 1)
          echo "CHECKSUM=sha256:$CHECKSUM" >> $GITHUB_ENV

      - name: Register & Publish UnoAuth Release
        env:
          UNAUTH_API_URL: ${{ secrets.UNAUTH_API_URL }}
          UNAUTH_API_KEY: ${{ secrets.UNAUTH_API_KEY }}
        run: |
          VERSION=${GITHUB_REF#refs/tags/}
          
          # Create a draft release and parse the ID with jq
          RELEASE_ID=$(unoauth release create \
            --app "${{ secrets.UNAUTH_APP_ID }}" \
            --version "$VERSION" \
            --checksum "$CHECKSUM" \
            --json | jq -r '.release.id')

          echo "Created Release ID: $RELEASE_ID"

          # Publish the release for users
          unoauth release publish "$RELEASE_ID"
```

### 2. Licence issuance script after payment (Bash)
```bash
#!/usr/bin/env bash
set -euo pipefail

CUSTOMER_EMAIL="$1"
PLAN_NAME="$2"

# Generate a licence and save the key
LICENSE_DATA=$(unoauth license create \
  --app "app_production" \
  --customer "$CUSTOMER_EMAIL" \
  --plan "$PLAN_NAME" \
  --days 365 \
  --json)

LICENSE_KEY=$(echo "$LICENSE_DATA" | jq -r '.license.key')
EXPIRES_AT=$(echo "$LICENSE_DATA" | jq -r '.license.expires_at')

echo "Generated Key: $LICENSE_KEY (Valid until: $EXPIRES_AT)"
```

### 3. Check the authorisation status with the exit code
```bash
#!/usr/bin/env bash
if unoauth app list >/dev/null 2>&1; then
  echo "Session active."
else
  EXIT_CODE=$?
  if [ $EXIT_CODE -eq 3 ]; then
    echo "Error: authentication required. Run 'unoauth login'."
  else
    echo "Failed to connect to the server (Exit Code: $EXIT_CODE)."
  fi
  exit $EXIT_CODE
fi
```
