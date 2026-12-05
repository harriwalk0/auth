'use strict';

const { ApiClient } = require('../api.js');
const { clearAuth, loadConfig } = require('../config.js');
const { success, output, colors } = require('../formatter.js');

async function logoutCommand(args, flags) {
  const config = loadConfig();
  if (config.token) {
    const client = new ApiClient(flags);
    try {
      await client.logout();
    } catch (_) {}
  }

  clearAuth();
  success('Logged out successfully. Saved credentials have been cleared.', flags);
}

async function statusCommand(args, flags) {
  const config = loadConfig();
  const client = new ApiClient(flags);

  if (!config.token && !config.api_key && !flags.token && !flags['api-key']) {
    output({
      authenticated: false,
      server_url: config.server_url
    }, flags, `${colors.yellow}Status: Not authenticated.${colors.reset}\nServer: ${config.server_url}\nRun 'unoauth login' to sign in.`);
    return;
  }

  try {
    const profile = await client.getProfile();
    const u = profile.user || profile;
    output({
      authenticated: true,
      server_url: client.serverUrl,
      username: u.username,
      role: u.role,
      plan: u.plan
    }, flags, `${colors.green}✔ Authenticated${colors.reset}\nUser:   ${colors.bold}${u.username}${colors.reset}\nRole:   ${u.role || 'user'}\nPlan:   ${u.plan || 'Free'}\nServer: ${colors.cyan}${client.serverUrl}${colors.reset}`);
  } catch (err) {
    output({
      authenticated: false,
      server_url: client.serverUrl,
      error: err.message
    }, flags, `${colors.red}✖ Authentication invalid or expired.${colors.reset}\nServer: ${client.serverUrl}\nError: ${err.message}\nRun 'unoauth login' to re-authenticate.`);
  }
}

module.exports = {
  logoutCommand,
  statusCommand
};
