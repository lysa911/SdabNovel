# Production Deployment Runbook

Target host: `77.90.35.238` · Stack directory: `/opt/sdabnovel` · Domains: `sdabnovel.com`, `admin.sdabnovel.com`

## 1. Architecture

| Service | Container port | Host binding | Notes |
| --- | --- | --- | --- |
| `app` (Node 24 + SQLite) | 4176 | `127.0.0.1:4176` | Public site/API, SQLite at `/data/sdabnovel.sqlite`, local media volume at `/media` |
| `directus` (12.8.0) | 8055 | `127.0.0.1:8056` | Admin portal at `admin.sdabnovel.com`; storage `local` on `directus-uploads` volume (R2 via `compose.r2.yml` once a valid token is supplied) |
| `postgres` (16) | 5432 | internal | Directus database on `directus-db` volume |
| `payway-bridge` (Node 24 + Chromium) | 4177 | `127.0.0.1:4177` | Internal-only bridge for the existing ABA PayWay Merchant Payment Link (`ABAPAYBF6119852`) |

Compose files:
- `compose.yml` — base stack (health checks, volumes, `MEDIA_DIR=/media`, `TRUST_PROXY=true`, `NODE_ENV=production`).
- `compose.prod.yml` — publishes Directus on `127.0.0.1:8056` (8055 is already bound on the host).
- `compose.payway.yml` — adds `payway-bridge` and enables `PAYWAY_QR_ENABLED=true` on `app`.
- `compose.r2.yml` — optional Directus R2 storage override (requires valid R2 credentials).

> The previous `/opt/sdabnovel/compose.prod.yml` was an untracked full copy of the stack. The repository now tracks a minimal `compose.prod.yml`; deploying replaces that untracked file. Volume names are unchanged, so existing SQLite/Postgres/Directus data is preserved.

## 2. Required `.env` changes on the server

Keep existing Directus/Postgres/APP_ORIGIN values. Add/update:

```dotenv
APP_ORIGIN=https://sdabnovel.com
NODE_ENV=production
TRUST_PROXY=true

# Payments: internal ABA PayWay bridge (payway-qr)
PAYWAY_PAYMENT_LINK=https://link.payway.com.kh/ABAPAYBF6119852
PAYWAY_QR_ENABLED=true
PAYWAY_MANUAL_ENABLED=false
PAYMENT_MERCHANT_ID=sdabnovel
PAYMENT_BRIDGE_TOKEN=<openssl rand -hex 32>
PAYMENT_WEBHOOK_SECRET=<openssl rand -hex 32>
# PAYMENT_BRIDGE_URL / PAYMENT_BRIDGE_STATUS_URL use compose.payway.yml defaults:
#   http://payway-bridge:4177/checkout and http://payway-bridge:4177/status
```

Notes:
- `PAYMENT_BRIDGE_TOKEN` (min 16 chars) authenticates `app` → `payway-bridge`.
- `PAYMENT_WEBHOOK_SECRET` (min 32 chars) signs `payway-bridge` → `app` settlement webhooks.
- `PAYWAY_MANUAL_ENABLED` must stay `false` while `payway-qr` is enabled (mutually exclusive).
- `PAYMENT_MERCHANT_ID` is an internal identifier passed through the bridge; it does not replace the ABA link.

## 3. Deploy steps (after merge to `main` and push)

```bash
cd /opt/sdabnovel
git fetch origin && git checkout main && git pull --ff-only

# 1) Build new images first
docker compose -f compose.yml -f compose.prod.yml -f compose.payway.yml build

# 2) WAL-safe SQLite backup before touching the running app container
docker compose -f compose.yml -f compose.prod.yml -f compose.payway.yml \
  run --rm --no-deps app node scripts/backup.mjs --out-dir /data/backups
# (optional Postgres dump, run on host with Docker CLI)
docker compose -f compose.yml -f compose.prod.yml exec -T postgres \
  pg_dump -U directus --clean --if-exists directus > /opt/sdabnovel/backups/directus-$(date +%F-%H%M).sql

# 3) Apply the updated stack
docker compose -f compose.yml -f compose.prod.yml -f compose.payway.yml up -d --build

# 4) Verify health and run the isolated restore drill inside the app image
docker compose -f compose.yml -f compose.prod.yml -f compose.payway.yml ps
docker compose -f compose.yml -f compose.prod.yml exec app node scripts/restore-drill.mjs
curl -fsS https://sdabnovel.com/api/health
```

Directus stays on local storage (`directus-uploads`) until valid R2 credentials are configured. When they are available, add `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_ENDPOINT` to `.env`, layer `-f compose.r2.yml`, and migrate existing files before uploading new media.

## 4. Nginx

Replace `/etc/nginx/conf.d/sdabnovel.conf` with `docs/nginx-sdabnovel.conf.example` (keeps TLS/ACME blocks, adds `limit_req` zones for auth/API/admin login and HSTS/nosniff headers, proxies `X-Real-IP`/`X-Forwarded-For`/`X-Forwarded-Proto` for app rate limiting). Then:

```bash
nginx -t && systemctl reload nginx
```

Admin portal remains publicly reachable (password-protected Directus + login rate limit; no IP allow-list).

## 5. Payment verification (live)

Automatic path used by `payway-qr` top-ups (USD, dynamic amount from package or custom $1–$100):
1. User picks a package/custom amount → `app` creates an order and calls `payway-bridge /checkout` (idempotency key = order id, 45s timeout).
2. Bridge opens `https://link.payway.com.kh/ABAPAYBF6119852` in headless Chromium, enters the exact USD amount, clicks CONTINUE, captures the dynamic KHQR payload and the checkout session, and stores it in its own SQLite DB.
3. `app` renders the QR locally (`qrImage` data URI) and starts background polling `/status` every 3 s while the QR is live.
4. When ABA reports `approved`, the bridge downloads the PDF receipt (`checkout.payway.com.kh`) and verifies the exact USD amount plus the checkout transaction ID (15-char Order number). Only a verified receipt emits a signed `settled` webhook and causes `app` to credit the wallet atomically. An unverified approval stays at `verifying` (no credit).
5. Fallback: if the QR expires/fails or settlement stays `verifying`, the wallet shows a "Submit for review" form on that order. The customer enters the ABA transaction reference and staff run:

```bash
cd /opt/sdabnovel
docker compose -f compose.yml -f compose.prod.yml exec app \
  node server/payway-review.mjs list
docker compose -f compose.yml -f compose.prod.yml exec app \
  node server/payway-review.mjs approve <orderId> <txnRef> <amountCents> "<reviewer>" "<note>" --merchant-verified
```

`wallet_ledger` and `topup_review_audit` are append-only (`BEFORE UPDATE/DELETE` triggers abort).

## 6. Backups & recovery

- Online SQLite snapshot: `scripts/backup.mjs` uses `VACUUM INTO` + `PRAGMA integrity_check`; safe while WAL writers are active. Output includes `manifest.json`.
- Restore drill: `node scripts/restore-drill.mjs` (or inside container `docker compose exec app node scripts/restore-drill.mjs`) proves backup → corruption → restore → login/order verification in a temp directory.
- Restore procedure: stop `app`, copy chosen `sdabnovel.sqlite` to `/data/sdabnovel.sqlite` (remove `-wal`/`-shm`), `docker compose up -d app`, check `/api/health`.

## 7. Rollback

1. `git checkout <previous-commit>` in `/opt/sdabnovel`.
2. Restore the pre-deploy SQLite backup (Section 6) if schema/data changed.
3. `docker compose -f compose.yml -f compose.prod.yml up -d --build` (omit `compose.payway.yml` to return to the non-QR mode; keep `PAYWAY_QR_ENABLED=false` in `.env`).
