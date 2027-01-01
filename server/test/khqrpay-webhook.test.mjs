import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createWallet, addUtcCalendarMonth, EXPIRY_REREAD_GRACE_MS } from '../wallet.mjs';
import {
  LIVE_KEY,
  TEST_KEY,
  WEBHOOK_SECRET,
  jsonResponse,
  makePayment,
  makeEvent,
  signWebhook,
} from './khqrpay-test-utils.mjs';

function memoryDb(users = ['alice', 'bob', 'carol', 'dave']) {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE users(id TEXT PRIMARY KEY);');
  for (const id of users) db.prepare('INSERT INTO users VALUES(?)').run(id);
  return db;
}

function createHarness({
  users = ['alice', 'bob', 'carol', 'dave'],
  secretKey = LIVE_KEY,
  webhookSecret = WEBHOOK_SECRET,
  createHandler = null,
  retrieveHandler = null,
} = {}) {
  const db = memoryDb(users);
  const clock = { now: Date.UTC(2025, 0, 31, 10, 0, 0) };
  const calls = [];
  const sleeps = [];
  const providerPayments = new Map();
  let createCount = 0;
  const fetchMock = async (url, options = {}) => {
    const urlStr = String(url);
    const method = options.method || 'GET';
    const body = options.body ? JSON.parse(options.body) : undefined;
    calls.push({ url: urlStr, method, headers: options.headers || {}, body });
    if (method === 'POST' && urlStr === 'https://khqrpay.dev/v1/payments') {
      createCount += 1;
      const id = `pay_live_${createCount}`;
      let p = makePayment(body.reference_id, {
        __now: clock.now,
        id,
        qr_string: `QR_${createCount}`,
        checkout_url: `https://pay.khqrpay.dev/checkout/chk_${createCount}`,
        ...(secretKey === TEST_KEY ? { livemode: false } : {}),
      });
      if (createHandler) p = createHandler(p, { count: createCount, body, clock }) || p;
      providerPayments.set(id, p);
      return jsonResponse(p, { status: 201 });
    }
    const match = /^https:\/\/khqrpay\.dev\/v1\/payments\/([^/?]+)$/.exec(urlStr);
    if (method === 'GET' && match) {
      const id = decodeURIComponent(match[1]);
      if (retrieveHandler) {
        const result = await retrieveHandler(id, { providerPayments, clock, calls, getCalls: calls.filter(c => c.method === 'GET') });
        if (result instanceof Response) return result;
        if (result !== undefined) return jsonResponse(result);
      }
      const p = providerPayments.get(id);
      if (!p) return jsonResponse({ error: 'payment_not_found', message: 'not found' }, { status: 404 });
      return jsonResponse(p);
    }
    throw new Error(`Unexpected KHQRPay call: ${method} ${urlStr}`);
  };
  const wallet = createWallet(db, {
    secretKey,
    webhookSecret,
    fetch: fetchMock,
    now: () => clock.now,
    sleep: async ms => {
      sleeps.push(ms);
    },
  });
  async function orderFor(userId) {
    const res = await wallet.createSubscriptionOrderResult(userId);
    assert.equal(res.statusCode, 201);
    const base = providerPayments.get(res.payload.paymentId);
    assert(base, 'provider payment fixture exists');
    return { order: res.payload, base };
  }
  function deliver(eventOrRaw, opts = {}) {
    const signed = signWebhook(eventOrRaw, {
      secret: opts.secret ?? WEBHOOK_SECRET,
      t: opts.t ?? Math.floor(clock.now / 1000),
    });
    return wallet.handleWebhook(signed.raw, opts.headers ?? signed.headers);
  }
  return { db, wallet, clock, calls, sleeps, providerPayments, orderFor, deliver };
}

test('webhook verification checks the raw body with the full whsec_ secret and a fresh signature timestamp', async t => {
  const h = createHarness({ users: ['alice'] });
  t.after(() => h.db.close());
  const { order, base } = await h.orderFor('alice');

  const unconfigured = createWallet(h.db, { secretKey: '', webhookSecret: '' });
  assert.throws(
    () => unconfigured.handleWebhook('{}', { 'x-khqrpay-signature': 't=1,v1=' + '0'.repeat(64) }),
    err => err.status === 400 && /not configured/.test(err.message)
  );

  const unknownEvent = makeEvent('payment.scanned', makePayment('unknown-ref', { id: 'pay_unknown_sig', status: 'scanned' }));
  const nowSec = Math.floor(h.clock.now / 1000);
  const validSigned = signWebhook(unknownEvent, { t: nowSec });

  // Reject missing, malformed, and wrong signatures without inserting events.
  const rejections = [
    ['missing header', validSigned.raw, {}],
    ['empty header', validSigned.raw, { 'x-khqrpay-signature': '' }],
    ['malformed header', validSigned.raw, { 'x-khqrpay-signature': 'not-a-signature' }],
    ['missing v1', validSigned.raw, { 'x-khqrpay-signature': `t=${nowSec}` }],
    ['bad timestamp', validSigned.raw, { 'x-khqrpay-signature': `t=abc,v1=${'0'.repeat(64)}` }],
    ['short hex', validSigned.raw, { 'x-khqrpay-signature': `t=${nowSec},v1=abcd` }],
    ['wrong signature', validSigned.raw, signWebhook(unknownEvent, { secret: 'whsec_wrong_secret_with-dash_underscore-1234567890', t: nowSec }).headers],
    ['stripped whsec_ prefix', validSigned.raw, signWebhook(unknownEvent, { secret: WEBHOOK_SECRET.replace(/^whsec_/, ''), t: nowSec }).headers],
    ['tampered raw body', validSigned.raw.replace('pay_unknown_sig', 'pay_tampered_sig'), validSigned.headers],
    ['old timestamp 301s', validSigned.raw, signWebhook(unknownEvent, { t: nowSec - 301 }).headers],
    ['future timestamp 301s', validSigned.raw, signWebhook(unknownEvent, { t: nowSec + 301 }).headers],
  ];
  for (const [label, raw, headers] of rejections) {
    assert.throws(
      () => h.wallet.handleWebhook(raw, headers),
      err => err.status === 400 && !err.message.includes(WEBHOOK_SECRET) && !err.message.includes(LIVE_KEY),
      label
    );
  }

  // Signed non-JSON and structurally invalid payloads are rejected.
  const nonJson = signWebhook('not json at all', { t: nowSec });
  assert.throws(() => h.wallet.handleWebhook(nonJson.raw, nonJson.headers), err => err.status === 400);
  for (const raw of ['[]', 'null', '{}', JSON.stringify({ id: 'evt_bad', type: 'payment.completed', livemode: true, created: new Date().toISOString(), data: {} })]) {
    const signedRaw = signWebhook(raw, { t: nowSec });
    assert.throws(() => h.wallet.handleWebhook(signedRaw.raw, signedRaw.headers), err => err.status === 400, raw);
  }
  const wrongShape = makeEvent('payment.completed', { ...base, status: 'paid', amount: 2, reference_id: order.orderId });
  assert.throws(() => h.deliver(wrongShape), err => err.status === 400);
  assert.equal(h.db.prepare('SELECT COUNT(*) AS n FROM khqrpay_webhook_events').get().n, 0);

  // Fresh signatures pass at the 5-minute boundary; old timestamps fail regardless of event.created.
  for (const delta of [-300, 300]) {
    const evt = makeEvent('payment.scanned', makePayment('unknown-ref', { id: `pay_unknown_${delta}`, status: 'scanned' }));
    const res = h.deliver(evt, { t: nowSec + delta });
    assert.deepEqual(res, { ok: true, duplicate: false, outcome: 'ignored_unknown_payment' });
  }
  const oldCreated = makeEvent('payment.scanned', makePayment('unknown-ref', { id: 'pay_unknown_old_created', status: 'scanned' }), {
    created: '2020-01-01T00:00:00.000Z',
  });
  assert.equal(h.deliver(oldCreated).outcome, 'ignored_unknown_payment');
  const staleSignature = makeEvent('payment.scanned', makePayment('unknown-ref', { id: 'pay_unknown_stale_t', status: 'scanned' }), {
    created: new Date(h.clock.now).toISOString(),
  });
  assert.throws(() => h.deliver(staleSignature, { t: nowSec - 301 }), err => err.status === 400);
  assert.equal(h.db.prepare('SELECT COUNT(*) AS n FROM khqrpay_webhook_events').get().n, 3);
});

test('verified completion fulfils exactly once; duplicate deliveries no-op and storage failures roll back for retry', async t => {
  const h = createHarness({ users: ['alice', 'bob'] });
  t.after(() => h.db.close());
  const alice = await h.orderFor('alice');
  const bob = await h.orderFor('bob');

  const paid = {
    ...alice.base,
    status: 'paid',
    approved_at: new Date(h.clock.now).toISOString(),
    reference_id: alice.order.orderId,
  };
  const event = makeEvent('payment.completed', paid, { id: 'evt_alice_completed_1' });
  const first = h.deliver(event);
  assert.deepEqual(first, { ok: true, duplicate: false, outcome: 'fulfilled' });
  assert.equal(JSON.stringify(first).includes(WEBHOOK_SECRET), false);

  const expectedEnd = addUtcCalendarMonth(h.clock.now, 1);
  const orderRow = h.db.prepare('SELECT * FROM khqrpay_orders WHERE id=?').get(alice.order.orderId);
  const attempt = h.db.prepare('SELECT * FROM khqrpay_attempts WHERE order_id=?').get(alice.order.orderId);
  assert.equal(orderRow.status, 'paid');
  assert.equal(orderRow.paid_payment_id, alice.order.paymentId);
  assert.equal(orderRow.paid_attempt_id, attempt.id);
  assert.equal(orderRow.period_start, h.clock.now);
  assert.equal(orderRow.period_end, expectedEnd);
  assert.equal(orderRow.paid_at, h.clock.now);
  assert.equal(attempt.status, 'paid');
  assert.equal(attempt.provider_status, 'paid');
  assert.equal(attempt.paid_at, h.clock.now);
  assert.equal(attempt.expiry_check_due, null);
  assert.equal(attempt.late, 0);
  const sub = h.wallet.getSubscription('alice');
  assert.equal(sub.active, true);
  assert.equal(sub.status, 'active');
  assert.equal(sub.expiresAt, expectedEnd);
  assert.equal(h.db.prepare("SELECT COUNT(*) AS n FROM khqrpay_order_audit WHERE order_id=? AND action='settled'").get(alice.order.orderId).n, 1);
  const eventRow = h.db.prepare('SELECT * FROM khqrpay_webhook_events WHERE id=?').get('evt_alice_completed_1');
  assert.equal(eventRow.outcome, 'fulfilled');
  assert.equal(eventRow.livemode, 1);
  assert.equal(eventRow.is_test, 0);
  assert.equal(eventRow.processed_at, h.clock.now);

  // Same event id: idempotent no-op.
  const duplicate = h.deliver(event);
  assert.deepEqual(duplicate, { ok: true, duplicate: true, outcome: 'duplicate' });
  assert.equal(h.wallet.getSubscription('alice').expiresAt, expectedEnd);
  assert.equal(h.db.prepare("SELECT COUNT(*) AS n FROM khqrpay_order_audit WHERE order_id=? AND action='settled'").get(alice.order.orderId).n, 1);
  assert.equal(h.db.prepare('SELECT COUNT(*) AS n FROM khqrpay_webhook_events WHERE id=?').get('evt_alice_completed_1').n, 1);

  // Same payment, new event id: recognised as a duplicate, still no extra month.
  const duplicatePayment = h.deliver(makeEvent('payment.completed', paid, { id: 'evt_alice_completed_2' }));
  assert.deepEqual(duplicatePayment, { ok: true, duplicate: false, outcome: 'duplicate_payment' });
  assert.equal(h.wallet.getSubscription('alice').expiresAt, expectedEnd);
  assert.equal(h.db.prepare("SELECT COUNT(*) AS n FROM khqrpay_order_audit WHERE order_id=? AND action='settled'").get(alice.order.orderId).n, 1);

  // Simulate a storage error while committing Bob's fulfilment: everything rolls back and KHQRPay can retry.
  h.db.exec("CREATE TRIGGER fail_paid_update BEFORE UPDATE ON khqrpay_attempts WHEN NEW.status='paid' BEGIN SELECT RAISE(ABORT, 'simulated disk failure'); END;");
  const bobPaid = {
    ...bob.base,
    status: 'paid',
    approved_at: new Date(h.clock.now).toISOString(),
    reference_id: bob.order.orderId,
  };
  const bobEvent = makeEvent('payment.completed', bobPaid, { id: 'evt_bob_completed_1' });
  const originalError = console.error;
  console.error = () => {};
  try {
    assert.throws(
      () => h.deliver(bobEvent),
      err => err.status === 503 && /Webhook processing failed/.test(err.message)
    );
  } finally {
    console.error = originalError;
  }
  assert.equal(h.db.prepare('SELECT COUNT(*) AS n FROM khqrpay_webhook_events WHERE id=?').get('evt_bob_completed_1').n, 0);
  assert.equal(h.db.prepare('SELECT status FROM khqrpay_orders WHERE id=?').get(bob.order.orderId).status, 'pending');
  assert.equal(h.wallet.getSubscription('bob').active, false);
  assert.equal(h.db.prepare("SELECT COUNT(*) AS n FROM khqrpay_order_audit WHERE order_id=? AND action='settled'").get(bob.order.orderId).n, 0);
  assert.equal(h.db.prepare('SELECT status FROM khqrpay_attempts WHERE order_id=?').get(bob.order.orderId).status, 'pending');

  h.db.exec('DROP TRIGGER fail_paid_update;');
  const retried = h.deliver(bobEvent);
  assert.deepEqual(retried, { ok: true, duplicate: false, outcome: 'fulfilled' });
  assert.equal(h.db.prepare('SELECT status FROM khqrpay_orders WHERE id=?').get(bob.order.orderId).status, 'paid');
  assert.equal(h.wallet.getSubscription('bob').active, true);
  assert.equal(h.db.prepare("SELECT COUNT(*) AS n FROM khqrpay_order_audit WHERE order_id=? AND action='settled'").get(bob.order.orderId).n, 1);
});

test('wrong mode, dashboard test events, payment-link references, and unknown events never fulfil', async t => {
  const h = createHarness({ users: ['alice', 'bob', 'carol', 'dave'] });
  t.after(() => h.db.close());
  const alice = await h.orderFor('alice');
  const bob = await h.orderFor('bob');
  const carol = await h.orderFor('carol');

  const alicePaid = { ...alice.base, status: 'paid', approved_at: new Date(h.clock.now).toISOString(), reference_id: alice.order.orderId };

  // Wrong livemode and dashboard test events are acknowledged 2xx and change nothing.
  const wrongMode = makeEvent('payment.completed', alicePaid, { id: 'evt_wrong_mode', livemode: false });
  assert.deepEqual(h.deliver(wrongMode), { ok: true, duplicate: false, outcome: 'ignored_mode' });
  const testFlag = makeEvent('payment.completed', alicePaid, { id: 'evt_test_flag', livemode: true, test: true });
  assert.deepEqual(h.deliver(testFlag), { ok: true, duplicate: false, outcome: 'ignored_mode' });
  const dashboardTest = makeEvent('payment.completed', alicePaid, { id: 'evt_dash_test', livemode: false, test: true });
  assert.deepEqual(h.deliver(dashboardTest), { ok: true, duplicate: false, outcome: 'ignored_mode' });
  assert.equal(h.wallet.getSubscription('alice').active, false);
  assert.equal(h.db.prepare('SELECT status FROM khqrpay_orders WHERE id=?').get(alice.order.orderId).status, 'pending');

  // Payment-link payments are ignored whether they match an attempt or not.
  const linkAttempt = makeEvent('payment.completed', { ...alicePaid, reference_id: 'link:abc123' }, { id: 'evt_link_attempt' });
  assert.deepEqual(h.deliver(linkAttempt), { ok: true, duplicate: false, outcome: 'ignored_link' });
  const linkUnknown = makeEvent('payment.completed', makePayment('link:xyz789', { id: 'pay_link_unknown', status: 'paid' }), { id: 'evt_link_unknown' });
  assert.deepEqual(h.deliver(linkUnknown), { ok: true, duplicate: false, outcome: 'ignored_link' });
  assert.equal(h.wallet.getSubscription('alice').active, false);
  assert.equal(h.db.prepare('SELECT COUNT(*) AS n FROM khqrpay_review_flags').get().n, 0);

  // Unknown event types are acknowledged and stored without changing state.
  const unknownType = makeEvent('customer.created', { ...bob.base, status: 'paid', reference_id: bob.order.orderId }, { id: 'evt_unknown_type' });
  assert.deepEqual(h.deliver(unknownType), { ok: true, duplicate: false, outcome: 'ignored_event_type' });
  assert.equal(h.db.prepare('SELECT status FROM khqrpay_orders WHERE id=?').get(bob.order.orderId).status, 'pending');

  // Unknown non-completed events are ignored silently.
  for (const type of ['payment.scanned', 'payment.expired', 'payment.failed']) {
    const evt = makeEvent(type, makePayment('unknown-ref', { id: `pay_unknown_${type}`, status: type.split('.')[1] }));
    assert.deepEqual(h.deliver(evt), { ok: true, duplicate: false, outcome: 'ignored_unknown_payment' });
  }
  assert.equal(h.db.prepare('SELECT COUNT(*) AS n FROM khqrpay_review_flags').get().n, 0);

  // Unknown completed payment is flagged for manual review, never fulfilled.
  const missingOrder = makeEvent(
    'payment.completed',
    makePayment('not-our-order', { id: 'pay_unknown_completed', status: 'paid' }),
    { id: 'evt_missing_order' }
  );
  assert.deepEqual(h.deliver(missingOrder), { ok: true, duplicate: false, outcome: 'flagged_missing_order' });
  const missingFlag = h.db.prepare("SELECT * FROM khqrpay_review_flags WHERE payment_id='pay_unknown_completed'").get();
  assert.equal(missingFlag.reason, 'missing_order');
  assert.equal(missingFlag.order_id, null);
  assert.equal(missingFlag.status, 'open');
  assert.equal(JSON.parse(missingFlag.details_json).receivedReference, 'not-our-order');

  // Existing order reference but a different payment id is flagged, never fulfilled.
  const idMismatch = makeEvent(
    'payment.completed',
    makePayment(carol.order.orderId, { id: 'pay_unknown_for_carol', status: 'paid' }),
    { id: 'evt_payment_id_mismatch' }
  );
  assert.deepEqual(h.deliver(idMismatch), { ok: true, duplicate: false, outcome: 'flagged_payment_id_mismatch' });
  const mismatchFlag = h.db.prepare("SELECT * FROM khqrpay_review_flags WHERE payment_id='pay_unknown_for_carol'").get();
  assert.equal(mismatchFlag.reason, 'payment_id_mismatch');
  assert.equal(mismatchFlag.order_id, carol.order.orderId);
  assert.equal(h.db.prepare('SELECT status FROM khqrpay_orders WHERE id=?').get(carol.order.orderId).status, 'pending');
  assert.equal(h.wallet.getSubscription('carol').active, false);

  // A payment created with a test key can never be fulfilled by either livemode.
  const testHarness = createHarness({ users: ['tester'], secretKey: TEST_KEY });
  t.after(() => testHarness.db.close());
  const tester = await testHarness.orderFor('tester');
  const testAttempt = testHarness.db.prepare('SELECT livemode FROM khqrpay_attempts WHERE order_id=?').get(tester.order.orderId);
  assert.equal(testAttempt.livemode, 0);
  const fakeLive = makeEvent('payment.completed', { ...tester.base, status: 'paid', livemode: true, reference_id: tester.order.orderId }, { livemode: true });
  assert.deepEqual(testHarness.deliver(fakeLive), { ok: true, duplicate: false, outcome: 'ignored_mode' });
  assert.equal(testHarness.wallet.getSubscription('tester').active, false);
  assert.equal(testHarness.db.prepare('SELECT status FROM khqrpay_orders WHERE id=?').get(tester.order.orderId).status, 'pending');
});

test('completed events verify status, reference, and requested total (including KHR settlement) and flag mismatches', async t => {
  const users = Array.from({ length: 14 }, (_, i) => `u${i}`);
  const h = createHarness({ users });
  t.after(() => h.db.close());

  async function caseFor(index) {
    const { order, base } = await h.orderFor(users[index]);
    const paid = {
      ...base,
      status: 'paid',
      approved_at: new Date(h.clock.now).toISOString(),
      reference_id: order.orderId,
    };
    return { order, base, paid };
  }
  function eventFor(paid, overrides = {}) {
    return makeEvent('payment.completed', { ...paid, ...overrides });
  }

  // 1. Requested amount mismatch.
  {
    const c = await caseFor(0);
    const res = h.deliver(eventFor(c.paid, { requested_amount: '1.99', amount: '1.99' }));
    assert.deepEqual(res, { ok: true, duplicate: false, outcome: 'flagged_amount_mismatch' });
    const flag = h.db.prepare("SELECT * FROM khqrpay_review_flags WHERE payment_id=? AND reason='amount_mismatch'").get(c.order.paymentId);
    assert(flag);
    assert.equal(flag.order_id, c.order.orderId);
    assert.equal(JSON.parse(flag.details_json).received.requested_amount, '1.99');
    assert.equal(h.db.prepare('SELECT status FROM khqrpay_orders WHERE id=?').get(c.order.orderId).status, 'pending');
  }
  // 2. Requested currency mismatch (KHR requested instead of USD).
  {
    const c = await caseFor(1);
    const res = h.deliver(eventFor(c.paid, {
      requested_amount: '2.00',
      requested_currency: 'KHR',
      amount: '8000',
      currency: 'KHR',
      settlement_amount: '8000',
      settlement_currency: 'KHR',
    }));
    assert.equal(res.outcome, 'flagged_amount_mismatch');
    assert.equal(h.db.prepare('SELECT status FROM khqrpay_orders WHERE id=?').get(c.order.orderId).status, 'pending');
  }
  // 3. Old payment without requested_* fields falls back to amount/currency, rejecting KHR link amounts.
  {
    const c = await caseFor(2);
    const fallback = { ...c.paid, amount: '2.00', currency: 'KHR' };
    delete fallback.requested_amount;
    delete fallback.requested_currency;
    const res = h.deliver(eventFor(fallback));
    assert.equal(res.outcome, 'flagged_amount_mismatch');
  }
  // 4. Old payment with null requested fields and USD amount is accepted.
  {
    const c = await caseFor(3);
    const fallback = { ...c.paid, requested_amount: null, requested_currency: null, amount: '2.00', currency: 'USD' };
    const res = h.deliver(eventFor(fallback));
    assert.deepEqual(res, { ok: true, duplicate: false, outcome: 'fulfilled' });
    assert.equal(h.db.prepare('SELECT status FROM khqrpay_orders WHERE id=?').get(c.order.orderId).status, 'paid');
  }
  // 5. Old payment with requested fields omitted entirely is accepted when USD amount matches.
  {
    const c = await caseFor(4);
    const fallback = { ...c.paid, amount: '2.00', currency: 'USD' };
    delete fallback.requested_amount;
    delete fallback.requested_currency;
    const res = h.deliver(eventFor(fallback));
    assert.deepEqual(res, { ok: true, duplicate: false, outcome: 'fulfilled' });
  }
  // 6. Invalid amount formatting is rejected.
  {
    const c = await caseFor(5);
    const fallback = { ...c.paid, amount: '2', currency: 'USD' };
    delete fallback.requested_amount;
    delete fallback.requested_currency;
    const res = h.deliver(eventFor(fallback));
    assert.equal(res.outcome, 'flagged_amount_mismatch');
  }
  // 7. KHR-linked ABA account: payer pays 8,000 KHR, requested total is $2.00 USD.
  {
    const c = await caseFor(6);
    const res = h.deliver(eventFor(c.paid, {
      amount: '8000',
      currency: 'KHR',
      requested_amount: '2.00',
      requested_currency: 'USD',
      settlement_amount: '8000',
      settlement_currency: 'KHR',
      conversion_rate: 4000,
    }));
    assert.deepEqual(res, { ok: true, duplicate: false, outcome: 'fulfilled' });
    const stored = h.wallet.getSubscriptionOrder(users[6], c.order.orderId);
    assert.equal(stored.status, 'paid');
    assert.equal(stored.requestedAmount, '2.00');
    assert.equal(stored.requestedCurrency, 'USD');
    assert.equal(stored.settlementAmount, '8000');
    assert.equal(stored.settlementCurrency, 'KHR');
    assert.equal(stored.conversionRate, 4000);
    const row = h.db.prepare('SELECT * FROM khqrpay_attempts WHERE order_id=?').get(c.order.orderId);
    assert.equal(row.amount, '8000');
    assert.equal(row.currency, 'KHR');
    assert.equal(row.requested_amount, '2.00');
    assert.equal(row.requested_currency, 'USD');
    assert.equal(row.conversion_rate, 4000);
  }
  // 8. Reference mismatch is flagged even when the payment id matches.
  {
    const c = await caseFor(7);
    const res = h.deliver(eventFor(c.paid, { reference_id: 'someone-else' }));
    assert.deepEqual(res, { ok: true, duplicate: false, outcome: 'flagged_order_mismatch' });
    const flag = h.db.prepare("SELECT * FROM khqrpay_review_flags WHERE payment_id=? AND reason='order_mismatch'").get(c.order.paymentId);
    assert(flag);
    assert.equal(flag.order_id, c.order.orderId);
    assert.equal(JSON.parse(flag.details_json).receivedReference, 'someone-else');
    assert.equal(h.db.prepare('SELECT status FROM khqrpay_orders WHERE id=?').get(c.order.orderId).status, 'pending');
  }
  // 9. payment.completed with a non-paid status is flagged, never fulfilled.
  {
    const c = await caseFor(8);
    const res = h.deliver(eventFor(c.paid, { status: 'scanned' }));
    assert.deepEqual(res, { ok: true, duplicate: false, outcome: 'flagged_status_mismatch' });
    assert(h.db.prepare("SELECT 1 FROM khqrpay_review_flags WHERE payment_id=? AND reason='status_mismatch'").get(c.order.paymentId));
    assert.equal(h.db.prepare('SELECT status FROM khqrpay_orders WHERE id=?').get(c.order.orderId).status, 'pending');
  }
  // 10. Requested total wins over settlement amount when requested fields are present.
  {
    const c = await caseFor(9);
    const res = h.deliver(eventFor(c.paid, { amount: '3.00', currency: 'USD', settlement_amount: '3.00', settlement_currency: 'USD' }));
    assert.deepEqual(res, { ok: true, duplicate: false, outcome: 'fulfilled' });
  }
  // 11. Provider late flag records a late completion.
  {
    const c = await caseFor(10);
    const res = h.deliver(eventFor(c.paid, { late: true }));
    assert.deepEqual(res, { ok: true, duplicate: false, outcome: 'fulfilled_late' });
    assert.equal(h.db.prepare('SELECT late FROM khqrpay_attempts WHERE order_id=?').get(c.order.orderId).late, 1);
    const audit = h.db.prepare("SELECT note FROM khqrpay_order_audit WHERE order_id=? AND action='settled'").get(c.order.orderId);
    assert.match(audit.note, /Late verified payment/);
  }
  // 12. Completion after expires_at is recorded as late even without the provider flag.
  {
    const c = await caseFor(11);
    h.clock.now = new Date(c.base.expires_at).getTime() + 60 * 1000;
    const res = h.deliver(eventFor(c.paid));
    assert.deepEqual(res, { ok: true, duplicate: false, outcome: 'fulfilled_late' });
    assert.equal(h.db.prepare('SELECT late FROM khqrpay_attempts WHERE order_id=?').get(c.order.orderId).late, 1);
    assert.equal(h.wallet.getSubscription(users[11]).active, true);
  }
});

test('paid, cancelled, held, refunded, expired, scanned, failed, and monitoring-gap transitions keep fulfilment rules', async t => {
  const h = createHarness({ users: ['paid1', 'hold1', 'cancel1', 'refund1', 'late1', 'late2', 'gap1'] });
  t.after(() => h.db.close());

  // Duplicate/second payment detection and terminal paid protection.
  {
    const { order, base } = await h.orderFor('paid1');
    const failed = h.deliver(makeEvent('payment.failed', { ...base, status: 'failed' }));
    assert.equal(failed.outcome, 'recorded_failed');
    assert.equal(h.db.prepare('SELECT status FROM khqrpay_attempts WHERE order_id=?').get(order.orderId).status, 'failed');
    assert.equal(h.db.prepare('SELECT status FROM khqrpay_orders WHERE id=?').get(order.orderId).status, 'pending');

    const retry = await h.wallet.createSubscriptionOrderResult('paid1');
    assert.equal(retry.statusCode, 201);
    assert.equal(retry.payload.orderId, order.orderId);
    assert.equal(retry.payload.attemptNo, 2);
    const attempt2Base = h.providerPayments.get(retry.payload.paymentId);
    const paid2 = { ...attempt2Base, status: 'paid', approved_at: new Date(h.clock.now).toISOString(), reference_id: order.orderId };

    const fulfilled = h.deliver(makeEvent('payment.completed', { ...paid2, late: false }, { id: 'evt_paid1_attempt2' }));
    assert.deepEqual(fulfilled, { ok: true, duplicate: false, outcome: 'fulfilled' });
    const expires = h.wallet.getSubscription('paid1').expiresAt;
    assert.equal(expires, addUtcCalendarMonth(h.clock.now, 1));
    const settledCount = () =>
      h.db.prepare("SELECT COUNT(*) AS n FROM khqrpay_order_audit WHERE order_id=? AND action='settled'").get(order.orderId).n;
    assert.equal(settledCount(), 1);

    // A second payment for the same order is flagged and never grants another month.
    const second = h.deliver(makeEvent('payment.completed', {
      ...base,
      status: 'paid',
      approved_at: new Date(h.clock.now).toISOString(),
      reference_id: order.orderId,
    }));
    assert.deepEqual(second, { ok: true, duplicate: false, outcome: 'flagged_second_payment' });
    const secondFlag = h.db.prepare("SELECT * FROM khqrpay_review_flags WHERE payment_id=? AND reason='second_payment'").get(order.paymentId);
    assert(secondFlag);
    assert.equal(secondFlag.order_id, order.orderId);
    assert.equal(JSON.parse(secondFlag.details_json).existingPaymentId, retry.payload.paymentId);
    assert.equal(h.wallet.getSubscription('paid1').expiresAt, expires);
    assert.equal(settledCount(), 1);

    // Later scanned/expired/failed events never undo paid.
    for (const type of ['payment.scanned', 'payment.expired', 'payment.failed']) {
      const res = h.deliver(makeEvent(type, {
        ...paid2,
        status: type.split('.')[1],
        ...(type === 'payment.expired' ? { late: false } : {}),
      }));
      assert.equal(res.outcome, 'ignored_paid_attempt', type);
    }
    assert.equal(h.wallet.getSubscription('paid1').active, true);
    assert.equal(h.wallet.getSubscription('paid1').expiresAt, expires);
    assert.equal(h.db.prepare('SELECT status FROM khqrpay_orders WHERE id=?').get(order.orderId).status, 'paid');
    assert.equal(h.db.prepare('SELECT status, provider_status FROM khqrpay_attempts WHERE order_id=? AND attempt_no=2').get(order.orderId).status, 'paid');

    // Replaying the winning payment under a new event id is a duplicate, not a second month.
    const duplicatePayment = h.deliver(makeEvent('payment.completed', paid2));
    assert.equal(duplicatePayment.outcome, 'duplicate_payment');
    assert.equal(h.wallet.getSubscription('paid1').expiresAt, expires);
    assert.equal(settledCount(), 1);
  }

  // Held order: completion is flagged; releasing lets the same payment complete later.
  {
    const { order, base } = await h.orderFor('hold1');
    const held = h.wallet.holdOrder({ orderId: order.orderId, reviewer: 'ops-staff', note: 'Hold for review' });
    assert.equal(held.ok, true);
    const paid = { ...base, status: 'paid', approved_at: new Date(h.clock.now).toISOString(), reference_id: order.orderId };
    const flagged = h.deliver(makeEvent('payment.completed', paid));
    assert.deepEqual(flagged, { ok: true, duplicate: false, outcome: 'flagged_held_order' });
    assert(h.db.prepare("SELECT 1 FROM khqrpay_review_flags WHERE payment_id=? AND reason='held_order'").get(order.paymentId));
    assert.equal(h.db.prepare('SELECT status FROM khqrpay_orders WHERE id=?').get(order.orderId).status, 'held');
    assert.equal(h.wallet.getSubscription('hold1').active, false);

    const released = h.wallet.releaseOrder({ orderId: order.orderId, reviewer: 'ops-staff', note: 'Cleared to proceed' });
    assert.equal(released.order.status, 'pending');
    const fulfilled = h.deliver(makeEvent('payment.completed', paid));
    assert.deepEqual(fulfilled, { ok: true, duplicate: false, outcome: 'fulfilled' });
    assert.equal(h.wallet.getSubscription('hold1').active, true);
  }

  // Cancelled order: completion is flagged and never fulfilled; a new checkout is allowed.
  {
    const { order, base } = await h.orderFor('cancel1');
    h.wallet.cancelOrder({ orderId: order.orderId, reviewer: 'ops-staff', note: 'Customer asked to cancel' });
    const paid = { ...base, status: 'paid', approved_at: new Date(h.clock.now).toISOString(), reference_id: order.orderId };
    const res = h.deliver(makeEvent('payment.completed', paid));
    assert.deepEqual(res, { ok: true, duplicate: false, outcome: 'flagged_cancelled_order' });
    assert(h.db.prepare("SELECT 1 FROM khqrpay_review_flags WHERE payment_id=? AND reason='cancelled_order'").get(order.paymentId));
    assert.equal(h.db.prepare('SELECT status FROM khqrpay_orders WHERE id=?').get(order.orderId).status, 'cancelled');
    assert.equal(h.wallet.getSubscription('cancel1').active, false);
    const fresh = await h.wallet.createSubscriptionOrderResult('cancel1');
    assert.equal(fresh.statusCode, 201);
    assert.notEqual(fresh.payload.orderId, order.orderId);
  }

  // Refunded order: late completion cannot reactivate the revoked pass.
  {
    const { order, base } = await h.orderFor('refund1');
    const paid = { ...base, status: 'paid', approved_at: new Date(h.clock.now).toISOString(), reference_id: order.orderId };
    assert.equal(h.deliver(makeEvent('payment.completed', paid)).outcome, 'fulfilled');
    assert.equal(h.wallet.getSubscription('refund1').active, true);
    const refund = h.wallet.refundOrder({ orderId: order.orderId, reviewer: 'ops-staff', note: 'Refund approved' });
    assert.equal(refund.order.status, 'refunded');
    assert.equal(refund.subscription.status, 'revoked');
    const late = h.deliver(makeEvent('payment.completed', { ...paid, late: true }));
    assert.deepEqual(late, { ok: true, duplicate: false, outcome: 'flagged_refunded_order' });
    assert(h.db.prepare("SELECT 1 FROM khqrpay_review_flags WHERE payment_id=? AND reason='refunded_order'").get(order.paymentId));
    assert.equal(h.wallet.getSubscription('refund1').active, false);
    assert.equal(h.wallet.getSubscription('refund1').status, 'revoked');
    assert.equal(h.db.prepare('SELECT status FROM khqrpay_orders WHERE id=?').get(order.orderId).status, 'refunded');
  }

  // Expired webhook does not mark expired immediately; a late completed event still fulfils.
  {
    const { order, base } = await h.orderFor('late1');
    const baseExp = new Date(base.expires_at).getTime();
    h.clock.now = baseExp + 5 * 60 * 1000;
    const expired = h.deliver(makeEvent('payment.expired', { ...base, status: 'expired', expires_at: base.expires_at }));
    assert.deepEqual(expired, { ok: true, duplicate: false, outcome: 'recorded_expired_pending_recheck' });
    const attempt = h.db.prepare('SELECT * FROM khqrpay_attempts WHERE order_id=?').get(order.orderId);
    assert.equal(attempt.status, 'pending');
    assert.equal(attempt.provider_status, 'expired');
    assert.equal(attempt.expiry_check_due, baseExp + EXPIRY_REREAD_GRACE_MS);
    assert.equal(h.wallet.getSubscription('late1').active, false);
    const late = h.deliver(makeEvent('payment.completed', {
      ...base,
      status: 'paid',
      late: true,
      approved_at: new Date(h.clock.now).toISOString(),
      reference_id: order.orderId,
    }));
    assert.deepEqual(late, { ok: true, duplicate: false, outcome: 'fulfilled_late' });
    assert.equal(h.wallet.getSubscription('late1').active, true);
    const after = h.db.prepare('SELECT * FROM khqrpay_attempts WHERE order_id=?').get(order.orderId);
    assert.equal(after.status, 'paid');
    assert.equal(after.late, 1);
    assert.equal(after.expiry_check_due, null);
  }

  // Scanned then expired records state without fulfilling; a later completed event fulfils as late.
  {
    const { order, base } = await h.orderFor('late2');
    const scanned = h.deliver(makeEvent('payment.scanned', { ...base, status: 'scanned' }));
    assert.deepEqual(scanned, { ok: true, duplicate: false, outcome: 'recorded_scanned' });
    let attempt = h.db.prepare('SELECT * FROM khqrpay_attempts WHERE order_id=?').get(order.orderId);
    assert.equal(attempt.status, 'scanned');
    assert.equal(attempt.provider_status, 'scanned');
    assert.equal(h.wallet.getSubscription('late2').active, false);
    const expired = h.deliver(makeEvent('payment.expired', { ...base, status: 'expired' }));
    assert.equal(expired.outcome, 'recorded_expired_pending_recheck');
    attempt = h.db.prepare('SELECT * FROM khqrpay_attempts WHERE order_id=?').get(order.orderId);
    assert.equal(attempt.provider_status, 'expired');
    assert.equal(attempt.status, 'scanned');
    const paid = h.deliver(makeEvent('payment.completed', {
      ...base,
      status: 'paid',
      approved_at: new Date(h.clock.now).toISOString(),
      reference_id: order.orderId,
    }));
    assert.equal(paid.outcome, 'fulfilled_late');
    assert.equal(h.db.prepare('SELECT late FROM khqrpay_attempts WHERE order_id=?').get(order.orderId).late, 1);
    assert.equal(h.wallet.getSubscription('late2').active, true);
  }

  // Monitoring gap on expired means unknown, blocks a replacement checkout, and never auto-expires.
  {
    const { order, base } = await h.orderFor('gap1');
    const expired = h.deliver(makeEvent('payment.expired', { ...base, status: 'expired', monitoring_gap: true }));
    assert.deepEqual(expired, { ok: true, duplicate: false, outcome: 'recorded_expired_monitoring_gap' });
    const attempt = h.db.prepare('SELECT * FROM khqrpay_attempts WHERE order_id=?').get(order.orderId);
    assert.equal(attempt.status, 'unknown');
    assert.equal(attempt.provider_status, 'expired');
    assert.equal(attempt.monitoring_gap, 1);
    assert.equal(attempt.expiry_check_due, null);
    assert(h.db.prepare("SELECT 1 FROM khqrpay_order_audit WHERE order_id=? AND action='attempt_unknown'").get(order.orderId));
    assert.equal(h.db.prepare('SELECT status FROM khqrpay_orders WHERE id=?').get(order.orderId).status, 'pending');
    await assert.rejects(
      h.wallet.createSubscriptionOrderResult('gap1'),
      err => err.status === 409 && /still being confirmed/.test(err.message)
    );
    const paid = h.deliver(makeEvent('payment.completed', {
      ...base,
      status: 'paid',
      monitoring_gap: true,
      approved_at: new Date(h.clock.now).toISOString(),
      reference_id: order.orderId,
    }));
    assert.equal(paid.outcome, 'fulfilled_late');
    assert.equal(h.wallet.getSubscription('gap1').active, true);
    assert.equal(h.db.prepare('SELECT status, monitoring_gap, late FROM khqrpay_attempts WHERE order_id=?').get(order.orderId).late, 1);
    assert.equal(h.db.prepare('SELECT status, monitoring_gap FROM khqrpay_attempts WHERE order_id=?').get(order.orderId).status, 'paid');
  }
});

test('70-minute expiry re-read marks expired only when still expired without monitoring gap, and handles every provider outcome', async t => {
  const baseNow = Date.UTC(2025, 0, 31, 10, 0, 0);
  const expiredAt = baseNow + 180000;
  const firstDue = expiredAt + EXPIRY_REREAD_GRACE_MS;

  async function setup(retrieveHandler) {
    const h = createHarness({ users: ['alice'], retrieveHandler });
    h.clock.now = baseNow;
    const { order, base } = await h.orderFor('alice');
    return { ...h, order, base };
  }
  const getCalls = h => h.calls.filter(c => c.method === 'GET');

  // A. Still expired at the 70-minute mark -> marked expired once.
  {
    const h = await setup((id, { providerPayments }) => ({ ...providerPayments.get(id), status: 'expired' }));
    const attempt0 = h.db.prepare('SELECT * FROM khqrpay_attempts').get();
    assert.equal(attempt0.expiry_check_due, firstDue);
    h.clock.now = firstDue - 1;
    assert.deepEqual(await h.wallet.processDueExpiryChecks(), { checked: 0, results: [] });
    assert.equal(getCalls(h).length, 0);

    h.clock.now = firstDue;
    const result = await h.wallet.processDueExpiryChecks();
    assert.equal(result.checked, 1);
    assert.deepEqual(result.results, [{ paymentId: h.order.paymentId, orderId: h.order.orderId, result: 'marked_expired' }]);
    assert.equal(getCalls(h).length, 1);
    assert.equal(getCalls(h)[0].url, `https://khqrpay.dev/v1/payments/${h.order.paymentId}`);
    assert.equal(getCalls(h)[0].headers.Authorization, `Bearer ${LIVE_KEY}`);
    assert.equal(getCalls(h)[0].headers['Idempotency-Key'], undefined);
    const attempt = h.db.prepare('SELECT * FROM khqrpay_attempts').get();
    assert.equal(attempt.status, 'expired');
    assert.equal(attempt.provider_status, 'expired');
    assert.equal(attempt.expiry_check_due, null);
    assert.equal(attempt.expiry_checked_at, firstDue);
    assert.equal(attempt.expiry_check_attempts, 1);
    assert.equal(h.db.prepare('SELECT status FROM khqrpay_orders').get().status, 'pending');
    assert.equal(h.wallet.getSubscription('alice').active, false);
    assert(h.db.prepare("SELECT 1 FROM khqrpay_order_audit WHERE action='attempt_expired'").get());
    const again = await h.wallet.processDueExpiryChecks();
    assert.equal(again.checked, 0);
    assert.equal(getCalls(h).length, 1);
    h.db.close();
  }

  // B. Still expired but provider pushed expires_at later -> wait until 70m after the fresh expiry, then expire.
  {
    const freshExpiry = new Date(firstDue + 10 * 60 * 1000).toISOString();
    const newDue = Date.parse(freshExpiry) + EXPIRY_REREAD_GRACE_MS;
    const h = await setup((id, { providerPayments }) => ({ ...providerPayments.get(id), status: 'expired', expires_at: freshExpiry }));
    const expiredWebhook = h.deliver(makeEvent('payment.expired', { ...h.base, status: 'expired' }));
    assert.equal(expiredWebhook.outcome, 'recorded_expired_pending_recheck');

    h.clock.now = firstDue;
    let result = await h.wallet.processDueExpiryChecks();
    assert.equal(result.checked, 1);
    assert.equal(result.results[0].result, 'not_yet_70m');
    assert.equal(result.results[0].nextCheckAt, newDue);
    let attempt = h.db.prepare('SELECT * FROM khqrpay_attempts').get();
    assert.equal(attempt.status, 'pending');
    assert.equal(attempt.provider_status, 'expired');
    assert.equal(attempt.expiry_check_due, newDue);
    assert.equal(attempt.expiry_checked_at, null);
    assert.equal(attempt.expiry_check_attempts, 1);

    h.clock.now = newDue - 1;
    assert.equal((await h.wallet.processDueExpiryChecks()).checked, 0);
    h.clock.now = newDue;
    result = await h.wallet.processDueExpiryChecks();
    assert.equal(result.checked, 1);
    assert.equal(result.results[0].result, 'marked_expired');
    attempt = h.db.prepare('SELECT * FROM khqrpay_attempts').get();
    assert.equal(attempt.status, 'expired');
    assert.equal(attempt.expiry_check_attempts, 2);
    assert.equal(getCalls(h).length, 2);
    h.db.close();
  }

  // C. Expired re-read with monitoring_gap: true never auto-expires; attempt becomes unknown.
  {
    const h = await setup((id, { providerPayments }) => ({ ...providerPayments.get(id), status: 'expired', monitoring_gap: true }));
    h.clock.now = firstDue;
    const result = await h.wallet.processDueExpiryChecks();
    assert.equal(result.checked, 1);
    assert.equal(result.results[0].result, 'monitoring_gap_no_expire');
    const attempt = h.db.prepare('SELECT * FROM khqrpay_attempts').get();
    assert.equal(attempt.status, 'unknown');
    assert.equal(attempt.provider_status, 'expired');
    assert.equal(attempt.monitoring_gap, 1);
    assert.equal(attempt.expiry_check_due, null);
    assert.equal(attempt.expiry_checked_at, firstDue);
    assert.equal(h.db.prepare('SELECT status FROM khqrpay_orders').get().status, 'pending');
    assert(h.db.prepare("SELECT 1 FROM khqrpay_order_audit WHERE action='attempt_unknown'").get());
    h.clock.now = firstDue + 24 * 60 * 60 * 1000;
    assert.equal((await h.wallet.processDueExpiryChecks()).checked, 0);
    assert.equal(h.db.prepare('SELECT status FROM khqrpay_attempts').get().status, 'unknown');
    h.db.close();
  }

  // D. Re-read returns paid: never auto-fulfil, flag for review; a later signed webhook can fulfil.
  {
    const h = await setup((id, { providerPayments }) => ({
      ...providerPayments.get(id),
      status: 'paid',
      approved_at: new Date(h.clock.now).toISOString(),
    }));
    h.clock.now = firstDue;
    const result = await h.wallet.processDueExpiryChecks();
    assert.equal(result.checked, 1);
    assert.equal(result.results[0].result, 'paid_requires_webhook');
    const attempt = h.db.prepare('SELECT * FROM khqrpay_attempts').get();
    assert.equal(attempt.status, 'pending');
    assert.equal(attempt.provider_status, 'paid');
    assert.equal(attempt.expiry_check_due, null);
    assert.equal(attempt.expiry_checked_at, firstDue);
    assert.equal(h.db.prepare('SELECT status FROM khqrpay_orders').get().status, 'pending');
    assert.equal(h.wallet.getSubscription('alice').active, false);
    assert(h.db.prepare("SELECT 1 FROM khqrpay_review_flags WHERE payment_id=? AND reason='paid_without_webhook'").get(h.order.paymentId));

    const paid = { ...h.base, status: 'paid', approved_at: new Date(h.clock.now).toISOString(), reference_id: h.order.orderId };
    const fulfilled = h.deliver(makeEvent('payment.completed', paid));
    assert.equal(fulfilled.outcome, 'fulfilled_late');
    assert.equal(h.db.prepare('SELECT late FROM khqrpay_attempts').get().late, 1);
    assert.equal(h.wallet.getSubscription('alice').active, true);
    h.db.close();
  }

  // E. Re-read returns failed: mark failed, allow retry.
  {
    const h = await setup((id, { providerPayments }) => ({ ...providerPayments.get(id), status: 'failed' }));
    h.clock.now = firstDue;
    const result = await h.wallet.processDueExpiryChecks();
    assert.equal(result.results[0].result, 'marked_failed');
    const attempt = h.db.prepare('SELECT * FROM khqrpay_attempts').get();
    assert.equal(attempt.status, 'failed');
    assert.equal(attempt.provider_status, 'failed');
    assert.equal(attempt.expiry_check_due, null);
    assert.equal(h.db.prepare('SELECT status FROM khqrpay_orders').get().status, 'pending');
    assert(h.db.prepare("SELECT 1 FROM khqrpay_order_audit WHERE action='attempt_failed'").get());
    const retry = await h.wallet.createSubscriptionOrderResult('alice');
    assert.equal(retry.statusCode, 201);
    assert.equal(retry.payload.attemptNo, 2);
    h.db.close();
  }

  // F. Provider still says pending/scanned after grace: reschedule, never invent expiry; flag after 8 checks.
  {
    let getCount = 0;
    const h = await setup((id, { providerPayments }) => {
      getCount += 1;
      return { ...providerPayments.get(id), status: getCount === 1 ? 'scanned' : 'pending' };
    });
    h.clock.now = firstDue;
    let result = await h.wallet.processDueExpiryChecks();
    assert.equal(result.results[0].result, 'still_open_rescheduled');
    let attempt = h.db.prepare('SELECT * FROM khqrpay_attempts').get();
    assert.equal(attempt.status, 'scanned');
    assert.equal(attempt.provider_status, 'scanned');
    assert.equal(attempt.expiry_check_attempts, 1);
    assert.equal(attempt.expiry_checked_at, null);
    assert.equal(attempt.expiry_check_due, firstDue + 15 * 60 * 1000);
    for (let n = 2; n <= 7; n += 1) {
      h.clock.now = attempt.expiry_check_due;
      result = await h.wallet.processDueExpiryChecks();
      assert.equal(result.checked, 1, `check ${n}`);
      assert.equal(result.results[0].result, 'still_open_rescheduled', `check ${n}`);
      attempt = h.db.prepare('SELECT * FROM khqrpay_attempts').get();
      assert.equal(attempt.expiry_check_attempts, n);
      assert.equal(attempt.expiry_check_due, h.clock.now + 15 * 60 * 1000);
    }
    h.clock.now = attempt.expiry_check_due;
    result = await h.wallet.processDueExpiryChecks();
    assert.equal(result.results[0].result, 'flagged_still_open');
    attempt = h.db.prepare('SELECT * FROM khqrpay_attempts').get();
    assert.equal(attempt.status, 'scanned');
    assert.equal(attempt.expiry_check_due, null);
    assert.equal(attempt.expiry_checked_at, h.clock.now);
    assert.equal(attempt.expiry_check_attempts, 8);
    const flag = h.db.prepare("SELECT * FROM khqrpay_review_flags WHERE payment_id=? AND reason='status_mismatch'").get(h.order.paymentId);
    assert(flag);
    assert.equal(JSON.parse(flag.details_json).step, 'expiry_recheck_still_open');
    assert.equal(h.db.prepare('SELECT status FROM khqrpay_orders').get().status, 'pending');
    assert.equal((await h.wallet.processDueExpiryChecks()).checked, 0);
    assert.equal(getCount, 8);
    h.db.close();
  }

  // G. 404 payment_not_found: flag, clear the check, never expire.
  {
    const h = await setup(() => jsonResponse({ error: 'payment_not_found', message: 'not found' }, { status: 404 }));
    h.clock.now = firstDue;
    const result = await h.wallet.processDueExpiryChecks();
    assert.equal(result.results[0].result, 'payment_not_found');
    const attempt = h.db.prepare('SELECT * FROM khqrpay_attempts').get();
    assert.equal(attempt.status, 'pending');
    assert.equal(attempt.expiry_check_due, null);
    assert.equal(attempt.expiry_checked_at, firstDue);
    assert.equal(attempt.expiry_check_attempts, 1);
    const flag = h.db.prepare("SELECT * FROM khqrpay_review_flags WHERE payment_id=? AND reason='payment_not_found'").get(h.order.paymentId);
    assert(flag);
    assert.equal(flag.order_id, h.order.orderId);
    assert.equal((await h.wallet.processDueExpiryChecks()).checked, 0);
    h.db.close();
  }

  // H. 429 with Retry-After schedules a later check without sleeping inside the worker tick.
  {
    let calls = 0;
    const h = await setup((id, { providerPayments }) => {
      calls += 1;
      if (calls === 1) return jsonResponse({ error: 'rate_limited', message: 'slow down' }, { status: 429, headers: { 'retry-after': '120' } });
      return { ...providerPayments.get(id), status: 'expired' };
    });
    h.clock.now = firstDue;
    let result = await h.wallet.processDueExpiryChecks();
    assert.equal(result.results[0].result, 'retrieve_retry_scheduled');
    assert.equal(result.results[0].nextCheckAt, firstDue + 120000);
    assert.deepEqual(h.sleeps, []);
    let attempt = h.db.prepare('SELECT * FROM khqrpay_attempts').get();
    assert.equal(attempt.expiry_check_due, firstDue + 120000);
    assert.equal(attempt.expiry_check_attempts, 1);
    assert.equal(attempt.status, 'pending');
    h.clock.now = firstDue + 120000;
    result = await h.wallet.processDueExpiryChecks();
    assert.equal(result.results[0].result, 'marked_expired');
    attempt = h.db.prepare('SELECT * FROM khqrpay_attempts').get();
    assert.equal(attempt.status, 'expired');
    assert.equal(calls, 2);
    assert.deepEqual(h.sleeps, []);
    h.db.close();
  }

  // I. Repeated transient errors schedule 15-minute retries, then flag after 5 failed checks.
  {
    const h = await setup(() => jsonResponse({ error: 'internal_error', message: 'oops' }, { status: 500 }));
    let now = firstDue;
    for (let n = 1; n <= 4; n += 1) {
      h.clock.now = now;
      const result = await h.wallet.processDueExpiryChecks();
      assert.equal(result.checked, 1);
      assert.equal(result.results[0].result, 'retrieve_retry_scheduled', `failure ${n}`);
      now = result.results[0].nextCheckAt;
      assert.equal(now, h.clock.now + 15 * 60 * 1000);
      const attempt = h.db.prepare('SELECT * FROM khqrpay_attempts').get();
      assert.equal(attempt.expiry_check_attempts, n);
      assert.equal(attempt.expiry_check_due, now);
      assert.equal(attempt.expiry_checked_at, null);
    }
    h.clock.now = now;
    const fifth = await h.wallet.processDueExpiryChecks();
    assert.equal(fifth.results[0].result, 'flagged_retrieve_failed');
    const attempt = h.db.prepare('SELECT * FROM khqrpay_attempts').get();
    assert.equal(attempt.status, 'pending');
    assert.equal(attempt.expiry_check_due, null);
    assert.equal(attempt.expiry_checked_at, now);
    assert.equal(attempt.expiry_check_attempts, 5);
    const flag = h.db.prepare("SELECT * FROM khqrpay_review_flags WHERE payment_id=? AND reason='other'").get(h.order.paymentId);
    assert(flag);
    assert.equal(JSON.parse(flag.details_json).step, 'expiry_recheck_failed');
    assert.equal((await h.wallet.processDueExpiryChecks()).checked, 0);
    assert.equal(getCalls(h).length, 5);
    assert.deepEqual(h.sleeps, []);
    h.db.close();
  }

  // J. Invalid retrieve payload schedules a retry instead of expiring.
  {
    const h = await setup((id, { providerPayments }) => ({ ...providerPayments.get(id), id: 'pay_wrong_id', status: 'expired' }));
    h.clock.now = firstDue;
    const result = await h.wallet.processDueExpiryChecks();
    assert.equal(result.results[0].result, 'retrieve_retry_scheduled');
    const attempt = h.db.prepare('SELECT * FROM khqrpay_attempts').get();
    assert.equal(attempt.status, 'pending');
    assert.equal(attempt.expiry_check_attempts, 1);
    assert.equal(attempt.expiry_check_due, firstDue + 15 * 60 * 1000);
    h.db.close();
  }

  // K. Worker skips paid orders, disabled wallets, and closed wallets.
  {
    const h = await setup(() => {
      throw new Error('worker must not call provider');
    });
    const paid = h.deliver(makeEvent('payment.completed', {
      ...h.base,
      status: 'paid',
      approved_at: new Date(h.clock.now).toISOString(),
      reference_id: h.order.orderId,
    }));
    assert.equal(paid.outcome, 'fulfilled');
    h.clock.now = firstDue;
    assert.equal((await h.wallet.processDueExpiryChecks()).checked, 0);
    h.db.close();
  }
  {
    const disabledDb = memoryDb(['alice']);
    const disabled = createWallet(disabledDb, { secretKey: '', webhookSecret: '' });
    assert.deepEqual(await disabled.processDueExpiryChecks(), { checked: 0, results: [] });
    disabledDb.close();
  }
  {
    const h = await setup((id, { providerPayments }) => ({ ...providerPayments.get(id), status: 'expired' }));
    h.wallet.close();
    h.clock.now = firstDue;
    assert.deepEqual(await h.wallet.processDueExpiryChecks(), { checked: 0, results: [] });
    assert.equal(getCalls(h).length, 0);
    h.db.close();
  }
});
