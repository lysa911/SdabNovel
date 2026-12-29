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

Requires **Node.js 22.13+** (Node 24 LTS recommended). No third-party runtime packages, API keys, database server or cloud account are needed for development.

```sh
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

- `server/index.mjs`: same-origin HTTP server, SQLite schema, auth sessions, per-user data, catalog, shared comments, account ratings and range-enabled media streaming.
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

Browser mutations must be same-origin. Registration and login use email/password; email delivery, verification, password reset, moderation, admin ingestion UI, billing and entitlement gating are not implemented. Media URLs are public. Do not use this release for paid or restricted content without adding those systems. Listen counts measure authenticated starts, not unique listeners, verified completion or actual time. The application uses one SQLite database and an in-process rate limiter; use a shared datastore/rate-limiting strategy before horizontal scaling. Account state is last-write-wins per key; concurrent edits to the same key can conflict. Offline account writes are not durable across browser closure until the server confirms sync.

## Release notes

- Current build: **v298**, matching the service-worker cache token. The original player gestures and interface are retained, but the clock uses actual audio time and unavailable titles do not simulate playback.
- Local automated checks: JavaScript syntax, API auth/authorization, user isolation, persisted state and comments, ratings, byte-range media, and client sync. Full browser smoke testing still needs a working Chromium installation.

## Credits

Upstream book titles, authors and cover artwork belong to their respective creators and are used here for a non-commercial interface demo. The Lantern at Dawn sample text, generated audio and cover were created for this branch. See `assets/covers/CREDITS.md` for cover sources.

## Admin portal, private media, and coins (PR #1 extension)

The app now supports **Directus Data Studio** for licensed novel metadata and audio. The public audiobook site uses the existing Node backend; Directus is not exposed as the reader's API and cannot change coin balances. Directus has its own PostgreSQL database. Reader identities, wallet ledger, top-up orders and purchase entitlements remain in the existing single-instance SQLite database (WAL, foreign keys, atomic writes). Back up **both** databases and all uploaded files. Do not run multiple replicas of the Node application against separate SQLite files.

### Run locally (no CMS/payment credentials required)

```sh
npm start
# open http://127.0.0.1:4176
npm run check
npm test
```

The original two sample audio chapters are free. Other seed titles are metadata-only placeholders, not licensed audiobook inventory. Top-ups are disabled until staff explicitly enable the verified ABA PayWay manual workflow or configure a trusted automatic payment bridge. The confirmed rate is 100 coins = $1 USD; chapter and bundle prices are still editorial decisions.

### 1. Start the Directus admin portal

Prerequisites: Docker with Compose v2, Node 22.13+, FFmpeg/ffprobe for the bulk uploader. Directus version is pinned to [12.8.0](https://github.com/directus/directus/releases/tag/v12.8.0), PostgreSQL 16. This deployment configuration and setup are **not yet tested against a real container**.

1. Copy `.env.example` to `.env`. Set independent high-entropy values for `DIRECTUS_DB_PASSWORD`, `DIRECTUS_SECRET`, `DIRECTUS_ADMIN_PASSWORD` and a real `DIRECTUS_ADMIN_EMAIL`. For local setup uncomment `DIRECTUS_URL=http://127.0.0.1:8055`. Use `openssl rand -hex 32` for secrets. Never commit `.env`.
2. Start the CMS first: `docker compose up -d postgres directus`.
3. Open `http://localhost:8055/admin` and sign in with the admin email/password configured on first startup. Once healthy run `npm run cms:setup`. This adds two collections, and is additive on repeat runs. It does not delete existing records or overwrite fields.
4. Under Settings → Access Control, create a policy **SdabNovel API Reader** with App Access and Admin Access off. Grant **only Read** for `sdab_novels`, `sdab_chapters`, and `directus_files` (include the fields requested in `server/directus.mjs`; file access can read fields needed by the Directus asset endpoint). No Create/Update/Delete/Share. Create a dedicated active API-only user, assign the policy, and generate a long random static token in that user's profile. Put it into `DIRECTUS_READ_TOKEN`. Never use the admin token here. Keep the Directus Public policy **without any access** to these collections and `directus_files` (including raw file/asset endpoints). Do not rely on custom permission filters being enforced on Core; the backend explicitly filters published status and enforces purchases. Never expose this token to a browser.
5. Create another editor account for day-to-day content management if desired, with only the necessary Studio/File/novel/chapter access. Check [Directus licensing](https://directus.com/docs/licensing/overview) before launch; Directus 12 Core has limits including three Studio seats and 25 collections, while API-only users do not count as Studio seats. More seats/features require an appropriate license.
6. Start the app: `docker compose up -d --build app`. Open `http://localhost:4176`. If using a different host, match `APP_ORIGIN` to the browser's exact origin. The CMS and app are bound to loopback; use separate HTTPS reverse-proxy hostnames for production and set `NODE_ENV=production`, `APP_ORIGIN=https://...`, `DIRECTUS_PUBLIC_URL=https://...`. Restrict the admin hostname to staff/VPN wherever feasible. Do not expose the DB or storage directly.

**Important validation before any paid launch:** test unauthenticated requests to Directus /items and /assets (must deny), backend paid media (must deny), verify private file range responses and published visibility, configure backup and restore drills for PostgreSQL, SQLite and media, enforce HTTPS and test signed payment callbacks in a provider sandbox. Rotate/revoke the temporary setup token, and separate importer/editor privileges from the read-only API token.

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

### 4. Coin wallet and paid listening

The app displays the actual balance in an embossed gold SdabNovel coin widget over the mobile home hero (or a compact desktop header button) and in the profile, with a wallet dialog (packages, orders and transaction history). The branded medallion uses the original SdabNovel mark; signed-out users see a dash rather than a fabricated balance and are taken to sign-in on tap. Each account starts with zero coins. Users explicitly confirm a purchase; prices are fetched and validated on the server. Chapter unlocks are permanent for that slug/number; whole-novel unlocks include **future** published chapters. Buying the bundle after individual chapters does not credit prior spend. These are proposed product rules and can be changed before launch. The backend atomically debits the integer wallet and records an entitlement and append-only ledger entry. Duplicate/retried purchases cannot charge twice. A user cannot supply their own price, balance or payment-credit amount. Neither the CMS editors nor public app get a credit endpoint. Audio, transcript, and listen-count endpoints enforce the same entitlement including GET, HEAD and byte ranges. This is server-side access control, not DRM; authorized recipients can still record or save streamed data.

### 5. ABA-only KHQR top-ups (QR Code for LD flow)

The preferred customer flow is based on the earlier QR Code for LD discussion: **choose coins or enter USD → generate a unique dynamic ABA KHQR → scan in ABA Mobile → automatically monitor the specific checkout → credit the wallet after verified settlement**. The supplied SdabNovel merchant URL is `https://link.payway.com.kh/ABAPAYBF6119852`; do not substitute the LD merchant link. Conversion is **100 coins = $1 USD**. Presets are $1/$5/$10, plus an optional custom $1–$100 amount in exact US cents (one coin per cent). The custom range, 3 simultaneous active QR orders per reader, and 24-hour detached polling window are configurable design decisions in the application code, not bank limits.

**The previous LD test observed a successful $0.01 payment inside a live hosted ABA checkout**, with a fresh QR and an `approved` checkout signal. The successful hosted session does not establish a supported detached verification API or settlement ledger integration. This app will not replay undocumented private checkout requests, reuse bank session tokens, or credit coins from browser-scoped `approved` alone. The reusable Payment Link is not an API credential.

Enable only after connecting a trusted authorized provider adapter that supports both creating a unique USD checkout for the selected merchant and independently verifying its actual settlement:

```dotenv
PAYWAY_QR_ENABLED=true
PAYWAY_MANUAL_ENABLED=false
PAYWAY_PAYMENT_LINK=https://link.payway.com.kh/ABAPAYBF6119852
PAYMENT_BRIDGE_URL=https://YOUR-AUTHORIZED-ADAPTER/checkout
PAYMENT_BRIDGE_STATUS_URL=https://YOUR-AUTHORIZED-ADAPTER/status
PAYMENT_MERCHANT_ID=YOUR-VERIFIED-MERCHANT-ID
PAYMENT_BRIDGE_TOKEN=YOUR-SERVER-ONLY-TOKEN
PAYMENT_WEBHOOK_SECRET=YOUR-32-OR-MORE-CHARACTER-SECRET
```

All URLs must be HTTPS in production; status and creation endpoints must share the adapter's origin. Never expose authentication tokens to readers or GitHub. Keep QR mode disabled until production credentials, merchant identity, real test checkout and reconciliation have been confirmed. The adapter is a separate service, **not included as a working ABA integration in this repository**. Connect the existing LD adapter if it supports this contract; otherwise use an authorized ABA PayWay/KHQR provider with actual merchant settlement verification. The official PayWay integration may require merchant credentials.

**Adapter contract:** SdabNovel POSTs to `PAYMENT_BRIDGE_URL` with a Bearer token and an `Idempotency-Key` equal to its generated order UUID. Body:

```json
{"orderId":"order-uuid","amountCents":250,"currency":"USD","paymentMode":"khqr","paymentLink":"https://link.payway.com.kh/ABAPAYBF6119852","merchantId":"merchant-id"}
```

The adapter must create a new dynamic, fixed-amount provider checkout tied to that exact order and authorized merchant. Return:

```json
{"orderId":"order-uuid","attemptId":"unique-provider-attempt","checkoutId":"unique-provider-checkout","merchantId":"merchant-id","amountCents":250,"currency":"USD","qrString":"EXACT_KHQR_PAYLOAD_FROM_PROVIDER","expiresAt":1790000000000,"checkoutUrl":"https://PROVIDER-HOSTED-CHECKOUT"}
```

`expiresAt` is the provider's real future expiry in epoch milliseconds (maximum 15 minutes when received; example value is illustrative); optional `checkoutUrl` must lead to that same unique checkout, not the reusable payment page. The app checks the dynamic KHQR mode, USD/country/amount and the EMV CRC over exact UTF-8 bytes, rejects reuse of QR content or provider identifiers, then renders the QR locally from the payload with the vendored MIT-licensed [QR Code Generator](https://github.com/kazuhikoarase/qrcode-generator/tree/master/js/dist) (source blob `444522524987df3a4e37c2a5150dc5c8a052bd44`, license in `server/vendor/qrcode.LICENSE`). An internally consistent QR is not proof of payment or merchant ownership. The authorized adapter must independently establish that merchant binding.

Every approximately 3 seconds, the backend POSTs to `PAYMENT_BRIDGE_STATUS_URL` with its server-only Bearer token and `{orderId,attemptId,checkoutId,merchantId}`. The trusted adapter must return the same order, attempt, checkout, merchant, exact `amountCents`, `currency:"USD"`, plus `status`. Supported unpaid/intermediate states: `request_qr`, `pending`, `scanned`, `rqpay`, `processing-payment`, `processing`, `approved`, `expired`, `failed`. `approved` displays **Verifying payment**, not paid. A network error or inconsistent response never adds coins. A bank QR disappears after expiry, and new orders have new QR codes; verified late payments still settle the original owner/order.

Only after authorized merchant settlement is verified may the adapter return (or deliver via a timestamped signed webhook, see section 7):

```json
{"orderId":"order-uuid","attemptId":"unique-provider-attempt","checkoutId":"unique-provider-checkout","merchantId":"merchant-id","amountCents":250,"currency":"USD","status":"settled","transactionId":"canonical-verified-bank-transaction-id"}
```

Use the same canonical bank transaction ID in both polling and webhook responses. Amount, currency, merchant, order, attempt, and checkout must all match; the DB credits coins and ledger atomically and deduplicates confirmations across orders and users. The app polls pending orders even with no reader browser, including expired attempts every ~60 seconds for 24 hours. Signed settlement callbacks remain acceptable afterward. A checkout creation with an ambiguous network failure is not shown as payable; reconcile it in the provider portal before permitting manual remediation. For launch, complete actual provider sandbox/live-small-value testing, merchant reconciliation (including after downtime), failed/late payment operations, refunds, and monitoring.

### 6. Legacy ABA PayWay reusable Payment Link (manual settlement; no API key)

The confirmed conversion rate is **100 coins = $1.00 USD**, i.e. one coin per US cent. Available packages: **100/$1, 500/$5, 1,000/$10**. The server rejects any configured package that deviates from this rate; prior captured orders, if any, remain unchanged. The selected public merchant Payment Link is included in `.env.example` as `PAYWAY_PAYMENT_LINK`. No merchant API key, credential or private payment data is committed. R2 stays on hold.

The [official ABA PayWay Payment Link product](https://www.payway.com.kh/payment-link) supports reusable links and monitoring through ABA Merchant/PayWay Merchant Portal. The [official Payment Link API documentation](https://developer.payway.com.kh/payment-link/overview) requires merchant credentials and an official verification workflow for automated link creation/settlement. A publicly shareable link alone does not bind a paid transaction to a particular SdabNovel account, does not let this application verify an amount, and may have expiry/payment-limit restrictions.

**Before enabling manual mode:**

- Merchant must verify the supplied link belongs to the correct merchant, is active/reusable, accepts customer-entered USD amounts of $1/$5/$10, and accepts the intended ABA payment methods. If it is fixed-amount or single-use, create a suitable replacement or use the official API.
- Staff must have authorized access to the official ABA Merchant/PayWay Merchant Portal, and must be able to verify a canonical PayWay transaction ID, settled amount, currency, merchant account, payment timestamp and customer/order ownership. Never approve a claim based only on a receipt screenshot, browser redirect, or customer-supplied ID. If ownership or payment cannot be independently established, hold/reject and resolve with support; do not credit it.
- Set `PAYWAY_MANUAL_ENABLED=true` in the deployment environment only after testing the actual checkout and merchant reconciliation workflow. It defaults to false. Leave automatic bridge secrets unset in manual mode. App configuration rejects any non-HTTPS/non-PayWay link or conflicting payment modes. No live bank interaction was performed during development.

**Customer flow:** choose a coin package → app creates a pending order with the exact USD amount → open the ABA PayWay link → pay that exact amount → submit the canonical merchant transaction reference from the payment receipt → wait for staff verification → wallet refresh reflects the credited coins. A submitted reference does not credit any coins. Customers cannot submit claims for other users' orders or change the payment amount/coin quantity.

**Staff flow (trusted server CLI; not exposed via HTTP or Directus):**

1. List claims: `docker compose exec app node server/payway-review.mjs list` (or `npm run payway:review -- list` for a host install using the real DB_PATH).
2. Check the actual merchant transaction in [PayWay Merchant Portal](https://merchant.payway.com.kh/). Verify canonical transaction ID, exact settled USD cents, merchant and ownership against the claim. Do not approve if any of these are uncertain. If multiple accounts claim the same transaction, verify ownership and reject the incorrect claims first.
3. Approve only after verification (replace placeholders with actual verified values; example $5 = 500 cents):

   ```sh
   docker compose exec app node server/payway-review.mjs approve ORDER_UUID VERIFIED_TRANSACTION_ID 500 STAFF_ID "Verified in Merchant Portal; matched payer and order" --merchant-verified
   ```

4. Reject incorrect claims, with a support-safe reason. The customer can submit a different corrected reference:

   ```sh
   docker compose exec app node server/payway-review.mjs reject ORDER_UUID CLAIMED_TRANSACTION_ID 0 STAFF_ID "Could not verify payment ownership"
   ```

Staff CLI is deliberately limited to server operators because it can credit money. Decisions and reviewer identity are recorded in an append-only review audit; duplicate approval is idempotent, wrong amounts and replay/reuse of a credited canonical transaction are refused. Use the **same canonical PayWay transaction ID** for every review, not alternative receipt aliases. Customer-supplied claims are not evidence of settlement. The CLI is not a staff web dashboard; build that separately only with a strong operator authorization boundary. Pending manual claims remain reviewable even if new payments are disabled. Review timing, exceptions/refunds, merchant reconciliation, privacy/security and operational support must be defined before taking money.

### 7. Legacy automatic hosted checkout bridge (optional; merchant credentials required)

For legacy hosted checkout (without in-app KHQR), keep `PAYWAY_QR_ENABLED=false`. The automatic integration remains off by default. `PAYMENT_BRIDGE_URL`, `PAYMENT_BRIDGE_TOKEN`, and `PAYMENT_WEBHOOK_SECRET` must all be configured to enable it instead of the manual mode. The same 100-coin-per-dollar conversion is enforced.

The bridge is a **separate trusted backend integration** to be implemented against an approved ABA PayWay/KHQR or other merchant API. This repository does **not** implement an official bank callback, scrape a checkout page, or certify real settlement. The bridge creates an actual merchant order based on the backend's POST body `{orderId, amountCents, currency:"USD"}`, authenticates the backend's Bearer token, and honors the UUID Idempotency-Key. It returns `{checkoutUrl:"https://..."}` for the approved merchant checkout. The reader opens the checkout manually, and can refresh payment orders. Pending orders never increase balance. Do not point this at a public or untrusted arbitrary URL.

After the bridge independently verifies an actual settled payment, matching merchant/account, exact amount, currency and unique provider transaction ID through the provider's official integration, it must send a POST to `/api/payment/webhook` containing:

```json
{"orderId":"generated order UUID","transactionId":"verified provider transaction identifier","amountCents":100,"currency":"USD","status":"settled"}
```

Headers: `X-Payment-Timestamp` (Unix seconds, within 300 seconds) and `X-Payment-Signature` (lowercase hex HMAC-SHA256 using the shared webhook secret over the timestamp, a literal dot, and the exact raw JSON bytes). Never accept settlement solely from a client redirect, screenshot, or browser assertion. The backend independently verifies the HMAC, timestamp, order, amount, currency and transaction uniqueness; credits the immutable captured package coin count in a DB transaction; and safely accepts duplicate callbacks for the same verified transaction. Wrong amounts, invalid signatures, duplicate provider transactions for different orders and unsupported statuses are rejected without creating coins. A provider adapter, official settlement reconciliation, refund policy, expiry/retry handling, production monitoring and actual sandbox payment tests are still required before taking money.

### Verification

`npm test` covers the original account/state/media tests, mock Directus integration with published/draft data and private file proxying, transaction replay/double-spend prevention, wrong/stale signatures, wrong amounts, disabled payments, cross-account isolation, persistent balances and entitlements, entire novel plus future chapter access, media failure on unpublish/unavailability, repeatable CMS provisioning against a mock API, and an actual ffprobe import planner check. LD-style QR tests use synthetic non-payable data and a local authenticated mock provider to cover unique QR generation, custom amount, exact CRC/currency/amount, merchant/checkout binding, approval without credit, verified automatic settlement, expiry/late settlement, cross-user isolation, and replay prevention. Manual PayWay tests cover rate enforcement, opt-in configuration, safe URL restriction, authenticated claim ownership, invalid/duplicate references, competing claims, wrong amounts, CLI-only merchant approval, idempotence and audit records. These use test data only; no actual merchant payment was attempted. `npm run test:browser` needs a usable Chromium installation. Docker, real Directus, Cloudflare R2 and live payment settlement have not been exercised in this environment. The wallet is not launch-ready for real money until those external checks are completed.
