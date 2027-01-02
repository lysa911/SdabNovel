import { randomUUID } from 'node:crypto';
import KHQRPay, { KHQRPayError, webhooks } from 'khqrpay';
import { renderKhqr } from './khqr.mjs';

const fail = (status, message) => Object.assign(new Error(message), { status });
const require = (value, status, message) => {
  if (!value) throw fail(status, message);
};
const positive = n => Number.isSafeInteger(n) && n > 0 && n <= 100000000;
const isPaidChapter = c => c.paid === true || (Number.isSafeInteger(c.price) && c.price > 0);

export const SUBSCRIPTION_PLAN_ID = 'monthly-pass';
export const SUBSCRIPTION_AMOUNT_CENTS = 200;
export const SUBSCRIPTION_CURRENCY = 'USD';
export const SUBSCRIPTION_PRICE_USD = '2.00';
export const SUBSCRIPTION_MERCHANT_NAME = 'SdabNovel';
export const EXPIRY_REREAD_GRACE_MS = 70 * 60 * 1000;
const PROVIDER_MAX_RETRY_WAIT_SEC = 60;
const ORDER_ID_RE = /^[A-Za-z0-9_-]{1,100}$/;

// Optional API copy localization. Default language stays English so every
// existing client contract is unchanged unless a caller explicitly requests
// 'km'. Payment verification, pricing, entitlements, and timestamps never
// depend on these labels.
const API_COPY = {
  en: {
    planName: 'SdabNovel Monthly Pass',
    renewalNote:
      'Manual renewal only. Your pass lasts 1 calendar month from confirmed payment and expires on that date unless you pay again.',
    pricingSummary:
      'The $2.00 USD monthly pass unlocks every playable book and chapter while active; free chapters always stay free.',
    refundSummary:
      'Approved refunds require Order ID and ABA transaction reference, are returned to the original payment method, and immediately revoke the active pass.',
    eligibility: (books, chapters, paid, free) =>
      `${books} playable ${books === 1 ? 'book' : 'books'} (${chapters} ${chapters === 1 ? 'chapter' : 'chapters'}, ${paid} paid, ${free} free)`,
  },
  km: {
    planName: 'សមាជិកភាពប្រចាំខែ SdabNovel',
    renewalNote:
      'បន្តដោយដៃតែប៉ុណ្ណោះ។ សមាជិកភាពរបស់អ្នកមានរយៈពេល ១ ខែប្រតិទិន គិតចាប់ពីការបង់ប្រាក់ដែលបានផ្ទៀងផ្ទាត់ ហើយនឹងផុតកំណត់នៅថ្ងៃនោះ លុះត្រាតែអ្នកបង់ប្រាក់ម្តងទៀត។',
    pricingSummary:
      'សមាជិកភាពប្រចាំខែតម្លៃ $2.00 USD បើកសៀវភៅ និងជំពូកដែលអាចស្តាប់បានទាំងអស់ ខណៈសមាជិកភាពសកម្ម។ ជំពូកឥតគិតថ្លៃនៅតែឥតគិតថ្លៃជានិច្ច។',
    refundSummary:
      'ការសងប្រាក់វិញដែលត្រូវបានអនុម័តត្រូវការ Order ID និងលេខយោងប្រតិបត្តិការ ABA ត្រូវបានផ្តល់ជូនតាមវិធីបង់ប្រាក់ដើម ហើយផ្អាកសមាជិកភាពសកម្មភ្លាមៗ។',
    eligibility: (books, chapters, paid, free) =>
      `${books} សៀវភៅអាចស្តាប់បាន (${chapters} ជំពូក, ${paid} បង់ប្រាក់, ${free} ឥតគិតថ្លៃ)`,
  },
};
const copyOf = lang => API_COPY[lang === 'km' ? 'km' : 'en'];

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

function computeEligibility(books = [], lang = 'en') {
  const list = Array.isArray(books) ? books : [...books];
  const eligibleBooks = [];
  for (const b of list) {
    if (!b || !Array.isArray(b.chapters) || b.chapters.length === 0) continue;
    const paidChapterCount = b.chapters.filter(isPaidChapter).length;
    const freeChapterCount = b.chapters.length - paidChapterCount;
    eligibleBooks.push({
      slug: b.slug,
      title: b.t || b.title || b.slug,
      author: b.a || b.author || '',
      chapterCount: b.chapters.length,
      freeChapterCount,
      paidChapterCount,
      includedInPass: true,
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
    summaryText: copyOf(lang).eligibility(playableBookCount, totalChapterCount, paidChapterCount, freeChapterCount),
  };
  return { eligibleBooks, eligibilitySummary };
}

function subscriptionPlanMeta(books = [], lang = 'en') {
  const copy = copyOf(lang);
  const { eligibleBooks, eligibilitySummary } = computeEligibility(books, lang);
  return {
    id: SUBSCRIPTION_PLAN_ID,
    name: copy.planName,
    amountCents: SUBSCRIPTION_AMOUNT_CENTS,
    priceUsd: SUBSCRIPTION_PRICE_USD,
    currency: SUBSCRIPTION_CURRENCY,
    durationUnit: 'month',
    durationCount: 1,
    renewalType: 'manual',
    manualRenewal: true,
    autoRenew: false,
    renewalNote: copy.renewalNote,
    merchantName: SUBSCRIPTION_MERCHANT_NAME,
    eligibilityScope: 'all-playable-books',
    freeChaptersRemainFree: true,
    eligibleBooks,
    eligibilitySummary,
    pricingPolicy: {
      passCoverage: 'all-playable-books',
      freeChaptersRemainFree: true,
      summary: copy.pricingSummary,
    },
    refundPolicy: {
      windowDays: 7,
      revokesActivePass: true,
      summary: copy.refundSummary,
    },
  };
}

// Only the KHQRPay payment response fields we use are persisted. Amounts stay
// strings exactly as KHQRPay returned them so no floating-point rounding occurs.
function parseUsdMinor(value) {
  if (typeof value !== 'string' || !/^\d+\.\d{2}$/.test(value)) return null;
  const [whole, frac] = value.split('.');
  const cents = Number(whole) * 100 + Number(frac);
  return Number.isSafeInteger(cents) ? cents : null;
}

function parseProviderDateMs(value) {
  if (typeof value !== 'string' || !value) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function optionalString(value) {
  return value === undefined || value === null || typeof value === 'string';
}

function validatePaymentObjectShape(p) {
  if (!isPlainObject(p)) return false;
  if (typeof p.id !== 'string' || !p.id || p.id.length > 255) return false;
  if (typeof p.status !== 'string' || !p.status || p.status.length > 40) return false;
  if (
    !optionalString(p.amount) ||
    !optionalString(p.currency) ||
    !optionalString(p.requested_amount) ||
    !optionalString(p.requested_currency) ||
    !optionalString(p.settlement_amount) ||
    !optionalString(p.settlement_currency) ||
    !optionalString(p.reference_id) ||
    !optionalString(p.approved_at) ||
    !optionalString(p.scanned_at) ||
    !optionalString(p.created_at) ||
    !optionalString(p.expires_at) ||
    !optionalString(p.qr_string) ||
    !optionalString(p.checkout_url)
  ) {
    return false;
  }
  if (p.conversion_rate !== undefined && p.conversion_rate !== null) {
    if (typeof p.conversion_rate !== 'number' || !Number.isFinite(p.conversion_rate)) return false;
  }
  if (p.late !== undefined && typeof p.late !== 'boolean') return false;
  if (p.monitoring_gap !== undefined && typeof p.monitoring_gap !== 'boolean') return false;
  if (p.livemode !== undefined && typeof p.livemode !== 'boolean') return false;
  if (p.metadata !== undefined && p.metadata !== null && !isPlainObject(p.metadata)) return false;
  return true;
}

function validHttpsUrl(value) {
  if (typeof value !== 'string' || !value || value.length > 2048) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function createWallet(
  db,
  {
    secretKey = process.env.KHQRPAY_SECRET_KEY || '',
    webhookSecret = process.env.KHQRPAY_WEBHOOK_SECRET || '',
    baseUrl = process.env.KHQRPAY_BASE_URL || 'https://khqrpay.dev',
    storeId = process.env.KHQRPAY_STORE_ID || '',
    production = false,
    staging =
      (process.env.APP_ENV || process.env.DEPLOY_ENV || '').toLowerCase() === 'staging',
    now = Date.now,
    sleep = ms => new Promise(resolve => setTimeout(resolve, ms)),
    fetch: fetchImpl = globalThis.fetch,
    client: injectedClient = null,
  } = {}
) {
  const clock = typeof now === 'function' ? now : () => Date.now();
  const wait = typeof sleep === 'function' ? sleep : ms => new Promise(resolve => setTimeout(resolve, ms));
  const key = typeof secretKey === 'string' ? secretKey : '';
  const signingSecret = typeof webhookSecret === 'string' ? webhookSecret : '';
  let normalizedBaseUrl;
  try {
    const u = new URL(baseUrl);
    require(u.protocol === 'https:' || (u.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(u.hostname)), 500, 'KHQRPay base URL must use HTTPS');
    normalizedBaseUrl = u.href.replace(/\/+$/, '');
  } catch (err) {
    if (err?.status) throw err;
    throw Object.assign(new Error('Invalid KHQRPay base URL'), { status: 500 });
  }

  let client = injectedClient;
  let livemode = false;
  if (key) {
    require(/^kp_(live|test)_\S+$/.test(key), 500, 'Invalid KHQRPay secret key');
    livemode = key.startsWith('kp_live_');
    require(
      !(production || staging) || livemode,
      500,
      'KHQRPay live secret key (kp_live_...) is required in production and staging'
    );
    if (!client) {
      try {
        client = new KHQRPay(key, {
          baseUrl: normalizedBaseUrl,
          timeoutMs: 20000,
          ...(typeof fetchImpl === 'function' ? { fetch: fetchImpl } : {}),
        });
      } catch (err) {
        throw Object.assign(new Error('KHQRPay configuration error'), { status: 500 });
      }
    }
  }
  const enabled = Boolean(key && client);
  const webhookConfigured = Boolean(signingSecret);

  db.exec(`
    CREATE TABLE IF NOT EXISTS wallets(user_id TEXT PRIMARY KEY REFERENCES users(id),balance INTEGER NOT NULL DEFAULT 0 CHECK(balance>=0 AND balance<=100000000));
    CREATE TABLE IF NOT EXISTS wallet_ledger(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id), delta INTEGER NOT NULL CHECK(delta!=0),balance_after INTEGER NOT NULL CHECK(balance_after>=0),kind TEXT NOT NULL,reference TEXT NOT NULL UNIQUE,created INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS ledger_user ON wallet_ledger(user_id,created);
    CREATE TABLE IF NOT EXISTS entitlements(user_id TEXT NOT NULL REFERENCES users(id),slug TEXT NOT NULL,chapter INTEGER NOT NULL CHECK(chapter>=0),coins INTEGER NOT NULL CHECK(coins>=0),created INTEGER NOT NULL,PRIMARY KEY(user_id,slug,chapter));

    -- Legacy tables are kept read-only so existing databases open cleanly and
    -- historical coin wallet / top-up / PayWay rows are never destroyed. New
    -- payments use khqrpay_*.
    CREATE TABLE IF NOT EXISTS topup_orders(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),package_id TEXT NOT NULL,coins INTEGER NOT NULL CHECK(coins>0),amount_cents INTEGER NOT NULL CHECK(amount_cents>0),status TEXT NOT NULL CHECK(status IN ('pending','paid')),provider_txn TEXT UNIQUE,checkout_url TEXT,created INTEGER NOT NULL,paid_at INTEGER);
    CREATE TABLE IF NOT EXISTS topup_qr_attempts(order_id TEXT PRIMARY KEY REFERENCES topup_orders(id),attempt_id TEXT UNIQUE,checkout_id TEXT UNIQUE,merchant_id TEXT NOT NULL,qr_hash TEXT UNIQUE,qr_image TEXT,expires INTEGER,status TEXT NOT NULL CHECK(status IN ('creating','pending','scanned','processing','verifying','expired','failed','paid')),next_poll INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS topup_claims(order_id TEXT PRIMARY KEY REFERENCES topup_orders(id),transaction_ref TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN ('submitted','rejected','approved')),submitted_at INTEGER NOT NULL,reviewed_at INTEGER,reviewer TEXT,review_note TEXT);
    CREATE TABLE IF NOT EXISTS topup_review_audit(id TEXT PRIMARY KEY,order_id TEXT NOT NULL REFERENCES topup_orders(id),transaction_ref TEXT NOT NULL,action TEXT NOT NULL CHECK(action IN ('approved','rejected')),reviewer TEXT NOT NULL,note TEXT NOT NULL,created INTEGER NOT NULL);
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
    CREATE TABLE IF NOT EXISTS subscription_claims(
      order_id TEXT PRIMARY KEY REFERENCES subscription_orders(id),
      transaction_ref TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('submitted','rejected','approved')),
      submitted_at INTEGER NOT NULL,
      reviewed_at INTEGER,
      reviewer TEXT,
      review_note TEXT
    );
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
    CREATE TRIGGER IF NOT EXISTS wallet_ledger_no_update BEFORE UPDATE ON wallet_ledger BEGIN SELECT RAISE(ABORT, 'Append-only ledger'); END;
    CREATE TRIGGER IF NOT EXISTS wallet_ledger_no_delete BEFORE DELETE ON wallet_ledger BEGIN SELECT RAISE(ABORT, 'Append-only ledger'); END;
    CREATE TRIGGER IF NOT EXISTS topup_review_audit_no_update BEFORE UPDATE ON topup_review_audit BEGIN SELECT RAISE(ABORT, 'Append-only audit'); END;
    CREATE TRIGGER IF NOT EXISTS topup_review_audit_no_delete BEFORE DELETE ON topup_review_audit BEGIN SELECT RAISE(ABORT, 'Append-only audit'); END;
    CREATE TRIGGER IF NOT EXISTS subscription_audit_no_update BEFORE UPDATE ON subscription_audit BEGIN SELECT RAISE(ABORT, 'Append-only audit'); END;
    CREATE TRIGGER IF NOT EXISTS subscription_audit_no_delete BEFORE DELETE ON subscription_audit BEGIN SELECT RAISE(ABORT, 'Append-only audit'); END;

    CREATE TABLE IF NOT EXISTS khqrpay_orders(
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      plan_id TEXT NOT NULL CHECK(plan_id='monthly-pass'),
      amount_cents INTEGER NOT NULL CHECK(amount_cents=200),
      currency TEXT NOT NULL CHECK(currency='USD'),
      status TEXT NOT NULL CHECK(status IN ('pending','paid','cancelled','held','refunded')),
      paid_payment_id TEXT,
      paid_attempt_id TEXT,
      period_start INTEGER,
      period_end INTEGER,
      created INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      paid_at INTEGER,
      refunded_at INTEGER
    );
    CREATE INDEX IF NOT EXISTS khqrpay_orders_user ON khqrpay_orders(user_id, created);
    CREATE INDEX IF NOT EXISTS khqrpay_orders_status ON khqrpay_orders(status);
    CREATE TABLE IF NOT EXISTS khqrpay_attempts(
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES khqrpay_orders(id),
      attempt_no INTEGER NOT NULL CHECK(attempt_no>=1),
      idempotency_key TEXT NOT NULL UNIQUE,
      payment_id TEXT UNIQUE,
      livemode INTEGER NOT NULL CHECK(livemode IN (0,1)),
      status TEXT NOT NULL CHECK(status IN ('creating','pending','scanned','paid','expired','failed','unknown')),
      provider_status TEXT,
      amount TEXT,
      currency TEXT,
      requested_amount TEXT,
      requested_currency TEXT,
      settlement_amount TEXT,
      settlement_currency TEXT,
      conversion_rate REAL,
      reference_id TEXT,
      metadata_json TEXT,
      qr_string TEXT,
      checkout_url TEXT,
      approved_at TEXT,
      scanned_at TEXT,
      provider_created_at TEXT,
      expires_at_iso TEXT,
      expires_at_ms INTEGER,
      monitoring_gap INTEGER NOT NULL DEFAULT 0 CHECK(monitoring_gap IN (0,1)),
      late INTEGER NOT NULL DEFAULT 0 CHECK(late IN (0,1)),
      paid_at INTEGER,
      provider_error_code TEXT,
      expiry_check_due INTEGER,
      expiry_checked_at INTEGER,
      expiry_check_attempts INTEGER NOT NULL DEFAULT 0,
      raw_json TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      UNIQUE(order_id, attempt_no)
    );
    CREATE INDEX IF NOT EXISTS khqrpay_attempts_due ON khqrpay_attempts(expiry_check_due);
    CREATE INDEX IF NOT EXISTS khqrpay_attempts_order ON khqrpay_attempts(order_id, attempt_no);
    CREATE TABLE IF NOT EXISTS khqrpay_webhook_events(
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      livemode INTEGER NOT NULL,
      is_test INTEGER NOT NULL DEFAULT 0,
      payment_id TEXT,
      event_created TEXT,
      received_at INTEGER NOT NULL,
      processed_at INTEGER,
      outcome TEXT,
      error TEXT,
      payload_json TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS khqrpay_webhook_events_received ON khqrpay_webhook_events(received_at);
    CREATE TABLE IF NOT EXISTS khqrpay_review_flags(
      id TEXT PRIMARY KEY,
      payment_id TEXT NOT NULL,
      order_id TEXT,
      event_id TEXT,
      reason TEXT NOT NULL CHECK(reason IN (
        'missing_order','amount_mismatch','order_mismatch','payment_id_mismatch',
        'second_payment','cancelled_order','held_order','refunded_order',
        'status_mismatch','invalid_payment','paid_without_webhook',
        'payment_not_found','store_mismatch','other'
      )),
      status TEXT NOT NULL CHECK(status IN ('open','resolved')),
      details_json TEXT NOT NULL,
      created INTEGER NOT NULL,
      resolved_at INTEGER,
      resolved_by TEXT,
      resolution_note TEXT,
      UNIQUE(payment_id, reason)
    );
    CREATE INDEX IF NOT EXISTS khqrpay_review_flags_status ON khqrpay_review_flags(status, created);
    CREATE TABLE IF NOT EXISTS khqrpay_order_audit(
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES khqrpay_orders(id),
      user_id TEXT NOT NULL,
      payment_id TEXT,
      action TEXT NOT NULL CHECK(action IN (
        'order_created','attempt_created','attempt_failed','settled','held','released',
        'cancelled','refunded','attempt_expired','attempt_unknown','flag_opened',
        'flag_resolved','expiry_check'
      )),
      actor TEXT NOT NULL,
      note TEXT NOT NULL,
      period_start INTEGER,
      period_end INTEGER,
      created INTEGER NOT NULL
    );
    CREATE TRIGGER IF NOT EXISTS khqrpay_order_audit_no_update BEFORE UPDATE ON khqrpay_order_audit BEGIN SELECT RAISE(ABORT, 'Append-only audit'); END;
    CREATE TRIGGER IF NOT EXISTS khqrpay_order_audit_no_delete BEFORE DELETE ON khqrpay_order_audit BEGIN SELECT RAISE(ABORT, 'Append-only audit'); END;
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

  // Legacy permanent entitlements are honored read-only for prior purchasers.
  const legacyOwned = (id, slug, chapter) =>
    !!id && !!db.prepare('SELECT 1 FROM entitlements WHERE user_id=? AND slug=? AND chapter IN (0,?)').get(id, slug, chapter);

  const hasActiveSubscription = id =>
    !!id && !!db.prepare("SELECT 1 FROM subscriptions WHERE user_id=? AND status='active' AND expires_at>?").get(id, clock());

  const canAccess = (id, slug, chapter) => legacyOwned(id, slug, chapter) || hasActiveSubscription(id);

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
    // Batch legacy entitlement lookup once per book instead of one query per chapter.
    const legacyChapters = id
      ? new Set(db.prepare('SELECT chapter FROM entitlements WHERE user_id=? AND slug=?').all(id, book.slug).map(row => row.chapter))
      : null;
    return {
      passEligible: true,
      passActive,
      passExpiresAt: passActive ? pass.expiresAt : null,
      chapters: book.chapters.map(c => {
        const paid = isPaidChapter(c);
        const legacy = !!(legacyChapters && (legacyChapters.has(0) || legacyChapters.has(c.no)));
        const viaPass = paid && !legacy && passActive;
        return {
          no: c.no,
          unlocked: !paid || legacy || passActive,
          viaPass,
        };
      }),
    };
  };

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

  function addAudit(orderId, userId, paymentId, action, actor, note, periodStart = null, periodEnd = null, nowMs = clock()) {
    db.prepare(
      'INSERT INTO khqrpay_order_audit(id,order_id,user_id,payment_id,action,actor,note,period_start,period_end,created) VALUES(?,?,?,?,?,?,?,?,?,?)'
    ).run(
      randomUUID(),
      orderId,
      userId,
      paymentId ?? null,
      action,
      String(actor).slice(0, 120),
      String(note).slice(0, 500),
      periodStart,
      periodEnd,
      nowMs
    );
  }

  function addFlag({ paymentId, orderId = null, eventId = null, reason, details = {} }) {
    const id = randomUUID();
    const nowMs = clock();
    const result = db
      .prepare(
        `INSERT OR IGNORE INTO khqrpay_review_flags(id,payment_id,order_id,event_id,reason,status,details_json,created)
         VALUES(?,?,?,?,?,'open',?,?)`
      )
      .run(id, String(paymentId).slice(0, 255), orderId, eventId, reason, JSON.stringify(details), nowMs);
    if (result.changes > 0 && orderId) {
      const order = db.prepare('SELECT id,user_id FROM khqrpay_orders WHERE id=?').get(orderId);
      if (order) {
        addAudit(order.id, order.user_id, String(paymentId).slice(0, 255), 'flag_opened', 'khqrpay-webhook', 'Manual review flag: ' + reason, null, null, nowMs);
      }
    }
    return result.changes > 0;
  }

  // ---------------------------------------------------------------------------
  // Read-only formatting for the new KHQRPay orders and preserved legacy orders
  // ---------------------------------------------------------------------------
  function latestAttempt(orderId) {
    return db.prepare('SELECT * FROM khqrpay_attempts WHERE order_id=? ORDER BY attempt_no DESC LIMIT 1').get(orderId) || null;
  }

  function qrSvgUrl(qrString) {
    if (typeof qrString !== 'string' || !qrString) return null;
    return `${normalizedBaseUrl}/api/render/khqr/${encodeURIComponent(qrString)}.svg`;
  }

  // Locally rendered QR data URL (GIF) for the in-app checkout sheet. Never
  // trusts a provider-hosted image, and stays bounded/memoized per payload.
  const qrImageCache = new Map();
  function qrImageDataUrl(qrString) {
    if (typeof qrString !== 'string' || !qrString) return null;
    if (qrImageCache.has(qrString)) return qrImageCache.get(qrString);
    let image = null;
    try {
      image = renderKhqr(qrString);
    } catch {
      image = null;
    }
    if (qrImageCache.size >= 64) qrImageCache.delete(qrImageCache.keys().next().value);
    qrImageCache.set(qrString, image);
    return image;
  }

  function formatKhqrOrder(order, attempt, nowMs = clock(), { includeSubscription = true, lang = 'en' } = {}) {
    const pending = order.status === 'pending';
    return {
      id: order.id,
      orderId: order.id,
      planId: order.plan_id,
      planName: copyOf(lang).planName,
      amountCents: order.amount_cents,
      currency: order.currency,
      priceUsd: SUBSCRIPTION_PRICE_USD,
      merchantName: SUBSCRIPTION_MERCHANT_NAME,
      status: order.status,
      channel: 'khqrpay',
      legacy: false,
      paymentId: attempt?.payment_id ?? null,
      attemptNo: attempt?.attempt_no ?? null,
      attemptStatus: attempt?.status ?? null,
      qrStatus: attempt?.status ?? null,
      providerStatus: attempt?.provider_status ?? null,
      checkoutUrl: pending && attempt?.checkout_url ? attempt.checkout_url : null,
      qrString: pending && attempt?.qr_string ? attempt.qr_string : null,
      qrSvgUrl: pending && attempt?.qr_string ? qrSvgUrl(attempt.qr_string) : null,
      qrImage: pending && attempt?.qr_string ? qrImageDataUrl(attempt.qr_string) : null,
      expiresAt: attempt?.expires_at_ms ?? null,
      expiresAtIso: attempt?.expires_at_iso ?? null,
      monitoringGap: !!attempt?.monitoring_gap,
      late: !!attempt?.late,
      requestedAmount: attempt?.requested_amount ?? null,
      requestedCurrency: attempt?.requested_currency ?? null,
      settlementAmount: attempt?.settlement_amount ?? null,
      settlementCurrency: attempt?.settlement_currency ?? null,
      conversionRate: attempt?.conversion_rate ?? null,
      periodStart: order.period_start,
      periodEnd: order.period_end,
      created: order.created,
      paidAt: order.paid_at,
      refundedAt: order.refunded_at,
      updatedAt: order.updated_at,
      ...(includeSubscription ? { subscription: getSubscription(order.user_id) } : {}),
    };
  }

  function formatLegacySubOrder(row, lang = 'en') {
    if (!row) return null;
    return {
      id: row.id,
      orderId: row.id,
      planId: row.plan_id,
      planName: copyOf(lang).planName,
      amountCents: row.amount_cents,
      currency: row.currency,
      priceUsd: SUBSCRIPTION_PRICE_USD,
      merchantName: SUBSCRIPTION_MERCHANT_NAME,
      status: row.status,
      channel: row.channel,
      legacy: true,
      paymentId: row.provider_txn ?? null,
      attemptNo: null,
      attemptStatus: null,
      qrStatus: row.status === 'paid' ? 'paid' : null,
      providerStatus: null,
      checkoutUrl: null,
      qrString: null,
      qrSvgUrl: null,
      qrImage: null,
      expiresAt: null,
      expiresAtIso: null,
      monitoringGap: false,
      late: false,
      requestedAmount: null,
      requestedCurrency: null,
      settlementAmount: null,
      settlementCurrency: null,
      conversionRate: null,
      periodStart: row.period_start,
      periodEnd: row.period_end,
      created: row.created,
      paidAt: row.paid_at,
      refundedAt: row.refunded_at,
      reviewStatus: row.reviewStatus ?? null,
      transactionRef: row.transactionRef ?? null,
      subscription: getSubscription(row.user_id),
    };
  }

  const LEGACY_SUB_SELECT = `
    SELECT o.*, c.status AS reviewStatus, c.transaction_ref AS transactionRef
    FROM subscription_orders o
    LEFT JOIN subscription_claims c ON c.order_id=o.id
  `;

  function getSubscriptionOrder(userId, orderId, lang = 'en') {
    if (!userId || typeof orderId !== 'string' || !ORDER_ID_RE.test(orderId)) return null;
    const order = db.prepare('SELECT * FROM khqrpay_orders WHERE id=? AND user_id=?').get(orderId, userId);
    if (order) return formatKhqrOrder(order, latestAttempt(order.id), clock(), { lang });
    const legacy = db.prepare(`${LEGACY_SUB_SELECT} WHERE o.id=? AND o.user_id=?`).get(orderId, userId);
    return legacy ? formatLegacySubOrder(legacy, lang) : null;
  }

  function listSubscriptionOrders(userId, lang = 'en') {
    if (!userId) return [];
    const nowMs = clock();
    const fresh = db
      .prepare('SELECT * FROM khqrpay_orders WHERE user_id=? ORDER BY created DESC, rowid DESC LIMIT 30')
      .all(userId)
      .map(o => formatKhqrOrder(o, latestAttempt(o.id), nowMs, { lang }));
    const legacy = db
      .prepare(`${LEGACY_SUB_SELECT} WHERE o.user_id=? ORDER BY o.created DESC, o.rowid DESC LIMIT 30`)
      .all(userId)
      .map(row => formatLegacySubOrder(row, lang));
    return [...fresh, ...legacy].sort((a, b) => (b.created || 0) - (a.created || 0)).slice(0, 30);
  }

  function subscriptionSnapshot(userId, books = [], options = {}) {
    const lang = typeof options === 'string' ? options : options?.lang || 'en';
    const plan = subscriptionPlanMeta(books, lang);
    return {
      paymentsEnabled: enabled,
      paymentMode: enabled ? 'khqrpay' : 'disabled',
      subscriptionPlan: plan,
      eligibleBooks: plan.eligibleBooks,
      eligibilitySummary: plan.eligibilitySummary,
      subscription: getSubscription(userId),
      orders: userId ? listSubscriptionOrders(userId, lang) : [],
    };
  }

  // ---------------------------------------------------------------------------
  // KHQRPay API client helpers
  // ---------------------------------------------------------------------------
  async function withProviderRetry(fn, { maxAttempts = 3 } = {}) {
    let lastError;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await fn();
      } catch (err) {
        lastError = err;
        const code = typeof err?.code === 'string' ? err.code : '';
        const status = Number.isFinite(err?.status) ? err.status : 0;
        const retryAfter = Number.isFinite(err?.retryAfter) ? err.retryAfter : null;
        const retryable =
          code === 'network_error' ||
          code === 'rate_limited' ||
          code === 'temporarily_unavailable' ||
          [429, 500, 502, 503, 504].includes(status);
        if (!retryable || attempt === maxAttempts) break;
        let waitMs;
        if (code === 'rate_limited' || status === 429) {
          if (retryAfter !== null && retryAfter > PROVIDER_MAX_RETRY_WAIT_SEC) break;
          waitMs = (retryAfter ?? 1) * 1000;
        } else if (code === 'temporarily_unavailable' || status === 503) {
          if (retryAfter !== null && retryAfter > PROVIDER_MAX_RETRY_WAIT_SEC) break;
          waitMs = (retryAfter ?? attempt) * 1000;
        } else {
          waitMs = Math.min(1000, 400 * attempt);
        }
        if (waitMs > PROVIDER_MAX_RETRY_WAIT_SEC * 1000) break;
        await wait(waitMs);
      }
    }
    throw lastError;
  }

  function mapProviderCreateError(err, lang = 'en') {
    const km = lang === 'km';
    const code = typeof err?.code === 'string' ? err.code : '';
    const status = Number.isFinite(err?.status) ? err.status : 0;
    const retryAfter = Number.isFinite(err?.retryAfter) ? err.retryAfter : null;
    let out;
    if (code === 'rate_limited' || status === 429) {
      const secs = retryAfter ? Math.ceil(retryAfter) : 0;
      const msg = km
        ? secs
          ? `មានការសាកល្បងបង់ប្រាក់ច្រើនពេក។ សូមព្យាយាមម្តងទៀតបន្ទាប់ពី ${secs} វិនាទី។`
          : 'មានការសាកល្បងបង់ប្រាក់ច្រើនពេក។ សូមព្យាយាមម្តងទៀតក្នុងពេលឆាប់ៗនេះ។'
        : retryAfter
          ? `Too many payment attempts. Please try again in ${secs} seconds.`
          : 'Too many payment attempts. Please try again shortly.';
      out = fail(429, msg);
      if (retryAfter !== null) out.retryAfter = retryAfter;
    } else if (code === 'quota_exceeded' || status === 402) {
      out = fail(
        402,
        km
          ? 'ឈានដល់កំណត់ការបង់ប្រាក់ហើយ។ សូមព្យាយាមម្តងទៀតនៅពេលក្រោយ ឬទាក់ទងផ្នែកជំនួយ។'
          : 'Payment limit reached. Please try again later or contact support.'
      );
    } else if (
      ['account_blocked', 'account_held', 'api_key_blocked', 'unauthorized'].includes(code) ||
      [401, 403].includes(status)
    ) {
      out = fail(
        503,
        km
          ? 'ការបង់ប្រាក់មិនអាចប្រើប្រាស់បានជាបណ្តោះអាសន្ន។ សូមព្យាយាមម្តងទៀតនៅពេលក្រោយ ឬទាក់ទងផ្នែកជំនួយ។'
          : 'Payments are temporarily unavailable. Please try again later or contact support.'
      );
    } else if (code === 'idempotency_conflict') {
      out = fail(
        409,
        km
          ? 'ការទូទាត់មានជម្លោះគ្នា។ សូមព្យាយាមម្តងទៀត។'
          : 'Payment checkout conflicted. Please try again.'
      );
    } else {
      out = fail(
        503,
        km
          ? 'ការបង់ប្រាក់មិនអាចប្រើប្រាស់បានជាបណ្តោះអាសន្ន។ សូមព្យាយាមម្តងទៀតក្នុងពេលឆាប់ៗនេះ។'
          : 'Payments are temporarily unavailable. Please try again shortly.'
      );
    }
    out.providerCode = code || 'unknown';
    if (retryAfter !== null && out.retryAfter === undefined) out.retryAfter = retryAfter;
    return out;
  }

  function validateCreatedPayment(payment, order) {
    if (!validatePaymentObjectShape(payment)) return false;
    if (payment.object !== undefined && payment.object !== 'payment') return false;
    if (payment.livemode !== livemode) return false;
    if (!['pending', 'scanned', 'paid', 'expired', 'failed'].includes(payment.status)) return false;
    if (payment.reference_id !== order.id) return false;
    if (!validHttpsUrl(payment.checkout_url)) return false;
    if (typeof payment.qr_string !== 'string' || !payment.qr_string) return false;
    if (parseProviderDateMs(payment.expires_at) === null) return false;
    const hasRequested = payment.requested_amount !== undefined && payment.requested_amount !== null;
    const hasRequestedCurrency = payment.requested_currency !== undefined && payment.requested_currency !== null;
    if (hasRequested || hasRequestedCurrency) {
      if (!hasRequested || !hasRequestedCurrency) return false;
      if (payment.requested_currency !== SUBSCRIPTION_CURRENCY) return false;
      if (parseUsdMinor(payment.requested_amount) !== SUBSCRIPTION_AMOUNT_CENTS) return false;
    } else {
      // Old-style response fallback: only valid for a USD-priced link.
      if (payment.currency !== SUBSCRIPTION_CURRENCY || parseUsdMinor(payment.amount) !== SUBSCRIPTION_AMOUNT_CENTS) return false;
    }
    return true;
  }

  function mapCreatedAttemptStatus(payment) {
    if (payment.status === 'failed') return 'failed';
    if (payment.status === 'scanned') return 'scanned';
    if (payment.status === 'paid') return 'pending'; // fulfilment is webhook-only
    if (payment.status === 'expired') return 'pending'; // confirmed by 70-minute re-read
    return 'pending';
  }

  function persistCreatedAttempt(attemptId, payment, nowMs) {
    const attempt = db.prepare('SELECT * FROM khqrpay_attempts WHERE id=?').get(attemptId);
    require(attempt && attempt.status === 'creating', 500, 'Checkout attempt state changed');
    const expMs = parseProviderDateMs(payment.expires_at);
    const monitoringGap = payment.monitoring_gap === true;
    const status = monitoringGap ? 'unknown' : mapCreatedAttemptStatus(payment);
    let due = null;
    if (status !== 'failed' && payment.status !== 'paid' && !monitoringGap) {
      due = expMs + EXPIRY_REREAD_GRACE_MS;
    }
    return atomic(() => {
      const res = db
        .prepare(
          `UPDATE khqrpay_attempts SET
             payment_id=?, livemode=?, status=?, provider_status=?,
             amount=?, currency=?, requested_amount=?, requested_currency=?,
             settlement_amount=?, settlement_currency=?, conversion_rate=?,
             reference_id=?, metadata_json=?, qr_string=?, checkout_url=?,
             approved_at=?, scanned_at=?, provider_created_at=?,
             expires_at_iso=?, expires_at_ms=?, monitoring_gap=?,
             expiry_check_due=?, raw_json=?, updated_at=?
           WHERE id=? AND status='creating'`
        )
        .run(
          payment.id,
          payment.livemode ? 1 : 0,
          status,
          payment.status,
          payment.amount ?? null,
          payment.currency ?? null,
          payment.requested_amount ?? null,
          payment.requested_currency ?? null,
          payment.settlement_amount ?? null,
          payment.settlement_currency ?? null,
          payment.conversion_rate ?? null,
          payment.reference_id ?? null,
          payment.metadata !== undefined && payment.metadata !== null ? JSON.stringify(payment.metadata) : null,
          payment.qr_string ?? null,
          payment.checkout_url ?? null,
          payment.approved_at ?? null,
          payment.scanned_at ?? null,
          payment.created_at ?? null,
          payment.expires_at ?? null,
          expMs,
          monitoringGap ? 1 : 0,
          due,
          JSON.stringify(payment),
          clock(),
          attemptId
        );
      require(res.changes === 1, 500, 'Checkout attempt state changed');
      if (payment.status === 'paid') {
        addFlag({
          paymentId: payment.id,
          orderId: attempt.order_id,
          reason: 'paid_without_webhook',
          details: { source: 'create', providerStatus: payment.status },
        });
      }
      return db.prepare('SELECT * FROM khqrpay_attempts WHERE id=?').get(attemptId);
    });
  }

  function createResponse(orderId, attemptId, reused = false, lang = 'en') {
    const order = db.prepare('SELECT * FROM khqrpay_orders WHERE id=?').get(orderId);
    const attempt = db.prepare('SELECT * FROM khqrpay_attempts WHERE id=?').get(attemptId);
    return { ...formatKhqrOrder(order, attempt, clock(), { lang }), reused };
  }

  function activeReusableAttempt(orderId, nowMs) {
    const attempt = latestAttempt(orderId);
    if (!attempt) return null;
    if (!attempt.payment_id || !validHttpsUrl(attempt.checkout_url)) return null;
    if (!['pending', 'scanned'].includes(attempt.status)) return null;
    if (attempt.monitoring_gap || ['expired', 'failed'].includes(attempt.provider_status)) return null;
    if (!Number.isFinite(attempt.expires_at_ms) || attempt.expires_at_ms <= nowMs + 2000) return null;
    return attempt;
  }

  const orderFlights = new Map();

  function createSubscriptionOrder(userId, options = {}) {
    const flightKey = userId + ':' + (typeof options.orderId === 'string' ? options.orderId : '');
    if (orderFlights.has(flightKey)) return orderFlights.get(flightKey);
    const run = createSubscriptionOrderImpl(userId, options).finally(() => orderFlights.delete(flightKey));
    orderFlights.set(flightKey, run);
    return run;
  }

  async function createSubscriptionOrderImpl(userId, { planId, orderId, lang = 'en' } = {}) {
    const km = lang === 'km';
    require(enabled && client, 503, km ? 'ការបង់ប្រាក់មិនទាន់បានកំណត់រួចរាល់នៅឡើយទេ។' : 'Payments are not configured yet.');
    if (planId !== undefined) require(planId === SUBSCRIPTION_PLAN_ID, 400, km ? 'មិនស្គាល់គម្រោងសមាជិកភាព' : 'Unknown subscription plan');
    if (orderId !== undefined) require(typeof orderId === 'string' && ORDER_ID_RE.test(orderId), 400, km ? 'លេខបញ្ជាទិញមិនត្រឹមត្រូវ' : 'Invalid order');
    const nowMs = clock();

    let order = null;
    let reuseAttempt = null;
    if (orderId) {
      const found = db.prepare('SELECT * FROM khqrpay_orders WHERE id=? AND user_id=?').get(orderId, userId);
      if (!found) {
        if (db.prepare('SELECT 1 FROM subscription_orders WHERE id=? AND user_id=?').get(orderId, userId)) {
          throw fail(
            409,
            km
              ? 'បញ្ជាទិញចាស់នេះអាចអានបានតែប៉ុណ្ណោះ។ សូមចាប់ផ្តើមការទូទាត់សមាជិកភាពប្រចាំខែថ្មី។'
              : 'This legacy order is read-only. Start a new Monthly Pass checkout.'
          );
        }
        throw fail(404, km ? 'រកមិនឃើញបញ្ជាទិញសមាជិកភាព' : 'Subscription order not found');
      }
      if (found.status !== 'pending') {
        throw fail(
          409,
          found.status === 'paid'
            ? km
              ? 'បញ្ជាទិញនេះបានបង់ប្រាក់រួចហើយ។'
              : 'This order is already paid.'
            : km
              ? 'បញ្ជាទិញនេះមិនអាចបង់ប្រាក់បានទៀតទេ។'
              : 'This order can no longer be paid.'
        );
      }
      order = found;
    } else {
      const pending = db
        .prepare("SELECT * FROM khqrpay_orders WHERE user_id=? AND status='pending' ORDER BY created DESC, rowid DESC LIMIT 1")
        .get(userId);
      if (pending) order = pending;
    }
    if (order) {
      // Never reuse or replace an attempt while its outcome could still turn into a real charge.
      const latest = latestAttempt(order.id);
      if (
        latest &&
        (latest.status === 'unknown' ||
          latest.monitoring_gap === 1 ||
          latest.provider_status === 'paid')
      ) {
        throw fail(
          409,
          km
            ? 'ការបង់ប្រាក់មុនរបស់អ្នកកំពុងស្ថិតក្នុងការផ្ទៀងផ្ទាត់។ សូមរង់ចាំ ឬទាក់ទងផ្នែកជំនួយមុនពេលសាកល្បងម្តងទៀត។'
            : 'Your previous payment is still being confirmed. Please wait or contact support before trying again.'
        );
      }
      reuseAttempt = activeReusableAttempt(order.id, nowMs);
      if (reuseAttempt) return { ...createResponse(order.id, reuseAttempt.id, true, lang), statusCode: 200 };
    }

    let attemptId;
    let idempotencyKey;
    let attemptNo;
    let newlyCreatedOrder = false;
    atomic(() => {
      if (!order) {
        const newOrderId = randomUUID();
        db.prepare(
          `INSERT INTO khqrpay_orders(id,user_id,plan_id,amount_cents,currency,status,created,updated_at)
           VALUES(?,?,?,?,?,'pending',?,?)`
        ).run(newOrderId, userId, SUBSCRIPTION_PLAN_ID, SUBSCRIPTION_AMOUNT_CENTS, SUBSCRIPTION_CURRENCY, nowMs, nowMs);
        order = db.prepare('SELECT * FROM khqrpay_orders WHERE id=?').get(newOrderId);
        newlyCreatedOrder = true;
        addAudit(order.id, userId, null, 'order_created', 'system', 'KHQRPay Monthly Pass order created', null, null, nowMs);
      }
      attemptNo =
        (db.prepare('SELECT COALESCE(MAX(attempt_no),0) AS n FROM khqrpay_attempts WHERE order_id=?').get(order.id)?.n ?? 0) + 1;
      attemptId = randomUUID();
      // One Idempotency-Key per checkout attempt, never shared between attempts.
      idempotencyKey = `sdab_sub_${order.id}_a${attemptNo}`;
      db.prepare(
        `INSERT INTO khqrpay_attempts(id,order_id,attempt_no,idempotency_key,livemode,status,reference_id,created_at,updated_at)
         VALUES(?,?,?,?,?,'creating',?,?,?)`
      ).run(attemptId, order.id, attemptNo, idempotencyKey, livemode ? 1 : 0, order.id, nowMs, nowMs);
      addAudit(order.id, userId, null, 'attempt_created', 'system', `KHQRPay checkout attempt ${attemptNo} created`, null, null, nowMs);
    });

    const metadata = {
      order_id: order.id,
      plan_id: SUBSCRIPTION_PLAN_ID,
    };
    let payment;
    try {
      payment = await withProviderRetry(() =>
        client.payments.create(
          {
            amount: SUBSCRIPTION_PRICE_USD,
            currency: SUBSCRIPTION_CURRENCY,
            reference_id: order.id,
            metadata,
          },
          { idempotencyKey }
        )
      );
    } catch (err) {
      const code = typeof err?.code === 'string' && err.code ? err.code.slice(0, 80) : 'provider_error';
      try {
        atomic(() => {
          const res = db
            .prepare("UPDATE khqrpay_attempts SET status='failed', provider_error_code=?, updated_at=? WHERE id=? AND status='creating'")
            .run(code, clock(), attemptId);
          if (res.changes === 1) {
            addAudit(order.id, userId, null, 'attempt_failed', 'system', `KHQRPay create failed (${code})`, null, null, clock());
          }
        });
      } catch {
        /* Preserve the original provider error mapping. */
      }
      throw mapProviderCreateError(err, lang);
    }

    let persisted;
    try {
      if (!validateCreatedPayment(payment, order)) {
        throw new Error('Invalid KHQRPay checkout response');
      }
      persisted = persistCreatedAttempt(attemptId, payment, clock());
    } catch (err) {
      const code = err instanceof KHQRPayError ? err.code || 'invalid_response' : 'invalid_response';
      try {
        atomic(() => {
          const res = db
            .prepare("UPDATE khqrpay_attempts SET status='failed', provider_error_code=?, updated_at=? WHERE id=? AND status='creating'")
            .run(String(code).slice(0, 80), clock(), attemptId);
          if (res.changes === 1) {
            addAudit(order.id, userId, null, 'attempt_failed', 'system', 'KHQRPay returned an invalid checkout response', null, null, clock());
          }
        });
      } catch {
        /* Preserve the generic 502 below. */
      }
      const out = fail(
        502,
        km
          ? 'មិនអាចបង្កើតការទូទាត់សុវត្ថិភាពបានទេ។ គ្មានការកាត់ប្រាក់ណាមួយត្រូវបានធ្វើឡើងទេ។'
          : 'Could not create a secure payment checkout. No payment was taken.'
      );
      out.providerCode = String(code);
      throw out;
    }

    if (newlyCreatedOrder) {
      // order is already committed with the attempt; nothing else to do.
    }
    return { ...createResponse(order.id, persisted.id, false, lang), statusCode: 201 };
  }

  // ---------------------------------------------------------------------------
  // Webhook handling (requirements 1-8)
  // ---------------------------------------------------------------------------
  function paymentMatchesOrderTotal(order, p) {
    const hasRequestedAmount = p.requested_amount !== undefined && p.requested_amount !== null;
    const hasRequestedCurrency = p.requested_currency !== undefined && p.requested_currency !== null;
    if (hasRequestedAmount || hasRequestedCurrency) {
      return (
        hasRequestedAmount &&
        hasRequestedCurrency &&
        p.requested_currency === SUBSCRIPTION_CURRENCY &&
        parseUsdMinor(p.requested_amount) === order.amount_cents
      );
    }
    return p.currency === SUBSCRIPTION_CURRENCY && parseUsdMinor(p.amount) === order.amount_cents;
  }

  function effectiveLate(attempt, p, nowMs) {
    if (p.late === true) return true;
    if (attempt.provider_status === 'expired' || attempt.status === 'expired') return true;
    if (Number.isFinite(attempt.expires_at_ms) && nowMs > attempt.expires_at_ms) return true;
    return false;
  }

  function updateAttemptFromProvider(attemptId, p, opts = {}) {
    const sets = [];
    const params = [];
    const add = (sql, value) => {
      sets.push(sql);
      params.push(value);
    };
    const assign = (col, value) => add(`${col}=?`, value);
    if (p.amount !== undefined) assign('amount', p.amount);
    if (p.currency !== undefined) assign('currency', p.currency);
    if (p.requested_amount !== undefined) assign('requested_amount', p.requested_amount);
    if (p.requested_currency !== undefined) assign('requested_currency', p.requested_currency);
    if (p.settlement_amount !== undefined) assign('settlement_amount', p.settlement_amount);
    if (p.settlement_currency !== undefined) assign('settlement_currency', p.settlement_currency);
    if (p.conversion_rate !== undefined) assign('conversion_rate', p.conversion_rate);
    if (p.reference_id !== undefined) assign('reference_id', p.reference_id);
    if (p.approved_at !== undefined) assign('approved_at', p.approved_at);
    if (p.scanned_at !== undefined) assign('scanned_at', p.scanned_at);
    if (p.created_at !== undefined) assign('provider_created_at', p.created_at);
    if (p.metadata !== undefined) assign('metadata_json', p.metadata === null ? null : JSON.stringify(p.metadata));
    if (typeof p.qr_string === 'string' && p.qr_string) assign('qr_string', p.qr_string);
    if (typeof p.checkout_url === 'string' && p.checkout_url) assign('checkout_url', p.checkout_url);
    if (p.expires_at !== undefined) {
      const ms = parseProviderDateMs(p.expires_at);
      if (ms !== null) {
        assign('expires_at_iso', p.expires_at);
        assign('expires_at_ms', ms);
      }
    }
    if (p.monitoring_gap !== undefined) {
      sets.push('monitoring_gap=CASE WHEN ?=1 OR monitoring_gap=1 THEN 1 ELSE 0 END');
      params.push(p.monitoring_gap === true ? 1 : 0);
    }
    if (p.late !== undefined || opts.late === true) {
      sets.push('late=CASE WHEN ?=1 OR late=1 THEN 1 ELSE 0 END');
      params.push(p.late === true || opts.late === true ? 1 : 0);
    }
    if (opts.status !== undefined) assign('status', opts.status);
    if (opts.providerStatus !== undefined) assign('provider_status', opts.providerStatus);
    if (opts.paidAt !== undefined) assign('paid_at', opts.paidAt);
    if (opts.expiryDue !== undefined) assign('expiry_check_due', opts.expiryDue);
    if (opts.checkedAt !== undefined) assign('expiry_checked_at', opts.checkedAt);
    if (opts.bumpAttempts) sets.push('expiry_check_attempts=expiry_check_attempts+1');
    if (p && typeof p === 'object' && Object.keys(p).length > 0) assign('raw_json', JSON.stringify(p));
    assign('updated_at', clock());
    params.push(attemptId);
    db.prepare(`UPDATE khqrpay_attempts SET ${sets.join(', ')} WHERE id=?`).run(...params);
  }

  function processCompletedEvent(event, attempt, order, p, nowMs) {
    if (p.status !== 'paid') {
      addFlag({
        paymentId: p.id,
        orderId: order.id,
        eventId: event.id,
        reason: 'status_mismatch',
        details: { eventType: event.type, providerStatus: p.status, expected: 'paid' },
      });
      return 'flagged_status_mismatch';
    }
    if (
      typeof p.reference_id !== 'string' ||
      p.reference_id !== order.id ||
      attempt.reference_id !== order.id
    ) {
      addFlag({
        paymentId: p.id,
        orderId: order.id,
        eventId: event.id,
        reason: 'order_mismatch',
        details: {
          eventType: event.type,
          expectedReference: order.id,
          attemptReference: attempt.reference_id,
          receivedReference: p.reference_id ?? null,
        },
      });
      return 'flagged_order_mismatch';
    }
    if (!paymentMatchesOrderTotal(order, p)) {
      addFlag({
        paymentId: p.id,
        orderId: order.id,
        eventId: event.id,
        reason: 'amount_mismatch',
        details: {
          eventType: event.type,
          expected: { amount: SUBSCRIPTION_PRICE_USD, currency: SUBSCRIPTION_CURRENCY, amountCents: order.amount_cents },
          received: {
            amount: p.amount ?? null,
            currency: p.currency ?? null,
            requested_amount: p.requested_amount ?? null,
            requested_currency: p.requested_currency ?? null,
            settlement_amount: p.settlement_amount ?? null,
            settlement_currency: p.settlement_currency ?? null,
            conversion_rate: p.conversion_rate ?? null,
          },
        },
      });
      return 'flagged_amount_mismatch';
    }

    if (order.status === 'paid') {
      if (order.paid_payment_id === p.id) {
        if (attempt.status !== 'paid') {
          updateAttemptFromProvider(attempt.id, p, {
            status: 'paid',
            providerStatus: 'paid',
            paidAt: attempt.paid_at ?? order.paid_at ?? nowMs,
            expiryDue: null,
            late: effectiveLate(attempt, p, nowMs),
          });
        }
        return 'duplicate_payment';
      }
      addFlag({
        paymentId: p.id,
        orderId: order.id,
        eventId: event.id,
        reason: 'second_payment',
        details: {
          eventType: event.type,
          existingPaymentId: order.paid_payment_id,
          newPaymentId: p.id,
          receivedAmount: p.requested_amount ?? p.amount ?? null,
          receivedCurrency: p.requested_currency ?? p.currency ?? null,
        },
      });
      return 'flagged_second_payment';
    }

    const blockedReason = { cancelled: 'cancelled_order', held: 'held_order', refunded: 'refunded_order' }[order.status];
    if (blockedReason) {
      addFlag({
        paymentId: p.id,
        orderId: order.id,
        eventId: event.id,
        reason: blockedReason,
        details: { eventType: event.type, orderStatus: order.status },
      });
      return 'flagged_' + blockedReason;
    }
    if (order.status !== 'pending') {
      addFlag({
        paymentId: p.id,
        orderId: order.id,
        eventId: event.id,
        reason: 'status_mismatch',
        details: { eventType: event.type, orderStatus: order.status },
      });
      return 'flagged_status_mismatch';
    }

    const late = effectiveLate(attempt, p, nowMs);
    const { periodStart, periodEnd } = grantSubscriptionPeriod(order.user_id, order.id, nowMs);
    updateAttemptFromProvider(attempt.id, p, {
      status: 'paid',
      providerStatus: 'paid',
      paidAt: nowMs,
      expiryDue: null,
      late,
    });
    db.prepare(
      `UPDATE khqrpay_orders
       SET status='paid', paid_payment_id=?, paid_attempt_id=?, period_start=?, period_end=?, paid_at=?, updated_at=?
       WHERE id=? AND status='pending'`
    ).run(p.id, attempt.id, periodStart, periodEnd, nowMs, nowMs, order.id);
    addAudit(
      order.id,
      order.user_id,
      p.id,
      'settled',
      'khqrpay-webhook',
      late ? 'Late verified payment completed' : 'Verified payment completed',
      periodStart,
      periodEnd,
      nowMs
    );
    return late ? 'fulfilled_late' : 'fulfilled';
  }

  function processPaymentEvent(event, attempt, order, p, nowMs) {
    if (event.type === 'payment.completed') return processCompletedEvent(event, attempt, order, p, nowMs);

    if (event.type === 'payment.scanned') {
      if (order.status === 'paid' || attempt.status === 'paid') return 'ignored_paid_attempt';
      if (['failed', 'expired'].includes(attempt.status)) return 'ignored_terminal_attempt';
      const nextStatus = attempt.status === 'pending' || attempt.status === 'creating' ? 'scanned' : attempt.status;
      const nextProvider = attempt.status === 'unknown' ? attempt.provider_status : 'scanned';
      const opts = { status: nextStatus, providerStatus: nextProvider };
      const newExp = parseProviderDateMs(p.expires_at);
      if (newExp !== null && !attempt.monitoring_gap) opts.expiryDue = newExp + EXPIRY_REREAD_GRACE_MS;
      updateAttemptFromProvider(attempt.id, p, opts);
      return 'recorded_scanned';
    }

    if (event.type === 'payment.expired') {
      if (order.status === 'paid' || attempt.status === 'paid') return 'ignored_paid_attempt';
      if (['failed', 'expired'].includes(attempt.status)) return 'ignored_terminal_attempt';
      const gap = attempt.monitoring_gap === 1 || p.monitoring_gap === true;
      if (gap) {
        updateAttemptFromProvider(attempt.id, p, {
          status: 'unknown',
          providerStatus: 'expired',
          expiryDue: null,
        });
        if (attempt.status !== 'unknown') {
          addAudit(
            attempt.order_id,
            order.user_id,
            p.id,
            'attempt_unknown',
            'khqrpay-webhook',
            'Expired event reported a monitoring gap; attempt treated as unknown',
            null,
            null,
            nowMs
          );
        }
        return 'recorded_expired_monitoring_gap';
      }
      const expMs = parseProviderDateMs(p.expires_at);
      const due =
        expMs !== null
          ? expMs + EXPIRY_REREAD_GRACE_MS
          : attempt.expiry_check_due != null
            ? attempt.expiry_check_due
            : (attempt.expires_at_ms != null ? attempt.expires_at_ms : nowMs) + EXPIRY_REREAD_GRACE_MS;
      // Do not mark the attempt expired yet: only the 70-minute re-read may do that.
      updateAttemptFromProvider(attempt.id, p, {
        providerStatus: 'expired',
        expiryDue: due,
      });
      return 'recorded_expired_pending_recheck';
    }

    if (event.type === 'payment.failed') {
      if (order.status === 'paid' || attempt.status === 'paid') return 'ignored_paid_attempt';
      if (['failed', 'expired'].includes(attempt.status)) return 'ignored_terminal_attempt';
      updateAttemptFromProvider(attempt.id, p, {
        status: 'failed',
        providerStatus: 'failed',
        expiryDue: null,
      });
      addAudit(attempt.order_id, order.user_id, p.id, 'attempt_failed', 'khqrpay-webhook', 'KHQRPay reported payment failed', null, null, nowMs);
      return 'recorded_failed';
    }

    return 'ignored_event_type';
  }

  function handleWebhook(raw, headers = {}) {
    if (!webhookConfigured) throw fail(400, 'Webhook verification is not configured');
    if (!Buffer.isBuffer(raw) && !(raw instanceof Uint8Array) && typeof raw !== 'string') {
      throw fail(400, 'Invalid webhook payload');
    }
    const header =
      headers && typeof headers === 'object'
        ? headers['x-khqrpay-signature']
        : undefined;
    let event;
    try {
      event = webhooks.constructEvent(raw, typeof header === 'string' ? header : '', signingSecret, {
        now: Math.floor(clock() / 1000),
      });
    } catch (err) {
      throw fail(400, err?.code === 'invalid_payload' ? 'Invalid webhook payload' : 'Invalid webhook signature');
    }
    const p = event?.data?.payment;
    if (
      typeof event?.id !== 'string' ||
      !event.id ||
      event.id.length > 255 ||
      typeof event?.type !== 'string' ||
      !event.type ||
      event.type.length > 100 ||
      typeof event?.livemode !== 'boolean' ||
      typeof event?.created !== 'string' ||
      !validatePaymentObjectShape(p)
    ) {
      throw fail(400, 'Invalid webhook payload');
    }
    const payloadJson = Buffer.isBuffer(raw)
      ? raw.toString('utf8')
      : typeof raw === 'string'
        ? raw
        : Buffer.from(raw).toString('utf8');

    try {
      return atomic(() => {
        const nowMs = clock();
        const inserted = db
          .prepare(
            `INSERT OR IGNORE INTO khqrpay_webhook_events
             (id,type,livemode,is_test,payment_id,event_created,received_at,payload_json)
             VALUES(?,?,?,?,?,?,?,?)`
          )
          .run(event.id, event.type, event.livemode ? 1 : 0, event.test === true ? 1 : 0, p.id, event.created, nowMs, payloadJson);
        if (inserted.changes === 0) return { ok: true, duplicate: true, outcome: 'duplicate' };
        const finish = outcome => {
          db.prepare('UPDATE khqrpay_webhook_events SET processed_at=?, outcome=? WHERE id=?').run(nowMs, outcome, event.id);
          return { ok: true, duplicate: false, outcome };
        };

        // Requirement 7: live mode only, and dashboard test events never fulfil.
        if (event.livemode !== true || event.test === true) return finish('ignored_mode');

        // Payment-link payments are not our subscription orders.
        if (typeof p.reference_id === 'string' && p.reference_id.startsWith('link:')) return finish('ignored_link');

        if (!['payment.completed', 'payment.scanned', 'payment.expired', 'payment.failed'].includes(event.type)) {
          return finish('ignored_event_type');
        }

        const attempt = db.prepare('SELECT * FROM khqrpay_attempts WHERE payment_id=?').get(p.id);
        if (!attempt) {
          if (event.type === 'payment.completed') {
            const referenceOrder =
              typeof p.reference_id === 'string' && p.reference_id
                ? db.prepare('SELECT id FROM khqrpay_orders WHERE id=?').get(p.reference_id)
                : null;
            if (referenceOrder) {
              addFlag({
                paymentId: p.id,
                orderId: referenceOrder.id,
                eventId: event.id,
                reason: 'payment_id_mismatch',
                details: {
                  eventType: event.type,
                  receivedPaymentId: p.id,
                  receivedReference: p.reference_id,
                  providerStatus: p.status,
                },
              });
              return finish('flagged_payment_id_mismatch');
            }
            addFlag({
              paymentId: p.id,
              orderId: null,
              eventId: event.id,
              reason: 'missing_order',
              details: {
                eventType: event.type,
                receivedPaymentId: p.id,
                receivedReference: p.reference_id ?? null,
                providerStatus: p.status,
                receivedAmount: p.requested_amount ?? p.amount ?? null,
                receivedCurrency: p.requested_currency ?? p.currency ?? null,
              },
            });
            return finish('flagged_missing_order');
          }
          return finish('ignored_unknown_payment');
        }

        // Never accept events in a different mode than the payment was created in.
        if (event.livemode !== true || attempt.livemode !== 1) return finish('ignored_mode');

        const order = db.prepare('SELECT * FROM khqrpay_orders WHERE id=?').get(attempt.order_id);
        if (!order) {
          addFlag({
            paymentId: p.id,
            orderId: null,
            eventId: event.id,
            reason: 'missing_order',
            details: { eventType: event.type, attemptOrderId: attempt.order_id },
          });
          return finish('flagged_missing_order');
        }

        const outcome = processPaymentEvent(event, attempt, order, p, nowMs);
        return finish(outcome);
      });
    } catch (err) {
      // Storage/concurrency failures must surface as 5xx so KHQRPay retries.
      console.error('[khqrpay-webhook] failed to commit event:', err?.message || err);
      throw fail(503, 'Webhook processing failed');
    }
  }

  // ---------------------------------------------------------------------------
  // 70-minute expiry re-read worker
  // ---------------------------------------------------------------------------
  let expiryRunning = false;
  let closed = false;

  function close() {
    closed = true;
  }

  async function processDueExpiryChecks({ limit = 10 } = {}) {
    if (!enabled || !client || expiryRunning || closed) return { checked: 0, results: [] };
    expiryRunning = true;
    try {
      const nowMs = clock();
      const rows = db
        .prepare(
          `SELECT a.* FROM khqrpay_attempts a JOIN khqrpay_orders o ON o.id=a.order_id
           WHERE o.status='pending' AND a.payment_id IS NOT NULL
             AND a.expiry_check_due IS NOT NULL AND a.expiry_check_due <= ?
             AND a.expiry_checked_at IS NULL
             AND a.status IN ('pending','scanned','creating','unknown')
             AND a.monitoring_gap = 0
           ORDER BY a.expiry_check_due ASC LIMIT ?`
        )
        .all(nowMs, Math.max(1, Math.min(50, Number(limit) || 10)));
      const results = [];
      for (const attempt of rows) {
        if (closed) break;
        let payment;
        try {
          payment = await client.payments.retrieve(attempt.payment_id);
        } catch (err) {
          try {
            results.push(handleExpiryRetrieveFailure(attempt, err));
          } catch (dbErr) {
            results.push({ paymentId: attempt.payment_id, result: 'db_error', error: dbErr?.message || 'db_error' });
          }
          continue;
        }
        if (closed) break;
        try {
          results.push(applyExpiryRetrieval(attempt, payment));
        } catch (dbErr) {
          results.push({ paymentId: attempt.payment_id, result: 'db_error', error: dbErr?.message || 'db_error' });
        }
      }
      return { checked: results.length, results };
    } finally {
      expiryRunning = false;
    }
  }

  function handleExpiryRetrieveFailure(attempt, err) {
    const nowMs = clock();
    const code = typeof err?.code === 'string' ? err.code : '';
    const status = Number.isFinite(err?.status) ? err.status : 0;
    const retryAfter = Number.isFinite(err?.retryAfter) ? err.retryAfter : null;
    if (code === 'payment_not_found' || status === 404) {
      return atomic(() => {
        updateAttemptFromProvider(attempt.id, {}, {
          checkedAt: nowMs,
          expiryDue: null,
          bumpAttempts: true,
        });
        addFlag({
          paymentId: attempt.payment_id,
          orderId: attempt.order_id,
          reason: 'payment_not_found',
          details: { step: 'expiry_recheck', providerCode: code || 'payment_not_found' },
        });
        return { paymentId: attempt.payment_id, orderId: attempt.order_id, result: 'payment_not_found' };
      });
    }
    const attempts = (attempt.expiry_check_attempts ?? 0) + 1;
    if (attempts >= 5) {
      return atomic(() => {
        updateAttemptFromProvider(attempt.id, {}, {
          checkedAt: nowMs,
          expiryDue: null,
          bumpAttempts: true,
        });
        addFlag({
          paymentId: attempt.payment_id,
          orderId: attempt.order_id,
          reason: 'other',
          details: { step: 'expiry_recheck_failed', providerCode: code || 'network_error', status },
        });
        return { paymentId: attempt.payment_id, orderId: attempt.order_id, result: 'flagged_retrieve_failed' };
      });
    }
    let waitSec = 15 * 60;
    if (code === 'rate_limited' || status === 429) {
      waitSec = retryAfter !== null && retryAfter > 0 ? retryAfter : 60;
      // Never sleep inside a request/worker tick; schedule the next check instead.
      waitSec = Math.min(Math.max(waitSec, 60), 3600);
    }
    const due = nowMs + waitSec * 1000;
    updateAttemptFromProvider(attempt.id, {}, { expiryDue: due, bumpAttempts: true });
    return { paymentId: attempt.payment_id, orderId: attempt.order_id, result: 'retrieve_retry_scheduled', nextCheckAt: due };
  }

  function applyExpiryRetrieval(attempt, payment) {
    const nowMs = clock();
    if (!validatePaymentObjectShape(payment) || payment.id !== attempt.payment_id || typeof payment.status !== 'string') {
      return handleExpiryRetrieveFailure(attempt, Object.assign(new Error('Invalid payment response'), { code: 'invalid_response' }));
    }
    const currentOrder = db.prepare('SELECT * FROM khqrpay_orders WHERE id=?').get(attempt.order_id);
    if (!currentOrder || currentOrder.status !== 'pending') {
      return { paymentId: attempt.payment_id, orderId: attempt.order_id, result: 'skipped_order_not_pending' };
    }

    if (payment.monitoring_gap === true) {
      return atomic(() => {
        updateAttemptFromProvider(attempt.id, payment, {
          status: attempt.status === 'paid' || attempt.status === 'failed' ? attempt.status : 'unknown',
          providerStatus: payment.status,
          expiryDue: null,
          checkedAt: nowMs,
          bumpAttempts: true,
        });
        if (attempt.status !== 'unknown') {
          addAudit(
            attempt.order_id,
            currentOrder.user_id,
            attempt.payment_id,
            'attempt_unknown',
            'expiry-worker',
            'Expiry re-read reported monitoring_gap; attempt treated as unknown',
            null,
            null,
            nowMs
          );
        }
        return { paymentId: attempt.payment_id, orderId: attempt.order_id, result: 'monitoring_gap_no_expire' };
      });
    }

    if (payment.status === 'paid') {
      return atomic(() => {
        // Fulfilment is webhook-only; record what we saw and flag for staff review.
        updateAttemptFromProvider(attempt.id, payment, {
          providerStatus: 'paid',
          checkedAt: nowMs,
          expiryDue: null,
          bumpAttempts: true,
        });
        addFlag({
          paymentId: attempt.payment_id,
          orderId: attempt.order_id,
          reason: 'paid_without_webhook',
          details: { source: 'expiry_recheck', providerStatus: 'paid' },
        });
        addAudit(
          attempt.order_id,
          currentOrder.user_id,
          attempt.payment_id,
          'expiry_check',
          'expiry-worker',
          'Re-read found paid without a payment.completed webhook; order not auto-fulfilled',
          null,
          null,
          nowMs
        );
        return { paymentId: attempt.payment_id, orderId: attempt.order_id, result: 'paid_requires_webhook' };
      });
    }

    if (payment.status === 'expired') {
      const freshExpMs = parseProviderDateMs(payment.expires_at);
      const expiresMs = freshExpMs ?? attempt.expires_at_ms;
      const earliest = expiresMs != null ? expiresMs + EXPIRY_REREAD_GRACE_MS : nowMs;
      if (nowMs < earliest) {
        return atomic(() => {
          updateAttemptFromProvider(attempt.id, payment, {
            providerStatus: 'expired',
            expiryDue: earliest,
            bumpAttempts: true,
          });
          return { paymentId: attempt.payment_id, orderId: attempt.order_id, result: 'not_yet_70m', nextCheckAt: earliest };
        });
      }
      return atomic(() => {
        const freshAttempt = db.prepare('SELECT * FROM khqrpay_attempts WHERE id=?').get(attempt.id);
        const freshOrder = db.prepare('SELECT * FROM khqrpay_orders WHERE id=?').get(attempt.order_id);
        if (!freshOrder || freshOrder.status !== 'pending' || !freshAttempt) {
          return { paymentId: attempt.payment_id, orderId: attempt.order_id, result: 'skipped_order_not_pending' };
        }
        if (['paid', 'failed', 'expired'].includes(freshAttempt.status)) {
          return { paymentId: attempt.payment_id, orderId: attempt.order_id, result: 'skipped_attempt_state_changed' };
        }
        if (freshAttempt.monitoring_gap === 1) {
          return { paymentId: attempt.payment_id, orderId: attempt.order_id, result: 'monitoring_gap_no_expire' };
        }
        // Only mark expired when the re-read still says expired and there is no monitoring gap.
        updateAttemptFromProvider(attempt.id, payment, {
          status: 'expired',
          providerStatus: 'expired',
          expiryDue: null,
          checkedAt: nowMs,
          bumpAttempts: true,
        });
        addAudit(
          attempt.order_id,
          freshOrder.user_id,
          attempt.payment_id,
          'attempt_expired',
          'expiry-worker',
          '70-minute re-read confirmed expired',
          null,
          null,
          nowMs
        );
        return { paymentId: attempt.payment_id, orderId: attempt.order_id, result: 'marked_expired' };
      });
    }

    if (payment.status === 'failed') {
      return atomic(() => {
        const freshAttempt = db.prepare('SELECT * FROM khqrpay_attempts WHERE id=?').get(attempt.id);
        const freshOrder = db.prepare('SELECT * FROM khqrpay_orders WHERE id=?').get(attempt.order_id);
        if (!freshOrder || freshOrder.status !== 'pending' || !freshAttempt) {
          return { paymentId: attempt.payment_id, orderId: attempt.order_id, result: 'skipped_order_not_pending' };
        }
        if (['paid', 'expired'].includes(freshAttempt.status)) {
          return { paymentId: attempt.payment_id, orderId: attempt.order_id, result: 'skipped_attempt_state_changed' };
        }
        updateAttemptFromProvider(attempt.id, payment, {
          status: 'failed',
          providerStatus: 'failed',
          expiryDue: null,
          checkedAt: nowMs,
          bumpAttempts: true,
        });
        addAudit(
          attempt.order_id,
          freshOrder.user_id,
          attempt.payment_id,
          'attempt_failed',
          'expiry-worker',
          '70-minute re-read reported failed',
          null,
          null,
          nowMs
        );
        return { paymentId: attempt.payment_id, orderId: attempt.order_id, result: 'marked_failed' };
      });
    }

    // Still pending/scanned after the grace window: never invent an expiry.
    const attempts = (attempt.expiry_check_attempts ?? 0) + 1;
    const freshExpMs = parseProviderDateMs(payment.expires_at) ?? attempt.expires_at_ms;
    if (attempts >= 8) {
      return atomic(() => {
        updateAttemptFromProvider(attempt.id, payment, {
          providerStatus: payment.status,
          expiryDue: null,
          checkedAt: nowMs,
          bumpAttempts: true,
        });
        addFlag({
          paymentId: attempt.payment_id,
          orderId: attempt.order_id,
          reason: 'status_mismatch',
          details: { step: 'expiry_recheck_still_open', providerStatus: payment.status },
        });
        addAudit(
          attempt.order_id,
          currentOrder.user_id,
          attempt.payment_id,
          'expiry_check',
          'expiry-worker',
          'Payment still open after repeated expiry checks; left pending for review',
          null,
          null,
          nowMs
        );
        return { paymentId: attempt.payment_id, orderId: attempt.order_id, result: 'flagged_still_open' };
      });
    }
    const nextDue =
      freshExpMs != null ? Math.max(nowMs + 15 * 60 * 1000, freshExpMs + EXPIRY_REREAD_GRACE_MS) : nowMs + 15 * 60 * 1000;
    return atomic(() => {
      const nextStatus =
        attempt.status === 'unknown'
          ? 'unknown'
          : payment.status === 'scanned' && ['pending', 'creating'].includes(attempt.status)
            ? 'scanned'
            : attempt.status;
      updateAttemptFromProvider(attempt.id, payment, {
        status: nextStatus,
        providerStatus: payment.status,
        expiryDue: nextDue,
        bumpAttempts: true,
      });
      return { paymentId: attempt.payment_id, orderId: attempt.order_id, result: 'still_open_rescheduled', nextCheckAt: nextDue };
    });
  }

  // ---------------------------------------------------------------------------
  // Manual review tooling (operator-only; exposed through CLI, never HTTP)
  // ---------------------------------------------------------------------------
  function requireOperator(action, reviewer, note) {
    require(
      typeof reviewer === 'string' &&
        reviewer.trim().length >= 2 &&
        reviewer.length <= 120 &&
        typeof note === 'string' &&
        note.trim().length >= 5 &&
        note.length <= 500,
      400,
      'Reviewer and ' + action + ' note are required'
    );
    require(typeof action === 'string', 400, 'Action is required');
  }

  function reviewFlags(status = 'open') {
    const rows =
      status === 'all'
        ? db
            .prepare(
              `SELECT f.id AS flagId,f.payment_id AS paymentId,f.order_id AS orderId,f.event_id AS eventId,
                      f.reason,f.status,f.details_json AS detailsJson,f.created,f.resolved_at AS resolvedAt,
                      f.resolved_by AS resolvedBy,f.resolution_note AS resolutionNote,
                      o.status AS orderStatus,o.amount_cents AS amountCents,o.currency,u.email
               FROM khqrpay_review_flags f
               LEFT JOIN khqrpay_orders o ON o.id=f.order_id
               LEFT JOIN users u ON u.id=o.user_id
               ORDER BY f.created DESC, f.rowid DESC LIMIT 500`
            )
            .all()
        : db
            .prepare(
              `SELECT f.id AS flagId,f.payment_id AS paymentId,f.order_id AS orderId,f.event_id AS eventId,
                      f.reason,f.status,f.details_json AS detailsJson,f.created,f.resolved_at AS resolvedAt,
                      f.resolved_by AS resolvedBy,f.resolution_note AS resolutionNote,
                      o.status AS orderStatus,o.amount_cents AS amountCents,o.currency,u.email
               FROM khqrpay_review_flags f
               LEFT JOIN khqrpay_orders o ON o.id=f.order_id
               LEFT JOIN users u ON u.id=o.user_id
               WHERE f.status=?
               ORDER BY f.created DESC, f.rowid DESC LIMIT 500`
            )
            .all(status);
    return rows.map(({ detailsJson, ...row }) => {
      let details = null;
      try {
        details = JSON.parse(detailsJson);
      } catch {
        details = detailsJson;
      }
      return { ...row, details };
    });
  }

  function resolveReviewFlag({ flagId, reviewer, note }) {
    require(typeof flagId === 'string' && flagId.length > 0, 400, 'Flag ID is required');
    requireOperator('resolution', reviewer, note);
    return atomic(() => {
      const flag = db.prepare('SELECT * FROM khqrpay_review_flags WHERE id=?').get(flagId);
      require(flag, 404, 'Review flag not found');
      if (flag.status === 'resolved') {
        return { ok: true, duplicate: true, flagId: flag.id, paymentId: flag.payment_id, orderId: flag.order_id };
      }
      const nowMs = clock();
      db.prepare("UPDATE khqrpay_review_flags SET status='resolved',resolved_at=?,resolved_by=?,resolution_note=? WHERE id=?").run(
        nowMs,
        reviewer.trim(),
        note.trim(),
        flagId
      );
      if (flag.order_id) {
        const order = db.prepare('SELECT id,user_id FROM khqrpay_orders WHERE id=?').get(flag.order_id);
        if (order) {
          addAudit(order.id, order.user_id, flag.payment_id, 'flag_resolved', reviewer.trim(), `${flag.reason}: ${note.trim()}`, null, null, nowMs);
        }
      }
      return { ok: true, duplicate: false, flagId: flag.id, paymentId: flag.payment_id, orderId: flag.order_id };
    });
  }

  function requireOrder(orderId) {
    require(typeof orderId === 'string' && ORDER_ID_RE.test(orderId), 400, 'Invalid order ID');
    return db.prepare('SELECT * FROM khqrpay_orders WHERE id=?').get(orderId);
  }

  function holdOrder({ orderId, reviewer, note }) {
    requireOperator('hold', reviewer, note);
    return atomic(() => {
      const order = requireOrder(orderId);
      require(order, 404, 'Subscription order not found');
      if (order.status === 'held') {
        return { ok: true, duplicate: true, order: getSubscriptionOrder(order.user_id, order.id) };
      }
      require(order.status === 'pending', 409, 'Only pending orders can be held');
      const nowMs = clock();
      db.prepare("UPDATE khqrpay_orders SET status='held',updated_at=? WHERE id=?").run(nowMs, order.id);
      addAudit(order.id, order.user_id, order.paid_payment_id ?? null, 'held', reviewer.trim(), note.trim(), null, null, nowMs);
      return { ok: true, duplicate: false, order: getSubscriptionOrder(order.user_id, order.id) };
    });
  }

  function releaseOrder({ orderId, reviewer, note }) {
    requireOperator('release', reviewer, note);
    return atomic(() => {
      const order = requireOrder(orderId);
      require(order, 404, 'Subscription order not found');
      if (order.status === 'pending') {
        return { ok: true, duplicate: true, order: getSubscriptionOrder(order.user_id, order.id) };
      }
      require(order.status === 'held', 409, 'Only held orders can be released');
      const nowMs = clock();
      db.prepare("UPDATE khqrpay_orders SET status='pending',updated_at=? WHERE id=?").run(nowMs, order.id);
      addAudit(order.id, order.user_id, order.paid_payment_id ?? null, 'released', reviewer.trim(), note.trim(), null, null, nowMs);
      return { ok: true, duplicate: false, order: getSubscriptionOrder(order.user_id, order.id) };
    });
  }

  function cancelOrder({ orderId, reviewer, note }) {
    requireOperator('cancellation', reviewer, note);
    return atomic(() => {
      const order = requireOrder(orderId);
      require(order, 404, 'Subscription order not found');
      if (order.status === 'cancelled') {
        return { ok: true, duplicate: true, order: getSubscriptionOrder(order.user_id, order.id) };
      }
      require(['pending', 'held'].includes(order.status), 409, 'Only pending or held orders can be cancelled');
      const nowMs = clock();
      db.prepare("UPDATE khqrpay_orders SET status='cancelled',updated_at=? WHERE id=?").run(nowMs, order.id);
      addAudit(order.id, order.user_id, order.paid_payment_id ?? null, 'cancelled', reviewer.trim(), note.trim(), null, null, nowMs);
      return { ok: true, duplicate: false, order: getSubscriptionOrder(order.user_id, order.id) };
    });
  }

  function refundOrder({ orderId, reviewer, note }) {
    require(typeof orderId === 'string' && ORDER_ID_RE.test(orderId), 400, 'Invalid order ID');
    requireOperator('refund', reviewer, note);
    return atomic(() => {
      const order = db.prepare('SELECT * FROM khqrpay_orders WHERE id=?').get(orderId);
      if (order) {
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
        db.prepare("UPDATE khqrpay_orders SET status='refunded',refunded_at=?,updated_at=? WHERE id=?").run(nowMs, nowMs, order.id);
        db.prepare("UPDATE subscriptions SET status='revoked',revoked_at=?,updated_at=? WHERE user_id=?").run(nowMs, nowMs, order.user_id);
        addAudit(
          order.id,
          order.user_id,
          order.paid_payment_id ?? null,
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
      }
      // Legacy paid subscription orders can still be refunded (data preserved).
      const legacy = db.prepare('SELECT * FROM subscription_orders WHERE id=?').get(orderId);
      require(legacy, 404, 'Subscription order not found');
      if (legacy.status === 'refunded') {
        return {
          ok: true,
          duplicate: true,
          subscription: getSubscription(legacy.user_id),
          order: getSubscriptionOrder(legacy.user_id, legacy.id),
        };
      }
      require(legacy.status === 'paid', 409, 'Only paid subscription orders can be refunded');
      const nowMs = clock();
      db.prepare("UPDATE subscription_orders SET status='refunded',refunded_at=? WHERE id=?").run(nowMs, legacy.id);
      db.prepare("UPDATE subscriptions SET status='revoked',revoked_at=?,updated_at=? WHERE user_id=?").run(nowMs, nowMs, legacy.user_id);
      db.prepare('INSERT INTO subscription_audit VALUES(?,?,?,?,?,?,?,?,?,?)').run(
        randomUUID(),
        legacy.id,
        legacy.user_id,
        legacy.provider_txn,
        'refunded',
        reviewer.trim(),
        note.trim(),
        legacy.period_start,
        legacy.period_end,
        nowMs
      );
      return {
        ok: true,
        duplicate: false,
        subscription: getSubscription(legacy.user_id),
        order: getSubscriptionOrder(legacy.user_id, legacy.id),
      };
    });
  }

  function listOrdersForReview(status = 'all') {
    const rows =
      status && status !== 'all'
        ? db
            .prepare(
              `SELECT o.id AS orderId,o.user_id AS userId,u.email,o.status,o.amount_cents AS amountCents,o.currency,
                      o.paid_payment_id AS paidPaymentId,o.period_start AS periodStart,o.period_end AS periodEnd,
                      o.created,o.paid_at AS paidAt,o.refunded_at AS refundedAt
               FROM khqrpay_orders o LEFT JOIN users u ON u.id=o.user_id
               WHERE o.status=? ORDER BY o.created DESC, o.rowid DESC LIMIT 200`
            )
            .all(status)
        : db
            .prepare(
              `SELECT o.id AS orderId,o.user_id AS userId,u.email,o.status,o.amount_cents AS amountCents,o.currency,
                      o.paid_payment_id AS paidPaymentId,o.period_start AS periodStart,o.period_end AS periodEnd,
                      o.created,o.paid_at AS paidAt,o.refunded_at AS refundedAt
               FROM khqrpay_orders o LEFT JOIN users u ON u.id=o.user_id
               ORDER BY o.created DESC, o.rowid DESC LIMIT 200`
            )
            .all();
    return rows.map(row => {
      const attempts = db
        .prepare(
          'SELECT attempt_no AS attemptNo,payment_id AS paymentId,status,provider_status AS providerStatus,monitoring_gap AS monitoringGap,late,expires_at_iso AS expiresAtIso FROM khqrpay_attempts WHERE order_id=? ORDER BY attempt_no DESC LIMIT 5'
        )
        .all(row.orderId)
        .map(a => ({ ...a, monitoringGap: !!a.monitoringGap, late: !!a.late }));
      return { ...row, attempts };
    });
  }

  function summary() {
    const nowMs = clock();
    const count = (sql, ...args) => db.prepare(sql).get(...args)?.n ?? 0;
    const byStatus = table => db.prepare(`SELECT status, COUNT(*) AS n FROM ${table} GROUP BY status ORDER BY status`).all();
    return {
      generatedAt: new Date(nowMs).toISOString(),
      users: count('SELECT COUNT(*) AS n FROM users'),
      activeSessions: count('SELECT COUNT(*) AS n FROM sessions WHERE expires>?', nowMs),
      walletBalanceTotalCoins: count('SELECT COALESCE(SUM(balance),0) AS n FROM wallets'),
      permanentEntitlements: count('SELECT COUNT(*) AS n FROM entitlements'),
      activeMonthlyPasses: count("SELECT COUNT(*) AS n FROM subscriptions WHERE status='active' AND expires_at>?", nowMs),
      khqrpayOrdersByStatus: byStatus('khqrpay_orders'),
      khqrpayAttemptsByStatus: byStatus('khqrpay_attempts'),
      openReviewFlags: count("SELECT COUNT(*) AS n FROM khqrpay_review_flags WHERE status='open'"),
      reviewFlagsByReason: db
        .prepare("SELECT reason, COUNT(*) AS n FROM khqrpay_review_flags WHERE status='open' GROUP BY reason ORDER BY reason")
        .all(),
      legacyTopupOrders: count('SELECT COUNT(*) AS n FROM topup_orders'),
      legacyTopupPendingClaims: count("SELECT COUNT(*) AS n FROM topup_claims WHERE status='submitted'"),
      legacySubscriptionOrders: count('SELECT COUNT(*) AS n FROM subscription_orders'),
      legacySubscriptionPendingClaims: count("SELECT COUNT(*) AS n FROM subscription_claims WHERE status='submitted'"),
      recentKhqrpayAudit: db
        .prepare('SELECT id,order_id,user_id,payment_id,action,actor,note,created FROM khqrpay_order_audit ORDER BY created DESC, rowid DESC LIMIT 10')
        .all(),
      recentLegacyTopupAudit: db
        .prepare('SELECT id,order_id,transaction_ref,action,reviewer,note,created FROM topup_review_audit ORDER BY created DESC, rowid DESC LIMIT 10')
        .all(),
      recentLegacyAudit: db
        .prepare('SELECT id,order_id,user_id,transaction_ref,action,actor,note,created FROM subscription_audit ORDER BY created DESC, rowid DESC LIMIT 10')
        .all(),
    };
  }

  // Public create response strips internal statusCode marker.
  function publicCreateResponse(result) {
    const { statusCode, ...payload } = result;
    return { statusCode, payload };
  }

  return {
    subscriptionSnapshot,
    getSubscriptionOrder,
    listSubscriptionOrders,
    access,
    canAccess,
    hasActiveSubscription,
    getSubscription,
    createSubscriptionOrder: async (userId, options) => {
      const result = await createSubscriptionOrder(userId, options);
      return publicCreateResponse(result).payload;
    },
    createSubscriptionOrderResult: async (userId, options) => {
      const result = await createSubscriptionOrder(userId, options);
      return publicCreateResponse(result);
    },
    handleWebhook,
    processDueExpiryChecks,
    reviewFlags,
    listOrdersForReview,
    resolveReviewFlag,
    holdOrder,
    releaseOrder,
    cancelOrder,
    refundOrder,
    summary,
    enabled,
    mode: enabled ? 'khqrpay' : 'disabled',
    webhookConfigured,
    livemode,
    storeId: typeof storeId === 'string' ? storeId : '',
    baseUrl: normalizedBaseUrl,
    close,
  };
}
