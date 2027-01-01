# Paid Checkout Evidence & Operations Runbook

Local/staging readiness notes for SdabNovel's **$2.00 USD / month** manually renewed Monthly Pass (KHQRPay). Live deployment and production payment settings are intentionally untouched in the local working tree.

## 1. Current Admin Portal & Staff Tooling

### Live Directus admin portal
- URL: `https://admin.sdabnovel.com/` (redirects `302` to `./admin`; nginx 1.26.3 in front of Directus 12.8.0).
- Access: password-protected Directus with nginx `/auth/login` rate limiting and HSTS/CSP headers (`docs/PRODUCTION_DEPLOY.md`, `docs/nginx-sdabnovel.conf.example`).
- Collections provisioned by `scripts/setup-directus.mjs`:
  - `sdab_novels`: `slug`, `title`, `author`, `description`, `tags`, `color`, `cover` (file), `status` (`draft`/`published`/`archived`). Existing Directus instances may still keep the unused legacy `book_price` column.
  - `sdab_chapters`: `novel` (M2O → `sdab_novels`), `number`, `title`, `duration` (seconds), `price` (integer price tier, default `10`; `0` = free, positive = paid, requiring the Monthly Pass; the public API exposes only boolean `paid`), `audio` (file), `has_text`, `transcript`, `status`.
- Admin scripts: `scripts/setup-directus.mjs`, `scripts/import-novel.mjs`, `scripts/directus-admin.mjs`.

### What is NOT in Directus (app SQLite + staff CLI)
Users, sessions, KHQRPay Monthly Pass orders/attempts/flags/audit, preserved legacy wallet/entitlement/top-up/subscription rows, and recovery audits live in the app SQLite DB (`DB_PATH`), not Directus. Staff use `server/khqrpay-review.mjs` (server-only; opens the DB with no API keys):

```bash
node server/khqrpay-review.mjs summary              # read-only counts (users, sessions, passes, flags, legacy rows, recent audit)
node server/khqrpay-review.mjs flags [open|resolved|all]   # review flags (missing_order, amount_mismatch, second_payment, ...)
node server/khqrpay-review.mjs orders [pending|paid|cancelled|held|refunded|all]
node server/khqrpay-review.mjs resolve-flag <flagId> "<reviewer>" "<resolution note>"
node server/khqrpay-review.mjs hold <orderId> "<reviewer>" "<note>" --confirm
node server/khqrpay-review.mjs release <orderId> "<reviewer>" "<note>" --confirm
node server/khqrpay-review.mjs cancel <orderId> "<reviewer>" "<note>" --confirm
node server/khqrpay-review.mjs refund <orderId> "<reviewer>" "<reason>" --confirm-refund
```

`refund` records the refund and revokes the active pass; it does not move money. Complete the actual refund through KHQRPay/ABA first. Legacy rows and permanent entitlements remain read-only. Legacy paid `subscription_orders` rows can still be refunded read-only; legacy top-up claims/rows remain visible in `summary` and are never deleted.

## 2. Payment Configuration (KHQRPay)

- **Disabled (default):** with no `KHQRPAY_SECRET_KEY`, `POST /api/subscription/orders` returns `503`, `GET /api/subscription` reports `paymentsEnabled: false`, `paymentMode: "disabled"` and no `orders` field. Removed routes `GET /api/wallet`, `POST /api/purchases`, `POST /api/wallet/topups`, `/api/wallet/topups/:id/claim`, `/api/payment/webhook` return `404`.
- **Enabled:** set `KHQRPAY_SECRET_KEY` (server-only) and `KHQRPAY_WEBHOOK_SECRET` (full `whsec_...` secret). Production (`NODE_ENV=production`) and staging (`APP_ENV=staging`) require a **live** key (`kp_live_...`); `kp_test_...` keys are only permitted for local development. Staging also ignores all non-live webhook events.
- There is no sandbox-settle route or `PAYWAY_SANDBOX_ENABLED` switch; fulfilment comes only from verified KHQRPay webhooks.
- See [docs/KHQRPAY.md](KHQRPAY.md) for the complete flow, 70-minute expiry re-read semantics, webhook security rules, Cloudflare allow-by-path rule and go-live checklist.

## 3. Simple Refund Policy (Local `refund.html` / `/refund`)

- **Monthly Pass ($2.00 USD):** manually renewed, no auto-renewal. Refund requests accepted within 7 days for duplicate charges, failed access after payment, or billing errors. Approved refunds return via the original payment method after staff verification and **immediately revoke the active pass** (no pro-rata for partial months).
- **Coin wallet removed:** coin UI, `/api/wallet`, `/api/purchases` and coin checkout/purchase policies are removed. Historical wallet/ledger/entitlement/top-up rows remain in SQLite read-only; prior permanent entitlements are honored read-only for access checks.

> Known follow-up (legal pages intentionally left untouched in this change): `refund.html`, `support.html` and `privacy.html` still mention the legacy ABA PayWay Merchant Portal / transaction reference wording. Review and update that copy before live launch to match KHQRPay (Order ID + KHQRPay/ABA payment reference).

## 4. Paid Catalog & Pricing Policy

- Monthly Pass unlocks **all playable books and chapters** while active; free chapters remain free.
- Catalog chapters expose a boolean `paid` flag (no coin prices or whole-novel bundles); legacy permanent entitlements are honored read-only for prior purchasers.
- `GET /api/subscription` exposes `subscriptionPlan.pricingPolicy`, `subscriptionPlan.refundPolicy`, and per-book `eligibleBooks` (`includedInPass`, `chapterCount`, `freeChapterCount`, `paidChapterCount`).
- `GET /api/books/:slug/access` exposes `passEligible`, `passActive`, `passExpiresAt`, and per-chapter `unlocked`/`viaPass` (no coin prices).
- The server always sends `$2.00 USD` with reference `orderId`; client-supplied amount/currency/plan tampering is ignored or rejected (`400` unknown plan).

## 5. Account Recovery (Local Staff CLI)

Self-service email reset requires an email delivery provider in production. Until then, staff with server access can run:

```bash
node scripts/recover-account.mjs reset-password <email> <new-password> "<reviewer>" "<note>" --confirm
node scripts/recover-account.mjs revoke-sessions <email> "<reviewer>" "<note>" --confirm
```

Password resets use scrypt with a fresh salt, revoke all active sessions, and write to append-only `account_recovery_audit`.

## 6. Held Items & Production Evidence Checklist

**Deployment status:** The KHQRPay integration is committed (`34ab4e5`) and deployed to production (`https://sdabnovel.com`); live credentials exist only in the host/local gitignored `.env` (never in git).

**Required evidence before enabling paid checkout on staging/production:**
1. Confirm the deployed image includes `khqrpay@0.1.3` (`npm ci` from `package-lock.json`) and the host `.env` has `KHQRPAY_SECRET_KEY=kp_live_...` plus `KHQRPAY_WEBHOOK_SECRET=whsec_...` (staging also `APP_ENV=staging`), with old `PAYWAY_*`/`PAYMENT_BRIDGE_*` variables removed.
2. Register `https://<domain>/api/payment/khqrpay/webhook` in KHQRPay for `payment.completed`, `payment.scanned`, `payment.expired`, `payment.failed`; set KHQRPay **Store settings** Success URL and Failure URL to `https://<domain>/payment/success`; add the Cloudflare allow-by-path skip rule (and disable Bot Fight Mode if needed); confirm dashboard test deliveries return 2xx and wrong-mode events change nothing.
3. Complete one real end-to-end `$2.00 USD` Monthly Pass payment on staging with a live key: checkout → KHQR scan/pay → verified webhook fulfils → hosted checkout redirects to `/payment/success?...&reference_id=<id>` showing active → paid chapter media/audio Range/transcript/listens unlock, and a second webhook/event does not grant another month.
4. Verify the 70-minute expiry re-read on an abandoned live checkout: `GET /v1/payments/:id` is called, and the attempt is marked expired only if still expired and `monitoring_gap` is not true; `paid`/`monitoring_gap` cases open review flags and never auto-fulfil.
5. Verify operator flows on staging data: `summary`, `flags`, `resolve-flag`, `hold`/`release`/`cancel`, and a recorded `refund --confirm-refund` (actual refund handled in KHQRPay/ABA) that revokes the pass while leaving legacy rows and permanent entitlements read-only.
6. Confirm legal/support pages (`/terms`, `/privacy`, `/refund`, `/support`) are updated for KHQRPay wording and a monitored support mailbox (replace placeholder `support@sdabnovel.com` if different) is live before accepting payments.
7. Confirm scheduled WAL-safe SQLite backups + offsite retention, payment-failure logging/alerting, and a rehearsed restore/rollback (`node scripts/restore-drill.mjs`) on the staging or production host.
8. Confirm licensed commercial catalog content is loaded and approved before promoting paid acquisitions.
