# SdabNovel

A dark-first audiobook and reading web app demo, built as a dependency-free PWA that runs entirely in the browser. It ships a curated catalogue of web-novel and classic titles with a native-feeling full-screen audiobook player, a continuous morph animation between the mini player and the full player, and local-only shelf, progress, and profile data.

**Live app:** https://sdabnovel-pveqcmibgox.qoder.website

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
- **Library**: saved shelf and listening history with progress, stored in `localStorage`.
- **Book details**: cover, rating, listen count, chapter count, description, Listen / Read actions, likes, comments, and bookmark.
- **Audiobook player**:
  - Expanded player with Cover and Text pages, chapter pager, 15-second skip, scrubber, playback speed, sleep timer, chapter list, bookmarks, and narrator passage highlighting.
  - **One-surface morph** between the docked mini bar and the full-screen player: the card, artwork, controls, and content are painted from one progress value so the bar reshapes into the player instead of cross-fading between two layouts.
  - **Free gesture control**: contract the mini bar continuously by swiping left, right, or down — the bar's box, corner radius, cover, title, and controls scale/round/fade with the finger, and spring back if released below the dismiss threshold.
  - **Same-finger morph handoff**: keep the finger down and turn upward from any drag to morph into the full player from the bar's live displaced, scaled, and rounded box; pull back down to exit the morph into a live bar drag at the same box and slide home to rest — no snap and no stuck state.
  - **Dismiss**: swipe the mini bar down, left, or right past the threshold to close the player; tap the bar to expand it.
- **Community**: quotes and reader chatter attached to catalogue books.
- **Profile**: local sign-in, reader level and stats, editable Top 4 shelf.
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

## Tech stack

No framework, no build step, no external runtime dependencies:

- `index.html` — app shell and dialog surfaces
- `styles.css` — theme tokens, layout, motion and glass surfaces
- `app.js` — catalogue data, views, player engine, gestures, morph painter, local storage
- `sw.js` — service worker offline shell and cache version token (`sdabnovel-vNNN`)
- `manifest.webmanifest` — PWA metadata and icons
- `assets/` — covers, icons, screenshots (cover credits in `assets/covers/CREDITS.md`)

All persistence is local to the browser. Sign-in creates an on-device profile; there is no backend or credential storage.

## Run locally

Serve the repository root with any static file server, for example:

```sh
npx serve .
# or
python -m http.server 4176
```

Then open `http://localhost:4176/`. Append `?theme=dark` or `?theme=light` to force a theme. The service worker registers on `localhost` / HTTPS; bump both `APP_VERSION` in `app.js` and `CACHE` in `sw.js` when shipping a change so clients pick up the new build.

## Release notes

- Current build: **v297** (`APP_VERSION = "v297"`, cache `sdabnovel-v297`)
- Deployment: published static `dist/` mirror of the app files to the live Qoder Sites address above.
- Recent work focused on the mini-player gesture system: reversible morph/drag handoff, 2D finger-following reshape, continuous content fade/lean, dismissal in all directions, and flicker-free diagonal dismiss/snapback handling.

## Credits

Book titles, authors, and cover artwork belong to their respective creators and are used here for a non-commercial interface demo. See `assets/covers/CREDITS.md` for cover sources.
