const { renderTable, formatDate, printResult } = require('../formatter.js');

async function logsCommand(client, flags) {
  const isJson = !!flags.json;
  const limit = parseInt(flags.limit || flags.n || 25, 10);
  const query = { limit };

  if (flags.type || flags.action) {
    query.type = flags.type || flags.action;
  }

  const res = await client.get('/api/audit-logs', query);
  const logs = Array.isArray(res) ? res : (res.data || []);

  printResult(logs, isJson, (data) => {
    console.log(`\nAudit event log (latest ${data.length}):\n`);
    const headers = [
      { key: 'created_at', title: 'TIME', format: formatDate, maxWidth: 20 },
      { key: 'action', title: 'ACTION', maxWidth: 26 },
      { key: 'actor_name', title: 'ACTOR', maxWidth: 16 },
      { key: 'target_id', title: 'TARGET', maxWidth: 18 },
      { key: 'ip_address', title: 'IP-ADDRESS', maxWidth: 16 },
      { key: 'details', title: 'DETAILS', maxWidth: 40 }
    ];
    return renderTable(headers, data);
  });
}

module.exports = {
  logsCommand
};
