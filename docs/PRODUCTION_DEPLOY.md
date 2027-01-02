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

# Cloudflare Turnstile — optional, dormant until BOTH keys are set.
# Server-only secret; never commit or paste real values into chat/logs.
# TURNSTILE_SITE_KEY=
# TURNSTILE_SECRET_KEY=
# Comma-separated allowed hostnames (defaults to the APP_ORIGIN hostname):
# TURNSTILE_EXPECTED_HOSTNAME=sdabnovel.com,www.sdabnovel.com
# Set false to protect only sign-in/sign-up and leave checkout without a widget:
# TURNSTILE_PROTECT_PAYMENT=true
```

Notes:
- Staging (`APP_ENV=staging`) also refuses `kp_test_...` keys and ignores all non-live webhook events (`livemode !== true`).
- Register the webhook URL `https://sdabnovel.com/api/payment/khqrpay/webhook` in the KHQRPay dashboard and subscribe to `payment.completed`, `payment.scanned`, `payment.expired`, `payment.failed`.
- In KHQRPay **Store settings**, set both **Success URL** and **Failure URL** to `https://sdabnovel.com/payment/success`. KHQRPay appends `status=success|failed`, `payment_id` and `reference_id`; our `/payment/success` page accepts `reference_id` as the order id and confirms status from our backend (the redirect itself never fulfils).
- Never commit `.env`, never pass real keys on the command line or in chat, and never expose them to the browser. The webhook secret is required for the webhook endpoint to accept events; without it the endpoint answers `400`.
- Turnstile stays disabled and no widget script is downloaded when either key is blank. Only `TURNSTILE_SITE_KEY` is exposed to the browser (via `GET /api/session`) when both keys are configured; `TURNSTILE_SECRET_KEY` is server-only. Use Cloudflare's test keys only for local/staging testing.
- Pricing is server-enforced at `$2.00 USD` per Monthly Pass. No coin or legacy payment env vars exist.

## 2.1 Ingest API for Sastra auto-publish

`server/ingest.mjs` exposes a server-to-server upload API so a Sastra instance (desktop or headless VPS server) can push finished novels, Khmer chapter text, KiriTTS WAV voiceover and covers directly into SdabNovel. It uses bearer-token auth instead of browser Origin checks, is idempotent per novel slug/chapter number, and invalidates the CMS cache so newly published chapters appear in `/api/catalog` immediately.

Add to `/opt/sdabnovel/.env` (never commit real values):

```dotenv
# Required to enable the ingest API. Generate with: openssl rand -hex 32
# Use the exact same value as SASTRA_SDABNOVEL_TOKEN on the Sastra host.
INGEST_API_TOKEN=<long-random-secret>

# Directus write access (recommended: a scoped token/role allowed to create/update
# sdab_novels and sdab_chapters and upload files). If DIRECTUS_INGEST_TOKEN is
# empty, DIRECTUS_SETUP_TOKEN is tried, then DIRECTUS_ADMIN_EMAIL +
# DIRECTUS_ADMIN_PASSWORD (lazy login with cached session token).
# DIRECTUS_INGEST_TOKEN=
# DIRECTUS_INGEST_URL=http://directus:8055

# Optional ingest defaults:
# INGEST_DEFAULT_STATUS=published   # published | draft | archived
# INGEST_DEFAULT_PRICE=0            # whole number, 0 = free
# INGEST_MAX_AUDIO_BYTES=104857600  # 100 MB default; max 524288000 (500 MB)
```

Behavior:

- **Modes:** when a Directus write URL and credentials are available the ingest writes Directus directly (`sdab_novels`, `sdab_chapters`, `/files`) and invalidates the in-process CMS cache. Without Directus write credentials it falls back to a local store under `MEDIA_DIR/ingest` (`manifest.json`, `audio/`, `text/`, `covers/`), merged into the catalog alongside Directus novels. `GET /api/ingest/status` reports `mode: "directus" | "local"`. `GET /api/ready` includes `checks.ingest: { configured, mode }`.
- **Auth:** `Authorization: Bearer <INGEST_API_TOKEN>` (or `X-Ingest-Token`). Missing/unset `INGEST_API_TOKEN` returns `503`; wrong token returns `401`. Tokens are never echoed in responses or logs.
- **Validation:** slug `^[a-z0-9]+(?:-[a-z0-9]+)*$` (max 140 chars; `lantern-at-dawn` is reserved), title/author required (≤200 chars), description ≤10,000 chars, tags ≤12 items, color `#rrggbb`, cover JPEG/PNG/WebP/AVIF ≤8 MB with magic-byte check, chapter number 1–10000, title ≤200 chars, price integer 0–100000000, transcript ≤1 MB (line endings normalized to LF), WAV duration computed from the header, audio upload capped by `INGEST_MAX_AUDIO_BYTES`.
- **Optional Khmer columns:** `titleKm`/`title_km`, `descriptionKm`/`description_km`, `synopsisKm`/`synopsis_km`, `tagsKm`/`tags_km` are sent when supplied; Directus writes automatically retry once without them if the schema does not have those columns yet.
- **Publishing:** uploads default to draft unless `status` is supplied. `POST /api/ingest/novels/:slug/publish` marks the novel published and publishes the contiguous chapter prefix from 1 (chapters after a gap stay draft). Re-uploading an existing chapter updates it in place and deletes the replaced media best-effort.

Endpoints (all require the ingest token):

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/ingest/status` | Mode, defaults, size limits and slug pattern |
| `PUT` | `/api/ingest/novels/:slug` | Create/update novel metadata + optional cover (JSON or multipart `cover`) |
| `POST` | `/api/ingest/novels` | Same as `PUT`, slug in the JSON/multipart body |
| `GET` | `/api/ingest/novels/:slug` | Novel metadata and chapter summaries |
| `POST` | `/api/ingest/novels/:slug/chapters` | Create/update a chapter: multipart fields `number`, `title`, `price`, `status`, `duration`, `transcript`, `titleKm` + `audio` file (WAV/MP3/M4A/OGG), or JSON with `audioBase64` + `audioMime` |
| `POST` | `/api/ingest/novels/:slug/publish` | Publish novel + contiguous chapters; optional body/query `status` (default `published`) |

Matching Sastra environment (on the Sastra host/VPS):

```dotenv
SASTRA_SDABNOVEL_URL=http://127.0.0.1:4176
SASTRA_SDABNOVEL_TOKEN=<same value as INGEST_API_TOKEN>
SASTRA_SDABNOVEL_STATUS=published
SASTRA_SDABNOVEL_PRICE=0
SASTRA_SDABNOVEL_AUTO_PUBLISH=true
```

When Sastra and SdabNovel run on the same VPS, use `http://127.0.0.1:4176` (the `app` container is already published on host loopback): it avoids Nginx and the Cloudflare Free/Pro 100 MB request-body cap on large chapter WAV uploads. If Sastra calls the public URL (`https://sdabnovel.com`), keep the Nginx `location ^~ /api/ingest/` block from `docs/nginx-sdabnovel.conf.example` (`client_max_body_size 110M`, buffering off, 600 s timeouts) and keep individual WAV uploads below Cloudflare's body limit.

Verify after deploy (token read from the server `.env`, never printed):

```bash
cd /opt/sdabnovel
set -a; . ./.env; set +a
curl -fsS -H "Authorization: Bearer $INGEST_API_TOKEN" http://127.0.0.1:4176/api/ingest/status
curl -fsS http://127.0.0.1:4176/api/ready
```

A `401` means the token does not match; `503` means `INGEST_API_TOKEN` is empty in the running container (rebuild/recreate `app` after editing `.env`).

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
curl -fsS https://sdabnovel.com/api/ready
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

## 5. Cloudflare proxy, DDoS/WAF, Turnstile and origin protection

The application is ready for whole-site Cloudflare proxying and Turnstile protection. Deploying the code does **not** change DNS, WAF, firewall or Turnstile state: Turnstile stays disabled until both keys are added to `.env`, and Cloudflare proxy/edge rules require access to the Cloudflare zone (account/zone ID, scoped API token or dashboard access, and registrar nameserver control if the domain is not already on Cloudflare).

### 5.1 Recommended activation order

Do these in order. Configure the Nginx snippet first (it is a no-op for direct visitors), then enable the proxy, then edge rules, then Turnstile keys, and only then consider origin lockdown.

1. **Cloudflare zone + proxy**
   - Zone `sdabnovel.com` active on Cloudflare (change registrar nameservers if not yet delegated; wait for active status).
   - DNS records for `sdabnovel.com` and `www.sdabnovel.com` proxied (orange cloud) and pointing at `77.90.35.238`. Keep `admin.sdabnovel.com` DNS-only unless you have confirmed plan upload limits (Cloudflare Free/Pro caps request bodies below the 500 MB Directus upload limit), WebSocket support needs, and an admin access strategy.
   - SSL/TLS mode **Full (strict)** (origin Let's Encrypt certificate must stay valid and auto-renewed), **Always Use HTTPS** on, minimum TLS 1.2, TLS 1.3 on.
   - Disable **Bot Fight Mode** (free Bot Fight Mode cannot be skipped by WAF rules), **Rocket Loader** and **Auto Minify** (they can interfere with modules/inline scripts and CSP hashes).

2. **Nginx real client IP recovery (before turning on the proxy)**
   - Generate the snippet from Cloudflare's official IP lists:
     ```bash
     cd /opt/sdabnovel
     node scripts/cloudflare-ips.mjs --out /etc/nginx/snippets/sdabnovel-cloudflare-realip.conf
     ```
     Refresh it monthly (`Cloudflare occasionally adds ranges`), or run the script locally and copy the snippet if the host lacks Node.
   - Back up `/etc/nginx/conf.d/sdabnovel.conf`, then include the snippet **inside the `server_name sdabnovel.com;` HTTPS server block only** (see `docs/nginx-sdabnovel.conf.example`):
     ```nginx
     include /etc/nginx/snippets/sdabnovel-cloudflare-realip.conf;
     ```
     Do **not** place it globally in `/etc/nginx/conf.d/`: this host serves other sites that must keep their own client-IP handling.
   - Validate and reload: `nginx -t && systemctl reload nginx`.
   - The snippet trusts `CF-Connecting-IP` only from Cloudflare edge ranges (`real_ip_header CF-Connecting-IP; real_ip_recursive off;`). Keep `TRUST_PROXY=true` and the existing `X-Real-IP $remote_addr` proxy headers so the app's rate limits and Turnstile `remoteip` use the visitor IP. Verify `/var/log/nginx/access.log` shows visitor IPs rather than Cloudflare edge IPs after proxy activation.
   - If `admin.sdabnovel.com` is later proxied too, add the same include inside its HTTPS server block as well.

3. **Cache rules and app exceptions**
   - Add a Cache Rule **Bypass cache** for `(starts_with(http.request.uri.path, "/api/") or http.request.uri.path eq "/sw.js")`. This keeps authentication, payment status, catalog/session responses and the service worker out of shared caches; account data must never be cached at the edge. Static JS/CSS/images/fonts may be cached by Cloudflare's default static rules (origin headers remain authoritative).
   - Ensure `/api/*` responses keep `Cache-Control: no-store` (they do) and that Cloudflare does not override it.

4. **WAF / DDoS rules**
   - Create a WAF Custom Rule that **skips** remaining rules for KHQRPay webhooks:
     - Expression: `(http.request.uri.path eq "/api/payment/khqrpay/webhook" and http.request.method eq "POST")`
     - Action: Skip → remaining custom rules (and any managed challenge/bot rules that would challenge the provider).
   - The app verifies the raw-body webhook signature before JSON parsing; unsigned requests get `400`, so skipping edge challenges does not weaken payment fulfilment.
   - Never enable a challenge/Turnstile on `/api/payment/khqrpay/webhook`.
   - Avoid **Under Attack Mode** while webhooks or Google OAuth are live unless your plan lets you exclude `/api/*` and `/api/auth/google/*`; if you must enable it, test KHQRPay delivery and Google sign-in immediately and use KHQRPay **Resend** if events were blocked.
   - Keep Nginx `limit_req` zones (auth/API/admin) from `docs/nginx-sdabnovel.conf.example`. If Nginx throttles KHQRPay retries from Cloudflare edge IPs, add a dedicated `location = /api/payment/khqrpay/webhook` without `limit_req` (still keep TLS and proxy headers).
   - Optional: protect `admin.sdabnovel.com` with Cloudflare Access / Zero Trust rather than exposing Directus login publicly.

5. **Turnstile keys (bot protection for email auth and checkout)**
   - In Cloudflare Dashboard → **Turnstile** → **Add widget**, create a **Managed** widget with hostnames `sdabnovel.com` (and `www.sdabnovel.com` if desired). Copy the **Site Key** and **Secret Key**. Use Cloudflare's test keys only for local/staging, never live production.
   - Add to `/opt/sdabnovel/.env` (never commit or paste secrets into chat/logs):
     ```dotenv
     TURNSTILE_SITE_KEY=...
     TURNSTILE_SECRET_KEY=...
     TURNSTILE_EXPECTED_HOSTNAME=sdabnovel.com,www.sdabnovel.com
     TURNSTILE_PROTECT_PAYMENT=true
     ```
     Then apply with `docker compose -f compose.yml -f compose.prod.yml up -d app`.
   - Behavior when enabled:
     - `POST /api/auth/register` requires a Turnstile token with action `signup`; `POST /api/auth/login` requires action `signin`.
     - `POST /api/subscription/orders` requires action `checkout` when `TURNSTILE_PROTECT_PAYMENT` is not `false` (default `true`). The client shows a verification widget in the Monthly Pass sheet; it does not draw any animation over QR codes.
     - Server verifies each token once via Cloudflare `siteverify` (5 s timeout, expected action + hostname check). Missing/invalid tokens return `400`; a siteverify outage returns `503` (fail closed). Tokens are never logged.
     - Client loads `https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit` lazily only when the server reports `turnstile.enabled=true` in `GET /api/session`; when disabled, no script is requested and containers stay hidden. The CSP already permits `challenges.cloudflare.com` for script/frame/connect.
     - Email auth and checkout reset the widget after failed attempts and after order creation so one token is never reused. Google OAuth (`/api/auth/google/*`) and the KHQRPay webhook are unchanged.
   - Turnstile does not protect the Google OAuth redirect itself (Google owns that flow) or the KHQRPay webhook (signature-verified).

6. **Origin lockdown (optional, only after proxy is verified)**
   - Because other sites share this host, do **not** add a host-wide firewall rule restricting port 443/80 to Cloudflare IPs: it would take the other sites offline.
   - Do **not** use a plain `allow <Cloudflare CIDR>; deny all;` inside the server block after enabling `real_ip`: Nginx evaluates access rules against the recovered visitor IP, not the Cloudflare edge IP.
   - Preferred: **Cloudflare Authenticated Origin Pulls** (mTLS client certificate validated per server block), which is scoped to sdabnovel's TLS listener and works on a shared host. Alternatively, a per-server-block `geo $realip_remote_addr $sdab_from_cf` allowlist returning `444` for non-Cloudflare peers (keep it only in the sdabnovel server block and test with `nginx -t` + a direct request).
   - Only tighten origin access after confirming Cloudflare proxy is serving traffic and rollback is clear.

### 5.2 Verification checklist

```bash
curl -fsS https://sdabnovel.com/api/health
curl -fsS https://sdabnovel.com/api/ready
curl -fsS https://sdabnovel.com/api/session
# CSP should include challenges.cloudflare.com in script-src, connect-src and frame-src:
curl -fsSI https://sdabnovel.com/ | grep -i content-security-policy
```

- `/api/session` returns `turnstile: { enabled: false, siteKey: "", protectPayment: false }` while unconfigured; after keys are applied it returns `enabled: true` with the public site key and `protectPayment` state.
- Browser test: sign-in, sign-up and Monthly Pass checkout show the Turnstile widget when enabled, succeed with a valid token, and show localized retry messages on failure; widget disappears/does not load when disabled.
- Unsigned `POST /api/payment/khqrpay/webhook` returns `400` through Cloudflare (proves path is reachable and not challenged); a real provider event is still verified and fulfilled.
- Nginx access logs show real visitor IPs (not Cloudflare edge IPs) after proxy activation.
- Confirm account isolation: responses with `Set-Cookie`/personalized `/api/session`, `/api/state`, `/api/subscription*` are never cached at the edge.

### 5.3 Rollback

- **Turnstile**: blank `TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY` in `.env` and run `docker compose -f compose.yml -f compose.prod.yml up -d app`. The app returns to disabled behavior immediately; no zone change needed.
- **Cloudflare proxy/WAF**: switch DNS records to DNS-only (grey cloud) and wait for TTL; restore `/etc/nginx/conf.d/sdabnovel.conf` from the timestamped backup (or remove the snippet `include`), then `nginx -t && systemctl reload nginx`.
- **Nginx snippet refresh**: if Cloudflare changes ranges and `nginx -t` fails, restore the backup config and regenerate the snippet with `node scripts/cloudflare-ips.mjs --out ...` before reloading.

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
