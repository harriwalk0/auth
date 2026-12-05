/**
 * Terminal output formatter for UnoAuth CLI
 * Supports clean JSON printing or human-readable aligned tables
 */

const colors = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
  gray: '\x1b[90m'
};

function stripAnsi(str) {
  return String(str || '').replace(/\x1b\[[0-9;]*m/g, '');
}

function pad(str, len, align = 'left') {
  const s = String(str !== undefined && str !== null ? str : '');
  const visualLen = stripAnsi(s).length;
  const diff = Math.max(0, len - visualLen);
  if (align === 'right') {
    return ' '.repeat(diff) + s;
  }
  return s + ' '.repeat(diff);
}

function renderTable(headers, rows) {
  if (!rows || rows.length === 0) {
    return `${colors.dim}(Пусто)${colors.reset}\n`;
  }

  const colWidths = headers.map(h => stripAnsi(h.title).length);

  for (const row of rows) {
    headers.forEach((h, idx) => {
      const val = row[h.key] !== undefined && row[h.key] !== null ? String(row[h.key]) : '';
      const len = stripAnsi(val).length;
      if (len > colWidths[idx]) {
        colWidths[idx] = Math.min(len, h.maxWidth || 60);
      }
    });
  }

  const headerLine = headers
    .map((h, i) => `${colors.bold}${pad(h.title, colWidths[i], h.align)}${colors.reset}`)
    .join('  ');

  const separator = colWidths.map(w => '─'.repeat(w)).join('  ');

  const rowLines = rows.map(row => {
    return headers
      .map((h, i) => {
        let val = row[h.key] !== undefined && row[h.key] !== null ? String(row[h.key]) : '';
        if (h.format) val = h.format(val, row);
        return pad(val, colWidths[i], h.align);
      })
      .join('  ');
  });

  return `${headerLine}\n${colors.dim}${separator}${colors.reset}\n${rowLines.join('\n')}\n`;
}

function formatStatus(status) {
  const s = (status || '').toLowerCase();
  if (s === 'active' || s === 'stable' || s === 'published' || s === 'completed') {
    return `${colors.green}${status}${colors.reset}`;
  }
  if (s === 'revoked' || s === 'banned' || s === 'cancelled' || s === 'expired') {
    return `${colors.red}${status}${colors.reset}`;
  }
  if (s === 'draft' || s === 'pending') {
    return `${colors.yellow}${status}${colors.reset}`;
  }
  return status;
}

function formatDate(iso) {
  if (!iso) return '-';
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    return d.toISOString().replace('T', ' ').slice(0, 19);
  } catch (_) {
    return iso;
  }
}

function printResult(data, isJson = false, humanRenderer = null) {
  if (isJson) {
    console.log(JSON.stringify(data, null, 2));
    return;
  }
  if (typeof humanRenderer === 'function') {
    console.log(humanRenderer(data));
  } else if (typeof data === 'string') {
    console.log(data);
  } else {
    console.log(JSON.stringify(data, null, 2));
  }
}

function printSuccess(message, isJson = false, extraData = {}) {
  if (isJson) {
    console.log(JSON.stringify({ success: true, message, ...extraData }, null, 2));
  } else {
    console.log(`${colors.green}✓${colors.reset} ${message}`);
  }
}

function printError(message, isJson = false, code = 'ERROR', extra = {}) {
  if (isJson) {
    console.error(JSON.stringify({ success: false, error: message, code, ...extra }, null, 2));
  } else {
    console.error(`${colors.red}✗ Ошибка:${colors.reset} ${message}`);
  }
}

module.exports = {
  colors,
  renderTable,
  formatStatus,
  formatDate,
  printResult,
  printSuccess,
  printError
};
