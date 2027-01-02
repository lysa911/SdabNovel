/**
 * SdabNovel centralized localization core (vanilla ES module).
 *
 * Works in both browsers (Chromium) and Node 24 (for unit tests / tooling).
 * Locale dictionaries are loaded once at module evaluation time so `t()`,
 * `plural()` and `format*()` stay synchronous afterwards.
 *
 * Key rules:
 *  - `t(key, params, opts)` HTML-escapes interpolated param values by default.
 *  - Use `tText(key, params, opts)` (or `{ raw: true }`) when inserting into
 *    `textContent` / attributes so values are never double-escaped.
 *  - USD amounts are never converted or localized into Riel; the exact USD
 *    amount (`$2.00`) is preserved across English and Khmer.
 */

export const LANG_STORAGE_KEY = 'sdabnovel-lang';
export const LANG_EVENT = 'sdabnovel:langchange';
export const DEFAULT_LANGUAGE = 'km';
export const SUPPORTED_LANGUAGES = Object.freeze(['en', 'km']);
export const INTL_LOCALES = Object.freeze({ en: 'en-US', km: 'km-KH' });

const LOCALE_URLS = Object.freeze({
  en: new URL('./locales/en.json', import.meta.url),
  km: new URL('./locales/km.json', import.meta.url)
});

/* ------------------------------------------------------------------ */
/* Dictionary loading (top-level await; file: for Node, fetch: browser) */
/* ------------------------------------------------------------------ */

async function loadLocaleJson(url) {
  if (url.protocol === 'file:') {
    const { readFile } = await import('node:fs/promises');
    return JSON.parse(await readFile(url, 'utf8'));
  }
  const response = await fetch(url, { cache: 'default' });
  if (!response.ok) throw new Error(`i18n: failed to load ${url.pathname} (${response.status})`);
  return response.json();
}

function flattenDictionary(source, prefix = '', out = Object.create(null)) {
  if (!source || typeof source !== 'object') return out;
  for (const [key, value] of Object.entries(source)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      flattenDictionary(value, fullKey, out);
    } else if (typeof value === 'string') {
      out[fullKey] = value;
    }
  }
  return out;
}

const [EN_RAW, KM_RAW] = await Promise.all([
  loadLocaleJson(LOCALE_URLS.en),
  loadLocaleJson(LOCALE_URLS.km)
]);

const DICTIONARIES = Object.freeze({
  en: flattenDictionary(EN_RAW),
  km: flattenDictionary(KM_RAW)
});

/* ------------------------------------------------------------------ */
/* Module state                                                        */
/* ------------------------------------------------------------------ */

let currentLanguage = DEFAULT_LANGUAGE;
let initialized = false;
let storageAdapter = null;
let controlBound = false;
const listeners = new Set();
const missingKeys = new Map();

/* ------------------------------------------------------------------ */
/* Language / storage helpers                                          */
/* ------------------------------------------------------------------ */

/** Normalize any supported tag ('en', 'en-US', 'km', 'km-KH') to 'en' | 'km'. */
export function normalizeLanguage(value) {
  if (typeof value !== 'string') return null;
  const tag = value.trim().toLowerCase().replace(/_/g, '-');
  if (!tag) return null;
  if (tag === 'en' || tag.startsWith('en-')) return 'en';
  if (tag === 'km' || tag === 'kh' || tag.startsWith('km-') || tag.startsWith('kh-')) return 'km';
  return null;
}

export function isSupportedLanguage(value) {
  return normalizeLanguage(value) !== null;
}

export function getLanguage() {
  return currentLanguage;
}

export function getLocale(lang) {
  const normalized = normalizeLanguage(lang) || currentLanguage;
  return INTL_LOCALES[normalized] || INTL_LOCALES[DEFAULT_LANGUAGE];
}

export const getIntlLocale = getLocale;

function rawLocalStorage() {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) return globalThis.localStorage;
  } catch {}
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  } catch {}
  return null;
}

function resolveStorage(storage) {
  if (storage && typeof storage === 'object') return storage;
  if (storageAdapter && typeof storageAdapter === 'object') return storageAdapter;
  return rawLocalStorage();
}

function storageGet(storage, key) {
  if (!storage) return null;
  try {
    if (typeof storage.getItem === 'function') return storage.getItem(key);
    if (typeof storage.get === 'function') return storage.get(key);
  } catch {}
  return null;
}

function storageSet(storage, key, value) {
  if (!storage) return false;
  try {
    if (typeof storage.setItem === 'function') {
      const res = storage.setItem(key, value);
      if (res && typeof res.catch === 'function') res.catch(() => {});
      return true;
    }
    if (typeof storage.set === 'function') {
      const res = storage.set(key, value);
      if (res && typeof res.catch === 'function') res.catch(() => {});
      return true;
    }
  } catch {}
  return false;
}

/**
 * Register an optional persistence adapter (e.g. app session state wrapper).
 * Adapter shape: `{ getItem(key), setItem(key, value) }` or `{ get, set }`.
 */
export function setStorageAdapter(adapter) {
  storageAdapter = adapter && typeof adapter === 'object' ? adapter : null;
  return storageAdapter;
}

export function getStorageAdapter() {
  return storageAdapter;
}

/** Only returns a supported saved preference ('en' | 'km'), otherwise null. */
export function getSavedLanguage(storage) {
  const fromExplicit = storage ? normalizeLanguage(storageGet(storage, LANG_STORAGE_KEY)) : null;
  if (fromExplicit) return fromExplicit;
  const fromAdapter = normalizeLanguage(storageGet(storageAdapter, LANG_STORAGE_KEY));
  if (fromAdapter) return fromAdapter;
  return normalizeLanguage(storageGet(rawLocalStorage(), LANG_STORAGE_KEY));
}

/** Persist a language choice to the adapter and raw localStorage. */
export function persistLanguage(lang, { storage } = {}) {
  const normalized = normalizeLanguage(lang);
  if (!normalized) return false;
  const targets = [];
  if (storage) targets.push(storage);
  if (storageAdapter) targets.push(storageAdapter);
  const raw = rawLocalStorage();
  if (raw) targets.push(raw);
  const seen = new Set();
  let wrote = false;
  for (const target of targets) {
    if (!target || seen.has(target)) continue;
    seen.add(target);
    if (storageSet(target, LANG_STORAGE_KEY, normalized)) wrote = true;
  }
  return wrote;
}

/* ------------------------------------------------------------------ */
/* HTML safety / interpolation                                         */
/* ------------------------------------------------------------------ */

const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => HTML_ESCAPES[ch]);
}

function interpolate(template, params, escape) {
  return String(template).replace(/\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (match, name) => {
    if (!params || typeof params !== 'object') return match;
    const value = params[name];
    if (value === undefined || value === null) return match;
    const text = String(value);
    return escape ? escapeHtml(text) : text;
  });
}

function recordMissing(key, language, fallbackUsed) {
  const existing = missingKeys.get(key);
  if (existing) {
    existing.count += 1;
    existing.language = language;
    existing.fallbackUsed = existing.fallbackUsed || fallbackUsed;
    return;
  }
  missingKeys.set(key, { key, language, fallbackUsed: Boolean(fallbackUsed), count: 1 });
}

function lookupRaw(key, language) {
  const dict = DICTIONARIES[language];
  if (dict && Object.prototype.hasOwnProperty.call(dict, key)) return dict[key];
  return undefined;
}

/* ------------------------------------------------------------------ */
/* Translation API                                                     */
/* ------------------------------------------------------------------ */

/**
 * Translate `key` and interpolate `{name}` params.
 * Param values are HTML-escaped by default; pass `{ raw: true }` (or use
 * `tText`) when writing into `textContent` / attributes.
 *
 * Options: `{ lang, fallback, raw, escapeHtml }`.
 */
export function t(key, params, opts = {}) {
  const options = opts && typeof opts === 'object' ? opts : {};
  const language = normalizeLanguage(options.lang) || currentLanguage;
  const escape = options.raw === true || options.escapeHtml === false || options.escape === false ? false : true;
  const keyStr = typeof key === 'string' ? key : String(key ?? '');

  let template = lookupRaw(keyStr, language);
  let fallbackUsed = false;
  if (template === undefined && language !== 'en') {
    template = lookupRaw(keyStr, 'en');
    if (template !== undefined) fallbackUsed = true;
  }

  if (template === undefined) {
    recordMissing(keyStr, language, options.fallback !== undefined);
    const fallback = options.fallback !== undefined && options.fallback !== null
      ? String(options.fallback)
      : keyStr;
    return interpolate(fallback, params, escape);
  }

  if (fallbackUsed) recordMissing(keyStr, language, true);
  return interpolate(template, params, escape);
}

/** Text-safe variant of `t`: returns raw interpolated text (no HTML escaping). */
export function tText(key, params, opts = {}) {
  return t(key, params, { ...(opts && typeof opts === 'object' ? opts : {}), raw: true, escapeHtml: false });
}

function pluralCategory(language, count) {
  try {
    return new Intl.PluralRules(getLocale(language)).select(count);
  } catch {
    return count === 1 ? 'one' : 'other';
  }
}

/**
 * Plural-aware translation. Looks up `${key}.${category}` then `${key}.other`
 * then `${key}` and injects `{count}` and `{n}` automatically.
 */
export function plural(key, count, params, opts = {}) {
  const options = opts && typeof opts === 'object' ? opts : {};
  const language = normalizeLanguage(options.lang) || currentLanguage;
  const numeric = Number(count);
  const safeCount = Number.isFinite(numeric) ? numeric : 0;
  const category = pluralCategory(language, safeCount);
  const merged = { ...(params && typeof params === 'object' ? params : {}), count: safeCount, n: safeCount };
  const base = String(key ?? '');

  const candidates = [`${base}.${category}`, `${base}.other`, `${base}.one`, base];
  for (const candidate of candidates) {
    if (lookupRaw(candidate, language) !== undefined || lookupRaw(candidate, 'en') !== undefined) {
      return t(candidate, merged, options);
    }
  }
  return t(base, merged, options);
}

/** Text-safe variant of `plural` (no HTML escaping). */
export function pluralText(key, count, params, opts = {}) {
  return plural(key, count, params, { ...(opts && typeof opts === 'object' ? opts : {}), raw: true, escapeHtml: false });
}

/* ------------------------------------------------------------------ */
/* Missing-key coverage reporting                                      */
/* ------------------------------------------------------------------ */

/** Returns the list of missing/fallback keys looked up so far (key strings). */
export function getMissingKeys() {
  return [...missingKeys.keys()].sort();
}

/** Detailed list: `{ key, language, fallbackUsed, count }`. */
export function getMissingKeyDetails() {
  return [...missingKeys.values()].map(entry => ({ ...entry })).sort((a, b) => a.key.localeCompare(b.key));
}

export function resetMissingKeys() {
  missingKeys.clear();
}

/** Dictionary coverage stats for a language (computed against the English key set). */
export function getLocaleCoverage(lang = 'km') {
  const language = normalizeLanguage(lang) || DEFAULT_LANGUAGE;
  const enKeys = Object.keys(DICTIONARIES.en);
  const dict = DICTIONARIES[language] || {};
  const missing = [];
  let translated = 0;
  for (const key of enKeys) {
    const value = dict[key];
    if (typeof value === 'string' && value.trim()) translated += 1;
    else missing.push(key);
  }
  const total = enKeys.length;
  return {
    language,
    total,
    translated,
    missing,
    percent: total ? Math.round((translated / total) * 1000) / 10 : 100
  };
}

export function getDictionary(lang = currentLanguage) {
  const language = normalizeLanguage(lang) || currentLanguage;
  return { ...(DICTIONARIES[language] || {}) };
}

export function getDictionaryKeys(lang = 'en') {
  return Object.keys(DICTIONARIES[normalizeLanguage(lang) || 'en']);
}

/* ------------------------------------------------------------------ */
/* Formatters (locale-aware, USD preserved)                            */
/* ------------------------------------------------------------------ */

function toValidDate(value) {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  if (typeof value === 'string' && value.trim()) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  return null;
}

function resolveTimeZone(opts = {}) {
  const tz = opts.timeZone;
  if (tz === undefined || tz === null) return 'UTC';
  if (tz === 'local' || tz === '') return undefined;
  return tz;
}

/** Locale-aware date formatter. Default timeZone: UTC. Returns '' for invalid input. */
export function formatDate(ms, opts = {}) {
  const options = opts && typeof opts === 'object' ? opts : {};
  const date = toValidDate(ms);
  if (!date) return '';
  const locale = getLocale(options.lang);
  const intlOptions = {
    year: options.year || 'numeric',
    month: options.month || 'short',
    day: options.day || 'numeric',
    ...(options.weekday ? { weekday: options.weekday } : {}),
    ...(options.era ? { era: options.era } : {}),
    ...(options.intlOptions && typeof options.intlOptions === 'object' ? options.intlOptions : {})
  };
  const timeZone = resolveTimeZone(options);
  if (timeZone) intlOptions.timeZone = timeZone;
  try {
    return new Intl.DateTimeFormat(locale, intlOptions).format(date);
  } catch {
    try {
      return new Intl.DateTimeFormat('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' }).format(date);
    } catch {
      return date.toISOString().slice(0, 10);
    }
  }
}

/** Locale-aware date + time formatter, e.g. `Jan 15, 2027 · 12:00 UTC`. */
export function formatDateTime(ms, opts = {}) {
  const options = opts && typeof opts === 'object' ? opts : {};
  const date = toValidDate(ms);
  if (!date) return '';
  const locale = getLocale(options.lang);
  const timeZone = resolveTimeZone(options);
  const datePart = formatDate(date, options);
  const timeOptions = {
    hour: options.hour || '2-digit',
    minute: options.minute || '2-digit',
    hourCycle: options.hourCycle || 'h23'
  };
  if (options.second) timeOptions.second = options.second;
  if (timeZone) timeOptions.timeZone = timeZone;
  let timePart = '';
  try {
    timePart = new Intl.DateTimeFormat(locale, timeOptions).format(date);
  } catch {
    timePart = `${String(date.getUTCHours()).padStart(2, '0')}:${String(date.getUTCMinutes()).padStart(2, '0')}`;
  }
  let suffix = '';
  if (timeZone === 'UTC') suffix = ' UTC';
  else if (timeZone && options.showTimeZone !== false) suffix = ` ${timeZone}`;
  return `${datePart} · ${timePart}${suffix}`;
}

/** Locale-aware number formatting (digits/grouping). */
export function formatNumber(value, opts = {}) {
  const options = opts && typeof opts === 'object' ? opts : {};
  const numeric = Number(value);
  const safe = Number.isFinite(numeric) ? numeric : 0;
  const locale = getLocale(options.lang);
  try {
    return new Intl.NumberFormat(locale, options).format(safe);
  } catch {
    return String(safe);
  }
}

/**
 * Format a USD amount without any FX conversion.
 * `formatCurrency(2)` -> `$2.00`; `formatCurrency(200, { cents: true })` -> `$2.00`.
 * Pass `{ showCode: true }` for `$2.00 USD`.
 * USD is always formatted with en-US currency conventions in every language so
 * the displayed amount is byte-identical between EN and KM.
 */
export function formatCurrency(value, opts = {}) {
  const options = opts && typeof opts === 'object' ? opts : {};
  const currency = String(options.currency || 'USD').toUpperCase();
  let amount;
  if (value && typeof value === 'object') {
    if (typeof value.amountCents === 'number') amount = value.amountCents / 100;
    else if (typeof value.cents === 'number') amount = value.cents / 100;
    else amount = Number(value.amount);
  } else {
    amount = Number(value);
  }
  if (!Number.isFinite(amount)) amount = 0;
  if (options.cents) amount = amount / 100;

  const minFrac = Number.isInteger(options.minimumFractionDigits) ? options.minimumFractionDigits : 2;
  const maxFrac = Number.isInteger(options.maximumFractionDigits) ? options.maximumFractionDigits : 2;
  const locale = currency === 'USD' ? 'en-US' : getLocale(options.lang);
  let formatted;
  try {
    formatted = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: minFrac,
      maximumFractionDigits: maxFrac
    }).format(amount);
  } catch {
    formatted = currency === 'USD' ? `$${amount.toFixed(2)}` : `${amount.toFixed(2)} ${currency}`;
  }
  // Normalize any non-breaking / narrow spaces in currency output.
  formatted = formatted.replace(/\u00a0|\u202f/g, ' ');
  return options.showCode === true ? `${formatted} ${currency}` : formatted;
}

/* ------------------------------------------------------------------ */
/* DOM application                                                     */
/* ------------------------------------------------------------------ */

function applyDocumentLanguage(lang) {
  if (typeof document === 'undefined' || !document || !document.documentElement) return;
  try {
    const root = document.documentElement;
    root.lang = lang;
    if (typeof root.setAttribute === 'function') root.setAttribute('lang', lang);
    root.dir = 'ltr';
    if (typeof document.querySelectorAll === 'function') {
      const locale = lang === 'en' ? 'en_US' : 'km_KH';
      const alternate = lang === 'en' ? 'km_KH' : 'en_US';
      for (const meta of document.querySelectorAll('meta[property="og:locale"]')) {
        if (meta && typeof meta.setAttribute === 'function') meta.setAttribute('content', locale);
      }
      for (const meta of document.querySelectorAll('meta[property="og:locale:alternate"]')) {
        if (meta && typeof meta.setAttribute === 'function') meta.setAttribute('content', alternate);
      }
    }
  } catch {}
}

function readElementParams(el) {
  if (!el || typeof el.getAttribute !== 'function') return undefined;
  const raw = el.getAttribute('data-i18n-params');
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Translate `[data-i18n]` text nodes and `[data-i18n-attr]` attributes in `root`.
 * Attribute syntax: `data-i18n-attr="aria-label:nav.search;placeholder:search.placeholder"`.
 * Optional `data-i18n-params='{"count":3}'` injects interpolation params.
 * Returns the number of nodes/attributes updated.
 */
export function translateDom(root) {
  const target = root || (typeof document !== 'undefined' ? document : null);
  if (!target || typeof target.querySelectorAll !== 'function') return 0;
  let updated = 0;

  let textNodes = [];
  try {
    textNodes = Array.from(target.querySelectorAll('[data-i18n]'));
  } catch {
    textNodes = [];
  }
  if (target.matches && target.matches('[data-i18n]')) textNodes.unshift(target);
  for (const el of textNodes) {
    if (!el || typeof el.getAttribute !== 'function') continue;
    const key = el.getAttribute('data-i18n');
    if (!key) continue;
    const value = tText(key, readElementParams(el));
    try {
      el.textContent = value;
      updated += 1;
    } catch {}
  }

  let attrNodes = [];
  try {
    attrNodes = Array.from(target.querySelectorAll('[data-i18n-attr]'));
  } catch {
    attrNodes = [];
  }
  if (target.matches && target.matches('[data-i18n-attr]')) attrNodes.unshift(target);
  for (const el of attrNodes) {
    if (!el || typeof el.getAttribute !== 'function') continue;
    const spec = el.getAttribute('data-i18n-attr');
    if (!spec) continue;
    const params = readElementParams(el);
    for (const part of spec.split(';')) {
      const sep = part.indexOf(':');
      if (sep < 0) continue;
      const attr = part.slice(0, sep).trim();
      const key = part.slice(sep + 1).trim();
      if (!attr || !key) continue;
      const value = tText(key, params);
      try {
        if (typeof el.setAttribute === 'function') {
          el.setAttribute(attr, value);
          updated += 1;
        }
      } catch {}
    }
  }

  syncLanguageControl(currentLanguage);
  return updated;
}

/* ------------------------------------------------------------------ */
/* Language control + events                                           */
/* ------------------------------------------------------------------ */

function collectLanguageButtons(root) {
  if (typeof document === 'undefined' || !document || typeof document.querySelectorAll !== 'function') return [];
  const selectors = root && root.querySelectorAll
    ? ['[data-lang]']
    : ['#langSeg [data-lang]', '[data-lang-control] [data-lang]'];
  const found = [];
  for (const selector of selectors) {
    try {
      for (const el of Array.from(document.querySelectorAll(selector))) {
        if (!found.includes(el)) found.push(el);
      }
    } catch {}
  }
  return found;
}

function syncLanguageControl(lang) {
  for (const button of collectLanguageButtons()) {
    const active = normalizeLanguage(button.getAttribute && button.getAttribute('data-lang')) === lang;
    try {
      if (typeof button.setAttribute === 'function') button.setAttribute('aria-pressed', active ? 'true' : 'false');
      if (button.classList && typeof button.classList.toggle === 'function') button.classList.toggle('is-active', active);
    } catch {}
  }
}

function dispatchLanguageEvent(detail) {
  if (typeof document === 'undefined' || !document || typeof document.dispatchEvent !== 'function') return;
  let event;
  try {
    if (typeof CustomEvent === 'function') {
      event = new CustomEvent(LANG_EVENT, { detail, bubbles: true, cancelable: false });
    } else if (typeof Event === 'function') {
      event = new Event(LANG_EVENT, { bubbles: true });
      event.detail = detail;
    }
  } catch {
    event = null;
  }
  if (!event) return;
  try {
    document.dispatchEvent(event);
  } catch {}
}

/**
 * Subscribe to language changes. Callback signature: `(language, detail)`.
 * Returns an unsubscribe function.
 */
export function onLanguageChange(fn) {
  if (typeof fn !== 'function') return () => {};
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/**
 * Switch the active language: updates `<html lang>`, persists to storage,
 * updates `#langSeg` state, translates the DOM, notifies listeners, and
 * dispatches a bubbling `sdabnovel:langchange` event on `document`.
 */
export function setLanguage(lang, opts = {}) {
  const options = opts && typeof opts === 'object' ? opts : {};
  const next = normalizeLanguage(lang);
  if (!next) return currentLanguage;
  const previous = currentLanguage;
  currentLanguage = next;
  const detail = { language: next, lang: next, previous, source: options.source || 'user' };

  applyDocumentLanguage(next);
  if (options.persist !== false) persistLanguage(next, { storage: options.storage });
  syncLanguageControl(next);
  if (options.translate !== false) translateDom(options.root || undefined);

  for (const fn of [...listeners]) {
    try {
      fn(next, detail);
    } catch (error) {
      try { console.error('[i18n] language change listener failed', error); } catch {}
    }
  }
  dispatchLanguageEvent(detail);
  return next;
}

/**
 * Resolve persisted language and apply it. Order:
 * saved valid preference > `options.initial` > `?lang=` > default Khmer.
 * Does not write storage for the default; only explicit `setLanguage` persists.
 */
export function initI18n(opts = {}) {
  const options = opts && typeof opts === 'object' ? opts : {};
  if (options.adapter !== undefined) setStorageAdapter(options.adapter);

  let next = getSavedLanguage(options.storage);
  if (!next && options.initial) next = normalizeLanguage(options.initial);
  if (!next && options.urlParam !== false) {
    let search = '';
    try {
      if (typeof location !== 'undefined' && location && typeof location.search === 'string') search = location.search;
      else if (typeof window !== 'undefined' && window && window.location && typeof window.location.search === 'string') search = window.location.search;
    } catch {}
    if (search) {
      try {
        next = normalizeLanguage(new URLSearchParams(search).get('lang'));
      } catch {}
    }
  }
  if (!next) next = DEFAULT_LANGUAGE;

  currentLanguage = next;
  initialized = true;
  applyDocumentLanguage(next);
  syncLanguageControl(next);
  if (options.translate !== false) translateDom(options.root || undefined);
  if (options.bindControl !== false) bindLanguageControl(options.root);
  return next;
}

export function isInitialized() {
  return initialized;
}

let controlCleanup = null;

/**
 * Bind the Settings Language segmented control (`#langSeg [data-lang]`) for
 * click + Arrow/Home/End keyboard selection. Safe to call multiple times.
 */
export function bindLanguageControl(root) {
  if (controlCleanup) return controlCleanup;
  if (typeof document === 'undefined' || !document || typeof document.addEventListener !== 'function') {
    return () => {};
  }

  const findButton = target => {
    if (!target) return null;
    const el = typeof target.closest === 'function' ? target.closest('[data-lang]') : null;
    if (!el) return null;
    try {
      if (typeof el.closest === 'function' && !el.closest('#langSeg, [data-lang-control]')) return null;
    } catch {}
    return el;
  };

  const onClick = event => {
    const button = findButton(event.target);
    if (!button) return;
    const lang = normalizeLanguage(button.getAttribute && button.getAttribute('data-lang'));
    if (!lang) return;
    setLanguage(lang, { source: 'control' });
  };

  const onKeyDown = event => {
    const key = event.key;
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(key)) return;
    const button = findButton(event.target);
    if (!button) return;
    const buttons = collectLanguageButtons();
    if (!buttons.length) return;
    const index = buttons.indexOf(button);
    if (index < 0) return;
    let nextIndex = index;
    if (key === 'ArrowRight' || key === 'ArrowDown') nextIndex = (index + 1) % buttons.length;
    else if (key === 'ArrowLeft' || key === 'ArrowUp') nextIndex = (index - 1 + buttons.length) % buttons.length;
    else if (key === 'Home') nextIndex = 0;
    else if (key === 'End') nextIndex = buttons.length - 1;
    const nextButton = buttons[nextIndex];
    if (!nextButton) return;
    if (typeof event.preventDefault === 'function') event.preventDefault();
    if (typeof nextButton.focus === 'function') {
      try { nextButton.focus(); } catch {}
    }
    const lang = normalizeLanguage(nextButton.getAttribute && nextButton.getAttribute('data-lang'));
    if (lang) setLanguage(lang, { source: 'keyboard' });
  };

  try {
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKeyDown);
  } catch {}
  controlCleanup = () => {
    try {
      document.removeEventListener('click', onClick);
      document.removeEventListener('keydown', onKeyDown);
    } catch {}
    controlCleanup = null;
  };
  controlBound = true;
  return controlCleanup;
}

export function isLanguageControlBound() {
  return controlBound;
}

/* ------------------------------------------------------------------ */
/* Account / cross-device sync helpers                                 */
/* ------------------------------------------------------------------ */

/**
 * Reconcile a signed-in account's saved language (`state['sdabnovel-lang']`)
 * with local state. Synchronous.
 *
 * Accepted arguments:
 *  - `'en' | 'km' | null` (account value)
 *  - `{ language | lang | value, push?, storage? }`
 *  - a storage-like adapter `{ getItem(k), setItem(k,v), push? }`
 *
 * When the account value is a supported language, it becomes active (and is
 * mirrored into localStorage) — account preference wins on sign-in so a
 * preference changed on another device propagates. When the account has no
 * value, the local preference is returned and pushed via `push(key, value)` if
 * provided.
 */
export function syncAccountLanguage(source, options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  const storage = opts.storage;
  let accountValue;
  let push = typeof opts.push === 'function' ? opts.push : null;

  if (typeof source === 'string' || source === null || source === undefined) {
    accountValue = source;
  } else if (source && typeof source === 'object') {
    if (typeof source.push === 'function') push = source.push;
    if (typeof source.getItem === 'function' && source.language === undefined && source.lang === undefined && source.value === undefined) {
      accountValue = storageGet(source, LANG_STORAGE_KEY);
    } else {
      accountValue = source.language ?? source.lang ?? source.value ?? source[LANG_STORAGE_KEY];
    }
  }

  const accountLang = normalizeLanguage(accountValue);
  if (accountLang) {
    setLanguage(accountLang, { storage, source: opts.source || 'account', translate: opts.translate, root: opts.root });
    return accountLang;
  }

  const local = getSavedLanguage(storage) || currentLanguage;
  if (push && normalizeLanguage(local)) {
    try {
      const result = push(LANG_STORAGE_KEY, local);
      if (result && typeof result.catch === 'function') result.catch(() => {});
    } catch {}
  }
  return currentLanguage;
}

export const applyAccountLanguage = syncAccountLanguage;

export default {
  DEFAULT_LANGUAGE,
  INTL_LOCALES,
  LANG_EVENT,
  LANG_STORAGE_KEY,
  SUPPORTED_LANGUAGES,
  applyAccountLanguage,
  bindLanguageControl,
  escapeHtml,
  formatCurrency,
  formatDate,
  formatDateTime,
  formatNumber,
  getDictionary,
  getDictionaryKeys,
  getIntlLocale,
  getLanguage,
  getLocale,
  getLocaleCoverage,
  getMissingKeyDetails,
  getMissingKeys,
  getSavedLanguage,
  getStorageAdapter,
  initI18n,
  interpolate: (template, params, opts = {}) => interpolate(template, params, opts.raw !== true),
  isInitialized,
  isLanguageControlBound,
  isSupportedLanguage,
  normalizeLanguage,
  onLanguageChange,
  persistLanguage,
  plural,
  pluralText,
  resetMissingKeys,
  setLanguage,
  setStorageAdapter,
  syncAccountLanguage,
  t,
  tText,
  translateDom
};
