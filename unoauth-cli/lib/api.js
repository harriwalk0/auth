'use strict';

const { loadConfig } = require('./config.js');

class CliError extends Error {
  constructor(message, exitCode = 1, details = null) {
    super(message);
    this.name = 'CliError';
    this.exitCode = exitCode;
    this.details = details;
  }
}

class ApiClient {
  constructor(options = {}) {
    const config = loadConfig();
    this.serverUrl = (options.server || config.server_url).replace(/\/+$/, '');
    this.token = options.token || config.token;
    this.apiKey = options.apiKey || config.api_key;
    this.jsonOutput = !!options.json;
  }

  getAuthHeader() {
    if (this.token) {
      return `Bearer ${this.token}`;
    }
    if (this.apiKey) {
      return `Bearer ${this.apiKey}`;
    }
    return null;
  }

  async request(path, options = {}) {
    const url = `${this.serverUrl}${path}`;
    const headers = {
      'Accept': 'application/json',
      'User-Agent': 'UnoAuth-CLI/1.0.0',
      ...(options.headers || {})
    };

    const authHeader = this.getAuthHeader();
    if (authHeader && !headers['Authorization']) {
      headers['Authorization'] = authHeader;
    }

    if (options.body && typeof options.body === 'object' && !(options.body instanceof String)) {
      headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(options.body);
    }

    let response;
    try {
      response = await fetch(url, {
        method: options.method || 'GET',
        headers,
        body: options.body,
        signal: AbortSignal.timeout(options.timeout || 15000)
      });
    } catch (err) {
      if (err.name === 'TimeoutError') {
        throw new CliError(`Connection timed out after 15s when contacting ${this.serverUrl}`, 1);
      }
      throw new CliError(`Network error connecting to ${this.serverUrl}: ${err.message}`, 1);
    }

    let data;
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      try {
        data = await response.json();
      } catch (_) {
        data = { error: 'Failed to parse JSON response from server' };
      }
    } else {
      const text = await response.text();
      data = { message: text };
    }

    if (!response.ok) {
      const errorMsg = data?.error || data?.message || `HTTP ${response.status} ${response.statusText}`;
      if (response.status === 401) {
        throw new CliError(`Authentication failed: ${errorMsg}\nPlease run 'unoauth login' or specify UNAUTH_TOKEN / UNAUTH_API_KEY.`, 2, data);
      }
      if (response.status === 403) {
        throw new CliError(`Permission denied (403): ${errorMsg}`, 2, data);
      }
      throw new CliError(`Server returned error (${response.status}): ${errorMsg}`, 1, data);
    }

    return data;
  }

  // Auth
  async login(username, password) {
    return this.request('/api/auth/login', {
      method: 'POST',
      body: { username, password }
    });
  }

  async logout() {
    try {
      return await this.request('/api/auth/logout', { method: 'POST' });
    } catch (_) {
      return { success: true };
    }
  }

  async getProfile() {
    return this.request('/api/auth/me');
  }

  // Applications
  async listApps() {
    return this.request('/api/applications');
  }

  async createApp({ name, slug, platform = 'Web', version = '1.0.0', description = '' }) {
    return this.request('/api/applications', {
      method: 'POST',
      body: { name, slug, platform, version, description }
    });
  }

  async deleteApp(appId) {
    return this.request(`/api/applications/${encodeURIComponent(appId)}`, {
      method: 'DELETE'
    });
  }

  // Licenses
  async listLicenses(query = {}) {
    const params = new URLSearchParams();
    if (query.app) params.set('appId', query.app);
    if (query.limit) params.set('limit', query.limit);
    if (query.page) params.set('page', query.page);
    const qs = params.toString() ? `?${params.toString()}` : '';
    return this.request(`/api/licenses${qs}`);
  }

  async createLicense({ appId, plan = 'Default', durationDays = 30, maxDevices = 1, customerName = '' }) {
    return this.request('/api/licenses', {
      method: 'POST',
      body: {
        app_id: appId,
        plan,
        durationDays: parseInt(durationDays, 10) || 30,
        maxDevices: parseInt(maxDevices, 10) || 1,
        customer_name: customerName
      }
    });
  }

  async revokeLicense(key) {
    return this.request(`/api/licenses/${encodeURIComponent(key)}/revoke`, {
      method: 'POST'
    });
  }

  async extendLicense(key, days) {
    return this.request(`/api/licenses/${encodeURIComponent(key)}/extend`, {
      method: 'POST',
      body: { days: parseInt(days, 10) || 30 }
    });
  }

  // Releases
  async listReleases() {
    return this.request('/api/releases');
  }

  async createRelease({ appId, version, checksum = '', fileSize = '0 MB', notes = '', status = 'draft' }) {
    return this.request('/api/releases', {
      method: 'POST',
      body: { appId, version, checksum, fileSize, notes, status }
    });
  }

  async publishRelease(releaseId) {
    return this.request(`/api/releases/${encodeURIComponent(releaseId)}/publish`, {
      method: 'POST'
    });
  }

  // Webhooks
  async listWebhooks() {
    return this.request('/api/webhooks');
  }

  async testWebhook(webhookId) {
    return this.request(`/api/webhooks/${encodeURIComponent(webhookId)}/test`, {
      method: 'POST'
    });
  }

  // Logs
  async getLogs(query = {}) {
    const params = new URLSearchParams();
    if (query.limit) params.set('limit', query.limit);
    if (query.action) params.set('action', query.action);
    if (query.search) params.set('search', query.search);
    const qs = params.toString() ? `?${params.toString()}` : '';
    return this.request(`/api/audit-logs${qs}`);
  }
}

module.exports = {
  ApiClient,
  CliError
};
