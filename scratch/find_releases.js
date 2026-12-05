const fs = require('fs');
const content = fs.readFileSync('server.js', 'utf8');
const lines = content.split('\n');

const relLines = [];
for (let i = 0; i < lines.length; i++) {
  if (lines[i].includes('/api/releases')) {
    relLines.push(`${i + 1}: ${lines[i].trim()}`);
  }
}
fs.writeFileSync('scratch/releases_lines.txt', relLines.join('\n'), 'utf8');
console.log('Releases lines:', relLines);
