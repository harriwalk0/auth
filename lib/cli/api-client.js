const http = require('node:http');
const https = require('node:https');
const { URL } = require('node:url');
const { resolveAuthHeaders } = require('./config.js');

class ApiError extends Error {
  constructor(message, statusCode = 1, responseBody = null, explicitExitCode = null) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.responseBody = responseBody;

    if (explicitExitCode !== null) {
      this.exitCode = explicitExitCode;
    } else if (statusCode === 2 || statusCode === 3 || statusCode === 4 || statusCode === 5) {
      this.exitCode = statusCode;
    } else if (statusCode === 401) {
      this.exitCode = 3;
    } else if (statusCode === 403) {
      this.exitCode = 4;
    } else if (statusCode === 404) {
      this.exitCode = 5;
    } else {
      this.exitCode = 1;
    }
  }
}

class ApiClient {
  constructor(config, options = {}) {
    this.config = config;
    this.apiUrl = (options.apiUrl || config.apiUrl || 'http://127.0.0.1:3000').replace(/\/+$/, '');
    this.options = options;
  }

  request({ method = 'GET', path: reqPath, query = {}, body = null, headers = {} }) {
    return new Promise((resolve, reject) => {
      let fullUrl;
      try {
        fullUrl = new URL(reqPath, this.apiUrl);
      } catch (err) {
        return reject(new ApiError(`Недопустимый URL API: ${this.apiUrl}${reqPath}`, 2));
      }

      if (query && typeof query === 'object') {
        for (const [k, v] of Object.entries(query)) {
          if (v !== undefined && v !== null && v !== '') {
            fullUrl.searchParams.set(k, String(v));
          }
        }
      }

      const isHttps = fullUrl.protocol === 'https:';
      const transport = isHttps ? https : http;

      const authHeaders = resolveAuthHeaders(this.config, this.options);
      const reqHeaders = {
        'Accept': 'application/json',
        'User-Agent': 'UnoAuth-CLI/2.4.0',
        'X-Client-Type': 'cli',
        ...authHeaders,
        ...headers
      };

      let payload = null;
      if (body !== null && body !== undefined) {
        payload = typeof body === 'string' ? body : JSON.stringify(body);
        reqHeaders['Content-Type'] = 'application/json';
        reqHeaders['Content-Length'] = Buffer.byteLength(payload);
      }

      const reqOptions = {
        protocol: fullUrl.protocol,
        hostname: fullUrl.hostname,
        port: fullUrl.port || (isHttps ? 443 : 80),
        path: fullUrl.pathname + fullUrl.search,
        method: method.toUpperCase(),
        headers: reqHeaders,
        timeout: 15000
      };

      const req = transport.request(reqOptions, (res) => {
        let rawData = '';
        res.on('data', chunk => { rawData += chunk; });
        res.on('end', () => {
          let parsed;
          try {
            parsed = JSON.parse(rawData);
          } catch (_) {
            parsed = rawData;
          }

          if (res.statusCode >= 200 && res.statusCode < 300) {
            return resolve(parsed);
          }

          let errMsg = `Ошибка сервера (HTTP ${res.statusCode})`;
          if (parsed && typeof parsed === 'object') {
            errMsg = parsed.error || parsed.message || errMsg;
          } else if (typeof parsed === 'string' && parsed.trim()) {
            errMsg = parsed.trim();
          }

          const apiErr = new ApiError(errMsg, res.statusCode, parsed);
          reject(apiErr);
        });
      });

      req.on('timeout', () => {
        req.destroy();
        reject(new ApiError(`Превышено время ожидания ответа от сервера (${this.apiUrl})`, 1));
      });

      req.on('error', (err) => {
        if (err.code === 'ECONNREFUSED') {
          return reject(new ApiError(`Не удалось подключиться к серверу UnoAuth по адресу ${this.apiUrl}. Убедитесь, что сервер запущен.`, 1));
        }
        reject(new ApiError(`Сетевая ошибка: ${err.message}`, 1));
      });

      if (payload) {
        req.write(payload);
      }
      req.end();
    });
  }

  get(path, query = {}) {
    return this.request({ method: 'GET', path, query });
  }

  post(path, body = null, query = {}) {
    return this.request({ method: 'POST', path, query, body });
  }

  delete(path, query = {}) {
    return this.request({ method: 'DELETE', path, query });
  }
}

module.exports = {
  ApiClient,
  ApiError
};
