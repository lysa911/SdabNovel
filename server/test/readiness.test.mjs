import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { createApp } from '../index.mjs';
import { createWallet } from '../wallet.mjs';
import { runRestoreDrill } from '../../scripts/restore-drill.mjs';
import {
  LIVE_KEY,
  WEBHOOK_SECRET,
  makePayment,
  makeEvent,
  signWebhook,
} from './khqrpay-test-utils.mjs';

async function start(server) {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return { server, url: `http://127.0.0.1:${server.address().port}`, close: () => new Promise(r => server.close(r)) };
}

test('ledger and review audit triggers prevent UPDATE and DELETE', () => {
  const db = new DatabaseSync(':memory:');
  db.exec("CREATE TABLE users(id TEXT PRIMARY KEY, email TEXT); CREATE TABLE sessions(token_hash TEXT PRIMARY KEY,user_id TEXT,expires INTEGER); INSERT INTO users VALUES ('u1','u1@example.test');");
  const w = createWallet(db, { secretKey: '', webhookSecret: '' });
  assert.deepEqual(w.reviewFlags(), []);
  assert.equal(w.enabled, false);
  assert.equal(w.summary().users, 1);

  // Coin ledger stays append-only; historical top-up columns are preserved without a channel column.
  db.exec("INSERT INTO wallets VALUES ('u1', 100); INSERT INTO wallet_ledger VALUES ('l1','u1',100,100,'topup','payment:t1',1);");
  assert.throws(() => db.exec("UPDATE wallet_ledger SET delta=999 WHERE id='l1'"), /Append-only ledger/);
  assert.throws(() => db.exec("DELETE FROM wallet_ledger WHERE id='l1'"), /Append-only ledger/);
  db.exec("INSERT INTO topup_orders(id,user_id,package_id,coins,amount_cents,status,created) VALUES('o1','u1','starter',100,100,'pending',1);");
  db.exec("INSERT INTO topup_review_audit VALUES('a1','o1','TXN1','approved','op','verified',1);");
  assert.throws(() => db.exec("UPDATE topup_review_audit SET action='rejected' WHERE id='a1'"), /Append-only audit/);
  assert.throws(() => db.exec("DELETE FROM topup_review_audit WHERE id='a1'"), /Append-only audit/);

  // KHQRPay order audit is append-only too.
  db.exec("INSERT INTO khqrpay_orders(id,user_id,plan_id,amount_cents,currency,status,created,updated_at) VALUES('ord1','u1','monthly-pass',200,'USD','pending',1,1);");
  db.exec("INSERT INTO khqrpay_order_audit(id,order_id,user_id,payment_id,action,actor,note,period_start,period_end,created) VALUES('ka1','ord1','u1',NULL,'order_created','system','Created',NULL,NULL,1);");
  assert.throws(() => db.exec("UPDATE khqrpay_order_audit SET note='tampered' WHERE id='ka1'"), /Append-only audit/);
  assert.throws(() => db.exec("DELETE FROM khqrpay_order_audit WHERE id='ka1'"), /Append-only audit/);
  db.close();
});

test('proxy IP isolation, webhook signature flood resilience, headers, URI 400, screenshots, CMS outage decoupling', async t => {
  let cmsUp = true;
  const cms = await start(
    createServer((req, res) => {
      if (!cmsUp) {
        res.writeHead(503);
        return res.end();
      }
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ data: [] }));
    })
  );
  const app = await start(
    createApp({
      dbPath: ':memory:',
      origin: 'https://sdabnovel.com/',
      production: true,
      trustProxy: true,
      cmsOptions: { url: cms.url, token: 'tok', ttl: 0 },
      paymentOptions: {
        secretKey: LIVE_KEY,
        webhookSecret: WEBHOOK_SECRET,
        fetch: async () => {
          throw new Error('unexpected KHQRPay API call');
        },
      },
    })
  );
  t.after(async () => {
    await app.close();
    await cms.close();
  });

  // Security headers, malformed URI 400, screenshots 200.
  const home = await fetch(`${app.url}/`);
  assert.equal(home.status, 200);
  assert.match(home.headers.get('content-security-policy'), /default-src 'self'/);
  assert.equal(home.headers.get('permissions-policy'), 'camera=(), microphone=(), geolocation=()');
  assert.equal((await fetch(`${app.url}/%E0%A4%A`)).status, 400);
  assert.equal((await fetch(`${app.url}/assets/screenshots/home.png`)).status, 200);

  // Per-client IP rate limiting through trusted proxy.
  for (let i = 0; i < 30; i++) {
    const r = await fetch(`${app.url}/api/auth/login`, {
      method: 'POST',
      headers: { Origin: 'https://sdabnovel.com', 'Content-Type': 'application/json', 'X-Real-IP': '203.0.113.10' },
      body: JSON.stringify({ email: `u${i}@example.test`, password: 'wrong-password-1234' }),
    });
    assert.equal(r.status, 401);
  }
  const blocked = await fetch(`${app.url}/api/auth/login`, {
    method: 'POST',
    headers: { Origin: 'https://sdabnovel.com', 'Content-Type': 'application/json', 'X-Real-IP': '203.0.113.10' },
    body: JSON.stringify({ email: 'other@example.test', password: 'wrong-password-1234' }),
  });
  assert.equal(blocked.status, 429);

  // Distinct user IP is unaffected.
  const regOther = await fetch(`${app.url}/api/auth/register`, {
    method: 'POST',
    headers: { Origin: 'https://sdabnovel.com', 'Content-Type': 'application/json', 'X-Real-IP': '203.0.113.11' },
    body: JSON.stringify({ email: 'clean@example.test', password: 'strong-password-12345' }),
  });
  assert.equal(regOther.status, 201);
  const cookie = regOther.headers.get('set-cookie').split(';')[0];

  // Flood 65 invalid unsigned webhook calls -> rejected 400 by signature verification, never 429;
  // a freshly signed event is still processed afterwards.
  for (let i = 0; i < 65; i++) {
    const bad = await fetch(`${app.url}/api/payment/khqrpay/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Real-IP': '203.0.113.99' },
      body: JSON.stringify({ status: 'settled' }),
    });
    assert.equal(bad.status, 400);
  }
  const probePayment = makePayment('unknown-order-probe', {
    id: 'pay_probe_flood',
    status: 'paid',
    approved_at: new Date().toISOString(),
  });
  const probeEvent = makeEvent('payment.completed', probePayment, { id: 'evt_probe_flood' });
  const signed = signWebhook(probeEvent, { t: Math.floor(Date.now() / 1000) });
  const validSigRes = await fetch(`${app.url}/api/payment/khqrpay/webhook`, {
    method: 'POST',
    headers: { ...signed.headers, 'X-Real-IP': '203.0.113.99' },
    body: signed.raw,
  });
  assert.equal(validSigRes.status, 200);
  assert.deepEqual(await validSigRes.json(), {
    ok: true,
    duplicate: false,
    outcome: 'flagged_missing_order',
  });

  // CMS outage decoupling: state & local demo work while remote catalog fails 503.
  cmsUp = false;
  assert.equal((await fetch(`${app.url}/api/catalog`)).status, 503);
  assert.equal((await fetch(`${app.url}/api/media/lantern-at-dawn/1`)).status, 200);
  const stateRes = await fetch(`${app.url}/api/state`, {
    method: 'PATCH',
    headers: { Origin: 'https://sdabnovel.com', Cookie: cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ changes: { 'sdabnovel-name': 'Test Reader' } }),
  });
  assert.equal(stateRes.status, 200);
});

test('WAL-safe backup and restore drill succeeds end-to-end', async () => {
  const res = await runRestoreDrill();
  assert.equal(res.ok, true);
  assert(res.tableCount >= 8);
});

test('restore drill stays isolated from production Turnstile environment', async () => {
  const keys = ['TURNSTILE_SITE_KEY', 'TURNSTILE_SECRET_KEY', 'TURNSTILE_PROTECT_PAYMENT', 'TURNSTILE_EXPECTED_HOSTNAME'];
  const previous = Object.fromEntries(keys.map(k => [k, process.env[k]]));
  try {
    process.env.TURNSTILE_SITE_KEY = '0x4AAAAAAAdrillonlysitekey';
    process.env.TURNSTILE_SECRET_KEY = 'drill-only-secret-key';
    process.env.TURNSTILE_PROTECT_PAYMENT = 'true';
    process.env.TURNSTILE_EXPECTED_HOSTNAME = 'sdabnovel.com';
    const res = await runRestoreDrill();
    assert.equal(res.ok, true);
    assert(res.tableCount >= 8);
  } finally {
    for (const k of keys) {
      if (previous[k] === undefined) delete process.env[k];
      else process.env[k] = previous[k];
    }
  }
});
