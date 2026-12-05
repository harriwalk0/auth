const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

function getConfigPath() {
  if (process.env.UNAUTH_CONFIG && process.env.UNAUTH_CONFIG.trim()) {
    return path.resolve(process.env.UNAUTH_CONFIG.trim());
  }
  return path.join(os.homedir(), '.unoauth', 'config.json');
}

function loadConfig() {
  const configPath = getConfigPath();
  let fileConfig = {};

  try {
    if (fs.existsSync(configPath)) {
      const raw = fs.readFileSync(configPath, 'utf8');
      fileConfig = JSON.parse(raw);
    }
  } catch (_) {
    fileConfig = {};
  }

  const apiUrl = (
    process.env.UNAUTH_API_URL ||
    fileConfig.apiUrl ||
    'http://127.0.0.1:3000'
  ).replace(/\/+$/, '');

  const token = process.env.UNAUTH_TOKEN || fileConfig.token || null;
  const apiKey = process.env.UNAUTH_API_KEY || fileConfig.apiKey || null;

  return {
    ...fileConfig,
    apiUrl,
    token,
    apiKey,
    user: fileConfig.user || null,
    configPath
  };
}

function saveConfig(updates) {
  const configPath = getConfigPath();
  const configDir = path.dirname(configPath);

  try {
    if (!fs.existsSync(configDir)) {
      fs.mkdirSync(configDir, { recursive: true, mode: 0o700 });
    }
  } catch (_) {}

  let existing = {};
  try {
    if (fs.existsSync(configPath)) {
      existing = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    }
  } catch (_) {}

  const merged = {
    ...existing,
    ...updates,
    updatedAt: new Date().toISOString()
  };

  const payload = JSON.stringify(merged, null, 2);

  // Write with restrictive 0600 permissions where possible (owner read/write only)
  try {
    fs.writeFileSync(configPath, payload, { mode: 0o600 });
    try {
      fs.chmodSync(configPath, 0o600);
    } catch (_) {}
  } catch (err) {
    fs.writeFileSync(configPath, payload);
  }

  return merged;
}

function clearAuth() {
  return saveConfig({
    token: null,
    apiKey: null,
    user: null
  });
}

function resolveAuthHeaders(config, options = {}) {
  const token = options.token || config.token;
  const apiKey = options.apiKey || config.apiKey;

  const headers = {};
  if (apiKey) {
    headers['Authorization'] = `Bearer ${apiKey}`;
    headers['X-API-Key'] = apiKey;
  } else if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  return headers;
}

module.exports = {
  getConfigPath,
  loadConfig,
  saveConfig,
  clearAuth,
  resolveAuthHeaders
};
