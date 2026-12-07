# UnoAuth

A platform for cryptographic software protection and licence management. Includes a client portal, admin panel, a licensing server with hardware binding (HWID), and SDKs.

## Features

- **Protection and hardware binding**: HWID fingerprint generation, debugger detection, periodic licence validation (heartbeat).
- **Licence management**: key generation, extension, revocation, device binding, export, and filtering.
- **Application management**: creating and configuring protected programs, versioning, webhooks.
- **Billing and plans**: configuring plans, promo codes, discounts, and payment methods.
- **Administration**: user management, blacklists (HWID, IP, accounts), system audit, database maintenance.

## Quick start

### Requirements
- Node.js 18+ (Node.js 22+ recommended)

### Starting the server

```bash
npm start
```

The server starts at: `http://localhost:3000`

- Home page: `http://localhost:3000/`
- Control panel (Studio): `http://localhost:3000/dashboard.html`

### Configuring the port

```bash
PORT=8080 npm start
```

## Documentation

- [CLI guide](docs/CLI_GUIDE.md)
- [Deploying on Ubuntu](docs/DEPLOY_UBUNTU.md)
- [Connecting via Tailscale](docs/TAILSCALE.md)
- [UnoAuth design system](docs/DESIGN.md)

## Project structure

- `server.js` — HTTP-server and REST API.
- `db.js` — SQLite database and data models.
- `index.html`, `app.js` — home page and client scripts.
- `dashboard.html`, `dashboard.js` — UnoAuth Studio control panel.
- `styles.css` — interface styles.
- `sdk/` — client SDKs (C++, C#, Python).
- `docs/` — detailed documentation and guides.
- `scripts/` — auxiliary deployment and tunnelling scripts.
- `media/` — video materials and media assets.
- `TEST/` — integration example and test applications.
