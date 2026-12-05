'use strict';

const { ApiClient, CliError } = require('../api.js');
const { formatTable, output, success, colors } = require('../formatter.js');

async function webhookCommand(subcommand, args, flags) {
  const client = new ApiClient(flags);

  switch (subcommand) {
    case 'list':
    case 'ls': {
      const res = await client.listWebhooks();
      const webhooks = Array.isArray(res) ? res : (res.data || res.webhooks || []);
      const headers = [
        { label: 'ID', key: 'id' },
        { label: 'URL', key: 'url' },
        { label: 'ENABLED', key: 'enabled', color: v => v ? colors.green : colors.red },
        { label: 'EVENTS', key: 'events' },
        { label: 'SECRET HINT', key: 'secret_hint' },
        { label: 'DELIVERIES', key: 'delivery_count' }
      ];

      const mapped = webhooks.map(w => ({
        ...w,
        events: Array.isArray(w.events) ? w.events.join(', ') : w.events
      }));

      output(webhooks, flags, formatTable(mapped, headers));
      break;
    }

    case 'test': {
      const webhookId = args[0] || flags.id;
      if (!webhookId) {
        throw new CliError('Webhook ID is required. Usage: unoauth webhook test <webhookId>', 3);
      }
      const res = await client.testWebhook(webhookId);
      success(`Test webhook event dispatched! (${res.message || 'Delivery enqueued'})`, flags);
      if (res.delivery_ids && res.delivery_ids.length > 0 && !flags.json) {
        console.log(`  ${colors.bold}Delivery IDs:${colors.reset} ${res.delivery_ids.join(', ')}`);
      }
      break;
    }

    default:
      throw new CliError(`Unknown webhook subcommand '${subcommand}'. Available: list, test`, 3);
  }
}

module.exports = {
  webhookCommand
};
