#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { db, sqlOps } = require('../db.js');

async function runBackup() {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupDir = path.join(__dirname, '..', 'data', 'backups');
  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
  }

  const snapshotPath = path.join(backupDir, `unoauth_snapshot_${timestamp}.db`);
  const gzPath = path.join(backupDir, `unoauth_backup_${timestamp}.db.gz`);

  console.log(`[Backup] Starting SQLite snapshot via VACUUM INTO...`);
  db.prepare('VACUUM INTO ?').run(snapshotPath);

  const rawSize = fs.statSync(snapshotPath).size;
  const rawSizeMb = (rawSize / (1024 * 1024)).toFixed(2);
  console.log(`[Backup] Snapshot created: ${snapshotPath} (${rawSizeMb} MB)`);

  console.log(`[Backup] Compressing with gzip...`);
  const rawData = fs.readFileSync(snapshotPath);
  const gzData = zlib.gzipSync(rawData, { level: 9 });
  fs.writeFileSync(gzPath, gzData);
  const gzSizeMb = (gzData.length / (1024 * 1024)).toFixed(2);
  console.log(`[Backup] Gzip archive created: ${gzPath} (${gzSizeMb} MB)`);

  // Remove uncompressed temporary snapshot to save disk space
  try {
    fs.unlinkSync(snapshotPath);
  } catch (_) {}

  // Keep last 14 backups, remove older ones
  try {
    const files = fs.readdirSync(backupDir)
      .filter(f => f.startsWith('unoauth_backup_') && f.endsWith('.db.gz'))
      .map(f => ({ name: f, time: fs.statSync(path.join(backupDir, f)).mtimeMs }))
      .sort((a, b) => b.time - a.time);

    if (files.length > 14) {
      files.slice(14).forEach(f => {
        try {
          fs.unlinkSync(path.join(backupDir, f.name));
          console.log(`[Backup] Rotated old backup: ${f.name}`);
        } catch (_) {}
      });
    }
  } catch (err) {
    console.warn(`[Backup] Rotation warning:`, err.message);
  }

  // Attempt Telegram upload if configured
  try {
    if (sqlOps && typeof sqlOps.backupDatabaseToTelegram === 'function') {
      console.log(`[Backup] Sending to Telegram channel/admins...`);
      const tgRes = await sqlOps.backupDatabaseToTelegram({
        customCaption: `📦 <b>Автоматический бэкап базы данных UnoAuth</b>\n📁 Файл: <code>${path.basename(gzPath)}</code> (${gzSizeMb} MB)`
      });
      console.log(`[Backup] Telegram delivery successful:`, tgRes.results);
    }
  } catch (tgErr) {
    console.log(`[Backup] Telegram notice (saved locally): ${tgErr.message}`);
  }

  console.log(`[Backup] Completed successfully at ${new Date().toISOString()}`);
  return { success: true, gzPath, gzSizeMb };
}

if (require.main === module) {
  runBackup()
    .then(() => process.exit(0))
    .catch(err => {
      console.error('[Backup] Failed:', err);
      process.exit(1);
    });
}

module.exports = { runBackup };
