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

  let order = null;
  let lastKey = "";
  let currentState = "";
  let busy = false;
  let retrying = false;
  let retryError = "";
  let pollTimer = 0;
  let countdownTimer = 0;
  let expiryRefreshTriggered = false;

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

  function actionBtn(label, opts = {}) {
    const variant = opts.variant || "primary";
    const cls = "sx-btn sx-btn--" + variant;
    if (opts.href) {
      const attrs = { class: cls, href: opts.href };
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

  function formatDate(ms) {
    if (!Number.isFinite(ms)) return "—";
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

  function supportNote(text) {
    const p = h("p", { class: "sx-note" });
    if (text) p.append(document.createTextNode(text + " "));
    p.append(h("a", { href: "/support" }, "Contact support"));
    p.append(document.createTextNode("."));
    return p;
  }

  function setNotice(text) {
    if (!noticeEl) return;
    if (text) {
      noticeEl.textContent = text;
      noticeEl.hidden = false;
    } else {
      noticeEl.textContent = "";
      noticeEl.hidden = true;
    }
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

  function renderStandalone(key, spec, title) {
    clearTimers();
    lastKey = key;
    currentState = "meta";
    document.title = title || "Payment status — SdabNovel";
    renderCard(spec);
  }

  function renderLoading() {
    card.setAttribute("aria-busy", "true");
    card.replaceChildren(h("div", { class: "sx-loading", role: "status" },
      h("span", { class: "sx-spinner", "aria-hidden": "true" }),
      h("p", null, "Checking your payment…")
    ));
  }

  function renderInvalid() {
    renderStandalone("invalid", {
      icon: "info",
      title: "Payment link incomplete",
      subtitle: "This page needs an order reference. Open your pass again from your profile to check a payment.",
      actions: [
        actionBtn("Open profile", { variant: "primary", href: "/?view=profile" }),
        actionBtn("Back to SdabNovel", { variant: "secondary", href: "/" })
      ]
    }, "Payment link incomplete — SdabNovel");
  }

  function renderNetworkError(message) {
    renderStandalone("network", {
      icon: "error",
      title: "Couldn't check your payment",
      subtitle: "Check your connection and try again. If you already paid, your pass will still activate once KHQRPay confirms it.",
      inlineError: message || "We could not check this payment right now.",
      actions: [
        actionBtn("Try again", { variant: "primary", onClick: () => void load(true) }),
        actionBtn("Back to SdabNovel", { variant: "secondary", href: "/" })
      ],
      note: supportNote("Still having trouble?")
    }, "Payment status — SdabNovel");
  }

  function renderSignedOut() {
    order = null;
    renderStandalone("signed-out", {
      icon: "info",
      title: "Sign in to view this payment",
      subtitle: "This payment is linked to your SdabNovel account. Sign in with the same account to see its status.",
      actions: [
        actionBtn("Sign in", { variant: "primary", href: "/?view=profile" }),
        actionBtn("Back to SdabNovel", { variant: "secondary", href: "/" })
      ],
      note: "After signing in, open this payment link again or check your pass in Profile."
    }, "Sign in — SdabNovel");
  }

  function renderNotFound() {
    order = null;
    renderStandalone("not-found", {
      icon: "info",
      title: "Order not found",
      subtitle: "We couldn't find this order for your account. Make sure you're signed in to the account that started the checkout.",
      actions: [
        actionBtn("Open profile", { variant: "primary", href: "/?view=profile" }),
        actionBtn("Contact support", { variant: "secondary", href: "/support" })
      ]
    }, "Order not found — SdabNovel");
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

  const STATE_TITLES = {
    paid: "Payment complete — SdabNovel",
    waiting: "Complete your payment — SdabNovel",
    scanned: "Confirm your payment — SdabNovel",
    preparing: "Preparing your payment — SdabNovel",
    expired_confirming: "Payment expired — SdabNovel",
    expired: "Payment expired — SdabNovel",
    confirming: "Confirming your payment — SdabNovel",
    held: "Payment under review — SdabNovel",
    cancelled: "Order cancelled — SdabNovel",
    refunded: "Payment refunded — SdabNovel",
    legacy: "Order status — SdabNovel",
    unknown: "Payment status — SdabNovel"
  };

  function statusBadgeFor(o, state) {
    switch (state) {
      case "paid": return badge("Active", "ok");
      case "waiting": return badge("Waiting for payment", "info");
      case "scanned": return badge("QR scanned", "info");
      case "preparing": return badge("Preparing", "info");
      case "expired_confirming": return badge("Final check pending", "warn");
      case "expired": return badge("Expired", "warn");
      case "confirming": return badge("Confirming", "info");
      case "held": return badge("Under review", "warn");
      case "cancelled": return badge("Cancelled", "muted");
      case "refunded": return badge("Refunded", "muted");
      default: return badge(o.status === "paid" ? "Paid" : String(o.status || "Pending"), "muted");
    }
  }

  function checkStatus() {
    if (busy || retrying) return;
    setNotice("");
    void load(false);
  }

  function buildSpec(o, state) {
    const idNode = h("span", { class: "sx-mono" }, o.id || "—");
    const amount = amountLabel(o);
    const orderRow = ["Order ID", idNode];
    const amountRow = ["Amount", amount];

    if (state === "paid") {
      const end = o.subscription?.active && Number.isFinite(o.subscription.expiresAt)
        ? o.subscription.expiresAt
        : (Number.isFinite(o.periodEnd) ? o.periodEnd : o.subscription?.expiresAt);
      return {
        icon: "success",
        title: "You're all set.",
        subtitle: "Your SdabNovel Monthly Pass is active.",
        rows: [
          ["Plan", "SdabNovel Monthly Pass"],
          amountRow,
          ["Status", badge("Active", "ok")],
          ["Active until", end ? formatDate(end) : "1 calendar month"],
          orderRow
        ],
        actions: [
          actionBtn("Start reading", { variant: "primary", href: "/" }),
          actionBtn("View pass in profile", { variant: "secondary", href: "/?view=profile" })
        ],
        note: "Manual renewal — your pass ends on this date unless you renew."
      };
    }

    if (state === "waiting" || state === "scanned") {
      const checkout = safeHttpsUrl(o.checkoutUrl);
      const scanned = state === "scanned";
      const countdown = h("div", { class: "sx-countdown", id: "sxCountdown" },
        h("span", { class: "sx-countdown-label" }, "QR expires in"),
        h("strong", { id: "sxCountdownValue" }, "--:--")
      );
      const actions = [];
      if (checkout) actions.push(actionBtn("Open secure checkout", { variant: "primary", href: checkout, newTab: true }));
      actions.push(actionBtn("Check status", { variant: "secondary", onClick: checkStatus }));
      return {
        icon: "waiting",
        title: scanned ? "Confirm your payment" : "Complete your payment",
        subtitle: scanned
          ? "Your payment request was scanned. Confirm " + amount + " in your banking app to activate your pass."
          : "Open the secure KHQRPay checkout and scan the QR with any Cambodian banking app.",
        extra: countdown,
        rows: [
          amountRow,
          orderRow,
          ["Status", statusBadgeFor(o, state)]
        ],
        actions,
        note: "This page updates automatically once KHQRPay confirms your payment. You can close the checkout tab after paying."
      };
    }

    if (state === "preparing") {
      return {
        icon: "waiting",
        title: "Preparing your payment",
        subtitle: "Creating a secure KHQRPay checkout. This only takes a moment.",
        rows: [amountRow, orderRow, ["Status", statusBadgeFor(o, state)]],
        actions: [actionBtn("Check status", { variant: "secondary", onClick: checkStatus })],
        note: "This page updates automatically."
      };
    }

    if (state === "expired_confirming") {
      return {
        icon: "expired",
        title: "This payment request has expired",
        subtitle: "We're finishing a final confirmation check with KHQRPay. If you already paid, your pass will activate automatically — please don't pay again while this check is running.",
        rows: [amountRow, orderRow, ["Status", statusBadgeFor(o, state)]],
        actions: [actionBtn("Check status", { variant: "secondary", onClick: checkStatus })],
        note: supportNote("You can start a new payment here once this attempt is closed.")
      };
    }

    if (state === "expired") {
      return {
        icon: "expired",
        title: "This payment request expired",
        subtitle: "No pass was activated from this attempt. If you already paid, don't pay again — we may still confirm it automatically.",
        rows: [amountRow, orderRow, ["Status", statusBadgeFor(o, state)]],
        inlineError: retryError || null,
        actions: [
          actionBtn(retrying ? "Starting new payment…" : "Try again · " + amount, { variant: "primary", onClick: () => void startRetry(), disabled: retrying }),
          actionBtn("Check status", { variant: "secondary", onClick: checkStatus })
        ],
        note: supportNote("Only start a new payment if you did not complete the previous one. Need help?")
      };
    }

    if (state === "confirming") {
      return {
        icon: "confirming",
        title: "We're confirming your payment",
        subtitle: "KHQRPay is still confirming this payment with the bank. Please don't pay again — this page updates automatically once it's verified.",
        rows: [amountRow, orderRow, ["Status", statusBadgeFor(o, state)]],
        actions: [actionBtn("Check status", { variant: "secondary", onClick: checkStatus })],
        note: supportNote("It can take a little while — keep this order ID handy.")
      };
    }

    if (state === "held") {
      return {
        icon: "held",
        title: "Payment under review",
        subtitle: "Our team is reviewing this order before it is confirmed. Please don't start another payment.",
        rows: [amountRow, orderRow, ["Status", statusBadgeFor(o, state)]],
        actions: [
          actionBtn("Check status", { variant: "secondary", onClick: checkStatus }),
          actionBtn("Contact support", { variant: "secondary", href: "/support" })
        ],
        note: "This page updates automatically if the review is completed."
      };
    }

    if (state === "cancelled") {
      return {
        icon: "cancelled",
        title: "Order cancelled",
        subtitle: "This checkout was cancelled and should not be paid. No pass was activated by this order.",
        rows: [amountRow, orderRow, ["Status", statusBadgeFor(o, state)]],
        actions: [
          actionBtn("Back to SdabNovel", { variant: "primary", href: "/" }),
          actionBtn("Contact support", { variant: "secondary", href: "/support" })
        ],
        note: supportNote("If you already paid, contact us with your order ID.")
      };
    }

    if (state === "refunded") {
      const rows = [["Plan", "SdabNovel Monthly Pass"], amountRow, ["Status", statusBadgeFor(o, state)]];
      if (Number.isFinite(o.refundedAt)) rows.push(["Refunded on", formatDate(o.refundedAt)]);
      rows.push(orderRow);
      return {
        icon: "refunded",
        title: "Payment refunded",
        subtitle: "This order was refunded and the Monthly Pass from it is no longer active.",
        rows,
        actions: [
          actionBtn("Back to SdabNovel", { variant: "primary", href: "/" }),
          actionBtn("Refund Policy", { variant: "secondary", href: "/refund" })
        ],
        note: supportNote("Questions about this refund?")
      };
    }

    if (state === "legacy") {
      return {
        icon: "info",
        title: "Older order",
        subtitle: o.status === "pending"
          ? "This order was created with our previous payment provider and can no longer be paid online. Contact support if you already paid."
          : "This order uses our previous payment records.",
        rows: [["Plan", "SdabNovel Monthly Pass"], amountRow, orderRow, ["Status", statusBadgeFor(o, state)]],
        actions: [
          actionBtn("Back to SdabNovel", { variant: "primary", href: "/" }),
          actionBtn("Contact support", { variant: "secondary", href: "/support" })
        ],
        note: "Your coin balance and permanent purchases are unchanged."
      };
    }

    return {
      icon: "info",
      title: "Payment status unavailable",
      subtitle: "We couldn't determine the status of this order. Contact support with your order ID and we'll check it for you.",
      rows: [orderRow],
      actions: [
        actionBtn("Contact support", { variant: "primary", href: "/support" }),
        actionBtn("Back to SdabNovel", { variant: "secondary", href: "/" })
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
      retryError || ""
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
    document.title = STATE_TITLES[state] || "Payment status — SdabNovel";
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
        throw Object.assign(new Error(data?.error || "We could not check this payment right now."), { status: res.status });
      }
      order = data;
      retryError = "";
      setNotice("");
      renderOrder(order, { force: showLoading });
    } catch (error) {
      busy = false;
      if (order) {
        setNotice("Connection issue — retrying automatically…");
        clearPoll();
        pollTimer = setTimeout(() => {
          pollTimer = 0;
          if (!document.hidden) void load(false);
        }, 5000);
      } else {
        renderNetworkError(error?.message || "We could not check this payment right now.");
      }
    }
  }

  async function startRetry() {
    if (retrying || busy || !order || !order.id) return;
    retrying = true;
    retryError = "";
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
        throw Object.assign(new Error(data?.error || "We couldn't start a new secure checkout. Please try again."), { status: res.status });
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
      if (!url) retryError = "The new checkout didn't return a secure payment link. Please try again.";
      renderOrder(order, { force: true });
    } catch (error) {
      if (popup) { try { popup.close(); } catch {} }
      retrying = false;
      retryError = error?.message || "We couldn't start a new secure checkout. Please try again.";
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
})();
