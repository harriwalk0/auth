const fs = require('fs');
const content = fs.readFileSync('db.js', 'utf8');
const lines = content.split('\n');

const relMethods = [];
for (let i = 0; i < lines.length; i++) {
  if (lines[i].includes('Release') || lines[i].includes('release')) {
    relMethods.push(`${i + 1}: ${lines[i].trim()}`);
  }
}
fs.writeFileSync('scratch/db_releases.txt', relMethods.slice(0, 30).join('\n'), 'utf8');
console.log('db.js release references:', relMethods.length);
