const fs = require('fs');
const content = fs.readFileSync('server.js', 'utf8');
const lines = content.split('\n');

const webhookLines = [];
for (let i = 0; i < lines.length; i++) {
  if (lines[i].toLowerCase().includes('webhook')) {
    webhookLines.push(`${i + 1}: ${lines[i].trim()}`);
  }
}
fs.writeFileSync('scratch/webhook_lines.txt', webhookLines.slice(0, 30).join('\n'), 'utf8');
console.log('Webhook lines count:', webhookLines.length);
