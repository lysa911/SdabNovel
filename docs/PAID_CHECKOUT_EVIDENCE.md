# Paid Checkout Evidence & Operations Runbook

Local/staging readiness notes for SdabNovel's **$2.00 USD / month** manually renewed pass and coin wallet. Live deployment and production payment settings are intentionally untouched.

## 1. Current Admin Portal & Staff Tooling

### Live Directus admin portal
- URL: `https://admin.sdabnovel.com/` (redirects `302` to `./admin`; nginx 1.26.3 in front of Directus 12.8.0).
- Access: password-protected Directus with nginx `/auth/login` rate limiting and HSTS/CSP headers (`docs/PRODUCTION_DEPLOY.md`, `docs/nginx-sdabnovel.conf.example`).
- Collections provisioned by `scripts/setup-directus.mjs`:
  - `sdab_novels`: `slug`, `title`, `author`, `description`, `tags`, `color`, `cover` (file), `book_price` (integer coins, nullable; `0` = free, blank = no bundle), `status` (`draft`/`published`/`archived`).
  - `sdab_chapters`: `novel` (M2O → `sdab_novels`), `number`, `title`, `duration` (seconds), `price` (integer coins, default `10`; `0` = free), `audio` (file), `has_text`, `transcript`, `status`.
- Admin scripts: `scripts/setup-directus.mjs`, `scripts/import-novel.mjs`, `scripts/directus-admin.mjs`.

### What is NOT in Directus (app SQLite + staff CLI)
Users, sessions, wallets, coin top-up orders/claims, subscription passes/orders/claims, and refund/recovery audits live in the app SQLite DB (`DB_PATH`), not Directus. Staff use `server/payway-review.mjs`:

```bash
node server/payway-review.mjs summary          # read-only counts (users, sessions, passes, pending claims, recent audit)
node server/payway-review.mjs list             # pending coin top-up claims
node server/payway-review.mjs approve <orderId> <txnRef> <amountCents> "<reviewer>" "<note>" --merchant-verified
node server/payway-review.mjs reject <orderId> <txnRef> 0 "<reviewer>" "<note>"
node server/payway-review.mjs sub-list         # pending Monthly Pass claims
node server/payway-review.mjs sub-approve <orderId> <txnRef> 200 "<reviewer>" "<note>" --merchant-verified
node server/payway-review.mjs sub-reject <orderId> <txnRef> 0 "<reviewer>" "<note>"
node server/payway-review.mjs sub-refund <orderId> "<reviewer>" "<reason>" --confirm-refund
```

## 2. Local Sandbox Mode

```bash
PAYWAY_SANDBOX_ENABLED=true node server/index.mjs
```

- Refused when `NODE_ENV=production`; `POST /api/subscription/orders/:id/sandbox-settle` returns `404` outside sandbox mode.
- Default unconfigured mode remains `disabled` (`503` for top-up/pass creation).

## 3. Simple Refund Policy (Local `refund.html` / `/refund`)

- **Monthly Pass ($2.00 USD):** manually renewed, no auto-renewal. Refund requests accepted within 7 days for duplicate charges, failed access after payment, or billing errors. Approved refunds return via the original ABA PayWay / bank method after staff verification and **immediately revoke the active pass** (no pro-rata for partial months).
- **Coins & permanent purchases:** 100 coins = $1.00 USD; non-refundable once used, except duplicate/failed-credit charges verified in the portal. Refunding a pass never deducts coin balances or removes permanent chapter/novel purchases.

## 4. Paid Catalog & Pricing Policy

- Monthly Pass unlocks **all playable books and chapters** while active; free chapters remain free.
- Permanent alternatives remain separate: paid chapters can be unlocked permanently with coins (`price` coins), and whole novels when `bookPrice` is configured.
- `GET /api/subscription` exposes `subscriptionPlan.pricingPolicy`, `subscriptionPlan.refundPolicy`, and per-book `eligibleBooks` (`includedInPass`, `bookPrice`, `minPaidChapterPrice`, `maxPaidChapterPrice`).
- `GET /api/books/:slug/access` exposes `passEligible`, `passActive`, `passExpiresAt`, and per-chapter `viaPass`.

## 5. Account Recovery (Local Staff CLI)

Self-service email reset requires an email delivery provider in production. Until then, staff with server access can run:

```bash
node scripts/recover-account.mjs reset-password <email> <new-password> "<reviewer>" "<note>" --confirm
node scripts/recover-account.mjs revoke-sessions <email> "<reviewer>" "<note>" --confirm
```

Password resets use scrypt with a fresh salt, revoke all active sessions, and write to append-only `account_recovery_audit`.

## 6. Held Items & Production Evidence Checklist

**Held by request:** Production payment adapter configuration, live deployment, and live merchant account setup remain unchanged.

**Required evidence before enabling paid checkout in production:**
1. Confirm actual deployed payment adapter and environment variables on the host (`PAYWAY_SANDBOX_ENABLED` unset, `NODE_ENV=production`, chosen mode mutually exclusive).
2. Complete one real end-to-end ABA PayWay merchant test settlement for `$2.00 USD` (`200` cents) with canonical transaction ID, exact merchant identity, currency, verified receipt/settlement, and server-side access activation.
3. Confirm operational refund execution for a live/sandbox-bridged order via `payway-review.mjs sub-refund` and verify pass revocation while coin balance/permanent purchases remain intact.
4. Confirm legal/support pages (`/terms`, `/privacy`, `/refund`, `/support`) and a monitored support mailbox (replace placeholder `support@sdabnovel.com` if different) are live before accepting payments.
5. Confirm scheduled WAL-safe SQLite backups + offsite retention, payment-failure logging/alerting, and a rehearsed restore/rollback on staging or production host.
6. Confirm licensed commercial catalog content is loaded and approved before promoting paid acquisitions.
