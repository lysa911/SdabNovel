import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../index.mjs';
import { createTurnstile } from '../turnstile.mjs';
import {
  buildRealIpSnippet,
  fetchCloudflareIpRanges,
  parseCloudflareIpList,
} from '../../scripts/cloudflare-ips.mjs';

const ROOT = new URL('../../', import.meta.url);

async function listen(options) {
  const server = createApp(options);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  return {
    server,
    origin,
    close: () => new Promise((resolve, reject) => server.close(e => (e ? reject(e) : resolve()))),
  };
}

function client(origin) {
  let cookie = '';
  return {
    async call(path, { method = 'GET', data, headers = {}, omitOrigin = false } = {}) {
      const res = await fetch(origin + path, {
        method,
        headers: {
          ...(cookie ? { Cookie: cookie } : {}),
          ...(method !== 'GET' && !omitOrigin ? { Origin: origin } : {}),
          ...(data !== undefined ? { 'Content-Type': 'application/json' } : {}),
          ...headers,
        },
        body: data !== undefined ? JSON.stringify(data) : undefined,
      });
      if (res.headers.has('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0];
      const type = res.headers.get('content-type') || '';
      return {
        status: res.status,
        headers: res.headers,
        data: type.includes('application/json') ? await res.json() : Buffer.from(await res.arrayBuffer()),
      };
    },
  };
}

const credentials = {
  email: 'turnstile-reader@example.test',
  password: 'secure-password-1234',
  firstName: 'Turnstile',
  lastName: 'Reader',
};

function defaultTokens() {
  return new Map([
    ['tok-signup', { action: 'signup', hostname: 'sdabnovel.com' }],
    ['tok-signin', { action: 'signin', hostname: 'sdabnovel.com' }],
    ['tok-wrong-action', { action: 'signin', hostname: 'sdabnovel.com' }],
    ['tok-wrong-host', { action: 'signup', hostname: 'evil.example' }],
    ['tok-order-wrong', { action: 'signin', hostname: 'sdabnovel.com' }],
    ['tok-checkout', { action: 'checkout', hostname: 'sdabnovel.com' }],
    ['tok-down', { action: 'signin', hostname: 'sdabnovel.com' }],
    ['tok-signup-unprotected', { action: 'signup', hostname: 'sdabnovel.com' }],
    ['tok-signin-unprotected', { action: 'signin', hostname: 'sdabnovel.com' }],
  ]);
}

function makeSiteverify() {
  const calls = [];
  const consumed = new Set();
  const tokens = defaultTokens();
  let down = false;
  const fetch = async (url, options = {}) => {
    const body = new URLSearchParams(String(options.body || ''));
    calls.push({
      url: String(url),
      method: options.method || 'GET',
      contentType: options.headers?.['Content-Type'],
      accept: options.headers?.Accept,
      secret: body.get('secret'),
      response: body.get('response'),
      remoteip: body.get('remoteip'),
      hasSignal: !!options.signal,
    });
    if (down) {
      return new Response(JSON.stringify({ success: false, 'error-codes': ['internal-error'] }), {
        status: 500,
        headers: { 'content-type': 'application/json' },
      });
    }
    const token = body.get('response') || '';
    const expected = tokens.get(token);
    if (!expected || consumed.has(token)) {
      return new Response(JSON.stringify({ success: false, 'error-codes': ['timeout-or-duplicate'] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    consumed.add(token);
    return new Response(
      JSON.stringify({ success: true, action: expected.action, hostname: expected.hostname }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    );
  };
  return {
    fetch,
    calls,
    tokens,
    consumed,
    setDown(value) { down = value; },
  };
}

test('turnstile module: disabled unless both keys are present and never calls siteverify while dormant', async () => {
  let calls = 0;
  const fetch = async () => {
    calls++;
    return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } });
  };
  const none = createTurnstile({ siteKey: '', secretKey: '', fetch, silent: true });
  assert.equal(none.enabled, false);
  assert.equal(none.siteKey, '');
  assert.equal(none.protectPayment, false);
  assert.deepEqual(none.publicConfig(), { enabled: false, siteKey: '', protectPayment: false });
  assert.deepEqual(await none.verify('token', { action: 'signin' }), { ok: true, skipped: true });

  const half = createTurnstile({ siteKey: 'site-only', secretKey: '', fetch, silent: true });
  assert.equal(half.enabled, false);
  assert.deepEqual(half.publicConfig(), { enabled: false, siteKey: '', protectPayment: false });
  assert.deepEqual(await half.verify('token', { action: 'signin' }), { ok: true, skipped: true });
  assert.equal(calls, 0);
});

test('turnstile module: verifies action, hostname and single-use tokens against siteverify', async () => {
  const requests = [];
  const fetch = async (url, options) => {
    const body = new URLSearchParams(String(options.body || ''));
    requests.push({ url: String(url), options, body });
    if (body.get('response') === 'tok-ok') {
      return new Response(
        JSON.stringify({ success: true, action: 'signin', hostname: 'SDABNOVEL.COM.' }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    if (body.get('response') === 'tok-bad-action') {
      return new Response(JSON.stringify({ success: true, action: 'signup', hostname: 'sdabnovel.com' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    if (body.get('response') === 'tok-bad-host') {
      return new Response(JSON.stringify({ success: true, action: 'signin', hostname: 'evil.example' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    if (body.get('response') === 'tok-rejected') {
      return new Response(JSON.stringify({ success: false, 'error-codes': ['invalid-input-response'] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    if (body.get('response') === 'tok-down') {
      return new Response('{}', { status: 500, headers: { 'content-type': 'application/json' } });
    }
    if (body.get('response') === 'tok-throw') {
      throw new Error('network unreachable');
    }
    if (body.get('response') === 'tok-timeout') {
      return new Promise((resolve, reject) => {
        options.signal?.addEventListener('abort', () =>
          reject(Object.assign(new Error('aborted'), { name: 'TimeoutError' }))
        );
      });
    }
    throw new Error('Unexpected token ' + body.get('response'));
  };
  const verifier = createTurnstile({
    siteKey: 'site-key',
    secretKey: 'secret-key',
    expectedHostname: 'sdabnovel.com, www.sdabnovel.com',
    fetch,
    timeoutMs: 40,
  });
  assert.equal(verifier.enabled, true);
  assert.equal(verifier.siteKey, 'site-key');
  assert.equal(verifier.protectPayment, true);
  assert.deepEqual(verifier.expectedHostnames, ['sdabnovel.com', 'www.sdabnovel.com']);
  assert.deepEqual(verifier.publicConfig(), { enabled: true, siteKey: 'site-key', protectPayment: true });

  assert.deepEqual(await verifier.verify('   ', { action: 'signin' }), { ok: false, reason: 'missing' });
  assert.equal(requests.length, 0);
  const oversized = await verifier.verify('x'.repeat(4097), { action: 'signin' });
  assert.equal(oversized.ok, false);
  assert.equal(oversized.reason, 'failed');
  assert.equal(requests.length, 0);

  const ok = await verifier.verify('tok-ok', { action: 'signin', remoteIp: '203.0.113.9' });
  assert.deepEqual(ok, { ok: true });
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, 'https://challenges.cloudflare.com/turnstile/v0/siteverify');
  assert.equal(requests[0].options.method, 'POST');
  assert.equal(requests[0].options.headers['Content-Type'], 'application/x-www-form-urlencoded');
  assert.equal(requests[0].body.get('secret'), 'secret-key');
  assert.equal(requests[0].body.get('response'), 'tok-ok');
  assert.equal(requests[0].body.get('remoteip'), '203.0.113.9');
  assert.equal(requests[0].options.signal instanceof AbortSignal, true);

  const badAction = await verifier.verify('tok-bad-action', { action: 'signin' });
  assert.equal(badAction.ok, false);
  assert.deepEqual(badAction.codes, ['action-mismatch']);
  const badHost = await verifier.verify('tok-bad-host', { action: 'signin' });
  assert.equal(badHost.ok, false);
  assert.deepEqual(badHost.codes, ['hostname-mismatch']);
  const rejected = await verifier.verify('tok-rejected', { action: 'signin' });
  assert.equal(rejected.ok, false);
  assert.deepEqual(rejected.codes, ['invalid-input-response']);
  const down = await verifier.verify('tok-down', { action: 'signin' });
  assert.deepEqual(down, { ok: false, reason: 'unavailable' });

  const originalError = console.error;
  console.error = () => {};
  try {
    const thrown = await verifier.verify('tok-throw', { action: 'signin' });
    assert.deepEqual(thrown, { ok: false, reason: 'unavailable' });
    const timedOut = await verifier.verify('tok-timeout', { action: 'signin' });
    assert.deepEqual(timedOut, { ok: false, reason: 'unavailable' });
  } finally {
    console.error = originalError;
  }

  const perHost = createTurnstile({
    siteKey: 'site-key',
    secretKey: 'secret-key',
    originHostname: 'sdabnovel.com',
    fetch,
  });
  assert.deepEqual(perHost.expectedHostnames, ['sdabnovel.com']);
  const noPayment = createTurnstile({
    siteKey: 'site-key',
    secretKey: 'secret-key',
    protectPayment: false,
    fetch,
  });
  assert.equal(noPayment.enabled, true);
  assert.equal(noPayment.protectPayment, false);
  assert.deepEqual(noPayment.publicConfig(), { enabled: true, siteKey: 'site-key', protectPayment: false });
});

test('app integration: Turnstile stays dormant by default with CSP ready for future activation', async t => {
  const app = await listen({
    dbPath: ':memory:',
    cmsOptions: { url: '', token: '' },
    paymentOptions: { secretKey: '', webhookSecret: '' },
    turnstileOptions: { siteKey: '', secretKey: '', fetch: makeSiteverify().fetch, silent: true },
  });
  t.after(() => app.close());
  const c = client(app.origin);

  const root = await c.call('/');
  assert.equal(root.status, 200);
  const csp = root.headers.get('content-security-policy') || '';
  assert.match(csp, /script-src [^;]*https:\/\/challenges\.cloudflare\.com/);
  assert.match(csp, /connect-src [^;]*https:\/\/challenges\.cloudflare\.com/);
  assert.match(csp, /frame-src https:\/\/challenges\.cloudflare\.com/);

  const session = await c.call('/api/session');
  assert.equal(session.status, 200);
  assert.deepEqual(session.data.turnstile, { enabled: false, siteKey: '', protectPayment: false });

  const register = await c.call('/api/auth/register', { method: 'POST', data: credentials });
  assert.equal(register.status, 201);
  const login = await client(app.origin).call('/api/auth/login', {
    method: 'POST',
    data: { email: credentials.email, password: credentials.password },
  });
  assert.equal(login.status, 200);
  const order = await c.call('/api/subscription/orders', { method: 'POST', data: {} });
  assert.equal(order.status, 503);
  assert.match(order.data.error, /Payments are not configured/);

  const html = readFileSync(new URL('index.html', ROOT), 'utf8');
  for (const id of ['signinTurnstile', 'authSheetTurnstile', 'signupTurnstile', 'passTurnstile']) {
    assert.ok(html.includes(`id="${id}"`), `${id} container exists`);
  }
  assert.equal(html.includes('challenges.cloudflare.com/turnstile'), false);
  const sw = readFileSync(new URL('sw.js', ROOT), 'utf8');
  assert.equal(sw.includes('challenges.cloudflare.com'), false);
});

test('app integration: auth and checkout require verified Turnstile tokens while webhook stays untouched', async t => {
  const verifier = makeSiteverify();
  const app = await listen({
    dbPath: ':memory:',
    cmsOptions: { url: '', token: '' },
    paymentOptions: { secretKey: '', webhookSecret: 'whsec_test_secret_with-dash_underscore-1234567890' },
    turnstileOptions: {
      siteKey: 'site-key-public',
      secretKey: 'secret-key-server-only',
      expectedHostname: 'sdabnovel.com',
      fetch: verifier.fetch,
      timeoutMs: 500,
      silent: true,
    },
  });
  t.after(() => app.close());
  const c = client(app.origin);
  const guest = client(app.origin);

  const session = await c.call('/api/session');
  assert.deepEqual(session.data.turnstile, {
    enabled: true,
    siteKey: 'site-key-public',
    protectPayment: true,
  });
  assert.equal(JSON.stringify(session.data).includes('secret-key-server-only'), false);

  // Input validation still runs before consuming a verification call.
  const weak = await guest.call('/api/auth/register', {
    method: 'POST',
    data: { ...credentials, email: 'weak@example.test', password: 'short' },
  });
  assert.equal(weak.status, 400);
  assert.match(weak.data.error, /12–128/);
  assert.equal(verifier.calls.length, 0);

  const missing = await c.call('/api/auth/register', { method: 'POST', data: credentials });
  assert.equal(missing.status, 400);
  assert.equal(missing.data.error, 'Verification required');
  assert.equal(verifier.calls.length, 0);

  const wrongAction = await c.call('/api/auth/register', {
    method: 'POST',
    data: { ...credentials, turnstileToken: 'tok-wrong-action' },
  });
  assert.equal(wrongAction.status, 400);
  assert.equal(wrongAction.data.error, 'Verification failed. Please try again.');
  assert.equal(verifier.calls.at(-1).response, 'tok-wrong-action');
  assert.equal(verifier.calls.at(-1).secret, 'secret-key-server-only');
  assert.equal(verifier.calls.at(-1).url, 'https://challenges.cloudflare.com/turnstile/v0/siteverify');
  assert.equal(verifier.calls.at(-1).contentType, 'application/x-www-form-urlencoded');
  assert.equal(typeof verifier.calls.at(-1).remoteip, 'string');
  assert.ok(verifier.calls.at(-1).remoteip.length > 0);

  const wrongHost = await c.call('/api/auth/register', {
    method: 'POST',
    data: { ...credentials, turnstileToken: 'tok-wrong-host' },
  });
  assert.equal(wrongHost.status, 400);
  assert.equal(wrongHost.data.error, 'Verification failed. Please try again.');

  const registered = await c.call('/api/auth/register', {
    method: 'POST',
    data: { ...credentials, turnstileToken: 'tok-signup' },
  });
  assert.equal(registered.status, 201);
  assert.equal(registered.data.user.email, credentials.email);
  assert.equal(verifier.consumed.has('tok-signup'), true);

  const loginMissing = await guest.call('/api/auth/login', {
    method: 'POST',
    data: { email: credentials.email, password: credentials.password },
  });
  assert.equal(loginMissing.status, 400);
  assert.equal(loginMissing.data.error, 'Verification required');

  const loginWrongAction = await guest.call('/api/auth/login', {
    method: 'POST',
    data: { email: credentials.email, password: credentials.password, turnstileToken: 'tok-wrong-action' },
  });
  assert.equal(loginWrongAction.status, 400);
  assert.equal(loginWrongAction.data.error, 'Verification failed. Please try again.');

  const login = await guest.call('/api/auth/login', {
    method: 'POST',
    data: { email: credentials.email, password: credentials.password, turnstileToken: 'tok-signin' },
  });
  assert.equal(login.status, 200);
  assert.equal(login.data.user.email, credentials.email);
  assert.equal(verifier.consumed.has('tok-signin'), true);

  const replay = await client(app.origin).call('/api/auth/login', {
    method: 'POST',
    data: { email: credentials.email, password: credentials.password, turnstileToken: 'tok-signin' },
  });
  assert.equal(replay.status, 400);
  assert.equal(replay.data.error, 'Verification failed. Please try again.');

  verifier.setDown(true);
  const unavailable = await client(app.origin).call('/api/auth/login', {
    method: 'POST',
    data: { email: credentials.email, password: credentials.password, turnstileToken: 'tok-down' },
  });
  assert.equal(unavailable.status, 503);
  assert.equal(unavailable.data.error, 'Verification service unavailable. Please try again.');
  verifier.setDown(false);

  // Checkout is protected through the same verified session, with checkout action required.
  const orderMissing = await guest.call('/api/subscription/orders', { method: 'POST', data: {} });
  assert.equal(orderMissing.status, 400);
  assert.equal(orderMissing.data.error, 'Payment verification required');

  const orderWrongAction = await guest.call('/api/subscription/orders', {
    method: 'POST',
    data: { turnstileToken: 'tok-order-wrong' },
  });
  assert.equal(orderWrongAction.status, 400);
  assert.equal(orderWrongAction.data.error, 'Payment verification failed. Please try again.');

  const orderPassed = await guest.call('/api/subscription/orders', {
    method: 'POST',
    data: { turnstileToken: 'tok-checkout' },
  });
  assert.equal(orderPassed.status, 503);
  assert.match(orderPassed.data.error, /Payments are not configured/);
  assert.equal(verifier.consumed.has('tok-checkout'), true);

  // The KHQRPay webhook path is handled before browser Origin and Turnstile checks.
  const callsBeforeWebhook = verifier.calls.length;
  const webhook = await fetch(app.origin + '/api/payment/khqrpay/webhook', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  });
  assert.equal(webhook.status, 400);
  assert.equal((await webhook.json()).error, 'Invalid webhook signature');
  assert.equal(verifier.calls.length, callsBeforeWebhook);
});

test('app integration: TURNSTILE_PROTECT_PAYMENT=false leaves checkout untokened while auth stays protected', async t => {
  const verifier = makeSiteverify();
  const app = await listen({
    dbPath: ':memory:',
    cmsOptions: { url: '', token: '' },
    paymentOptions: { secretKey: '', webhookSecret: '' },
    turnstileOptions: {
      siteKey: 'site-key-public',
      secretKey: 'secret-key-server-only',
      expectedHostname: 'sdabnovel.com',
      protectPayment: false,
      fetch: verifier.fetch,
      silent: true,
    },
  });
  t.after(() => app.close());
  const c = client(app.origin);
  const session = await c.call('/api/session');
  assert.deepEqual(session.data.turnstile, {
    enabled: true,
    siteKey: 'site-key-public',
    protectPayment: false,
  });

  const registered = await c.call('/api/auth/register', {
    method: 'POST',
    data: { ...credentials, email: 'unprotected@example.test', turnstileToken: 'tok-signup-unprotected' },
  });
  assert.equal(registered.status, 201);
  const callsAfterRegister = verifier.calls.length;
  const order = await c.call('/api/subscription/orders', { method: 'POST', data: {} });
  assert.equal(order.status, 503);
  assert.match(order.data.error, /Payments are not configured/);
  assert.equal(verifier.calls.length, callsAfterRegister);
  assert.equal(verifier.calls.some(call => call.response === 'tok-checkout'), false);
});

test('cloudflare-ips helper parses official ranges and renders a scoped real-IP snippet', async () => {
  const v4 = parseCloudflareIpList('173.245.48.0/20\n\n 103.21.244.0/22 \n173.245.48.0/20\n', 'v4');
  assert.deepEqual(v4, ['173.245.48.0/20', '103.21.244.0/22']);
  const v6 = parseCloudflareIpList('2400:cb00::/32\n2606:4700::/32\n', 'v6');
  assert.deepEqual(v6, ['2400:cb00::/32', '2606:4700::/32']);

  for (const bad of ['173.245.48.0', '300.1.1.1/24', '1.2.3.4/33', 'not-an-ip/24']) {
    assert.throws(() => parseCloudflareIpList(bad, 'v4'), /CIDR|IP/);
  }
  for (const bad of ['2400:cb00::/129', '2400:cb00::', '173.245.48.0/20']) {
    assert.throws(() => parseCloudflareIpList(bad, 'v6'), /CIDR|IP/);
  }
  assert.throws(() => parseCloudflareIpList('', 'v4'), /empty/);
  assert.throws(() => parseCloudflareIpList('173.245.48.0/20', 'v9'), /family/);

  const snippet = buildRealIpSnippet({ ipv4: v4, ipv6: v6 });
  assert.match(snippet, /^real_ip_header CF-Connecting-IP;$/m);
  assert.match(snippet, /^real_ip_recursive off;$/m);
  assert.match(snippet, /^set_real_ip_from 173\.245\.48\.0\/20;$/m);
  assert.match(snippet, /^set_real_ip_from 103\.21\.244\.0\/22;$/m);
  assert.match(snippet, /^set_real_ip_from 2400:cb00::\/32;$/m);
  assert.match(snippet, /^set_real_ip_from 2606:4700::\/32;$/m);
  assert.match(snippet, /not globally in conf\.d/);
  assert.equal(/\b(allow|deny)\b/.test(snippet), false);
  assert.throws(() => buildRealIpSnippet({ ipv4: [], ipv6: v6 }), /IPv4/);
  assert.throws(() => buildRealIpSnippet({ ipv4: v4, ipv6: [] }), /IPv6/);

  const requested = [];
  const fetchImpl = async (url, options) => {
    requested.push({ url: String(url), accept: options.headers.Accept });
    assert.equal(options.signal instanceof AbortSignal, true);
    return url.endsWith('ips-v4')
      ? new Response('173.245.48.0/20\n', { status: 200 })
      : new Response('2400:cb00::/32\n', { status: 200 });
  };
  const ranges = await fetchCloudflareIpRanges({ fetchImpl });
  assert.deepEqual(ranges, { ipv4: ['173.245.48.0/20'], ipv6: ['2400:cb00::/32'] });
  assert.deepEqual(requested.map(r => r.url), [
    'https://www.cloudflare.com/ips-v4',
    'https://www.cloudflare.com/ips-v6',
  ]);
  assert.equal(requested.every(r => r.accept === 'text/plain'), true);

  await assert.rejects(
    () => fetchCloudflareIpRanges({ fetchImpl: async () => new Response('nope', { status: 503 }) }),
    /HTTP 503/
  );
  await assert.rejects(
    () => fetchCloudflareIpRanges({ fetchImpl: async () => { throw new Error('offline'); } }),
    /offline/
  );
});

test('deployment config documents Turnstile env and scoped Cloudflare real-IP setup', () => {
  const compose = readFileSync(new URL('compose.yml', ROOT), 'utf8');
  for (const key of [
    'TURNSTILE_SITE_KEY',
    'TURNSTILE_SECRET_KEY',
    'TURNSTILE_EXPECTED_HOSTNAME',
    'TURNSTILE_PROTECT_PAYMENT',
  ]) {
    assert.match(compose, new RegExp(`${key}: \\$\\{${key}:-`));
  }
  const envExample = readFileSync(new URL('.env.example', ROOT), 'utf8');
  for (const key of [
    '# TURNSTILE_SITE_KEY=',
    '# TURNSTILE_SECRET_KEY=',
    '# TURNSTILE_EXPECTED_HOSTNAME=',
    '# TURNSTILE_PROTECT_PAYMENT=true',
  ]) {
    assert.ok(envExample.includes(key), `${key} documented in .env.example`);
  }
  const nginxExample = readFileSync(new URL('docs/nginx-sdabnovel.conf.example', ROOT), 'utf8');
  assert.match(
    nginxExample,
    /# include \/etc\/nginx\/snippets\/sdabnovel-cloudflare-realip\.conf;/
  );
  const runbook = readFileSync(new URL('docs/PRODUCTION_DEPLOY.md', ROOT), 'utf8');
  assert.match(runbook, /scripts\/cloudflare-ips\.mjs/);
  assert.match(runbook, /http\.request\.uri\.path eq "\/api\/payment\/khqrpay\/webhook"/);
  assert.match(runbook, /TURNSTILE_SECRET_KEY/);
  assert.match(runbook, /Full \(strict\)/);
  assert.match(runbook, /Authenticated Origin Pulls/);
  assert.match(runbook, /starts_with\(http\.request\.uri\.path, "\/api\/"\)/);
});

test('app integration: temp database lifecycle stays clean', async t => {
  const temp = mkdtempSync(join(tmpdir(), 'sdab-sec-'));
  const app = await listen({
    dbPath: join(temp, 'security.sqlite'),
    cmsOptions: { url: '', token: '' },
    paymentOptions: { secretKey: '', webhookSecret: '' },
    turnstileOptions: { siteKey: '', secretKey: '', fetch: makeSiteverify().fetch, silent: true },
  });
  t.after(async () => {
    if (app.server.listening) await app.close();
    rmSync(temp, { recursive: true, force: true });
  });
  const result = await client(app.origin).call('/api/session');
  assert.equal(result.status, 200);
  assert.equal(result.data.turnstile.enabled, false);
});
