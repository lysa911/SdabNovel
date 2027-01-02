import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../index.mjs';
import { addUtcCalendarMonth } from '../wallet.mjs';
import {
  LIVE_KEY,
  TEST_KEY,
  WEBHOOK_SECRET,
  start,
  client,
  jsonResponse,
  makePayment,
  makeEvent,
  signWebhook,
} from './khqrpay-test-utils.mjs';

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

const cliPath = fileURLToPath(new URL('../khqrpay-review.mjs', import.meta.url));

function runCli(args, dbPath) {
  return JSON.parse(
    execFileSync(process.execPath, [cliPath, ...args], {
      env: { ...process.env, DB_PATH: dbPath },
      encoding: 'utf8',
    })
  );
}

function cliFails(args, dbPath) {
  assert.throws(() =>
    execFileSync(process.execPath, [cliPath, ...args], {
      env: { ...process.env, DB_PATH: dbPath },
      encoding: 'utf8',
      stdio: 'pipe',
    })
  );
}

async function startCms() {
  const bytes = Buffer.from('0123456789ABCDEF');
  return start(
    createServer((req, res) => {
      const u = new URL(req.url, 'http://localhost');
      if (u.pathname === '/assets/' + uid) {
        const range = req.headers.range;
        if (range === 'bytes=2-6') {
          res.writeHead(206, {
            'Content-Type': 'audio/mpeg',
            'Content-Length': 5,
            'Content-Range': 'bytes 2-6/16',
          });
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
}

function createKhqrProvider(getNow) {
  const payments = new Map();
  const createCalls = [];
  let count = 0;
  const fetch = async (url, options = {}) => {
    const urlStr = String(url);
    const method = options.method || 'GET';
    if (method === 'POST' && urlStr === 'https://khqrpay.dev/v1/payments') {
      const body = JSON.parse(options.body);
      createCalls.push({ headers: options.headers, body });
      count += 1;
      const now = getNow();
      const id = `pay_live_sub_${count}`;
      const payment = makePayment(body.reference_id, {
        __now: now,
        id,
        amount: body.amount,
        currency: body.currency,
        requested_amount: body.amount,
        requested_currency: body.currency,
        settlement_amount: body.amount,
        settlement_currency: body.currency,
        metadata: body.metadata,
        qr_string: `KHQR_SUB_QR_${count}`,
        checkout_url: `https://pay.khqrpay.dev/checkout/chk_sub_${count}`,
      });
      payments.set(id, payment);
      return jsonResponse(payment, { status: 201 });
    }
    const match = /^https:\/\/khqrpay\.dev\/v1\/payments\/([^/?]+)$/.exec(urlStr);
    if (method === 'GET' && match) {
      const payment = payments.get(decodeURIComponent(match[1]));
      if (!payment) {
        return jsonResponse({ error: 'payment_not_found', message: 'not found' }, { status: 404 });
      }
      return jsonResponse(payment);
    }
    throw new Error(`Unexpected KHQRPay call: ${method} ${urlStr}`);
  };
  return { fetch, payments, createCalls };
}

async function sendWebhook(appUrl, event, t, secret = WEBHOOK_SECRET) {
  const signed = signWebhook(event, { secret, t });
  const res = await fetch(`${appUrl}/api/payment/khqrpay/webhook`, {
    method: 'POST',
    headers: signed.headers,
    body: signed.raw,
  });
  return { status: res.status, body: await res.json() };
}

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

test('production and staging require a live key; disabled mode returns 503 for orders and retires coin wallet/purchase routes', async t => {
  assert.throws(
    () =>
      createApp({
        dbPath: ':memory:',
        origin: 'https://sdabnovel.com',
        production: true,
        paymentOptions: { secretKey: TEST_KEY, webhookSecret: WEBHOOK_SECRET },
      }),
    /live secret key/
  );
  assert.throws(
    () =>
      createApp({
        dbPath: ':memory:',
        origin: 'https://sdabnovel.com',
        production: true,
        paymentOptions: { secretKey: 'not-a-khqrpay-key', webhookSecret: WEBHOOK_SECRET },
      }),
    /Invalid KHQRPay secret key/
  );
  assert.throws(
    () =>
      createApp({
        dbPath: ':memory:',
        paymentOptions: { secretKey: TEST_KEY, webhookSecret: WEBHOOK_SECRET, staging: true },
      }),
    /live secret key/
  );
  // Staging accepts a live key.
  const stagingApp = await start(
    createApp({
      dbPath: ':memory:',
      cmsOptions: { url: '', token: '' },
      paymentOptions: { secretKey: LIVE_KEY, webhookSecret: WEBHOOK_SECRET, staging: true },
    })
  );
  t.after(() => stagingApp.close());

  const app = await start(
    createApp({
      dbPath: ':memory:',
      cmsOptions: { url: '', token: '' },
      paymentOptions: { secretKey: '', webhookSecret: '' },
    })
  );
  t.after(() => app.close());

  const c = client(app.url);
  const guest = client(app.url);
  assert.equal(
    (
      await c('/api/auth/register', {
        method: 'POST',
        data: { email: 'disabled@example.test', password: 'strong-password-12345' },
      })
    ).status,
    201
  );
  const sub = await c('/api/subscription');
  assert.equal(sub.status, 200);
  assert.equal(sub.body.paymentsEnabled, false);
  assert.equal(sub.body.paymentMode, 'disabled');
  assert.equal(sub.body.subscriptionPlan.id, 'monthly-pass');
  assert.equal(sub.body.subscriptionPlan.amountCents, 200);
  assert.equal(sub.body.subscriptionPlan.priceUsd, '2.00');
  assert.equal(sub.body.subscriptionPlan.currency, 'USD');
  assert.equal(sub.body.subscriptionPlan.manualRenewal, true);
  assert.equal(sub.body.subscription.status, 'none');
  assert.equal(sub.body.eligibleBooks.length, 1);
  assert.equal(sub.body.eligibleBooks[0].slug, 'lantern-at-dawn');

  assert.equal((await c('/api/wallet')).status, 404);
  assert.equal((await c('/api/purchases', { method: 'POST', data: {} })).status, 404);

  // Disabled checkout is 503; retired top-up, coin wallet, purchase, legacy webhook, and claim routes are gone.
  assert.equal((await c('/api/subscription/orders', { method: 'POST', data: {} })).status, 503);
  assert.equal(
    (await c('/api/subscription/orders/00000000-0000-4000-8000-000000000000/sandbox-settle', { method: 'POST', data: {} })).status,
    404
  );
  assert.equal((await c('/api/wallet/topups', { method: 'POST', data: { packageId: 'starter' } })).status, 404);
  assert.equal((await c('/api/wallet/topups/order-1/claim', { method: 'POST', data: { transactionRef: 'ABC123' } })).status, 404);
  assert.equal((await c('/api/wallet/topups/order-1/approve', { method: 'POST', data: {} })).status, 404);
  assert.equal((await c('/api/payment/webhook', { method: 'POST', data: { status: 'settled' } })).status, 404);
  const unsignedHook = await fetch(`${app.url}/api/payment/khqrpay/webhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  });
  assert.equal(unsignedHook.status, 400);
  assert.equal((await guest('/api/subscription')).body.subscription.status, 'none');
  assert.equal((await c('/api/wallet')).status, 404);
  assert.equal((await c('/api/purchases', { method: 'POST', data: { slug: 'premium-novel', chapter: 2, expectedPrice: 60 } })).status, 404);
});

test('KHQRPay checkout, webhook fulfilment, $2 server price, audio/Range/transcript gating, early renewal, and expiry', async t => {
  const cms = await startCms();
  let fakeNow = Date.UTC(2025, 0, 31, 10, 0, 0); // Jan 31, 2025
  const provider = createKhqrProvider(() => fakeNow);
  const tmp = mkdtempSync(join(tmpdir(), 'sdab-sub-khqrpay-'));
  const dbPath = join(tmp, 'app.sqlite');
  const app = await start(
    createApp({
      dbPath,
      cmsOptions: { url: cms.url, token: 'cms-token', ttl: 0 },
      paymentOptions: {
        secretKey: LIVE_KEY,
        webhookSecret: WEBHOOK_SECRET,
        fetch: provider.fetch,
        now: () => fakeNow,
      },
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
  assert.equal(
    (await a('/api/auth/register', { method: 'POST', data: { email: 'sub-a@example.test', password: 'strong-password-12345' } })).status,
    201
  );
  assert.equal(
    (await b('/api/auth/register', { method: 'POST', data: { email: 'sub-b@example.test', password: 'strong-password-12345' } })).status,
    201
  );

  // Subscription snapshot before subscribing: Monthly Pass only, no coin pricing fields.
  const subBefore = (await a('/api/subscription')).body;
  assert.equal(subBefore.paymentMode, 'khqrpay');
  assert.equal(subBefore.paymentsEnabled, true);
  assert.equal(subBefore.subscription.status, 'none');
  assert.equal(subBefore.subscriptionPlan.amountCents, 200);
  assert.equal(subBefore.subscriptionPlan.priceUsd, '2.00');
  assert.equal(subBefore.subscriptionPlan.currency, 'USD');
  assert.equal(subBefore.subscriptionPlan.manualRenewal, true);
  assert.equal(subBefore.subscriptionPlan.eligibilitySummary.playableBookCount, 2);
  assert.equal(subBefore.subscriptionPlan.eligibilitySummary.paidChapterCount, 2);
  assert.equal(subBefore.subscriptionPlan.eligibleBooks.length, 2);
  const premiumEligible = subBefore.subscriptionPlan.eligibleBooks.find(x => x.slug === 'premium-novel');
  assert.equal(premiumEligible.includedInPass, true);
  assert.equal(premiumEligible.chapterCount, 3);
  assert.equal(premiumEligible.freeChapterCount, 1);
  assert.equal(premiumEligible.paidChapterCount, 2);
  assert.equal('bookPrice' in premiumEligible, false);
  assert.equal('minPaidChapterPrice' in premiumEligible, false);
  assert.equal('maxPaidChapterPrice' in premiumEligible, false);
  assert.equal('bookPrice' in subBefore.subscriptionPlan, false);
  assert.equal('minPaidChapterPrice' in subBefore.subscriptionPlan, false);
  assert.equal('maxPaidChapterPrice' in subBefore.subscriptionPlan, false);
  assert.equal('coinRate' in subBefore.subscriptionPlan.pricingPolicy, false);
  assert.equal('permanentChapterUnlock' in subBefore.subscriptionPlan.pricingPolicy, false);
  assert.equal('permanentNovelBundle' in subBefore.subscriptionPlan.pricingPolicy, false);
  assert.equal(subBefore.subscriptionPlan.pricingPolicy.passCoverage, 'all-playable-books');
  assert.equal(subBefore.subscriptionPlan.pricingPolicy.freeChaptersRemainFree, true);
  assert.equal(subBefore.subscriptionPlan.refundPolicy.revokesActivePass, true);
  assert.equal('preservesCoinBalancesAndPermanentPurchases' in subBefore.subscriptionPlan.refundPolicy, false);
  assert.equal((await a('/api/wallet')).status, 404);
  assert.equal(
    (await a('/api/purchases', { method: 'POST', data: { slug: 'premium-novel', chapter: 2, expectedPrice: 60 } })).status,
    404
  );
  const catalogBody = (await guest('/api/catalog')).body;
  const catalogPremium = catalogBody.books.find(x => x.slug === 'premium-novel');
  assert.deepEqual(catalogPremium.chapters.map(c => c.paid), [false, true, true]);
  assert.equal(catalogPremium.chapters.some(c => 'price' in c), false);
  assert.equal('bookPrice' in catalogPremium, false);

  // Paid chapters are locked before any pass; free chapter 1 stays free for guests.
  assert.equal((await a('/api/media/premium-novel/3')).status, 402);
  assert.equal((await a('/api/media/premium-novel/3', { headers: { Range: 'bytes=2-6' } })).status, 402);
  assert.equal((await a('/api/text/premium-novel/3')).status, 402);
  assert.equal((await a('/api/media/premium-novel/2')).status, 402);
  assert.equal((await guest('/api/media/premium-novel/1')).status, 200);

  // Reject unknown planId; enforce server price ($2.00 USD) against tampered body.
  assert.equal((await a('/api/subscription/orders', { method: 'POST', data: { planId: 'yearly-hack' } })).status, 400);
  const created = await a('/api/subscription/orders', {
    method: 'POST',
    data: { planId: 'monthly-pass', amountCents: 1, currency: 'KHR' },
  });
  assert.equal(created.status, 201);
  const order = created.body;
  assert.match(order.orderId, /^[0-9a-f-]{36}$/i);
  assert.equal(order.planId, 'monthly-pass');
  assert.equal(order.amountCents, 200);
  assert.equal(order.currency, 'USD');
  assert.equal(order.priceUsd, '2.00');
  assert.equal(order.merchantName, 'SdabNovel');
  assert.equal(order.status, 'pending');
  assert.equal(order.channel, 'khqrpay');
  assert.equal(order.legacy, false);
  assert.equal(order.qrStatus, 'pending');
  assert.equal(order.providerStatus, 'pending');
  assert.equal(order.paymentId, 'pay_live_sub_1');
  assert.equal(order.attemptNo, 1);
  assert.equal(order.checkoutUrl, 'https://pay.khqrpay.dev/checkout/chk_sub_1');
  assert.equal(order.qrString, 'KHQR_SUB_QR_1');
  assert.equal(order.qrSvgUrl, `https://khqrpay.dev/api/render/khqr/${encodeURIComponent('KHQR_SUB_QR_1')}.svg`);
  assert.match(order.qrImage, /^data:image\/gif;base64,/);
  assert.equal(Buffer.from(order.qrImage.split(',')[1], 'base64').subarray(0, 6).toString(), 'GIF87a');
  assert.equal(order.expiresAt, fakeNow + 3 * 60 * 1000);
  assert.equal(order.expiresAtIso, new Date(fakeNow + 3 * 60 * 1000).toISOString());
  assert.equal(order.reused, false);
  assert.equal('statusCode' in order, false);
  assert.equal(JSON.stringify(order).includes(LIVE_KEY), false);
  assert.equal(JSON.stringify(order).includes(WEBHOOK_SECRET), false);

  // The server-only request sent to KHQRPay always asks for $2.00 USD with a per-attempt idempotency key.
  assert.equal(provider.createCalls.length, 1);
  assert.equal(provider.createCalls[0].headers.Authorization, `Bearer ${LIVE_KEY}`);
  assert.equal(provider.createCalls[0].headers['Idempotency-Key'], `sdab_sub_${order.orderId}_a1`);
  assert.deepEqual(provider.createCalls[0].body, {
    amount: '2.00',
    currency: 'USD',
    reference_id: order.orderId,
    metadata: { order_id: order.orderId, plan_id: 'monthly-pass' },
  });

  // Same active attempt is reused without creating a second KHQRPay payment.
  const reused = await a('/api/subscription/orders', { method: 'POST', data: {} });
  assert.equal(reused.status, 200);
  assert.equal(reused.body.reused, true);
  assert.equal(reused.body.orderId, order.orderId);
  assert.equal(reused.body.paymentId, order.paymentId);
  assert.equal(reused.body.qrImage, order.qrImage);
  assert.equal(provider.createCalls.length, 1);

  // Order lookup is authenticated and isolated per user.
  const fetched = await a(`/api/subscription/orders/${order.orderId}`);
  assert.equal(fetched.status, 200);
  assert.equal(fetched.body.orderId, order.orderId);
  assert.equal(fetched.body.status, 'pending');
  assert.equal(fetched.body.qrImage, order.qrImage);
  assert.equal((await b(`/api/subscription/orders/${order.orderId}`)).status, 404);
  assert.equal((await guest(`/api/subscription/orders/${order.orderId}`)).status, 401);

  const base = provider.payments.get(order.paymentId);
  assert(base);
  const paidPayload = {
    ...base,
    status: 'paid',
    approved_at: new Date(fakeNow).toISOString(),
    reference_id: order.orderId,
  };
  const completedEvent = makeEvent('payment.completed', paidPayload, { id: 'evt_sub_completed_1' });
  const completed = await sendWebhook(app.url, completedEvent, Math.floor(fakeNow / 1000));
  assert.deepEqual(completed, { status: 200, body: { ok: true, duplicate: false, outcome: 'fulfilled' } });

  // Jan 31, 2025 -> Feb 28, 2025 UTC.
  const afterPaid = await a(`/api/subscription/orders/${order.orderId}`);
  assert.equal(afterPaid.body.status, 'paid');
  assert.equal(afterPaid.body.attemptStatus, 'paid');
  assert.equal(afterPaid.body.providerStatus, 'paid');
  assert.equal(afterPaid.body.paidAt, fakeNow);
  assert.equal(afterPaid.body.checkoutUrl, null);
  assert.equal(afterPaid.body.qrString, null);
  assert.equal(afterPaid.body.qrImage, null);
  assert.equal(new Date(afterPaid.body.subscription.expiresAt).toISOString(), '2025-02-28T10:00:00.000Z');
  assert.equal(afterPaid.body.subscription.active, true);

  // Duplicate event id is a no-op; same payment with a new event id is recognised and grants nothing.
  assert.deepEqual(await sendWebhook(app.url, completedEvent, Math.floor(fakeNow / 1000)), {
    status: 200,
    body: { ok: true, duplicate: true, outcome: 'duplicate' },
  });
  assert.equal(
    (await sendWebhook(app.url, makeEvent('payment.completed', paidPayload, { id: 'evt_sub_completed_2' }), Math.floor(fakeNow / 1000))).body.outcome,
    'duplicate_payment'
  );
  assert.equal(
    new Date((await a('/api/subscription/orders/' + order.orderId)).body.subscription.expiresAt).toISOString(),
    '2025-02-28T10:00:00.000Z'
  );

  // Paid chapter 3 is now unlocked via the pass for media, Range, transcript, listens, and access.
  const accessActive = (await a('/api/books/premium-novel/access')).body;
  assert.equal(accessActive.passActive, true);
  assert.equal(accessActive.passEligible, true);
  assert.equal(new Date(accessActive.passExpiresAt).toISOString(), '2025-02-28T10:00:00.000Z');
  assert.equal('bookPrice' in accessActive, false);
  assert.deepEqual(
    accessActive.chapters.map(c => ({ no: c.no, unlocked: c.unlocked, viaPass: c.viaPass })),
    [
      { no: 1, unlocked: true, viaPass: false },
      { no: 2, unlocked: true, viaPass: true },
      { no: 3, unlocked: true, viaPass: true },
    ]
  );
  assert.equal((await a('/api/media/premium-novel/3')).status, 200);
  const rangeRes = await a('/api/media/premium-novel/3', { headers: { Range: 'bytes=2-6' } });
  assert.equal(rangeRes.status, 206);
  assert.equal(rangeRes.body.toString(), '23456');
  assert.equal((await a('/api/text/premium-novel/3')).body.text, 'Subscribed chapter transcript');
  assert.equal((await a('/api/books/premium-novel/listens', { method: 'POST', data: { chapter: 3 } })).status, 200);
  // User B still blocked from chapter 3.
  assert.equal((await b('/api/media/premium-novel/3')).status, 402);

  // Coin wallet and purchase routes remain removed while the pass is active.
  assert.equal((await a('/api/wallet')).status, 404);
  assert.equal((await a('/api/subscription')).body.subscription.status, 'active');

  // Early renewal on Feb 10, 2025 stacks from current expiry (Feb 28 10:00 -> Mar 28 10:00).
  fakeNow = Date.UTC(2025, 1, 10, 8, 0, 0);
  const renewEarlyRes = await a('/api/subscription/orders', { method: 'POST', data: {} });
  assert.equal(renewEarlyRes.status, 201);
  assert.notEqual(renewEarlyRes.body.orderId, order.orderId);
  const earlyBase = provider.payments.get(renewEarlyRes.body.paymentId);
  const earlySettled = await sendWebhook(
    app.url,
    makeEvent('payment.completed', {
      ...earlyBase,
      status: 'paid',
      approved_at: new Date(fakeNow).toISOString(),
      reference_id: renewEarlyRes.body.orderId,
    }),
    Math.floor(fakeNow / 1000)
  );
  assert.deepEqual(earlySettled, { status: 200, body: { ok: true, duplicate: false, outcome: 'fulfilled' } });
  assert.equal(
    new Date((await a('/api/subscription')).body.subscription.expiresAt).toISOString(),
    '2025-03-28T10:00:00.000Z'
  );

  // Advance past expiry (Mar 28, 2025 10:00:01Z): pass expires and every paid chapter locks again.
  fakeNow = Date.UTC(2025, 2, 28, 10, 0, 1);
  const subExpired = (await a('/api/subscription')).body;
  assert.equal(subExpired.subscription.active, false);
  assert.equal(subExpired.subscription.status, 'expired');
  assert.equal((await a('/api/media/premium-novel/3')).status, 402);
  assert.equal((await a('/api/media/premium-novel/3', { headers: { Range: 'bytes=2-6' } })).status, 402);
  assert.equal((await a('/api/text/premium-novel/3')).status, 402);
  assert.equal((await a('/api/media/premium-novel/2')).status, 402);
  const accessExpired = (await a('/api/books/premium-novel/access')).body;
  assert.equal(accessExpired.passActive, false);
  assert.deepEqual(accessExpired.chapters, [
    { no: 1, unlocked: true, viaPass: false },
    { no: 2, unlocked: false, viaPass: false },
    { no: 3, unlocked: false, viaPass: false },
  ]);

  // Renewal after expiry starts from now (Apr 5 12:00 -> May 5 12:00).
  fakeNow = Date.UTC(2025, 3, 5, 12, 0, 0);
  const postExpiryRes = await a('/api/subscription/orders', { method: 'POST', data: {} });
  assert.equal(postExpiryRes.status, 201);
  const postBase = provider.payments.get(postExpiryRes.body.paymentId);
  const postSettled = await sendWebhook(
    app.url,
    makeEvent('payment.completed', {
      ...postBase,
      status: 'paid',
      approved_at: new Date(fakeNow).toISOString(),
      reference_id: postExpiryRes.body.orderId,
    }),
    Math.floor(fakeNow / 1000)
  );
  assert.equal(postSettled.body.outcome, 'fulfilled');
  assert.equal(
    new Date((await a('/api/subscription')).body.subscription.expiresAt).toISOString(),
    '2025-05-05T12:00:00.000Z'
  );
});

test('leap-year late completion, refund CLI revocation, review flags order commands, and append-only audit', async t => {
  const cms = await startCms();
  let fakeNow = Date.UTC(2024, 0, 31, 9, 0, 0); // Leap year Jan 31, 2024
  const provider = createKhqrProvider(() => fakeNow);
  const tmp = mkdtempSync(join(tmpdir(), 'sdab-sub-review-'));
  const dbPath = join(tmp, 'app.sqlite');
  const app = await start(
    createApp({
      dbPath,
      cmsOptions: { url: cms.url, token: 'cms-token', ttl: 0 },
      paymentOptions: {
        secretKey: LIVE_KEY,
        webhookSecret: WEBHOOK_SECRET,
        fetch: provider.fetch,
        now: () => fakeNow,
      },
    })
  );
  t.after(async () => {
    await app.close();
    await cms.close();
    rmSync(tmp, { recursive: true, force: true });
  });

  const a = client(app.url);
  assert.equal(
    (await a('/api/auth/register', { method: 'POST', data: { email: 'manual-sub@example.test', password: 'strong-password-12345' } })).status,
    201
  );
  assert.equal((await a('/api/wallet')).status, 404);
  assert.equal(
    (await a('/api/purchases', { method: 'POST', data: { slug: 'premium-novel', chapter: 2, expectedPrice: 60 } })).status,
    404
  );

  const orderRes = await a('/api/subscription/orders', { method: 'POST', data: {} });
  assert.equal(orderRes.status, 201);
  const order = orderRes.body;
  assert.equal(order.channel, 'khqrpay');
  assert.equal(order.amountCents, 200);
  const base = provider.payments.get(order.paymentId);

  // Expired webhook alone never expires immediately and never fulfils; a late verified completion is accepted.
  const t1 = Math.floor(fakeNow / 1000);
  const expired = await sendWebhook(
    app.url,
    makeEvent('payment.expired', { ...base, status: 'expired', expires_at: base.expires_at }),
    t1
  );
  assert.deepEqual(expired, {
    status: 200,
    body: { ok: true, duplicate: false, outcome: 'recorded_expired_pending_recheck' },
  });
  assert.equal((await a('/api/subscription')).body.subscription.active, false);
  const latePaid = {
    ...base,
    status: 'paid',
    late: true,
    approved_at: new Date(fakeNow).toISOString(),
    reference_id: order.orderId,
  };
  const lateRes = await sendWebhook(app.url, makeEvent('payment.completed', latePaid), t1);
  assert.deepEqual(lateRes, { status: 200, body: { ok: true, duplicate: false, outcome: 'fulfilled_late' } });
  const active = (await a('/api/subscription')).body.subscription;
  assert.equal(active.active, true);
  assert.equal(new Date(active.expiresAt).toISOString(), '2024-02-29T09:00:00.000Z'); // leap year
  assert.equal((await a('/api/media/premium-novel/3')).status, 200);
  assert.equal((await a('/api/text/premium-novel/3')).status, 200);
  const lateOrder = (await a(`/api/subscription/orders/${order.orderId}`)).body;
  assert.equal(lateOrder.status, 'paid');
  assert.equal(lateOrder.late, true);

  // Refund CLI requires --confirm-refund and revokes the pass, locking every paid chapter.
  cliFails(['refund', order.orderId, 'ops-staff', 'Customer requested refund within 24h'], dbPath);
  const refundOut = runCli(
    ['refund', order.orderId, 'ops-staff', 'Customer requested refund within 24h', '--confirm-refund'],
    dbPath
  );
  assert.equal(refundOut.ok, true);
  assert.equal(refundOut.duplicate, false);
  assert.equal(refundOut.subscription.status, 'revoked');
  assert.equal(refundOut.subscription.active, false);
  assert.equal(refundOut.order.status, 'refunded');

  assert.equal((await a('/api/media/premium-novel/3')).status, 402);
  assert.equal((await a('/api/text/premium-novel/3')).status, 402);
  assert.equal((await a('/api/media/premium-novel/2')).status, 402);
  assert.equal((await a('/api/wallet')).status, 404);
  const entitlementDb = new DatabaseSync(dbPath);
  try {
    assert.equal(entitlementDb.prepare('SELECT COUNT(*) AS n FROM entitlements').get().n, 0);
  } finally {
    entitlementDb.close();
  }
  assert.equal((await a(`/api/subscription/orders/${order.orderId}`)).body.status, 'refunded');

  const refundAgain = runCli(
    ['refund', order.orderId, 'ops-staff', 'Customer requested refund within 24h', '--confirm-refund'],
    dbPath
  );
  assert.equal(refundAgain.duplicate, true);

  // A late completion after refund is flagged for review and never reactivates the revoked pass.
  const afterRefundFlag = await sendWebhook(
    app.url,
    makeEvent('payment.completed', { ...latePaid, late: true }),
    t1
  );
  assert.deepEqual(afterRefundFlag, {
    status: 200,
    body: { ok: true, duplicate: false, outcome: 'flagged_refunded_order' },
  });
  assert.equal((await a('/api/subscription')).body.subscription.status, 'revoked');
  assert.equal((await a('/api/media/premium-novel/3')).status, 402);
  assert.equal((await a('/api/media/premium-novel/2')).status, 402);

  // A second order: trigger an amount-mismatch flag, then resolve it via CLI.
  const order2Res = await a('/api/subscription/orders', { method: 'POST', data: {} });
  assert.equal(order2Res.status, 201);
  const order2 = order2Res.body;
  assert.notEqual(order2.orderId, order.orderId);
  const base2 = provider.payments.get(order2.paymentId);
  const mismatch = await sendWebhook(
    app.url,
    makeEvent('payment.completed', {
      ...base2,
      status: 'paid',
      approved_at: new Date(fakeNow).toISOString(),
      reference_id: order2.orderId,
      requested_amount: '1.99',
      amount: '1.99',
      settlement_amount: '1.99',
    }),
    t1
  );
  assert.deepEqual(mismatch, { status: 200, body: { ok: true, duplicate: false, outcome: 'flagged_amount_mismatch' } });

  const openFlags = runCli(['flags', 'open'], dbPath);
  assert.deepEqual(runCli(['list'], dbPath), openFlags);
  assert(openFlags.some(f => f.reason === 'refunded_order' && f.orderId === order.orderId));
  const amountFlag = openFlags.find(f => f.reason === 'amount_mismatch' && f.orderId === order2.orderId);
  assert(amountFlag);
  assert.equal(amountFlag.paymentId, order2.paymentId);
  assert.equal(amountFlag.details.received.requested_amount, '1.99');

  const pendingOrders = runCli(['orders', 'pending'], dbPath);
  assert(pendingOrders.some(o => o.orderId === order2.orderId && o.attempts.length === 1));

  const resolved = runCli(['resolve-flag', amountFlag.flagId, 'ops-staff', 'Checked with KHQRPay dashboard'], dbPath);
  assert.equal(resolved.ok, true);
  assert.equal(resolved.duplicate, false);
  assert.equal(runCli(['resolve-flag', amountFlag.flagId, 'ops-staff', 'Checked with KHQRPay dashboard'], dbPath).duplicate, true);
  assert.equal(runCli(['flags', 'open'], dbPath).some(f => f.flagId === amountFlag.flagId), false);
  assert(runCli(['flags', 'resolved'], dbPath).some(f => f.flagId === amountFlag.flagId));

  // Hold / release / cancel commands require --confirm.
  cliFails(['hold', order2.orderId, 'ops-staff', 'Holding until customer confirms'], dbPath);
  const held = runCli(['hold', order2.orderId, 'ops-staff', 'Holding until customer confirms', '--confirm'], dbPath);
  assert.equal(held.ok, true);
  assert.equal(held.order.status, 'held');
  assert(runCli(['orders', 'held'], dbPath).some(o => o.orderId === order2.orderId));
  const released = runCli(['release', order2.orderId, 'ops-staff', 'Cleared to proceed', '--confirm'], dbPath);
  assert.equal(released.order.status, 'pending');
  assert(runCli(['orders', 'pending'], dbPath).some(o => o.orderId === order2.orderId));
  cliFails(['cancel', order2.orderId, 'ops-staff', 'Customer cancelled checkout'], dbPath);
  const cancelled = runCli(['cancel', order2.orderId, 'ops-staff', 'Customer cancelled checkout', '--confirm'], dbPath);
  assert.equal(cancelled.order.status, 'cancelled');
  assert(runCli(['orders', 'cancelled'], dbPath).some(o => o.orderId === order2.orderId));
  assert.equal((await a(`/api/subscription/orders/${order2.orderId}`)).body.status, 'cancelled');

  // Operator summary reflects the live order, flag, and pass state.
  const summary = runCli(['summary'], dbPath);
  assert.equal(summary.users, 1);
  assert.equal(summary.activeMonthlyPasses, 0);
  assert.equal(summary.openReviewFlags, 1);
  assert.deepEqual(summary.khqrpayOrdersByStatus, [
    { status: 'cancelled', n: 1 },
    { status: 'refunded', n: 1 },
  ]);
  assert.equal(summary.legacySubscriptionOrders, 0);

  // khqrpay_order_audit records lifecycle actions and blocks UPDATE/DELETE.
  const db = new DatabaseSync(dbPath);
  try {
    const actions1 = db.prepare('SELECT action FROM khqrpay_order_audit WHERE order_id=? ORDER BY rowid').all(order.orderId).map(r => r.action);
    for (const action of ['order_created', 'attempt_created', 'settled', 'refunded', 'flag_opened']) {
      assert(actions1.includes(action), `order audit includes ${action}`);
    }
    const actions2 = db.prepare('SELECT action FROM khqrpay_order_audit WHERE order_id=? ORDER BY rowid').all(order2.orderId).map(r => r.action);
    for (const action of ['order_created', 'attempt_created', 'flag_opened', 'flag_resolved', 'held', 'released', 'cancelled']) {
      assert(actions2.includes(action), `order2 audit includes ${action}`);
    }
    assert.throws(() => db.exec("UPDATE khqrpay_order_audit SET note='tampered'"), /Append-only audit/);
    assert.throws(() => db.exec('DELETE FROM khqrpay_order_audit'), /Append-only audit/);
  } finally {
    db.close();
  }
});

test('legal/support and success pages, operator summary, and account recovery CLI', async t => {
  const tmp = mkdtempSync(join(tmpdir(), 'sdab-ops-'));
  const dbPath = join(tmp, 'app.sqlite');
  const app = await start(
    createApp({
      dbPath,
      cmsOptions: { url: '', token: '' },
      paymentOptions: { secretKey: '', webhookSecret: '' },
    })
  );
  t.after(async () => {
    await app.close();
    rmSync(tmp, { recursive: true, force: true });
  });

  // Legal & support pages served with strict CSP-safe HTML: only same-origin
  // external scripts (for the language switcher) are allowed; inline script
  // bodies, inline event handlers, and javascript: URLs stay forbidden.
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
    for (const tag of html.match(/<script\b[^>]*>[\s\S]*?<\/script>/gi) || []) {
      const open = tag.match(/^<script\b([^>]*)>/i)?.[1] || '';
      assert.match(open, /\bsrc="\/[^"]+"/, route + ' scripts must be external same-origin: ' + tag.slice(0, 120));
      const inlineBody = tag.replace(/^<script\b[^>]*>/i, '').replace(/<\/script>$/i, '').trim();
      assert.equal(inlineBody, '', route + ' script tags must not contain inline code');
    }
    assert.equal(/<script\b(?![^>]*\bsrc=)/i.test(html), false, route + ' must not include inline scripts');
    assert.equal(/<[a-z][^>]*\son[a-z]+\s*=/i.test(html), false, route + ' must not include inline event handlers');
    assert.equal(/(?:href|src|action|formaction)\s*=\s*["']?\s*javascript:/i.test(html), false, route + ' must not include javascript: URLs');
    assert.equal(/coin/i.test(html), false, route + ' must not mention coins');
  }

  // iOS-inspired success page is served at the clean URL with absolute assets.
  const success = await fetch(`${app.url}/payment/success?order=00000000-0000-4000-8000-000000000000`);
  assert.equal(success.status, 200);
  assert.match(success.headers.get('content-type') || '', /text\/html/);
  const successHtml = await success.text();
  assert.match(successHtml, /Payment status/);
  assert.match(successHtml, /href="\/success\.css"/);
  assert.match(successHtml, /src="\/success\.js"/);
  assert.match(successHtml, /href="\/assets\/icons\/favicon-v3\.svg"/);
  assert.equal(/href="success\.css"|src="success\.js"/.test(successHtml), false);
  const successJs = await fetch(`${app.url}/success.js`);
  assert.equal(successJs.status, 200);
  assert.match(successJs.headers.get('content-type') || '', /javascript/);
  assert.match(await successJs.text(), /reference_id/);
  // KHQRPay hosted checkout redirect target with appended query params.
  const redirectTarget = await fetch(
    `${app.url}/payment/success?status=success&payment_id=pay_test&reference_id=00000000-0000-4000-8000-000000000000`
  );
  assert.equal(redirectTarget.status, 200);
  assert.match(redirectTarget.headers.get('content-type') || '', /text\/html/);
  const successCss = await fetch(`${app.url}/success.css`);
  assert.equal(successCss.status, 200);
  assert.match(successCss.headers.get('content-type') || '', /text\/css/);

  // Account registration + session.
  const c = client(app.url);
  assert.equal(
    (await c('/api/auth/register', { method: 'POST', data: { email: 'recover@example.test', password: 'strong-password-12345' } })).status,
    201
  );
  assert.equal((await c('/api/subscription')).status, 200);
  assert.equal((await c('/api/wallet')).status, 404);
  assert.equal((await c('/api/purchases', { method: 'POST', data: {} })).status, 404);

  // Operator summary CLI works read-only against the database.
  const summary = runCli(['summary'], dbPath);
  assert.equal(summary.users, 1);
  assert.equal(summary.activeSessions, 1);
  assert.equal(summary.walletBalanceTotalCoins, 0);
  assert.equal(summary.openReviewFlags, 0);
  assert.deepEqual(summary.khqrpayOrdersByStatus, []);
  assert.equal(summary.legacyTopupOrders, 0);
  assert.equal(summary.legacySubscriptionOrders, 0);

  // Recovery CLI requires --confirm and rejects short passwords.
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

  // Valid password reset revokes existing sessions.
  const resetOut = execFileSync(
    process.execPath,
    [fileURLToPath(new URL('../../scripts/recover-account.mjs', import.meta.url)), 'reset-password', 'recover@example.test', 'brand-new-password-12345', 'ops', 'Verified support request', '--confirm'],
    { env: { ...process.env, DB_PATH: dbPath }, encoding: 'utf8' }
  );
  const resetResult = JSON.parse(resetOut);
  assert.equal(resetResult.ok, true);
  assert.equal(resetResult.sessionsRevoked, 1);
  assert.equal((await c('/api/subscription/orders/00000000-0000-4000-8000-000000000000')).status, 401);

  // Old password fails; new password signs in.
  assert.equal((await c('/api/auth/login', { method: 'POST', data: { email: 'recover@example.test', password: 'strong-password-12345' } })).status, 401);
  assert.equal((await c('/api/auth/login', { method: 'POST', data: { email: 'recover@example.test', password: 'brand-new-password-12345' } })).status, 200);
  assert.equal((await c('/api/subscription')).status, 200);
  assert.equal((await c('/api/subscription/orders/00000000-0000-4000-8000-000000000000')).status, 404);
  assert.equal((await c('/api/wallet')).status, 404);

  // Recovery audit recorded and append-only.
  const db = new DatabaseSync(dbPath);
  const rows = db.prepare('SELECT action, reviewer, note FROM account_recovery_audit').all();
  assert.deepEqual(rows.map(r => r.action), ['reset-password']);
  assert.throws(() => db.exec('DELETE FROM account_recovery_audit'), /Append-only audit/);
  db.close();
});
