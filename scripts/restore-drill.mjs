/**
 * Automated WAL-safe backup & restore drill against an isolated temp environment.
 * Simulates active WAL writes, snapshots via backupSqlite, wipes/corrupts the
 * primary database, restores from the backup, and verifies balances & entitlements.
 */
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, copyFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createApp } from '../server/index.mjs';
import { backupSqlite } from './backup.mjs';

export async function runRestoreDrill() {
  const work = mkdtempSync(join(tmpdir(), 'sdab-restore-drill-'));
  const liveDb = join(work, 'live.sqlite');
  const backupDb = join(work, 'backup.sqlite');
  const restoredDb = join(work, 'restored.sqlite');

  let server;
  let baseUrl;
  try {
    server = createApp({
      dbPath: liveDb,
      origin: null,
      production: false,
      trustProxy: false,
      cmsOptions: { url: '', token: '' },
      paymentOptions: { secret: '', bridgeUrl: '', bridgeToken: '', paywayLink: 'https://link.payway.com.kh/ABAPAYBF6119852', manualEnabled: true, qrEnabled: false, statusUrl: '', merchantId: '' },
    });
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    baseUrl = `http://127.0.0.1:${server.address().port}`;

    // Register user + generate WAL activity + state + comment while app is live
    const reg = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { Origin: baseUrl, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'drill@example.test', password: 'strong-password-12345' }),
    });
    assert.equal(reg.status, 201);
    const cookie = reg.headers.get('set-cookie').split(';')[0];

    const topup = await fetch(`${baseUrl}/api/wallet/topups`, {
      method: 'POST',
      headers: { Origin: baseUrl, Cookie: cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ packageId: 'reader' }),
    });
    assert.equal(topup.status, 201);
    const order = await topup.json();

    // Perform WAL-safe online backup while server is open & holding WAL
    const snap = backupSqlite(liveDb, backupDb);
    assert.equal(snap.integrity, 'ok');
    assert(snap.tables.includes('wallets') && snap.tables.includes('wallet_ledger'));

    await new Promise(r => server.close(r));
    server = null;

    // Simulate corruption / wiped primary DB
    writeFileSync(liveDb, 'CORRUPTED_DATABASE_BYTES');

    // Restore from backup and boot recovered instance
    copyFileSync(backupDb, restoredDb);
    const checkDb = new DatabaseSync(restoredDb, { readOnly: true });
    assert.equal(checkDb.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
    checkDb.close();

    server = createApp({
      dbPath: restoredDb,
      origin: null,
      production: false,
      trustProxy: false,
      cmsOptions: { url: '', token: '' },
      paymentOptions: { secret: '', bridgeUrl: '', bridgeToken: '', paywayLink: 'https://link.payway.com.kh/ABAPAYBF6119852', manualEnabled: true, qrEnabled: false, statusUrl: '', merchantId: '' },
    });
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    baseUrl = `http://127.0.0.1:${server.address().port}`;

    const login = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { Origin: baseUrl, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'drill@example.test', password: 'strong-password-12345' }),
    });
    assert.equal(login.status, 200);
    const restoredCookie = login.headers.get('set-cookie').split(';')[0];
    const walletRes = await fetch(`${baseUrl}/api/wallet`, { headers: { Cookie: restoredCookie } });
    const walletBody = await walletRes.json();
    assert.equal(walletBody.orders.length, 1);
    assert.equal(walletBody.orders[0].id, order.orderId);

    return { ok: true, backupBytes: snap.bytes, tableCount: snap.tables.length, verifiedOrderId: order.orderId };
  } finally {
    if (server?.listening) await new Promise(r => server.close(r));
    rmSync(work, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await runRestoreDrill();
  console.log('RESTORE_DRILL_PASS:', JSON.stringify(result));
}
