'use strict';

const isColorSupported = process.stdout.isTTY && !process.env.NO_COLOR;

const colors = {
  reset: isColorSupported ? '\x1b[0m' : '',
  bold: isColorSupported ? '\x1b[1m' : '',
  dim: isColorSupported ? '\x1b[2m' : '',
  green: isColorSupported ? '\x1b[32m' : '',
  red: isColorSupported ? '\x1b[31m' : '',
  yellow: isColorSupported ? '\x1b[33m' : '',
  blue: isColorSupported ? '\x1b[34m' : '',
  cyan: isColorSupported ? '\x1b[36m' : '',
  gray: isColorSupported ? '\x1b[90m' : ''
};

function formatTable(rows, headers) {
  if (!rows || rows.length === 0) {
    return `${colors.gray}No records found.${colors.reset}`;
  }

  // Calculate maximum column widths
  const colWidths = headers.map(h => h.label.length);

  rows.forEach(row => {
    headers.forEach((h, i) => {
      const val = String(row[h.key] ?? '');
      if (val.length > colWidths[i]) {
        colWidths[i] = Math.min(60, val.length);
      }
    });
  });

  // Header line
  const headerLine = headers.map((h, i) => h.label.padEnd(colWidths[i])).join('   ');
  const separatorLine = colWidths.map(w => '─'.repeat(w)).join('   ');

  // Rows
  const bodyLines = rows.map(row => {
    return headers.map((h, i) => {
      let val = String(row[h.key] ?? '');
      if (val.length > 60) val = val.slice(0, 57) + '...';
      const padded = val.padEnd(colWidths[i]);
      if (h.color) {
        return `${h.color(val, row)}${padded.slice(val.length)}${colors.reset}`;
      }
      return padded;
    }).join('   ');
  });

  return [
    `${colors.bold}${headerLine}${colors.reset}`,
    `${colors.gray}${separatorLine}${colors.reset}`,
    ...bodyLines
  ].join('\n');
}

function output(data, options = {}, formattedText = null) {
  if (options.json) {
    console.log(JSON.stringify(data, null, 2));
  } else if (formattedText) {
    console.log(formattedText);
  } else if (typeof data === 'string') {
    console.log(data);
  } else {
    console.log(JSON.stringify(data, null, 2));
  }
}

function success(msg, options = {}) {
  if (options.json) {
    console.log(JSON.stringify({ success: true, message: msg }));
  } else {
    console.log(`${colors.green}✔${colors.reset} ${msg}`);
  }
}

function error(msg, details = null, options = {}) {
  if (options.json) {
    console.error(JSON.stringify({ success: false, error: msg, details }));
  } else {
    console.error(`${colors.red}✖ Error:${colors.reset} ${msg}`);
    if (details && typeof details === 'object') {
      console.error(`${colors.gray}${JSON.stringify(details, null, 2)}${colors.reset}`);
    }
  }
}

module.exports = {
  colors,
  formatTable,
  output,
  success,
  error
};
