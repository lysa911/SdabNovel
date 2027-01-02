/**
 * Automated WAL-safe backup & restore drill against an isolated temp environment.
 * Simulates active WAL writes, snapshots via backupSqlite, wipes/corrupts the
 * primary database, restores from the backup, and verifies account, pass & order data.
 */
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, copyFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createApp } from '../server/index.mjs';
import { backupSqlite } from './backup.mjs';

const DRILL_KEY = 'kp_live_restore_drill_placeholder_key';
const DRILL_WEBHOOK_SECRET = 'whsec_restore_drill_placeholder_secret';
// The drill's throwaway server must never inherit production Turnstile keys from
// the container environment; otherwise test registrations get 400 (missing token).
const DRILL_TURNSTILE_OPTIONS = Object.freeze({ enabled: false, siteKey: '', secretKey: '', protectPayment: false });

function drillPaymentFetch() {
  return async (url, options = {}) => {
    if (options.method === 'POST' && String(url).endsWith('/v1/payments')) {
      const body = JSON.parse(options.body || '{}');
      const now = Date.now();
      return new Response(
        JSON.stringify({
          id: 'pay_drill_1',
          object: 'payment',
          livemode: true,
          status: 'pending',
          amount: '2.00',
          currency: 'USD',
          requested_amount: '2.00',
          requested_currency: 'USD',
          settlement_amount: '2.00',
          settlement_currency: 'USD',
          conversion_rate: null,
          reference_id: body.reference_id,
          metadata: body.metadata ?? null,
          qr_string: 'QR_DRILL_PAYLOAD',
          checkout_url: 'https://pay.khqrpay.dev/checkout/chk_drill_1',
          approved_at: null,
          scanned_at: null,
          created_at: new Date(now).toISOString(),
          expires_at: new Date(now + 3 * 60 * 1000).toISOString(),
        }),
        { status: 201, headers: { 'content-type': 'application/json' } }
      );
    }
    throw new Error(`Unexpected KHQRPay request during restore drill: ${options.method || 'GET'} ${url}`);
  };
}

export async function runRestoreDrill() {
  const work = mkdtempSync(join(tmpdir(), 'sdab-restore-drill-'));
  const liveDb = join(work, 'live.sqlite');
  const backupDb = join(work, 'backup.sqlite');
  const restoredDb = join(work, 'restored.sqlite');

  let server;
  let baseUrl;
  try {
    const paymentOptions = {
      secretKey: DRILL_KEY,
      webhookSecret: DRILL_WEBHOOK_SECRET,
      fetch: drillPaymentFetch(),
    };
    server = createApp({
      dbPath: liveDb,
      origin: null,
      production: false,
      trustProxy: false,
      cmsOptions: { url: '', token: '' },
      paymentOptions,
      turnstileOptions: DRILL_TURNSTILE_OPTIONS,
    });
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    baseUrl = `http://127.0.0.1:${server.address().port}`;

    // Register user + generate WAL activity + state + subscription order while app is live
    const reg = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { Origin: baseUrl, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'drill@example.test', password: 'strong-password-12345' }),
    });
    assert.equal(reg.status, 201);
    const cookie = reg.headers.get('set-cookie').split(';')[0];

    const statePatch = await fetch(`${baseUrl}/api/state`, {
      method: 'PATCH',
      headers: { Origin: baseUrl, Cookie: cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ changes: { 'sdabnovel-name': 'Drill Reader' } }),
    });
    assert.equal(statePatch.status, 200);

    const createdRes = await fetch(`${baseUrl}/api/subscription/orders`, {
      method: 'POST',
      headers: { Origin: baseUrl, Cookie: cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ planId: 'monthly-pass' }),
    });
    assert.equal(createdRes.status, 201);
    const order = await createdRes.json();
    assert.equal(order.amountCents, 200);
    assert.equal(order.currency, 'USD');

    // Perform WAL-safe online backup while server is open & holding WAL
    const snap = backupSqlite(liveDb, backupDb);
    assert.equal(snap.integrity, 'ok');
    assert(snap.tables.includes('wallets') && snap.tables.includes('wallet_ledger'));
    assert(snap.tables.includes('khqrpay_orders') && snap.tables.includes('khqrpay_attempts'));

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
      paymentOptions,
      turnstileOptions: DRILL_TURNSTILE_OPTIONS,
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

    const sessionRes = await fetch(`${baseUrl}/api/session`, { headers: { Cookie: restoredCookie } });
    assert.equal(sessionRes.status, 200);
    const session = await sessionRes.json();
    assert.equal(session.state['sdabnovel-name'], 'Drill Reader');

    const subRes = await fetch(`${baseUrl}/api/subscription`, { headers: { Cookie: restoredCookie } });
    assert.equal(subRes.status, 200);
    const subBody = await subRes.json();
    assert.equal(subBody.subscription.status, 'none');
    assert.equal(subBody.paymentsEnabled, true);
    assert.equal(subBody.paymentMode, 'khqrpay');
    const walletRes = await fetch(`${baseUrl}/api/wallet`, { headers: { Cookie: restoredCookie } });
    assert.equal(walletRes.status, 404);
    const purchasesRes = await fetch(`${baseUrl}/api/purchases`, {
      method: 'POST',
      headers: { Origin: baseUrl, Cookie: restoredCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug: 'lantern-at-dawn', chapter: 1, expectedPrice: 10 }),
    });
    assert.equal(purchasesRes.status, 404);

    const orderRes = await fetch(`${baseUrl}/api/subscription/orders/${order.orderId}`, {
      headers: { Cookie: restoredCookie },
    });
    assert.equal(orderRes.status, 200);
    const restoredOrder = await orderRes.json();
    assert.equal(restoredOrder.orderId, order.orderId);
    assert.equal(restoredOrder.paymentId, order.paymentId);
    assert.equal(restoredOrder.status, 'pending');

    return {
      ok: true,
      backupBytes: snap.bytes,
      tableCount: snap.tables.length,
      verifiedOrderId: order.orderId,
    };
  } finally {
    if (server?.listening) await new Promise(r => server.close(r));
    rmSync(work, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await runRestoreDrill();
  console.log('RESTORE_DRILL_PASS:', JSON.stringify(result));
}
