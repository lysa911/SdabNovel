import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createWallet, EXPIRY_REREAD_GRACE_MS } from '../wallet.mjs';
import { createApp } from '../index.mjs';
import {
  LIVE_KEY,
  TEST_KEY,
  WEBHOOK_SECRET,
  start,
  client,
  jsonResponse,
  makePayment,
} from './khqrpay-test-utils.mjs';

function memoryDb(users = ['alice', 'bob']) {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE users(id TEXT PRIMARY KEY); CREATE TABLE sessions(token_hash TEXT PRIMARY KEY,user_id TEXT,expires INTEGER);');
  for (const id of users) db.prepare('INSERT INTO users VALUES(?)').run(id);
  return db;
}

test('KHQRPay configuration requires valid keys, live mode in production and staging, and a safe base URL', () => {
  const db = memoryDb(['alice']);
  try {
    assert.throws(
      () => createWallet(db, { secretKey: 'not-a-khqrpay-key' }),
      err => err.status === 500 && /Invalid KHQRPay secret key/.test(err.message)
    );
    assert.throws(
      () => createWallet(db, { secretKey: TEST_KEY, production: true }),
      err => err.status === 500 && /live secret key/.test(err.message)
    );
    assert.throws(
      () => createWallet(db, { secretKey: TEST_KEY, staging: true }),
      err => err.status === 500 && /live secret key/.test(err.message)
    );
    const previousAppEnv = process.env.APP_ENV;
    process.env.APP_ENV = 'staging';
    try {
      assert.throws(
        () => createWallet(db, { secretKey: TEST_KEY }),
        err => err.status === 500 && /live secret key/.test(err.message)
      );
    } finally {
      if (previousAppEnv === undefined) delete process.env.APP_ENV;
      else process.env.APP_ENV = previousAppEnv;
    }
    assert.throws(
      () => createWallet(db, { secretKey: 'kp_live_has space' }),
      /Invalid KHQRPay secret key/
    );
    assert.throws(
      () => createWallet(db, { secretKey: LIVE_KEY, baseUrl: 'http://khqrpay.dev' }),
      /base URL must use HTTPS/
    );
    assert.throws(
      () => createWallet(db, { secretKey: LIVE_KEY, baseUrl: 'not a url' }),
      /Invalid KHQRPay base URL/
    );

    const disabled = createWallet(db, { secretKey: '', webhookSecret: '' });
    assert.equal(disabled.enabled, false);
    assert.equal(disabled.mode, 'disabled');
    assert.equal(disabled.livemode, false);
    assert.equal(disabled.webhookConfigured, false);
    assert.equal(disabled.baseUrl, 'https://khqrpay.dev');

    const testWallet = createWallet(db, {
      secretKey: TEST_KEY,
      webhookSecret: WEBHOOK_SECRET,
      baseUrl: 'https://khqrpay.dev/',
    });
    assert.equal(testWallet.enabled, true);
    assert.equal(testWallet.mode, 'khqrpay');
    assert.equal(testWallet.livemode, false);
    assert.equal(testWallet.webhookConfigured, true);
    assert.equal(testWallet.baseUrl, 'https://khqrpay.dev');

    const liveWallet = createWallet(db, {
      secretKey: LIVE_KEY,
      production: true,
      staging: true,
    });
    assert.equal(liveWallet.enabled, true);
    assert.equal(liveWallet.livemode, true);

    const localWallet = createWallet(db, {
      secretKey: LIVE_KEY,
      baseUrl: 'http://127.0.0.1:9999/',
    });
    assert.equal(localWallet.baseUrl, 'http://127.0.0.1:9999');
  } finally {
    db.close();
  }
});

test('server-enforced $2.00 USD order creates a KHQRPay payment, reuses active attempts, and blocks unsafe retries', async t => {
  const db = memoryDb(['alice', 'bob']);
  t.after(() => db.close());
  const fakeNow = Date.UTC(2025, 0, 31, 10, 0, 0);
  const calls = [];
  let createCount = 0;
  const fetchMock = async (url, options = {}) => {
    assert.equal(options.method, 'POST');
    assert.equal(String(url), 'https://khqrpay.dev/v1/payments');
    const body = JSON.parse(options.body);
    calls.push({ url: String(url), headers: options.headers, body });
    createCount += 1;
    const payment = makePayment(body.reference_id, {
      __now: fakeNow,
      id: `pay_live_${createCount}`,
      qr_string: `qr_payload_${createCount}`,
      checkout_url: `https://pay.khqrpay.dev/checkout/chk_${createCount}`,
    });
    return jsonResponse(payment, { status: 201 });
  };
  const wallet = createWallet(db, {
    secretKey: LIVE_KEY,
    webhookSecret: WEBHOOK_SECRET,
    fetch: fetchMock,
    now: () => fakeNow,
    sleep: async () => {
      throw new Error('create should not sleep in this test');
    },
  });

  const first = await wallet.createSubscriptionOrderResult('alice', {
    planId: 'monthly-pass',
    amountCents: 1,
    currency: 'KHR',
    extraTamperedField: true,
  });
  assert.equal(first.statusCode, 201);
  const p = first.payload;
  assert.match(p.id, /^[0-9a-f-]{36}$/i);
  assert.equal(p.orderId, p.id);
  assert.equal(p.planId, 'monthly-pass');
  assert.equal(p.planName, 'SdabNovel Monthly Pass');
  assert.equal(p.amountCents, 200);
  assert.equal(p.currency, 'USD');
  assert.equal(p.priceUsd, '2.00');
  assert.equal(p.merchantName, 'SdabNovel');
  assert.equal(p.status, 'pending');
  assert.equal(p.channel, 'khqrpay');
  assert.equal(p.legacy, false);
  assert.equal(p.paymentId, 'pay_live_1');
  assert.equal(p.attemptNo, 1);
  assert.equal(p.attemptStatus, 'pending');
  assert.equal(p.qrStatus, 'pending');
  assert.equal(p.providerStatus, 'pending');
  assert.equal(p.checkoutUrl, 'https://pay.khqrpay.dev/checkout/chk_1');
  assert.equal(p.qrString, 'qr_payload_1');
  assert.equal(p.qrSvgUrl, 'https://khqrpay.dev/api/render/khqr/qr_payload_1.svg');
  assert.equal(p.expiresAt, fakeNow + 180000);
  assert.equal(p.expiresAtIso, new Date(fakeNow + 180000).toISOString());
  assert.equal(p.monitoringGap, false);
  assert.equal(p.late, false);
  assert.equal(p.requestedAmount, '2.00');
  assert.equal(p.requestedCurrency, 'USD');
  assert.equal(p.settlementAmount, '2.00');
  assert.equal(p.settlementCurrency, 'USD');
  assert.equal(p.conversionRate, null);
  assert.equal(p.periodStart, null);
  assert.equal(p.periodEnd, null);
  assert.equal(p.created, fakeNow);
  assert.equal(p.paidAt, null);
  assert.equal(p.refundedAt, null);
  assert.equal(p.updatedAt, fakeNow);
  assert.equal(p.reused, false);
  assert.equal(p.subscription.status, 'none');
  assert.equal('statusCode' in p, false);
  assert.equal(JSON.stringify(first).includes(LIVE_KEY), false);
  assert.equal(JSON.stringify(first).includes(WEBHOOK_SECRET), false);

  assert.equal(calls.length, 1);
  assert.equal(calls[0].headers.Authorization, `Bearer ${LIVE_KEY}`);
  assert.equal(calls[0].headers['Content-Type'], 'application/json');
  assert.equal(calls[0].headers['Idempotency-Key'], `sdab_sub_${p.orderId}_a1`);
  assert.deepEqual(calls[0].body, {
    amount: '2.00',
    currency: 'USD',
    reference_id: p.orderId,
    metadata: { order_id: p.orderId, plan_id: 'monthly-pass' },
  });

  const orderRow = db.prepare('SELECT * FROM khqrpay_orders WHERE id=?').get(p.orderId);
  assert.equal(orderRow.user_id, 'alice');
  assert.equal(orderRow.status, 'pending');
  assert.equal(orderRow.amount_cents, 200);
  assert.equal(orderRow.currency, 'USD');
  const attemptRow = db.prepare('SELECT * FROM khqrpay_attempts WHERE order_id=?').get(p.orderId);
  assert.equal(attemptRow.attempt_no, 1);
  assert.equal(attemptRow.idempotency_key, `sdab_sub_${p.orderId}_a1`);
  assert.equal(attemptRow.payment_id, 'pay_live_1');
  assert.equal(attemptRow.livemode, 1);
  assert.equal(attemptRow.status, 'pending');
  assert.equal(attemptRow.provider_status, 'pending');
  assert.equal(attemptRow.amount, '2.00');
  assert.equal(attemptRow.currency, 'USD');
  assert.equal(attemptRow.requested_amount, '2.00');
  assert.equal(attemptRow.requested_currency, 'USD');
  assert.equal(attemptRow.settlement_amount, '2.00');
  assert.equal(attemptRow.settlement_currency, 'USD');
  assert.equal(attemptRow.conversion_rate, null);
  assert.equal(attemptRow.reference_id, p.orderId);
  assert.deepEqual(JSON.parse(attemptRow.metadata_json), {
    order_id: p.orderId,
    plan_id: 'monthly-pass',
  });
  assert.equal(attemptRow.qr_string, 'qr_payload_1');
  assert.equal(attemptRow.checkout_url, 'https://pay.khqrpay.dev/checkout/chk_1');
  assert.equal(attemptRow.expires_at_ms, fakeNow + 180000);
  assert.equal(attemptRow.expiry_check_due, fakeNow + 180000 + EXPIRY_REREAD_GRACE_MS);
  assert.equal(attemptRow.monitoring_gap, 0);
  assert.equal(attemptRow.late, 0);
  assert.deepEqual(
    db.prepare('SELECT action FROM khqrpay_order_audit WHERE order_id=? ORDER BY rowid').all(p.orderId).map(r => r.action),
    ['order_created', 'attempt_created']
  );

  // Same pending order with an active attempt is returned without hitting KHQRPay again.
  const reused = await wallet.createSubscriptionOrderResult('alice');
  assert.equal(reused.statusCode, 200);
  assert.equal(reused.payload.reused, true);
  assert.equal(reused.payload.orderId, p.orderId);
  assert.equal(reused.payload.paymentId, 'pay_live_1');
  const reusedById = await wallet.createSubscriptionOrderResult('alice', { orderId: p.orderId });
  assert.equal(reusedById.statusCode, 200);
  assert.equal(reusedById.payload.reused, true);
  assert.equal(calls.length, 1);

  // Another reader gets an isolated order.
  const bob = await wallet.createSubscriptionOrderResult('bob');
  assert.equal(bob.statusCode, 201);
  assert.notEqual(bob.payload.orderId, p.orderId);
  assert.equal(bob.payload.attemptNo, 1);
  assert.equal(calls.length, 2);

  await assert.rejects(
    wallet.createSubscriptionOrderResult('alice', { orderId: bob.payload.orderId }),
    err => err.status === 404 && /Subscription order not found/.test(err.message)
  );
  await assert.rejects(
    wallet.createSubscriptionOrderResult('alice', { orderId: '../bad' }),
    err => err.status === 400 && /Invalid order/.test(err.message)
  );
  await assert.rejects(
    wallet.createSubscriptionOrderResult('alice', { orderId: 'missing-order' }),
    err => err.status === 404
  );
  await assert.rejects(
    wallet.createSubscriptionOrderResult('alice', { planId: 'yearly-pass' }),
    err => err.status === 400 && /Unknown subscription plan/.test(err.message)
  );
  assert.equal(calls.length, 2);

  // After the attempt expires, a fresh attempt gets a new Idempotency-Key.
  db.prepare("UPDATE khqrpay_attempts SET status='expired', provider_status='expired', expiry_check_due=NULL WHERE order_id=?").run(p.orderId);
  const second = await wallet.createSubscriptionOrderResult('alice', { orderId: p.orderId });
  assert.equal(second.statusCode, 201);
  assert.equal(second.payload.orderId, p.orderId);
  assert.equal(second.payload.attemptNo, 2);
  assert.equal(second.payload.reused, false);
  assert.equal(second.payload.paymentId, 'pay_live_3'); // Bob's order consumed pay_live_2.
  assert.equal(second.payload.checkoutUrl, 'https://pay.khqrpay.dev/checkout/chk_3');
  assert.equal(calls.length, 3);
  assert.equal(calls[2].headers['Idempotency-Key'], `sdab_sub_${p.orderId}_a2`);
  assert.equal(calls[2].body.reference_id, p.orderId);
  assert.deepEqual(calls[2].body.metadata, { order_id: p.orderId, plan_id: 'monthly-pass' });

  // Uncertain latest attempts must never be replaced automatically.
  db.prepare('UPDATE khqrpay_attempts SET monitoring_gap=1 WHERE order_id=? AND attempt_no=2').run(p.orderId);
  await assert.rejects(
    wallet.createSubscriptionOrderResult('alice', { orderId: p.orderId }),
    err => err.status === 409 && /still being confirmed/.test(err.message)
  );
  db.prepare("UPDATE khqrpay_attempts SET monitoring_gap=0, status='unknown' WHERE order_id=? AND attempt_no=2").run(p.orderId);
  await assert.rejects(
    wallet.createSubscriptionOrderResult('alice', { orderId: p.orderId }),
    err => err.status === 409 && /still being confirmed/.test(err.message)
  );
  db.prepare("UPDATE khqrpay_attempts SET status='pending', provider_status='paid' WHERE order_id=? AND attempt_no=2").run(p.orderId);
  await assert.rejects(
    wallet.createSubscriptionOrderResult('alice', { orderId: p.orderId }),
    err => err.status === 409 && /still being confirmed/.test(err.message)
  );
  assert.equal(calls.length, 3);

  // Restoring the attempt to active lets the same checkout be resumed again.
  db.prepare("UPDATE khqrpay_attempts SET provider_status='pending' WHERE order_id=? AND attempt_no=2").run(p.orderId);
  const resumed = await wallet.createSubscriptionOrderResult('alice', { orderId: p.orderId });
  assert.equal(resumed.statusCode, 200);
  assert.equal(resumed.payload.reused, true);
  assert.equal(calls.length, 3);

  db.prepare("UPDATE khqrpay_orders SET status='paid' WHERE id=?").run(p.orderId);
  await assert.rejects(
    wallet.createSubscriptionOrderResult('alice', { orderId: p.orderId }),
    err => err.status === 409 && /already paid/.test(err.message)
  );
  assert.equal(calls.length, 3);
});

test('create response validation accepts KHR-link settlement and legacy USD responses, flags paid-at-create, and rejects malformed responses', async t => {
  const fakeNow = Date.UTC(2025, 1, 1, 8, 0, 0);
  const db = memoryDb(['alice', 'bob', 'carol', 'dave']);
  t.after(() => db.close());
  const calls = [];
  const responses = [];
  let idx = 0;
  const wallet = createWallet(db, {
    secretKey: LIVE_KEY,
    webhookSecret: WEBHOOK_SECRET,
    now: () => fakeNow,
    fetch: async (url, options = {}) => {
      const body = JSON.parse(options.body);
      calls.push({ url: String(url), headers: options.headers, body });
      const next = responses[idx++];
      const built = typeof next === 'function' ? next(body) : next;
      return jsonResponse(built, { status: 201 });
    },
  });

  // KHR-linked ABA account: KHQRPay converted $2.00 at 4,000 KHR/USD.
  responses.push(body => makePayment(body.reference_id, {
    __now: fakeNow,
    id: 'pay_khr_1',
    amount: '8000',
    currency: 'KHR',
    requested_amount: '2.00',
    requested_currency: 'USD',
    settlement_amount: '8000',
    settlement_currency: 'KHR',
    conversion_rate: 4000,
  }));
  const khr = await wallet.createSubscriptionOrderResult('alice');
  assert.equal(khr.statusCode, 201);
  assert.equal(khr.payload.settlementAmount, '8000');
  assert.equal(khr.payload.settlementCurrency, 'KHR');
  assert.equal(khr.payload.requestedAmount, '2.00');
  assert.equal(khr.payload.requestedCurrency, 'USD');
  assert.equal(khr.payload.conversionRate, 4000);
  const khrAttempt = db.prepare("SELECT * FROM khqrpay_attempts WHERE payment_id='pay_khr_1'").get();
  assert.equal(khrAttempt.amount, '8000');
  assert.equal(khrAttempt.currency, 'KHR');
  assert.equal(khrAttempt.requested_amount, '2.00');
  assert.equal(khrAttempt.requested_currency, 'USD');
  assert.equal(khrAttempt.conversion_rate, 4000);

  // Older USD-only response without requested/settlement fields is accepted.
  responses.push(body => {
    const p = makePayment(body.reference_id, { __now: fakeNow, id: 'pay_usd_old' });
    delete p.requested_amount;
    delete p.requested_currency;
    delete p.settlement_amount;
    delete p.settlement_currency;
    return p;
  });
  const legacy = await wallet.createSubscriptionOrderResult('bob');
  assert.equal(legacy.statusCode, 201);
  assert.equal(legacy.payload.paymentId, 'pay_usd_old');
  assert.equal(legacy.payload.requestedAmount, null);
  assert.equal(legacy.payload.conversionRate, null);

  // A create response already marked paid never fulfils by itself.
  responses.push(body => makePayment(body.reference_id, {
    __now: fakeNow,
    id: 'pay_paid_at_create',
    status: 'paid',
    approved_at: new Date(fakeNow).toISOString(),
  }));
  const paidAtCreate = await wallet.createSubscriptionOrderResult('carol');
  assert.equal(paidAtCreate.statusCode, 201);
  assert.equal(paidAtCreate.payload.status, 'pending');
  assert.equal(paidAtCreate.payload.attemptStatus, 'pending');
  assert.equal(paidAtCreate.payload.providerStatus, 'paid');
  assert.equal(paidAtCreate.payload.subscription.active, false);
  const paidAttempt = db.prepare("SELECT * FROM khqrpay_attempts WHERE payment_id='pay_paid_at_create'").get();
  assert.equal(paidAttempt.expiry_check_due, null);
  assert.equal(paidAttempt.status, 'pending');
  assert.equal(paidAttempt.provider_status, 'paid');
  const paidFlag = db.prepare("SELECT * FROM khqrpay_review_flags WHERE payment_id='pay_paid_at_create'").get();
  assert.equal(paidFlag.reason, 'paid_without_webhook');
  assert.equal(paidFlag.status, 'open');
  assert.equal(paidFlag.order_id, paidAtCreate.payload.orderId);
  await assert.rejects(
    wallet.createSubscriptionOrderResult('carol', { orderId: paidAtCreate.payload.orderId }),
    err => err.status === 409 && /still being confirmed/.test(err.message)
  );

  // A create response marked failed is recorded as failed and can be retried with a new attempt.
  responses.push(body => makePayment(body.reference_id, {
    __now: fakeNow,
    id: 'pay_failed_at_create',
    status: 'failed',
  }));
  const failedCreate = await wallet.createSubscriptionOrderResult('dave');
  assert.equal(failedCreate.statusCode, 201);
  assert.equal(failedCreate.payload.attemptStatus, 'failed');
  assert.equal(failedCreate.payload.providerStatus, 'failed');
  assert.equal(failedCreate.payload.status, 'pending');
  const failedAttempt = db.prepare("SELECT * FROM khqrpay_attempts WHERE payment_id='pay_failed_at_create'").get();
  assert.equal(failedAttempt.status, 'failed');
  assert.equal(failedAttempt.expiry_check_due, null);

  responses.push(body => makePayment(body.reference_id, { __now: fakeNow, id: 'pay_after_failed' }));
  const retried = await wallet.createSubscriptionOrderResult('dave');
  assert.equal(retried.statusCode, 201);
  assert.equal(retried.payload.orderId, failedCreate.payload.orderId);
  assert.equal(retried.payload.attemptNo, 2);
  assert.equal(retried.payload.paymentId, 'pay_after_failed');
  assert.equal(calls.at(-1).headers['Idempotency-Key'], `sdab_sub_${failedCreate.payload.orderId}_a2`);

  // Malformed provider responses fail closed (502) and never fulfil.
  const invalidDb = memoryDb(['alice']);
  t.after(() => invalidDb.close());
  const invalidCases = [
    ['requested amount too low', p => { p.requested_amount = '1.99'; }],
    ['requested currency mismatch', p => { p.requested_currency = 'KHR'; }],
    ['requested amount missing', p => { delete p.requested_amount; p.requested_currency = 'USD'; }],
    ['legacy fallback amount mismatch', p => {
      delete p.requested_amount;
      delete p.requested_currency;
      p.amount = '2.01';
    }],
    ['legacy fallback currency mismatch', p => {
      delete p.requested_amount;
      delete p.requested_currency;
      p.currency = 'KHR';
    }],
    ['wrong livemode', p => { p.livemode = false; }],
    ['wrong reference', p => { p.reference_id = 'someone-elses-order'; }],
    ['non-https checkout', p => { p.checkout_url = 'http://pay.khqrpay.dev/checkout/x'; }],
    ['missing qr string', p => { p.qr_string = ''; }],
    ['invalid expires_at', p => { p.expires_at = 'not-a-date'; }],
    ['unknown provider status', p => { p.status = 'processing'; }],
    ['wrong object type', p => { p.object = 'charge'; }],
    ['missing payment id', p => { delete p.id; }],
  ];
  let invalidIdx = 0;
  const invalidAttemptErrors = [];
  const invalidWallet = createWallet(invalidDb, {
    secretKey: LIVE_KEY,
    webhookSecret: WEBHOOK_SECRET,
    now: () => fakeNow,
    fetch: async (url, options = {}) => {
      const body = JSON.parse(options.body);
      const p = makePayment(body.reference_id, {
        __now: fakeNow,
        id: `pay_invalid_${invalidIdx + 1}`,
      });
      invalidCases[invalidIdx++][1](p);
      invalidAttemptErrors.push(p);
      return jsonResponse(p, { status: 201 });
    },
  });
  for (const [label] of invalidCases) {
    await assert.rejects(
      invalidWallet.createSubscriptionOrderResult('alice'),
      err =>
        err.status === 502 &&
        /No payment was taken/.test(err.message) &&
        err.providerCode === 'invalid_response',
      label
    );
  }
  assert.equal(invalidAttemptErrors.length, invalidCases.length);
  const invalidOrder = invalidDb.prepare('SELECT * FROM khqrpay_orders').get();
  assert.equal(invalidOrder.status, 'pending');
  const invalidAttempts = invalidDb.prepare('SELECT status, provider_error_code FROM khqrpay_attempts ORDER BY attempt_no').all();
  assert.equal(invalidAttempts.length, invalidCases.length);
  assert(invalidAttempts.every(a => a.status === 'failed' && a.provider_error_code === 'invalid_response'));
  assert.equal(invalidDb.prepare('SELECT COUNT(*) AS n FROM subscriptions').get().n, 0);
  assert.equal(invalidDb.prepare('SELECT COUNT(*) AS n FROM khqrpay_review_flags').get().n, 0);
  assert.equal(
    invalidDb.prepare("SELECT COUNT(*) AS n FROM khqrpay_order_audit WHERE action='attempt_failed'").get().n,
    invalidCases.length
  );
});

test('provider errors branch on stable codes, retry the same Idempotency-Key, and honor Retry-After limits', async t => {
  const fakeNow = Date.UTC(2025, 2, 1, 9, 0, 0);

  async function scenario(handler) {
    const db = memoryDb(['alice']);
    const calls = [];
    const sleeps = [];
    const wallet = createWallet(db, {
      secretKey: LIVE_KEY,
      webhookSecret: WEBHOOK_SECRET,
      now: () => fakeNow,
      sleep: async ms => {
        sleeps.push(ms);
      },
      fetch: async (url, options = {}) => {
        const body = options.body ? JSON.parse(options.body) : undefined;
        calls.push({ url: String(url), method: options.method, headers: options.headers, body });
        return handler(calls.length, { url: String(url), options, body });
      },
    });
    return { db, wallet, calls, sleeps };
  }

  // 429 with Retry-After above the 60s cap: no sleeping, fail immediately with Retry-After surfaced.
  {
    const s = await scenario(() =>
      jsonResponse({ error: 'rate_limited', message: 'slow down' }, { status: 429, headers: { 'retry-after': '120' } })
    );
    try {
      await assert.rejects(
        s.wallet.createSubscriptionOrderResult('alice'),
        err => err.status === 429 && err.retryAfter === 120 && /Too many payment attempts/.test(err.message)
      );
      assert.equal(s.calls.length, 1);
      assert.deepEqual(s.sleeps, []);
      const attempt = s.db.prepare('SELECT * FROM khqrpay_attempts').get();
      assert.equal(attempt.status, 'failed');
      assert.equal(attempt.provider_error_code, 'rate_limited');
    } finally {
      s.db.close();
    }
  }

  // 429 with a small Retry-After: retry the same attempt and Idempotency-Key.
  {
    const s = await scenario((n, { body }) => {
      if (n === 1) return jsonResponse({ error: 'rate_limited', message: 'slow down' }, { status: 429, headers: { 'retry-after': '2' } });
      return jsonResponse(makePayment(body.reference_id, { __now: fakeNow, id: 'pay_429_retry' }), { status: 201 });
    });
    try {
      const result = await s.wallet.createSubscriptionOrderResult('alice');
      assert.equal(result.statusCode, 201);
      assert.equal(result.payload.paymentId, 'pay_429_retry');
      assert.equal(s.calls.length, 2);
      assert.equal(s.calls[0].headers['Idempotency-Key'], s.calls[1].headers['Idempotency-Key']);
      assert.deepEqual(s.calls[0].body, s.calls[1].body);
      assert.deepEqual(s.sleeps, [2000]);
      assert.equal(s.db.prepare('SELECT status FROM khqrpay_attempts').get().status, 'pending');
    } finally {
      s.db.close();
    }
  }

  // 503 with a 30s Retry-After: sleeps and retries twice with the same key, then succeeds.
  {
    const s = await scenario((n, { body }) => {
      if (n < 3) {
        return jsonResponse({ error: 'temporarily_unavailable', message: 'maintenance' }, { status: 503, headers: { 'retry-after': '30' } });
      }
      return jsonResponse(makePayment(body.reference_id, { __now: fakeNow, id: 'pay_503_retry' }), { status: 201 });
    });
    try {
      const result = await s.wallet.createSubscriptionOrderResult('alice');
      assert.equal(result.statusCode, 201);
      assert.equal(s.calls.length, 3);
      assert.equal(new Set(s.calls.map(c => c.headers['Idempotency-Key'])).size, 1);
      assert.deepEqual(s.sleeps, [30000, 30000]);
    } finally {
      s.db.close();
    }
  }

  // 503 with Retry-After above the cap: immediate failure after one call.
  {
    const s = await scenario(() =>
      jsonResponse({ error: 'temporarily_unavailable', message: 'maintenance' }, { status: 503, headers: { 'retry-after': '120' } })
    );
    try {
      await assert.rejects(
        s.wallet.createSubscriptionOrderResult('alice'),
        err => err.status === 503 && err.retryAfter === 120
      );
      assert.equal(s.calls.length, 1);
      assert.deepEqual(s.sleeps, []);
    } finally {
      s.db.close();
    }
  }

  // 500 responses: bounded backoff (400ms, 800ms), maximum 3 attempts with the same key.
  {
    const s = await scenario((n, { body }) => {
      if (n < 3) return jsonResponse({ error: 'server_error', message: 'boom' }, { status: 500 });
      return jsonResponse(makePayment(body.reference_id, { __now: fakeNow, id: 'pay_500_retry' }), { status: 201 });
    });
    try {
      const result = await s.wallet.createSubscriptionOrderResult('alice');
      assert.equal(result.statusCode, 201);
      assert.equal(s.calls.length, 3);
      assert.equal(new Set(s.calls.map(c => c.headers['Idempotency-Key'])).size, 1);
      assert.deepEqual(s.sleeps, [400, 800]);
    } finally {
      s.db.close();
    }
  }

  // A persistent 500 stops after 3 attempts and fails the attempt cleanly.
  {
    const s = await scenario(() => jsonResponse({ error: 'server_error', message: 'boom' }, { status: 500 }));
    try {
      await assert.rejects(
        s.wallet.createSubscriptionOrderResult('alice'),
        err => err.status === 503 && err.providerCode === 'server_error'
      );
      assert.equal(s.calls.length, 3);
      assert.deepEqual(s.sleeps, [400, 800]);
      const attempt = s.db.prepare('SELECT status, provider_error_code FROM khqrpay_attempts').get();
      assert.equal(attempt.status, 'failed');
      assert.equal(attempt.provider_error_code, 'server_error');
    } finally {
      s.db.close();
    }
  }

  // Network failures are retried like transient provider failures.
  {
    const s = await scenario((n, { body }) => {
      if (n < 3) throw new TypeError('socket hang up');
      return jsonResponse(makePayment(body.reference_id, { __now: fakeNow, id: 'pay_net_retry' }), { status: 201 });
    });
    try {
      const result = await s.wallet.createSubscriptionOrderResult('alice');
      assert.equal(result.statusCode, 201);
      assert.equal(s.calls.length, 3);
      assert.equal(new Set(s.calls.map(c => c.headers['Idempotency-Key'])).size, 1);
      assert.deepEqual(s.sleeps, [400, 800]);
    } finally {
      s.db.close();
    }
  }

  // 429 without Retry-After retries with a 1s wait, capped at 3 attempts.
  {
    const s = await scenario(() => jsonResponse({ error: 'rate_limited', message: 'slow down' }, { status: 429 }));
    try {
      await assert.rejects(
        s.wallet.createSubscriptionOrderResult('alice'),
        err => err.status === 429 && /try again shortly/.test(err.message) && err.retryAfter === undefined
      );
      assert.equal(s.calls.length, 3);
      assert.deepEqual(s.sleeps, [1000, 1000]);
    } finally {
      s.db.close();
    }
  }

  // 402 quota_exceeded surfaces as 402 without retrying.
  {
    const s = await scenario(() => jsonResponse({ error: 'quota_exceeded', message: 'limit reached' }, { status: 402 }));
    try {
      await assert.rejects(
        s.wallet.createSubscriptionOrderResult('alice'),
        err => err.status === 402 && /Payment limit reached/.test(err.message) && err.providerCode === 'quota_exceeded'
      );
      assert.equal(s.calls.length, 1);
      assert.deepEqual(s.sleeps, []);
      assert.equal(s.db.prepare('SELECT provider_error_code FROM khqrpay_attempts').get().provider_error_code, 'quota_exceeded');
    } finally {
      s.db.close();
    }
  }

  // Stable error code branches for conflict, auth, and invalid request.
  for (const [status, code, expectedStatus, expectedPattern] of [
    [409, 'idempotency_conflict', 409, /Payment checkout conflicted/],
    [401, 'unauthorized', 503, /temporarily unavailable/],
    [403, 'account_blocked', 503, /temporarily unavailable/],
    [400, 'invalid_request', 503, /temporarily unavailable/],
    [400, 'amount_too_low', 503, /temporarily unavailable/],
  ]) {
    const s = await scenario(() => jsonResponse({ error: code, message: 'provider message that must not drive branching' }, { status }));
    try {
      await assert.rejects(
        s.wallet.createSubscriptionOrderResult('alice'),
        err => err.status === expectedStatus && err.providerCode === code && expectedPattern.test(err.message)
      );
      assert.equal(s.calls.length, 1);
      assert.deepEqual(s.sleeps, []);
      assert.equal(s.db.prepare('SELECT provider_error_code FROM khqrpay_attempts').get().provider_error_code, code);
    } finally {
      s.db.close();
    }
  }
});

test('HTTP checkout routes, removed top-up routes, success page assets, and Retry-After propagation', async t => {
  const modeState = { mode: 'ok', retryPhase: 0 };
  const calls = [];
  const sleeps = [];
  let count = 0;
  const fetchMock = async (url, options = {}) => {
    const body = JSON.parse(options.body);
    calls.push({ url: String(url), headers: options.headers, body });
    if (modeState.mode === 'retry') {
      return jsonResponse({ error: 'rate_limited', message: 'slow' }, { status: 429, headers: { 'retry-after': '120' } });
    }
    if (modeState.mode === 'quota') {
      return jsonResponse({ error: 'quota_exceeded', message: 'limit' }, { status: 402 });
    }
    if (modeState.mode === 'rate_then_ok') {
      modeState.retryPhase += 1;
      if (modeState.retryPhase === 1) {
        return jsonResponse({ error: 'rate_limited', message: 'slow' }, { status: 429, headers: { 'retry-after': '2' } });
      }
    }
    count += 1;
    return jsonResponse(
      makePayment(body.reference_id, {
        id: `pay_http_${count}`,
        qr_string: `QR_HTTP_${count}`,
        checkout_url: `https://pay.khqrpay.dev/checkout/http_${count}`,
      }),
      { status: 201 }
    );
  };

  const app = await start(
    createApp({
      dbPath: ':memory:',
      cmsOptions: { url: '', token: '' },
      paymentOptions: {
        secretKey: LIVE_KEY,
        webhookSecret: WEBHOOK_SECRET,
        fetch: fetchMock,
        sleep: async ms => {
          sleeps.push(ms);
        },
      },
    })
  );
  t.after(() => app.close());

  const a = client(app.url);
  const b = client(app.url);
  const guest = client(app.url);
  await a('/api/auth/register', { method: 'POST', data: { email: 'http-a@example.test', password: 'strong-password-12345' } });
  await b('/api/auth/register', { method: 'POST', data: { email: 'http-b@example.test', password: 'strong-password-12345' } });

  const subGuest = await guest('/api/subscription');
  assert.equal(subGuest.status, 200);
  assert.equal(subGuest.body.paymentsEnabled, true);
  assert.equal(subGuest.body.paymentMode, 'khqrpay');
  assert.deepEqual(subGuest.body.orders, []);

  assert.equal((await guest('/api/subscription/orders', { method: 'POST', data: {} })).status, 401);

  const created = await a('/api/subscription/orders', {
    method: 'POST',
    data: { planId: 'monthly-pass', amountCents: 1, currency: 'KHR' },
  });
  assert.equal(created.status, 201);
  assert.equal(created.headers.get('cache-control'), 'no-store');
  assert.equal(created.body.amountCents, 200);
  assert.equal(created.body.currency, 'USD');
  assert.equal(created.body.channel, 'khqrpay');
  assert.equal(created.body.legacy, false);
  assert.equal(created.body.status, 'pending');
  assert.equal(created.body.paymentId, 'pay_http_1');
  assert.equal(created.body.checkoutUrl, 'https://pay.khqrpay.dev/checkout/http_1');
  assert.equal(created.body.qrString, 'QR_HTTP_1');
  assert.equal(created.body.qrSvgUrl, 'https://khqrpay.dev/api/render/khqr/QR_HTTP_1.svg');
  assert.equal(created.body.reused, false);
  assert.equal(calls[0].headers.Authorization, `Bearer ${LIVE_KEY}`);
  assert.equal(calls[0].headers['Idempotency-Key'], `sdab_sub_${created.body.orderId}_a1`);
  assert.deepEqual(calls[0].body, {
    amount: '2.00',
    currency: 'USD',
    reference_id: created.body.orderId,
    metadata: { order_id: created.body.orderId, plan_id: 'monthly-pass' },
  });

  const again = await a('/api/subscription/orders', { method: 'POST', data: {} });
  assert.equal(again.status, 200);
  assert.equal(again.body.reused, true);
  assert.equal(again.body.orderId, created.body.orderId);
  assert.equal(again.body.paymentId, created.body.paymentId);
  assert.equal(calls.length, 1);

  const bobOrder = await b('/api/subscription/orders', { method: 'POST', data: {} });
  assert.equal(bobOrder.status, 201);
  assert.notEqual(bobOrder.body.orderId, created.body.orderId);

  assert.equal((await guest(`/api/subscription/orders/${created.body.orderId}`)).status, 401);
  assert.equal((await a(`/api/subscription/orders/${created.body.orderId}`)).status, 200);
  assert.equal((await a('/api/subscription/orders/missing-order')).status, 404);
  assert.equal((await b(`/api/subscription/orders/${created.body.orderId}`)).status, 404);
  assert.equal((await a(`/api/subscription/orders/${bobOrder.body.orderId}`)).status, 404);
  assert.equal((await a(`/api/subscription/orders/${created.body.orderId}`)).body.paymentId, 'pay_http_1');

  const subA = await a('/api/subscription');
  assert.equal(subA.status, 200);
  assert.equal(subA.body.orders.length, 1);
  assert.equal(subA.body.orders[0].orderId, created.body.orderId);
  assert.equal(subA.body.orders[0].qrString, 'QR_HTTP_1');
  assert.equal(subA.body.subscription.status, 'none');

  assert.equal((await a('/api/wallet')).status, 404);
  assert.equal(
    (await a('/api/purchases', { method: 'POST', data: { slug: 'lantern-at-dawn', chapter: 1, expectedPrice: 10 } })).status,
    404
  );
  assert.equal(subA.body.subscriptionPlan.eligibleBooks.some(b => 'bookPrice' in b || 'minPaidChapterPrice' in b || 'maxPaidChapterPrice' in b), false);
  assert.equal('coinRate' in subA.body.subscriptionPlan.pricingPolicy, false);
  assert.equal('preservesCoinBalancesAndPermanentPurchases' in subA.body.subscriptionPlan.refundPolicy, false);

  for (const body of [created.body, again.body, subA.body, subGuest.body]) {
    const text = JSON.stringify(body);
    assert.equal(text.includes(LIVE_KEY), false);
    assert.equal(text.includes(WEBHOOK_SECRET), false);
    assert.equal(text.includes('kp_live_'), false);
    assert.equal(text.includes('whsec_'), false);
    assert.equal(text.includes('sdab_sub_'), false);
  }

  // iOS-style success page and its assets are served with strict CSP.
  const successPage = await guest('/payment/success?order=' + encodeURIComponent(created.body.orderId));
  assert.equal(successPage.status, 200);
  assert.match(successPage.headers.get('content-type') || '', /text\/html/);
  assert.match(successPage.headers.get('content-security-policy') || '', /default-src 'self'/);
  const successHtml = successPage.body.toString('utf8');
  assert.match(successHtml, /<script src="\/success\.js" defer><\/script>/);
  assert.equal(/<script\b(?![^>]*\bsrc=)/i.test(successHtml), false);
  assert.match(successHtml, /href="\/success\.css"/);
  assert.match(successHtml, /src="\/assets\/icons\/favicon-v3\.svg"/);
  for (const path of ['/success.html', '/payment/success/', '/success.js', '/success.css']) {
    assert.equal((await guest(path)).status, 200, path);
  }
  const successJs = (await guest('/success.js')).body.toString('utf8');
  assert.match(successJs, /\/api\/subscription\/orders\//);
  assert.match(successJs, /\/api\/subscription\/orders"/);
  assert.match(successJs, /reference_id/);
  assert.equal(successJs.includes(LIVE_KEY), false);
  const redirectPage = await guest(
    '/payment/success?status=success&payment_id=pay_test_redirect&reference_id=' + encodeURIComponent(created.body.orderId)
  );
  assert.equal(redirectPage.status, 200);
  assert.match(redirectPage.body.toString('utf8'), /\/success\.js/);
  assert.match((await guest('/success.css')).headers.get('content-type') || '', /text\/css/);

  // HTTP error propagation: 429 + Retry-After header, then 402, then a short retry that succeeds.
  const e = client(app.url);
  await e('/api/auth/register', { method: 'POST', data: { email: 'http-e@example.test', password: 'strong-password-12345' } });

  modeState.mode = 'retry';
  const limited = await e('/api/subscription/orders', { method: 'POST', data: {} });
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get('retry-after'), '120');
  assert.match(limited.body.error, /Too many payment attempts/);
  assert.equal(limited.body.error.includes(LIVE_KEY), false);
  const errorOrderId = calls[2].body.reference_id;
  assert.equal(typeof errorOrderId, 'string');

  modeState.mode = 'quota';
  const quota = await e('/api/subscription/orders', { method: 'POST', data: {} });
  assert.equal(quota.status, 402);
  assert.equal(quota.headers.get('retry-after'), null);
  assert.match(quota.body.error, /Payment limit reached/);

  modeState.mode = 'rate_then_ok';
  const retried = await e('/api/subscription/orders', { method: 'POST', data: {} });
  assert.equal(retried.status, 201);
  assert.equal(retried.body.orderId, errorOrderId);
  assert.equal(retried.body.attemptNo, 3);
  assert.equal(retried.body.paymentId, 'pay_http_3');
  assert.deepEqual(sleeps, [2000]);
  const allKeys = calls.map(c => c.headers['Idempotency-Key']);
  assert.equal(allKeys[0], `sdab_sub_${created.body.orderId}_a1`);
  assert.equal(allKeys[1] !== allKeys[0], true); // Bob's isolated order
  assert.equal(allKeys[2], `sdab_sub_${errorOrderId}_a1`);
  assert.equal(allKeys[3], `sdab_sub_${errorOrderId}_a2`);
  assert.equal(allKeys[4], `sdab_sub_${errorOrderId}_a3`);
  assert.equal(allKeys[5], `sdab_sub_${errorOrderId}_a3`);
  assert.equal(allKeys[4], allKeys[5]);
});

test('disabled payment mode, removed top-up endpoints, and live-key enforcement in production and staging', async t => {
  assert.throws(
    () =>
      createApp({
        dbPath: ':memory:',
        origin: 'https://sdabnovel.com',
        production: true,
        paymentOptions: { secretKey: TEST_KEY },
      }),
    /live secret key/
  );
  assert.throws(
    () =>
      createApp({
        dbPath: ':memory:',
        paymentOptions: { staging: true, secretKey: TEST_KEY },
      }),
    /live secret key/
  );
  assert.throws(
    () => createApp({ dbPath: ':memory:', paymentOptions: { secretKey: 'not-valid' } }),
    /Invalid KHQRPay secret key/
  );

  const app = await start(
    createApp({
      dbPath: ':memory:',
      cmsOptions: { url: '', token: '' },
      paymentOptions: { secretKey: '', webhookSecret: '' },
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
  assert.deepEqual(sub.body.orders, []);
  assert.equal(sub.body.eligibleBooks.length, 1);
  assert.equal(sub.body.eligibleBooks[0].slug, 'lantern-at-dawn');

  assert.equal((await c('/api/wallet')).status, 404);
  assert.equal(
    (await c('/api/purchases', { method: 'POST', data: { slug: 'lantern-at-dawn', chapter: 1, expectedPrice: 10 } })).status,
    404
  );

  assert.equal((await c('/api/subscription/orders', { method: 'POST', data: {} })).status, 503);

  for (const path of [
    '/api/wallet/topups',
    '/api/wallet/topups/legacy-order/claim',
    '/api/wallet/topups/legacy-order/approve',
    '/api/subscription/orders/legacy-order/claim',
    '/api/subscription/orders/legacy-order/sandbox-settle',
    '/api/subscription/orders/legacy-order/approve',
    '/api/payment/webhook',
    '/api/purchases',
  ]) {
    const res = await c(path, { method: 'POST', data: {} });
    assert.equal(res.status, 404, path);
  }
  // The removed webhook route also does not exist without an Origin header.
  assert.equal((await fetch(app.url + '/api/payment/webhook', { method: 'POST', body: '{}' })).status, 403);
});

test('reopening a database preserves legacy top-up and subscription rows read-only and supports legacy refunds', async t => {
  const db = memoryDb(['alice', 'bob']);
  t.after(() => db.close());
  const seed = createWallet(db, { secretKey: '', webhookSecret: '' });
  assert.equal(seed.enabled, false);

  const now = Date.now();
  const periodEnd = now + 30 * 86400 * 1000;
  db.prepare('INSERT INTO wallets(user_id,balance) VALUES(?,?)').run('alice', 350);
  db.prepare("INSERT INTO wallet_ledger VALUES('l-legacy',?,350,350,'topup','payment:legacy-seed',?)").run('alice', now - 5000);
  db.prepare("INSERT INTO entitlements VALUES(?, 'premium-novel', 2, 60, ?)").run('alice', now - 4000);
  db.prepare(
    "INSERT INTO topup_orders(id,user_id,package_id,coins,amount_cents,status,provider_txn,checkout_url,created,paid_at) VALUES('top_legacy','alice','student',500,500,'paid','ABA-LEGACY-1','https://link.payway.com.kh/ABAPAYBF6119852',?,?)"
  ).run(now - 3000, now - 2500);
  db.prepare(
    "INSERT INTO topup_claims(order_id,transaction_ref,status,submitted_at,reviewed_at,reviewer,review_note) VALUES('top_legacy','ABA-LEGACY-1','approved',?,?,'legacy-staff','legacy approval')"
  ).run(now - 2800, now - 2600);
  db.prepare(
    "INSERT INTO topup_review_audit VALUES('t-audit','top_legacy','ABA-LEGACY-1','approved','legacy-staff','legacy approval',?)"
  ).run(now - 2600);
  db.prepare(
    "INSERT INTO subscription_orders(id,user_id,plan_id,amount_cents,currency,status,channel,merchant_id,provider_txn,checkout_url,period_start,period_end,created,paid_at) VALUES('sub_legacy','alice','monthly-pass',200,'USD','paid','payway-manual','', 'SUB-LEGACY-1','https://link.payway.com.kh/ABAPAYBF6119852',?,?,?,?)"
  ).run(now - 2000, periodEnd, now - 1900, now - 1800);
  db.prepare(
    "INSERT INTO subscription_claims(order_id,transaction_ref,status,submitted_at,reviewed_at,reviewer,review_note) VALUES('sub_legacy','SUB-LEGACY-1','approved',?,?,'legacy-staff','legacy pass approval')"
  ).run(now - 1700, now - 1600);
  db.prepare(
    "INSERT INTO subscriptions(user_id,plan_id,status,started_at,expires_at,revoked_at,last_order_id,updated_at) VALUES('alice','monthly-pass','active',?,?,NULL,'sub_legacy',?)"
  ).run(now - 1800, periodEnd, now - 1800);
  db.prepare(
    "INSERT INTO subscription_audit VALUES('sa-1','sub_legacy','alice','SUB-LEGACY-1','approved','legacy-staff','legacy pass approval',?,?,?)"
  ).run(now - 1800, periodEnd, now - 1600);

  // Reopen with the new wallet layer (creates only the new khqrpay_* tables).
  const wallet = createWallet(db, { secretKey: '', webhookSecret: '' });
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM topup_orders').get().n, 1);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM topup_claims').get().n, 1);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM topup_review_audit').get().n, 1);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM subscription_orders').get().n, 1);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM subscriptions').get().n, 1);
  assert.equal(db.prepare('SELECT status FROM topup_orders WHERE id=?').get('top_legacy').status, 'paid');

  assert.equal('snapshot' in wallet, false);
  assert.equal('purchase' in wallet, false);
  assert.equal('owned' in wallet, false);
  assert.equal(db.prepare('SELECT balance FROM wallets WHERE user_id=?').get('alice').balance, 350);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM wallet_ledger').get().n, 1);
  assert.equal(wallet.getSubscription('alice').active, true);
  assert.equal(wallet.canAccess('alice', 'premium-novel', 2), true);
  const legacyBook = { slug: 'premium-novel', chapters: [{ no: 1, paid: false }, { no: 2, paid: true }, { no: 3, paid: true }] };
  const legacyAccess = wallet.access('alice', legacyBook);
  assert.equal('bookOwned' in legacyAccess, false);
  assert.equal('bookPrice' in legacyAccess, false);
  assert.deepEqual(legacyAccess.chapters, [
    { no: 1, unlocked: true, viaPass: false },
    { no: 2, unlocked: true, viaPass: false },
    { no: 3, unlocked: true, viaPass: true },
  ]);

  const orders = wallet.listSubscriptionOrders('alice');
  assert.equal(orders.length, 1);
  assert.equal(orders[0].orderId, 'sub_legacy');
  assert.equal(orders[0].legacy, true);
  assert.equal(orders[0].channel, 'payway-manual');
  assert.equal(orders[0].status, 'paid');
  assert.equal(orders[0].paymentId, 'SUB-LEGACY-1');
  assert.equal(orders[0].checkoutUrl, null);
  assert.equal(orders[0].qrString, null);
  assert.equal(orders[0].subscription.active, true);
  assert.equal(wallet.getSubscriptionOrder('alice', 'sub_legacy').legacy, true);
  assert.equal(wallet.getSubscriptionOrder('bob', 'sub_legacy'), null);

  const summary = wallet.summary();
  assert.equal(summary.legacyTopupOrders, 1);
  assert.equal(summary.legacyTopupPendingClaims, 0);
  assert.equal(summary.legacySubscriptionOrders, 1);
  assert.equal(summary.legacySubscriptionPendingClaims, 0);
  assert.equal(summary.permanentEntitlements, 1);
  assert.equal(summary.walletBalanceTotalCoins, 350);
  assert.equal(JSON.stringify(summary).includes('ABA-LEGACY-1'), true); // legacy audit visible to operator summary only
  assert.equal(JSON.stringify(wallet.subscriptionSnapshot('alice', [legacyBook])).includes('ABA-LEGACY-1'), false);

  // Legacy orders are read-only: a new checkout cannot reuse their ID.
  let providerCalls = 0;
  const enabled = createWallet(db, {
    secretKey: LIVE_KEY,
    webhookSecret: WEBHOOK_SECRET,
    fetch: async () => {
      providerCalls += 1;
      throw new Error('provider must not be called for legacy orders');
    },
  });
  await assert.rejects(
    enabled.createSubscriptionOrderResult('alice', { orderId: 'sub_legacy' }),
    err => err.status === 409 && /legacy order is read-only/.test(err.message)
  );
  assert.equal(providerCalls, 0);

  // Refunding the legacy order revokes only the pass; legacy rows and permanent entitlement remain read-only.
  const refund = wallet.refundOrder({
    orderId: 'sub_legacy',
    reviewer: 'ops-staff',
    note: 'Legacy order refunded to original method',
  });
  assert.equal(refund.ok, true);
  assert.equal(refund.duplicate, false);
  assert.equal(refund.order.status, 'refunded');
  assert.equal(refund.order.legacy, true);
  assert.equal(refund.subscription.status, 'revoked');
  assert.equal(refund.subscription.active, false);
  assert.equal(wallet.refundOrder({ orderId: 'sub_legacy', reviewer: 'ops-staff', note: 'Duplicate refund request' }).duplicate, true);
  assert.equal(db.prepare('SELECT balance FROM wallets WHERE user_id=?').get('alice').balance, 350);
  assert.equal(wallet.canAccess('alice', 'premium-novel', 2), true);
  assert.equal(wallet.hasActiveSubscription('alice'), false);
  assert.deepEqual(wallet.access('alice', legacyBook).chapters, [
    { no: 1, unlocked: true, viaPass: false },
    { no: 2, unlocked: true, viaPass: false },
    { no: 3, unlocked: false, viaPass: false },
  ]);
  assert.equal(db.prepare('SELECT status FROM topup_orders WHERE id=?').get('top_legacy').status, 'paid');
  assert.equal(db.prepare('SELECT status FROM subscription_claims WHERE order_id=?').get('sub_legacy').status, 'approved');
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM subscription_audit WHERE action='refunded'").get().n, 1);
  assert.throws(() => db.exec('DELETE FROM subscription_audit'), /Append-only audit/);
  assert.throws(() => db.exec('DELETE FROM topup_review_audit'), /Append-only audit/);
});
