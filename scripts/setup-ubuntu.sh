#!/usr/bin/env bash
# ==============================================================================
# UnoAuth — Automated Deployment Script for Ubuntu 22.04 LTS
# ==============================================================================

set -euo pipefail

# Text colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${BLUE}=======================================================${NC}"
echo -e "${BLUE}   UnoAuth Automated Setup for Ubuntu 22.04 LTS        ${NC}"
echo -e "${BLUE}=======================================================${NC}"

# Check root privileges
if [ "$(id -u)" -ne 0 ]; then
    echo -e "${RED}[ERROR] This script must be run as root or through sudo!${NC}"
    echo "Example: sudo bash setup-ubuntu.sh"
    exit 1
fi

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
echo -e "${YELLOW}[1/7] Project working directory: ${APP_DIR}${NC}"

# 1. Update system and install essential packages
echo -e "${YELLOW}[2/7] Updating system packages and installing base utilities...${NC}"
apt-get update -y
apt-get install -y curl wget git ufw nginx ca-certificates gnupg lsb-release

# 2. Install Node.js 22 LTS (Required for built-in node:sqlite)
echo -e "${YELLOW}[3/7] Checking and installing Node.js 22 LTS (NodeSource)...${NC}"
NEED_NODE_INSTALL=1
if command -v node >/dev/null 2>&1; then
    NODE_VER=$(node -v | sed 's/v//')
    NODE_MAJOR=$(echo "$NODE_VER" | cut -d. -f1)
    NODE_MINOR=$(echo "$NODE_VER" | cut -d. -f2)
    if [ "$NODE_MAJOR" -gt 22 ] || { [ "$NODE_MAJOR" -eq 22 ] && [ "$NODE_MINOR" -ge 5 ]; }; then
        echo -e "${GREEN}✓ A suitable Node.js version is already installed: v${NODE_VER}${NC}"
        NEED_NODE_INSTALL=0
    else
        echo -e "${YELLOW}The current Node.js version (v${NODE_VER}) is too old for node:sqlite. Upgrading to Node.js 22...${NC}"
    fi
fi

if [ "$NEED_NODE_INSTALL" -eq 1 ]; then
    mkdir -p /etc/apt/keyrings
    curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key | gpg --dearmor -o /etc/apt/keyrings/nodesource.gpg --yes
    echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_22.x nodistro main" | tee /etc/apt/sources.list.d/nodesource.list
    apt-get update -y
    apt-get install -y nodejs
fi

NODE_INSTALLED_VER=$(node -v)
echo -e "${GREEN}✓ Node.js ready: ${NODE_INSTALLED_VER}${NC}"

# 3. Prepare data directory and environment file
echo -e "${YELLOW}[4/7] Setting up the database and the environment configuration (.env)...${NC}"
mkdir -p "${APP_DIR}/data"
chmod 755 "${APP_DIR}/data"

if [ ! -f "${APP_DIR}/.env" ]; then
    if [ -f "${APP_DIR}/.env.example" ]; then
        cp "${APP_DIR}/.env.example" "${APP_DIR}/.env"
        echo -e "${GREEN}✓ .env created from .env.example. You can adjust it later.${NC}"
    else
        cat << 'EOF' > "${APP_DIR}/.env"
PORT=3000
HOST=127.0.0.1
NODE_ENV=production
EOF
        echo -e "${GREEN}✓ Base .env file created${NC}"
    fi
else
    echo -e "${GREEN}✓ .env file already exists${NC}"
fi

# 4. Configure Systemd Service
echo -e "${YELLOW}[5/7] Setting up the UnoAuth systemd service...${NC}"
NODE_BIN_PATH=$(which node)

cat << EOF > /etc/systemd/system/unoauth.service
[Unit]
Description=UnoAuth Licensing & Security Platform
After=network.target

[Service]
Type=simple
User=root
WorkingDirectory=${APP_DIR}
ExecStart=${NODE_BIN_PATH} server.js
Restart=always
RestartSec=5

# Environment
Environment=NODE_ENV=production
Environment=PORT=3000
Environment=HOST=127.0.0.1

StandardOutput=journal
StandardError=journal
SyslogIdentifier=unoauth
LimitNOFILE=65535

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable unoauth
systemctl restart unoauth
echo -e "${GREEN}✓ unoauth.service started and enabled at boot${NC}"

# 5. Configure Nginx Reverse Proxy
echo -e "${YELLOW}[6/7] Setting up the Nginx reverse proxy...${NC}"
NGINX_CONF_AVAILABLE="/etc/nginx/sites-available/unoauth.conf"
NGINX_CONF_ENABLED="/etc/nginx/sites-enabled/unoauth.conf"

if [ -f "${APP_DIR}/nginx/unoauth.conf" ]; then
    cp "${APP_DIR}/nginx/unoauth.conf" "${NGINX_CONF_AVAILABLE}"
else
    cat << 'EOF' > "${NGINX_CONF_AVAILABLE}"
server {
    listen 80;
    listen [::]:80;
    server_name _;

    client_max_body_size 30M;

    gzip on;
    gzip_vary on;
    gzip_proxied any;
    gzip_comp_level 6;
    gzip_types text/plain text/css application/json application/javascript font/woff2 image/svg+xml;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
EOF
fi

# Enable site
ln -sf "${NGINX_CONF_AVAILABLE}" "${NGINX_CONF_ENABLED}"

# Remove default site if present
if [ -f /etc/nginx/sites-enabled/default ]; then
    rm -f /etc/nginx/sites-enabled/default
fi

nginx -t
systemctl reload nginx
echo -e "${GREEN}✓ Nginx configured and reloaded${NC}"

# 6. Configure UFW Firewall
echo -e "${YELLOW}[7/7] Setting up the firewall (UFW)...${NC}"
# Allow SSH first to avoid lockout!
ufw allow 22/tcp || true
ufw allow 'Nginx Full' || true
ufw --force enable || true
echo -e "${GREEN}✓ UFW firewall configured (SSH, HTTP, HTTPS allowed)${NC}"

# Final Check
SERVER_IP=$(curl -s -4 https://ifconfig.me || hostname -I | awk '{print $1}')

echo ""
echo -e "${GREEN}=======================================================${NC}"
echo -e "${GREEN}   INSTALLATION COMPLETED SUCCESSFULLY!                ${NC}"
echo -e "${GREEN}=======================================================${NC}"
echo -e "UnoAuth is running and reachable at:"
echo -e "  🌐 Home:       ${BLUE}http://${SERVER_IP}/${NC}"
echo -e "  📊 Dashboard:  ${BLUE}http://${SERVER_IP}/dashboard.html${NC}"
echo -e "  ⚡ API Stats:  ${BLUE}http://${SERVER_IP}/api/stats${NC}"
echo ""
echo -e "Useful commands:"
echo -e "  • Service status:    ${YELLOW}systemctl status unoauth${NC}"
echo -e "  • Live logs:         ${YELLOW}journalctl -u unoauth -f${NC}"
echo -e "  • Restart:           ${YELLOW}systemctl restart unoauth${NC}"
echo -e "  • SSL setup (HTTPS): ${YELLOW}apt install -y certbot python3-certbot-nginx && certbot --nginx${NC}"
echo "======================================================="
