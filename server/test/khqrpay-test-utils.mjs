import { createHmac } from 'node:crypto';

export const LIVE_KEY = 'kp_live_test_key_for_unit_tests_1234567890';
export const TEST_KEY = 'kp_test_key_for_unit_tests_1234567890';
export const WEBHOOK_SECRET = 'whsec_test_secret_with-dash_underscore-1234567890';

export async function start(server) {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return {
    server,
    url: 'http://127.0.0.1:' + server.address().port,
    close: () => new Promise(r => server.close(r)),
  };
}

export function client(url, { origin = url } = {}) {
  let cookie = '';
  return async (path, { method = 'GET', data, headers = {} } = {}) => {
    const r = await fetch(url + path, {
      method,
      headers: {
        Origin: origin,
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

export function jsonResponse(data, { status = 200, headers = {} } = {}) {
  return new Response(typeof data === 'string' ? data : JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

export function makePayment(orderId, overrides = {}) {
  const { __now = Date.now(), ...rest } = overrides;
  return {
    id: 'pay_test_default',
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
    reference_id: orderId,
    metadata: { order_id: orderId, plan_id: 'monthly-pass' },
    qr_string: 'QR_TEST_PAYLOAD',
    checkout_url: 'https://pay.khqrpay.dev/checkout/chk_test',
    approved_at: null,
    scanned_at: null,
    created_at: new Date(__now).toISOString(),
    expires_at: new Date(__now + 3 * 60 * 1000).toISOString(),
    ...rest,
  };
}

let eventCounter = 0;
export function makeEvent(type, payment, overrides = {}) {
  return {
    id: `evt_test_${++eventCounter}`,
    type,
    livemode: true,
    created: new Date().toISOString(),
    data: { payment },
    ...overrides,
  };
}

export function signWebhook(eventOrRaw, { secret = WEBHOOK_SECRET, t = Math.floor(Date.now() / 1000) } = {}) {
  const isBuffer = Buffer.isBuffer(eventOrRaw);
  const raw = isBuffer
    ? eventOrRaw
    : typeof eventOrRaw === 'string'
      ? eventOrRaw
      : JSON.stringify(eventOrRaw);
  const body = isBuffer ? raw : Buffer.from(raw, 'utf8');
  const v1 = createHmac('sha256', secret).update(`${t}.`).update(body).digest('hex');
  const signature = `t=${t},v1=${v1}`;
  return {
    raw,
    signature,
    headers: { 'content-type': 'application/json', 'x-khqrpay-signature': signature },
  };
}
