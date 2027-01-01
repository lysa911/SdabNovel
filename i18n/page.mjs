/**
 * Shared helper for standalone static pages (success, legal, support, refund).
 * Re-exports the full i18n core and adds page-level initialization + language
 * toggle binding for `[data-lang-toggle]` buttons / selects.
 *
 * Usage (ESM script on a static page):
 *   import { initPageI18n } from '/i18n/page.mjs';
 *   initPageI18n();
 *
 * HTML markup:
 *   <span data-i18n="legal.terms.heading"></span>
 *   <button data-lang-toggle="en">English</button>
 *   <button data-lang-toggle="km">ភាសាខ្មែរ</button>
 */
import {
  initI18n,
  setLanguage,
  getLanguage,
  normalizeLanguage,
  translateDom,
  bindLanguageControl,
  onLanguageChange,
  LANG_EVENT,
  LANG_STORAGE_KEY
} from './index.mjs';

export * from './index.mjs';

let pageBound = false;

/** Bind `[data-lang-toggle="en"|"km"]` buttons (works alongside `#langSeg`). */
export function bindPageLanguageToggles(root = document) {
  if (pageBound || typeof document === 'undefined' || !document) return () => {};
  pageBound = true;
  const onClick = event => {
    const target = event && event.target;
    const button = target && typeof target.closest === 'function'
      ? target.closest('[data-lang-toggle],[data-set-lang]')
      : null;
    if (!button) return;
    const raw = button.getAttribute('data-lang-toggle') || button.getAttribute('data-set-lang') || button.value;
    const lang = normalizeLanguage(raw);
    if (!lang) return;
    if (typeof event.preventDefault === 'function') event.preventDefault();
    setLanguage(lang, { source: 'page-toggle' });
  };
  const onChange = event => {
    const target = event && event.target;
    if (!target || !target.tagName || target.tagName.toUpperCase() !== 'SELECT') return;
    const inPage = typeof target.hasAttribute === 'function' && target.hasAttribute('data-lang-select');
    const inScope = typeof target.matches === 'function' && target.matches('select[data-lang-select]');
    if (!inPage && !inScope) return;
    const lang = normalizeLanguage(target.value);
    if (lang) setLanguage(lang, { source: 'page-select' });
  };
  try {
    document.addEventListener('click', onClick);
    document.addEventListener('change', onChange);
  } catch {}
  return () => {
    try {
      document.removeEventListener('click', onClick);
      document.removeEventListener('change', onChange);
    } catch {}
    pageBound = false;
  };
}

/**
 * Initialize a static page: resolve language (saved > ?lang= > km), translate
 * `[data-i18n]` / `[data-i18n-attr]`, bind page language toggles + `#langSeg`,
 * and keep toggle `aria-pressed`/`lang` attributes in sync.
 */
export function initPageI18n(options = {}) {
  const root = options.root || (typeof document !== 'undefined' ? document : undefined);
  const lang = initI18n({ ...options, root, translate: false });
  if (options.translate !== false) translateDom(root);
  bindPageLanguageToggles(root);
  const unsubscribe = onLanguageChange(next => {
    syncPageToggles(next, root);
  });
  syncPageToggles(lang, root);
  return unsubscribe;
}

export function syncPageToggles(lang = getLanguage(), root = document) {
  if (typeof document === 'undefined' || !document) return;
  try {
    const scope = root && typeof root.querySelectorAll === 'function' ? root : document;
    for (const button of Array.from(scope.querySelectorAll('[data-lang-toggle],[data-set-lang]'))) {
      const raw = button.getAttribute('data-lang-toggle') || button.getAttribute('data-set-lang');
      const active = normalizeLanguage(raw) === lang;
      if (typeof button.setAttribute === 'function') button.setAttribute('aria-pressed', active ? 'true' : 'false');
      if (button.classList && typeof button.classList.toggle === 'function') button.classList.toggle('is-active', active);
    }
    for (const select of Array.from(scope.querySelectorAll('select[data-lang-select]'))) {
      select.value = lang;
    }
  } catch {}
}

export { initI18n, setLanguage, getLanguage, translateDom, bindLanguageControl, onLanguageChange, LANG_EVENT, LANG_STORAGE_KEY };
