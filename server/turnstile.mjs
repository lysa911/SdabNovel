// Cloudflare Turnstile server-side verification for credential and checkout
// endpoints. Verification is enabled only when both TURNSTILE_SITE_KEY and
// TURNSTILE_SECRET_KEY are configured; otherwise the app behaves exactly as
// before. Secrets and visitor tokens are never logged or returned to clients.

const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const DEFAULT_TIMEOUT_MS = 5000;
const MAX_TOKEN_LENGTH = 4096;

function normalizeHost(value) {
  if (typeof value !== 'string') return '';
  return value.trim().toLowerCase().replace(/\.$/, '');
}

function parseHostList(value) {
  if (Array.isArray(value)) return value.map(normalizeHost).filter(Boolean);
  if (typeof value !== 'string') return [];
  return value.split(',').map(normalizeHost).filter(Boolean);
}

function envString(name) {
  return typeof process.env[name] === 'string' ? process.env[name].trim() : '';
}

/**
 * @param {object} [options]
 * @param {string} [options.siteKey]
 * @param {string} [options.secretKey]
 * @param {boolean} [options.enabled]
 * @param {string|string[]} [options.expectedHostname]
 * @param {string|string[]} [options.expectedHostnames]
 * @param {string} [options.originHostname] hostname of APP_ORIGIN, used when no explicit hostname list is set
 * @param {boolean} [options.protectPayment] defaults to TURNSTILE_PROTECT_PAYMENT !== 'false'
 * @param {string} [options.verifyUrl]
 * @param {Function} [options.fetch]
 * @param {number} [options.timeoutMs]
 * @param {boolean} [options.silent]
 */
export function createTurnstile(options = {}) {
  const siteKey = (typeof options.siteKey === 'string' ? options.siteKey : envString('TURNSTILE_SITE_KEY')).trim();
  const secretKey = (typeof options.secretKey === 'string' ? options.secretKey : envString('TURNSTILE_SECRET_KEY')).trim();
  const configured = !!(siteKey && secretKey);
  if (!configured && (siteKey || secretKey) && options.silent !== true) {
    console.error('[turnstile] TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY must both be set; verification stays disabled');
  }
  const enabled = options.enabled === false ? false : configured;
  const explicitHosts = parseHostList(
    options.expectedHostnames ?? options.expectedHostname ?? envString('TURNSTILE_EXPECTED_HOSTNAME')
  );
  const originHost = normalizeHost(options.originHostname || '');
  const expectedHostnames = explicitHosts.length ? explicitHosts : (originHost ? [originHost] : []);
  const protectEnv = envString('TURNSTILE_PROTECT_PAYMENT').toLowerCase();
  const defaultProtectPayment = !['false', '0', 'off', 'no'].includes(protectEnv);
  const protectPayment = typeof options.protectPayment === 'boolean' ? options.protectPayment : defaultProtectPayment;
  const verifyUrl = options.verifyUrl || VERIFY_URL;
  const fetchImpl = typeof options.fetch === 'function' ? options.fetch : (...args) => fetch(...args);
  const timeoutMs = Number.isFinite(options.timeoutMs) && options.timeoutMs > 0 ? options.timeoutMs : DEFAULT_TIMEOUT_MS;

  async function verify(token, { action = '', remoteIp = '' } = {}) {
    if (!enabled) return { ok: true, skipped: true };
    const response = typeof token === 'string' ? token.trim() : '';
    if (!response) return { ok: false, reason: 'missing' };
    if (response.length > MAX_TOKEN_LENGTH) return { ok: false, reason: 'failed', codes: ['invalid-input-response'] };

    const form = new URLSearchParams({ secret: secretKey, response });
    if (remoteIp) form.set('remoteip', remoteIp);
    let data = null;
    try {
      const res = await fetchImpl(verifyUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
        body: form.toString(),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res || !res.ok) return { ok: false, reason: 'unavailable' };
      data = await res.json().catch(() => null);
    } catch (error) {
      console.error('[turnstile] siteverify request failed:', error?.name || 'request failed');
      return { ok: false, reason: 'unavailable' };
    }
    if (!data || data.success !== true) {
      return {
        ok: false,
        reason: 'failed',
        codes: Array.isArray(data?.['error-codes']) ? data['error-codes'] : [],
      };
    }
    if (action && data.action !== action) {
      return { ok: false, reason: 'failed', codes: ['action-mismatch'] };
    }
    if (expectedHostnames.length) {
      const actual = normalizeHost(data.hostname);
      if (!actual || !expectedHostnames.includes(actual)) {
        return { ok: false, reason: 'failed', codes: ['hostname-mismatch'] };
      }
    }
    return { ok: true };
  }

  return {
    get enabled() { return enabled; },
    get siteKey() { return enabled ? siteKey : ''; },
    get protectPayment() { return enabled && protectPayment; },
    get expectedHostnames() { return [...expectedHostnames]; },
    publicConfig() {
      return { enabled, siteKey: enabled ? siteKey : '', protectPayment: enabled && protectPayment };
    },
    verify,
  };
}
