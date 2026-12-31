/**
 * Internal server-side bridge for ABA PayWay reusable Payment Links.
 * Drives the hosted PayWay checkout to generate unique dynamic KHQR payloads,
 * polls checkout status, and verifies PDF receipts before emitting `settled`.
 */
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync, inflateSync } from 'node:zlib';
import { validKhqr } from './khqr.mjs';

const fail = (status, message) => Object.assign(new Error(message), { status });
const assert = (cond, status, message) => { if (!cond) throw fail(status, message); };

function allowedPaywayLink(raw) {
  const u = new URL(raw);
  assert(
    u.protocol === 'https:' && u.hostname === 'link.payway.com.kh' && !u.port && !u.username && !u.password && !u.search && !u.hash && /^\/ABAPAY[A-Za-z0-9]+$/.test(u.pathname),
    400,
    'Invalid ABA PayWay payment link'
  );
  return u.href;
}

function allowedReceiptUrl(raw) {
  if (typeof raw !== 'string' || !raw) return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' || u.username || u.password) return null;
    if (!['checkout.payway.com.kh', 'link.payway.com.kh'].includes(u.hostname)) return null;
    return u.href;
  } catch {
    return null;
  }
}

function decodePdfStrings(text) {
  const out = [text];
  for (const m of text.matchAll(/\(([^()\\]*(?:\\.[^()\\]*)*)\)/g)) {
    out.push(m[1].replace(/\\([()\\])/g, '$1'));
  }
  for (const m of text.matchAll(/<([0-9A-Fa-f]{4,})>/g)) {
    const hex = m[1];
    if (hex.length % 2 !== 0) continue;
    const raw = Buffer.from(hex, 'hex');
    // UTF-16BE BOM or ASCII hex string
    if (raw[0] === 0x00 || raw[0] === 0xfe) {
      let s = '';
      for (let i = raw[0] === 0xfe && raw[1] === 0xff ? 2 : 0; i + 1 < raw.length; i += 2) {
        const code = (raw[i] << 8) | raw[i + 1];
        if (code >= 32 && code < 127) s += String.fromCharCode(code);
      }
      if (s) out.push(s);
    } else {
      out.push(raw.toString('latin1'));
    }
  }
  return out.join('\n');
}

/**
 * Extracts readable ASCII/UTF-16 text from raw and FlateDecode PDF streams.
 */
export function extractPdfText(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.subarray(0, 5).toString('latin1') !== '%PDF-') return '';
  const chunks = [decodePdfStrings(buffer.toString('latin1'))];
  let offset = 0;
  while (offset < buffer.length) {
    const startIdx = buffer.indexOf('stream', offset, 'latin1');
    if (startIdx === -1) break;
    let bodyStart = startIdx + 6;
    if (buffer[bodyStart] === 0x0d && buffer[bodyStart + 1] === 0x0a) bodyStart += 2;
    else if (buffer[bodyStart] === 0x0a) bodyStart += 1;
    const endIdx = buffer.indexOf('endstream', bodyStart, 'latin1');
    if (endIdx === -1) break;
    let rawStream = buffer.subarray(bodyStart, endIdx);
    while (rawStream.length && (rawStream[rawStream.length - 1] === 0x0a || rawStream[rawStream.length - 1] === 0x0d)) {
      rawStream = rawStream.subarray(0, rawStream.length - 1);
    }
    for (const inflate of [inflateSync, inflateRawSync]) {
      try {
        const decoded = inflate(rawStream).toString('latin1');
        chunks.push(decodePdfStrings(decoded));
        break;
      } catch {
        // Not deflate/raw-deflate; ignore
      }
    }
    offset = endIdx + 9;
  }
  return chunks.join('\n');
}

/**
 * Correlates a downloaded ABA PDF receipt against expected checkout identifiers and exact USD amount.
 */
export function verifyReceipt(pdfBuffer, { attemptId, checkoutId, amountCents, serverTranId = '' }) {
  const text = extractPdfText(pdfBuffer);
  if (!text) return null;
  const compact = text.replace(/\s+/g, ' ');
  const formatted = (amountCents / 100).toFixed(2);
  const amountPattern = new RegExp(`(^|[^0-9])${formatted.replace('.', '\\.')}([^0-9]|$)`);
  if (!amountPattern.test(compact)) return null;

  const candidates = [serverTranId, attemptId, checkoutId]
    .map(v => (typeof v === 'string' ? v.trim() : ''))
    .filter(v => v.length >= 6);
  // Also allow matching the suffix segment (e.g. client_id's right-hand transaction reference)
  const expanded = new Set(candidates);
  for (const c of candidates) {
    for (const part of c.split('-')) {
      if (part.length >= 6) expanded.add(part);
    }
  }
  const matched = [...expanded].find(id => compact.includes(id));
  if (!matched) return null;

  const canonical = [serverTranId, attemptId]
    .map(v => (typeof v === 'string' ? v.trim() : ''))
    .find(v => /^[A-Za-z0-9_.:-]{4,160}$/.test(v));
  return canonical || matched;
}

async function defaultCheckoutDriver(paymentLink, amountCents) {
  const { chromium } = await import('playwright');
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    page.setDefaultTimeout(6000);
    let createData = null;
    let statusReq = null;
    page.on('request', req => {
      if (req.url().includes('/check-payment-status') && !statusReq) {
        statusReq = {
          url: req.url(),
          token: req.headers().token || '',
          userAgent: req.headers()['user-agent'] || '',
          postData: req.postData() || '{}',
        };
      }
    });
    page.on('response', async res => {
      if (res.url().includes('/list-payment-options')) {
        try { createData = await res.json(); } catch {}
      }
    });
    await page.goto(paymentLink, { waitUntil: 'networkidle', timeout: 15000 });
    await page.fill('input[placeholder="Please input amount"]', (amountCents / 100).toFixed(2));
    await page.click('button:has-text("CONTINUE")');
    for (let i = 0; i < 30 && (!createData || !statusReq); i++) {
      await page.waitForTimeout(350);
    }
    assert(createData && createData.step === 'abapay_khqr_request_qr' && createData.qr_string, 502, 'ABA checkout did not return QR');
    assert(statusReq, 502, 'ABA checkout did not issue status poll');
    const cookies = (await context.cookies()).map(c => `${c.name}=${c.value}`).join('; ');
    return { createData, statusReq: { ...statusReq, cookies } };
  } finally {
    await browser.close();
  }
}

async function defaultStatusFetcher(session) {
  const res = await fetch(session.status_url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'https://link.payway.com.kh',
      referer: session.payment_link,
      ...(session.status_token ? { token: session.status_token } : {}),
      ...(session.user_agent ? { 'user-agent': session.user_agent } : {}),
      ...(session.cookies ? { cookie: session.cookies } : {}),
    },
    body: session.status_body,
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
  });
  assert(res.ok, 502, 'ABA status endpoint error');
  return await res.json();
}

async function defaultReceiptFetcher(url, session) {
  const res = await fetch(url, {
    headers: {
      ...(session.user_agent ? { 'user-agent': session.user_agent } : {}),
      ...(session.cookies ? { cookie: session.cookies } : {}),
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(12000),
  });
  assert(res.ok, 502, 'Receipt download failed');
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  assert(ct.includes('pdf') || ct.includes('octet-stream'), 502, 'Unexpected receipt content type');
  return Buffer.from(await res.arrayBuffer());
}

/**
 * Creates the internal ABA PayWay Link bridge HTTP server.
 */
export function createPaywayBridge({
  dbPath = process.env.BRIDGE_DB_PATH || '.data/payway-bridge.sqlite',
  bridgeToken = process.env.PAYMENT_BRIDGE_TOKEN || '',
  defaultPaywayLink = process.env.PAYWAY_PAYMENT_LINK || '',
  defaultMerchantId = process.env.PAYMENT_MERCHANT_ID || '',
  webhookUrl = process.env.PAYMENT_INTERNAL_WEBHOOK_URL || '',
  webhookSecret = process.env.PAYMENT_WEBHOOK_SECRET || '',
  checkoutDriver = defaultCheckoutDriver,
  statusFetcher = defaultStatusFetcher,
  receiptFetcher = defaultReceiptFetcher,
} = {}) {
  assert(typeof bridgeToken === 'string' && bridgeToken.length >= 16, 500, 'PAYMENT_BRIDGE_TOKEN is required (min 16 chars)');
  if (dbPath !== ':memory:') mkdirSync(dirname(resolve(dbPath)), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode=WAL;
    PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS bridge_orders (
      order_id TEXT PRIMARY KEY,
      attempt_id TEXT NOT NULL,
      checkout_id TEXT NOT NULL,
      merchant_id TEXT NOT NULL,
      amount_cents INTEGER NOT NULL CHECK(amount_cents > 0),
      currency TEXT NOT NULL,
      payment_link TEXT NOT NULL,
      qr_string TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      status_url TEXT NOT NULL,
      status_token TEXT NOT NULL,
      status_body TEXT NOT NULL,
      user_agent TEXT NOT NULL,
      cookies TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      transaction_id TEXT,
      created INTEGER NOT NULL
    );
  `);

  const inFlight = new Map();
  const readJson = async (req, limit = 16384) => {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > limit) throw fail(413, 'Payload too large');
      chunks.push(chunk);
    }
    try {
      const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      assert(parsed && typeof parsed === 'object' && !Array.isArray(parsed), 400, 'Invalid JSON');
      return parsed;
    } catch {
      throw fail(400, 'Invalid JSON');
    }
  };
  const send = (res, code, body) => {
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(body));
  };
  const requireBearer = req => {
    const auth = req.headers.authorization || '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
    const a = Buffer.from(token);
    const b = Buffer.from(bridgeToken);
    assert(a.length === b.length && timingSafeEqual(a, b), 401, 'Unauthorized');
  };

  async function notifyWebhook(event) {
    if (!webhookUrl || !webhookSecret) return;
    const raw = JSON.stringify(event);
    const stamp = String(Math.floor(Date.now() / 1000));
    const sig = createHmac('sha256', webhookSecret).update(`${stamp}.`).update(raw).digest('hex');
    await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Payment-Timestamp': stamp,
        'X-Payment-Signature': sig,
      },
      body: raw,
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    }).catch(() => {});
  }

  async function handleCheckout(req) {
    const body = await readJson(req);
    const { orderId, amountCents, currency, paymentMode, paymentLink: rawLink, merchantId: reqMerchant } = body;
    assert(typeof orderId === 'string' && /^[A-Za-z0-9-]{8,80}$/.test(orderId), 400, 'Invalid orderId');
    assert(req.headers['idempotency-key'] === orderId, 400, 'Missing or mismatched Idempotency-Key');
    assert(Number.isSafeInteger(amountCents) && amountCents >= 100 && amountCents <= 10000000, 400, 'Invalid amountCents');
    assert(currency === 'USD' && paymentMode === 'khqr', 400, 'Only USD khqr supported');
    const paymentLink = allowedPaywayLink(rawLink || defaultPaywayLink);
    const merchantId = String(reqMerchant || defaultMerchantId).trim();
    assert(merchantId, 400, 'merchantId required');

    const existing = db.prepare('SELECT * FROM bridge_orders WHERE order_id=?').get(orderId);
    if (existing) {
      assert(existing.amount_cents === amountCents && existing.merchant_id === merchantId, 409, 'Conflicting idempotent order');
      return {
        orderId: existing.order_id,
        attemptId: existing.attempt_id,
        checkoutId: existing.checkout_id,
        merchantId: existing.merchant_id,
        amountCents: existing.amount_cents,
        currency: 'USD',
        qrString: existing.qr_string,
        expiresAt: existing.expires_at,
      };
    }

    if (inFlight.has(orderId)) return await inFlight.get(orderId);
    const task = (async () => {
      const { createData, statusReq } = await checkoutDriver(paymentLink, amountCents);
      const qrString = String(createData.qr_string || '');
      const attemptId = String(createData.status?.tran_id || '');
      const checkoutId = String(createData.client_id || '');
      const orderDetails = createData.transaction_summary?.order_details || {};
      const returnedCents = Math.round(Number(orderDetails.total ?? orderDetails.amount) * 100);
      assert(orderDetails.currency === 'USD' && returnedCents === amountCents, 502, 'ABA checkout amount mismatch');
      assert(validKhqr(qrString, amountCents), 502, 'ABA returned invalid KHQR payload');
      assert(attemptId && checkoutId, 502, 'Missing ABA attemptId/checkoutId');
      const now = Date.now();
      const rawExp = Number(createData.expire_in) ? Number(createData.expire_in) * 1000 : now + 180000;
      const expiresAt = Math.min(Math.max(rawExp, now + 30000), now + 890000);

      db.prepare(`
        INSERT OR IGNORE INTO bridge_orders(
          order_id, attempt_id, checkout_id, merchant_id, amount_cents, currency, payment_link,
          qr_string, expires_at, status_url, status_token, status_body, user_agent, cookies, status, created
        ) VALUES (?, ?, ?, ?, ?, 'USD', ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)
      `).run(
        orderId, attemptId, checkoutId, merchantId, amountCents, paymentLink,
        qrString, expiresAt, statusReq.url, statusReq.token || '', statusReq.postData || '{}',
        statusReq.userAgent || '', statusReq.cookies || '', now
      );
      return { orderId, attemptId, checkoutId, merchantId, amountCents, currency: 'USD', qrString, expiresAt };
    })();
    inFlight.set(orderId, task);
    try {
      return await task;
    } finally {
      inFlight.delete(orderId);
    }
  }

  async function handleStatus(req) {
    const body = await readJson(req);
    const { orderId, attemptId, checkoutId, merchantId } = body;
    const row = db.prepare('SELECT * FROM bridge_orders WHERE order_id=?').get(orderId);
    assert(row && row.attempt_id === attemptId && row.checkout_id === checkoutId && row.merchant_id === merchantId, 404, 'Checkout attempt not found');
    const base = {
      orderId: row.order_id,
      attemptId: row.attempt_id,
      checkoutId: row.checkout_id,
      merchantId: row.merchant_id,
      amountCents: row.amount_cents,
      currency: 'USD',
    };
    if (row.status === 'settled' && row.transaction_id) {
      return { ...base, status: 'settled', transactionId: row.transaction_id };
    }

    const res = await statusFetcher(row);
    const action = String(res?.data?.action || '');
    const map = {
      request_qr: 'request_qr',
      scanned: 'scanned',
      rqpay: 'rqpay',
      'processing-payment': 'processing-payment',
      expired: 'expired',
      failed: 'failed',
    };
    if (action === 'approved') {
      const receiptUrl = allowedReceiptUrl(res?.data?.download_receipt);
      const serverTranId = String(res?.data?.message?.tran_id || res?.status?.tran_id || '').trim();
      if (receiptUrl) {
        try {
          const pdf = await receiptFetcher(receiptUrl, row);
          const txnId = verifyReceipt(pdf, {
            attemptId: row.attempt_id,
            checkoutId: row.checkout_id,
            amountCents: row.amount_cents,
            serverTranId,
          });
          if (txnId) {
            db.prepare("UPDATE bridge_orders SET status='settled', transaction_id=? WHERE order_id=?").run(txnId, row.order_id);
            const event = { ...base, status: 'settled', transactionId: txnId };
            void notifyWebhook(event);
            return event;
          }
        } catch {
          // Receipt missing or unmatched -> remain at 'approved' (verifying) without crediting
        }
      }
      db.prepare("UPDATE bridge_orders SET status='approved' WHERE order_id=? AND status!='settled'").run(row.order_id);
      return { ...base, status: 'approved' };
    }

    const next = map[action] || (Date.now() > row.expires_at ? 'expired' : 'pending');
    db.prepare("UPDATE bridge_orders SET status=? WHERE order_id=? AND status NOT IN ('settled','approved')").run(next, row.order_id);
    return { ...base, status: next };
  }

  const server = createServer(async (req, res) => {
    try {
      const { pathname } = new URL(req.url, 'http://localhost');
      if (pathname === '/health' && req.method === 'GET') return send(res, 200, { ok: true });
      requireBearer(req);
      if (pathname === '/checkout' && req.method === 'POST') return send(res, 200, await handleCheckout(req));
      if (pathname === '/status' && req.method === 'POST') return send(res, 200, await handleStatus(req));
      throw fail(404, 'Not found');
    } catch (e) {
      if (res.headersSent) return res.destroy();
      if (!e.status) console.error(e);
      send(res, e.status || 500, { error: e.status ? e.message : 'Internal bridge error' });
    }
  });
  server.on('close', () => db.close());
  return server;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.BRIDGE_PORT || 4177);
  const host = process.env.BRIDGE_HOST || '127.0.0.1';
  const server = createPaywayBridge();
  server.listen(port, host, () => console.log(`PayWay bridge listening on http://${host}:${port}`));
  for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => server.close(() => process.exit(0)));
}
