const { renderTable, formatStatus, formatDate, printResult, printSuccess } = require('../formatter.js');
const { ApiError } = require('../api-client.js');

async function releaseListCommand(client, flags) {
  const isJson = !!flags.json;
  const res = await client.get('/api/releases');
  let releases = Array.isArray(res) ? res : (res.data || []);

  if (flags.app || flags.app_id || flags.appId) {
    const targetApp = flags.app || flags.app_id || flags.appId;
    releases = releases.filter(r => r.app_id === targetApp || r.app_name === targetApp);
  }

  printResult(releases, isJson, (data) => {
    console.log(`\nRelease list (${data.length}):\n`);
    const headers = [
      { key: 'id', title: 'ID RELEASES', maxWidth: 18 },
      { key: 'app_name', title: 'APPLICATION', maxWidth: 18 },
      { key: 'version', title: 'VERSION', maxWidth: 12 },
      { key: 'status', title: 'STATUS', format: formatStatus, maxWidth: 12 },
      { key: 'file_size', title: 'SIZE', maxWidth: 10 },
      { key: 'download_count', title: 'DOWNLOADS', align: 'right', maxWidth: 12 },
      { key: 'checksum', title: 'CHECKSUM (SHA-256)', maxWidth: 22 },
      { key: 'created_at', title: 'CREATED', format: formatDate, maxWidth: 20 }
    ];
    return renderTable(headers, data);
  });
}

async function releaseCreateCommand(client, flags) {
  const isJson = !!flags.json;
  const version = flags.version || flags.v;

  if (!version || !version.trim()) {
    throw new ApiError('The --version parameter is required to create a release. Example: unoauth release create --version v2.1.0', 2);
  }

  const payload = {
    app_id: flags.app || flags.app_id || flags.appId || undefined,
    version: version.trim(),
    checksum: flags.checksum || flags.hash || 'sha256:manual',
    file_size: flags.size || flags.file_size || '12.5 MB',
    status: flags.status || 'draft'
  };

  const res = await client.post('/api/releases', payload);
  const rel = res.release || res;

  printSuccess(`Release ${rel.version} created successfully! ID: ${rel.id} (Status: ${rel.status})`, isJson, { release: rel });
}

async function releasePublishCommand(client, args, flags) {
  const isJson = !!flags.json;
  const releaseId = args[0] || flags.id;

  if (!releaseId || !releaseId.trim()) {
    throw new ApiError('Specify the release ID to publish. Example: unoauth release publish rel_12345', 2);
  }

  const res = await client.post(`/api/releases/${encodeURIComponent(releaseId.trim())}/publish`);
  const rel = res.release || res;

  printSuccess(`Release ${rel.version || releaseId.trim()} published successfully!`, isJson, { release: rel });
}

module.exports = {
  releaseListCommand,
  releaseCreateCommand,
  releasePublishCommand
};
