# KHQRPay Monthly Pass Integration

SdabNovel sells **one** paid plan: the **$2.00 USD SdabNovel Monthly Pass**, manually renewed each calendar month. Payments are created and verified through [KHQRPay](https://khqrpay.dev) using the official Node SDK (`khqrpay@0.1.3`) on the server only. The coin wallet and coin purchases have been removed; historical database rows remain read-only and prior permanent entitlements are still honored.

## 1. Configuration

All values are server-only environment variables. Never commit real keys, never send them to the browser, and never log them.

```dotenv
KHQRPAY_SECRET_KEY=kp_live_...          # required to enable checkout (live key required in production AND staging)
KHQRPAY_WEBHOOK_SECRET=whsec_...       # signing secret from the KHQRPay webhook endpoint; keep the whsec_ prefix
# Optional:
KHQRPAY_BASE_URL=https://khqrpay.dev
KHQRPAY_STORE_ID=
APP_ENV=staging                        # on staging only; staging also refuses kp_test_ keys
```

Rules enforced by `server/wallet.mjs`:

- An invalid or missing key leaves checkout in `disabled` mode (`POST /api/subscription/orders` → `503`, `GET /api/subscription` → `paymentsEnabled: false`, `paymentMode: "disabled"`).
- Production (`NODE_ENV=production`) and staging (`APP_ENV=staging`) **require** a `kp_live_...` key. A `kp_test_...` key is allowed only for local development.
- Both production and staging require `livemode === true` on webhook events; all non-live events are acknowledged with `2xx` and ignored (including dashboard test events with `"test": true`).
- The webhook URL registered in the KHQRPay dashboard is `https://<your-domain>/api/payment/khqrpay/webhook`.
- `KHQRPAY_WEBHOOK_SECRET` must be the entire signing secret as shown by KHQRPay, **including** `whsec_`. Do not strip the prefix or base64-decode it.

## 2. Flow

1. The signed-in reader opens the Monthly Pass sheet and starts checkout.
2. `POST /api/subscription/orders` (same-origin, authenticated, rate-limited) creates or reuses a pending order. The server ignores client-supplied price/currency fields and always sends KHQRPay:
   ```json
   { "amount": "2.00", "currency": "USD", "reference_id": "<orderId>", "metadata": { "order_id": "<orderId>", "plan_id": "monthly-pass" } }
   ```
   with `Idempotency-Key: sdab_sub_<orderId>_a<attemptNumber>` (one key per checkout attempt). HTTP `201` creates an attempt; HTTP `200` reuses an active pending attempt without contacting KHQRPay again.
3. The response includes `orderId`, `paymentId`, `checkoutUrl`, `qrString`, `qrSvgUrl`, `qrImage`, `expiresAtIso`, `amountCents: 200`, `currency: \"USD\"`, `status: \"pending\"`, etc. For pending orders `qrImage` is a locally rendered GIF data URL of the exact `qrString` (error correction level H, four-module quiet zone) so the browser can draw the KHQR without loading the provider-hosted image. The app opens the in-app KHQR checkout sheet (over the Monthly Pass sheet) showing the QR, amount, merchant, expiry countdown, live status, and a **Download QR** button that saves a 1024×1024 PNG (built on a canvas with the centre KHQR badge) for uploading to a mobile banking app. The sheet polls **only our backend** (`GET /api/subscription/orders/:id`) while open and on window focus/visibility. `checkoutUrl` and `/payment/success?order=<orderId>` remain the fallback when `qrImage` is unavailable and the direct payment-status link in the sheet.
4. The reader scans the KHQR with any Cambodian banking app and pays (or downloads it and uploads it in their banking app). The sheet detects `scanned` / `paid` / `expired` / `failed` from repeated `GET /api/subscription/orders/:id` reads and updates in place; `expired` and `failed` let the reader create a fresh attempt. Set **Store settings → Success URL** and **Failure URL** to `https://<domain>/payment/success` in the KHQRPay dashboard so the hosted checkout fallback and receipt links still resolve. When the hosted checkout ends, KHQRPay shows a Continue link and redirects back 2.5 seconds later to `https://<domain>/payment/success?status=success|failed&payment_id=<paymentId>&reference_id=<orderId>`; `success.js` accepts `order` or `reference_id` as the order id. Checkouts opened more than 10 minutes after the payment ended stay on khqrpay.dev. Neither polling nor the redirect ever fulfils or grants access; only the verified webhook does.
5. KHQRPay sends `payment.completed` (and optionally `payment.scanned` / `payment.expired` / `payment.failed`) to `/api/payment/khqrpay/webhook`. After signature and payload verification, a matching `paid` completion grants one UTC calendar month from the confirmation time.

Checkout API error behaviour:

- Unknown planId → `400`; ownership/ID errors → `404`/`400`.
- A pending order whose latest attempt has `status === "unknown"`, `monitoring_gap = 1`, or `provider_status === "paid"` returns `409` instead of starting a second payment (this includes a create response that KHQRPay already marked `paid`).
- KHQRPay `402 quota_exceeded` surfaces as `402`; retried `429`/`503` responses pass through `Retry-After` when >60 seconds without sleeping in the request; other provider errors map to stable `502`/`503` responses without leaking keys or provider messages.
- Create responses are validated (object shape, `livemode` matches our key, `reference_id` matches the order, HTTPS `checkout_url`, non-empty `qr_string`, valid `expires_at`, and requested/settlement total rules). `requested_amount`/`requested_currency` must be `$2.00 USD` when present; old USD-only responses fall back to `amount`/`currency`. A KHR-linked ABA account returns `amount: "8000", currency: "KHR"` with `requested_amount: "2.00", requested_currency: "USD"` and `conversion_rate`; these are stored verbatim as strings/numbers. A create response already marked `paid` is **not** fulfilled — it is recorded as pending with a `paid_without_webhook` review flag.

## 3. Webhook endpoint

`POST /api/payment/khqrpay/webhook` (`server/index.mjs`) is served before the browser `Origin` check and before the app rate limiter (there is no browser Origin on provider calls). The raw body is read (32 KiB limit) and passed untouched to `server/wallet.mjs`.

Verification (`khqrpay` SDK `webhooks.constructEvent`):

- Header `X-KHQRPay-Signature: t=<unix seconds>,v1=<hex>`.
- `v1` is the hex HMAC-SHA256 of `"<t>.<raw body>"`, keyed with the full `whsec_...` secret as UTF-8, compared in constant time.
- Timestamp tolerance is ±300 seconds and is checked against signature `t`, **never** event `created` (retries repeat `created`). `retries` are every attempt freshly signed.
- Missing, malformed, wrong, tampered, or stale signatures throw inside the SDK and the route answers `400`. Body is signed/verified before JSON parsing; signed non-JSON or non-object JSON also answers `400`.
- `X-KHQRPay-Event`, `X-KHQRPay-Delivery` and `User-Agent: KHQRPay-Webhooks/1.0` are accepted; the route looks only at the signature and body.

Processing rules:

- Events are stored by `id` in `khqrpay_webhook_events`; a duplicate `event.id` returns `{ ok: true, duplicate: true, outcome: "duplicate" }` without re-processing.
- `livemode !== true` or `test === true` → `ignored_mode` (2xx, no state change).
- `reference_id` beginning with `link:` → `ignored_link` (2xx, no state change).
- Unknown event types → `ignored_event_type`; unknown payments on non-completed events → `ignored_unknown_payment`.
- Attempts are scoped to the stored `payment_id` and must have the same `livemode` flag (test-key attempts can never be fulfilled by live events).
- Storage/commit errors roll back the whole transaction (including the event insert) and return `503` so KHQRPay retries.

`payment.completed` checks, in order (any failure flags for manual review and returns `200` without fulfilment):

1. `payment.status === "paid"` else `status_mismatch`.
2. `payment.reference_id` and the stored attempt reference must equal the order id else `order_mismatch`.
3. Requested total: when `requested_amount`/`requested_currency` are present, they must be `"2.00"`/`"USD"` (settlement may be KHR on a KHR-linked ABA account); when absent (old payments), `amount`/`currency` must be `"2.00"`/`"USD"`. Otherwise `amount_mismatch`.
4. Already paid order: same payment id → `duplicate_payment` (no extra month); different payment id → `second_payment`.
5. Order status `cancelled` / `held` / `refunded` → `cancelled_order` / `held_order` / `refunded_order`; other non-pending status → `status_mismatch`.
6. Pending order → atomically mark attempt/order paid, grant one UTC calendar month (stacks from current expiry if still active), record a `settled` audit entry, return `fulfilled` or `fulfilled_late`.

Late and irregular completions:

- `late` is recorded when `payment.late === true`, or the attempt was previously `expired`/provider-expired, or confirmation arrives after `expires_at`. Late verified completions still grant the month (no automatic refund/flag for the pass itself; the audit note records "Late verified payment completed").
- `payment.expired` without a monitoring gap only records `provider_status = "expired"` and schedules the 70-minute re-read; it does **not** mark the attempt expired immediately. With `monitoring_gap: true` it becomes `status = "unknown"` and never auto-expires (and blocks a replacement checkout).
- `payment.failed` marks the attempt failed (a new attempt is allowed).
- `payment.scanned` records scan state and extends the scheduled re-read if `expires_at` moved.
- Once paid, later `scanned`/`expired`/`failed` events are ignored (`ignored_paid_attempt`); paid can never be undone except by an explicit operator refund.
- Unknown `payment.completed` with no matching attempt: if the reference matches an existing order → `payment_id_mismatch` flag; otherwise a `missing_order` flag. Neither fulfils.

## 4. Expiry worker (70-minute re-read)

Each live attempt schedules `expiry_check_due = expires_at + 70 minutes` (from the provider's `expires_at`, never a hard-coded duration). An interval timer in `server/index.mjs` runs `processDueExpiryChecks()` every 60 seconds; the worker selects due, unfulfilled, `monitoring_gap = 0` attempts and calls `GET /v1/payments/:id`.

Outcomes:

| Provider re-read | Action |
| --- | --- |
| `expired` and current time ≥ `expires_at + 70 min` and `monitoring_gap` is not true | Mark attempt `expired`, audit `attempt_expired`; order stays pending so the reader can start a fresh attempt. |
| `expired` but provider returned a later `expires_at` | `not_yet_70m`: reschedule for the fresh expiry + 70 min; never expire early. |
| `expired` with `monitoring_gap: true` | Attempt becomes `unknown`, `monitoring_gap = 1`, no auto-expiry; blocks new checkouts (`409`). |
| `paid` | Never auto-fulfils. Keeps order pending, sets `provider_status = "paid"`, opens `paid_without_webhook` flag; a later signed `payment.completed` webhook can still fulfil. |
| `failed` | Marks `failed`; reader may retry. |
| Still `pending` / `scanned` | Reschedules 15 minutes later; after 8 checks opens `status_mismatch` flag (`expiry_recheck_still_open`) and stops. |
| `404 payment_not_found` | Opens `payment_not_found` flag and stops; never expires. |
| `429` | Schedules retry after `Retry-After` (clamped 60–3600 s) without sleeping in the tick. |
| Other transient failure / invalid payload | Retries every 15 minutes; after 5 failures opens an `other` flag (`expiry_recheck_failed`) and stops. |

## 5. Manual review and operator CLI

`server/khqrpay-review.mjs` is server-only and opens the database from `DB_PATH` with empty payment keys (read/write SQLite only). Never expose it over HTTP.

```sh
node server/khqrpay-review.mjs summary
node server/khqrpay-review.mjs flags [open|resolved|all]
node server/khqrpay-review.mjs orders [pending|paid|cancelled|held|refunded|all]
node server/khqrpay-review.mjs resolve-flag FLAG_ID REVIEWER "resolution note"
node server/khqrpay-review.mjs hold ORDER_ID REVIEWER "note" --confirm
node server/khqrpay-review.mjs release ORDER_ID REVIEWER "note" --confirm
node server/khqrpay-review.mjs cancel ORDER_ID REVIEWER "note" --confirm
node server/khqrpay-review.mjs refund ORDER_ID REVIEWER "note" --confirm-refund
```

- Flag reasons: `missing_order`, `amount_mismatch`, `order_mismatch`, `payment_id_mismatch`, `second_payment`, `cancelled_order`, `held_order`, `refunded_order`, `status_mismatch`, `invalid_payment`, `paid_without_webhook`, `payment_not_found`, `store_mismatch`, `other`.
- `hold`/`release`/`cancel` move a pending order to/from `held` and `cancelled` (a completion for a held/cancelled order is flagged, never fulfilled). `release` puts the order back to pending; a replayed completion webhook can then fulfil it.
- `refund ORDER_ID REVIEWER "note" --confirm-refund` marks a paid order `refunded`, revokes the active pass immediately (`subscriptions.status = 'revoked'`), and records a `refunded` audit entry. It does **not** execute the bank/KHQRPay refund automatically: process the refund in KHQRPay/ABA first, then record it here. Legacy permanent entitlements and historical payment rows remain intact read-only. Legacy paid `subscription_orders` rows can still be refunded the same way (read-only `legacy: true` in APIs); legacy top-up claims remain in the database untouched and the removed wallet/purchase routes return `404`.
- Reviewer names (≥2 chars) and notes (≥5 chars) are required; `hold`/`release`/`cancel` require `--confirm`, `refund` requires `--confirm-refund`.
- `khqrpay_order_audit` is append-only (SQLite triggers abort UPDATE/DELETE), as are preserved `wallet_ledger`, `topup_review_audit`, and `subscription_audit`. `summary` includes recent KHQRPay audit rows and legacy audit rows (including historical transaction references) for operators only.

## 6. Cloudflare and other firewalls

KHQRPay delivers from varying source locations with no fixed IP list, so IP allow-listing is not possible. If the site is behind Cloudflare:

1. Add a firewall rule (Custom Rule / WAF exception) to skip remaining rules for the webhook path, e.g. expression:
   `(http.request.uri.path eq "/api/payment/khqrpay/webhook" and http.request.method eq "POST")`
   with the action **Skip** → skip all remaining custom rules and security features (managed challenge, WAF, rate limiting as available on the plan). Signature verification in the app still rejects forged requests.
2. Turn off **Bot Fight Mode** if deliveries fail. Cloudflare's free Bot Fight Mode cannot be skipped by any rule; if it blocks deliveries, it must be turned off (or the plan upgraded for skip-capable bot management) before the KHQRPay delivery log stops reporting "Blocked by your firewall" (usually HTTP 403/challenge).
3. In KHQRPay's delivery log, "Blocked by your firewall" indicates Cloudflare's block/challenge page. Use the dashboard's Resend/Retry failed actions after fixing the rule to re-deliver affected events.
4. Nginx already proxies `/api/payment/khqrpay/webhook` to the Node app; the app handles this route before its own rate limiter and Origin check. If upstream Cloudflare/Nginx limits ever interfere, add a dedicated location for `= /api/payment/khqrpay/webhook` without `limit_req` (keep TLS and proxy headers).

For local development, webhook endpoints must be public HTTPS addresses; KHQRPay refuses private/internal hosts (localhost, 10.x, 192.168.x, etc.). Use an HTTPS tunnel and register the tunnel URL in the dashboard, or run the local webhook tests (`npm test`).

## 7. Staging and go-live checklist

1. Deploy the code with `KHQRPAY_SECRET_KEY=kp_live_...` and `KHQRPAY_WEBHOOK_SECRET=whsec_...` in the server environment (staging uses `APP_ENV=staging`; production uses `NODE_ENV=production`). Do not commit `.env`; do not paste keys into chat/logs.
2. Register `https://<staging-or-prod-domain>/api/payment/khqrpay/webhook` in KHQRPay and subscribe to `payment.completed`, `payment.scanned`, `payment.expired`, `payment.failed`. Copy the signing secret whole (including `whsec_`). Also in KHQRPay **Store settings**, set both **Success URL** and **Failure URL** to `https://<staging-or-prod-domain>/payment/success` (https only) so the hosted checkout redirects back automatically with `status`, `payment_id` and `reference_id` appended.
3. If behind Cloudflare, apply the allow-by-path skip rule and check Bot Fight Mode.
4. Confirm `GET /api/health` returns `{ "ok": true }`, `GET /api/subscription` shows `paymentsEnabled: true, paymentMode: "khqrpay"`, and `node server/khqrpay-review.mjs summary` works with `DB_PATH`.
5. Use the KHQRPay dashboard's test-event sender to confirm deliveries reach `/api/payment/khqrpay/webhook` (wrong-mode/test events must return 2xx and change nothing; the dashboard delivery log should show 2xx).
6. Complete one real small-value end-to-end pass: open checkout, pay via ABA KHQR, confirm the webhook fulfils the order, `/payment/success?order=<id>` shows active access, chapter/audio/media Range unlock works, and `khqrpay_order_audit` records are correct.
7. Exercise the 70-minute re-read on a deliberately abandoned checkout (or wait for expiry): the provider is read with `GET /v1/payments/:id` and the attempt is only marked expired if still expired and `monitoring_gap` is not true.
8. Test operator commands on staging data: `flags`, `resolve-flag`, `hold`/`release`/`cancel`, `refund --confirm-refund` (refund revokes pass; legacy rows and permanent entitlements remain read-only). Remember the CLI records a refund but does not move money; complete the actual refund in KHQRPay/ABA.
9. Confirm scheduled WAL-safe SQLite backups, restore drill (`node scripts/restore-drill.mjs`), and offsite retention before taking real money. Use a single Node instance against the SQLite file.
10. Rotate keys if exposed; replace `KHQRPAY_SECRET_KEY`/webhook secret in the dashboard and host environment together.

## 8. Verification in this repository

- `npm run check` syntax-checks the server, storage module, CLI, frontend and success page.
- `npm test` runs 31 test files/cases including `server/test/khqrpay-create.test.mjs`, `server/test/khqrpay-webhook.test.mjs`, and rewritten `subscription.test.mjs`, `monetization.test.mjs`, `readiness.test.mjs`. No real KHQRPay API calls or keys are used; all provider calls are local mocks and synthetic `kp_live_test...` / `kp_test_test...` keys.
- Not exercised in this environment: real KHQRPay dashboard/webhook delivery, Cloudflare firewall rule, real bank payment, Docker image build, and live Directus.
