/**
 * WAL-safe online backup tool for SdabNovel SQLite (and optional Directus Postgres dump).
 * Usage: node scripts/backup.mjs [--out-dir ./backups] [--with-postgres]
 */
import { DatabaseSync } from 'node:sqlite';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * Takes an atomic, WAL-safe snapshot of a SQLite DB using VACUUM INTO and verifies integrity.
 */
export function backupSqlite(sourcePath, destPath) {
  const src = resolve(sourcePath);
  const dst = resolve(destPath);
  if (!existsSync(src)) throw new Error(`SQLite source missing: ${src}`);
  mkdirSync(resolve(dst, '..'), { recursive: true });
  const db = new DatabaseSync(src);
  try {
    db.exec('PRAGMA busy_timeout=5000;');
    db.prepare('VACUUM INTO ?').run(dst);
  } finally {
    db.close();
  }
  const verify = new DatabaseSync(dst, { readOnly: true });
  try {
    const check = verify.prepare('PRAGMA integrity_check').get();
    if (check?.integrity_check !== 'ok') {
      throw new Error(`Backup integrity check failed: ${JSON.stringify(check)}`);
    }
    const tables = verify
      .prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
      .all()
      .map(r => r.name);
    return { path: dst, bytes: statSync(dst).size, integrity: 'ok', tables };
  } finally {
    verify.close();
  }
}

export function runBackup({
  dbPath = process.env.DB_PATH || '.data/sdabnovel.sqlite',
  outDir = './backups',
  withPostgres = false,
  composeFile = 'compose.yml',
} = {}) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const dir = resolve(outDir, stamp);
  mkdirSync(dir, { recursive: true });
  const sqliteResult = backupSqlite(dbPath, join(dir, 'sdabnovel.sqlite'));
  const manifest = { createdAt: new Date().toISOString(), sqlite: sqliteResult };

  if (withPostgres) {
    const pgSql = execFileSync(
      'docker',
      ['compose', '-f', composeFile, 'exec', '-T', 'postgres', 'pg_dump', '-U', 'directus', '--clean', '--if-exists', 'directus'],
      { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }
    );
    const pgPath = join(dir, 'directus.sql');
    writeFileSync(pgPath, pgSql, 'utf8');
    manifest.postgres = { path: pgPath, bytes: statSync(pgPath).size };
  }

  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  return manifest;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const outIdx = args.indexOf('--out-dir');
  const outDir = outIdx >= 0 && args[outIdx + 1] ? args[outIdx + 1] : './backups';
  const withPostgres = args.includes('--with-postgres');
  const composeIdx = args.indexOf('--compose');
  const composeFile = composeIdx >= 0 && args[composeIdx + 1] ? args[composeIdx + 1] : 'compose.yml';
  const manifest = runBackup({ outDir, withPostgres, composeFile });
  console.log(JSON.stringify(manifest, null, 2));
}
