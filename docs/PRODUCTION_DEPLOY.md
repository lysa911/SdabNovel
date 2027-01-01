# Production Deployment Runbook

Target host: `77.90.35.238` · Stack directory: `/opt/sdabnovel` · Domains: `sdabnovel.com`, `admin.sdabnovel.com`

## 1. Architecture

| Service | Container port | Host binding | Notes |
| --- | --- | --- | --- |
| `app` (Node 24 + SQLite) | 4176 | `127.0.0.1:4176` | Public site/API, SQLite at `/data/sdabnovel.sqlite`, local media volume at `/media` |
| `directus` (12.8.0) | 8055 | `127.0.0.1:8056` | Admin portal at `admin.sdabnovel.com`; storage `local` on `directus-uploads` volume (R2 via `compose.r2.yml` once valid credentials are supplied) |
| `postgres` (16) | 5432 | internal | Directus database on `directus-db` volume |

The old `payway-bridge` service and `compose.payway.yml` have been removed. Payments now go directly from `app` to KHQRPay (`https://khqrpay.dev`) using the official Node SDK. No separate payment container runs on the host.

Compose files:
- `compose.yml` — base stack (health checks, volumes, `MEDIA_DIR=/media`, `TRUST_PROXY=true`, `NODE_ENV=production`, KHQRPay env passthrough).
- `compose.prod.yml` — publishes Directus on `127.0.0.1:8056` (8055 is already bound on the host).
- `compose.r2.yml` — optional Directus R2 storage override (requires valid R2 credentials).

> The previous `/opt/sdabnovel/compose.prod.yml` was an untracked full copy of the stack. The repository tracks a minimal `compose.prod.yml`; deploying replaces that untracked file. Volume names are unchanged, so existing SQLite/Postgres/Directus data is preserved.

## 2. Required `.env` changes on the server

Keep existing Directus/Postgres/APP_ORIGIN values. Remove the old `PAYMENT_BRIDGE_*` / `PAYWAY_*` variables and add:

```dotenv
APP_ORIGIN=https://sdabnovel.com
NODE_ENV=production
TRUST_PROXY=true

# KHQRPay — server-only secrets, never commit or paste real values into chat/logs.
# Production AND staging require a live key (kp_live_...).
KHQRPAY_SECRET_KEY=kp_live_...
# Entire signing secret from the KHQRPay webhook endpoint, including the whsec_ prefix.
KHQRPAY_WEBHOOK_SECRET=whsec_...
# Optional:
# KHQRPAY_BASE_URL=https://khqrpay.dev
# KHQRPAY_STORE_ID=

# Staging hosts only (production defaults to production):
# APP_ENV=staging
```

Notes:
- Staging (`APP_ENV=staging`) also refuses `kp_test_...` keys and ignores all non-live webhook events (`livemode !== true`).
- Register the webhook URL `https://sdabnovel.com/api/payment/khqrpay/webhook` in the KHQRPay dashboard and subscribe to `payment.completed`, `payment.scanned`, `payment.expired`, `payment.failed`.
- In KHQRPay **Store settings**, set both **Success URL** and **Failure URL** to `https://sdabnovel.com/payment/success`. KHQRPay appends `status=success|failed`, `payment_id` and `reference_id`; our `/payment/success` page accepts `reference_id` as the order id and confirms status from our backend (the redirect itself never fulfils).
- Never commit `.env`, never pass real keys on the command line or in chat, and never expose them to the browser. The webhook secret is required for the webhook endpoint to accept events; without it the endpoint answers `400`.
- Pricing is server-enforced at `$2.00 USD` per Monthly Pass. No coin or legacy payment env vars exist.

## 3. Deploy steps (after merge to `main` and push)

```bash
cd /opt/sdabnovel
git fetch origin && git checkout main && git pull --ff-only

# 1) Build the new app image first (uses package-lock.json + npm ci for the khqrpay SDK).
docker compose -f compose.yml -f compose.prod.yml build

# 2) WAL-safe SQLite backup before touching the running app container.
docker compose -f compose.yml -f compose.prod.yml \
  run --rm --no-deps app node scripts/backup.mjs --out-dir /data/backups
# (optional Postgres dump, run on host with Docker CLI)
docker compose -f compose.yml -f compose.prod.yml exec -T postgres \
  pg_dump -U directus --clean --if-exists directus > /opt/sdabnovel/backups/directus-$(date +%F-%H%M).sql

# 3) Apply the updated stack. --remove-orphans retires the old payway-bridge container.
docker compose -f compose.yml -f compose.prod.yml up -d --build --remove-orphans

# 4) Verify health and run the isolated restore drill inside the app image.
docker compose -f compose.yml -f compose.prod.yml ps
docker compose -f compose.yml -f compose.prod.yml exec app node scripts/restore-drill.mjs
curl -fsS https://sdabnovel.com/api/health
docker compose -f compose.yml -f compose.prod.yml exec app node server/khqrpay-review.mjs summary
```

Do **not** pass `-f compose.payway.yml`; that file was deleted. Existing SQLite data (legacy wallet/entitlement/top-up/subscription rows, users/sessions) is preserved read-only; `khqrpay_*` tables are never deleted or dropped.

Directus stays on local storage (`directus-uploads`) until valid R2 credentials are configured. When they are available, add `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_ENDPOINT` to `.env`, layer `-f compose.r2.yml`, and migrate existing files before uploading new media.

## 4. Nginx

Replace `/etc/nginx/conf.d/sdabnovel.conf` with `docs/nginx-sdabnovel.conf.example` (keeps TLS/ACME blocks, adds `limit_req` zones for auth/API/admin login and HSTS/nosniff headers, proxies `X-Real-IP`/`X-Forwarded-For`/`X-Forwarded-Proto` for app rate limiting). Then:

```bash
nginx -t && systemctl reload nginx
```

Admin portal remains publicly reachable (password-protected Directus + login rate limit; no IP allow-list). The KHQRPay webhook is served at `POST /api/payment/khqrpay/webhook` through the existing `/api/` proxy. The app processes it before its own rate limiter and Origin check, and verifies the raw-body signature before JSON parsing. If Nginx `limit_req` ever throttles provider retries, add a dedicated `location = /api/payment/khqrpay/webhook` block without `limit_req` while keeping TLS and proxy headers.

## 5. Cloudflare / firewall for KHQRPay webhooks

KHQRPay calls from varying locations with no fixed IP list. If Cloudflare is in front of `sdabnovel.com`:

1. Add a firewall rule that **skips** remaining rules for `POST /api/payment/khqrpay/webhook`, for example expression `(http.request.uri.path eq "/api/payment/khqrpay/webhook" and http.request.method eq "POST")`. The app still verifies every signature, so unsigned requests are rejected `400` even if they bypass Cloudflare rules.
2. If the KHQRPay delivery log shows "Blocked by your firewall" (typically HTTP 403 / Cloudflare challenge), check the rule and turn off **Bot Fight Mode** — Cloudflare's free Bot Fight Mode cannot be skipped by any rule.
3. Use **Resend** in the KHQRPay dashboard after fixing the firewall to re-deliver missed events. Webhook events may arrive twice or out of order; the app deduplicates by event ID and handles late completion.

For staging, register `https://<staging-domain>/api/payment/khqrpay/webhook` in the dashboard (or use a separate store/webhook endpoint) and keep `APP_ENV=staging` with a live key.

## 6. Payment verification and operations (live)

Flow:
1. Reader opens the Monthly Pass sheet → `POST /api/subscription/orders` → `app` creates a KHQRPay payment (`$2.00 USD`, idempotency key `sdab_sub_<orderId>_a<attempt>`) and returns `checkout_url`, `qr_string`, `qr_svg_url`, `expires_at`.
2. The browser opens `checkout_url` for the KHQRPay checkout page and navigates to `/payment/success?order=<orderId>`. With KHQRPay Store settings Success/Failure URLs set to `https://sdabnovel.com/payment/success`, the hosted checkout redirects back 2.5 seconds after payment ends with `status`, `payment_id` and `reference_id` appended; the success page accepts `reference_id`, polls only our backend and shows status once the webhook has been verified. (Checkouts opened more than 10 minutes after the payment ended stay on khqrpay.dev.)
3. KHQRPay delivers signed events to `POST /api/payment/khqrpay/webhook`. Only a verified `payment.completed` (`status: "paid"`, matching reference/order/amount, live mode) grants the one-month pass. Redirects, polling, and customer claims never fulfil.
4. `wallet_ledger`, `khqrpay_order_audit`, `topup_review_audit`, and `subscription_audit` are append-only (`BEFORE UPDATE/DELETE` triggers abort). Historical top-up and subscription rows are preserved read-only.

Operator CLI (trusted host only; opens SQLite with `DB_PATH` and no payment keys):

```bash
cd /opt/sdabnovel
docker compose -f compose.yml -f compose.prod.yml exec app node server/khqrpay-review.mjs summary
docker compose -f compose.yml -f compose.prod.yml exec app node server/khqrpay-review.mjs flags open
docker compose -f compose.yml -f compose.prod.yml exec app node server/khqrpay-review.mjs orders pending
docker compose -f compose.yml -f compose.prod.yml exec app node server/khqrpay-review.mjs resolve-flag <flagId> <reviewer> "Checked against KHQRPay delivery log"
docker compose -f compose.yml -f compose.prod.yml exec app node server/khqrpay-review.mjs hold <orderId> <reviewer> "Hold for manual review" --confirm
docker compose -f compose.yml -f compose.prod.yml exec app node server/khqrpay-review.mjs release <orderId> <reviewer> "Cleared to proceed" --confirm
docker compose -f compose.yml -f compose.prod.yml exec app node server/khqrpay-review.mjs cancel <orderId> <reviewer> "Cancelled at customer request" --confirm
docker compose -f compose.yml -f compose.prod.yml exec app node server/khqrpay-review.mjs refund <orderId> <reviewer> "Refund approved and returned via KHQRPay/ABA" --confirm-refund
```

- `refund` records the refund and immediately revokes the active pass; it does **not** move money. Process the actual refund through KHQRPay/ABA first, then record it. Legacy coin tables remain read-only and prior permanent entitlements stay honored read-only and are not modified by refunds.
- `paid_without_webhook` means a 70-minute re-read (or create response) saw `paid` but no verified `payment.completed` event has arrived yet; the order is **not** fulfilled until a valid signed webhook completes. Check the KHQRPay delivery log and use Resend if needed.
- `monitoring_gap` events make the attempt `unknown` and block replacement checkouts rather than auto-expiring or auto-fulfilling. Resolve through KHQRPay/dashboard review.
- The 70-minute worker re-reads `GET /v1/payments/:id` about 70 minutes after `expires_at` and marks an attempt expired only when it is still `expired` and `monitoring_gap` is not true.

## 7. Backups & recovery

- Online SQLite snapshot: `scripts/backup.mjs` uses `VACUUM INTO` + `PRAGMA integrity_check`; safe while WAL writers are active. Output includes `manifest.json`.
- Restore drill: `node scripts/restore-drill.mjs` (or inside container `docker compose exec app node scripts/restore-drill.mjs`) proves backup → corruption → restore → login/subscription/Monthly-Pass order verification in a temp directory, including `khqrpay_orders` and `khqrpay_attempts`.
- Restore procedure: stop `app`, copy chosen `sdabnovel.sqlite` to `/data/sdabnovel.sqlite` (remove `-wal`/`-shm`), `docker compose -f compose.yml -f compose.prod.yml up -d app`, check `/api/health` and `node server/khqrpay-review.mjs summary`.

## 8. Rollback

1. `git checkout <previous-commit>` in `/opt/sdabnovel` (the old commit contains the removed PayWay bridge files).
2. Restore the pre-deploy SQLite backup (Section 7) if schema/data changed. New `khqrpay_*` tables are additive; old code ignores them, but any pass/order records created only in the new schema would not be understood by the old code, so restore the backup for a clean rollback.
3. `docker compose -f compose.yml -f compose.prod.yml up -d --build --remove-orphans`.
4. If rolling back specifically to the pre-KHQRPay release, recover `compose.payway.yml` from that commit and follow its runbook; do not mix old `PAYMENT_BRIDGE_*` variables into the new stack.
