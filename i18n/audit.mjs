#!/usr/bin/env node
/**
 * SdabNovel i18n audit (zero dependencies).
 *
 * Checks:
 *  1. en.json and km.json exist, parse, and have identical key sets.
 *  2. No empty values; placeholders match per key; key shape is dotted
 *     alphanumeric (no hyphens); non-neutral Khmer values contain Khmer script
 *     and do not contain banned English function words.
 *  3. Every data-i18n / data-i18n-attr key in index.html and the legal/success
 *     pages exists in both dictionaries.
 *  4. Every literal T()/t()/TN()/plural()/tr()/toast()/etc. key referenced from
 *     app.js, api-client.mjs, success.js, and the HTML pages exists in both
 *     dictionaries (plural `.one/.other` bases resolved).
 *  5. Param names passed as literal object literals in app.js satisfy the
 *     placeholders of the referenced template.
 *
 * Usage: node i18n/audit.mjs   (exit code 0 = clean, 1 = findings)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const KEY_SHAPE = /^[a-z][A-Za-z0-9]*(?:\.[A-Za-z0-9]+)+$/;
const KHMER_RE = /[\u1780-\u17FF]/;
const LATIN_RE = /[A-Za-z]/;
const BANNED_KM_WORDS = /\b(?:the|and|with|your|from|this|that|will|have|been|must|after|before|only|when|where|which|their|there|please|account|pass|book|books|days|day|payment|renew|sign|settings|library|reader)\b/i;
const NEUTRAL_ALLOW = [
  /^\$?\d[\d.,\s]*(?:\s*USD)?$/i,
  /^[\s\d.,:;%×+\-–—/()$&·•…]+$/,
  /^(SdabNovel|KHQRPay|KHQR|ABA(?:\s*\/\s*KHQR)?|PayWay|ABA KHQR \/ PayWay|USD|Email|Aa|OK|App Store|Google Play|v\d+)$/i
];
const SAFETY = [
  [/sk_(?:live|test)_/i, 'secret'],
  [/\bkp_(?:live|test)_/i, 'khqr key'],
  [/\bwhsec_/i, 'webhook'],
  [/\bsdab_sub_/i, 'payment id'],
  [/PAYWAY_[A-Z_]+/, 'env'],
  [/KHQRPAY_[A-Z_]+/, 'env'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'private key'],
  [/\bBearer\s+[A-Za-z0-9._-]{12,}/, 'bearer'],
  [/\b[A-Fa-f0-9]{40,}\b/, 'hex'],
  [/<script\b/i, 'script'],
  [/<img\b/i, 'img'],
  [/\son[a-z]+\s*=\s*["']/i, 'handler'],
  [/javascript:/i, 'js url'],
  [/\b(?:TODO|FIXME|TBD)\b/, 'todo'],
  [/lorem ipsum/i, 'lorem']
];

const findings = [];
const fail = msg => findings.push(msg);
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const placeholders = value => [...new Set([...String(value).matchAll(/\{([A-Za-z_][A-Za-z0-9_]*)\}/g)].map(m => m[1]))].sort();

function isNeutral(enVal) {
  const s = String(enVal).trim();
  if (!LATIN_RE.test(s) && !KHMER_RE.test(s)) return true;
  if (NEUTRAL_ALLOW.some(re => re.test(s))) return true;
  if (/^[A-Z0-9$×._\-]{1,12}$/.test(s) && !/[a-z]{3,}/.test(s)) return true;
  return false;
}

let en, km;
try {
  en = JSON.parse(read('i18n/locales/en.json'));
  km = JSON.parse(read('i18n/locales/km.json'));
} catch (error) {
  console.error('Cannot read locale dictionaries:', error.message);
  process.exit(1);
}

const enKeys = Object.keys(en).sort();
const kmKeys = Object.keys(km).sort();
const enSet = new Set(enKeys);
const kmSet = new Set(kmKeys);

for (const key of enKeys) if (!kmSet.has(key)) fail(`km.json missing key: ${key}`);
for (const key of kmKeys) if (!enSet.has(key)) fail(`en.json missing key: ${key}`);

for (const key of enKeys) {
  if (!KEY_SHAPE.test(key)) fail(`invalid key shape: ${key}`);
  const enVal = en[key];
  const kmVal = km[key];
  if (typeof enVal !== 'string' || !enVal.trim()) fail(`en.json empty value: ${key}`);
  if (typeof kmVal !== 'string' || !kmVal.trim()) fail(`km.json empty value: ${key}`);
  if (typeof enVal !== 'string' || typeof kmVal !== 'string') continue;
  if (/^(undefined|null|\[object Object\])$/.test(enVal.trim()) || /^(undefined|null|\[object Object\])$/.test(kmVal.trim())) fail(`placeholder value: ${key}`);
  if (JSON.stringify(placeholders(enVal)) !== JSON.stringify(placeholders(kmVal))) fail(`placeholder drift: ${key} en=${placeholders(enVal)} km=${placeholders(kmVal)}`);
  if (!isNeutral(enVal)) {
    if (!KHMER_RE.test(kmVal)) fail(`km lacks Khmer script: ${key}`);
    if (BANNED_KM_WORDS.test(kmVal)) fail(`km contains English function word: ${key} (${kmVal})`);
  }
  for (const [lang, val] of [['en', enVal], ['km', kmVal]]) {
    for (const [re, label] of SAFETY) if (re.test(val)) fail(`unsafe (${label}) in ${lang}:${key}`);
  }
}

/* ---- referenced keys in markup and JS ---- */
const hasKey = key => (key in en) || ((key + '.one') in en) || ((key + '.other') in en);
const htmlFiles = ['index.html', 'terms.html', 'privacy.html', 'refund.html', 'support.html', 'success.html'];
const jsFiles = ['app.js', 'api-client.mjs', 'success.js'];
const referenced = new Map();
const note = (key, where) => {
  if (!key) return;
  if (!referenced.has(key)) referenced.set(key, new Set());
  referenced.get(key).add(where);
};

for (const file of htmlFiles) {
  const full = path.join(ROOT, file);
  if (!fs.existsSync(full)) continue;
  const text = fs.readFileSync(full, 'utf8');
  for (const m of text.matchAll(/data-i18n="([^"]+)"/g)) note(m[1].trim(), file);
  for (const m of text.matchAll(/data-i18n-attr="([^"]+)"/g)) {
    for (const part of m[1].split(';')) {
      const idx = part.indexOf(':');
      if (idx > 0) note(part.slice(idx + 1).trim(), file);
    }
  }
}

const CALL_RE = /\b(?:T|TH|TN|t|tText|plural|pluralText|toast|showToast|announce|playbackError|tr)\s*\(\s*["']([a-z][A-Za-z0-9]*(?:\.[A-Za-z0-9]+)+)["']/g;
const DOTTED_RE = /["'`]([a-z][A-Za-z0-9]*(?:\.[A-Za-z0-9]+)+)["'`]/g;
const NAMESPACES = /^(book|player|reader|pass|home|library|community|profile|search|settings|shorts|time|toast|top4|toc|genres|collections|legal|success|sync|errors|common|auth|install|chapters|membership|meta|nav|a11y|genre)\./;
for (const file of jsFiles) {
  const full = path.join(ROOT, file);
  if (!fs.existsSync(full)) continue;
  const text = fs.readFileSync(full, 'utf8');
  for (const m of text.matchAll(CALL_RE)) note(m[1], file);
  for (const m of text.matchAll(DOTTED_RE)) {
    const key = m[1];
    if (key === 'sw.js' || key.startsWith('sdabnovel-')) continue;
    if (NAMESPACES.test(key)) note(key, file);
  }
  for (const m of text.matchAll(/\b(?:tr|t|tText|plural)\(\s*["']([a-z][A-Za-z0-9]*(?:\.[A-Za-z0-9]+)+)["']/g)) note(m[1], file);
}
for (const page of ['terms.html', 'privacy.html', 'refund.html', 'support.html', 'success.html']) {
  const full = path.join(ROOT, page);
  if (!fs.existsSync(full)) continue;
  const text = fs.readFileSync(full, 'utf8');
  for (const m of text.matchAll(/["']((?:legal|success)\.[A-Za-z0-9_.]+)["']/g)) note(m[1], page);
}

let refCount = 0;
for (const [key, where] of [...referenced.entries()].sort()) {
  refCount++;
  if (!key) continue;
  if (!hasKey(key)) fail(`referenced key missing from dictionaries: ${key} (${[...where].join(', ')})`);
}

/* ---- literal param object vs template placeholders in app.js ---- */
let paramChecked = 0;
const appPath = path.join(ROOT, 'app.js');
if (fs.existsSync(appPath)) {
  const app = fs.readFileSync(appPath, 'utf8');
  for (const m of app.matchAll(/\b(T|TN)\("([^"]+)",\s*(\{[^{}]*\})/g)) {
    const key = m[2];
    const templates = m[1] === 'TN' ? [en[key + '.one'], en[key + '.other']] : [en[key]];
    const sample = templates.filter(Boolean).join(' ');
    if (!sample) continue;
    const needed = [...new Set([...sample.matchAll(/\{([A-Za-z_]\w*)\}/g)].map(x => x[1]))].filter(n => n !== 'count' && n !== 'n');
    if (!needed.length) continue;
    const inner = m[3].slice(1, -1).trim();
    const passed = inner ? inner.split(',').map(part => part.split(':')[0].trim()).filter(Boolean) : [];
    paramChecked++;
    const absent = needed.filter(n => !passed.includes(n));
    if (absent.length) fail(`param mismatch for ${key}: template needs {${absent.join('},{')}} but call passes [${passed.join(', ')}]`);
  }
}

if (findings.length) {
  console.error(`i18n audit FAILED (${findings.length} findings):`);
  for (const f of findings) console.error(' - ' + f);
  process.exit(1);
}
console.log(`i18n audit OK: ${enKeys.length} keys in en.json/km.json, ${refCount} referenced keys resolved, ${paramChecked} literal param calls checked.`);
