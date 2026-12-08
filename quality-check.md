# Quality check

Verification against `design.md`. Each row states how it was checked. Rows
marked **unverified** were not measurable in this environment and must not be
reported as passing.

Last run: 2026-12-08. Viewport 406×662 CSS px (390px layout width after the
scrollbar), Chromium via the in-app browser. The browser surface was **hidden**
(no visible viewport), so this run is measurement-only — no screenshots exist
for this redesign.

## Tooling traps that produce false results — all hit in this project

1. **A hidden browser page freezes rAF and CSS transitions.** Computed styles
   read mid-transition return the *start* value (a light-mode dock reported the
   dark `#f5f5f7` text). Classes toggled inside `requestAnimationFrame`
   (scroll-driven bar title, Shorts activation) never apply. Timers are also
   throttled: an awaited 100ms sleep can take ~1s, which falsely failed the
   double-tap window (320ms). For audits: inject
   `*{transition:none!important;animation:none!important}`, call the function
   (`activateCurrentShort()`, `paintHero()`) directly, and fire double taps in
   the same tick.
2. **`getComputedStyle` returns `oklab()` / `color(srgb …)` for `color-mix()`.**
   Normalise every colour through a 1×1 canvas and read alpha from the pixel
   data; do not parse the numeric list as RGB.
3. **Text over imagery is invisible to a background walk.** `.hero-copy` and
   `.short-*` were excluded and are checked by hand against the scrim
   (white on ≥62% black → ≥12:1).
4. **Sibling-painted backgrounds are invisible to an ancestor walk.** The dock
   labels sit on `.dock-glass`, a sibling. Check those against the worst-case
   composite (glass fill over black) — `#8e8e93` at 78% fill over black is
   6.3:1.

## Results

### Colour contrast

Automated sweep over every visible text node on Home + the open details sheet.
Hero copy and Shorts copy were excluded (over imagery) and computed by hand.

| Theme / surface | Nodes | Failures | Minimum |
| --- | --- | --- | --- |
| Light, Home | 57 | 0 | 5.11 (`--muted` metadata) |
| Dark, Home | 57 | 0 | 6.44 (`--muted` metadata) |
| Light, sheet open | 97 | 0 | 5.11 |
| Dark, sheet open | 96 | 0 | 5.54 (chapter numbers) |

Hand-checked: hero title/author on the scrim (white on ≥86% black at the
baseline); Shorts quote on the shade (≥88% black); seal glyph `--link` on
`#fff` and `#0f0f11`; white on `--accent` (4.85:1); chip pressed state is
`--ink` fill with `--bg` label.

### Layout and geometry

| Check | Result |
| --- | --- |
| Horizontal overflow | pass — `scrollWidth − innerWidth = 0` at 406px; scrollbars are hidden (`scrollbar-width: none` on the root and on sheet/search scrollers) so the layout gets the full width and page scrolling still works (`scrollY` changes) |
| Hero card | pass — 273×364 (3:4), snap-centre, 78% basis |
| Hero title | pass — 25.96px at 406px (clamp) |
| Grid | pass — two 168px columns, 14px gap, 24px row gap |
| Page title | pass — 34px, weight 700 |
| App bar | pass — 52px sticky; compact title/rule only when `html.is-scrolled` |
| Dock | pass — 56px, four items, safe-area padding |
| Sheet | pass — 88dvh (583px), art 116×155 (3:4), seal 52, close 40, chapter rows 48 |
| Search overlay | pass — field 296×44, Cancel 60×40, rows 75px |
| Shorts | pass — feed and card 406×662, chrome hidden (`display:none`) |
| Grid density | pass — 19 books, no ragged spans |

### Interaction

| Check | Result |
| --- | --- |
| Hero card → details sheet | pass — `drawer.open === true`, title "Renegade Immortal" |
| Seal save | pass — `aria-pressed` false→true, label flips, `is-saved` + `is-stamping`, persisted to `sdabnovel-saved` |
| Chapter select | pass — chapter 3 gets `is-now` + `aria-current`, chapter 1 clears |
| Sheet close | pass — `open === false`, `body.has-modal` removed |
| Search by name | pass — "immortal" → 2 rows, first "Renegade Immortal" |
| Search keyboard | pass — ArrowDown highlights, Enter opens details and closes overlay |
| Genre chip filter | pass — "Fantasy" → 4 books, count updates, "All" restores 19 |
| Library | pass — 2 saved cards, bar title "Library" |
| Shorts | pass — activates first card (called directly), opens details from the book card |
| Theme switch | pass — `--bg` #f2f2f7 ↔ #000000, meta theme-color follows, stored choice honoured on reload |
| Hero aura follows the shelf | pass — scrolling to card 3 sets `--aura` to its chroma `#ae6b31` and moves the dot |

### Structure and semantics

| Check | Result |
| --- | --- |
| Images without `alt` | pass — 0 |
| Buttons without an accessible name | pass — 0 |
| SVGs without `viewBox` | pass — 0 |
| Dialogs labelled | pass — Search (`aria-label`), details (`aria-labelledby`) |
| Input font size | pass — 16px |
| Console errors / warnings | pass — none |
| Failed network requests | pass — none |
| Targets ≥ 40px | pass — chips 40, chapters 48, dock 56, seal 52, close 40, Cancel 40, Shorts actions 48 |
| One `h1`, in the app bar, naming the current view | pass — after removing the in-content page title: a single `h1` ("Discover", 20px, opacity 1 at rest) inside `.app-bar`; Library keeps no `h1`; heading flow is `H1 Discover → H2 All books`; the eyebrow starts 6px under the 52px bar |

| Landing entrance (shelf + chips rise on the spring) | `boot-in` present after load, hero and chips at opacity 1 / translate 0; hidden tabs get it immediately, 900ms head-script fallback |
| Shelf parallax (cover drifts 12px inside the card) | centred card `translate3d(0) scale(1.055)`; first card +2.4px at rest; off-centre card +12px; no horizontal overflow (−16) |

| Dock persists over Shorts (tab-to-tab switching) | dock `display:block`, 56px, z 50 above the feed; app bar hidden; `elementFromPoint` at the dock hits the Home tab; tapping Library switches view and moves `aria-current`; copy/actions raised to 70/78px |
| Dock contrast over full-bleed covers | fill raised to `--bg-2` at 94% only in Shorts: light reads `oklab(…/0.94)` white — idle `#66666c` ≥ 4.98:1 over any cover, active `#000`; dark idle `#8e8e93` ≥ 5.1:1 |

| Motion coverage | `viewIn` on view switches, `rowIn` with 14ms stagger on search rows / sheet chapters / TOC rows, `gridSwap` on filter changes, press .95 with the spring — verified by computed animation names in a live iframe |
| Responsive 320×568 | no horizontal overflow; hero 217px; grid 2×133; player full-screen fits; pills 280px, no wrap |
| Responsive 375×812 | no overflow; Text page renders passage + note + blurb; pills 335px; dots flip aria-hidden |
| Responsive 768×1024 | grid 3×221; player becomes a centred 472×860 card, radius 30, blurred backdrop; actions bottom-anchored (754/768) |
| Responsive 1280×800 | content column 1080; continue card 640 centred; dock items 520; grid 5 columns; player card 472×736 at (404,32); no overflow |
| Short viewports | `max-height:560px` compacts the pager to 150px, title 19px, pills 36px so the player never opens scrolled |

| Bug: sheet "double pop" when opening a novel | two causes: (a) the sheet ran rise + group stagger + new per-row stagger at once — the duplicates were removed; (b) the morph suppression class was cleared when the view transition finished, flipping `animation-name` from `none` back to `sheetUp`, which restarted the entrance. `is-morph` now persists until close. Verified: animationName `none` at 150ms and 950ms, class removed only on close; same for the player's `npIn` |
| Bug: `openNp` bound directly to a click event | event object passed as morph source and threw; rebound explicitly (found earlier this pass) |

| Smoothness pass (main-thread work out of the transition) | sheet DOM pre-built before `startViewTransition`; recents sync deferred — verified `localStorage` recents null at 100ms, written at ~900ms; one transition call; `is-morph` + `animation:none` still hold |
| Blur suppression under modals | `dock-glass` `backdrop-filter: none` while `has-modal`, restored to `blur(24px) saturate(1.8)` on close; backdrop fade animation removed so the blurred scrim is rasterised once |
| Cached scrollbar width | `sbw` measured on load/resize; `openSheet` no longer reads `clientWidth` inside the snapshot callback |

## Demo player (2026-12-09, at the user's direction — simulated, labelled)

| Check | Evidence |
| --- | --- |
| Start from details sheet | bar appears, `is-playing`, sub "Chapter 1 · 8:08:23 left"; `body.has-player` and 160px workspace padding |
| Timeline advances | sub decrements across ticks; progress fill follows `pos/total`; state saved to `sdabnovel-player` |
| Full-screen player (final) | flat `#0d0d10→#060608` surface (no blurred cover, no glow); Poster/Text ARIA tabs; art pane `clamp(212px,36vh,290px)`; slider 366×40; white disc 70px; pills 40px |
| Poster/Text pages = swipe pager + dots | init 0%/100%; mid-drag follows (−51.9%/48.1%) with `is-dragging`; release past threshold settles to −100%/0%, dot 2 on, aria-hidden flips; a 30px drag stays put; dots 26×26 toggle both ways; art tap opens Text (a drag no longer triggers it, guarded by a 350ms swallow) |
| Continue → player morph | instrumented `startViewTransition`: 1 call; `np.is-morph` during; art name cleared after (0 named elements); only from the Poster page and an on-screen source |
| Premium details | active dot renders as an 18px pill; Text eyebrow reads "Chapter 1 · The Boy Who Would Not Die" with the demo note under the passage; press compression (.95, spring) on pills, disc, skips, Continue card, chips, glyph buttons |
| Bug found and fixed | binding `openNp` directly to the mini-bar click passed the **event** as the morph source — `onScreen` threw and the player never opened; now bound via `() => openNp()` |
| Text-page contrast | label 5.36, blurb 6.24, author 8.66, demo tag 10.28; passage read white / unread .35 at 19px/700 (large-text 3:1); inactive dot 42% white ≈ 3.2:1 non-text |
| Backdrop decision | blurred covers ghost their baked-in lettering and gradient glows match the user's banned "AI blob" pattern — the player is flat by design now |
| Glass action pills | Timer (Off→15m→30m verified), Speed (1×→1.25×), Chapters opens 目录; icons + value on one line; targets 40px |
| Player contrast | 10 player text nodes measured directly against black (worst possible backdrop): min 6.48:1; pills composite lighter, text > 14:1 |
| Tooling note | the page-wide walker returns partial counts when two `<dialog>` top layers are stacked; audit the player subtree directly instead |
| Chapters sheet (目录) | opens over the player, 16 real rows with durations, active row filled and in view; picking row 9 seeks, closes the sheet, and returns to the player at "Chapter 9 of 16" |
| Screenshot-found bugs fixed | chapter list collapsed to 0px as a flex child (`flex:0 0 auto`); dark-player white text made the chapters sheet white-on-white; auto-focus put a red ring on the close button; the sheet scrolled itself instead of its list |
| Contrast with player / chapters open | 86 and 136 text nodes, 0 failures, min 4.67 |
| Demo labelling | "demo" in the mini subtitle, "DEMO AUDIO" pill on the player, "Demo audio" on Continue, "Play demo" on the sheet button, Library note "Audio is simulated for this demo." |
| Speed | chip cycles 1× → 1.25× (0.75/1/1.25/1.5/2), persisted |
| Segment seek | tapping segment 5 seeks to chapter 5 ("Chapter 5 of 16", segment 4 active) |
| Pause | clears `is-playing` on both bar and sheet |
| Continue card | visible on Home: "Chapter 5 · demo audio", 5:56:20 left, rail 27.04% |
| Persistence | reload restores the paused bar, sub and Continue card |
| Shorts | player `display:none`, dock stays, "Listen" starts demo for that book |
| Demo labelling | "demo" inside the mini subtitle ("Chapter 7 · demo · 4:54:15 left"), "Demo audio" on the Continue section, "Simulated playback · demo only" in Now Playing, "16 chapters · demo" in the foot, "Play demo" on the sheet button, Library note "Audio is simulated for this demo." |
| Contrast with player + rails | 75 text nodes, 0 failures, min 4.53:1 (light and dark) |
| Targets | play 44×44, player bar 56, track ≥44, Now Playing: main 60, skip 48×44, speed 40 |

## Home rails are honest (activity, not playback)
| Home rails update from the seal | `toggleSaved` re-renders the rows; same data source as Library (`sdabnovel-saved`) |

## 60fps.design benchmark (2026-12-09)

Reference shots studied: *Plasma Duo Style Bottom Sheet Open* (card → sheet,
spring, background blur, shared element) and *Peaks Card Scale Morph* (detail
→ card morph with the surroundings settling).

| Gap found | Fix | Evidence |
| --- | --- | --- |
| Exit was a plain close; the reference pattern morphs back to the card | Reverse shared-element morph on button, backdrop and Escape | instrumented `startViewTransition`: 1 call on open, 1 on close; source off screen → plain close; no names left (`named: 0`) |
| Sheet used a cubic-bezier, not spring physics | `--spring` = sampled damped spring (ζ .85, ω 30) via `linear()`, cubic-bezier fallback | token resolves to `linear(0.000, 0.094, …)`; sheet `animation-timing-function` matches |
| Content arrived with the sheet in one block | 4-step stagger (0.05–0.16s delays) when opening without a morph | delays read 0.05s / 0.16s; `is-entering` removed after 700ms |
| Backdrop blur 4px | 8px | computed on `::backdrop` |
| No guard against morphing from/to an off-screen cover | `onScreen()` required both ways | off-screen close took the plain path (0 transition calls); on-screen took the morph |
| No state-change feedback on chrome (reference: Apple Books menu pop, tab pops) | Dock icon pops from .82 on the spring; theme icon rotates in; chip changes fade the grid up 6px; search scales from .988 | classes present then cleared (460/320ms); computed animation names `dockPop`, `iconSwap`, `gridSwap`, `searchIn`; boot adds no pop (`prev === name` guard) |

Deliberately not adopted, because the screen does not exist honestly: the 3D
page flip (no reader view), splash/mascot/onboarding intros, confetti, counters
and tickers. The shared-element corpus (91 shots) confirmed the cover ↔ sheet
morph as the right pattern for this app.

All existing checks re-run after the change: drag spring/dismiss, double-tap,
recent searches, sheet targets, console — no regressions, no console errors.

## Interaction pass (2026-12-09) — "serious interactive"

All checked with synthetic pointer/mouse events in the page; no screenshots
exist, so every *appearance* claim below is logic-only.

| Interaction | Evidence |
| --- | --- |
| Drag 60px then release | sheet followed to `--drag: 60px`, backdrop `--bd .857`; release → `is-springing`, sheet open; vars cleared after 320ms |
| Drag 200px with waits | followed (`--bd .524`); release → `is-closing`, closed after 240ms; classes and vars clean |
| Drag velocity guard | a 60px jump in one frame no longer dismisses (velocity clamped to a 16ms window; needs 70px + 0.9px/ms, or 140px) |
| Cover morph | sheet open 60ms after tap; `is-morph` during; source name cleared in the swap; sheet art name cleared by 960ms; zero elements left with a transition name; no console errors |
| Morph fallback path | search-result open (no source image) renders and opens without `is-morph` |
| Double-tap save | single tap: no save, no burst; double tap: saved, `aria-pressed=true`, label "Saved", burst placed at tap coords and removed < 720ms, live region "Saved to library" |
| Tap-through guard | clicks on any `button` inside a Short are excluded from the double-tap detector |
| Recent searches | pick → `["immortal"]` stored; reopen → chip rendered; chip tap → input "immortal", 2 rows; empty state hint present |
| XSS in search | `x<img src=x onerror=…>` renders as literal text (`window.__pwned` undefined); no-match message built with `textContent` |
| Theme reveal | dark ↔ light within 60ms, `metaTheme` and storage follow, no console errors (circle animation itself unverified visually) |
| Scrollbar compensation | body `padding-inline-end: 16px` while any dialog is open |
| Sheet targets | close 40×40, seal 52×52, chapter row 350×48, grab zone 350×34 (gesture surface, not a control) |
| Contrast with sheet open | 96 text nodes, 0 failures, min 5.11:1 (light) |
| Console across all of the above | none |

## Optimization pass (2026-12-08, after the redesign)

| Change | Verified by |
| --- | --- |
| Theme applied before first paint (inline head script, class on `<html>`) | `html.className === "theme-light js"` and meta `#f2f2f7` immediately after load; stored dark → `theme-dark` + `#000000` |
| Overscroll canvas matches theme | `html` background now `var(--bg)`; previously hard-coded `#000` and wrong in light mode |
| Dock selection no longer uses a JS-sized pill | `#dockPill` absent from DOM; no `moveDockPill` references |
| Bar blur only in the scrolled state | computed `backdropFilter: none` at rest, `blur(20px) saturate(1.6)` with `is-scrolled` |
| Shorts built lazily on first visit | feed children = 0 at boot, 19 after opening Shorts; activation still lands on the first card |
| Shorts paint containment | `contentVisibility: auto`, card height 662, section offsets 0 / 662 / 1325 |
| Aura repaints once per settled swipe | aura still `#3a6c50` 90ms after the swipe, `#ca4f21` after 150ms; dot index updates immediately |
| Image hints | first hero cover eager + high priority, all others lazy + `decoding="async"` with explicit 480×640 |
| Cover edge hairline added (0.5px inset, themed) | rule present; visually unverified |
| Re-audit after the changes | light 57 nodes 0 fails min 5.11; dark 57 nodes 0 fails min 6.44 — unchanged |
| Console after all optimization interaction | none |

Image budget: 19 covers = 456KB; shell HTML+CSS+JS = 57KB; icons not loaded on the page.

## Enhancement pass (2026-12-08, after optimization)

| Change | Verified by |
| --- | --- |
| Focused shelf: neighbour cards at scale .955, centred card at 1 | first card `--shrink` .104 → matrix .995; second .669; computed transform matches |
| Snap-stop on shelf cards and Shorts | `scroll-snap-stop: always` present; exact-one-card stepping is a gesture behaviour, **unverified by hand** |
| Saved covers carry a 24px seal mark | 2 saved slots render `.save-mark.is-on` inside `.grid-art`; aria-label gains ", saved" |
| Grid count is "19 books" | `getElementById('gridCount').textContent === "19 books"` |
| Shorts counter pill 01 / 19 | opens at "01", after one card "02"; total set from data (`/ 19`); pill 67×31, white on rgba(0,0,0,.42) ≥ 9:1 worst case |
| Search opening hint | `Search by title, author, or genre.` present when the field is empty |
| Hover states (image scale, rows, chips, dock) | rules scoped with `:not([aria-current])` / `:not([aria-pressed])`; **unverified** — no pointer in this surface |
| Press states on chapter and search rows | rules present; **unverified visually** |
| Contrast after the pass | light 57 nodes 0 fails min 5.11; dark 57 nodes 0 fails min 6.44 |

## Open issues — unverified or unbuilt

1. **No screenshot exists for this redesign.** Every claim above is a computed
   style, a geometry measurement, or a scripted interaction. Whether the cover
   shelf, the aura wash, and the seal actually *look* good is unverified. This
   is the largest risk and must be closed before the design is called done.
2. **Desktop (≥760px) is unverified.** The 1080px container, 4-up grid,
   `340px` hero basis and centered 760px sheet are written but never measured;
   the automation viewport could not be resized.
3. **Scroll-driven bar title is rule-verified, not event-verified.** Forcing
   `html.is-scrolled` produces opacity 1 on the title (with transitions off);
   the scroll listener path could not run in a hidden page.
4. **Focus rings are unverified visually** — rules exist globally and on
   `.skip-link`.
5. **`prefers-reduced-motion` and `prefers-reduced-transparency`** are present
   in source and were not toggled at runtime (cannot emulate media features in
   this surface).
6. **Real iOS safe areas, rubber-band scroll, and dialog behaviour on Safari**
   are unverified — Chromium only.
7. **Light mode coloured shadows** fall back to neutral greys by design; that
   choice is unverified by eye.
8. **Performance is unmeasured.** Static files, no framework, images lazy below
   the hero — inference, not a measurement.
