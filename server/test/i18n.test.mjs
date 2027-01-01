// Localization (EN/KM) contract, coverage, rendering-safety, server delivery,
// and PWA precache tests. Owned by @qa.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, mkdtempSync, rmSync, readdirSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { createApp } from '../index.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const I18N_DIR = resolve(ROOT, 'i18n');
const EN_PATH = resolve(I18N_DIR, 'locales', 'en.json');
const KM_PATH = resolve(I18N_DIR, 'locales', 'km.json');
const KHMER_RE = /[\u1780-\u17FF]/;
const LATIN_RE = /[A-Za-z]/;
const FONT_WOFF2 = 'assets/fonts/noto-sans-khmer-khmer-variable.woff2';

const readJSON = rel => JSON.parse(readFileSync(resolve(ROOT, rel), 'utf8'));
const readText = rel => readFileSync(resolve(ROOT, rel), 'utf8');

function flattenDictionary(obj, prefix = '', out = new Map()) {
  assert.ok(obj && typeof obj === 'object' && !Array.isArray(obj), 'dictionary must be a JSON object');
  for (const [key, value] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) flattenDictionary(value, full, out);
    else out.set(full, value);
  }
  return out;
}

function readDictionary(rel) {
  const raw = readJSON(rel);
  return { raw, flat: flattenDictionary(raw) };
}

function placeholdersOf(value) {
  const found = [];
  if (typeof value !== 'string') return found;
  for (const match of value.matchAll(/\{([A-Za-z_][A-Za-z0-9_]*)\}/g)) found.push(match[1]);
  return [...new Set(found)].sort();
}

// Values that may legitimately be identical in both languages: brand names,
// provider/token labels, prices, and symbol-only strings.
const IDENTICAL_ALLOW = [
  /^\$?\d[\d.,\s]*(?:\s*USD)?$/i,
  /^[\s\d.,:;%×+\-–—/()$&·•…]+$/,
  /^(SdabNovel|KHQRPay|KHQR|ABA(?:\s*\/\s*KHQR)?|PayWay|ABA KHQR \/ PayWay|USD|Email|Aa|OK|App Store|Google Play|v\d+)$/i,
  /^(?:SdabNovel|KHQRPay|KHQR|ABA|USD|Email|Aa|OK|\$[\d.]+|\d[\d.,]*|[×+\-–—/()·•…:;%.\s])+$/i
];

function isNeutralValue(value, key = '') {
  const s = String(value).trim();
  if (!LATIN_RE.test(s) && !KHMER_RE.test(s)) return true; // symbols/numbers/placeholders only
  if (IDENTICAL_ALLOW.some(re => re.test(s))) return true;
  // Single technical tokens such as "KHQRPay" or "USD" are neutral; multi-word
  // English sentences are not.
  if (/^[A-Z0-9$×._\-]{1,12}$/.test(s) && !/[a-z]{3,}/.test(s)) return true;
  return false;
}

// Missing-Khmer-translation detector. Returns a list of offending keys.
// Exported as a plain function so a unit test proves it actually fails on
// missing translations (no silent pass).
export function findKhmerCoverageGaps(enFlat, kmFlat) {
  const gaps = [];
  for (const [key, enVal] of enFlat) {
    if (typeof enVal !== 'string') continue;
    const kmVal = kmFlat.get(key);
    if (kmVal === undefined) { gaps.push({ key, reason: 'missing in km' }); continue; }
    if (typeof kmVal !== 'string' || !kmVal.trim()) { gaps.push({ key, reason: 'empty km value' }); continue; }
    if (isNeutralValue(enVal, key)) continue;
    if (!KHMER_RE.test(kmVal)) { gaps.push({ key, reason: 'km value contains no Khmer script', en: enVal, km: kmVal }); continue; }
    if (kmVal.trim() === enVal.trim() && !isNeutralValue(enVal, key)) gaps.push({ key, reason: 'km equals en', en: enVal });
  }
  return gaps;
}

test('dictionary parity: en.json and km.json share identical key sets, non-empty values, and placeholders', () => {
  assert.equal(existsSync(EN_PATH), true, 'i18n/locales/en.json must exist');
  assert.equal(existsSync(KM_PATH), true, 'i18n/locales/km.json must exist');
  const en = readDictionary('i18n/locales/en.json');
  const km = readDictionary('i18n/locales/km.json');
  assert.ok(en.flat.size >= 60, `en.json must contain the full UI inventory (found ${en.flat.size} keys)`);

  const enKeys = [...en.flat.keys()].sort();
  const kmKeys = [...km.flat.keys()].sort();
  const missingInKm = enKeys.filter(k => !km.flat.has(k));
  const extraInKm = kmKeys.filter(k => !en.flat.has(k));
  assert.deepEqual(missingInKm, [], `keys missing from km.json: ${missingInKm.join(', ')}`);
  assert.deepEqual(extraInKm, [], `keys in km.json not in en.json: ${extraInKm.join(', ')}`);

  const badValues = [];
  const placeholderDrift = [];
  for (const key of enKeys) {
    const enVal = en.flat.get(key);
    const kmVal = km.flat.get(key);
    if (typeof enVal !== 'string' || !enVal.trim()) badValues.push(`en:${key}`);
    if (typeof kmVal !== 'string' || !kmVal.trim()) badValues.push(`km:${key}`);
    if (typeof enVal !== 'string' || typeof kmVal !== 'string') continue;
    for (const [lang, val] of [['en', enVal], ['km', kmVal]]) {
      assert.equal(/^(undefined|null|\[object Object\])$/.test(val.trim()), false, `${lang}:${key} has placeholder value ${val}`);
    }
    assert.deepEqual(placeholdersOf(kmVal), placeholdersOf(enVal), `placeholder mismatch for ${key}: en=${placeholdersOf(enVal)} km=${placeholdersOf(kmVal)}`);
  }
  assert.deepEqual(badValues, [], `empty or non-string dictionary values: ${badValues.join(', ')}`);
});

test('dictionary coverage: missing Khmer translations are detected and real dictionaries have none', () => {
  const en = readDictionary('i18n/locales/en.json').flat;
  const km = readDictionary('i18n/locales/km.json').flat;

  // Self-check: the detector must FAIL on missing/empty/untranslated Khmer values.
  const fakeEn = new Map([
    ['nav.home', 'Home'],
    ['nav.library', 'Library'],
    ['nav.settings', 'Settings'],
    ['common.brand', 'SdabNovel'],
    ['price.amount', '$2.00']
  ]);
  const fakeKm = new Map([
    ['nav.home', 'Home'],          // copied English, no Khmer script
    ['nav.library', ''],           // empty translation
    // nav.settings missing entirely
    ['common.brand', 'SdabNovel'], // neutral brand token: allowed
    ['price.amount', '$2.00']      // price: allowed
  ]);
  const fakeGaps = findKhmerCoverageGaps(fakeEn, fakeKm).map(g => g.key).sort();
  assert.deepEqual(fakeGaps, ['nav.home', 'nav.library', 'nav.settings'], 'coverage detector must flag copied, empty, and missing Khmer translations');

  const gaps = findKhmerCoverageGaps(en, km);
  assert.deepEqual(gaps, [], `Khmer translation coverage gaps:\n${gaps.map(g => `${g.key} (${g.reason})`).join('\n')}`);
});

test('dictionary safety: no secrets, raw HTML, or developer placeholders in translations', () => {
  const en = readDictionary('i18n/locales/en.json').flat;
  const km = readDictionary('i18n/locales/km.json').flat;
  const patterns = [
    [/sk_(?:live|test)_/i, 'Stripe-style secret key'],
    [/\bkp_(?:live|test)_/i, 'KHQRPay API key'],
    [/\bwhsec_/i, 'webhook secret'],
    [/\bsdab_sub_/i, 'internal payment id'],
    [/PAYWAY_[A-Z_]+/, 'provider env variable'],
    [/KHQRPAY_[A-Z_]+/, 'provider env variable'],
    [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'private key'],
    [/\bBearer\s+[A-Za-z0-9._-]{12,}/, 'bearer token'],
    [/\b[A-Fa-f0-9]{40,}\b/, 'long hex secret'],
    [/<script\b/i, 'raw script tag'],
    [/<img\b/i, 'raw img tag'],
    [/\son[a-z]+\s*=\s*["']/i, 'inline event handler'],
    [/javascript:/i, 'javascript: URL'],
    [/\b(?:TODO|FIXME|TBD)\b/, 'developer placeholder'],
    [/lorem ipsum/i, 'lorem ipsum placeholder']
  ];
  const findings = [];
  for (const [lang, dict] of [['en', en], ['km', km]]) {
    for (const [key, value] of dict) {
      if (typeof value !== 'string') continue;
      for (const [re, label] of patterns) {
        if (re.test(value)) findings.push(`${lang}:${key} (${label})`);
      }
    }
  }
  assert.deepEqual(findings, [], `translation safety findings:\n${findings.join('\n')}`);
});

test('dictionary quality: Khmer values are idiomatic Khmer, not copied or half-translated English', () => {
  const en = readDictionary('i18n/locales/en.json').flat;
  const km = readDictionary('i18n/locales/km.json').flat;
  const ENGLISH_FUNCTION_WORDS = /\b(?:the|and|with|your|from|this|that|will|have|been|must|after|before|only|when|where|which|their|there|please|account|pass|book|books|days|day|payment|renew|sign|settings|library|reader)\b/i;
  const keyShape = /^[a-z][A-Za-z0-9]*(?:\.[A-Za-z0-9]+)+$/;
  const badKeys = [];
  const halfTranslated = [];
  const khmerKeys = [];
  for (const [key, enVal] of en) {
    if (!keyShape.test(key)) badKeys.push(key);
    const kmVal = km.get(key);
    if (typeof kmVal !== 'string' || typeof enVal !== 'string') continue;
    if (isNeutralValue(enVal, key)) continue;
    khmerKeys.push(key);
    if (ENGLISH_FUNCTION_WORDS.test(kmVal)) halfTranslated.push(`${key}: ${kmVal}`);
  }
  assert.deepEqual(badKeys, [], `dictionary keys must be dotted semantic names: ${badKeys.join(', ')}`);
  assert.deepEqual(halfTranslated, [], `Khmer values must not contain untranslated English phrases:\n${halfTranslated.join('\n')}`);
  assert.ok(khmerKeys.length >= 40, `expected a substantial translatable inventory (found ${khmerKeys.length})`);
});

test('plural keys used by app.js define .one/.other pairs in both dictionaries', () => {
  const en = readDictionary('i18n/locales/en.json').flat;
  const km = readDictionary('i18n/locales/km.json').flat;
  const src = readText('app.js');
  const used = new Set();
  for (const re of [/\bTN\(\s*["']([^"']+)["']/g, /\bpluralText?\(\s*["']([^"']+)["']/g]) {
    for (const m of src.matchAll(re)) used.add(m[1]);
  }
  assert.ok(used.size >= 5, `expected app.js to use plural helpers (found ${used.size})`);
  const missing = [];
  for (const key of used) {
    for (const lang of ['en', 'km']) {
      const dict = lang === 'en' ? en : km;
      for (const form of ['.one', '.other']) {
        if (!dict.has(key + form)) missing.push(`${lang}:${key}${form}`);
      }
      // A flat key with the same name shadows the plural suffix lookup in
      // i18n/index.mjs (plural() checks ${key}.other/.one then falls back to key),
      // so callers passing singular/plural fallbacks must not hit a flat key.
      if (dict.has(key)) missing.push(`${lang}:${key} (flat key shadows plural forms)`);
    }
  }
  assert.deepEqual(missing, [], `plural keys missing .one/.other forms:\n${missing.join('\n')}`);
});

/* ---------------- i18n module behaviour ---------------- */

function makeBrowserShims({ saved = null } = {}) {
  const store = new Map();
  if (saved !== null) store.set('sdabnovel-lang', saved);
  const localStorage = {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: k => { store.delete(k); },
    clear: () => store.clear()
  };
  const events = [];
  const documentElement = {
    lang: '',
    className: '',
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    setAttribute(k, v) { this[k] = String(v); },
    getAttribute(k) { return this[k] ?? null; },
    dispatchEvent(ev) { events.push(ev); return true; }
  };
  const document = {
    documentElement,
    body: documentElement,
    title: '',
    querySelectorAll: () => [],
    querySelector: () => null,
    getElementById: () => null,
    createElement: () => ({ setAttribute() {}, append() {}, style: {}, classList: { add() {}, remove() {} } }),
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent(ev) { events.push(ev); return true; }
  };
  const window = {
    document,
    localStorage,
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent: ev => { events.push(ev); return true; },
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    location: { href: 'http://localhost/', origin: 'http://localhost', pathname: '/' },
    navigator: { language: 'en-US', languages: ['en-US'] }
  };
  return { store, events, documentElement, document, window, localStorage };
}

async function loadI18nFresh(options = {}) {
  const shims = makeBrowserShims(options);
  const prev = {
    window: globalThis.window, document: globalThis.document, localStorage: globalThis.localStorage
  };
  globalThis.window = shims.window;
  globalThis.document = shims.document;
  globalThis.localStorage = shims.localStorage;
  const url = pathToFileURL(resolve(I18N_DIR, 'index.mjs')).href + `?fresh=${Math.random()}`;
  const mod = await import(url);
  if (typeof mod.initI18n === 'function') await mod.initI18n();
  return { mod, shims, restore: () => { for (const [k, v] of Object.entries(prev)) { if (v === undefined) delete globalThis[k]; else globalThis[k] = v; } } };
}

test('i18n module: default Khmer for new users, saved preference respected, invalid pref ignored', async () => {
  assert.equal(existsSync(resolve(I18N_DIR, 'index.mjs')), true, 'i18n/index.mjs must exist');
  const fresh = await loadI18nFresh();
  try {
    assert.equal(fresh.mod.getLanguage(), 'km', 'new visitors without a saved preference default to Khmer');
    assert.equal(fresh.shims.documentElement.lang, 'km', 'documentElement.lang must reflect Khmer');
    assert.match(fresh.mod.t('nav.home'), KHMER_RE, 't(nav.home) returns Khmer by default');
  } finally { fresh.restore(); }

  const savedEn = await loadI18nFresh({ saved: 'en' });
  try {
    assert.equal(savedEn.mod.getLanguage(), 'en', 'explicit saved en preference must be respected');
    assert.equal(savedEn.shims.documentElement.lang, 'en');
    assert.equal(savedEn.mod.t('nav.home'), 'Home');
  } finally { savedEn.restore(); }

  const savedBad = await loadI18nFresh({ saved: 'fr' });
  try {
    assert.equal(savedBad.mod.getLanguage(), 'km', 'unsupported saved language value falls back to Khmer default');
    assert.equal(savedBad.shims.documentElement.lang, 'km');
  } finally { savedBad.restore(); }
});

test('i18n module: setLanguage updates lang, storage, event, and translates live', async () => {
  const { mod, shims, restore } = await loadI18nFresh();
  try {
    let fired = 0;
    if (typeof mod.onLanguageChange === 'function') mod.onLanguageChange(() => { fired++; });
    const enHome = mod.t('nav.home');
    mod.setLanguage('en');
    assert.equal(mod.getLanguage(), 'en');
    assert.equal(shims.store.get('sdabnovel-lang'), 'en', 'setLanguage persists sdabnovel-lang');
    assert.equal(shims.documentElement.lang, 'en');
    assert.equal(mod.t('nav.home'), 'Home');
    assert.notEqual(mod.t('nav.home'), enHome);
    mod.setLanguage('km');
    assert.equal(mod.getLanguage(), 'km');
    assert.equal(shims.store.get('sdabnovel-lang'), 'km');
    assert.equal(shims.documentElement.lang, 'km');
    assert.ok(fired >= 1, 'language change listeners are notified');
  } finally { restore(); }
});

test('i18n module: interpolation is XSS-safe and missing keys fall back safely', async () => {
  const { mod, restore } = await loadI18nFresh({ saved: 'en' });
  try {
    assert.equal(typeof mod.t, 'function');
    const en = readDictionary('i18n/locales/en.json').flat;
    const withParam = [...en.entries()].find(([, v]) => typeof v === 'string' && /\{[A-Za-z_][A-Za-z0-9_]*\}/.test(v));
    assert.ok(withParam, 'en.json must contain at least one parameterized string to verify interpolation');
    const [paramKey, paramTemplate] = withParam;
    const names = placeholdersOf(paramTemplate);
    const payload = '<img src=x onerror="window.__xss=1">';
    const params = Object.fromEntries(names.map(n => [n, payload]));
    for (const lang of ['en', 'km']) {
      mod.setLanguage(lang);
      const out = mod.t(paramKey, params);
      assert.equal(typeof out, 'string');
      assert.equal(/<img\b/i.test(out), false, `t(${paramKey}) must not emit raw HTML tags from params (${lang})`);
      assert.ok(out.includes('&lt;img'), `t(${paramKey}) should HTML-escape param values by default (${lang})`);
      assert.equal(out.includes('<script'), false);
      // tText is the explicit textContent-safe raw variant and must not execute anything either.
      if (typeof mod.tText === 'function') {
        const raw = mod.tText(paramKey, params);
        assert.equal(typeof raw, 'string');
        assert.ok(raw.includes(payload), 'tText returns the plain param text for textContent');
      }
    }
    // Unknown key: safe non-throwing fallback, never "undefined"/"[object Object]".
    if (typeof mod.resetMissingKeys === 'function') mod.resetMissingKeys();
    const missing = mod.t('definitely.missing.translation.key');
    assert.equal(typeof missing, 'string');
    assert.equal(/undefined|\[object Object\]/.test(missing), false);
    assert.equal(missing, 'definitely.missing.translation.key', 'missing key falls back to the key string');
    if (typeof mod.getMissingKeys === 'function') {
      const tracked = mod.getMissingKeys();
      const list = Array.isArray(tracked) ? tracked : Object.keys(tracked || {});
      assert.ok(list.includes('definitely.missing.translation.key'), 'missing lookups are reported for coverage');
    }
    const fallback = mod.t('definitely.missing.translation.key', null, { fallback: 'Safe fallback' });
    assert.equal(fallback, 'Safe fallback');
  } finally { restore(); }
});

test('i18n module: locale-aware dates/currency while USD amounts stay unchanged', async () => {
  const { mod, restore } = await loadI18nFresh({ saved: 'en' });
  try {
    const stamp = Date.UTC(2027, 0, 15, 12, 0, 0);
    mod.setLanguage('en');
    const enDate = mod.formatDate(stamp);
    const enDateTime = mod.formatDateTime(stamp);
    mod.setLanguage('km');
    const kmDate = mod.formatDate(stamp);
    const kmDateTime = mod.formatDateTime(stamp);
    for (const value of [enDate, enDateTime, kmDate, kmDateTime]) {
      assert.equal(typeof value, 'string');
      assert.ok(value.length > 0);
      assert.equal(/Invalid/i.test(value), false, `invalid formatted date: ${value}`);
      assert.ok(value.includes('2027'), `date keeps the year: ${value}`);
    }
    assert.notEqual(enDate, kmDate, 'formatDate must use locale-aware date formatting');
    assert.notEqual(enDateTime, kmDateTime, 'formatDateTime must use locale-aware date formatting');
    assert.match(kmDate, KHMER_RE, 'Khmer date should use Khmer locale formatting');
    assert.match(enDate, /Jan/, 'English date uses English month names');

    // USD amounts unchanged across languages: $2.00 (2 dollars / 200 cents) stays $2.00.
    mod.setLanguage('en');
    const enUsd = mod.formatCurrency(2, { currency: 'USD' });
    const enCents = mod.formatCurrency(200, { currency: 'USD', cents: true });
    mod.setLanguage('km');
    const kmUsd = mod.formatCurrency(2, { currency: 'USD' });
    const kmCents = mod.formatCurrency(200, { currency: 'USD', cents: true });
    for (const [label, amount] of [['en dollars', enUsd], ['en cents', enCents], ['km dollars', kmUsd], ['km cents', kmCents]]) {
      const normalized = String(amount).replace(/\u00a0/g, ' ');
      assert.match(normalized, /\$\s?2\.00/, `USD amount must stay $2.00 (${label}: ${amount})`);
      assert.equal(/៛|KHR|Riel/i.test(normalized), false, `USD amount must not be converted to Riel (${label})`);
    }
    assert.equal(String(enUsd).replace(/\s/g, ''), String(kmUsd).replace(/\s/g, ''), 'USD amount formatting stays numerically identical across EN/KM');
  } finally { restore(); }
});

test('i18n module: pluralization helper behaves for singular/plural in both languages', async () => {
  const { mod, restore } = await loadI18nFresh({ saved: 'en' });
  try {
    assert.equal(typeof mod.plural, 'function', 'pluralization helper must be exported');
    const en = readDictionary('i18n/locales/en.json').flat;
    const oneKey = [...en.keys()].find(k => k.endsWith('.one') && en.has(k.replace(/\.one$/, '.other')));
    assert.ok(oneKey, 'en.json must define at least one .one/.other plural pair');
    const base = oneKey.replace(/\.one$/, '');
    for (const lang of ['en', 'km']) {
      mod.setLanguage(lang);
      mod.resetMissingKeys?.();
      const one = mod.plural(base, 1);
      const many = mod.plural(base, 5);
      assert.equal(typeof one, 'string');
      assert.equal(typeof many, 'string');
      assert.ok(one.length > 0 && many.length > 0);
      assert.equal(/undefined|\{count\}|\{n\}/.test(one + many), false, `plural output must resolve count placeholder (${lang}: ${one} / ${many})`);
      assert.ok(one.includes('1'), `singular plural result includes count 1 (${lang}: ${one})`);
      assert.ok(many.includes('5'), `plural result includes count 5 (${lang}: ${many})`);
      if (lang === 'km') assert.match(one + many, KHMER_RE);
    }
  } finally { restore(); }
});

/* ---------------- server delivery & API ---------------- */

async function listen(options = { dbPath: ':memory:' }) {
  const server = createApp(options);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  return { server, origin, close: () => new Promise((resolve, reject) => server.close(e => e ? reject(e) : resolve())) };
}

function jsonClient(origin) {
  let cookie = '';
  return {
    async call(path, { method = 'GET', data, headers = {}, omitOrigin = false } = {}) {
      const res = await fetch(origin + path, {
        method,
        headers: {
          ...(cookie ? { Cookie: cookie } : {}),
          ...(method !== 'GET' && !omitOrigin ? { Origin: origin } : {}),
          ...(data ? { 'Content-Type': 'application/json' } : {}),
          ...headers
        },
        body: data ? JSON.stringify(data) : undefined
      });
      if (res.headers.has('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0];
      const type = res.headers.get('content-type') || '';
      return { status: res.status, headers: res.headers, data: type.includes('application/json') ? await res.json() : Buffer.from(await res.arrayBuffer()) };
    }
  };
}

test('server serves i18n module, locale JSON, and Khmer webfonts with correct MIME types and no traversal', async t => {
  const app = await listen();
  t.after(() => app.close());
  const c = jsonClient(app.origin);
  const js = await c.call('/i18n/index.mjs');
  assert.equal(js.status, 200, '/i18n/index.mjs served');
  assert.match(js.headers.get('content-type') || '', /javascript/);
  for (const lang of ['en', 'km']) {
    const res = await c.call(`/i18n/locales/${lang}.json`);
    assert.equal(res.status, 200, `locales/${lang}.json served`);
    assert.match(res.headers.get('content-type') || '', /application\/json/);
    const parsed = typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
    assert.ok(parsed && typeof parsed === 'object');
  }
  const font = await c.call('/' + FONT_WOFF2);
  assert.equal(font.status, 200, 'Khmer webfont served');
  assert.match(font.headers.get('content-type') || '', /font\/woff2/);
  assert.ok(font.data.length > 1000, 'webfont payload present');
  assert.equal((await c.call('/assets/fonts/OFL.txt')).status, 200, 'font license served');
  for (const asset of ['/i18n/prepaint.js', '/i18n/boot.mjs', '/i18n/page.mjs']) {
    const res = await c.call(asset);
    assert.equal(res.status, 200, `${asset} served`);
    assert.match(res.headers.get('content-type') || '', /javascript/, `${asset} served as JavaScript`);
  }
  // Traversal and unapproved files stay blocked.
  for (const blocked of ['/i18n/../server/index.mjs', '/i18n/locales/../../.env', '/assets/fonts/..%2f..%2fserver%2findex.mjs', '/assets/fonts/..%2f..%2f.env', '/.env', '/server/index.mjs', '/package.json']) {
    assert.equal((await c.call(blocked)).status, 404, `${blocked} must be blocked`);
  }
});

test('server accepts sdabnovel-lang state sync for signed-in accounts and rejects invalid values', async t => {
  const tmp = mkdtempSync(join(tmpdir(), 'sdab-i18n-'));
  const app = await listen({ dbPath: join(tmp, 'i18n.sqlite') });
  t.after(async () => { await app.close(); rmSync(tmp, { recursive: true, force: true }); });
  const c = jsonClient(app.origin);
  const email = 'lang-sync@example.test';
  assert.equal((await c.call('/api/state', { method: 'PATCH', data: { changes: { 'sdabnovel-lang': 'km' } } })).status, 401, 'guest language sync is local-only');
  assert.equal((await c.call('/api/auth/register', { method: 'POST', data: { email, password: 'language-sync-pass-12345' } })).status, 201);
  assert.equal((await c.call('/api/state', { method: 'PATCH', data: { changes: { 'sdabnovel-lang': 'km' } } })).status, 200, 'km accepted');
  assert.equal((await c.call('/api/session')).data.state['sdabnovel-lang'], 'km');
  assert.equal((await c.call('/api/state', { method: 'PATCH', data: { changes: { 'sdabnovel-lang': 'en' } } })).status, 200, 'en accepted');
  assert.equal((await c.call('/api/session')).data.state['sdabnovel-lang'], 'en');
  for (const invalid of ['fr', 'EN', 'khmer', '<script>', '']) {
    assert.equal((await c.call('/api/state', { method: 'PATCH', data: { changes: { 'sdabnovel-lang': invalid } } })).status, 400, `invalid language ${JSON.stringify(invalid)} rejected`);
  }
  assert.equal((await c.call('/api/session')).data.state['sdabnovel-lang'], 'en', 'rejected updates do not overwrite stored preference');
});

/* ---------------- static wiring / PWA ---------------- */

test('static markup data-i18n keys resolve in both dictionaries', () => {
  const en = readDictionary('i18n/locales/en.json').flat;
  const km = readDictionary('i18n/locales/km.json').flat;
  const html = readText('index.html');
  const keys = new Set();
  for (const m of html.matchAll(/data-i18n="([^"]+)"/g)) keys.add(m[1].trim());
  for (const m of html.matchAll(/data-i18n-attr="([^"]+)"/g)) {
    for (const part of m[1].split(';')) {
      const idx = part.indexOf(':');
      if (idx > 0) keys.add(part.slice(idx + 1).trim());
    }
  }
  const missingEn = [], missingKm = [];
  for (const key of keys) {
    if (!key) continue;
    if (!en.has(key)) missingEn.push(key);
    if (!km.has(key)) missingKm.push(key);
  }
  assert.ok(keys.size >= 30, `index.html should translate its static chrome via data-i18n keys (found ${keys.size})`);
  assert.deepEqual(missingEn, [], `index.html keys missing from en.json: ${missingEn.join(', ')}`);
  assert.deepEqual(missingKm, [], `index.html keys missing from km.json: ${missingKm.join(', ')}`);
});

test('index.html wires the Language control above Appearance, preloads Khmer font, and keeps CSP hashes valid', () => {
  const html = readText('index.html');
  const langSegIndex = html.indexOf('id="langSeg"');
  assert.ok(langSegIndex > 0, 'index.html must contain Settings Language control container id="langSeg"');
  assert.match(html, /data-lang="en"/, 'English language button present');
  assert.match(html, /data-lang="km"/, 'Khmer language button present');
  const appearanceIndex = Math.min(
    ...['id="themeSeg"', '>Appearance<'].map(needle => { const i = html.indexOf(needle); return i < 0 ? Infinity : i; })
  );
  assert.ok(appearanceIndex < Infinity, 'Appearance control/section present');
  assert.ok(langSegIndex < appearanceIndex, 'Settings Language control must sit above Appearance in the DOM');
  assert.match(html, new RegExp(`rel="preload"[^>]*${FONT_WOFF2.replace(/\./g, '\\.')}[^>]*as="font"|${FONT_WOFF2.replace(/\./g, '\\.')}[^>]*rel="preload"`), 'Khmer webfont preload present');

  // Every inline <script> in index.html must have its sha256 listed in the CSP.
  const serverSrc = readText('server/index.mjs');
  const cspMatch = /Content-Security-Policy[^\n]*script-src([^;"]+)/i.exec(serverSrc) || /const csp="([^"]+)"/.exec(serverSrc);
  assert.ok(cspMatch, 'server CSP string found');
  const cspLine = serverSrc.split('\n').find(line => line.includes("script-src") && line.includes("default-src"));
  assert.ok(cspLine, 'CSP declaration line found');
  const hashes = new Set([...cspLine.matchAll(/'(sha256-[A-Za-z0-9+/=]+)'/g)].map(m => m[1]));
  const inlineScripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter(m => !/\bsrc\s*=/.test(m[1]) && m[2].trim());
  for (const [, , body] of inlineScripts) {
    const hash = 'sha256-' + createHash('sha256').update(body).digest('base64');
    assert.ok(hashes.has(hash), `inline script in index.html missing CSP hash ${hash}`);
  }
});

test('service worker precaches i18n + Khmer font assets, keeps /api/ uncached, and version matches app', () => {
  const sw = readText('sw.js');
  const appJs = readText('app.js');
  for (const asset of ['i18n/index.mjs', 'i18n/locales/en.json', 'i18n/locales/km.json', FONT_WOFF2]) {
    assert.ok(sw.includes(asset), `sw.js must precache ${asset}`);
  }
  assert.ok(['terms', 'privacy', 'refund', 'support'].every(page => sw.includes(page + '.html')), 'sw.js precaches legal pages for offline');
  assert.match(sw, /url\.pathname\.startsWith\("\/api\/"\)/, 'sw.js bypasses /api/ requests (never cached)');
  assert.equal(/cache\.put\([^)]*\/api\//.test(sw), false, 'sw.js must not cache /api/ responses');
  const cacheVersion = /const CACHE\s*=\s*["']sdabnovel-(v\d+)["']/.exec(sw);
  const appVersion = /const APP_VERSION\s*=\s*["'](v\d+)["']/.exec(appJs);
  assert.ok(cacheVersion, 'sw.js declares CACHE version');
  assert.ok(appVersion, 'app.js declares APP_VERSION');
  assert.equal(cacheVersion[1], appVersion[1], 'sw.js cache version matches app.js APP_VERSION');
  assert.notEqual(cacheVersion[1], 'v310', 'service worker cache version must be bumped past sdabnovel-v310');
});

test('legal pages and success page are CSP-safe, bilingual through shared dictionaries, and free of inline handlers', () => {
  const en = readDictionary('i18n/locales/en.json').flat;
  const km = readDictionary('i18n/locales/km.json').flat;
  const extractDataI18nKeys = html => {
    const keys = [];
    for (const m of html.matchAll(/data-i18n="([^"]+)"/g)) keys.push(m[1].trim());
    for (const m of html.matchAll(/data-i18n-attr="([^"]+)"/g)) {
      for (const part of m[1].split(';')) {
        const idx = part.indexOf(':');
        if (idx > 0) keys.push(part.slice(idx + 1).trim());
      }
    }
    return keys.filter(Boolean);
  };
  for (const page of ['terms.html', 'privacy.html', 'refund.html', 'support.html']) {
    const html = readText(page);
    assert.equal(/<script\b(?![^>]*\bsrc=)/i.test(html), false, `${page} has no inline script body`);
    assert.equal(/<script\b[^>]*\bsrc="(?!\/)/i.test(html), false, `${page} scripts must be external same-origin`);
    assert.equal(/<[a-z][^>]*\son[a-z]+\s*=/i.test(html), false, `${page} has no inline event handler attributes`);
    assert.equal(/javascript:/i.test(html), false, `${page} has no javascript: URLs`);
    assert.equal(/\bcoin/i.test(html), false, `${page} must not mention coins`);
    assert.match(html, /<script\b[^>]*\bsrc="\/[^"]+"/i, `${page} loads an external same-origin script for language behavior`);
    assert.match(html, /data-(?:lang-toggle|set-lang|lang)=/, `${page} provides a language switch control`);
    const staticKeys = extractDataI18nKeys(html);
    if (staticKeys.length) {
      for (const key of staticKeys) {
        assert.ok(en.has(key), `${page} data-i18n key ${key} must exist in en.json`);
        assert.ok(km.has(key), `${page} data-i18n key ${key} must exist in km.json`);
      }
    } else {
      // Dual-language static fallback is allowed only if it actually carries Khmer copy.
      assert.match(html, KHMER_RE, `${page} must carry Khmer copy via data-i18n keys or bilingual static markup`);
    }
  }
  const successJs = readText('success.js');
  assert.match(successJs, /(?:\/i18n\/(?:index|page)\.mjs)/, 'success.js must reuse the shared i18n module instead of embedding a dictionary');
  assert.equal(/['"]success\.[A-Za-z0-9_.]+['"]\s*:\s*['"`]/.test(successJs), false, 'success.js must not embed a duplicate success.* dictionary');
  const successKeys = [...en.keys()].filter(k => k.startsWith('success.'));
  assert.ok(successKeys.length >= 50, `en.json covers success.* keys (found ${successKeys.length})`);
  for (const key of ['success.paid.title', 'success.waiting.title', 'success.expired.title', 'success.notFound.title', 'success.signedOut.title', 'success.invalid.title']) {
    assert.ok(en.has(key), `en.json must cover ${key}`);
    assert.ok(km.has(key), `km.json must cover ${key}`);
    assert.match(km.get(key), KHMER_RE, `km.json must translate ${key}`);
  }
  const successHtml = readText('success.html');
  assert.equal(/<script\b(?![^>]*\bsrc=)/i.test(successHtml), false, 'success.html has no inline script');
  assert.equal(/<[a-z][^>]*\son[a-z]+\s*=/i.test(successHtml), false, 'success.html has no inline event handlers');
  assert.match(successHtml, /<script\b[^>]*\bsrc="\/[^"]+"/i, 'success.html loads an external same-origin script');
  assert.ok(successHtml.includes('id="sxTitle"'), 'success.html keeps the #sxTitle surface');
});

test('manifest stays valid JSON and declares its language fields', () => {
  const manifest = JSON.parse(readText('manifest.webmanifest'));
  assert.equal(typeof manifest.name, 'string');
  assert.equal(typeof manifest.short_name, 'string');
  if (manifest.lang !== undefined) assert.ok(['en', 'km'].includes(manifest.lang), `manifest lang must be en or km (got ${manifest.lang})`);
  if (manifest.dir !== undefined) assert.ok(['ltr', 'auto'].includes(manifest.dir), `manifest dir must be ltr or auto (got ${manifest.dir})`);
});
