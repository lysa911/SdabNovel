import { randomUUID, createHmac, timingSafeEqual, createHash } from 'node:crypto';
import { validKhqr, renderKhqr, crc16 } from './khqr.mjs';

const fail = (status, message) => Object.assign(new Error(message), { status });
const require = (value, status, message) => { if (!value) throw fail(status, message); };
const positive = n => Number.isSafeInteger(n) && n > 0 && n <= 100000000;
const price = n => n === 0 || positive(n);
const validId = v => typeof v === 'string' && /^[A-Za-z0-9_.:@-]{1,160}$/.test(v);
const defaults = [
  { id: 'starter', coins: 100, amountCents: 100 },
  { id: 'reader', coins: 500, amountCents: 500 },
  { id: 'enthusiast', coins: 1000, amountCents: 1000 },
];

export const SUBSCRIPTION_PLAN_ID = 'monthly-pass';
export const SUBSCRIPTION_AMOUNT_CENTS = 200;
export const SUBSCRIPTION_CURRENCY = 'USD';
export const SUBSCRIPTION_MERCHANT_NAME = 'SdabNovel';

/**
 * Adds calendar months in UTC, clamping the day-of-month to the target month's length
 * (e.g. Jan 31 + 1 month -> Feb 28, or Feb 29 in leap years).
 */
export function addUtcCalendarMonth(timestampMs, months = 1) {
  const d = new Date(timestampMs);
  const totalMonths = d.getUTCFullYear() * 12 + d.getUTCMonth() + months;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = ((totalMonths % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(d.getUTCDate(), lastDay);
  return Date.UTC(
    targetYear,
    targetMonth,
    clampedDay,
    d.getUTCHours(),
    d.getUTCMinutes(),
    d.getUTCSeconds(),
    d.getUTCMilliseconds()
  );
}

function makeSandboxKhqr(cents, ref) {
  const tlv = (tag, value) => tag + String(Buffer.byteLength(value)).padStart(2, '0') + value;
  const raw =
    tlv('00', '01') +
    tlv('01', '12') +
    tlv('30', 'abaakhppxxx@abaa') +
    tlv('53', '840') +
    tlv('54', (cents / 100).toFixed(2)) +
    tlv('58', 'KH') +
    tlv('59', SUBSCRIPTION_MERCHANT_NAME) +
    tlv('62', ref) +
    '6304';
  return raw + crc16(Buffer.from(raw));
}

function computeEligibility(books = []) {
  const list = Array.isArray(books) ? books : [...books];
  const eligibleBooks = [];
  for (const b of list) {
    if (!b || !Array.isArray(b.chapters) || b.chapters.length === 0) continue;
    const freeChapterCount = b.chapters.filter(c => c.price === 0).length;
    const paidPrices = b.chapters.filter(c => c.price > 0).map(c => c.price);
    const paidChapterCount = paidPrices.length;
    const bookPrice = Number.isSafeInteger(b.bookPrice) && b.bookPrice > 0 ? b.bookPrice : null;
    eligibleBooks.push({
      slug: b.slug,
      title: b.t || b.title || b.slug,
      author: b.a || b.author || '',
      chapterCount: b.chapters.length,
      freeChapterCount,
      paidChapterCount,
      includedInPass: true,
      bookPrice,
      minPaidChapterPrice: paidChapterCount ? Math.min(...paidPrices) : null,
      maxPaidChapterPrice: paidChapterCount ? Math.max(...paidPrices) : null,
    });
  }
  const playableBookCount = eligibleBooks.length;
  const totalChapterCount = eligibleBooks.reduce((sum, b) => sum + b.chapterCount, 0);
  const freeChapterCount = eligibleBooks.reduce((sum, b) => sum + b.freeChapterCount, 0);
  const paidChapterCount = eligibleBooks.reduce((sum, b) => sum + b.paidChapterCount, 0);
  const eligibilitySummary = {
    scope: 'all-playable-books',
    allPlayableBooksIncluded: true,
    playableBookCount,
    totalChapterCount,
    freeChapterCount,
    paidChapterCount,
    freeChaptersRemainFree: true,
    summaryText: `${playableBookCount} playable ${playableBookCount === 1 ? 'book' : 'books'} (${totalChapterCount} ${totalChapterCount === 1 ? 'chapter' : 'chapters'}, ${paidChapterCount} paid, ${freeChapterCount} free)`,
  };
  return { eligibleBooks, eligibilitySummary };
}

function subscriptionPlanMeta(books = []) {
  const { eligibleBooks, eligibilitySummary } = computeEligibility(books);
  return {
    id: SUBSCRIPTION_PLAN_ID,
    name: 'SdabNovel Monthly Pass',
    amountCents: SUBSCRIPTION_AMOUNT_CENTS,
    priceUsd: (SUBSCRIPTION_AMOUNT_CENTS / 100).toFixed(2),
    currency: SUBSCRIPTION_CURRENCY,
    durationUnit: 'month',
    durationCount: 1,
    renewalType: 'manual',
    manualRenewal: true,
    autoRenew: false,
    renewalNote: 'Manual renewal only. Your pass lasts 1 calendar month from confirmed payment and expires on that date unless you pay again.',
    merchantName: SUBSCRIPTION_MERCHANT_NAME,
    eligibilityScope: 'all-playable-books',
    freeChaptersRemainFree: true,
    eligibleBooks,
    eligibilitySummary,
    pricingPolicy: {
      coinRate: '100 coins = $1.00 USD',
      passCoverage: 'all-playable-books',
      permanentChapterUnlock: true,
      permanentNovelBundle: 'when a whole-novel bookPrice is configured',
      freeChaptersRemainFree: true,
      summary: 'The $2.00 USD monthly pass unlocks every playable book and chapter while active. Readers may also permanently unlock paid chapters or whole novels with coins (100 coins = $1.00 USD); free chapters always stay free.',
    },
    refundPolicy: {
      windowDays: 7,
      revokesActivePass: true,
      preservesCoinBalancesAndPermanentPurchases: true,
      summary: 'Approved refunds require Order ID and ABA transaction reference, are returned to the original payment method, and immediately revoke the active pass. Coin balances and permanent purchases remain intact.',
    },
  };
}

export function createWallet(
  db,
  {
    secret = process.env.PAYMENT_WEBHOOK_SECRET,
    bridgeUrl = process.env.PAYMENT_BRIDGE_URL,
    bridgeToken = process.env.PAYMENT_BRIDGE_TOKEN,
    packages = process.env.COIN_PACKAGES ? JSON.parse(process.env.COIN_PACKAGES) : defaults,
    paywayLink = process.env.PAYWAY_PAYMENT_LINK,
    manualEnabled = process.env.PAYWAY_MANUAL_ENABLED === 'true',
    qrEnabled = process.env.PAYWAY_QR_ENABLED === 'true',
    sandboxEnabled = process.env.PAYWAY_SANDBOX_ENABLED === 'true',
    statusUrl = process.env.PAYMENT_BRIDGE_STATUS_URL,
    merchantId = process.env.PAYMENT_MERCHANT_ID,
    production = false,
    now = Date.now,
  } = {}
) {
  require(
    Array.isArray(packages) &&
      packages.length > 0 &&
      packages.length <= 20 &&
      packages.every(
        p =>
          p.id !== 'custom' &&
          /^[a-z0-9-]{1,32}$/.test(p.id) &&
          positive(p.coins) &&
          positive(p.amountCents) &&
          p.coins === p.amountCents
      ) &&
      new Set(packages.map(p => p.id)).size === packages.length,
    500,
    'Invalid coin packages: 100 coins must equal USD $1'
  );
  if (secret || bridgeUrl || bridgeToken) {
    require(typeof secret === 'string' && secret.length >= 32 && bridgeUrl && bridgeToken, 500, 'Configure all payment secrets and bridge URL');
    const url = new URL(bridgeUrl);
    require(
      url.protocol === 'https:' || (url.protocol === 'http:' && ['127.0.0.1', 'localhost', 'payway-bridge'].includes(url.hostname)),
      500,
      'Payment bridge must use HTTPS'
    );
  }
  const bridgeEnabled = !!(secret && bridgeUrl && bridgeToken);
  let paywayUrl = null;
  if (paywayLink) {
    const url = new URL(paywayLink);
    require(
      url.protocol === 'https:' &&
        url.hostname === 'link.payway.com.kh' &&
        !url.port &&
        !url.username &&
        !url.password &&
        !url.search &&
        !url.hash &&
        /^\/ABAPAY[A-Za-z0-9]+$/.test(url.pathname),
      500,
      'Invalid ABA PayWay payment link'
    );
    paywayUrl = url.href;
  }
  require(!(production && sandboxEnabled), 500, 'Sandbox payment mode cannot be enabled in production');
  require(!manualEnabled || paywayUrl, 500, 'Set PAYWAY_PAYMENT_LINK before enabling manual PayWay payments');
  require(!(manualEnabled && bridgeEnabled), 500, 'Choose one payment mode');
  require(!(sandboxEnabled && (manualEnabled || bridgeEnabled)), 500, 'Choose one payment mode');
  if (qrEnabled) {
    require(
      bridgeEnabled && paywayUrl && statusUrl && validId(merchantId),
      500,
      'Configure the trusted KHQR bridge, merchant identity, PayWay link and status URL'
    );
    const u = new URL(statusUrl);
    const b = new URL(bridgeUrl);
    require(u.origin === b.origin && !u.username && !u.password && !u.hash, 500, 'Payment status URL must use the trusted bridge origin');
  }
  const mode = sandboxEnabled ? 'sandbox' : manualEnabled ? 'payway-manual' : qrEnabled ? 'payway-qr' : bridgeEnabled ? 'bridge' : 'disabled';
  const enabled = mode !== 'disabled';
  const effectiveMerchantId = sandboxEnabled ? (validId(merchantId) ? merchantId : 'sandbox-merchant') : (validId(merchantId) ? merchantId : '');
  const clock = typeof now === 'function' ? now : () => Date.now();

  db.exec(`
    CREATE TABLE IF NOT EXISTS wallets(user_id TEXT PRIMARY KEY REFERENCES users(id),balance INTEGER NOT NULL DEFAULT 0 CHECK(balance>=0 AND balance<=100000000));
    CREATE TABLE IF NOT EXISTS wallet_ledger(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id), delta INTEGER NOT NULL CHECK(delta!=0),balance_after INTEGER NOT NULL CHECK(balance_after>=0),kind TEXT NOT NULL,reference TEXT NOT NULL UNIQUE,created INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS ledger_user ON wallet_ledger(user_id,created);
    CREATE TABLE IF NOT EXISTS entitlements(user_id TEXT NOT NULL REFERENCES users(id),slug TEXT NOT NULL,chapter INTEGER NOT NULL CHECK(chapter>=0),coins INTEGER NOT NULL CHECK(coins>=0),created INTEGER NOT NULL,PRIMARY KEY(user_id,slug,chapter));
    CREATE TABLE IF NOT EXISTS topup_orders(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),package_id TEXT NOT NULL,coins INTEGER NOT NULL CHECK(coins>0),amount_cents INTEGER NOT NULL CHECK(amount_cents>0),status TEXT NOT NULL CHECK(status IN ('pending','paid')),provider_txn TEXT UNIQUE,checkout_url TEXT,created INTEGER NOT NULL,paid_at INTEGER);
  `);
  // Additive migration of the original top-up schema. Existing bridge orders
  // retain their captured rate, provider references, and settlement path.
  if (!db.prepare('PRAGMA table_info(topup_orders)').all().some(c => c.name === 'channel')) {
    db.exec("ALTER TABLE topup_orders ADD COLUMN channel TEXT NOT NULL DEFAULT 'bridge' CHECK(channel IN ('bridge','payway-manual'))");
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS topup_qr_attempts(order_id TEXT PRIMARY KEY REFERENCES topup_orders(id),attempt_id TEXT UNIQUE,checkout_id TEXT UNIQUE,merchant_id TEXT NOT NULL,qr_hash TEXT UNIQUE,qr_image TEXT,expires INTEGER,status TEXT NOT NULL CHECK(status IN ('creating','pending','scanned','processing','verifying','expired','failed','paid')),next_poll INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS qr_next_poll ON topup_qr_attempts(next_poll);
    CREATE TABLE IF NOT EXISTS topup_claims(order_id TEXT PRIMARY KEY REFERENCES topup_orders(id),transaction_ref TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN ('submitted','rejected','approved')),submitted_at INTEGER NOT NULL,reviewed_at INTEGER,reviewer TEXT,review_note TEXT);
    CREATE INDEX IF NOT EXISTS topup_claims_ref ON topup_claims(transaction_ref);
    CREATE TABLE IF NOT EXISTS topup_review_audit(id TEXT PRIMARY KEY,order_id TEXT NOT NULL REFERENCES topup_orders(id),transaction_ref TEXT NOT NULL,action TEXT NOT NULL CHECK(action IN ('approved','rejected')),reviewer TEXT NOT NULL,note TEXT NOT NULL,created INTEGER NOT NULL);
    CREATE TRIGGER IF NOT EXISTS wallet_ledger_no_update BEFORE UPDATE ON wallet_ledger BEGIN SELECT RAISE(ABORT, 'Append-only ledger'); END;
    CREATE TRIGGER IF NOT EXISTS wallet_ledger_no_delete BEFORE DELETE ON wallet_ledger BEGIN SELECT RAISE(ABORT, 'Append-only ledger'); END;
    CREATE TRIGGER IF NOT EXISTS topup_review_audit_no_update BEFORE UPDATE ON topup_review_audit BEGIN SELECT RAISE(ABORT, 'Append-only audit'); END;
    CREATE TRIGGER IF NOT EXISTS topup_review_audit_no_delete BEFORE DELETE ON topup_review_audit BEGIN SELECT RAISE(ABORT, 'Append-only audit'); END;

    CREATE TABLE IF NOT EXISTS subscriptions(
      user_id TEXT PRIMARY KEY REFERENCES users(id),
      plan_id TEXT NOT NULL CHECK(plan_id='monthly-pass'),
      status TEXT NOT NULL CHECK(status IN ('active','revoked')),
      started_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      revoked_at INTEGER,
      last_order_id TEXT,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS subscription_orders(
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      plan_id TEXT NOT NULL CHECK(plan_id='monthly-pass'),
      amount_cents INTEGER NOT NULL CHECK(amount_cents=200),
      currency TEXT NOT NULL CHECK(currency='USD'),
      status TEXT NOT NULL CHECK(status IN ('pending','paid','refunded')),
      channel TEXT NOT NULL CHECK(channel IN ('bridge','payway-manual','sandbox')),
      merchant_id TEXT NOT NULL DEFAULT '',
      provider_txn TEXT UNIQUE,
      checkout_url TEXT,
      period_start INTEGER,
      period_end INTEGER,
      created INTEGER NOT NULL,
      paid_at INTEGER,
      refunded_at INTEGER
    );
    CREATE INDEX IF NOT EXISTS sub_orders_user ON subscription_orders(user_id, created);
    CREATE TABLE IF NOT EXISTS subscription_qr_attempts(
      order_id TEXT PRIMARY KEY REFERENCES subscription_orders(id),
      attempt_id TEXT UNIQUE,
      checkout_id TEXT UNIQUE,
      merchant_id TEXT NOT NULL,
      qr_hash TEXT UNIQUE,
      qr_image TEXT,
      expires INTEGER,
      status TEXT NOT NULL CHECK(status IN ('creating','pending','scanned','processing','verifying','expired','failed','paid')),
      next_poll INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS sub_qr_next_poll ON subscription_qr_attempts(next_poll);
    CREATE TABLE IF NOT EXISTS subscription_claims(
      order_id TEXT PRIMARY KEY REFERENCES subscription_orders(id),
      transaction_ref TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('submitted','rejected','approved')),
      submitted_at INTEGER NOT NULL,
      reviewed_at INTEGER,
      reviewer TEXT,
      review_note TEXT
    );
    CREATE INDEX IF NOT EXISTS sub_claims_ref ON subscription_claims(transaction_ref);
    CREATE TABLE IF NOT EXISTS subscription_audit(
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES subscription_orders(id),
      user_id TEXT NOT NULL REFERENCES users(id),
      transaction_ref TEXT,
      action TEXT NOT NULL CHECK(action IN ('settled','approved','rejected','refunded','revoked')),
      actor TEXT NOT NULL,
      note TEXT NOT NULL,
      period_start INTEGER,
      period_end INTEGER,
      created INTEGER NOT NULL
    );
    CREATE TRIGGER IF NOT EXISTS subscription_audit_no_update BEFORE UPDATE ON subscription_audit BEGIN SELECT RAISE(ABORT, 'Append-only audit'); END;
    CREATE TRIGGER IF NOT EXISTS subscription_audit_no_delete BEFORE DELETE ON subscription_audit BEGIN SELECT RAISE(ABORT, 'Append-only audit'); END;
  `);

  const atomic = fn => {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      db.exec('COMMIT');
      return result;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  };

  const balance = id => db.prepare('SELECT balance FROM wallets WHERE user_id=?').get(id)?.balance ?? 0;
  const owned = (id, slug, chapter) => !!id && !!db.prepare('SELECT 1 FROM entitlements WHERE user_id=? AND slug=? AND chapter IN (0,?)').get(id, slug, chapter);

  const hasActiveSubscription = id =>
    !!id && !!db.prepare("SELECT 1 FROM subscriptions WHERE user_id=? AND status='active' AND expires_at>?").get(id, clock());

  const canAccess = (id, slug, chapter) => owned(id, slug, chapter) || hasActiveSubscription(id);

  function getSubscription(id) {
    if (!id) {
      return {
        planId: SUBSCRIPTION_PLAN_ID,
        active: false,
        status: 'none',
        startsAt: null,
        expiresAt: null,
        revokedAt: null,
        manualRenewal: true,
      };
    }
    const row = db.prepare('SELECT * FROM subscriptions WHERE user_id=?').get(id);
    if (!row) {
      return {
        planId: SUBSCRIPTION_PLAN_ID,
        active: false,
        status: 'none',
        startsAt: null,
        expiresAt: null,
        revokedAt: null,
        manualRenewal: true,
      };
    }
    if (row.status === 'revoked') {
      return {
        planId: row.plan_id,
        active: false,
        status: 'revoked',
        startsAt: row.started_at,
        expiresAt: row.expires_at,
        revokedAt: row.revoked_at,
        manualRenewal: true,
      };
    }
    const active = row.status === 'active' && row.expires_at > clock();
    return {
      planId: row.plan_id,
      active,
      status: active ? 'active' : 'expired',
      startsAt: row.started_at,
      expiresAt: row.expires_at,
      revokedAt: null,
      manualRenewal: true,
    };
  }

  const access = (id, book) => {
    const pass = getSubscription(id);
    const passActive = pass.active;
    return {
      bookOwned: owned(id, book.slug, 0),
      bookPrice: book.bookPrice ?? null,
      passEligible: true,
      passActive,
      passExpiresAt: passActive ? pass.expiresAt : null,
      chapters: book.chapters.map(c => {
        const permanent = owned(id, book.slug, c.no);
        const viaPass = c.price > 0 && !permanent && passActive;
        return {
          no: c.no,
          price: c.price,
          unlocked: c.price === 0 || permanent || passActive,
          viaPass,
        };
      }),
    };
  };

  function move(id, delta, kind, ref) {
    const next = balance(id) + delta;
    require(next >= 0, 402, 'Not enough coins. Top up your wallet.');
    require(next <= 100000000, 409, 'Wallet balance limit reached');
    db.prepare('INSERT INTO wallets(user_id,balance) VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET balance=excluded.balance').run(id, next);
    db.prepare('INSERT INTO wallet_ledger VALUES(?,?,?,?,?,?,?)').run(randomUUID(), id, delta, next, kind, ref, clock());
    return next;
  }

  function purchase(id, book, chapter, expectedPrice) {
    return atomic(() => {
      const item = chapter === 0 ? null : book.chapters.find(c => c.no === chapter);
      require(chapter === 0 ? book.chapters.length > 0 && price(book.bookPrice) : !!item, 404, 'Purchase unavailable');
      const cost = chapter === 0 ? book.bookPrice : item.price;
      require(price(cost), 409, 'Price unavailable');
      if (owned(id, book.slug, chapter) || (cost === 0 && chapter !== 0)) {
        return { balance: balance(id), alreadyOwned: true, access: access(id, book) };
      }
      require(expectedPrice === cost, 409, 'Price changed. Refresh before purchasing.');
      if (cost) move(id, -cost, chapter === 0 ? 'novel_purchase' : 'chapter_purchase', 'purchase:' + id + ':' + book.slug + ':' + chapter);
      db.prepare('INSERT INTO entitlements VALUES(?,?,?,?,?)').run(id, book.slug, chapter, cost, clock());
      return { balance: balance(id), alreadyOwned: false, access: access(id, book) };
    });
  }

  const txnUsedAnywhere = txn =>
    !!db.prepare('SELECT 1 FROM topup_orders WHERE upper(provider_txn)=upper(?)').get(txn) ||
    !!db.prepare('SELECT 1 FROM subscription_orders WHERE upper(provider_txn)=upper(?)').get(txn);

  const normalizeRef = value => {
    require(typeof value === 'string' && /^[A-Za-z0-9_.:-]{4,160}$/.test(value.trim()), 400, 'Enter the valid ABA transaction/reference number');
    return value.trim().toUpperCase();
  };

  const qrFallbackAllowed = (order, qrAttempt, nowMs) =>
    !!qrAttempt &&
    (qrAttempt.status === 'expired' ||
      qrAttempt.status === 'failed' ||
      qrAttempt.status === 'verifying' ||
      (qrAttempt.status === 'creating' && order.created <= nowMs - 30000) ||
      (Number.isFinite(qrAttempt.expires) && qrAttempt.expires <= nowMs));

  const snapshot = (id, books = []) => {
    const nowMs = clock();
    return {
      balance: balance(id),
      paymentsEnabled: enabled,
      paymentMode: mode,
      packages,
      transactions: db
        .prepare('SELECT delta,balance_after AS balanceAfter,kind,reference,created FROM wallet_ledger WHERE user_id=? ORDER BY created DESC,rowid DESC LIMIT 100')
        .all(id)
        .map(({ reference, ...r }) => r),
      orders: db
        .prepare(
          `SELECT o.id,o.coins,o.amount_cents AS amountCents,o.status,o.created,o.checkout_url AS checkoutUrl,CASE WHEN o.channel='bridge' AND q.order_id IS NOT NULL THEN 'payway-qr' ELSE o.channel END AS channel,c.status AS reviewStatus,c.transaction_ref AS transactionRef,
          CASE WHEN o.status='paid' THEN 'paid' WHEN q.status='creating' AND o.created<? THEN 'failed' WHEN q.expires<=? AND q.status IN ('pending','scanned','processing') THEN 'expired' ELSE q.status END AS qrStatus,q.expires AS expiresAt,
          CASE WHEN o.status='pending' AND q.expires>? AND q.status IN ('pending','scanned','processing') THEN q.qr_image END AS qrImage
          FROM topup_orders o LEFT JOIN topup_claims c ON c.order_id=o.id LEFT JOIN topup_qr_attempts q ON q.order_id=o.id WHERE o.user_id=? ORDER BY o.created DESC LIMIT 30`
        )
        .all(nowMs - 30000, nowMs, nowMs, id),
      subscriptionPlan: subscriptionPlanMeta(books),
      subscription: getSubscription(id),
    };
  };

  function formatSubOrder(row, nowMs) {
    if (!row) return null;
    let qrStatus = row.rawQrStatus ?? null;
    if (row.status === 'paid' || row.status === 'refunded') {
      if (qrStatus !== null) qrStatus = 'paid';
    } else if (qrStatus === 'creating' && row.created < nowMs - 30000) {
      qrStatus = 'failed';
    } else if (row.expiresAt !== null && row.expiresAt <= nowMs && ['pending', 'scanned', 'processing'].includes(qrStatus)) {
      qrStatus = 'expired';
    }
    const showQr =
      row.status === 'pending' &&
      row.expiresAt !== null &&
      row.expiresAt > nowMs &&
      ['pending', 'scanned', 'processing'].includes(qrStatus);
    return {
      id: row.id,
      planId: row.planId,
      amountCents: row.amountCents,
      currency: row.currency,
      merchantName: SUBSCRIPTION_MERCHANT_NAME,
      status: row.status,
      channel: row.channel === 'bridge' && row.hasQr ? 'payway-qr' : row.channel,
      qrStatus,
      qrImage: showQr ? row.rawQrImage : null,
      expiresAt: row.expiresAt,
      checkoutUrl: row.checkoutUrl,
      reviewStatus: row.reviewStatus,
      transactionRef: row.transactionRef,
      periodStart: row.periodStart,
      periodEnd: row.periodEnd,
      created: row.created,
      paidAt: row.paidAt,
      refundedAt: row.refundedAt,
    };
  }

  const SUB_ORDER_SELECT = `
    SELECT o.id, o.plan_id AS planId, o.amount_cents AS amountCents, o.currency, o.status, o.channel,
      o.checkout_url AS checkoutUrl, o.period_start AS periodStart, o.period_end AS periodEnd,
      o.created, o.paid_at AS paidAt, o.refunded_at AS refundedAt,
      c.status AS reviewStatus, c.transaction_ref AS transactionRef,
      (q.order_id IS NOT NULL) AS hasQr, q.status AS rawQrStatus, q.expires AS expiresAt, q.qr_image AS rawQrImage
    FROM subscription_orders o
    LEFT JOIN subscription_claims c ON c.order_id=o.id
    LEFT JOIN subscription_qr_attempts q ON q.order_id=o.id
  `;

  function getSubscriptionOrder(userId, orderId) {
    const row = db.prepare(`${SUB_ORDER_SELECT} WHERE o.id=? AND o.user_id=?`).get(orderId, userId);
    return formatSubOrder(row, clock());
  }

  function listSubscriptionOrders(userId) {
    const nowMs = clock();
    return db
      .prepare(`${SUB_ORDER_SELECT} WHERE o.user_id=? ORDER BY o.created DESC LIMIT 30`)
      .all(userId)
      .map(r => formatSubOrder(r, nowMs));
  }

  function subscriptionSnapshot(userId, books = []) {
    const plan = subscriptionPlanMeta(books);
    return {
      paymentsEnabled: enabled,
      paymentMode: mode,
      subscriptionPlan: plan,
      eligibleBooks: plan.eligibleBooks,
      eligibilitySummary: plan.eligibilitySummary,
      subscription: getSubscription(userId),
      orders: userId ? listSubscriptionOrders(userId) : [],
    };
  }

  async function bridgeRequest(url, data, { order, signal, timeout = 10000 } = {}) {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + bridgeToken,
        'Content-Type': 'application/json',
        ...(order ? { 'Idempotency-Key': order } : {}),
      },
      body: JSON.stringify(data),
      redirect: 'error',
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(timeout)]) : AbortSignal.timeout(timeout),
    });
    require(res.ok, 502, 'Payment provider unavailable');
    return await res.json();
  }

  function checkoutUrl(value) {
    const url = new URL(value);
    require(url.protocol === 'https:' && !url.username && !url.password, 502, 'Invalid checkout URL');
    return url.href;
  }

  function checkBinding(event, order, q) {
    require(
      event.orderId === order.id &&
        event.amountCents === order.amount_cents &&
        event.currency === 'USD' &&
        event.attemptId === q.attempt_id &&
        event.checkoutId === q.checkout_id &&
        event.merchantId === q.merchant_id &&
        validId(q.attempt_id) &&
        validId(q.checkout_id),
      409,
      'Payment order, amount, merchant or checkout mismatch'
    );
  }

  async function topup(id, packageId, amountCents) {
    require(enabled, 503, 'Payments are not configured yet.');
    const p =
      packageId === 'custom'
        ? (mode === 'payway-qr' || mode === 'sandbox') && Number.isSafeInteger(amountCents) && amountCents >= 100 && amountCents <= 10000
          ? { id: 'custom', coins: amountCents, amountCents }
          : null
        : packages.find(x => x.id === packageId);
    require(p, 400, 'Unknown coin package or amount (USD $1–$100)');
    const nowMs = clock();
    if (mode === 'payway-qr' || mode === 'sandbox') {
      require(
        db
          .prepare(
            "SELECT COUNT(*) AS n FROM topup_qr_attempts q JOIN topup_orders o ON o.id=q.order_id WHERE o.user_id=? AND o.status='pending' AND ((q.status='creating' AND o.created>?) OR (q.expires>? AND q.status IN ('pending','scanned','processing','verifying')))"
          )
          .get(id, nowMs - 30000, nowMs).n < 3,
        429,
        'Finish or wait for your existing QR payments first'
      );
    }
    const order = randomUUID();
    if (mode === 'payway-manual') {
      // The public merchant link is reusable and cannot prove which user paid.
      // Never call it or generate a bank checkout on behalf of the reader.
      db.prepare("INSERT INTO topup_orders(id,user_id,package_id,coins,amount_cents,status,checkout_url,created,channel) VALUES(?,?,?,?,?,'pending',?,?,'payway-manual')").run(
        order,
        id,
        p.id,
        p.coins,
        p.amountCents,
        paywayUrl,
        nowMs
      );
      return { orderId: order, checkoutUrl: paywayUrl, status: 'pending', channel: mode, amountCents: p.amountCents, coins: p.coins };
    }
    if (mode === 'sandbox') {
      const attemptId = 'sbx-topup-att-' + order.slice(0, 12);
      const checkoutId = 'sbx-topup-chk-' + order.slice(0, 12);
      const expiresAt = nowMs + 180000;
      const qrString = makeSandboxKhqr(p.amountCents, order.slice(0, 18));
      const qrImage = renderKhqr(qrString);
      atomic(() => {
        db.prepare("INSERT INTO topup_orders(id,user_id,package_id,coins,amount_cents,status,created) VALUES(?,?,?,?,?,'pending',?)").run(
          order,
          id,
          p.id,
          p.coins,
          p.amountCents,
          nowMs
        );
        db.prepare(
          "INSERT INTO topup_qr_attempts(order_id,attempt_id,checkout_id,merchant_id,qr_hash,qr_image,expires,status,next_poll) VALUES(?,?,?,?,?,?,?,'pending',?)"
        ).run(order, attemptId, checkoutId, effectiveMerchantId, createHash('sha256').update(qrString).digest('hex'), qrImage, expiresAt, nowMs + 60000);
      });
      return { orderId: order, checkoutUrl: null, channel: 'sandbox', status: 'pending', qrStatus: 'pending', qrImage, expiresAt, amountCents: p.amountCents, coins: p.coins };
    }
    if (mode === 'payway-qr') {
      atomic(() => {
        db.prepare("INSERT INTO topup_orders(id,user_id,package_id,coins,amount_cents,status,created) VALUES(?,?,?,?,?,'pending',?)").run(
          order,
          id,
          p.id,
          p.coins,
          p.amountCents,
          nowMs
        );
        db.prepare("INSERT INTO topup_qr_attempts(order_id,merchant_id,status,next_poll) VALUES(?,?,'creating',?)").run(order, effectiveMerchantId, nowMs);
      });
      try {
        const r = await bridgeRequest(
          bridgeUrl,
          { orderId: order, amountCents: p.amountCents, currency: 'USD', paymentMode: 'khqr', paymentLink: paywayUrl, merchantId: effectiveMerchantId },
          { order, timeout: 45000 }
        );
        require(
          r.orderId === order &&
            r.amountCents === p.amountCents &&
            r.currency === 'USD' &&
            r.merchantId === effectiveMerchantId &&
            validId(r.attemptId) &&
            validId(r.checkoutId) &&
            Number.isSafeInteger(r.expiresAt) &&
            r.expiresAt > Date.now() &&
            r.expiresAt <= Date.now() + 900000 &&
            validKhqr(r.qrString, p.amountCents),
          502,
          'Invalid provider KHQR checkout'
        );
        const url = r.checkoutUrl ? checkoutUrl(r.checkoutUrl) : null;
        const qrImage = renderKhqr(r.qrString);
        atomic(() => {
          db.prepare("UPDATE topup_qr_attempts SET attempt_id=?,checkout_id=?,qr_hash=?,qr_image=?,expires=?,status='pending',next_poll=? WHERE order_id=?").run(
            r.attemptId,
            r.checkoutId,
            createHash('sha256').update(r.qrString).digest('hex'),
            qrImage,
            r.expiresAt,
            Date.now(),
            order
          );
          db.prepare('UPDATE topup_orders SET checkout_url=? WHERE id=?').run(url, order);
        });
        return { orderId: order, checkoutUrl: url, channel: mode, status: 'pending', qrStatus: 'pending', qrImage, expiresAt: r.expiresAt, amountCents: p.amountCents, coins: p.coins };
      } catch {
        db.prepare("UPDATE topup_qr_attempts SET status='failed' WHERE order_id=? AND status='creating'").run(order);
        throw fail(502, 'Could not create a fresh verified ABA QR. No coins were credited.');
      }
    }
    db.prepare("INSERT INTO topup_orders(id,user_id,package_id,coins,amount_cents,status,created) VALUES(?,?,?,?,?,'pending',?)").run(
      order,
      id,
      p.id,
      p.coins,
      p.amountCents,
      nowMs
    );
    try {
      const response = await bridgeRequest(bridgeUrl, { orderId: order, amountCents: p.amountCents, currency: 'USD' }, { order });
      const url = checkoutUrl(response.checkoutUrl);
      db.prepare('UPDATE topup_orders SET checkout_url=? WHERE id=?').run(url, order);
      return { orderId: order, checkoutUrl: url, status: 'pending' };
    } catch {
      throw fail(502, 'Payment checkout unavailable; no coins credited');
    }
  }

  async function createSubscriptionOrder(id, { planId } = {}) {
    require(enabled, 503, 'Payments are not configured yet.');
    if (planId !== undefined) require(planId === SUBSCRIPTION_PLAN_ID, 400, 'Unknown subscription plan');
    const nowMs = clock();
    if (mode === 'payway-qr' || mode === 'sandbox') {
      require(
        db
          .prepare(
            "SELECT COUNT(*) AS n FROM subscription_qr_attempts q JOIN subscription_orders o ON o.id=q.order_id WHERE o.user_id=? AND o.status='pending' AND ((q.status='creating' AND o.created>?) OR (q.expires>? AND q.status IN ('pending','scanned','processing','verifying')))"
          )
          .get(id, nowMs - 30000, nowMs).n < 3,
        429,
        'Finish or wait for your existing QR payments first'
      );
    }
    const orderId = randomUUID();
    const base = {
      orderId,
      planId: SUBSCRIPTION_PLAN_ID,
      amountCents: SUBSCRIPTION_AMOUNT_CENTS,
      currency: SUBSCRIPTION_CURRENCY,
      merchantName: SUBSCRIPTION_MERCHANT_NAME,
      status: 'pending',
    };
    if (mode === 'payway-manual') {
      db.prepare(
        "INSERT INTO subscription_orders(id,user_id,plan_id,amount_cents,currency,status,channel,merchant_id,checkout_url,created) VALUES(?,?,?,?,?,'pending','payway-manual',?,?,?)"
      ).run(orderId, id, SUBSCRIPTION_PLAN_ID, SUBSCRIPTION_AMOUNT_CENTS, SUBSCRIPTION_CURRENCY, effectiveMerchantId, paywayUrl, nowMs);
      return { ...base, channel: 'payway-manual', qrStatus: null, qrImage: null, expiresAt: null, checkoutUrl: paywayUrl };
    }
    if (mode === 'sandbox') {
      const attemptId = 'sbx-sub-att-' + orderId.slice(0, 12);
      const checkoutId = 'sbx-sub-chk-' + orderId.slice(0, 12);
      const expiresAt = nowMs + 180000;
      const qrString = makeSandboxKhqr(SUBSCRIPTION_AMOUNT_CENTS, orderId.slice(0, 18));
      const qrImage = renderKhqr(qrString);
      atomic(() => {
        db.prepare(
          "INSERT INTO subscription_orders(id,user_id,plan_id,amount_cents,currency,status,channel,merchant_id,created) VALUES(?,?,?,?,?,'pending','sandbox',?,?)"
        ).run(orderId, id, SUBSCRIPTION_PLAN_ID, SUBSCRIPTION_AMOUNT_CENTS, SUBSCRIPTION_CURRENCY, effectiveMerchantId, nowMs);
        db.prepare(
          "INSERT INTO subscription_qr_attempts(order_id,attempt_id,checkout_id,merchant_id,qr_hash,qr_image,expires,status,next_poll) VALUES(?,?,?,?,?,?,?,'pending',?)"
        ).run(orderId, attemptId, checkoutId, effectiveMerchantId, createHash('sha256').update(qrString).digest('hex'), qrImage, expiresAt, nowMs + 60000);
      });
      return { ...base, channel: 'sandbox', qrStatus: 'pending', qrImage, expiresAt, checkoutUrl: null };
    }
    if (mode === 'payway-qr') {
      atomic(() => {
        db.prepare(
          "INSERT INTO subscription_orders(id,user_id,plan_id,amount_cents,currency,status,channel,merchant_id,created) VALUES(?,?,?,?,?,'pending','bridge',?,?)"
        ).run(orderId, id, SUBSCRIPTION_PLAN_ID, SUBSCRIPTION_AMOUNT_CENTS, SUBSCRIPTION_CURRENCY, effectiveMerchantId, nowMs);
        db.prepare("INSERT INTO subscription_qr_attempts(order_id,merchant_id,status,next_poll) VALUES(?,?,'creating',?)").run(
          orderId,
          effectiveMerchantId,
          nowMs
        );
      });
      try {
        const r = await bridgeRequest(
          bridgeUrl,
          {
            orderId,
            amountCents: SUBSCRIPTION_AMOUNT_CENTS,
            currency: SUBSCRIPTION_CURRENCY,
            paymentMode: 'khqr',
            paymentLink: paywayUrl,
            merchantId: effectiveMerchantId,
          },
          { order: orderId, timeout: 45000 }
        );
        require(
          r.orderId === orderId &&
            r.amountCents === SUBSCRIPTION_AMOUNT_CENTS &&
            r.currency === SUBSCRIPTION_CURRENCY &&
            r.merchantId === effectiveMerchantId &&
            validId(r.attemptId) &&
            validId(r.checkoutId) &&
            Number.isSafeInteger(r.expiresAt) &&
            r.expiresAt > Date.now() &&
            r.expiresAt <= Date.now() + 900000 &&
            validKhqr(r.qrString, SUBSCRIPTION_AMOUNT_CENTS),
          502,
          'Invalid provider KHQR checkout'
        );
        const url = r.checkoutUrl ? checkoutUrl(r.checkoutUrl) : null;
        const qrImage = renderKhqr(r.qrString);
        atomic(() => {
          db.prepare("UPDATE subscription_qr_attempts SET attempt_id=?,checkout_id=?,qr_hash=?,qr_image=?,expires=?,status='pending',next_poll=? WHERE order_id=?").run(
            r.attemptId,
            r.checkoutId,
            createHash('sha256').update(r.qrString).digest('hex'),
            qrImage,
            r.expiresAt,
            clock(),
            orderId
          );
          db.prepare('UPDATE subscription_orders SET checkout_url=? WHERE id=?').run(url, orderId);
        });
        return { ...base, channel: 'payway-qr', qrStatus: 'pending', qrImage, expiresAt: r.expiresAt, checkoutUrl: url };
      } catch {
        db.prepare("UPDATE subscription_qr_attempts SET status='failed' WHERE order_id=? AND status='creating'").run(orderId);
        throw fail(502, 'Could not create a fresh verified ABA QR. No subscription was activated.');
      }
    }
    db.prepare(
      "INSERT INTO subscription_orders(id,user_id,plan_id,amount_cents,currency,status,channel,merchant_id,created) VALUES(?,?,?,?,?,'pending','bridge',?,?)"
    ).run(orderId, id, SUBSCRIPTION_PLAN_ID, SUBSCRIPTION_AMOUNT_CENTS, SUBSCRIPTION_CURRENCY, effectiveMerchantId, nowMs);
    try {
      const response = await bridgeRequest(
        bridgeUrl,
        {
          orderId,
          amountCents: SUBSCRIPTION_AMOUNT_CENTS,
          currency: SUBSCRIPTION_CURRENCY,
          ...(effectiveMerchantId ? { merchantId: effectiveMerchantId } : {}),
        },
        { order: orderId }
      );
      const url = checkoutUrl(response.checkoutUrl);
      db.prepare('UPDATE subscription_orders SET checkout_url=? WHERE id=?').run(url, orderId);
      return { ...base, channel: 'bridge', qrStatus: null, qrImage: null, expiresAt: null, checkoutUrl: url };
    } catch {
      throw fail(502, 'Payment checkout unavailable; no subscription was activated');
    }
  }

  function grantSubscriptionPeriod(userId, orderId, settledAt) {
    const current = db.prepare('SELECT * FROM subscriptions WHERE user_id=?').get(userId);
    const active = current && current.status === 'active' && current.expires_at > settledAt;
    const periodStart = active ? current.expires_at : settledAt;
    const periodEnd = addUtcCalendarMonth(periodStart, 1);
    const startedAt = active ? current.started_at : settledAt;
    db.prepare(
      `INSERT INTO subscriptions(user_id, plan_id, status, started_at, expires_at, revoked_at, last_order_id, updated_at)
       VALUES(?, ?, 'active', ?, ?, NULL, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         plan_id=excluded.plan_id,
         status='active',
         started_at=excluded.started_at,
         expires_at=excluded.expires_at,
         revoked_at=NULL,
         last_order_id=excluded.last_order_id,
         updated_at=excluded.updated_at`
    ).run(userId, SUBSCRIPTION_PLAN_ID, startedAt, periodEnd, orderId, settledAt);
    return { periodStart, periodEnd };
  }

  function settle(raw, headers) {
    require(bridgeEnabled, 503, 'Automatic payments are not configured');
    const stamp = headers['x-payment-timestamp'];
    const signature = headers['x-payment-signature'];
    require(
      typeof stamp === 'string' &&
        /^\d{10}$/.test(stamp) &&
        Math.abs(Date.now() / 1000 - Number(stamp)) <= 300 &&
        typeof signature === 'string' &&
        /^[a-f0-9]{64}$/.test(signature),
      401,
      'Invalid payment signature'
    );
    const expected = createHmac('sha256', secret).update(stamp + '.').update(raw).digest();
    require(timingSafeEqual(expected, Buffer.from(signature, 'hex')), 401, 'Invalid payment signature');
    let event;
    try {
      event = JSON.parse(raw.toString());
    } catch {
      throw fail(400, 'Invalid payment event');
    }
    if (event && typeof event.orderId === 'string' && db.prepare('SELECT 1 FROM subscription_orders WHERE id=?').get(event.orderId)) {
      return settleSubscriptionVerified(event);
    }
    return settleVerified(event);
  }

  function settleVerified(event) {
    require(
      event &&
        event.status === 'settled' &&
        event.currency === 'USD' &&
        typeof event.orderId === 'string' &&
        typeof event.transactionId === 'string' &&
        /^[A-Za-z0-9_.:-]{1,160}$/.test(event.transactionId) &&
        positive(event.amountCents),
      400,
      'Invalid settlement event'
    );
    return atomic(() => {
      const order = db.prepare('SELECT * FROM topup_orders WHERE id=?').get(event.orderId);
      require(order && order.channel === 'bridge' && order.amount_cents === event.amountCents, 409, 'Order or amount mismatch');
      const q = db.prepare('SELECT * FROM topup_qr_attempts WHERE order_id=?').get(order.id);
      if (q) checkBinding(event, order, q);
      if (order.status === 'paid') {
        require(order.provider_txn === event.transactionId, 409, 'Order already settled with a different transaction');
        return { ok: true, duplicate: true };
      }
      require(!txnUsedAnywhere(event.transactionId), 409, 'Transaction already used');
      move(order.user_id, order.coins, 'topup', 'payment:' + event.transactionId);
      db.prepare("UPDATE topup_orders SET status='paid',provider_txn=?,paid_at=? WHERE id=?").run(event.transactionId, clock(), order.id);
      if (q) db.prepare("UPDATE topup_qr_attempts SET status='paid',qr_image=NULL WHERE order_id=?").run(order.id);
      return { ok: true, duplicate: false };
    });
  }

  function settleSubscriptionVerified(event, { allowSandbox = false } = {}) {
    require(
      event &&
        event.status === 'settled' &&
        typeof event.currency === 'string' &&
        event.currency.length > 0 &&
        typeof event.orderId === 'string' &&
        typeof event.transactionId === 'string' &&
        /^[A-Za-z0-9_.:-]{1,160}$/.test(event.transactionId) &&
        positive(event.amountCents),
      400,
      'Invalid settlement event'
    );
    return atomic(() => {
      const order = db.prepare('SELECT * FROM subscription_orders WHERE id=?').get(event.orderId);
      const expectedChannel = allowSandbox ? 'sandbox' : 'bridge';
      require(
        order &&
          order.channel === expectedChannel &&
          order.amount_cents === SUBSCRIPTION_AMOUNT_CENTS &&
          order.amount_cents === event.amountCents &&
          order.currency === SUBSCRIPTION_CURRENCY &&
          event.currency === SUBSCRIPTION_CURRENCY,
        409,
        'Order, currency or amount mismatch'
      );
      const q = db.prepare('SELECT * FROM subscription_qr_attempts WHERE order_id=?').get(order.id);
      if (q) {
        checkBinding(event, order, q);
      } else if (order.merchant_id) {
        require(event.merchantId === order.merchant_id, 409, 'Payment order, amount, merchant or checkout mismatch');
      }
      require(order.status !== 'refunded', 409, 'Order has been refunded');
      if (order.status === 'paid') {
        require(order.provider_txn === event.transactionId, 409, 'Order already settled with a different transaction');
        return {
          ok: true,
          duplicate: true,
          subscription: getSubscription(order.user_id),
          order: getSubscriptionOrder(order.user_id, order.id),
        };
      }
      require(!txnUsedAnywhere(event.transactionId), 409, 'Transaction already used');
      const nowMs = clock();
      const { periodStart, periodEnd } = grantSubscriptionPeriod(order.user_id, order.id, nowMs);
      db.prepare("UPDATE subscription_orders SET status='paid',provider_txn=?,paid_at=?,period_start=?,period_end=? WHERE id=?").run(
        event.transactionId,
        nowMs,
        periodStart,
        periodEnd,
        order.id
      );
      if (q) db.prepare("UPDATE subscription_qr_attempts SET status='paid',qr_image=NULL WHERE order_id=?").run(order.id);
      db.prepare(
        "UPDATE subscription_claims SET status='approved',reviewed_at=?,reviewer='system',review_note='Settled via verified payment' WHERE order_id=? AND status='submitted'"
      ).run(nowMs, order.id);
      db.prepare('INSERT INTO subscription_audit VALUES(?,?,?,?,?,?,?,?,?,?)').run(
        randomUUID(),
        order.id,
        order.user_id,
        event.transactionId,
        'settled',
        allowSandbox ? 'sandbox' : 'payment-bridge',
        allowSandbox ? 'Sandbox settlement simulation' : 'Verified payment settlement',
        periodStart,
        periodEnd,
        nowMs
      );
      return {
        ok: true,
        duplicate: false,
        subscription: getSubscription(order.user_id),
        order: getSubscriptionOrder(order.user_id, order.id),
      };
    });
  }

  function sandboxSettleSubscription(userId, orderId, transactionId) {
    require(mode === 'sandbox' && !production, 404, 'Not found');
    const order = db.prepare('SELECT * FROM subscription_orders WHERE id=? AND user_id=?').get(orderId, userId);
    require(order && order.channel === 'sandbox', 404, 'Subscription order not found');
    const q = db.prepare('SELECT * FROM subscription_qr_attempts WHERE order_id=?').get(order.id);
    const txn = typeof transactionId === 'string' && transactionId.trim() ? transactionId.trim() : 'SANDBOX-' + order.id.slice(0, 8).toUpperCase();
    return settleSubscriptionVerified(
      {
        orderId: order.id,
        attemptId: q?.attempt_id,
        checkoutId: q?.checkout_id,
        merchantId: q?.merchant_id || order.merchant_id,
        amountCents: SUBSCRIPTION_AMOUNT_CENTS,
        currency: SUBSCRIPTION_CURRENCY,
        status: 'settled',
        transactionId: txn,
      },
      { allowSandbox: true }
    );
  }

  // Poll trusted provider status independently of the reader's browser.
  // 'approved' is only a checkout signal. Only verified 'settled' credits.
  let polling = false;
  let closed = false;
  const controller = new AbortController();

  async function pollOneAttempt(q, { orderTable, qrTable, settleFn }) {
    const nowMs = clock();
    db.prepare(`UPDATE ${qrTable} SET next_poll=? WHERE order_id=?`).run(nowMs + (q.expires > nowMs ? 3000 : 60000), q.order_id);
    try {
      const event = await bridgeRequest(
        statusUrl,
        { orderId: q.order_id, attemptId: q.attempt_id, checkoutId: q.checkout_id, merchantId: q.merchant_id },
        { signal: controller.signal }
      );
      if (closed) return;
      const order = db.prepare(`SELECT * FROM ${orderTable} WHERE id=?`).get(q.order_id);
      checkBinding(event, order, q);
      if (event.status === 'settled') {
        settleFn(event);
        return;
      }
      const status = {
        request_qr: 'pending',
        pending: 'pending',
        scanned: 'scanned',
        rqpay: 'processing',
        'processing-payment': 'processing',
        processing: 'processing',
        approved: 'verifying',
        expired: 'expired',
        failed: 'failed',
      }[event.status];
      require(status, 502, 'Unknown provider status');
      // Never regress an approved checkout to unpaid; retain it for reconciliation.
      db.prepare(
        `UPDATE ${qrTable} SET status=CASE WHEN status='verifying' AND ?!='verifying' THEN status WHEN status IN ('expired','failed') AND ? IN ('pending','scanned','processing') THEN status ELSE ? END WHERE order_id=? AND status!='paid'`
      ).run(status, status, status, q.order_id);
    } catch (err) {
      /* No activation/credit on timeouts, invalid status or mismatched payment. Retry safely. */
      if (!closed && err?.message) console.warn(`[payment-poll] order=${q.order_id} error=${err.message}`);
    }
  }

  async function pollPending() {
    if (!qrEnabled || polling || closed) return;
    polling = true;
    try {
      const nowMs = clock();
      const pendingTopups = db
        .prepare(
          `SELECT q.*,o.amount_cents FROM topup_qr_attempts q JOIN topup_orders o ON o.id=q.order_id
           WHERE o.status='pending' AND q.attempt_id IS NOT NULL AND q.next_poll<=? AND q.expires>? ORDER BY q.next_poll LIMIT 8`
        )
        .all(nowMs, nowMs - 86400000);
      const pendingSubs = db
        .prepare(
          `SELECT q.*,o.amount_cents FROM subscription_qr_attempts q JOIN subscription_orders o ON o.id=q.order_id
           WHERE o.status='pending' AND o.channel='bridge' AND q.attempt_id IS NOT NULL AND q.next_poll<=? AND q.expires>? ORDER BY q.next_poll LIMIT 8`
        )
        .all(nowMs, nowMs - 86400000);
      await Promise.all([
        ...pendingTopups.map(q => pollOneAttempt(q, { orderTable: 'topup_orders', qrTable: 'topup_qr_attempts', settleFn: settleVerified })),
        ...pendingSubs.map(q =>
          pollOneAttempt(q, { orderTable: 'subscription_orders', qrTable: 'subscription_qr_attempts', settleFn: settleSubscriptionVerified })
        ),
      ]);
    } finally {
      polling = false;
    }
  }

  function stopPolling() {
    closed = true;
    controller.abort();
  }

  function claim(id, orderId, reference) {
    const txn = normalizeRef(reference);
    return atomic(() => {
      const order = db.prepare('SELECT * FROM topup_orders WHERE id=? AND user_id=?').get(orderId, id);
      const qrAttempt = order?.channel === 'bridge' ? db.prepare('SELECT * FROM topup_qr_attempts WHERE order_id=?').get(orderId) : null;
      const nowMs = clock();
      require(order && (order.channel === 'payway-manual' || qrFallbackAllowed(order, qrAttempt, nowMs)), 404, 'Top-up order not found');
      require(order.status === 'pending', 409, 'This top-up has already been credited');
      require(!txnUsedAnywhere(txn), 409, 'This reference has already been used; contact support');
      const existing = db.prepare('SELECT * FROM topup_claims WHERE order_id=?').get(orderId);
      if (existing?.status === 'submitted') {
        require(existing.transaction_ref === txn, 409, 'This order is already under review; contact support to correct it');
        return { ok: true, reviewStatus: 'submitted' };
      }
      require(!(existing?.status === 'rejected' && existing.transaction_ref === txn), 409, 'This reference was rejected; contact support or enter a corrected reference');
      db.prepare(
        `INSERT INTO topup_claims(order_id,transaction_ref,status,submitted_at) VALUES(?,?,'submitted',?)
         ON CONFLICT(order_id) DO UPDATE SET transaction_ref=excluded.transaction_ref,status='submitted',submitted_at=excluded.submitted_at,reviewed_at=NULL,reviewer=NULL,review_note=NULL`
      ).run(orderId, txn, nowMs);
      return { ok: true, reviewStatus: 'submitted' };
    });
  }

  function claimSubscription(id, orderId, reference) {
    const txn = normalizeRef(reference);
    return atomic(() => {
      const order = db.prepare('SELECT * FROM subscription_orders WHERE id=? AND user_id=?').get(orderId, id);
      const qrAttempt =
        order && ['bridge', 'sandbox'].includes(order.channel)
          ? db.prepare('SELECT * FROM subscription_qr_attempts WHERE order_id=?').get(orderId)
          : null;
      const nowMs = clock();
      require(order && (order.channel === 'payway-manual' || qrFallbackAllowed(order, qrAttempt, nowMs)), 404, 'Subscription order not found');
      require(order.status === 'pending', 409, 'This subscription order has already been settled');
      require(!txnUsedAnywhere(txn), 409, 'This reference has already been used; contact support');
      const existing = db.prepare('SELECT * FROM subscription_claims WHERE order_id=?').get(orderId);
      if (existing?.status === 'submitted') {
        require(existing.transaction_ref === txn, 409, 'This order is already under review; contact support to correct it');
        return { ok: true, reviewStatus: 'submitted' };
      }
      require(
        !(existing?.status === 'rejected' && existing.transaction_ref === txn),
        409,
        'This reference was rejected; contact support or enter a corrected reference'
      );
      db.prepare(
        `INSERT INTO subscription_claims(order_id,transaction_ref,status,submitted_at) VALUES(?,?,'submitted',?)
         ON CONFLICT(order_id) DO UPDATE SET transaction_ref=excluded.transaction_ref,status='submitted',submitted_at=excluded.submitted_at,reviewed_at=NULL,reviewer=NULL,review_note=NULL`
      ).run(orderId, txn, nowMs);
      return { ok: true, reviewStatus: 'submitted' };
    });
  }

  // Operator-only functions: exposed through the local server CLI, never an
  // HTTP route or Directus editor permissions. A reference is NOT proof.
  const reviewQueue = () =>
    db
      .prepare(
        `SELECT o.id AS orderId,u.email,o.amount_cents AS amountCents,o.coins,o.created,c.transaction_ref AS transactionRef,c.submitted_at AS submittedAt,
         (SELECT COUNT(*) FROM topup_claims AS other WHERE other.transaction_ref=c.transaction_ref AND other.status='submitted') AS competingClaims
         FROM topup_claims c JOIN topup_orders o ON o.id=c.order_id JOIN users u ON u.id=o.user_id
         WHERE o.channel IN ('payway-manual','bridge') AND o.status='pending' AND c.status='submitted' ORDER BY c.submitted_at LIMIT 500`
      )
      .all();

  function review({ orderId, transactionRef, amountCents, reviewer, note, action, verified = false }) {
    const txn = normalizeRef(transactionRef);
    require(
      ['approved', 'rejected'].includes(action) &&
        typeof reviewer === 'string' &&
        reviewer.trim().length >= 2 &&
        reviewer.length <= 120 &&
        typeof note === 'string' &&
        note.trim().length >= 5 &&
        note.length <= 500,
      400,
      'Reviewer and review note are required'
    );
    if (action === 'approved') require(verified === true && positive(amountCents), 400, 'Confirm verified merchant settlement and exact USD amount');
    return atomic(() => {
      const order = db.prepare('SELECT * FROM topup_orders WHERE id=?').get(orderId);
      const entry = db.prepare('SELECT * FROM topup_claims WHERE order_id=?').get(orderId);
      require(order && ['payway-manual', 'bridge'].includes(order.channel) && entry && entry.transaction_ref === txn, 404, 'Matching manual claim not found');
      if (order.status === 'paid') {
        require(action === 'approved' && order.provider_txn === txn && order.amount_cents === amountCents, 409, 'Order already settled');
        return { ok: true, duplicate: true, balance: balance(order.user_id) };
      }
      require(entry.status === 'submitted', 409, 'Claim is not awaiting review');
      const nowMs = clock();
      if (action === 'approved') {
        require(order.amount_cents === amountCents, 409, 'Verified USD amount does not match the order');
        require(!txnUsedAnywhere(txn), 409, 'This transaction has already been credited');
        const competition = db.prepare("SELECT COUNT(*) AS n FROM topup_claims WHERE transaction_ref=? AND status='submitted'").get(txn).n;
        require(competition === 1, 409, 'Multiple customers claimed this reference. Verify ownership and reject the incorrect claims first.');
        move(order.user_id, order.coins, 'topup', 'payment:' + txn);
        db.prepare("UPDATE topup_orders SET status='paid',provider_txn=?,paid_at=? WHERE id=?").run(txn, nowMs, orderId);
        db.prepare("UPDATE topup_qr_attempts SET status='paid',qr_image=NULL WHERE order_id=?").run(orderId);
      }
      db.prepare('UPDATE topup_claims SET status=?,reviewed_at=?,reviewer=?,review_note=? WHERE order_id=?').run(
        action,
        nowMs,
        reviewer.trim(),
        note.trim(),
        orderId
      );
      db.prepare('INSERT INTO topup_review_audit VALUES(?,?,?,?,?,?,?)').run(randomUUID(), orderId, txn, action, reviewer.trim(), note.trim(), nowMs);
      return { ok: true, duplicate: false, balance: balance(order.user_id) };
    });
  }

  const reviewSubscriptionQueue = () =>
    db
      .prepare(
        `SELECT o.id AS orderId,u.email,o.amount_cents AS amountCents,o.currency,o.created,c.transaction_ref AS transactionRef,c.submitted_at AS submittedAt,
         (SELECT COUNT(*) FROM subscription_claims AS other WHERE other.transaction_ref=c.transaction_ref AND other.status='submitted') AS competingClaims
         FROM subscription_claims c JOIN subscription_orders o ON o.id=c.order_id JOIN users u ON u.id=o.user_id
         WHERE o.channel IN ('payway-manual','bridge','sandbox') AND o.status='pending' AND c.status='submitted' ORDER BY c.submitted_at LIMIT 500`
      )
      .all();

  function reviewSubscription({ orderId, transactionRef, amountCents, reviewer, note, action, verified = false }) {
    const txn = normalizeRef(transactionRef);
    require(
      ['approved', 'rejected'].includes(action) &&
        typeof reviewer === 'string' &&
        reviewer.trim().length >= 2 &&
        reviewer.length <= 120 &&
        typeof note === 'string' &&
        note.trim().length >= 5 &&
        note.length <= 500,
      400,
      'Reviewer and review note are required'
    );
    if (action === 'approved') require(verified === true && positive(amountCents), 400, 'Confirm verified merchant settlement and exact USD amount');
    return atomic(() => {
      const order = db.prepare('SELECT * FROM subscription_orders WHERE id=?').get(orderId);
      const entry = db.prepare('SELECT * FROM subscription_claims WHERE order_id=?').get(orderId);
      require(order && ['payway-manual', 'bridge', 'sandbox'].includes(order.channel) && entry && entry.transaction_ref === txn, 404, 'Matching manual claim not found');
      require(order.status !== 'refunded', 409, 'Order has been refunded');
      if (order.status === 'paid') {
        require(action === 'approved' && order.provider_txn === txn && order.amount_cents === amountCents, 409, 'Order already settled');
        return { ok: true, duplicate: true, subscription: getSubscription(order.user_id) };
      }
      require(entry.status === 'submitted', 409, 'Claim is not awaiting review');
      const nowMs = clock();
      let periodStart = null;
      let periodEnd = null;
      if (action === 'approved') {
        require(order.amount_cents === amountCents, 409, 'Verified USD amount does not match the order');
        require(!txnUsedAnywhere(txn), 409, 'This transaction has already been used');
        const competition = db.prepare("SELECT COUNT(*) AS n FROM subscription_claims WHERE transaction_ref=? AND status='submitted'").get(txn).n;
        require(competition === 1, 409, 'Multiple customers claimed this reference. Verify ownership and reject the incorrect claims first.');
        ({ periodStart, periodEnd } = grantSubscriptionPeriod(order.user_id, orderId, nowMs));
        db.prepare("UPDATE subscription_orders SET status='paid',provider_txn=?,paid_at=?,period_start=?,period_end=? WHERE id=?").run(
          txn,
          nowMs,
          periodStart,
          periodEnd,
          orderId
        );
        db.prepare("UPDATE subscription_qr_attempts SET status='paid',qr_image=NULL WHERE order_id=?").run(orderId);
      }
      db.prepare('UPDATE subscription_claims SET status=?,reviewed_at=?,reviewer=?,review_note=? WHERE order_id=?').run(
        action,
        nowMs,
        reviewer.trim(),
        note.trim(),
        orderId
      );
      db.prepare('INSERT INTO subscription_audit VALUES(?,?,?,?,?,?,?,?,?,?)').run(
        randomUUID(),
        orderId,
        order.user_id,
        txn,
        action,
        reviewer.trim(),
        note.trim(),
        periodStart,
        periodEnd,
        nowMs
      );
      return { ok: true, duplicate: false, subscription: getSubscription(order.user_id) };
    });
  }

  function refundSubscription({ orderId, reviewer, note }) {
    require(
      typeof orderId === 'string' &&
        orderId.length > 0 &&
        typeof reviewer === 'string' &&
        reviewer.trim().length >= 2 &&
        reviewer.length <= 120 &&
        typeof note === 'string' &&
        note.trim().length >= 5 &&
        note.length <= 500,
      400,
      'Order ID, reviewer and refund note are required'
    );
    return atomic(() => {
      const order = db.prepare('SELECT * FROM subscription_orders WHERE id=?').get(orderId);
      require(order, 404, 'Subscription order not found');
      if (order.status === 'refunded') {
        return {
          ok: true,
          duplicate: true,
          subscription: getSubscription(order.user_id),
          order: getSubscriptionOrder(order.user_id, order.id),
        };
      }
      require(order.status === 'paid', 409, 'Only paid subscription orders can be refunded');
      const nowMs = clock();
      db.prepare("UPDATE subscription_orders SET status='refunded',refunded_at=? WHERE id=?").run(nowMs, order.id);
      db.prepare("UPDATE subscriptions SET status='revoked',revoked_at=?,updated_at=? WHERE user_id=?").run(nowMs, nowMs, order.user_id);
      db.prepare('INSERT INTO subscription_audit VALUES(?,?,?,?,?,?,?,?,?,?)').run(
        randomUUID(),
        order.id,
        order.user_id,
        order.provider_txn,
        'refunded',
        reviewer.trim(),
        note.trim(),
        order.period_start,
        order.period_end,
        nowMs
      );
      return {
        ok: true,
        duplicate: false,
        subscription: getSubscription(order.user_id),
        order: getSubscriptionOrder(order.user_id, order.id),
      };
    });
  }

  return {
    snapshot,
    subscriptionSnapshot,
    access,
    owned,
    canAccess,
    hasActiveSubscription,
    getSubscription,
    purchase,
    topup,
    createSubscriptionOrder,
    settle,
    settleSubscriptionVerified,
    sandboxSettleSubscription,
    claim,
    claimSubscription,
    review,
    reviewQueue,
    reviewSubscription,
    reviewSubscriptionQueue,
    refundSubscription,
    enabled,
    mode,
    pollPending,
    stopPolling,
  };
}
