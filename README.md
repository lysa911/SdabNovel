# SdabNovel

A dark-first audiobook and reading PWA with a real same-origin Node.js/SQLite backend, a full-screen audiobook player and synced account data. The original catalogue metadata is retained; only licensed media added to the media manifest is playable. An original two-chapter narrated sample is included.

**Upstream static demo (not this backend):** https://sdabnovel-pveqcmibgox.qoder.website

## Screenshots

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/home.png" width="260" alt="Home screen with trending book"><br><sub>Home — trending hero and Top today</sub></td>
    <td align="center"><img src="docs/screenshots/mini-player.png" width="260" alt="Mini audio player docked above the bottom navigation"><br><sub>Mini player — docked above the tab bar</sub></td>
    <td align="center"><img src="docs/screenshots/player-cover.png" width="260" alt="Full audiobook player cover page"><br><sub>Full player — Cover page</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/player-read.png" width="260" alt="Full player reader text page"><br><sub>Full player — Text page</sub></td>
    <td align="center"><img src="docs/screenshots/library.png" width="260" alt="Library with saved books"><br><sub>Library — Saved and History</sub></td>
    <td align="center"><img src="docs/screenshots/book-details.png" width="260" alt="Book details sheet"><br><sub>Book details — Listen, Read, comments</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/community.png" width="260" alt="Community quotes feed"><br><sub>Community — reader quotes</sub></td>
    <td align="center"><img src="docs/screenshots/profile.png" width="260" alt="Profile with stats and Top 4 shelf"><br><sub>Profile — local profile and Top 4</sub></td>
    <td></td>
  </tr>
</table>

## Features

- **Home**: trending hero with auto-rotating picks, Top today ranking, discovery grid, search and filter controls, pull-to-refresh.
- **Library**: saved shelf and listening history with progress, synced to SQLite for signed-in users; guest data remains on the device.
- **Book details**: cover, rating, listen count, chapter count, description, Listen / Read actions, real ratings, comments, and bookmark.
- **Audiobook player**:
  - Expanded player with Cover and Text pages, chapter pager, 15-second skip, scrubber, playback speed, sleep timer, chapter list, bookmarks, and chapter text display. Word-level highlighting requires aligned transcript timestamps.
  - **One-surface morph** between the docked mini bar and the full-screen player: the card, artwork, controls, and content are painted from one progress value so the bar reshapes into the player instead of cross-fading between two layouts.
  - **Free gesture control**: contract the mini bar continuously by swiping left, right, or down — the bar's box, corner radius, cover, title, and controls scale/round/fade with the finger, and spring back if released below the dismiss threshold.
  - **Same-finger morph handoff**: keep the finger down and turn upward from any drag to morph into the full player from the bar's live displaced, scaled, and rounded box; pull back down to exit the morph into a live bar drag at the same box and slide home to rest — no snap and no stuck state.
  - **Dismiss**: swipe the mini bar down, left, or right past the threshold to close the player; tap the bar to expand it.
- **Community**: real signed-in reader comments attached to catalogue books.
- **Profile**: email/password accounts, synced stats and editable Top 4 shelf.
- **Themes and PWA**: pure-black dark theme and light theme, installable manifest, offline shell with precached covers via service worker.

## Player gesture reference

| Gesture on mini player | Result |
| --- | --- |
| Tap bar | Morphs into the full player |
| Swipe up / pull up | Morphs continuously into the full player under the finger; release opens |
| Swipe left / right | Bar travels and reshapes with the finger; text, art, and play button fade and lean; release past threshold dismisses in that direction |
| Swipe down | Bar compresses and sinks toward the dock while content fades; release past threshold dismisses |
| Swipe direction mid-gesture | Same finger can change direction freely: left → up enters the morph, up → down exits back into a live bar drag, diagonal return lands the bar at rest under the finger |
| Short drag | Bar, shape, and content spring back to rest |
| In expanded player | Drag header/title down to minimize; tap close or pull down past threshold to park on the mini bar |

## Run the full application

Requires **Node.js 22.13+** (Node 24 LTS recommended). Install the one runtime dependency (the official KHQRPay Node SDK) before starting; no payment keys, database server or cloud account are needed for local development:

```sh
npm install
npm start
```

Open http://localhost:4176/. In Profile, create an account using a test email and a password of 12–128 characters. Search for **The Lantern at Dawn** to listen/read an original, two-chapter sample. It includes real MP3 narration and text files; the speech is synthesized locally, not an imitation of a person.

```sh
npm run check
npm test
```

For optional browser smoke testing, install Playwright and Chromium on a development machine (not required by the server):

```sh
npm install --no-save playwright
npx playwright install chromium
npm run test:browser
```

The original static-server deployment mode does not support accounts, public comments or audio APIs. Deploy the Node server instead. Theme choices and guest shelf data remain on-device. Account state is loaded from the API; old demo guest profiles are not automatically imported into accounts.

## Backend

- `server/index.mjs`: same-origin HTTP server, SQLite schema, auth sessions, per-user data, catalog, shared comments, account ratings, range-enabled media streaming, and the KHQRPay webhook route.
- `server/wallet.mjs`: preserved coin wallet + permanent purchases, the $2.00 USD/month KHQRPay Monthly Pass, webhook verification/fulfilment, the 70-minute expiry re-check worker, and manual review operations.
- `server/khqrpay-review.mjs`: operator-only CLI for flags, orders, holds, cancellations and refunds.
- `success.html`, `success.css`, `success.js`: iOS-inspired `/payment/success` status screen. It accepts `?order=<id>` or KHQRPay's redirected `status`/`payment_id`/`reference_id` parameters. It polls only our backend for status; fulfilment happens exclusively from verified KHQRPay webhooks.
- `api-client.mjs`: authenticated requests and account-isolated, debounced per-key state synchronization.
- `server/catalog.json`: existing book metadata and the original sample.
- `server/demo-media/`: original sample text, narration and chapter manifest.
- `app.js`, `index.html`, `styles.css`: existing PWA views connected to backend.
- `sw.js`: offline public shell; API/session/media responses are not service-worker-cached.

Database defaults to `.data/sdabnovel.sqlite`; configure `DB_PATH`, `HOST`, `PORT`, `MEDIA_DIR` and `APP_ORIGIN` using environment variables, or copy `.env.example` to `.env` and run `node --env-file=.env server/index.mjs`. Keep database and external licensed media volumes private and backed up. In production use HTTPS, set `NODE_ENV=production` and `APP_ORIGIN=https://your-domain.example` (no trailing slash), and route requests through a reverse proxy. Sessions use HttpOnly SameSite cookies, Secure in production, scrypt password derivation and hashed server-side session tokens. State writes are validated and origin-checked; comments, ratings, auth and state writes have rate limits.

## Add licensed narration and text

The 39 upstream catalogue items are metadata only until supplied with authorized chapter content. This branch does not download or create narration of those works. To publish a title already present in `server/catalog.json`, place only licensed files under `media/` and create `media/catalog.json`:

```json
[
  {
    "slug": "pride-and-prejudice",
    "chapters": [
      {
        "title": "Chapter 1",
        "duration": 325.48,
        "audio": "pride-and-prejudice/01.mp3",
        "text": "pride-and-prejudice/01.txt"
      }
    ]
  }
]
```

The example paths are **not included**. Use the duration of the actual audio file (e.g. ffprobe); `text` is optional, and supported audio formats are MP3, M4A, OGG and WAV. The manifest is validated at startup, filenames must stay within the configured media directory, and the public stream endpoint supports byte ranges. Restart after importing. Add new book metadata and a corresponding cover in `assets/covers/<slug>.webp` when expanding the catalogue. Only publish rights-cleared text, audio, translations and covers. Existing covers retain their upstream demo-only credits; commercial rights have not been verified.

## API contract

| Method | Path | Purpose |
| --- | --- | --- |
| GET | /api/health | Health check |
| GET | /api/catalog | Book metadata, available chapters, today's authenticated chapter starts, aggregate ratings |
| POST | /api/session | Current cookie session + user state (GET also supported) |
| POST | /api/auth/register | Create account |
| POST | /api/auth/login | Sign in |
| POST | /api/auth/logout | Revoke session |
| PATCH | /api/state | Apply validated user state key changes |
| GET / POST | /api/books/:slug/comments | List / post real reader comments |
| POST / PUT | /api/books/:slug/rating | Read / update rating (1–10) |
| GET | /api/community | Recent shared comments |
| POST | /api/books/:slug/listens | Record signed-in chapter-start event, once per user/chapter/UTC day |
| GET | /api/text/:slug/:chapter | Read chapter text if supplied |
| GET / HEAD | /api/media/:slug/:chapter | Stream chapter audio, with byte-range support |
| GET | /api/wallet | Signed-in coin balance, ledger summary and Monthly Pass snapshot (top-up packages are retired/empty) |
| GET | /api/subscription | Monthly Pass plan, eligible books, current pass status and recent orders |
| POST | /api/subscription/orders | Create or reuse the signed-in reader's $2.00 USD KHQRPay checkout (price enforced server-side) |
| GET | /api/subscription/orders/:id | Owner-only status of one Monthly Pass order |
| POST | /api/purchases | Permanently unlock a chapter or whole novel with coins |
| GET | /api/books/:slug/access | Per-chapter access, pass status and book pricing metadata |
| POST | /api/payment/khqrpay/webhook | Public KHQRPay webhook; verified against the exact raw body signature before JSON parsing |

Static pages: `/terms`, `/privacy`, `/refund`, `/support` (script-free legal/support HTML) and `/payment/success` (status screen reading only our own `/api/subscription/orders/:id`; accepts `?order=<orderId>` or the `reference_id` query parameter KHQRPay appends on redirect).

Browser mutations must be same-origin. Registration and login use email/password; email delivery, verification, self-service password reset, moderation and admin ingestion UI are not implemented. Paid billing is implemented via KHQRPay (Monthly Pass only) and enforced server-side, but remains disabled until server-only keys are configured; see [docs/KHQRPAY.md](docs/KHQRPAY.md). Media URLs enforce access server-side (not DRM). Listen counts measure authenticated starts, not unique listeners, verified completion or actual time. The application uses one SQLite database and an in-process rate limiter; use a shared datastore/rate-limiting strategy before horizontal scaling. Account state is last-write-wins per key; concurrent edits to the same key can conflict. Offline account writes are not durable across browser closure until the server confirms sync.

## Release notes

- Current build: **v298**, matching the service-worker cache token. The original player gestures and interface are retained, but the clock uses actual audio time and unavailable titles do not simulate playback.
- Local automated checks: JavaScript syntax, API auth/authorization, user isolation, persisted state and comments, ratings, byte-range media, and client sync. Full browser smoke testing still needs a working Chromium installation.

## Credits

Upstream book titles, authors and cover artwork belong to their respective creators and are used here for a non-commercial interface demo. The Lantern at Dawn sample text, generated audio and cover were created for this branch. See `assets/covers/CREDITS.md` for cover sources.

## Admin portal, private media, and coins (PR #1 extension)

The app now supports **Directus Data Studio** for licensed novel metadata and audio. The public audiobook site uses the existing Node backend; Directus is not exposed as the reader's API and cannot change coin balances. Directus has its own PostgreSQL database. Reader identities, wallet ledger, purchase entitlements and KHQRPay order/audit tables remain in the existing single-instance SQLite database (WAL, foreign keys, atomic writes). Historical top-up/subscription rows are retained read-only. Back up **both** databases and all uploaded files. Do not run multiple replicas of the Node application against separate SQLite files.

### Run locally (no CMS/payment credentials required)

```sh
npm start
# open http://127.0.0.1:4176
npm run check
npm test
```

The original two sample audio chapters are free. Other seed titles are metadata-only placeholders, not licensed audiobook inventory. Paid billing is the **$2.00 USD/month manually renewed Monthly Pass** via KHQRPay, plus the preserved coin wallet for permanent chapter/novel unlocks at 100 coins = $1 USD. Coin top-ups are retired; existing balances and permanent purchases stay valid. Payments stay in `disabled` mode until a server key is configured.

### 1. Start the Directus admin portal

Prerequisites: Docker with Compose v2, Node 22.13+, FFmpeg/ffprobe for the bulk uploader. Directus version is pinned to [12.8.0](https://github.com/directus/directus/releases/tag/v12.8.0), PostgreSQL 16. This deployment configuration and setup are **not yet tested against a real container**.

1. Copy `.env.example` to `.env`. Set independent high-entropy values for `DIRECTUS_DB_PASSWORD`, `DIRECTUS_SECRET`, `DIRECTUS_ADMIN_PASSWORD` and a real `DIRECTUS_ADMIN_EMAIL`. For local setup uncomment `DIRECTUS_URL=http://127.0.0.1:8055`. Use `openssl rand -hex 32` for secrets. Never commit `.env`.
2. Start the CMS first: `docker compose up -d postgres directus`.
3. Open `http://localhost:8055/admin` and sign in with the admin email/password configured on first startup. Once healthy run `npm run cms:setup`. This adds two collections, and is additive on repeat runs. It does not delete existing records or overwrite fields.
4. Under Settings → Access Control, create a policy **SdabNovel API Reader** with App Access and Admin Access off. Grant **only Read** for `sdab_novels`, `sdab_chapters`, and `directus_files` (include the fields requested in `server/directus.mjs`; file access can read fields needed by the Directus asset endpoint). No Create/Update/Delete/Share. Create a dedicated active API-only user, assign the policy, and generate a long random static token in that user's profile. Put it into `DIRECTUS_READ_TOKEN`. Never use the admin token here. Keep the Directus Public policy **without any access** to these collections and `directus_files` (including raw file/asset endpoints). Do not rely on custom permission filters being enforced on Core; the backend explicitly filters published status and enforces purchases. Never expose this token to a browser.
5. Create another editor account for day-to-day content management if desired, with only the necessary Studio/File/novel/chapter access. Check [Directus licensing](https://directus.com/docs/licensing/overview) before launch; Directus 12 Core has limits including three Studio seats and 25 collections, while API-only users do not count as Studio seats. More seats/features require an appropriate license.
6. Start the app: `docker compose up -d --build app`. Open `http://localhost:4176`. If using a different host, match `APP_ORIGIN` to the browser's exact origin. The CMS and app are bound to loopback; use separate HTTPS reverse-proxy hostnames for production and set `NODE_ENV=production`, `APP_ORIGIN=https://...`, `DIRECTUS_PUBLIC_URL=https://...`. Restrict the admin hostname to staff/VPN wherever feasible. Do not expose the DB or storage directly.

**Important validation before any paid launch:** test unauthenticated requests to Directus /items and /assets (must deny), backend paid media (must deny), verify private file range responses and published visibility, configure backup and restore drills for PostgreSQL, SQLite and media, enforce HTTPS, and complete the KHQRPay webhook/checkout verification steps in [docs/KHQRPAY.md](docs/KHQRPAY.md) with a live key in staging before production. Rotate/revoke the temporary setup token, and separate importer/editor privileges from the read-only API token.

### 2. Upload and publish novels

Directus Data Studio → Content → Sdab Novels. Create a novel with a permanent lowercase slug (e.g. `my-first-story`), title, author, tags, description, cover, optional full-book coin price and status. Leave it as Draft while preparing content. **Zero price is free; blank whole-book price disables the bundle.** Add chapters in Sdab Chapters with the novel relation, permanent sequential number, title, correct audio duration in seconds, file, coin price, optional text (enable Has Text if supplied), and Draft status. Only published novels with published contiguous chapters starting at 1 are served. Duplicate/gapped numbering stops the visible chapter prefix, rather than renumbering it. Publish only after checking license, pronunciation, audio quality, duration and prices. Never reuse a slug or chapter number for different content after sale; existing purchases are attached to that permanent identity.

**Batch import:** put your licensed MP3/M4A/OGG/WAV files into a directory, e.g.:

```text
001 - First chapter.mp3
001 - First chapter.txt
002 - Second chapter.mp3
003 - Third chapter.mp3
```

Create the novel in Directus first, then run `npm run cms:import -- my-first-story ./my-audio 10` (10 is the per-chapter coin price example). The tool probes actual audio duration with ffprobe, sorts by chapter number, rejects duplicate/existing chapter numbers before uploading, uploads audio and optional same-name transcripts, creates **draft** chapters, and reports progress. It intentionally never publishes, overwrites purchases or deletes an upload automatically. If interrupted, inspect existing drafts and import only missing chapters. The File Library supports uploading multiple files manually; automatic chapter mapping is through this CLI, not a custom multi-upload browser screen.

The site refreshes the CMS catalog on demand (up to 30 seconds of cache); in CMS mode local seed metadata is retained as unavailable placeholders so the existing curated UI is not broken. Admin-published chapters and covers use only the server proxy. CMS failure after cache expiry returns a service error; it does not serve previously priced/published assets from stale snapshots. For very large catalogs (tens of thousands of chapters), migrate to paginated per-book loading and load-test before mass production.

### 3. Private cloud audio storage (optional)

R2 is on hold for this phase. Use the default local Directus uploads volume. When ready for R2, configure a **private** Cloudflare R2 bucket, bucket-scoped credentials and S3 endpoint. Do not enable its public URL, public bucket access or unauthenticated asset permissions in Directus. Use the R2 override **from the first upload** (switching existing storage locations later requires a migration):

```sh
docker compose -f compose.yml -f compose.r2.yml up -d
```

See [Directus storage configuration](https://directus.com/docs/configuration/files). Local Directus volume storage is the default and needs no cloud key. R2 proxy access is supported by configuration but not live-tested here.

### 4. Coin wallet and permanent unlocks (top-ups retired)

The app displays the actual coin balance in the gold coin widget and profile, with a wallet dialog / transaction history. Signed-out users see a dash and are taken to sign-in on tap. Existing accounts keep their coin balances and permanent purchases; **coin top-up is retired** and the top-up routes/UI are removed. Historical `topup_orders`, `topup_claims`, `topup_review_audit`, `subscription_orders`, `subscription_audit` rows remain in SQLite read-only and are never deleted.

Permanent unlocks remain available with coins: 100 coins = $1.00 USD; chapter unlocks are permanent for that slug/number; whole-novel unlocks include **future** published chapters. Buying the bundle after individual chapters does not credit prior spend. Purchases are explicitly confirmed, priced and validated on the server, debited atomically with an entitlement and append-only ledger entry; duplicate/retried purchases cannot charge twice, and a user cannot supply their own price or balance. Audio, transcript, and listen-count endpoints enforce the same entitlement including GET, HEAD and byte ranges. This is server-side access control, not DRM.

### 5. $2.00 USD Monthly Pass via KHQRPay

The only paid plan is **SdabNovel Monthly Pass — $2.00 USD per calendar month, manual renewal (no auto-renew)**. The server creates a KHQRPay payment with an idempotency key and always sends `amount: "2.00", currency: "USD", reference_id: <orderId>`; client-supplied price/currency fields are ignored. The UI opens the returned `checkout_url` in a popup/tab (or shows the QR), while the app goes to `/payment/success?order=<orderId>` which polls only our backend. Set the KHQRPay dashboard **Store settings → Success URL / Failure URL** both to `https://sdabnovel.com/payment/success`: after payment ends the hosted page redirects back 2.5 seconds later with `status`, `payment_id` and `reference_id` appended, and our success page treats `reference_id` as the order id (the redirect is only a hint; webhook/backend status remains the source of truth).

- **Fulfilment is webhook-only:** `POST /api/payment/khqrpay/webhook` verifies the raw-body `X-KHQRPay-Signature` with the official SDK (`khqrpay@0.1.3`, constant-time HMAC-SHA256 over `<t>.<raw body>`, full `whsec_` secret, ±5-minute window from the signature timestamp) before parsing JSON.
- Only a verified `payment.completed` event with `status === "paid"`, matching order reference, matching server price (`requested_amount`/`requested_currency` when present, otherwise `amount`/`currency`) and matching stored payment fulfils an order. Amounts are compared as decimal strings; KHR-linked ABA accounts converting `$2.00 USD` to riel are supported, and the provider's `conversion_rate` is stored with the payment.
- Events with `livemode !== true` (including dashboard `"test": true` events) are acknowledged with `2xx` and change nothing. **Both production and staging require a live key (`kp_live_...`) and ignore all non-live events.** Payment-link references (`link:<id>`) and unknown event types are acknowledged and ignored.
- Duplicate event IDs, duplicate payments for a paid order, and second payments are idempotent or flagged — never double-credited. Completion for held/cancelled/refunded orders, mismatches, unexpected statuses and unknown orders are flagged for manual review.
- **Expiry:** an expired webhook or declined/cancelled checkout does not immediately expire an attempt. About 70 minutes after `expires_at` (and not before), the worker re-reads `GET /v1/payments/:id` and marks the attempt expired only if the provider still reports `expired` **and** `monitoring_gap` is not true. `monitoring_gap` (or `paid` on re-read) becomes `unknown`/flagged and blocks a replacement checkout instead of auto-expiring or auto-fulfilling. A verified late `payment.completed` is still accepted and grants the month.
- The pass grants a UTC calendar month from payment (`Jan 31 -> Feb 28`, leap years `Jan 31 -> Feb 29`), stacks early renewals from the current expiry, and locks paid chapters again after expiry or refund while preserving coin balances and permanent purchases.

Configuration (server-only, never commit real values):

```dotenv
KHQRPAY_SECRET_KEY=kp_live_...
KHQRPAY_WEBHOOK_SECRET=whsec_...
# optional: KHQRPAY_BASE_URL=https://khqrpay.dev, KHQRPAY_STORE_ID=...
# staging hosts only: APP_ENV=staging  (also requires a kp_live_ key)
```

Webhook URL to register in KHQRPay: `https://<your-domain>/api/payment/khqrpay/webhook`. Keep the `whsec_` prefix in the signing secret. If the site is behind Cloudflare, add an allow-by-path rule so `POST /api/payment/khqrpay/webhook` skips other firewall rules/challenges (signature verification still runs), and disable Bot Fight Mode if it blocks deliveries. Full setup, firewall notes and operator procedures are in [docs/KHQRPAY.md](docs/KHQRPAY.md).

### 6. Operator review CLI (server-only)

`server/khqrpay-review.mjs` runs only on the trusted host with access to the SQLite file (`DB_PATH`). It opens the wallet with no API keys and never exposes an HTTP route.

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

`refund` marks the order refunded and revokes the active pass; it does not automatically move money in ABA/PayWay. Process the actual refund through KHQRPay/ABA, then record it here. Coins and permanent purchases are untouched. Legacy `subscription_orders` rows can still be refunded read-only (their original channel is preserved); legacy coin top-ups are not re-enabled. All review actions require an explicit confirmation flag and append to the append-only `khqrpay_order_audit` (or legacy `subscription_audit` for preserved legacy rows). `wallet_ledger` remains append-only.

### 7. Verification

`npm test` covers the original account/state/media tests, mock Directus integration with published/draft data and private file proxying, coin purchase double-spend prevention, persistent balances/entitlements, entire novel plus future chapter access, media failure on unpublish/unavailability, repeatable CMS provisioning, and an actual ffprobe import planner check. KHQRPay tests cover live-key enforcement in production and staging, server-enforced $2.00 USD checkout with idempotency/reuse, retry/backoff and `Retry-After` handling (including 402 quota and 429/503 long waits without sleeping), malformed response rejection, KHR-linked conversion and legacy USD responses, raw-body webhook signature verification (missing/malformed/wrong/tampered/stale), event dedupe and transaction rollback on storage failure, wrong-mode/test/link/unknown events, requested-total matching and mismatch flags, held/cancelled/refunded/failed/expired/monitoring-gap transitions, late completion, every 70-minute re-read outcome, refund/hold/release/cancel/flag CLI flows, append-only audit triggers, preserved legacy rows, success page assets, and the WAL backup/restore drill. All provider interactions use local mocks and synthetic test keys; no real payment was made. `npm run test:browser` needs a usable Chromium installation. Docker, real Directus, Cloudflare R2, Cloudflare firewall rules and live KHQRPay settlement have not been exercised in this environment; complete the checklist in [docs/KHQRPAY.md](docs/KHQRPAY.md) before taking real money.
