# Guide to migrating and deploying on Ubuntu 22.04 LTS

This guide describes every step and command for migrating and running the project **UnoAuth** on a server running the operating system **Ubuntu 22.04 LTS**.

---

## ⚡ Important technical requirement
The project uses the SQLite database built into Node.js (`node:sqlite`), which appeared in **Node.js v22.5.0+**. 
> ⚠️ **Do not install Node.js via the standard `apt install nodejs`**, since the default Ubuntu 22.04 repository contains an old Node.js version on which it `node:sqlite` will not run. You need **Node.js 22 LTS** (the commands for a correct installation are given below).

---

## Option 1: Quick automatic installation (1 command)

If you have already copied the project files to the server, run the ready-made automatic installation script, which performs every action itself (installs Node.js 22, Nginx, UFW, sets up the systemd service, and starts the project):

```bash
sudo bash scripts/setup-ubuntu.sh
```

---

## Option 2: Step-by-step manual installation

### Step 1. Connecting to the server
Open PowerShell, Git Bash, or a terminal on your computer:
```bash
ssh root@IP_YOUR_SERVER
```

---

### Step 2. Updating server packages
```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y curl wget git ufw nginx ca-certificates gnupg
```

---

### Step 3. Installing Node.js 22 LTS
Adding the official NodeSource repository and installing:
```bash
# Adding the Node.js 22.x key and repository
sudo mkdir -p /etc/apt/keyrings
curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key | sudo gpg --dearmor -o /etc/apt/keyrings/nodesource.gpg --yes
echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_22.x nodistro main" | sudo tee /etc/apt/sources.list.d/nodesource.list

# Installation
sudo apt update
sudo apt install -y nodejs

# Version check (must be v22.x or above)
node -v
```

---

### Step 4. Moving the project files to the server

#### Method A: Via Git (Recommended)
If the project is uploaded to GitHub / GitLab:
```bash
cd /var/www
git clone https://github.com/YOUR_ACCOUNT/auth-main.git
cd /var/www/auth-main
```

#### Method B: Direct copy from your computer via SCP
Run the command on **your computer** (in the Windows terminal/PowerShell), while in the project folder:
```powershell
scp -r "c:\Users\MISHA LITVIN\Desktop\auth-main" root@IP_YOUR_SERVER:/var/www/auth-main
```
*(Or use a graphical program **WinSCP** / **FileZilla**)*.

---

### Step 5. Setting up the data folder and `.env`
Go to the project directory on the server:
```bash
cd /var/www/auth-main

# Creating the database directory
mkdir -p data
chmod 755 data

# Creating the configuration file
cp .env.example .env

# Opening the file for editing (optional)
nano .env
```
In the file `.env` configure:
- `PORT=3000`
- `HOST=127.0.0.1`
- `APP_BASE_URL=https://your-domain.com` (or `http://IP_SERVER`)
- If needed, specify the Telegram Token (`UNAUTH_TELEGRAM_BOT_TOKEN`).

---

### Step 6. Setting up autostart via Systemd

Create the service file:
```bash
sudo cp scripts/unoauth.service /etc/systemd/system/unoauth.service
```
*(If your project is not located in `/var/www/auth-main`, open `nano /etc/systemd/system/unoauth.service` and specify the actual path in `WorkingDirectory`)*.

Activating and starting the service:
```bash
# Reloading the systemd configuration
sudo systemctl daemon-reload

# Enabling autostart at server boot
sudo systemctl enable unoauth

# Starting the service
sudo systemctl start unoauth

# Checking the status
sudo systemctl status unoauth
```

---

### Step 7. Setting up Nginx (Reverse Proxy)

Copy the Nginx configuration:
```bash
sudo cp nginx/unoauth.conf /etc/nginx/sites-available/unoauth.conf

# Activating the site
sudo ln -sf /etc/nginx/sites-available/unoauth.conf /etc/nginx/sites-enabled/unoauth.conf

# Removing the default Nginx page
sudo rm -f /etc/nginx/sites-enabled/default

# Checking syntax correctness
sudo nginx -t

# Applying the configuration
sudo systemctl reload nginx
```

---

### Step 8. Setting up the firewall (UFW)
```bash
# Allow SSH (mandatory first of all!)
sudo ufw allow 22/tcp

# Allow HTTP and HTTPS traffic
sudo ufw allow 'Nginx Full'

# Enable the firewall
sudo ufw --force enable

# Checking the status
sudo ufw status
```

---

### Step 9. Free SSL certificate (HTTPS via Let's Encrypt)
If you have a domain pointed at your server's IP:
```bash
# Installing Certbot
sudo apt install -y certbot python3-certbot-nginx

# Issuing and automatically binding the SSL certificate
sudo certbot --nginx -d your-domain.com -d www.your-domain.com
```
Certbot automatically configures the secure HTTPS protocol and sets up certificate auto-renewal.

---

## Option 3: Running via Docker and Docker Compose

If you prefer containerisation:

```bash
# 1. Installing Docker and Docker Compose
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh

# 2. Changing to the project directory
cd /var/www/auth-main

# 3. Starting the container in the background
sudo docker compose up -d --build

# 4. Viewing logs
sudo docker compose logs -f
```

---

## Useful server management commands

| Action | Command |
|---|---|
| **View live logs** | `sudo journalctl -u unoauth -f` |
| **Restart the server** | `sudo systemctl restart unoauth` |
| **Stop the server** | `sudo systemctl stop unoauth` |
| **Check the running status** | `sudo systemctl status unoauth` |
| **Reload Nginx** | `sudo systemctl reload nginx` |
| **Back up the database** | `cp /var/www/auth-main/data/unoauth.db /var/www/auth-main/data/backup_$(date +%F).db` |
