'use strict';

const fs = require('node:fs');
const crypto = require('node:crypto');
const { ApiClient, CliError } = require('../api.js');
const { formatTable, output, success, colors } = require('../formatter.js');

async function releaseCommand(subcommand, args, flags) {
  const client = new ApiClient(flags);

  switch (subcommand) {
    case 'list':
    case 'ls': {
      const res = await client.listReleases();
      const releases = Array.isArray(res) ? res : (res.data || res.releases || []);
      const headers = [
        { label: 'ID', key: 'id' },
        { label: 'APP', key: 'app_name' },
        { label: 'VERSION', key: 'version' },
        { label: 'STATUS', key: 'status', color: v => v === 'published' || v === 'stable' ? colors.green : colors.yellow },
        { label: 'CHECKSUM', key: 'checksum' },
        { label: 'SIZE', key: 'file_size' },
        { label: 'CREATED AT', key: 'created_at' }
      ];
      output(releases, flags, formatTable(releases, headers));
      break;
    }

    case 'create':
    case 'new': {
      const appId = flags.app || flags.a || args[0];
      const version = flags.version || flags.v || args[1];

      if (!appId || !version) {
        throw new CliError('appId and version are required. Usage: unoauth release create --app <appId> --version <version> [--file <path>]', 3);
      }

      let checksum = flags.checksum || '';
      let fileSize = flags.size || '0 MB';

      // If local file is passed, compute SHA-256 and size automatically
      if (flags.file || flags.f) {
        const filePath = flags.file || flags.f;
        if (fs.existsSync(filePath)) {
          const stats = fs.statSync(filePath);
          fileSize = `${(stats.size / (1024 * 1024)).toFixed(2)} MB`;
          const fileBuf = fs.readFileSync(filePath);
          checksum = crypto.createHash('sha256').update(fileBuf).digest('hex');
        }
      }

      const res = await client.createRelease({
        appId,
        version,
        checksum,
        fileSize,
        notes: flags.notes || flags.n || '',
        status: flags.status || 'draft'
      });

      const rel = res.release || res;
      success(`Release ${colors.bold}v${rel.version}${colors.reset} created (${rel.id}) [status: ${rel.status}]`, flags);
      break;
    }

    case 'publish': {
      const releaseId = args[0] || flags.id;
      if (!releaseId) {
        throw new CliError('Release ID is required. Usage: unoauth release publish <releaseId>', 3);
      }
      const res = await client.publishRelease(releaseId);
      const rel = res.release || res;
      success(`Release '${releaseId}' (v${rel.version}) has been published!`, flags);
      break;
    }

    default:
      throw new CliError(`Unknown release subcommand '${subcommand}'. Available: list, create, publish`, 3);
  }
}

module.exports = {
  releaseCommand
};
