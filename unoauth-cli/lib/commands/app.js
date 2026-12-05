'use strict';

const { ApiClient, CliError } = require('../api.js');
const { formatTable, output, success, colors } = require('../formatter.js');

async function appCommand(subcommand, args, flags) {
  const client = new ApiClient(flags);

  switch (subcommand) {
    case 'list':
    case 'ls': {
      const res = await client.listApps();
      const apps = Array.isArray(res) ? res : (res.data || res.applications || []);
      const headers = [
        { label: 'ID', key: 'id' },
        { label: 'NAME', key: 'name' },
        { label: 'SLUG', key: 'slug' },
        { label: 'PLATFORM', key: 'platform' },
        { label: 'VERSION', key: 'version' },
        { label: 'STATUS', key: 'status', color: v => v === 'active' ? colors.green : colors.yellow }
      ];
      output(apps, flags, formatTable(apps, headers));
      break;
    }

    case 'create':
    case 'new': {
      const name = args[0] || flags.name || flags.n;
      if (!name) {
        throw new CliError('Application name is required. Usage: unoauth app create <name> [--slug <slug>]', 3);
      }
      const slug = flags.slug || flags.s;
      const platform = flags.platform || flags.p || 'Web';
      const version = flags.version || flags.v || '1.0.0';
      const description = flags.desc || flags.description || flags.d || '';

      const res = await client.createApp({ name, slug, platform, version, description });
      const created = res.application || res.app || res;
      success(`Created application '${created.name}' (${created.id})`, flags);
      if (!flags.json) {
        console.log(`  ${colors.bold}Slug:${colors.reset}     ${created.slug}`);
        console.log(`  ${colors.bold}Platform:${colors.reset} ${created.platform}`);
        console.log(`  ${colors.bold}Version:${colors.reset}  ${created.version}`);
      }
      break;
    }

    case 'delete':
    case 'rm': {
      const appId = args[0] || flags.id;
      if (!appId) {
        throw new CliError('Application ID is required. Usage: unoauth app delete <appId>', 3);
      }
      await client.deleteApp(appId);
      success(`Application '${appId}' was successfully deleted.`, flags);
      break;
    }

    default:
      throw new CliError(`Unknown app subcommand '${subcommand}'. Available: list, create, delete`, 3);
  }
}

module.exports = {
  appCommand
};
