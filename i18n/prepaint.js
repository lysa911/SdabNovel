/* SdabNovel pre-paint language bootstrap (classic script, CSP 'self'-safe).
 * Runs synchronously in <head> before first paint so <html lang> reflects the
 * saved/derived language immediately. No DOM text translation here — that is
 * handled by i18n/index.mjs (ESM) after the document is parsed.
 */
(function () {
  try {
    var root = document.documentElement;
    if (!root) return;
    var supported = { en: 'en', km: 'km' };
    var normalize = function (value) {
      if (typeof value !== 'string') return null;
      var tag = value.trim().toLowerCase().replace(/_/g, '-');
      if (!tag) return null;
      if (tag === 'en' || tag.indexOf('en-') === 0) return 'en';
      if (tag === 'km' || tag === 'kh' || tag.indexOf('km-') === 0 || tag.indexOf('kh-') === 0) return 'km';
      return null;
    };
    var lang = null;
    try {
      lang = normalize(window.localStorage && window.localStorage.getItem('sdabnovel-lang'));
    } catch (e) {}
    if (!lang) {
      try {
        var params = new URLSearchParams(window.location.search || '');
        lang = normalize(params.get('lang'));
      } catch (e2) {}
    }
    if (!lang || !supported[lang]) lang = 'km';
    root.lang = lang;
    if (typeof root.setAttribute === 'function') root.setAttribute('lang', lang);
    root.dir = 'ltr';
    root.setAttribute('data-lang-ready', '1');
  } catch (e) {}
})();
