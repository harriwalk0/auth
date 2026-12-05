const { renderTable, formatStatus, formatDate, printResult, printSuccess } = require('../formatter.js');
const { ApiError } = require('../api-client.js');

async function webhookListCommand(client, flags) {
  const isJson = !!flags.json;
  const res = await client.get('/api/webhooks');
  const webhooks = Array.isArray(res) ? res : (res.data || []);

  printResult(webhooks, isJson, (data) => {
    console.log(`\nСписок вебхуков (${data.length}):\n`);
    const headers = [
      { key: 'id', title: 'ID ВЕБХУКА', maxWidth: 16 },
      { key: 'url', title: 'URL НАЗНАЧЕНИЯ', maxWidth: 36 },
      {
        key: 'events',
        title: 'СОБЫТИЯ',
        format: (events) => Array.isArray(events) ? events.join(', ') : String(events || ''),
        maxWidth: 24
      },
      {
        key: 'enabled',
        title: 'СТАТУС',
        format: (val) => val ? formatStatus('active') : formatStatus('disabled'),
        maxWidth: 12
      },
      { key: 'created_at', title: 'СОЗДАН', format: formatDate, maxWidth: 20 }
    ];
    return renderTable(headers, data);
  });
}

async function webhookTestCommand(client, args, flags) {
  const isJson = !!flags.json;
  const webhookId = args[0] || flags.id;

  if (!webhookId || !webhookId.trim()) {
    throw new ApiError('Укажите ID вебхука для отправки тестового события. Пример: unoauth webhook test whk_12345', 2);
  }

  const res = await client.post(`/api/webhooks/${encodeURIComponent(webhookId.trim())}/test`);
  printSuccess(`Тестовое событие вебхука успешно отправлено в очередь доставки! (ID: ${webhookId.trim()})`, isJson, {
    webhookId: webhookId.trim(),
    deliveryIds: res.delivery_ids || res.deliveryIds || []
  });
}

module.exports = {
  webhookListCommand,
  webhookTestCommand
};
