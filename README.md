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
