import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createHmac } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { createApp } from '../index.mjs';
import { createWallet } from '../wallet.mjs';
import { crc16 } from '../khqr.mjs';
import { createPaywayBridge, verifyReceipt } from '../payway-bridge.mjs';
import { runRestoreDrill } from '../../scripts/restore-drill.mjs';

const secret = 'test-secret-with-at-least-thirty-two-characters';
const bridgeToken = 'test-bridge-token-123456';
const paywayLink = 'https://link.payway.com.kh/ABAPAYBF6119852';

const tlv = (tag, value) => tag + String(Buffer.byteLength(value)).padStart(2, '0') + value;
function makeKhqr(cents, ref) {
  const raw =
    tlv('00', '01') +
    tlv('01', '12') +
    tlv('30', 'abaakhppxxx@abaa') +
    tlv('53', '840') +
    tlv('54', (cents / 100).toFixed(2)) +
    tlv('58', 'KH') +
    tlv('59', 'Ke.Digital') +
    tlv('62', ref) +
    '6304';
  return raw + crc16(Buffer.from(raw));
}

function makeCompressedPdf(text) {
  const stream = deflateSync(Buffer.from(`BT /F1 12 Tf 72 720 Td (${text}) Tj ET`, 'latin1'));
  return Buffer.concat([
    Buffer.from('%PDF-1.4\n1 0 obj << /Length ' + stream.length + ' /Filter /FlateDecode >>\nstream\n', 'latin1'),
    stream,
    Buffer.from('\nendstream\nendobj\n%%EOF', 'latin1'),
  ]);
}

async function start(server) {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return { server, url: `http://127.0.0.1:${server.address().port}`, close: () => new Promise(r => server.close(r)) };
}

test('ledger and review audit triggers prevent UPDATE and DELETE', () => {
  const db = new DatabaseSync(':memory:');
  db.exec("CREATE TABLE users(id TEXT PRIMARY KEY, email TEXT); INSERT INTO users VALUES ('u1','u1@example.test');");
  const w = createWallet(db, {
    secret: '',
    bridgeUrl: '',
    bridgeToken: '',
    paywayLink,
    manualEnabled: true,
  });
  const order = w.reviewQueue();
  assert.deepEqual(order, []);
  db.exec("INSERT INTO wallets VALUES ('u1', 100); INSERT INTO wallet_ledger VALUES ('l1','u1',100,100,'topup','payment:t1',1);");
  assert.throws(() => db.exec("UPDATE wallet_ledger SET delta=999 WHERE id='l1'"), /Append-only ledger/);
  assert.throws(() => db.exec("DELETE FROM wallet_ledger WHERE id='l1'"), /Append-only ledger/);
  db.exec("INSERT INTO topup_orders(id,user_id,package_id,coins,amount_cents,status,created,channel) VALUES('o1','u1','starter',100,100,'pending',1,'payway-manual');");
  db.exec("INSERT INTO topup_review_audit VALUES('a1','o1','TXN1','approved','op','verified',1);");
  assert.throws(() => db.exec("UPDATE topup_review_audit SET action='rejected' WHERE id='a1'"), /Append-only audit/);
  assert.throws(() => db.exec("DELETE FROM topup_review_audit WHERE id='a1'"), /Append-only audit/);
  db.close();
});

test('payway-bridge PDF receipt verification, settlement webhook, and expired-QR manual fallback', async t => {
  const tmp = mkdtempSync(join(tmpdir(), 'sdab-bridge-test-'));
  let abaAction = 'request_qr';
  let abaReceiptUrl = 'https://checkout.payway.com.kh/receipt/ok.pdf';
  let receiptPdf = makeCompressedPdf('Order 179869966112540 Paid 2.50 USD');

  const bridge = await start(
    createPaywayBridge({
      dbPath: join(tmp, 'bridge.sqlite'),
      bridgeToken,
      defaultPaywayLink: paywayLink,
      defaultMerchantId: '611985',
      checkoutDriver: async (_link, cents) => ({
        createData: {
          step: 'abapay_khqr_request_qr',
          qr_string: makeKhqr(cents, '611985-40577608'),
          expire_in: Math.floor(Date.now() / 1000) + 180,
          status: { tran_id: '179869966112540' },
          client_id: '1953746-611985-40577608',
          transaction_summary: { order_details: { currency: 'USD', total: (cents / 100).toFixed(2) } },
        },
        statusReq: {
          url: 'https://link.payway.com.kh/api/pw-app/v1/payment-link/check-payment-status',
          token: 'tok',
          userAgent: 'UA',
          postData: '{}',
          cookies: '',
        },
      }),
      statusFetcher: async () => ({
        data: {
          action: abaAction,
          download_receipt: abaReceiptUrl,
          message: { tran_id: '' },
        },
      }),
      receiptFetcher: async () => receiptPdf,
    })
  );

  const dbPath = join(tmp, 'app.sqlite');
  const app = await start(
    createApp({
      dbPath,
      origin: 'https://sdabnovel.com/',
      production: true,
      trustProxy: true,
      cmsOptions: { url: '', token: '' },
      paymentOptions: {
        secret,
        bridgeUrl: `${bridge.url}/checkout`,
        bridgeToken,
        statusUrl: `${bridge.url}/status`,
        merchantId: '611985',
        paywayLink,
        qrEnabled: true,
      },
    })
  );

  t.after(async () => {
    await app.close();
    await bridge.close();
    rmSync(tmp, { recursive: true, force: true });
  });

  // Register and obtain cookie over HTTPS-emulated trusted origin
  const reg = await fetch(`${app.url}/api/auth/register`, {
    method: 'POST',
    headers: { Origin: 'https://sdabnovel.com', 'Content-Type': 'application/json', 'X-Real-IP': '198.51.100.1' },
    body: JSON.stringify({ email: 'pay@example.test', password: 'strong-password-12345' }),
  });
  assert.equal(reg.status, 201);
  const cookie = reg.headers.get('set-cookie').split(';')[0];

  // Create dynamic $2.50 QR top-up
  const createRes = await fetch(`${app.url}/api/wallet/topups`, {
    method: 'POST',
    headers: { Origin: 'https://sdabnovel.com', Cookie: cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ packageId: 'custom', amountCents: 250 }),
  });
  assert.equal(createRes.status, 201);
  const created = await createRes.json();
  assert.equal(created.amountCents, 250);
  assert.match(created.qrImage, /^data:image\/gif;base64,/);

  // Unit check receipt parser: wrong amount rejected, exact FlateDecode receipt accepted
  assert.equal(
    verifyReceipt(makeCompressedPdf('Order 179869966112540 Paid 1.00 USD'), {
      attemptId: '179869966112540',
      checkoutId: '1953746-611985-40577608',
      amountCents: 250,
    }),
    null
  );
  assert.equal(
    verifyReceipt(receiptPdf, {
      attemptId: '179869966112540',
      checkoutId: '1953746-611985-40577608',
      amountCents: 250,
    }),
    '179869966112540'
  );

  // Mismatched receipt keeps order verifying (NOT settled)
  abaAction = 'approved';
  receiptPdf = makeCompressedPdf('Order WRONG Paid 2.50 USD');
  const dbCheck = new DatabaseSync(dbPath);
  const wDirect = createWallet(dbCheck, {
    secret,
    bridgeUrl: `${bridge.url}/checkout`,
    bridgeToken,
    statusUrl: `${bridge.url}/status`,
    merchantId: '611985',
    paywayLink,
    qrEnabled: true,
    production: true,
  });
  dbCheck.exec('UPDATE topup_qr_attempts SET next_poll=0');
  await wDirect.pollPending();
  assert.equal(wDirect.snapshot(dbCheck.prepare('SELECT id FROM users').get().id).orders[0].qrStatus, 'verifying');
  assert.equal(wDirect.snapshot(dbCheck.prepare('SELECT id FROM users').get().id).balance, 0);

  // Fallback manual claim on verifying QR works and payway-review CLI approves even with PAYWAY_QR_ENABLED=true in env!
  const claimRes = await fetch(`${app.url}/api/wallet/topups/${created.orderId}/claim`, {
    method: 'POST',
    headers: { Origin: 'https://sdabnovel.com', Cookie: cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ transactionRef: 'ABA-179869966112540' }),
  });
  assert.equal(claimRes.status, 200);
  dbCheck.close();

  const cliOut = execFileSync(
    process.execPath,
    [
      fileURLToPath(new URL('../payway-review.mjs', import.meta.url)),
      'approve',
      created.orderId,
      'ABA-179869966112540',
      '250',
      'ops-staff',
      'Verified in ABA Merchant Portal',
      '--merchant-verified',
    ],
    { env: { ...process.env, DB_PATH: dbPath, PAYWAY_QR_ENABLED: 'true' }, encoding: 'utf8' }
  );
  assert.equal(JSON.parse(cliOut).balance, 250);
  wDirect.stopPolling();
});

test('proxy IP isolation, webhook HMAC flood resilience, headers, URI 400, screenshots, CMS outage decoupling', async t => {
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
      paymentOptions: { secret, bridgeUrl: 'https://bridge.example.test/checkout', bridgeToken },
    })
  );
  t.after(async () => {
    await app.close();
    await cms.close();
  });

  // Security headers, malformed URI 400, screenshots 200
  const home = await fetch(`${app.url}/`);
  assert.equal(home.status, 200);
  assert.match(home.headers.get('content-security-policy'), /default-src 'self'/);
  assert.equal(home.headers.get('permissions-policy'), 'camera=(), microphone=(), geolocation=()');
  assert.equal((await fetch(`${app.url}/%E0%A4%A`)).status, 400);
  assert.equal((await fetch(`${app.url}/assets/screenshots/home.png`)).status, 200);

  // Per-client IP rate limiting through trusted proxy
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

  // Distinct user IP is unaffected
  const regOther = await fetch(`${app.url}/api/auth/register`, {
    method: 'POST',
    headers: { Origin: 'https://sdabnovel.com', 'Content-Type': 'application/json', 'X-Real-IP': '203.0.113.11' },
    body: JSON.stringify({ email: 'clean@example.test', password: 'strong-password-12345' }),
  });
  assert.equal(regOther.status, 201);
  const cookie = regOther.headers.get('set-cookie').split(';')[0];

  // Flood 70 invalid unsigned webhook calls -> throttled 429, then valid HMAC still passes!
  for (let i = 0; i < 65; i++) {
    const bad = await fetch(`${app.url}/api/payment/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Real-IP': '203.0.113.99' },
      body: JSON.stringify({ status: 'settled' }),
    });
    assert(bad.status === 401 || bad.status === 429);
  }
  const payload = JSON.stringify({ orderId: 'nonexistent', transactionId: 't1', status: 'settled', currency: 'USD', amountCents: 100 });
  const ts = String(Math.floor(Date.now() / 1000));
  const sig = createHmac('sha256', secret).update(`${ts}.${payload}`).digest('hex');
  const validSigRes = await fetch(`${app.url}/api/payment/webhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Real-IP': '203.0.113.99', 'X-Payment-Timestamp': ts, 'X-Payment-Signature': sig },
    body: payload,
  });
  assert.equal(validSigRes.status, 409); // Reached wallet.settleVerified (Order mismatch), NOT 429!

  // CMS outage decoupling: state & local demo work while remote catalog fails 503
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
