const { renderTable, printResult, printSuccess, formatDate } = require('../formatter.js');
const { ApiError } = require('../api-client.js');

async function appListCommand(client, flags) {
  const isJson = !!flags.json;
  const query = {};
  if (flags.search || flags.q) query.search = flags.search || flags.q;

  const res = await client.get('/api/applications', query);
  const apps = Array.isArray(res) ? res : (res.data || []);

  printResult(apps, isJson, (data) => {
    console.log(`\nСписок приложений (${data.length}):\n`);
    const headers = [
      { key: 'id', title: 'ID', maxWidth: 16 },
      { key: 'name', title: 'НАЗВАНИЕ', maxWidth: 24 },
      { key: 'platform', title: 'ПЛАТФОРМА', maxWidth: 16 },
      { key: 'version', title: 'ВЕРСИЯ', maxWidth: 10 },
      { key: 'slug', title: 'SLUG', maxWidth: 18 },
      { key: 'created_at', title: 'СОЗДАНО', format: formatDate, maxWidth: 20 }
    ];
    return renderTable(headers, data);
  });
}

async function appCreateCommand(client, args, flags) {
  const isJson = !!flags.json;
  const name = args[0] || flags.name;

  if (!name || !name.trim()) {
    throw new ApiError('Укажите название приложения. Пример: unoauth app create "My Guarded App"', 2);
  }

  const payload = {
    name: name.trim(),
    platform: flags.platform || 'Cross-platform',
    version: flags.version || 'v1.0.0',
    slug: flags.slug || undefined,
    description: flags.description || flags.desc || ''
  };

  const created = await client.post('/api/applications', payload);
  const app = created.app || created;

  printSuccess(`Приложение "${app.name}" успешно создано! ID: ${app.id}`, isJson, { app });
}

async function appDeleteCommand(client, args, flags) {
  const isJson = !!flags.json;
  const appId = args[0] || flags.id;

  if (!appId || !appId.trim()) {
    throw new ApiError('Укажите ID приложения для удаления. Пример: unoauth app delete app-12345', 2);
  }

  await client.delete(`/api/applications/${encodeURIComponent(appId.trim())}`);
  printSuccess(`Приложение ${appId.trim()} успешно удалено.`, isJson, { appId: appId.trim() });
}

module.exports = {
  appListCommand,
  appCreateCommand,
  appDeleteCommand
};
