'use strict';

const { ApiClient, CliError } = require('../api.js');
const { formatTable, output, success, colors } = require('../formatter.js');

async function licenseCommand(subcommand, args, flags) {
  const client = new ApiClient(flags);

  switch (subcommand) {
    case 'list':
    case 'ls': {
      const res = await client.listLicenses({
        app: flags.app || flags.a,
        limit: flags.limit || flags.l,
        page: flags.page
      });
      const licenses = Array.isArray(res) ? res : (res.data || res.licenses || []);
      const headers = [
        { label: 'KEY', key: 'key' },
        { label: 'APP', key: 'app_name' },
        { label: 'PLAN', key: 'plan' },
        { label: 'STATUS', key: 'status', color: v => v === 'active' ? colors.green : (v === 'revoked' ? colors.red : colors.yellow) },
        { label: 'EXPIRES AT', key: 'expires_at' },
        { label: 'CUSTOMER', key: 'customer_name' }
      ];
      output(licenses, flags, formatTable(licenses, headers));
      break;
    }

    case 'create':
    case 'new': {
      const appId = flags.app || flags.a || args[0];
      if (!appId) {
        throw new CliError('Application ID is required. Usage: unoauth license create --app <appId> [--plan <plan>] [--days <days>]', 3);
      }
      const plan = flags.plan || flags.p || 'Pro';
      const durationDays = flags.days || flags.d || 30;
      const maxDevices = flags.devices || flags.m || 1;
      const customerName = flags.customer || flags.c || '';

      const res = await client.createLicense({ appId, plan, durationDays, maxDevices, customerName });
      const lic = res.license || res;
      success(`License key created successfully: ${colors.bold}${lic.key}${colors.reset}`, flags);
      if (!flags.json) {
        console.log(`  ${colors.bold}Key:${colors.reset}         ${lic.key}`);
        console.log(`  ${colors.bold}Plan:${colors.reset}        ${lic.plan}`);
        console.log(`  ${colors.bold}Expires At:${colors.reset}  ${lic.expires_at || lic.expiresAt}`);
        console.log(`  ${colors.bold}Max Devices:${colors.reset} ${lic.max_devices || lic.maxDevices || 1}`);
      }
      break;
    }

    case 'revoke': {
      const key = args[0] || flags.key || flags.k;
      if (!key) {
        throw new CliError('License key is required. Usage: unoauth license revoke <key>', 3);
      }
      await client.revokeLicense(key);
      success(`License '${key}' has been revoked.`, flags);
      break;
    }

    case 'extend': {
      const key = args[0] || flags.key || flags.k;
      if (!key) {
        throw new CliError('License key is required. Usage: unoauth license extend <key> --days <number>', 3);
      }
      const days = parseInt(flags.days || flags.d || args[1], 10);
      if (isNaN(days) || days <= 0) {
        throw new CliError('Days parameter must be a positive integer. Example: --days 30', 3);
      }
      const res = await client.extendLicense(key, days);
      const lic = res.license || res;
      success(`License '${key}' extended by ${days} days. New expiration: ${lic.expires_at || lic.expiresAt}`, flags);
      break;
    }

    default:
      throw new CliError(`Unknown license subcommand '${subcommand}'. Available: list, create, revoke, extend`, 3);
  }
}

module.exports = {
  licenseCommand
};
