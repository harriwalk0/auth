const { renderTable, formatStatus, formatDate, printResult, printSuccess } = require('../formatter.js');
const { ApiError } = require('../api-client.js');

async function licenseListCommand(client, flags) {
  const isJson = !!flags.json;
  const query = {};
  if (flags.app || flags.app_id || flags.appId) {
    query.app_id = flags.app || flags.app_id || flags.appId;
  }

  const res = await client.get('/api/licenses', query);
  const licenses = Array.isArray(res) ? res : (res.data || []);

  printResult(licenses, isJson, (data) => {
    console.log(`\nСписок лицензий (${data.length}):\n`);
    const headers = [
      { key: 'key', title: 'ЛИЦЕНЗИОННЫЙ КЛЮЧ', maxWidth: 30 },
      { key: 'app_name', title: 'ПРИЛОЖЕНИЕ', maxWidth: 18 },
      { key: 'plan', title: 'ТАРИФ', maxWidth: 16 },
      { key: 'status', title: 'СТАТУС', format: formatStatus, maxWidth: 12 },
      { key: 'max_devices', title: 'УСТР.', align: 'right', maxWidth: 6 },
      { key: 'expires_at', title: 'ИСТЕКАЕТ', format: formatDate, maxWidth: 20 },
      { key: 'customer_name', title: 'КЛИЕНТ', maxWidth: 16 }
    ];
    return renderTable(headers, data);
  });
}

async function licenseCreateCommand(client, flags) {
  const isJson = !!flags.json;

  const payload = {
    app_id: flags.app || flags.app_id || flags.appId || undefined,
    plan: flags.plan || 'Developer Pro',
    durationDays: parseInt(flags.days || flags.duration || 30, 10),
    maxDevices: parseInt(flags.devices || flags.max_devices || 1, 10),
    customer_name: flags.customer || flags.client || 'Клиент CLI',
    notes: flags.notes || flags.note || 'Создано через UnoAuth CLI'
  };

  const created = await client.post('/api/licenses', payload);
  const lic = created.license || created;

  printSuccess(`Лицензия успешно выпущена! Ключ: ${lic.key}`, isJson, { license: lic });
}

async function licenseRevokeCommand(client, args, flags) {
  const isJson = !!flags.json;
  const target = args[0] || flags.id || flags.key;

  if (!target || !target.trim()) {
    throw new ApiError('Укажите ID или ключ лицензии для отзыва. Пример: unoauth license revoke UNO-XXXX-YYYY', 2);
  }

  const res = await client.post(`/api/licenses/${encodeURIComponent(target.trim())}/revoke`);
  const lic = res.license || res;

  printSuccess(`Лицензия ${lic.key || target.trim()} успешно отозвана.`, isJson, { license: lic });
}

async function licenseExtendCommand(client, args, flags) {
  const isJson = !!flags.json;
  const target = args[0] || flags.id || flags.key;
  const days = parseInt(flags.days || args[1] || 30, 10);

  if (!target || !target.trim()) {
    throw new ApiError('Укажите ID или ключ лицензии для продления. Пример: unoauth license extend UNO-XXXX-YYYY --days 60', 2);
  }

  const res = await client.post(`/api/licenses/${encodeURIComponent(target.trim())}/extend`, {
    days
  });
  const lic = res.license || res;

  printSuccess(`Лицензия ${lic.key || target.trim()} продлена на ${days} дней. Новый срок: ${formatDate(lic.expires_at)}`, isJson, { license: lic, addedDays: days });
}

module.exports = {
  licenseListCommand,
  licenseCreateCommand,
  licenseRevokeCommand,
  licenseExtendCommand
};
