/* SdabNovel payment status page — ទំព័រស្ថានភាពការបង់ប្រាក់ (English / ភាសាខ្មែរ).
   All visible copy comes from the shared dictionaries through /i18n/index.mjs
   (via /i18n/page.mjs); this file keeps no second translation dictionary.
   The same script also boots the language switcher on the static legal pages
   (terms/privacy/refund/support) when <body data-page="legal"> is present. */
(() => {
  "use strict";

  const root = document.documentElement;
  try {
    const stored = localStorage.getItem("sdabnovel-theme");
    if (stored === "dark" || stored === "light") {
      root.classList.remove("theme-light", "theme-dark");
      root.classList.add("theme-" + stored);
    }
    const storedMotion = localStorage.getItem("sdabnovel-motion");
    if (storedMotion === "reduce") root.classList.add("reduce-motion");
  } catch {}

  const themeMeta = document.getElementById("sxThemeColor");
  const mediaDark = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  function syncThemeMeta() {
    if (!themeMeta) return;
    const dark = root.classList.contains("theme-dark") ||
      (!root.classList.contains("theme-light") && !!mediaDark && mediaDark.matches);
    themeMeta.content = dark ? "#000000" : "#f2f2f7";
  }
  syncThemeMeta();
  try { mediaDark?.addEventListener("change", syncThemeMeta); } catch {}

  const card = document.getElementById("sxCard");
  const noticeEl = document.getElementById("sxNotice");
  const params = new URLSearchParams(location.search);
  // Our checkout opens /payment/success?order=<orderId>. KHQRPay's hosted
  // checkout redirects here as ?status=success|failed&payment_id=...&reference_id=<orderId>
  // once Store settings has the success/failure URLs, so accept reference_id too.
  const orderId = (params.get("order") || "").trim() || (params.get("reference_id") || "").trim();
  const ORDER_RE = /^[A-Za-z0-9_-]{1,100}$/;
  const isLegalPage = !!(document.body && document.body.dataset && document.body.dataset.page === "legal");

  let i18n = null;
  let activeLang = "en";
  let paymentReady = false;

  let order = null;
  let lastKey = "";
  let currentState = "";
  let currentMetaKey = "success.meta.title";
  let viewMode = ""; // "loading" | "standalone" | "order"
  let lastStandalone = null;
  let busy = false;
  let retrying = false;
  let retryError = null; // { key, en? }
  let networkError = null; // { serverMessage, status }
  let noticeKey = "";
  let pollTimer = 0;
  let countdownTimer = 0;
  let expiryRefreshTriggered = false;

  function currentLang() {
    if (i18n && typeof i18n.getLanguage === "function") return i18n.getLanguage();
    return activeLang;
  }

  function isEnglish() {
    return currentLang() === "en";
  }

  function tr(key, values) {
    if (i18n && typeof i18n.tText === "function") return i18n.tText(key, values);
    return "";
  }

  function h(tag, attrs, ...children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [key, value] of Object.entries(attrs)) {
        if (value === null || value === undefined || value === false) continue;
        if (key === "class") node.className = value;
        else if (key === "text") node.textContent = value;
        else if (key.startsWith("on") && typeof value === "function") node.addEventListener(key.slice(2), value);
        else node.setAttribute(key, value === true ? "" : String(value));
      }
    }
    for (const child of children.flat()) {
      if (child === null || child === undefined || child === false) continue;
      node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
    return node;
  }

  const ICONS = {
    success: { cls: "success", body: '<circle class="sx-ring" cx="48" cy="48" r="44"/><path class="sx-check" d="M29 49.5 42.5 63 68 36.5"/>' },
    waiting: { cls: "blue", body: '<circle class="sx-ring" cx="48" cy="48" r="44"/><rect class="sx-glyph" x="30" y="30" width="13" height="13" rx="2.5"/><rect class="sx-glyph" x="53" y="30" width="13" height="13" rx="2.5"/><rect class="sx-glyph" x="30" y="53" width="13" height="13" rx="2.5"/><path class="sx-glyph" d="M53 53h13v13h-6"/><path class="sx-glyph" d="M53 60h6"/>' },
    expired: { cls: "orange", body: '<circle class="sx-ring" cx="48" cy="48" r="44"/><circle class="sx-glyph" cx="48" cy="48" r="18"/><path class="sx-glyph" d="M48 38.5v10.5l7 4"/>' },
    confirming: { cls: "blue", body: '<circle class="sx-ring" cx="48" cy="48" r="44"/><path class="sx-glyph" d="M48 27 65 33.5v13.2c0 10.8-7 18.2-17 22.8-10-4.6-17-12-17-22.8V33.5Z"/><path class="sx-glyph" d="M40.5 48.5 45.8 54 56 42.5"/>' },
    held: { cls: "orange", body: '<circle class="sx-ring" cx="48" cy="48" r="44"/><path class="sx-glyph" d="M41 35v26M55 35v26"/>' },
    cancelled: { cls: "gray", body: '<circle class="sx-ring" cx="48" cy="48" r="44"/><path class="sx-glyph" d="M37 37 59 59M59 37 37 59"/>' },
    refunded: { cls: "gray", body: '<circle class="sx-ring" cx="48" cy="48" r="44"/><path class="sx-glyph" d="M62 48H36M46 38 36 48l10 10"/>' },
    error: { cls: "red", body: '<circle class="sx-ring" cx="48" cy="48" r="44"/><path class="sx-glyph" d="M48 29v22"/><circle class="sx-dot" cx="48" cy="63" r="3.6"/>' },
    info: { cls: "gray", body: '<circle class="sx-ring" cx="48" cy="48" r="44"/><path class="sx-glyph" d="M48 44v20"/><circle class="sx-dot" cx="48" cy="33" r="3.6"/>' }
  };

  function icon(kind) {
    const spec = ICONS[kind] || ICONS.info;
    const wrap = document.createElement("div");
    wrap.innerHTML = '<svg class="sx-hero-icon sx-hero-icon--' + spec.cls + '" viewBox="0 0 96 96" aria-hidden="true">' + spec.body + "</svg>";
    return wrap.firstElementChild;
  }

  function badge(text, kind) {
    return h("span", { class: "sx-badge sx-badge--" + kind }, text);
  }

  /* Internal links keep the selected language and the order reference so
     moving between payment, profile, support, refund and legal pages never
     drops the user's context. External checkout URLs are left untouched. */
  const INTERNAL_PATHS = new Set(["/", "/terms", "/privacy", "/refund", "/support"]);
  function localizedHref(rawHref) {
    if (typeof rawHref !== "string" || !rawHref.startsWith("/") || rawHref.startsWith("//")) return rawHref;
    let url;
    try { url = new URL(rawHref, location.origin); } catch { return rawHref; }
    if (url.origin !== location.origin) return rawHref;
    const path = url.pathname.replace(/\/+$/, "") || "/";
    if (!INTERNAL_PATHS.has(path)) return rawHref;
    const q = url.searchParams;
    const selected = currentLang();
    if (selected === "en" || selected === "km") q.set("lang", selected);
    if ((path === "/support" || path === "/refund") && orderId && ORDER_RE.test(orderId) && !q.has("order")) {
      q.set("order", orderId);
    }
    const search = q.toString();
    return url.pathname + (search ? "?" + search : "") + url.hash;
  }

  function localizeStaticLinks() {
    try {
      for (const link of document.querySelectorAll('a[href^="/"]')) {
        const href = link.getAttribute("href");
        if (!href) continue;
        const next = localizedHref(href);
        if (next && next !== href) link.setAttribute("href", next);
      }
    } catch {}
  }

  function actionBtn(label, opts = {}) {
    const variant = opts.variant || "primary";
    const cls = "sx-btn sx-btn--" + variant;
    if (opts.href) {
      const attrs = { class: cls, href: localizedHref(opts.href) };
      if (opts.newTab) {
        attrs.target = "_blank";
        attrs.rel = "noopener noreferrer";
      }
      return h("a", attrs, label);
    }
    const attrs = { type: "button", class: cls, onclick: opts.onClick };
    if (opts.disabled) attrs.disabled = true;
    return h("button", attrs, label);
  }

  function safeHttpsUrl(value) {
    if (typeof value !== "string" || !value) return null;
    try {
      const url = new URL(value);
      if (url.protocol !== "https:" || url.username || url.password) return null;
      return url.href;
    } catch {
      return null;
    }
  }

  /* USD amounts are never converted or localized: `$2.00 USD` is identical
     in English and Khmer. */
  function amountLabel(o) {
    const cents = Number.isFinite(o?.amountCents) ? o.amountCents : 200;
    return "$" + (cents / 100).toFixed(2) + " " + (o?.currency || "USD");
  }

  function expiryMs(o) {
    if (Number.isFinite(o?.expiresAt)) return o.expiresAt;
    if (typeof o?.expiresAtIso === "string") {
      const parsed = Date.parse(o.expiresAtIso);
      if (Number.isFinite(parsed)) return parsed;
    }
    return null;
  }

  /* Timestamps stay in UTC; only the month/day wording follows the locale. */
  function fmtDate(ms) {
    if (!Number.isFinite(ms)) return "—";
    if (i18n && typeof i18n.formatDateTime === "function") {
      const formatted = i18n.formatDateTime(ms, { lang: currentLang(), timeZone: "UTC" });
      if (formatted) return formatted;
    }
    const d = new Date(ms);
    const datePart = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(d);
    const timePart = new Intl.DateTimeFormat("en-US", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC" }).format(d);
    return datePart + " · " + timePart + " UTC";
  }

  function formatRemaining(totalSeconds) {
    const sec = Math.max(0, Math.floor(totalSeconds));
    const hours = Math.floor(sec / 3600);
    const minutes = Math.floor((sec % 3600) / 60);
    const seconds = sec % 60;
    if (hours > 0) return hours + ":" + String(minutes).padStart(2, "0") + ":" + String(seconds).padStart(2, "0");
    return minutes + ":" + String(seconds).padStart(2, "0");
  }

  function supportNote(noteKey) {
    const p = h("p", { class: "sx-note" });
    const text = noteKey ? tr(noteKey) : "";
    if (text) p.append(document.createTextNode(text + " "));
    p.append(h("a", { href: localizedHref("/support") }, tr("success.contactSupport")));
    p.append(document.createTextNode("."));
    return p;
  }

  function applyNotice() {
    if (!noticeEl) return;
    if (noticeKey) {
      noticeEl.textContent = tr(noticeKey);
      noticeEl.hidden = false;
    } else {
      noticeEl.textContent = "";
      noticeEl.hidden = true;
    }
  }

  function setNotice(key) {
    noticeKey = key || "";
    applyNotice();
  }

  function applyTitle() {
    const title = tr(currentMetaKey);
    if (title) document.title = title;
  }

  function clearPoll() {
    if (pollTimer) { clearTimeout(pollTimer); pollTimer = 0; }
  }
  function clearCountdown() {
    if (countdownTimer) { clearInterval(countdownTimer); countdownTimer = 0; }
  }
  function clearTimers() {
    clearPoll();
    clearCountdown();
  }

  function renderCard(spec) {
    if (!card) return;
    card.setAttribute("aria-busy", "false");
    card.replaceChildren();
    card.append(h("div", { class: "sx-hero" },
      icon(spec.icon),
      h("h1", { class: "sx-title", id: "sxTitle", tabindex: "-1" }, spec.title),
      spec.subtitle ? h("p", { class: "sx-sub" }, spec.subtitle) : null,
      spec.extra || null
    ));
    if (spec.rows && spec.rows.length) {
      const list = h("div", { class: "sx-list" });
      for (const [label, value] of spec.rows) {
        const valueEl = h("span", { class: "sx-row-v" });
        if (value instanceof Node) valueEl.append(value);
        else valueEl.textContent = value;
        list.append(h("div", { class: "sx-row" }, h("span", { class: "sx-row-k" }, label), valueEl));
      }
      card.append(list);
    }
    if (spec.inlineError) {
      card.append(h("p", { class: "sx-inline-error", role: "alert" }, spec.inlineError));
    }
    if (spec.actions && spec.actions.length) {
      card.append(h("div", { class: "sx-actions" }, spec.actions));
    }
    if (spec.note) {
      card.append(spec.note instanceof Node ? spec.note : h("p", { class: "sx-note" }, spec.note));
    }
  }

  function renderStandalone(key, spec, metaKey, rerender) {
    clearTimers();
    lastKey = key;
    currentState = "meta";
    viewMode = "standalone";
    lastStandalone = { key, rerender };
    currentMetaKey = metaKey || "success.meta.title";
    applyTitle();
    renderCard(spec);
  }

  function renderLoading() {
    if (!card) return;
    viewMode = "loading";
    lastStandalone = null;
    card.setAttribute("aria-busy", "true");
    card.replaceChildren(h("div", { class: "sx-loading", role: "status" },
      h("span", { class: "sx-spinner", "aria-hidden": "true" }),
      h("p", null, tr("success.loading"))
    ));
  }

  function renderInvalid() {
    renderStandalone("invalid", {
      icon: "info",
      title: tr("success.invalid.title"),
      subtitle: tr("success.invalid.subtitle"),
      actions: [
        actionBtn(tr("success.openProfile"), { variant: "primary", href: "/?view=profile" }),
        actionBtn(tr("success.backHome"), { variant: "secondary", href: "/" })
      ]
    }, "success.meta.invalid", renderInvalid);
  }

  function networkErrorText() {
    if (networkError && networkError.serverMessage && isEnglish()) return networkError.serverMessage;
    return tr("success.network.defaultError");
  }

  function renderNetworkError() {
    renderStandalone("network", {
      icon: "error",
      title: tr("success.network.title"),
      subtitle: tr("success.network.subtitle"),
      inlineError: networkErrorText(),
      actions: [
        actionBtn(tr("success.tryAgain"), { variant: "primary", onClick: () => void load(true) }),
        actionBtn(tr("success.backHome"), { variant: "secondary", href: "/" })
      ],
      note: supportNote("success.network.note")
    }, "success.meta.title", renderNetworkError);
  }

  function showNetworkError(serverMessage, status) {
    networkError = { serverMessage: serverMessage || "", status: status || 0 };
    renderNetworkError();
  }

  function renderSignedOut() {
    order = null;
    renderStandalone("signed-out", {
      icon: "info",
      title: tr("success.signedOut.title"),
      subtitle: tr("success.signedOut.subtitle"),
      actions: [
        actionBtn(tr("success.signIn"), { variant: "primary", href: "/?view=profile" }),
        actionBtn(tr("success.backHome"), { variant: "secondary", href: "/" })
      ],
      note: tr("success.signedOut.note")
    }, "success.meta.signedOut", renderSignedOut);
  }

  function renderNotFound() {
    order = null;
    renderStandalone("not-found", {
      icon: "info",
      title: tr("success.notFound.title"),
      subtitle: tr("success.notFound.subtitle"),
      actions: [
        actionBtn(tr("success.openProfile"), { variant: "primary", href: "/?view=profile" }),
        actionBtn(tr("success.contactSupport"), { variant: "secondary", href: "/support" })
      ]
    }, "success.meta.notFound", renderNotFound);
  }

  function stateOf(o) {
    const now = Date.now();
    const attempt = o.attemptStatus || null;
    const provider = o.providerStatus || null;
    if (o.legacy) {
      if (o.status === "paid") return "paid";
      if (o.status === "refunded") return "refunded";
      return "legacy";
    }
    if (o.status === "paid") return "paid";
    if (o.status === "held") return "held";
    if (o.status === "cancelled") return "cancelled";
    if (o.status === "refunded") return "refunded";
    if (o.status !== "pending") return "unknown";
    if (o.monitoringGap === true || attempt === "unknown" || provider === "paid") return "confirming";
    const exp = expiryMs(o);
    const unexpired = exp !== null && exp > now;
    const checkout = safeHttpsUrl(o.checkoutUrl);
    if ((attempt === "pending" || attempt === "scanned") && checkout && unexpired && provider !== "expired" && provider !== "failed") {
      return attempt === "scanned" ? "scanned" : "waiting";
    }
    if (attempt === "creating" || !attempt) return "preparing";
    if (attempt === "expired" || attempt === "failed" || provider === "failed") return "expired";
    if (provider === "expired") return "expired_confirming";
    if ((attempt === "pending" || attempt === "scanned") && (!unexpired || !checkout)) return "expired_confirming";
    return "preparing";
  }

  const STATE_META = {
    paid: "success.meta.paid",
    waiting: "success.meta.waiting",
    scanned: "success.meta.scanned",
    preparing: "success.meta.preparing",
    expired_confirming: "success.meta.expired",
    expired: "success.meta.expired",
    confirming: "success.meta.confirming",
    held: "success.meta.held",
    cancelled: "success.meta.cancelled",
    refunded: "success.meta.refunded",
    legacy: "success.meta.legacy",
    unknown: "success.meta.title"
  };

  function statusBadgeFor(o, state) {
    switch (state) {
      case "paid": return badge(tr("success.badge.active"), "ok");
      case "waiting": return badge(tr("success.badge.waiting"), "info");
      case "scanned": return badge(tr("success.badge.scanned"), "info");
      case "preparing": return badge(tr("success.badge.preparing"), "info");
      case "expired_confirming": return badge(tr("success.badge.finalCheck"), "warn");
      case "expired": return badge(tr("success.badge.expired"), "warn");
      case "confirming": return badge(tr("success.badge.confirming"), "info");
      case "held": return badge(tr("success.badge.underReview"), "warn");
      case "cancelled": return badge(tr("success.badge.cancelled"), "muted");
      case "refunded": return badge(tr("success.badge.refunded"), "muted");
      default:
        if (o.status === "paid") return badge(tr("success.badge.paid"), "muted");
        if (o.status && typeof o.status === "string") return badge(o.status, "muted");
        return badge(tr("success.badge.pending"), "muted");
    }
  }

  function checkStatus() {
    if (busy || retrying) return;
    setNotice("");
    void load(false);
  }

  function retryErrorText() {
    if (!retryError) return "";
    if (retryError.en && isEnglish()) return retryError.en;
    return tr(retryError.key);
  }

  function paymentRefNode(o) {
    const ref = o && (o.paymentId || o.paymentRef || o.providerPaymentId);
    if (typeof ref !== "string" || !ref.trim()) return null;
    return h("span", { class: "sx-mono" }, ref.trim());
  }

  function buildSpec(o, state) {
    const idNode = h("span", { class: "sx-mono" }, o.id || "—");
    const amount = amountLabel(o);
    const orderRow = [tr("success.row.orderId"), idNode];
    const amountRow = [tr("success.row.amount"), amount];
    const paymentRef = paymentRefNode(o);

    if (state === "paid") {
      const end = o.subscription?.active && Number.isFinite(o.subscription.expiresAt)
        ? o.subscription.expiresAt
        : (Number.isFinite(o.periodEnd) ? o.periodEnd : o.subscription?.expiresAt);
      const rows = [
        [tr("success.row.plan"), tr("success.planName")],
        amountRow,
        [tr("success.row.status"), badge(tr("success.badge.active"), "ok")],
        [tr("success.row.activeUntil"), end ? fmtDate(end) : tr("success.oneCalendarMonth")]
      ];
      if (Number.isFinite(o.paidAt)) rows.push([tr("success.row.paidOn"), fmtDate(o.paidAt)]);
      if (paymentRef) rows.push([tr("success.row.paymentRef"), paymentRef]);
      rows.push(orderRow);
      return {
        icon: "success",
        title: tr("success.paid.title"),
        subtitle: tr("success.paid.subtitle"),
        rows,
        actions: [
          actionBtn(tr("success.paid.startReading"), { variant: "primary", href: "/" }),
          actionBtn(tr("success.paid.viewPass"), { variant: "secondary", href: "/?view=profile" })
        ],
        note: tr("success.paid.note")
      };
    }

    if (state === "waiting" || state === "scanned") {
      const checkout = safeHttpsUrl(o.checkoutUrl);
      const scanned = state === "scanned";
      const countdown = h("div", { class: "sx-countdown", id: "sxCountdown" },
        h("span", { class: "sx-countdown-label" }, tr("success.waiting.qrExpiresIn")),
        h("strong", { id: "sxCountdownValue" }, "--:--")
      );
      const actions = [];
      if (checkout) actions.push(actionBtn(tr("success.waiting.openCheckout"), { variant: "primary", href: checkout, newTab: true }));
      actions.push(actionBtn(tr("success.checkStatus"), { variant: "secondary", onClick: checkStatus }));
      return {
        icon: "waiting",
        title: scanned ? tr("success.scanned.title") : tr("success.waiting.title"),
        subtitle: scanned
          ? tr("success.scanned.subtitle", { amount })
          : tr("success.waiting.subtitle"),
        extra: countdown,
        rows: [
          amountRow,
          orderRow,
          [tr("success.row.status"), statusBadgeFor(o, state)]
        ],
        actions,
        note: tr("success.waiting.note")
      };
    }

    if (state === "preparing") {
      return {
        icon: "waiting",
        title: tr("success.preparing.title"),
        subtitle: tr("success.preparing.subtitle"),
        rows: [amountRow, orderRow, [tr("success.row.status"), statusBadgeFor(o, state)]],
        actions: [actionBtn(tr("success.checkStatus"), { variant: "secondary", onClick: checkStatus })],
        note: tr("success.preparing.note")
      };
    }

    if (state === "expired_confirming") {
      return {
        icon: "expired",
        title: tr("success.expiredConfirming.title"),
        subtitle: tr("success.expiredConfirming.subtitle"),
        rows: [amountRow, orderRow, [tr("success.row.status"), statusBadgeFor(o, state)]],
        actions: [actionBtn(tr("success.checkStatus"), { variant: "secondary", onClick: checkStatus })],
        note: supportNote("success.expiredConfirming.note")
      };
    }

    if (state === "expired") {
      return {
        icon: "expired",
        title: tr("success.expired.title"),
        subtitle: tr("success.expired.subtitle"),
        rows: [amountRow, orderRow, [tr("success.row.status"), statusBadgeFor(o, state)]],
        inlineError: retryErrorText(),
        actions: [
          actionBtn(
            retrying ? tr("success.expired.retrying") : tr("success.expired.tryAgain", { amount }),
            { variant: "primary", onClick: () => void startRetry(), disabled: retrying }
          ),
          actionBtn(tr("success.checkStatus"), { variant: "secondary", onClick: checkStatus })
        ],
        note: supportNote("success.expired.note")
      };
    }

    if (state === "confirming") {
      return {
        icon: "confirming",
        title: tr("success.confirming.title"),
        subtitle: tr("success.confirming.subtitle"),
        rows: [amountRow, orderRow, [tr("success.row.status"), statusBadgeFor(o, state)]],
        actions: [actionBtn(tr("success.checkStatus"), { variant: "secondary", onClick: checkStatus })],
        note: supportNote("success.confirming.note")
      };
    }

    if (state === "held") {
      return {
        icon: "held",
        title: tr("success.held.title"),
        subtitle: tr("success.held.subtitle"),
        rows: [amountRow, orderRow, [tr("success.row.status"), statusBadgeFor(o, state)]],
        actions: [
          actionBtn(tr("success.checkStatus"), { variant: "secondary", onClick: checkStatus }),
          actionBtn(tr("success.contactSupport"), { variant: "secondary", href: "/support" })
        ],
        note: tr("success.held.note")
      };
    }

    if (state === "cancelled") {
      return {
        icon: "cancelled",
        title: tr("success.cancelled.title"),
        subtitle: tr("success.cancelled.subtitle"),
        rows: [amountRow, orderRow, [tr("success.row.status"), statusBadgeFor(o, state)]],
        actions: [
          actionBtn(tr("success.backHome"), { variant: "primary", href: "/" }),
          actionBtn(tr("success.contactSupport"), { variant: "secondary", href: "/support" })
        ],
        note: supportNote("success.cancelled.note")
      };
    }

    if (state === "refunded") {
      const rows = [
        [tr("success.row.plan"), tr("success.planName")],
        amountRow,
        [tr("success.row.status"), statusBadgeFor(o, state)]
      ];
      if (Number.isFinite(o.refundedAt)) rows.push([tr("success.row.refundedOn"), fmtDate(o.refundedAt)]);
      if (Number.isFinite(o.paidAt)) rows.push([tr("success.row.paidOn"), fmtDate(o.paidAt)]);
      if (paymentRef) rows.push([tr("success.row.paymentRef"), paymentRef]);
      rows.push(orderRow);
      return {
        icon: "refunded",
        title: tr("success.refunded.title"),
        subtitle: tr("success.refunded.subtitle"),
        rows,
        actions: [
          actionBtn(tr("success.backHome"), { variant: "primary", href: "/" }),
          actionBtn(tr("success.nav.refund"), { variant: "secondary", href: "/refund" })
        ],
        note: supportNote("success.refunded.note")
      };
    }

    if (state === "legacy") {
      const rows = [
        [tr("success.row.plan"), tr("success.planName")],
        amountRow,
        orderRow
      ];
      if (paymentRef) rows.push([tr("success.row.paymentRef"), paymentRef]);
      rows.push([tr("success.row.status"), statusBadgeFor(o, state)]);
      return {
        icon: "info",
        title: tr("success.legacy.title"),
        subtitle: o.status === "pending"
          ? tr("success.legacy.subtitlePending")
          : tr("success.legacy.subtitleOther"),
        rows,
        actions: [
          actionBtn(tr("success.backHome"), { variant: "primary", href: "/" }),
          actionBtn(tr("success.contactSupport"), { variant: "secondary", href: "/support" })
        ],
        note: tr("success.legacy.note")
      };
    }

    return {
      icon: "info",
      title: tr("success.unknown.title"),
      subtitle: tr("success.unknown.subtitle"),
      rows: [orderRow],
      actions: [
        actionBtn(tr("success.contactSupport"), { variant: "primary", href: "/support" }),
        actionBtn(tr("success.backHome"), { variant: "secondary", href: "/" })
      ]
    };
  }

  function startCountdown() {
    clearCountdown();
    const tick = () => {
      const valueEl = document.getElementById("sxCountdownValue");
      if (!valueEl) return;
      const exp = expiryMs(order);
      if (exp === null) { valueEl.textContent = "--:--"; return; }
      const remaining = Math.max(0, Math.ceil((exp - Date.now()) / 1000));
      valueEl.textContent = formatRemaining(remaining);
      if (remaining <= 0 && !expiryRefreshTriggered) {
        expiryRefreshTriggered = true;
        if (!document.hidden) void load(false);
      }
    };
    tick();
    countdownTimer = setInterval(tick, 500);
  }

  function scheduleForState(state) {
    clearPoll();
    if (retrying) return;
    const delays = {
      waiting: 3000,
      scanned: 3000,
      preparing: 2000,
      expired_confirming: 10000,
      expired: 15000,
      confirming: 10000,
      held: 30000
    };
    const ms = delays[state];
    if (!ms) return;
    pollTimer = setTimeout(() => {
      pollTimer = 0;
      if (!document.hidden) void load(false);
    }, ms);
  }

  function renderOrder(o, opts = {}) {
    const state = stateOf(o);
    viewMode = "order";
    lastStandalone = null;
    const key = [
      state,
      o.id || "",
      o.status || "",
      o.attemptStatus || "",
      o.providerStatus || "",
      o.monitoringGap ? 1 : 0,
      expiryMs(o) || 0,
      safeHttpsUrl(o.checkoutUrl) || "",
      o.paymentId || "",
      o.periodEnd || "",
      o.subscription?.active ? 1 : 0,
      o.subscription?.expiresAt || 0,
      retrying ? 1 : 0,
      retryError ? retryError.key + "|" + (retryError.en || "") : ""
    ].join("|");
    if (key === lastKey && !opts.force) {
      scheduleForState(state);
      return;
    }
    const previousState = currentState;
    lastKey = key;
    currentState = state;
    expiryRefreshTriggered = false;
    clearTimers();
    currentMetaKey = STATE_META[state] || "success.meta.title";
    applyTitle();
    renderCard(buildSpec(o, state));
    if (state === "waiting" || state === "scanned") startCountdown();
    scheduleForState(state);
    if (previousState && previousState !== state && state === "paid") {
      requestAnimationFrame(() => {
        const title = document.getElementById("sxTitle");
        if (title) title.focus({ preventScroll: true });
      });
    }
  }

  function rerenderForLanguage() {
    localizeStaticLinks();
    if (!paymentReady) return;
    if (noticeKey) applyNotice();
    if (viewMode === "order" && order) {
      renderOrder(order, { force: true });
      return;
    }
    if (viewMode === "standalone" && lastStandalone && typeof lastStandalone.rerender === "function") {
      lastStandalone.rerender();
      return;
    }
    if (viewMode === "loading") {
      const keepBusy = true;
      renderLoading();
      if (keepBusy && card) card.setAttribute("aria-busy", "true");
    }
  }

  async function load(showLoading) {
    if (!orderId || !ORDER_RE.test(orderId)) {
      renderInvalid();
      return;
    }
    if (busy) return;
    busy = true;
    if (showLoading && !order) {
      setNotice("");
      lastKey = "loading";
      currentState = "";
      renderLoading();
    }
    try {
      const res = await fetch("/api/subscription/orders/" + encodeURIComponent(orderId), {
        credentials: "same-origin",
        cache: "no-store",
        headers: { Accept: "application/json" }
      });
      let data = null;
      try { data = await res.json(); } catch {}
      busy = false;
      if (res.status === 401) {
        clearTimers();
        setNotice("");
        renderSignedOut();
        return;
      }
      if (res.status === 404) {
        clearTimers();
        setNotice("");
        renderNotFound();
        return;
      }
      if (!res.ok || !data || typeof data !== "object") {
        throw Object.assign(new Error(data?.error || "We could not check this payment right now."), {
          status: res.status,
          serverMessage: typeof data?.error === "string" ? data.error : ""
        });
      }
      order = data;
      retryError = null;
      setNotice("");
      renderOrder(order, { force: showLoading });
    } catch (error) {
      busy = false;
      if (order) {
        setNotice("success.notice.connection");
        clearPoll();
        pollTimer = setTimeout(() => {
          pollTimer = 0;
          if (!document.hidden) void load(false);
        }, 5000);
      } else {
        showNetworkError(error?.serverMessage || "", error?.status || 0);
      }
    }
  }

  function retryErrorSpec(status, serverMessage) {
    let key = "success.retry.failed";
    if (status === 429) key = "success.retry.rateLimited";
    else if (status === 503) key = "success.retry.unavailable";
    return { key, en: serverMessage || "" };
  }

  async function startRetry() {
    if (retrying || busy || !order || !order.id) return;
    retrying = true;
    retryError = null;
    // Reserve the checkout tab on the click so popup blockers allow it.
    let popup = null;
    try {
      popup = window.open("about:blank", "_blank");
      if (popup) { try { popup.opener = null; } catch {} }
    } catch {}
    renderOrder(order, { force: true });
    try {
      const res = await fetch("/api/subscription/orders", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ orderId: order.id }),
        ...(typeof AbortSignal !== "undefined" && AbortSignal.timeout ? { signal: AbortSignal.timeout(70000) } : {})
      });
      let data = null;
      try { data = await res.json(); } catch {}
      if (res.status === 401) {
        if (popup) { try { popup.close(); } catch {} }
        retrying = false;
        clearTimers();
        renderSignedOut();
        return;
      }
      if (!res.ok || !data || typeof data !== "object") {
        throw Object.assign(new Error(data?.error || "We couldn't start a new secure checkout. Please try again."), {
          status: res.status,
          serverMessage: typeof data?.error === "string" ? data.error : ""
        });
      }
      retrying = false;
      setNotice("");
      order = data;
      const url = safeHttpsUrl(data.checkoutUrl);
      if (popup && url) {
        try { popup.location.href = url; } catch { try { popup.close(); } catch {} }
      } else if (popup) {
        try { popup.close(); } catch {}
      }
      if (!url) retryError = { key: "success.retry.noLink" };
      renderOrder(order, { force: true });
    } catch (error) {
      if (popup) { try { popup.close(); } catch {} }
      retrying = false;
      retryError = retryErrorSpec(error?.status, error?.serverMessage || "");
      renderOrder(order, { force: true });
      if (error?.status === 409) {
        clearPoll();
        pollTimer = setTimeout(() => {
          pollTimer = 0;
          if (!document.hidden) void load(false);
        }, 3000);
      }
    }
  }

  function startPaymentPage() {
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        clearPoll();
        return;
      }
      if (order && !busy) void load(false);
    });
    window.addEventListener("focus", () => {
      if (!document.hidden && order && !busy) void load(false);
    });
    if (!orderId || !ORDER_RE.test(orderId)) {
      renderInvalid();
    } else {
      renderLoading();
      void load(true);
    }
  }

  /* If the shared i18n module itself cannot load (e.g. first visit offline
     before the service worker cached it), show a minimal English-only notice
     instead of a blank card. All normal rendering uses the shared dictionary. */
  function renderModuleFailure() {
    if (!card) return;
    card.setAttribute("aria-busy", "false");
    card.replaceChildren();
    card.append(h("div", { class: "sx-hero" },
      icon("error"),
      h("h1", { class: "sx-title", id: "sxTitle", tabindex: "-1" }, "Payment status unavailable"),
      h("p", { class: "sx-sub" }, "We couldn't load the payment status page. Please check your connection and try again.")
    ));
    card.append(h("div", { class: "sx-actions" },
      h("a", { class: "sx-btn sx-btn--primary", href: "/?view=profile" }, "Open profile"),
      h("a", { class: "sx-btn sx-btn--secondary", href: "/" }, "Back to SdabNovel")
    ));
  }

  async function boot() {
    try {
      const [, pageI18n] = await Promise.all([
        import("/i18n/index.mjs"),
        import("/i18n/page.mjs")
      ]);
      i18n = pageI18n;
      i18n.initPageI18n();
      activeLang = typeof i18n.getLanguage === "function" ? i18n.getLanguage() : activeLang;
      i18n.onLanguageChange(next => {
        activeLang = next || (typeof i18n.getLanguage === "function" ? i18n.getLanguage() : activeLang);
        rerenderForLanguage();
      });
      localizeStaticLinks();
      if (isLegalPage) {
        paymentReady = false;
        return;
      }
      paymentReady = true;
      startPaymentPage();
    } catch (error) {
      if (isLegalPage) return; // static English fallback stays readable
      renderModuleFailure();
    }
  }

  void boot();
})();
