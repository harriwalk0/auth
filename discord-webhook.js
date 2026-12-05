/**
 * UnoAuth Discord Webhook Notifications
 * Sends styled Discord embed alerts for security, licenses, and releases.
 */
const https = require('https');
const http = require('http');

let cachedWebhookUrl = process.env.DISCORD_WEBHOOK_URL || null;

function setDiscordWebhookUrl(url) {
  cachedWebhookUrl = url;
}

function getDiscordWebhookUrl() {
  return cachedWebhookUrl || process.env.DISCORD_WEBHOOK_URL || null;
}

/**
 * Send an embed notification to Discord
 * @param {Object} options
 * @param {string} options.title - Embed title
 * @param {string} options.description - Embed description
 * @param {number} [options.color=0x2997ff] - Hex color integer
 * @param {Array<{name: string, value: string, inline?: boolean}>} [options.fields]
 * @param {string} [options.url] - Target URL
 */
async function sendDiscordNotification({
  title,
  description,
  color = 0x2997ff, // Default UnoAuth brand blue
  fields = [],
  url = 'https://unoauth.su'
}) {
  const webhookUrl = getDiscordWebhookUrl();
  if (!webhookUrl || !webhookUrl.startsWith('http')) return false;

  const payload = JSON.stringify({
    username: 'UnoAuth Security Sentinel',
    avatar_url: 'https://unoauth.su/assets/logo.png',
    embeds: [
      {
        title: title || 'UnoAuth Event',
        description: description || '',
        url: url,
        color: color,
        fields: fields || [],
        footer: {
          text: 'UnoAuth Shield • Zero-Trust Licensing',
          icon_url: 'https://unoauth.su/assets/icon.png'
        },
        timestamp: new Date().toISOString()
      }
    ]
  });

  return new Promise((resolve) => {
    try {
      const parsed = new URL(webhookUrl);
      const isHttps = parsed.protocol === 'https:';
      const transport = isHttps ? https : http;

      const req = transport.request(
        parsed,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(payload)
          },
          timeout: 4000
        },
        (res) => {
          res.resume();
          resolve(res.statusCode >= 200 && res.statusCode < 300);
        }
      );

      req.on('error', (err) => {
        console.warn('[Discord Webhook Error]:', err.message);
        resolve(false);
      });

      req.on('timeout', () => {
        req.destroy();
        resolve(false);
      });

      req.write(payload);
      req.end();
    } catch (e) {
      console.warn('[Discord Webhook Exception]:', e.message);
      resolve(false);
    }
  });
}

module.exports = {
  sendDiscordNotification,
  setDiscordWebhookUrl,
  getDiscordWebhookUrl
};
