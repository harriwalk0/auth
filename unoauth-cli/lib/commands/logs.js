'use strict';

const { ApiClient } = require('../api.js');
const { formatTable, output, colors } = require('../formatter.js');

async function logsCommand(args, flags) {
  const client = new ApiClient(flags);
  const limit = parseInt(flags.limit || flags.l || flags.n || 20, 10);
  const action = flags.action || flags.a || 'all';
  const search = flags.search || flags.q || '';

  const res = await client.getLogs({ limit, action, search });
  const logs = Array.isArray(res) ? res : (res.data || res.logs || []);

  const headers = [
    { label: 'TIMESTAMP', key: 'timestamp' },
    { label: 'ACTION', key: 'action', color: v => v.includes('tamper') || v.includes('revoked') ? colors.red : (v.includes('create') ? colors.green : colors.cyan) },
    { label: 'ACTOR', key: 'actor_name' },
    { label: 'ROLE', key: 'actor_role' },
    { label: 'IP', key: 'ip' },
    { label: 'DETAILS', key: 'details' }
  ];

  output(logs, flags, formatTable(logs, headers));
}

module.exports = {
  logsCommand
};
