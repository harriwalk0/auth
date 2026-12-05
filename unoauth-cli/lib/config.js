'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const DEFAULT_SERVER_URL = 'https://unoauth.su';

function getConfigDir() {
  if (process.env.UNAUTH_CONFIG_DIR) {
    return path.resolve(process.env.UNAUTH_CONFIG_DIR);
  }
  const home = os.homedir();
  return path.join(home, '.unoauth');
}

function getConfigPath() {
  return path.join(getConfigDir(), 'config.json');
}

function loadConfig() {
  const configPath = getConfigPath();
  let fileConfig = {};
  if (fs.existsSync(configPath)) {
    try {
      const raw = fs.readFileSync(configPath, 'utf8');
      fileConfig = JSON.parse(raw);
    } catch (_) {
      fileConfig = {};
    }
  }

  // Environment variables take precedence over config file
  const serverUrl = process.env.UNAUTH_SERVER_URL || process.env.UNAUTH_URL || fileConfig.server_url || DEFAULT_SERVER_URL;
  const token = process.env.UNAUTH_TOKEN || fileConfig.token || null;
  const apiKey = process.env.UNAUTH_API_KEY || fileConfig.api_key || null;

  return {
    server_url: serverUrl.replace(/\/+$/, ''),
    token,
    api_key: apiKey,
    user: fileConfig.user || null,
    source: {
      server_url: (process.env.UNAUTH_SERVER_URL || process.env.UNAUTH_URL) ? 'env' : (fileConfig.server_url ? 'config_file' : 'default'),
      auth: (process.env.UNAUTH_TOKEN || process.env.UNAUTH_API_KEY) ? 'env' : (fileConfig.token || fileConfig.api_key ? 'config_file' : 'none')
    }
  };
}

function saveConfig(updates = {}) {
  const dir = getConfigDir();
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }

  const configPath = getConfigPath();
  let existing = {};
  if (fs.existsSync(configPath)) {
    try {
      existing = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    } catch (_) {}
  }

  const merged = { ...existing, ...updates };

  // Write file with strict 0600 permissions (read/write only by owner)
  fs.writeFileSync(configPath, JSON.stringify(merged, null, 2), { mode: 0o600 });
  return merged;
}

function clearAuth() {
  const dir = getConfigDir();
  const configPath = getConfigPath();
  if (fs.existsSync(configPath)) {
    try {
      const existing = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      delete existing.token;
      delete existing.api_key;
      delete existing.user;
      fs.writeFileSync(configPath, JSON.stringify(existing, null, 2), { mode: 0o600 });
    } catch (_) {}
  }
}

module.exports = {
  DEFAULT_SERVER_URL,
  getConfigDir,
  getConfigPath,
  loadConfig,
  saveConfig,
  clearAuth
};
