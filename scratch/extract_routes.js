const fs = require('fs');
const content = fs.readFileSync('server.js', 'utf8');
const lines = content.split('\n');

const routes = [];
for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  if (line.includes('pathname') && (line.includes('===') || line.includes('startsWith') || line.includes('match'))) {
    routes.push(`${i + 1}: ${line.trim()}`);
  }
}

fs.writeFileSync('scratch/routes.txt', routes.join('\n'), 'utf8');
console.log('Routes extracted, count:', routes.length);
