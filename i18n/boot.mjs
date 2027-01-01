/* SdabNovel early i18n boot for index.html (ESM, CSP 'self'-safe).
 * Translates static [data-i18n] markup and wires the Settings Language control
 * before app.js finishes booting. app.js may call initI18n() again safely.
 */
import { initI18n } from './index.mjs';

let booted = false;
function boot() {
  if (booted) return;
  booted = true;
  initI18n();
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
}

export { boot };
