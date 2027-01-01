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
import { createApp } from '../index.mjs';
import { createWallet, addUtcCalendarMonth } from '../wallet.mjs';
import { crc16 } from '../khqr.mjs';

async function start(server) {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return { server, url: 'http://127.0.0.1:' + server.address().port, close: () => new Promise(r => server.close(r)) };
}

function client(url) {
  let cookie = '';
  return async (path, { method = 'GET', data, headers = {} } = {}) => {
    const r = await fetch(url + path, {
      method,
      headers: {
        Origin: url,
        ...(cookie ? { Cookie: cookie } : {}),
        ...(data !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      body: data === undefined ? undefined : JSON.stringify(data),
    });
    if (r.headers.has('set-cookie')) cookie = r.headers.get('set-cookie').split(';')[0];
    const json = r.headers.get('content-type')?.includes('application/json');
    const body = method === 'HEAD' ? null : json ? await r.json() : Buffer.from(await r.arrayBuffer());
    return { status: r.status, body, headers: r.headers };
  };
}

const tlv = (tag, value) => tag + String(Buffer.byteLength(value)).padStart(2, '0') + value;
function makeKhqr(cents, ref) {
  const raw =
    tlv('00', '01') +
    tlv('01', '12') +
    tlv('30', 'abaakhppxxx@abaa') +
    tlv('53', '840') +
    tlv('54', (cents / 100).toFixed(2)) +
    tlv('58', 'KH') +
    tlv('59', 'SdabNovel') +
    tlv('62', ref) +
    '6304';
  return raw + crc16(Buffer.from(raw));
}

const secret = 'test-secret-with-at-least-thirty-two-characters';
const payToken = 'test-bridge-token-sub';
const paywayLink = 'https://link.payway.com.kh/ABAPAYTESTONLY';
const uid = '11111111-1111-4111-8111-111111111111';
const cover = '22222222-2222-4222-8222-222222222222';
const chapter = (number, price = 60) => ({
  id: number,
  novel: 1,
  number,
  title: 'Chapter ' + number,
  duration: 20,
  price,
  audio: uid,
  has_text: true,
  status: 'published',
});
const novel = {
  id: 1,
  slug: 'premium-novel',
  title: 'Premium Novel',
  author: 'Original Author',
  description: 'A licensed novel.',
  tags: ['Drama'],
  color: '#685443',
  book_price: 100,
  cover,
  status: 'published',
};

test('UTC calendar month math clamps month-end including leap years', () => {
  // Non-leap year: Jan 31, 2025 -> Feb 28, 2025
  assert.equal(
    new Date(addUtcCalendarMonth(Date.UTC(2025, 0, 31, 14, 22, 10, 500))).toISOString(),
    '2025-02-28T14:22:10.500Z'
  );
  // Leap year: Jan 31, 2024 -> Feb 29, 2024
  assert.equal(
    new Date(addUtcCalendarMonth(Date.UTC(2024, 0, 31, 23, 59, 59, 999))).toISOString(),
    '2024-02-29T23:59:59.999Z'
  );
  // Mar 31 -> Apr 30; Dec 15 -> Jan 15 next year
  assert.equal(
    new Date(addUtcCalendarMonth(Date.UTC(2025, 2, 31, 0, 0, 0))).toISOString(),
    '2025-04-30T00:00:00.000Z'
  );
  assert.equal(
    new Date(addUtcCalendarMonth(Date.UTC(2025, 11, 15, 8, 30, 0))).toISOString(),
    '2026-01-15T08:30:00.000Z'
  );
});

test('sandbox mode is refused in production and disabled mode returns 503 for subscription orders', async t => {
  assert.throws(
    () =>
      createApp({
        dbPath: ':memory:',
        origin: 'https://sdabnovel.com',
        production: true,
        paymentOptions: { sandboxEnabled: true },
      }),
    /Sandbox payment mode cannot be enabled in production/
  );

  const app = await start(
    createApp({
      dbPath: ':memory:',
      cmsOptions: { url: '', token: '' },
      paymentOptions: { secret: '', bridgeUrl: '', bridgeToken: '' },
    })
  );
  t.after(() => app.close());

  const c = client(app.url);
  await c('/api/auth/register', { method: 'POST', data: { email: 'disabled@example.test', password: 'strong-password-12345' } });
  const sub = await c('/api/subscription');
  assert.equal(sub.status, 200);
  assert.equal(sub.body.paymentsEnabled, false);
  assert.equal(sub.body.paymentMode, 'disabled');
  assert.equal(sub.body.subscriptionPlan.id, 'monthly-pass');
  assert.equal(sub.body.subscriptionPlan.amountCents, 200);
  assert.equal(sub.body.subscriptionPlan.currency, 'USD');
  assert.equal(sub.body.subscriptionPlan.manualRenewal, true);
  assert.equal(sub.body.subscription.status, 'none');
  assert.equal(sub.body.eligibleBooks.length, 1);
  assert.equal(sub.body.eligibleBooks[0].slug, 'lantern-at-dawn');

  assert.equal((await c('/api/subscription/orders', { method: 'POST', data: {} })).status, 503);
  assert.equal((await c('/api/subscription/orders/00000000-0000-4000-8000-000000000000/sandbox-settle', { method: 'POST', data: {} })).status, 404);
});

test('sandbox checkout, $2 server-enforced price, audio/Range/transcript gating, early renewal, expiry, and coin preservation', async t => {
  const bytes = Buffer.from('0123456789ABCDEF');
  const cms = await start(
    createServer((req, res) => {
      const u = new URL(req.url, 'http://localhost');
      if (u.pathname === '/assets/' + uid) {
        const range = req.headers.range;
        if (range === 'bytes=2-6') {
          res.writeHead(206, { 'Content-Type': 'audio/mpeg', 'Content-Length': 5, 'Content-Range': 'bytes 2-6/16' });
          return res.end(req.method === 'HEAD' ? undefined : bytes.subarray(2, 7));
        }
        res.writeHead(200, { 'Content-Type': 'audio/mpeg', 'Content-Length': bytes.length });
        return res.end(req.method === 'HEAD' ? undefined : bytes);
      }
      if (u.pathname === '/assets/' + cover) {
        res.writeHead(200, { 'Content-Type': 'image/png' });
        return res.end('cover');
      }
      res.setHeader('Content-Type', 'application/json');
      const rows =
        u.pathname === '/items/sdab_novels'
          ? [novel]
          : u.pathname === '/items/sdab_chapters'
          ? [chapter(1, 0), chapter(2, 60), chapter(3, 80)]
          : u.pathname.startsWith('/items/sdab_chapters/')
          ? { status: 'published', transcript: 'Subscribed chapter transcript' }
          : null;
      res.end(JSON.stringify({ data: rows }));
    })
  );

  let fakeNow = Date.UTC(2025, 0, 31, 10, 0, 0); // Jan 31, 2025
  const tmp = mkdtempSync(join(tmpdir(), 'sdab-sub-sandbox-'));
  const dbPath = join(tmp, 'app.sqlite');
  const app = await start(
    createApp({
      dbPath,
      cmsOptions: { url: cms.url, token: 'cms-token', ttl: 0 },
      paymentOptions: { sandboxEnabled: true, now: () => fakeNow },
    })
  );
  t.after(async () => {
    await app.close();
    await cms.close();
    rmSync(tmp, { recursive: true, force: true });
  });

  const a = client(app.url);
  const b = client(app.url);
  const guest = client(app.url);
  await a('/api/auth/register', { method: 'POST', data: { email: 'sub-a@example.test', password: 'strong-password-12345' } });
  await b('/api/auth/register', { method: 'POST', data: { email: 'sub-b@example.test', password: 'strong-password-12345' } });

  // Give user A permanent coins and permanent purchase of chapter 2 BEFORE subscription
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
  const userAId = db.prepare("SELECT id FROM users WHERE email='sub-a@example.test'").get().id;
  db.prepare('INSERT INTO wallets(user_id,balance) VALUES(?,500)').run(userAId);
  db.prepare("INSERT INTO wallet_ledger VALUES('l-seed',?,500,500,'topup','payment:seed-1',?)").run(userAId, fakeNow);
  db.close();

  const buyCh2 = await a('/api/purchases', { method: 'POST', data: { slug: 'premium-novel', chapter: 2, expectedPrice: 60 } });
  assert.equal(buyCh2.status, 200);
  assert.equal(buyCh2.body.balance, 440);

  // Check wallet & subscription snapshot before subscribing
  const walletBefore = (await a('/api/wallet')).body;
  assert.equal(walletBefore.paymentMode, 'sandbox');
  assert.equal(walletBefore.balance, 440);
  assert.equal(walletBefore.orders.length, 0);
  assert.equal(walletBefore.subscription.status, 'none');
  assert.equal(walletBefore.subscriptionPlan.amountCents, 200);
  assert.equal(walletBefore.subscriptionPlan.eligibilitySummary.playableBookCount, 2);
  assert.equal(walletBefore.subscriptionPlan.eligibilitySummary.paidChapterCount, 2);
  assert.equal(walletBefore.subscriptionPlan.eligibleBooks.length, 2);
  const premiumEligible = walletBefore.subscriptionPlan.eligibleBooks.find(b => b.slug === 'premium-novel');
  assert.equal(premiumEligible.includedInPass, true);
  assert.equal(premiumEligible.bookPrice, 100);
  assert.equal(premiumEligible.minPaidChapterPrice, 60);
  assert.equal(premiumEligible.maxPaidChapterPrice, 80);
  assert.equal(walletBefore.subscriptionPlan.pricingPolicy.coinRate, '100 coins = $1.00 USD');
  assert.equal(walletBefore.subscriptionPlan.pricingPolicy.passCoverage, 'all-playable-books');
  assert.equal(walletBefore.subscriptionPlan.refundPolicy.revokesActivePass, true);
  assert.equal(walletBefore.subscriptionPlan.refundPolicy.preservesCoinBalancesAndPermanentPurchases, true);

  // Chapter 3 is locked before pass
  assert.equal((await a('/api/media/premium-novel/3')).status, 402);
  assert.equal((await a('/api/media/premium-novel/3', { headers: { Range: 'bytes=2-6' } })).status, 402);
  assert.equal((await a('/api/text/premium-novel/3')).status, 402);
  assert.equal((await guest('/api/media/premium-novel/1')).status, 200); // Free chapter remains free

  // Reject unknown planId; enforce server price ($2.00 / 200 cents USD) against tampered body
  assert.equal((await a('/api/subscription/orders', { method: 'POST', data: { planId: 'yearly-hack' } })).status, 400);
  const created = await a('/api/subscription/orders', {
    method: 'POST',
    data: { planId: 'monthly-pass', amountCents: 1, currency: 'KHR' },
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.amountCents, 200);
  assert.equal(created.body.currency, 'USD');
  assert.equal(created.body.merchantName, 'SdabNovel');
  assert.equal(created.body.channel, 'sandbox');
  assert.equal(created.body.qrStatus, 'pending');
  assert.match(created.body.qrImage, /^data:image\/gif;base64,/);

  // Another user cannot sandbox-settle A's order
  assert.equal((await b(`/api/subscription/orders/${created.body.orderId}/sandbox-settle`, { method: 'POST', data: {} })).status, 404);

  // Settle in sandbox on Jan 31, 2025 -> expires Feb 28, 2025 UTC
  const settled = await a(`/api/subscription/orders/${created.body.orderId}/sandbox-settle`, { method: 'POST', data: {} });
  assert.equal(settled.status, 200);
  assert.equal(settled.body.duplicate, false);
  assert.equal(settled.body.subscription.active, true);
  assert.equal(settled.body.subscription.status, 'active');
  assert.equal(new Date(settled.body.subscription.expiresAt).toISOString(), '2025-02-28T10:00:00.000Z');

  // Re-settling the same order is idempotent and does NOT stack another month
  const dupSettle = await a(`/api/subscription/orders/${created.body.orderId}/sandbox-settle`, { method: 'POST', data: {} });
  assert.equal(dupSettle.status, 200);
  assert.equal(dupSettle.body.duplicate, true);
  assert.equal(new Date(dupSettle.body.subscription.expiresAt).toISOString(), '2025-02-28T10:00:00.000Z');

  // Paid chapter 3 now unlocked via pass for media, Range, transcript, listens, and access endpoint
  const accessActive = (await a('/api/books/premium-novel/access')).body;
  assert.equal(accessActive.passActive, true);
  assert.equal(accessActive.passEligible, true);
  assert.equal(accessActive.passExpiresAt, settled.body.subscription.expiresAt);
  assert.equal(accessActive.bookPrice, 100);
  assert.deepEqual(
    accessActive.chapters.map(c => ({ no: c.no, unlocked: c.unlocked, viaPass: c.viaPass })),
    [
      { no: 1, unlocked: true, viaPass: false },
      { no: 2, unlocked: true, viaPass: false }, // permanently owned
      { no: 3, unlocked: true, viaPass: true },
    ]
  );
  assert.equal((await a('/api/media/premium-novel/3')).status, 200);
  const rangeRes = await a('/api/media/premium-novel/3', { headers: { Range: 'bytes=2-6' } });
  assert.equal(rangeRes.status, 206);
  assert.equal(rangeRes.body.toString(), '23456');
  assert.equal((await a('/api/text/premium-novel/3')).body.text, 'Subscribed chapter transcript');
  assert.equal((await a('/api/books/premium-novel/listens', { method: 'POST', data: { chapter: 3 } })).status, 200);
  // User B still blocked from chapter 3
  assert.equal((await b('/api/media/premium-novel/3')).status, 402);

  // Coin wallet & topup tables remain strictly separate and untouched
  const walletAfter = (await a('/api/wallet')).body;
  assert.equal(walletAfter.balance, 440);
  assert.equal(walletAfter.orders.length, 0);
  assert.equal(walletAfter.transactions.length, 2); // seed topup + ch2 purchase only

  // Early renewal on Feb 10, 2025 stacks from currentExpiresAt (Feb 28 -> Mar 28)
  fakeNow = Date.UTC(2025, 1, 10, 8, 0, 0);
  const renewEarly = await a('/api/subscription/orders', { method: 'POST', data: {} });
  const renewSettled = await a(`/api/subscription/orders/${renewEarly.body.orderId}/sandbox-settle`, { method: 'POST', data: {} });
  assert.equal(renewSettled.status, 200);
  assert.equal(new Date(renewSettled.body.subscription.expiresAt).toISOString(), '2025-03-28T10:00:00.000Z');

  // Advance clock past expiry (Mar 28, 2025 10:00:01Z) -> pass expires & paid ch3 locks, ch2 permanent purchase stays unlocked!
  fakeNow = Date.UTC(2025, 2, 28, 10, 0, 1);
  const subExpired = (await a('/api/subscription')).body;
  assert.equal(subExpired.subscription.active, false);
  assert.equal(subExpired.subscription.status, 'expired');
  assert.equal((await a('/api/media/premium-novel/3')).status, 402);
  assert.equal((await a('/api/media/premium-novel/3', { headers: { Range: 'bytes=2-6' } })).status, 402);
  assert.equal((await a('/api/text/premium-novel/3')).status, 402);
  assert.equal((await a('/api/media/premium-novel/2')).status, 200);
  assert.equal((await a('/api/wallet')).body.balance, 440);

  // Renewal after expiry starts from now (Apr 5 -> May 5)
  fakeNow = Date.UTC(2025, 3, 5, 12, 0, 0);
  const postExpiry = await a('/api/subscription/orders', { method: 'POST', data: {} });
  const postExpirySettled = await a(`/api/subscription/orders/${postExpiry.body.orderId}/sandbox-settle`, { method: 'POST', data: {} });
  assert.equal(new Date(postExpirySettled.body.subscription.expiresAt).toISOString(), '2025-05-05T12:00:00.000Z');
});

test('QR bridge webhook/poll settlement, duplicate/late idempotency, mismatch rejection, and cross-product txn isolation', async t => {
  const db = new DatabaseSync(':memory:');
  db.exec("CREATE TABLE users(id TEXT PRIMARY KEY, email TEXT); INSERT INTO users VALUES ('alice','a@example.test'),('bob','b@example.test');");
  let latestStatus = 'request_qr';
  let override = {};
  const attempts = new Map();
  let fakeNow = Date.UTC(2024, 0, 31, 9, 0, 0); // Leap year Jan 31, 2024

  const provider = await start(
    createServer(async (req, res) => {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const data = JSON.parse(Buffer.concat(chunks));
      res.setHeader('Content-Type', 'application/json');
      if (req.url === '/checkout') {
        const info = {
          orderId: data.orderId,
          amountCents: data.amountCents,
          currency: 'USD',
          attemptId: 'att-' + data.orderId,
          checkoutId: 'chk-' + data.orderId,
          merchantId: '611985',
          expiresAt: Date.now() + 180000,
          qrString: makeKhqr(data.amountCents, data.orderId.slice(0, 18)),
        };
        attempts.set(data.orderId, info);
        return res.end(JSON.stringify(info));
      }
      const info = attempts.get(data.orderId);
      return res.end(
        JSON.stringify({
          orderId: info.orderId,
          amountCents: info.amountCents,
          currency: 'USD',
          attemptId: info.attemptId,
          checkoutId: info.checkoutId,
          merchantId: info.merchantId,
          status: latestStatus,
          transactionId: 'TXN-' + info.orderId,
          ...override,
        })
      );
    })
  );

  const wallet = createWallet(db, {
    secret,
    bridgeUrl: provider.url + '/checkout',
    bridgeToken: payToken,
    statusUrl: provider.url + '/status',
    paywayLink,
    qrEnabled: true,
    merchantId: '611985',
    now: () => fakeNow,
  });
  t.after(async () => {
    wallet.stopPolling();
    await provider.close();
    db.close();
  });

  const sign = event => {
    const raw = Buffer.from(JSON.stringify(event));
    const stamp = String(Math.floor(Date.now() / 1000));
    return [raw, { 'x-payment-timestamp': stamp, 'x-payment-signature': createHmac('sha256', secret).update(stamp + '.').update(raw).digest('hex') }];
  };

  const order = await wallet.createSubscriptionOrder('alice');
  assert.equal(order.amountCents, 200);
  const info = attempts.get(order.orderId);
  const baseEvent = {
    orderId: order.orderId,
    attemptId: info.attemptId,
    checkoutId: info.checkoutId,
    merchantId: '611985',
    currency: 'USD',
    amountCents: 200,
    status: 'settled',
    transactionId: 'ABA-SUB-001',
  };

  // Mismatch rejections (orderId, merchantId, amountCents, currency, attemptId, checkoutId)
  assert.throws(() => wallet.settle(...sign({ ...baseEvent, orderId: 'missing-order' })), /mismatch/);
  assert.throws(() => wallet.settle(...sign({ ...baseEvent, merchantId: 'wrong-merchant' })), /mismatch/);
  assert.throws(() => wallet.settle(...sign({ ...baseEvent, amountCents: 199 })), /mismatch/);
  assert.throws(() => wallet.settle(...sign({ ...baseEvent, currency: 'KHR' })), /mismatch/);
  assert.throws(() => wallet.settle(...sign({ ...baseEvent, attemptId: 'wrong-att' })), /mismatch/);
  assert.throws(() => wallet.settle(...sign({ ...baseEvent, checkoutId: 'wrong-chk' })), /mismatch/);

  // Simulate QR expiry, then late verified settlement arriving via pollPending
  db.prepare('UPDATE subscription_qr_attempts SET expires=?, next_poll=0 WHERE order_id=?').run(fakeNow - 1000, order.orderId);
  assert.equal(wallet.subscriptionSnapshot('alice').orders[0].qrStatus, 'expired');
  latestStatus = 'settled';
  override = { transactionId: 'ABA-SUB-001' };
  await wallet.pollPending();
  const sub = wallet.getSubscription('alice');
  assert.equal(sub.active, true);
  // Leap year Jan 31, 2024 -> Feb 29, 2024
  assert.equal(new Date(sub.expiresAt).toISOString(), '2024-02-29T09:00:00.000Z');

  // Duplicate webhook does NOT grant another month
  const dup = wallet.settle(...sign(baseEvent));
  assert.equal(dup.duplicate, true);
  assert.equal(new Date(wallet.getSubscription('alice').expiresAt).toISOString(), '2024-02-29T09:00:00.000Z');

  // Different transactionId on same order rejected
  assert.throws(() => wallet.settle(...sign({ ...baseEvent, transactionId: 'ABA-SUB-DIFFERENT' })), /different transaction/);

  // Same transactionId cannot be reused on a topup_order or another user's subscription_order
  const bobTopup = await wallet.topup('bob', 'custom', 200);
  const bobTopupInfo = attempts.get(bobTopup.orderId);
  assert.throws(
    () =>
      wallet.settle(
        ...sign({
          orderId: bobTopup.orderId,
          attemptId: bobTopupInfo.attemptId,
          checkoutId: bobTopupInfo.checkoutId,
          merchantId: '611985',
          currency: 'USD',
          amountCents: 200,
          status: 'settled',
          transactionId: 'ABA-SUB-001',
        })
      ),
    /Transaction already used/
  );
  const bobSub = await wallet.createSubscriptionOrder('bob');
  const bobSubInfo = attempts.get(bobSub.orderId);
  assert.throws(
    () =>
      wallet.settle(
        ...sign({
          orderId: bobSub.orderId,
          attemptId: bobSubInfo.attemptId,
          checkoutId: bobSubInfo.checkoutId,
          merchantId: '611985',
          currency: 'USD',
          amountCents: 200,
          status: 'settled',
          transactionId: 'ABA-SUB-001',
        })
      ),
    /Transaction already used/
  );
});

test('manual claim, CLI review, refund revocation, append-only subscription_audit, and entitlement preservation', async t => {
  const cms = await start(
    createServer((req, res) => {
      const u = new URL(req.url, 'http://localhost');
      if (u.pathname === '/assets/' + uid) {
        res.writeHead(200, { 'Content-Type': 'audio/mpeg', 'Content-Length': 4 });
        return res.end('ABCD');
      }
      if (u.pathname === '/assets/' + cover) {
        res.writeHead(200, { 'Content-Type': 'image/png' });
        return res.end('cover');
      }
      res.setHeader('Content-Type', 'application/json');
      const rows =
        u.pathname === '/items/sdab_novels'
          ? [novel]
          : u.pathname === '/items/sdab_chapters'
          ? [chapter(1, 0), chapter(2, 60), chapter(3, 80)]
          : u.pathname.startsWith('/items/sdab_chapters/')
          ? { status: 'published', transcript: 'Text' }
          : null;
      res.end(JSON.stringify({ data: rows }));
    })
  );

  const tmp = mkdtempSync(join(tmpdir(), 'sdab-sub-review-'));
  const dbPath = join(tmp, 'app.sqlite');
  const app = await start(
    createApp({
      dbPath,
      cmsOptions: { url: cms.url, token: 'cms-token', ttl: 0 },
      paymentOptions: { paywayLink, manualEnabled: true },
    })
  );
  t.after(async () => {
    await app.close();
    await cms.close();
    rmSync(tmp, { recursive: true, force: true });
  });

  const a = client(app.url);
  await a('/api/auth/register', { method: 'POST', data: { email: 'manual-sub@example.test', password: 'strong-password-12345' } });

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
  const userId = db.prepare('SELECT id FROM users').get().id;
  db.prepare('INSERT INTO wallets(user_id,balance) VALUES(?,300)').run(userId);
  db.prepare("INSERT INTO wallet_ledger VALUES('l-1',?,300,300,'topup','payment:seed-manual',1)").run(userId);
  assert.equal((await a('/api/purchases', { method: 'POST', data: { slug: 'premium-novel', chapter: 2, expectedPrice: 60 } })).status, 200);

  const order = (await a('/api/subscription/orders', { method: 'POST', data: {} })).body;
  assert.equal(order.channel, 'payway-manual');
  assert.equal(order.checkoutUrl, paywayLink);
  assert.equal(order.amountCents, 200);

  assert.equal((await a(`/api/subscription/orders/${order.orderId}/claim`, { method: 'POST', data: { transactionRef: 'subref999' } })).status, 200);
  // Sandbox settle is not active in payway-manual mode
  assert.equal((await a(`/api/subscription/orders/${order.orderId}/sandbox-settle`, { method: 'POST', data: {} })).status, 404);

  // CLI sub-approve grants access
  const approveOut = execFileSync(
    process.execPath,
    [
      fileURLToPath(new URL('../payway-review.mjs', import.meta.url)),
      'sub-approve',
      order.orderId,
      'SUBREF999',
      '200',
      'ops-staff',
      'Verified $2.00 pass payment in ABA Merchant Portal',
      '--merchant-verified',
    ],
    { env: { ...process.env, DB_PATH: dbPath }, encoding: 'utf8' }
  );
  assert.equal(JSON.parse(approveOut).subscription.active, true);
  assert.equal((await a('/api/media/premium-novel/3')).status, 200);
  assert.equal((await a('/api/text/premium-novel/3')).status, 200);

  // CLI sub-refund revokes access, records append-only audit, and keeps permanent chapter 2 + coin balance!
  const refundOut = execFileSync(
    process.execPath,
    [
      fileURLToPath(new URL('../payway-review.mjs', import.meta.url)),
      'sub-refund',
      order.orderId,
      'ops-staff',
      'Customer requested refund within 24h',
      '--confirm-refund',
    ],
    { env: { ...process.env, DB_PATH: dbPath }, encoding: 'utf8' }
  );
  const refunded = JSON.parse(refundOut);
  assert.equal(refunded.ok, true);
  assert.equal(refunded.subscription.status, 'revoked');
  assert.equal(refunded.subscription.active, false);
  assert.equal(refunded.order.status, 'refunded');

  // Paid chapter 3 locked again; permanent chapter 2 and coin balance preserved
  assert.equal((await a('/api/media/premium-novel/3')).status, 402);
  assert.equal((await a('/api/text/premium-novel/3')).status, 402);
  assert.equal((await a('/api/media/premium-novel/2')).status, 200);
  assert.equal((await a('/api/wallet')).body.balance, 240);

  // Audit table has approved + refunded entries and blocks UPDATE/DELETE
  const audits = db.prepare('SELECT action FROM subscription_audit ORDER BY rowid').all();
  assert.deepEqual(audits.map(x => x.action), ['approved', 'refunded']);
  assert.throws(() => db.exec("UPDATE subscription_audit SET action='settled'"), /Append-only audit/);
  assert.throws(() => db.exec('DELETE FROM subscription_audit'), /Append-only audit/);
  db.close();
});

test('legal/support pages, operator summary, and account recovery CLI', async t => {
  const tmp = mkdtempSync(join(tmpdir(), 'sdab-ops-'));
  const dbPath = join(tmp, 'app.sqlite');
  const app = await start(createApp({ dbPath, paymentOptions: { sandboxEnabled: true } }));
  t.after(async () => {
    await app.close();
    rmSync(tmp, { recursive: true, force: true });
  });

  // Legal & support pages served with strict CSP-safe HTML (no scripts)
  for (const [route, needle] of [
    ['/terms', 'Terms of Service'],
    ['/refund', 'Refund Policy'],
    ['/privacy', 'Privacy Policy'],
    ['/support', 'Support'],
    ['/terms.html', 'Terms of Service'],
  ]) {
    const res = await fetch(app.url + route);
    assert.equal(res.status, 200, route);
    assert.match(res.headers.get('content-type') || '', /text\/html/);
    const html = await res.text();
    assert.match(html, new RegExp(needle));
    assert.equal(/<script\b/i.test(html), false, route + ' must not include scripts');
  }

  // Account registration + session
  const c = client(app.url);
  assert.equal(
    (await c('/api/auth/register', { method: 'POST', data: { email: 'recover@example.test', password: 'strong-password-12345' } })).status,
    201
  );
  assert.equal((await c('/api/wallet')).status, 200);

  // Operator summary CLI works read-only
  const summaryOut = execFileSync(
    process.execPath,
    [fileURLToPath(new URL('../payway-review.mjs', import.meta.url)), 'summary'],
    { env: { ...process.env, DB_PATH: dbPath }, encoding: 'utf8' }
  );
  const summary = JSON.parse(summaryOut);
  assert.equal(summary.users, 1);
  assert.equal(summary.activeSessions, 1);

  // Recovery CLI requires --confirm and rejects short passwords
  assert.throws(() =>
    execFileSync(
      process.execPath,
      [fileURLToPath(new URL('../../scripts/recover-account.mjs', import.meta.url)), 'reset-password', 'recover@example.test', 'new-password-12345', 'ops', 'User forgot password'],
      { env: { ...process.env, DB_PATH: dbPath }, encoding: 'utf8', stdio: 'pipe' }
    )
  );
  assert.throws(() =>
    execFileSync(
      process.execPath,
      [fileURLToPath(new URL('../../scripts/recover-account.mjs', import.meta.url)), 'reset-password', 'recover@example.test', 'short', 'ops', 'User forgot password', '--confirm'],
      { env: { ...process.env, DB_PATH: dbPath }, encoding: 'utf8', stdio: 'pipe' }
    )
  );

  // Valid password reset revokes existing sessions
  const resetOut = execFileSync(
    process.execPath,
    [fileURLToPath(new URL('../../scripts/recover-account.mjs', import.meta.url)), 'reset-password', 'recover@example.test', 'brand-new-password-12345', 'ops', 'Verified support request', '--confirm'],
    { env: { ...process.env, DB_PATH: dbPath }, encoding: 'utf8' }
  );
  const resetResult = JSON.parse(resetOut);
  assert.equal(resetResult.ok, true);
  assert.equal(resetResult.sessionsRevoked, 1);
  assert.equal((await c('/api/wallet')).status, 401);

  // Old password fails; new password signs in
  assert.equal((await c('/api/auth/login', { method: 'POST', data: { email: 'recover@example.test', password: 'strong-password-12345' } })).status, 401);
  assert.equal((await c('/api/auth/login', { method: 'POST', data: { email: 'recover@example.test', password: 'brand-new-password-12345' } })).status, 200);
  assert.equal((await c('/api/wallet')).status, 200);

  // Recovery audit recorded and append-only
  const db = new DatabaseSync(dbPath);
  const rows = db.prepare('SELECT action, reviewer, note FROM account_recovery_audit').all();
  assert.deepEqual(rows.map(r => r.action), ['reset-password']);
  assert.throws(() => db.exec('DELETE FROM account_recovery_audit'), /Append-only audit/);
  db.close();
});
