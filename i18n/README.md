# SdabNovel localization (English / ភាសាខ្មែរ)

Centralized, dependency-free, vanilla ES module i18n shared by the app shell
(`index.html` + `app.js`), the API client error strings, and the standalone
pages (`success.html`, `terms.html`, `privacy.html`, `refund.html`,
`support.html`).

## Files

| File | Purpose |
| --- | --- |
| `i18n/index.mjs` | Core ES module: translation, interpolation, pluralization, formatters, DOM binding, language control, coverage/missing-key reporting, account sync. Works in browsers and Node 24. |
| `i18n/locales/en.json` | English dictionary (flat semantic dot keys). |
| `i18n/locales/km.json` | Khmer dictionary — **identical key set and placeholders** to `en.json`. |
| `i18n/prepaint.js` | Classic script in `<head>`; sets `<html lang>` from saved preference / `?lang=` / default `km` before first paint (CSP `'self'`-safe). |
| `i18n/boot.mjs` | Early ES module in `index.html`; calls `initI18n()` so static `data-i18n` markup and the Settings Language control are live before `app.js` finishes booting. |
| `i18n/page.mjs` | Re-exports the core plus `initPageI18n()`, `bindPageLanguageToggles()`, `syncPageToggles()` for standalone pages (`[data-lang-toggle]`, `select[data-lang-select]`). |
| `i18n/audit.mjs` | Zero-dependency audit CLI (`node i18n/audit.mjs`): dictionary parity, key shape, placeholder parity, and every key referenced from HTML/JS. |

## Language resolution

Order: explicitly saved supported preference in `localStorage['sdabnovel-lang']`
(or the registered storage adapter) → `?lang=` query parameter → default
**Khmer (`km`)**. Invalid/unsupported saved values are ignored. Only an explicit
`setLanguage()` persists a choice. Supported tags: `en`, `km` (normalizes
`en-*`, `km-*`, `kh`, `kh-*`). `<html lang>` and `dir="ltr"` are kept in sync.

## Core API (`i18n/index.mjs`)

- `t(key, params?, opts?)` — translate and interpolate `{name}` placeholders.
  Param values are **HTML-escaped by default**; `opts.raw: true` disables
  escaping. Options: `{ lang, fallback, raw, escapeHtml, escape }`.
- `tText(key, params?, opts?)` — text-safe variant (no HTML escaping) for
  `textContent` / attributes.
- `plural(key, count, params?, opts?)` / `pluralText(...)` — picks
  `${key}.${category}` via `Intl.PluralRules` (fallback `${key}.other`,
  `${key}.one`, `${key}`) and injects `{count}` and `{n}`.
- `formatDate(ms, opts?)`, `formatDateTime(ms, opts?)` — locale-aware
  (`en-US` / `km-KH`), **UTC by default** (`timeZone: 'UTC'`; pass
  `timeZone: 'local'` for device time). Invalid input returns `''`.
- `formatCurrency(value, opts?)`, `formatNumber(value, opts?)` —
  USD amounts are **never converted to Riel** and always render with en-US
  currency formatting so amounts are identical in both languages:
  `formatCurrency(2)` → `$2.00`, `formatCurrency(200, { cents: true })` →
  `$2.00`, `{ showCode: true }` → `$2.00 USD`.
- `setLanguage(lang, opts?)`, `getLanguage()`, `normalizeLanguage()`,
  `isSupportedLanguage()` — switch language, persist, update `<html lang>`,
  retranslate `[data-i18n]` DOM, notify listeners, dispatch
  `sdabnovel:langchange` (`CustomEvent`, `detail: { language, lang, previous, source }`)
  on `document`.
- `onLanguageChange(fn)` — subscribe; returns an unsubscribe function.
- `initI18n(opts?)` — resolve language and apply it (`{ storage, adapter, initial,
  urlParam, translate, bindControl, root }`). Idempotent; safe to call from
  both `boot.mjs` and `app.js`.
- `translateDom(root?)` — translate `[data-i18n]` text and `[data-i18n-attr]`
  attributes. Returns the number of nodes/attributes updated.
- `setStorageAdapter(adapter)`, `getStorageAdapter()` — optional persistence
  adapter (`{ getItem, setItem }` or `{ get, set }`, may return promises).
- `syncAccountLanguage(source, options?)` — reconcile signed-in account state
  (`state['sdabnovel-lang']`) with local preference. A supported account value
  becomes active and is mirrored locally; when the account has none, the local
  value is returned and pushed through `push(key, value)` if supplied.
- `getMissingKeys()`, `getMissingKeyDetails()`, `resetMissingKeys()`,
  `getLocaleCoverage(lang?)` — dev/QA coverage and missing-key tracking. Keys
  missing in the active language fall back to English and are recorded with
  `{ key, language, fallbackUsed, count }`.
- `escapeHtml(value)`, `getDictionary(lang?)`, `getDictionaryKeys(lang?)`,
  `isInitialized()`, `bindLanguageControl(root?)`, `isLanguageControlBound()`.
- Constants: `LANG_STORAGE_KEY = 'sdabnovel-lang'`,
  `LANG_EVENT = 'sdabnovel:langchange'`, `DEFAULT_LANGUAGE = 'km'`,
  `SUPPORTED_LANGUAGES = ['en', 'km']`, `INTL_LOCALES = { en: 'en-US', km: 'km-KH' }`.

## HTML markup

```html
<h2 data-i18n="settings.title">Settings</h2>
<input data-i18n-attr="placeholder:home.searchFull;aria-label:home.searchFull" />
<span data-i18n="profile.level" data-i18n-params='{"level":1}'>Level 1</span>
```

- `data-i18n="key"` sets `textContent` (never `innerHTML`, so dictionary values
  cannot inject markup).
- `data-i18n-attr="attr:key;attr2:key2"` sets attributes (`placeholder`,
  `aria-label`, `title`, `content`, `aria-valuetext`, ...).
- `data-i18n-params='{"name":"value"}'` supplies interpolation params for both
  forms (values are inserted as plain text; expressions are not evaluated).
- `<title data-i18n="meta.title">` works because `<title>` text is its
  `textContent`.

### Settings > Language control

Declared in `index.html` **above** the Appearance section of `#settingsSheet`:

```html
<h3 class="sub-head" id="languageHeading" data-i18n="settings.language">Language</h3>
<div class="seg lang-seg" id="langSeg" data-lang-control role="group"
     aria-labelledby="languageHeading" aria-label="Language"
     data-i18n-attr="aria-label:settings.language">
  <button type="button" data-lang="en" aria-pressed="false" lang="en">English</button>
  <button type="button" data-lang="km" aria-pressed="true" lang="km">ភាសាខ្មែរ</button>
</div>
```

`initI18n()` binds click + Arrow/Home/End keyboard selection on
`#langSeg [data-lang]` (app.js must not bind it again) and keeps
`aria-pressed` and the `is-active` class in sync. The control reuses the
existing `.seg` segmented-control styles.

## Key conventions (enforced by `node i18n/audit.mjs` and `server/test/i18n.test.mjs`)

- Semantic dotted keys matching `^[a-z][A-Za-z0-9]*(?:\.[A-Za-z0-9]+)+$` —
  **no hyphens** in key segments (use camelCase, e.g.
  `genres.tag.martialArts`, `collections.classicsWeekend.title`).
- `en.json` and `km.json` must always have identical key sets, non-empty
  string values and identical `{placeholder}` sets per key.
- Plural keys use `.one` / `.other` suffixes (`TN`/`plural` resolves them).
- Placeholder names in translated values must not be English function words
  from the QA quality denylist (`the`, `and`, `...`, `book`, `books`, `day`,
  `days`, `pass`, `account`, `payment`, `sign`, `settings`, `library`,
  `reader`, ...). Use `{bookCount}`, `{dayCount}`, `{count}`, `{n}`, `{no}`,
  `{m}`, `{h}`, `{d}`, `{w}` instead.
- Khmer values must be Khmer script (product names, `ABA / KHQR`, `USD`,
  symbols may stay Latin); no raw HTML, inline handlers, `javascript:` URLs,
  secrets, or TODO/FIXME markers in any value.
- `genres.tag.<slug>` uses the same camelCase slug algorithm as `app.js`
  `genreSlugKey(tag)` (`Martial Arts` → `martialArts`).

## Glossary (Khmer)

| English | Khmer |
| --- | --- |
| Home | ទំព័រដើម |
| Library | បណ្ណាល័យ |
| Community | សហគមន៍ |
| Profile | គណនី |
| Settings | ការកំណត់ |
| Search | ស្វែងរក |
| Listen now | ស្តាប់ឥឡូវនេះ |
| Continue listening | បន្តស្តាប់ |
| Chapters | ជំពូក |
| Monthly Pass | សមាជិកភាពប្រចាំខែ |
| Renew pass | បន្តសមាជិកភាព |
| Active | កំពុងប្រើប្រាស់ |
| Payment method | វិធីបង់ប្រាក់ |
| Total due | ចំនួនទឹកប្រាក់ត្រូវបង់ |
| Sign in | ចូលគណនី |
| Create account | បង្កើតគណនី |
| Sign out | ចាកចេញពីគណនី |

## Adding or changing keys

1. Add the key to **both** `i18n/locales/en.json` and `i18n/locales/km.json`
   with identical placeholders (keep the files alphabetically sorted).
2. Run `node i18n/audit.mjs` and `node --test server/test/i18n.test.mjs`.
3. Keys referenced from `app.js` / `api-client.mjs` / `server/` pages are
   checked by the audit script against the dictionaries.

## Required human review before public release

The Khmer copy in this repository is an engineering draft aligned to the
glossary above. **Legal, payment, subscription, refund, privacy, and
success-page copy (`legal.*`, `pass.*`, `membership.*`, `success.*`, and any
pricing/consent text) must be reviewed and approved by a fluent Khmer
speaker — and, for legal/payment terms, a qualified Khmer legal or compliance
reviewer — before public launch.** Payment amounts, USD currency, renewal
terms ("manual renewal, no automatic billing"), and the refund window must
match the English source verbatim in meaning (USD is never converted to
Riel).
