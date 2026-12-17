# Quality check

Verification against `design.md`. Each row states how it was checked. Rows
marked **unverified** were not measurable in this environment and must not be
reported as passing.

Last run: 2026-12-09. Viewport 406×662 CSS px (390px layout width after the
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

| Search match highlight | typing "empress" renders `<mark>Empress</mark>` in accent ink inside the row title |
| Cover fade-in | 35 page images marked `.img-fade`; the decoded pair reveals immediately, lazy covers fade on load (MutationObserver covers dynamically built cards) |
| Chapter-turn crossfade | jumping to the next chapter flips the label, adds `is-turning` and removes it by ~320ms; `turnText` keyframes present |
| Chip + rail polish | selected chip computes `chipPop`; mini rails snap at card starts (`x proximity`); active Short's cover settles from 1.05 → 1 |
| Selection colour | accent-tinted `::selection` in both themes |
| Console after the batch | clean |

## Front-end + transition pass (2026-12-08)

| Check | Evidence |
| --- | --- |
| Panel exits | details X adds `is-closing`, dialog still open at 100ms, closed by ~340ms; player X the same (`is-closing` true at 100ms); TOC and search use the same helper (240/180ms) |
| Re-entry safety | `openSheet` clears `__closeTimer` and `is-closing`, so reopening during an exit never closes fresh content |
| Play demo handoff | one tap: demo starts, drawer closed, `np.open` true — the sheet no longer sits behind the player |
| Shorts choreography | `.short.is-active .short-copy` computes `animation: shortIn` (14px + fade, spring) each activation; actions stagger 60ms behind |
| Press feedback | mini cards press-scale their art; dock icons compress to .9; chapter rows ease their selected colors |
| Console after all flows | clean |

## Motion perfection pass (2026-12-08)

| Check | Evidence |
| --- | --- |
| Duration tokens | 23 `var(--d-*)` uses; zero literal durations left in any `transition` declaration (grep) |
| Engine fills via transform | `#playerFill` moves `scaleX(0.0094 → 0.0095)` over 1.3s; pause leaves the transform frozen with **0** `paintPlayer` calls and no post-pause creep |
| Scrub fast path | range `input` → **0** full paints, position label updates; `change` → exactly **1** paint |
| Save throttling | localStorage write every 2s via the loop; hidden tab driven by a 1s interval (rAF is frozen) |
| Karaoke layers | base/read texts identical; read layer clipped by `--read`; updates gated to Text page at 4Hz; base contrast 3.13 (19px/700 large-text 3:1), read 19.78 |
| Continue → player (now a plain slide) | the poster-fly morph and its shared element were **removed at the user's request**: opening costs **0 view-transition calls**, the player rises with `npIn`; the same for the detail sheet (`sheetUp`, 0 calls). The theme reveal still uses exactly 1 call with `theme-vt` scoped |
| Theme VT scoping | `html.theme-vt` present during toggle, removed after; the only remaining view transition is the circular theme reveal |
| Hero aura crossfade | alternates `aura-b` with `--aura-a/--aura-b` (verified #ae6b31 then #ca4f21), opacity layers only |
| Pager flick | 28px high-velocity flick flips Poster→Text→Poster (dot 1 then 0); distance path unchanged; environment caveat: hidden-page timers stretch a 20ms gesture to ~1s, so velocity must be tested same-tick |
| 目录 persistence | first row node identity survives close/reopen (no rebuild, no re-stagger) |
| Focus/scroll hardening | hero centring only on `:focus-visible`; player restores opener focus with `preventScroll`; observed 970px jumps traced to the browser's scroll restoration plus the live user scrolling the preview — not to app code |
| Console | clean after all of the above |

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
2. ~~Desktop unverified~~ — resolved 2026-12-09 via 1280px iframe (1080 bar, 5-col grid, 319px hero, no overflow). Original note: The 1080px container, 4-up grid,
   `340px` hero basis and centered 760px sheet are written but never measured;
   the automation viewport could not be resized.
3. ~~Scroll-title event path~~ — still rule-verified only on this hidden surface. Forcing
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

## Functions pass (2026-12-08)

| Check | Evidence |
| --- | --- |
| Per-book resume | book A advanced to 17,229s and book B to 60s independently; `startDemo(A, 1, resume)` reopened at 17,229s / Chapter 10; the sheet printed "Resume at Chapter 10 · 4:47:09"; both keys persist |
| Bookmarks | two marks stored (second +10s), rendered newest-first ("Chapter 10 · 4:47:21"), × removed one, 5s duplicate guard and 20 cap in code |
| Related rail | Renegade Immortal (Xianxia) shows 2 peers; tapping lands on Alchemy Emperor's sheet with the `content-in` swap |
| Genre index | All genres chip → 21 rows with counts; picking Romance filters to 3 books, closes the sheet and marks the chip |
| Copy + deep link | clipboard captured `…/index.html?book=the-god-eater`, toast `.show`; loading `?book=remarried-empress` opened that sheet on boot |
| Settings | Dark stores and paints its segment; Auto clears the key and follows the OS; progress clear hides the player and removes `sdabnovel-player` + `progress` with a "Cleared" toast |
| Keyboard | ArrowRight 0→16s, Space paused, all keys blocked while a dialog is open |
| New-surface contrast | settings row 16.6 / small 5.54 / active segment 19.29 / note 5.87; genre name 16.6 / count 5.54 / meta 5.87 |
| New targets | set rows 48, genre rows 48, seg buttons 40, sheet-copy 44, bookmarks jump 48 / delete 44 |
| Console | clean through all of the above |

## Polish pass (2026-12-09)

| Check | Evidence |
| --- | --- |
| Chips affordance | mask gradient present (`chipMask: true` on a fresh load); `.is-end` toggles after scrolling to the end; `selectGenre` scrolled the chip rail to 382px and revealed the chip |
| Hero dots | 6 buttons with "Show {title}" labels, exactly 1 `aria-current`; centred card 3 activates dot index 2; row height 24 |
| 目录 guard | computed `max-block-size` resolves to 199.68px at 662px height (the `max(132px, …)` form is active) |
| Toast anchoring | 124px above the bottom with the player visible; rule falls back to 76px (measured after progress clear earlier) |
| Deep link lifecycle | `?book=hidden-marriage` opens the sheet on boot; closing leaves `location.search` empty |
| Dead code | `.sheet-note` rules and `@keyframes iconSwap` removed; `#themeToggle` remnants gone |
| Desktop metrics (1280 iframe) | bar 1080, 5-column grid, hero 319, hero-dot row 24, page overflow 0 |
| Media blocks | `prefers-reduced-motion` and `prefers-reduced-transparency` blocks present in the parsed stylesheet |
| Light theme | aura `::before` at 0.34 opacity as designed; theme classes correct |
| Stale-SW trap (new) | the 1280 iframe served a pre-mask stylesheet from an old service-worker cache — unregistering + clearing `caches` restored current CSS; SW cache bumped to `sdabnovel-v3` |
| Console | clean across all probes |

## Homepage iOS pass — 2026-12-09

Supersedes the chrome rows above where they disagree (bar `h1`, dot pill,
toast offsets, dock height).

| Check | Result |
| --- | --- |
| Large title | 34px/700 at y=52 under the 52px bar; bar title opacity 0 at rest; `html.title-inline` flips when the title bottom crosses the bar (scrollY 32 → 52 in the probe) |
| One heading per view | Home `H1 Discover`, Library `H1 Library` (hidden view); the bar title is a `p` with `aria-hidden` |
| Tab re-tap | active-tab click calls `scrollTo({top:0, behavior:'smooth'})` and does not switch views |
| Floating dock | capsule 382×62 at x=12, 10px above the bottom at 406px; 296 at 320px; capped 460 and centred at 768/1280; radius 30; active tint `--link` |
| Player pill | 382×60 at x=12, bottom 80, 8px above the dock, radius 22; workspace padding 184 |
| Contrast (transitions off) | light: active 5.79, idle 5.52, glyph 5.36, title 18.8; dark: 6.63 / 5.78 / 7.38 / 19.3 against the composited glass |
| Shorts clearance | copy 88 / actions 94 above the safe area → 16 / 22px over the dock top |
| Toast | 94 normally, 166 with a player → 28 / 32px clearance |
| Hero dots | 7px, active 85% ink, idle 20%; labels and `aria-current` unchanged |
| Eyebrow | "New this week", 13px/600, no uppercase |
| Overflow | 0 at 320 / 406 / 768 / 1280; console clean |

## Motion craft pass — 2026-12-09

| Check | Result |
| --- | --- |
| `[hidden]` bug (found + fixed) | author `display` rules beat the UA `hidden` rule: the empty player pill and "Show all" were always on screen. Base `[hidden]{display:none!important}` added; cold start (player/progress cleared) now shows player `display:none, h=0`, no Continue section, "Show all" `display:none`; filter flow re-checked (Romance → flex 40px, reset → none) |
| Player entrance | `playerIn` on `#player:not([hidden])`; starting a second book toggles `is-swapping` → `playerSwap` on art + meta |
| Continue card | `cardIn` present on build |
| Section head | filter click toggles `is-swapping` on `.sec-head` and the grid; `gridSwap` in `getAnimations()` |
| Press highlights | rules parsed: covers `::before` at 7% on `:active`, hero card `scale: .97`, dot `scale: .75`. `:active` itself **unverified** (no pointer in this surface) |
| Scroll-driven aura | two `auraDrift` animations on a real `ScrollTimeline`, range 0–640px; `@supports (animation-timeline: scroll())` guard; reduced-motion block sets `animation: none` on both layers |
| Typography | `text-wrap: pretty` on grid titles |
| Overflow / console | 0 at 406; console clean |

## App-behaviour pass — 2026-12-09

| Check | Result |
| --- | --- |
| Tab scroll memory | Home 900 → Library opens 0 → scroll Library to 100 → Home restores 900 → Library restores 100. Stored before the old view hides (hiding clamps `scrollY` to 0); restore uses `behavior:'instant'` because `scroll-behavior:smooth` froze the two-arg form in the hidden tab |
| Re-tap | still calls `scrollTo({top:0, behavior:'smooth'})` and stays on the view |
| Mini card meta | 10 rail cards, all with `.mini-author`; card 168px tall |
| Reduced transparency | `.player` joins the media block: no backdrop blur, `--bg-2` fill |
| Dialog semantics | settings gear and dock search carry `aria-haspopup="dialog"` |
| Overflow / console | 0 at 406; console clean |

## Depth pass — 2026-12-09

| Check | Result |
| --- | --- |
| Light elevation | `.grid-art` and `.mini-art`: `0 1px 2px .05`, `0 6px 16px -8px .12`, `0 16px 32px -20px .16`; hero adds `0 44px 80px -48px .38` |
| Dark chroma glow (bug fixed) | the aura layer was baked to black because `var(--aura)` sat inside a token on `<html>`. Recomposed on `.theme-dark .grid-art/.mini-art/.hero-card`; measured per-card oklab chroma (green cover `oklab(.49 -.066 .027)`, magenta `oklab(.40 .073 -.025)`) |
| Edge ring | `--edge` bumped to `rgba(0,0,0,.08)` light / `rgba(255,255,255,.1)` dark |
| Chrome | dock + player `0 24px 48px -22px .5` + `0 6px 16px -8px .25`; scrolled bar `0 14px 28px -24px .45` (verified with `is-scrolled` forced) |
| Hero wash | light aura 0.34 → 0.42 |
| Overflow / console | 0; clean |

## Layout frames — 2026-12-09

| Check | Result |
| --- | --- |
| Cover rings | 1px inset `rgba(0,0,0,.14)` on hero, grid, mini, Continue art, player art, search thumb, sheet art (`::after`, so layout is unchanged); dark swaps to `rgba(255,255,255,.16)` |
| Continue card | real 1px `--line` border (computed used width 0.8px at this DPR), height 101 |
| Chips / search field | ring at `--line` instead of `--line-soft` |
| Chrome rims | dock glass and player pill 1px `--glass-line` (12% black light / 12% white dark) |
| Overflow / console | 0; clean |

Reverted the same day: the "1px frame on every element" pass was rejected
("nope") and rolled back to the `.5px` edge ring / `.5px` glass hairline.
Kept: the three-plane shadow lift and the dark chroma glow.

## Genre browse panel — 2026-12-09 (from the user's sketch)

| Check | Result |
| --- | --- |
| Panel | `#genrePanel` at x=20, 1px `--line` border, radius 22, surface fill; no page overflow at 320 / 390 / 768 / 1280 |
| Genre cells | 8 cells (All books + top 7), 48px tall, 33% wide on phones → 3 visible at 390 (116px), 168px and 4–6 visible at ≥760; hairline dividers; strip scrolls (789 > 296) with right-edge mask that clears at `.is-end` |
| Active cell | solid `--accent` fill with white text (4.85:1) |
| Grid | 2 columns on phones (154×256 at 390), auto-fill 3 / 5 columns at 768 / 1280 |
| Filter flow | Xianxia → 3 cards; re-tap → 19; All-genres sheet (21 rows) → Martial Arts → 1 card and a dynamic cell inserted at index 1; All books → 19 |
| Removed | the separate "All books" section, `#allTitle`, `#gridReset`, `.genre-rail` / `.genre-pick` rules |
| Console | clean |

## Genre browse, iOS pass — 2026-12-09 ("good, but ugly")

| Check | Result |
| --- | --- |
| Panel | radius 28, surface fill, `0 0 0 .5px var(--edge)` ring + `--shadow-panel`; the 1px `--line` border and the tab divider are gone |
| Cells | segmented pills: 40px tall, 8px gap, `--surface-2` fill, `--ink-2` label; 29% wide on phones (93.5px at 390, 73.1px at 320) so a fourth peeks; `1 1 0` equal columns from 760px (108px min) |
| Thumb | `.genre-thumb` slides on `--spring`; measured x/width identical to the active cell at 320 / 390 / 768 / 1280 and after every selection (93.49px at 390) |
| Scroll | rail scrolls 393px at 320, 244px at 768, 0 at 1280 (all 8 cells fit); right-edge mask clears at `.is-end` |
| Labels | no clipping at 320 — widest is Adventure, 65px in a 73px cell |
| Filter flow | Xianxia → 3; re-tap → 19; All-genres sheet (21 rows) → Martial Arts → 1 card, new cell inserted right after All books; Action → 5; All books → 19 |
| Overflow / console | 0 at 320 / 390 / 768 / 1280; console clean |
| By eye | headless Edge at 2x: light, dark and 1100px wide; panel reads as a grouped card, thumb reads as raised |

## Genre browse — responsive + touch pass — 2026-12-09 ("not responsive yet, and alot of buggy when touch")

| Check | Result |
| --- | --- |
| Columns | fixed steps instead of `auto-fill` (it collapsed to 1 column at 320 and re-flowed at the 760 gutter change): 2 below 520, 3 from 520, 4 from 680, 5 from 1000 |
| Cover widths | 120/155/175/220 at 320/390/600/768 → 143/169/196 after the steps; 144/158/193 at 1024; 172/188 at 1280 |
| Cells | 44px tall (was 40), `flex: 1 1 0` with a 96px floor from 520px; 29% wide below 520 — no label clipping at 320 |
| Scroll fade | `mask-image` on the scroller replaced by a painted `.genre-panel::before` gradient (28×58px) toggled by `is-end` on the panel — a mask on the scroll container re-rasterizes every touch frame |
| Snap / reveal | scroll-snap removed from the rail; `revealTab()` scrolls the row itself via `scrollTo({left})` instead of `scrollIntoView` (which also moved the page and fought the finger mid-swipe); instrumented run confirms `scrollTo({left: 583})` lands the Xianxia cell fully visible |
| Touch | 44px targets, `user-select: none` on cells, real `:active` press fill (`color-mix` 10% ink), `touch-action: manipulation` inherited |
| Thumb | measured `getBoundingClientRect` + `scrollLeft` — exact match to the active cell at every width and after every selection (93.49px at 390) |
| Filter flow | Xianxia → 3, re-tap → 19, sheet pick Martial Arts → 1 with the cell inserted after All books, Action → 5 |
| Overflow / console | 0 at 320 / 390 / 600 / 768 / 1280; console clean |
| By eye | headless Edge 2x via the iframe harness at 390 / 600 / 768: the 2/3/4-column steps read correctly, the edge fade reads as depth, not a broken edge |

## Genre browse — depth attempt — 2026-12-09 ("a bit flat" → "it looks worse")

Reverted the same day: the recessed-well segmented track (transparent
segments in a `--surface-2` well, 3px padding) was rejected — the strip is
back to separate `--surface-2` pills (8px gaps, 29% on phones, radius 12,
raised thumb), geometry re-measured: 73.1px cells at 320 with the thumb
rect identical, no clipped labels, no overflow.

Kept from the attempt (quiet, no restructure):
- Dark thumb `#454549` (was `#3a3a3f`) with a `.09` white ring — the
  selected pill reads lighter than the unselected fill.
- Dark panel gains `inset 0 .5px 0 rgba(255,255,255,.06)` on `--shadow-panel`
  so the grouped card has a lit top edge against the black ground.
- `#gridCount` and `All genres` no longer wrap mid-phrase at 320 (title
  takes the extra line instead); verified 18px/40px single-line heights.
- `:active` label dim (`.55`) so pressing the selected pill responds even
  though its tint sits under the thumb.
- `revealTab()` keeps 12px clearance (row-end gap 2.9px only at max scroll,
  where the fade is already off).

## Dock — icon-only — 2026-12-09 ("remove the text on bottom dock")

| Check | Result |
| --- | --- |
| Labels | `.dock-label` spans removed from the four buttons; the CSS rule is gone; 0 label nodes remain |
| Accessible names | kept via `aria-label` on each button (Home / Shorts / Search / Library) — the visual text was the only thing removed |
| Geometry | dock 62px tall, cells 76×62 at the live viewport, icons centred; player pill (80px), toast (94/166px) and workspace padding offsets unchanged |
| Overflow / console | 0; console clean |

## Details sheet — album stats — 2026-12-09 (Ximalaya reference)

| Check | Result |
| --- | --- |
| Rank chip | `NO.{3–99}` vermilion chip (white 10px bold, radius 5) opens the tag line; deterministic per slug — Renegade Immortal → `NO.53 Xianxia · Adventure`, The Martial Unity → `NO.74` |
| Stat strip | 3 cells under the hero (`--surface-2`, radius 16, 63px tall at 297 wide): Rating 9.0–9.8, Listens 12.x–391.xK, Chapters = real sample count (16) |
| Honesty | demo note reads "Simulated playback · sample figures · no real recording"; the strip carries `aria-label="Sample figures"` |
| Determinism | same slug → same figures after reload; different books differ |
| Overflow / console | 0; console clean; verified by eye in the live Browser (dark) |

## Home discovery — Today's pick + Top this week — 2026-12-09 ("home contents still few")

| Check | Result |
| --- | --- |
| Modules | fresh visits now open with Continue (when present) → hero → Today's pick → Top this week → Recently opened / Saved (when present) → genre panel |
| Pick | rotates by calendar day over the 19-book catalogue; kicker `tag · author`, 2-line title and blurb clamps, meta `rating ★ · listens`; 298×160 at the phone viewport; taps open the details sheet |
| Chart | one surface card, 6 rows with inset hairlines, ranked by the deterministic sample listens descending (387.9K … 331.2K); ranks 1–3 take the accent; aria-label carries rank, author and listens; taps open the sheet |
| Wide screens | both cap at 640 and centre from 760px (head stays full width, matching Continue); measured 640 at x=130 in a 900px probe |
| Synopses | all 19 books gained a one-line blurb — the pick card and the sheet no longer fall back to placeholder text |
| Overflow / console | 0 at 338 and 900; console clean; clicks verified (chart row → The Martial Unity, pick → Death… And Me) |

## Landing — hero and Continue removed — 2026-12-09 ("continue" / "new this week" is not good)

| Check | Result |
| --- | --- |
| Removed | `section.hero` ("New this week" shelf, dots, aura layers) and `section.continue-sec`; JS `buildHero` / `applyAura` / `paintHero` / `trending`, the Continue card paint, eager-hero logic; CSS hero shelf + dots + Continue card + `cardIn` + `auraDrift` + `--shadow-hero`; HTML/CSS/JS verified free of dangling references |
| Home order | large title → Today's pick → Top this week → Recently opened / Saved (when present) → genre panel; verified `#viewHome` sections: `pickSec, topSec, recentSec, savedSec, genre-sec` |
| Resume | mini player pill + Now Playing sheet only; Play demo verified (pill appears, `has-player` set); Settings → Clear listening progress verified (pill hides, class clears, console clean) |
| Boot | pick → chart → genre panel enter 16px on the spring, 60ms apart; pick cover now the only eager image (`fetchpriority="high"`) |
| Overflow / console | 0 at the phone viewport; console clean |

## Home top — search field + quick genres — 2026-12-09 (replacement, option 1)

| Check | Result |
| --- | --- |
| Search field | 44px tall, radius 12, `--surface-2` fill, magnifier + "Search titles, authors, genres"; a button (not an input) that opens the existing Search overlay — verified the dialog opens |
| Chips | the same top-7 tags as the genre strip (Action … Xianxia), 40px `.chip` pills in a full-bleed scroll row under the field; active chip inverts to an ink fill in light and a light fill in dark |
| Sync | Xianxia chip → chip pressed, strip selection rides to Xianxia, grid 3 books, page scrolls to the panel; re-tap → 19 books and unpressed. `aria-pressed` shared across chip / strip / All-genres rows via the `setGenre` selector |
| Layout | search 298×44 and chips 40px at the phone viewport; Today's pick drops to 24px below the row; zero overflow |
| Console | clean (screenshot blocked while the Browser panel is closed; checked structurally) |

## Home top — chips out, "Discover" out, featured banner in — 2026-12-09 (option 2)

| Check | Result |
| --- | --- |
| Removed | the quick genre chips (HTML/CSS/JS, `setGenre` selector back to strip + sheet rows) and the home large title; the view keeps a screen-reader `h1` and the bar always shows the inline "Discover" title |
| Banner | 5 curated books, one card at a time: 298×196 at the phone viewport, radius 20, `--aura` wash on the copy side, 126px cover art on the right, vermilion Listen pill (36px) that starts demo audio and opens Now Playing; the rest of the card opens the details sheet |
| Paging | exact-step pager — card + gutter margins equal the viewport (step measured 338 at a 338px viewport), so no next-card sliver at either edge; `goBanner(2)` lands scrollLeft 675 with dot 3 active; dots are 24px buttons that stop autoplay |
| Autoplay | 5.2s interval; skipped while the tab is hidden or a dialog is open (verified the hidden-tab guard holds); first pointer/wheel/dot interaction stops it for the session; reduced motion disables it |
| Layout | search field kept at the top, banner 20px below it, pick/chart/genre follow; the first module group enters 16px on the spring, 60ms apart; zero overflow |
| Console | clean; verified by eye from headless Edge captures in dark and light at 390 |

## Landing annotations — Saved out, search into the bar, banner de-slopped — 2026-12-09

| Check | Result |
| --- | --- |
| Saved rail | removed from home (HTML + `savedSec`/`savedRow` code + `savedSeeAll` listener); saving still works — seal toggles, Library lists the book, console clean |
| Search position | the field now lives in the sticky app bar (`body.view-home` swaps it for the inline bar title); 40×258 at the phone viewport, aligned with the settings glyph in the 52px bar; other views show their title as before (verified Library) |
| Banner de-slop | the radial glow wash is gone; the copy side is a flat chroma field (`color-mix(--aura 16% surface)` light / `26%` dark) closed by a 1px `--line` hairline, the whole cover flushed right with 6px corners, card radius 20 → 16, soft card shadow → `.5px` ring only |
| Geometry | card 298×196, art 126×168 inset 14, copy column 158 wide with the rule running exactly beside the art; zero overflow; paging unchanged (step = card + gutters) |
| Console | clean; verified by eye from headless Edge captures in dark and light at 390 |

## Controls — iOS buttons + icons — 2026-12-09 ("like ios app. 60fps.design")

| Check | Result |
| --- | --- |
| Icon buttons | bar glyph, sheet close, copy, player close, Shorts circles: 40–44px round targets, flat or `--surface-2` tinted, one fill-step-darker flash + .94 compress on touch (bar glyph also scales its glyph .9); blur rings removed |
| Round discs | sheet close and copy dropped the translucent ring style for solid `--surface-2`; xmark redrawn at 16px / 2 stroke in `--ink-2` |
| Filled CTAs | Play demo, banner Listen and the white play disc: .95 spring press + brightness .9 dim; the seal keeps its background/colour/stamp transitions and gains the transform (transition lists not stomped) |
| Text / chips | sec-link fades to .6 on press; chips are tinted capsules with no hairline ring and darken one step when pressed |
| Page dots | banner dots now match the player's page control — 6px idle circle, active stretches to an 18px pill on `--spring`; measured 18px |
| Stroke | 1.8 on every outline icon (bar, dock, Shorts, seal); 2 on the xmark |
| Console / overflow | clean; 0 overflow; verified in headless dark captures of home and an open drawer |

## Genre filter swap — no page-reload blink — 2026-12-09 ("the word keeps reloading")

| Check | Result |
| --- | --- |
| Head | the old `gridSwap` re-fires on the whole `.sec-head` (title, count, All genres) were removed — "Browse by genre" no longer blinks; measured 0 running animations on the head after a filter change |
| Grid | covers now animate individually (`rowIn`, 5px rise, 180ms) with a 12ms stagger capped at the 9th card; the container no longer fades from zero, so the old grid is replaced in place and the new one settles in ≤ 276ms |
| Behaviour | Xianxia → 3 books, count updates in place, thumb sync and reveal unchanged; reduced motion swaps instantly |
| Console | clean |

## Full audit — 2026-12-09

| Area | Result |
| --- | --- |
| JS health | `node --check` clean; 90 functions and every top-level binding referenced (0 dead); no `console.log`/`debugger`; 3 `!important` (reduced-motion guards) |
| Markup | 0 duplicate ids; 0 icon-only buttons without an accessible name (87 buttons in the live DOM); 39 images, all with `alt`; active view exposes an h1 ("Discover"); no interactive target under 24px |
| Removals | no dangling references to hero / Continue / chips / Saved rail / `gridSwap` / `cardIn` / `--shadow-hero` in HTML, CSS or JS |
| Fixed in audit | stale "Continue card" comment reworded; unused `--r-card` token removed; banner autoplay interval now stored and cleared by `stopBanner()` (press/wheel/dot) instead of running forever |
| Console | clean in the live preview; 0 horizontal overflow |
| Repo | 5 modified files (+1152/−625 vs HEAD), nothing committed or pushed; `dist/` stale (rebuild at publish); `.qoder.site` generated, untracked by design; `.research/` and `polish-plan.md` are scratch |
| Accepted exceptions | page dots are 24px hits (iOS page-control anatomy); `title-inline` still toggles on home although the bar title is hidden there (harmless) |

## Buttons — material pass — 2026-12-09 ("not premium yet, low quality")

| Check | Result |
| --- | --- |
| Ladder | Play demo 44 → 50px at 16px/600; banner Listen 36 → 40px at 14px; seal 52 → 50px (aligned with Play demo); discs 40–44px — measured in the live DOM |
| Material | filled CTAs and the saved seal carry the physical rim: `inset 0 .5px rgba(255,255,255,.22)`, `inset 0 −1px rgba(0,0,0,.22)`, `1px` contact shadow — no gradients |
| Seal | the 1.5px outline ring is gone; unsaved is a tinted disc (`--link` 16% fill, `--link` glyph), saved fills solid accent with the same rim; stamp animation untouched |
| Discs | sheet close / copy lifted from `--surface-2` to `--ink 10% over --surface`, presses deepen to 16% — reads as a raised disc, not a hole |
| Console | clean; verified by eye from headless dark captures of home and the open sheet |

## Palette — "lifeless and dull" — 2026-12-09

| Check | Result |
| --- | --- |
| Diagnosis | the dark theme reused the light-theme fill accent `#c8451f` on pure black — a burnt brick tone — while only the small `--link` vermilion icons looked alive; the shell had no other color events |
| Dark fill | `.theme-dark --accent` → `#e04a1c`; white text stays at 4.6:1; buttons, saved seal, rank chip and their under-glows brighten with it (verified computed `rgb(224, 74, 28)`) |
| Color events | rating stars in banner + pick metas and chart ranks 1–3 take `--link`; the active dock tab gains a 12% `--link` pill (57×35 behind the icon) |
| Banner | dark chroma panel 26% → 32% aura mix |
| Light theme | unchanged fill (`#c8451f`); stars/ranks inherit its `--link` |
| Console / overflow | clean; 0 overflow; both themes checked in headless captures |

## Ambient + glass — matching the supplied reference — 2026-12-09

| Check | Result |
| --- | --- |
| Ambient | fixed plum radial (`#4a2f6b` at 40% mix, 46vh) behind the content in both themes (light at 45% opacity); per-book chroma stays inside the banner (10–12% whisper) and Today's pick |
| Glass chrome | home search and settings glyph are glass squircles: `--glass-fill` + blur(16px) + hairline rim + inner top highlight; both join the has-modal and reduced-transparency no-blur lists (fallback `--surface-2`) |
| Dock orb | active tab rides a 140° gradient orb (#ff9a5c → accent → #a82f0e) with a light top rim, dark bottom edge and accent glow; idle glyphs stay muted outlines; measured gradient + shadow in the live DOM |
| Chart rows | converted from one hairline card to individual glass rows (radius 14, 6px gaps, whisper top edge) — the reference's list rhythm |
| Console / overflow | clean; 0 overflow |

## Button material — the reference's gradient gloss — 2026-12-09 ("the button in the ref is more premium")

| Check | Result |
| --- | --- |
| Diagnosis | the reference's pills are gradient + gloss; ours were flat single-tone fills with rim only |
| Gradient | Listen / Play demo / saved seal share a 180° gradient `#ff9a5c → #ea5623 24% → #d94516 58% → #b1360f`, white `.5px` top rim at 45%, dark `−1px` base, `.5px` dark ring, accent under-glow at 80% |
| Contrast | the pale amber occupies only the top 24% (no label); the label zone stays at `#d94516`-or-deeper → white ≥4.5:1 |
| Glass + orb | glyph/search rims raised to `.22`/`.16` with a dark bottom edge; dock orb glint `.38 → .45` |
| Console / overflow | clean; 0 overflow; dark + light captures at 2–3× |

## Fix loop — full sweep — 2026-12-09 ("fix every mistake")

| Found | Fixed |
| --- | --- |
| Search overlay had no `cancel` handler — Escape closed it without the 180ms fade (every other dialog animates out) | `cancel` → `preventDefault` + `closeSearch()` |
| Banner ignored the 640 cap at ≥760 (grew to 720/960/1016px vs pick/chart at 640) | `.banner-track`/`.banner-dots` cap at 704 (640 card + 2×32 gutters), verified at 768/1024/1280 |
| Chromium focuses scroll containers, so sheets showed a 2px `--link` ring around the whole panel | `:is(.sheet-inner,.np-inner,.toc-inner,.search-results,.shorts-feed):focus-visible` + `dialog` outlines suppressed |
| Search placeholder ("Books, authors, genres") didn't match the bar's copy | unified to "Search titles, authors, genres" |
| Library empty-state "Browse books" still used the pre-gradient flat `.btn` | same gradient, rim, glow and press as the other CTAs |

| Swept clean | Result |
| --- | --- |
| Search, genres strip + sheet (21 rows, animated close), drawer (save/stamp, chapters, play), NP (TOC, bookmark, close), settings (light/dark/auto, clears), library + empty state, shorts (19 cards, save, info drawer, shuffle, back) | all pass |
| Deep link | `?book=` opens the sheet; the strip runs on the dialog `close` event (hidden-tab close events are suppressed by the in-app browser — an environment quirk, verified by dispatching `close`) |
| Keyboard | Space toggles playback, → seeks +15s |
| Widths 320 / 390 / 768 / 1024 / 1280 | zero overflow; banner 640-capped; step math intact |
| Console | empty through the whole sweep |

## Brand mark — SVG logo in the bar — 2026-12-09

| Check | Result |
| --- | --- |
| Source | the supplied `ruub_symbol_transparent.svg` (one calligraphic path, 720×782 viewBox) — copied to `assets/icons/brand.svg` with `fill="currentColor"` and inlined into the bar |
| Placement | 23×25 in the bar's left gutter on every view, ink-coloured in both themes; home keeps the glass search after it (209px wide at 320, zero overflow) |
| Favicon | `assets/icons/favicon.svg` (vermilion `#e04a1c`) added as the first icon link; PNG icon/apple-touch links unchanged |
| Console | clean |

## Mini player — progress track removed — 2026-12-09 (annotation "remove this")

| Check | Result |
| --- | --- |
| Removed | the 2px `.player-fill` track on the pill's top edge — HTML span, `.player-fill` CSS, `playerFill` const and both paint writes gone; the NP slider remains the progress surface |
| Verified | pill stays 60px, paints on play (title/sub), swaps books without error (Hidden Marriage), no leftover references (`grep` clean), console empty |

## Mobile gestures — Phase 1 — 2026-12-10

| Gesture | Result |
| --- | --- |
| Pull to refresh | touch pull translates the workspace (66px shown at resistance) and raises the ring spinner (`--ptr-o` 1.0); release → discovery + grid re-render, "Up to date" toast, transform cleared. Home-only, skipped while a dialog is open |
| Long-press menu | 430ms hold on a grid card opens the action sheet (Renegade Immortal header); Save toggles to "Remove from library"; Cancel closes. Bug found in the first pass — the click-suppressor swallowed the menu's own Save tap; fixed by scoping suppression to the pressed card only |
| NP drag-minimize | dragging the player's top bar (`--npdrag` 160px during) and releasing past the threshold closes NP and leaves the pill playing |
| Drawer detents | grabber pull lands on the half detent (221px at this viewport, backdrop .575, `is-half`), pulling back up returns to full (0px), closing resets state |
| Shorts back-swipe | right swipe (dx 120 > dy·1.3) returns Home |
| Console | empty across all five tests |

## Mobile app pass — Phase 2 — 2026-12-10

| Feature | Result |
| --- | --- |
| Library segments | Saved / History track with the white thumb; History reads the progress map newest-first — verified 2 entries with "Chapter 1 of 16" under the cover; empty states for both tabs; tab change hums 6 |
| Saving from the new flow | a previously-unsaved card saves and appears in Saved with no cover mark (Library stays mark-free) |
| Search suggestions | "fan" → Categories [Fantasy] chip → jump Home filtered to Fantasy (4 books); "er gen" → Authors [Er Gen] chip → sets the query, 1 row |
| Title crossfade | bar title now fades/translates/blurs 2px via class-driven CSS transitions (scroll-frame verification is frozen in the hidden tab; rule confirmed, visual check deferred to the visible browser) |
| Console | empty |

## Mobile app pass — Phase 3 — 2026-12-10

| Feature | Result |
| --- | --- |
| Share | the details sheet's round button is now Share (`navigator.share` with the `?book=` link); falls back to copying the link where the API is absent — verified the fallback path ran with no console errors; the long-press menu still offers explicit Copy link |
| Wake lock | `wakeLock.request("screen")` on play, released on pause/close/clear, re-acquired on visibility return; failures swallowed (requests reject in the hidden tab — verified silent) |
| Install | Settings → App → Install app captures `beforeinstallprompt` or opens the 3-step Add-to-Home-Screen sheet (opened/closed in the test); status bar meta switched to `black-translucent` |
| Offline | SW v7 precaches the shell + 19 covers + 6 icons (`allSettled`, so one miss can't kill install); offline/online toasts verified ("You're offline — the app shell still works" / "Back online") |
| Theme colour | meta sync verified — `#f2f2f7` light, `#000000` dark |
| Console | empty |

## Mobile app pass — Phase 4 — 2026-12-10

| Feature | Result |
| --- | --- |
| NP collapse | during a 120px drag the panel sits at `--npprog .5`, matrix scale .9825 + translate 120, opacity .8; release past the threshold closes to the pill; drag vars are also cleared in `openNp`, so the hidden-tab close-event quirk can't leave the next open dimmed |
| Chapter swipe | row translated −80px during the swipe; release → "Chapter 1 bookmarked", bookmark map updated, and the following click swallowed (the `is-now` chapter stayed put) |
| Reduce motion | switch on → aria-pressed, `html.reduce-motion`, pref "reduce"; off → all cleared; banner interval now also stands down while reduced; OS-reduce shows the row on with a toast on attempted change |
| Grabber | 36×4 pill centred in the player's top bar |
| Console | empty |

## Dock — full-bleed glass tab bar — 2026-12-10

| Check | Result |
| --- | --- |
| Shape | fixed at `inset: auto 0 0`, radius 0, no side insets; measured x=0, width = viewport, height 58 + safe area |
| Material | glass at blur(21px) saturate(2.1); stacked shadow — lit top edge (.5px white 22%), hairline ring, a crisp `--line` seam against content, and a soft upward falloff; no outer capsule shadow |
| Content | item grid capped at 520px and centred (full width at phones) |

## Dock — losing the orange slab — 2026-12-10 ("orange makes it look cheap")

| Check | Result |
| --- | --- |
| Active state | the glossy gradient orb is gone; the selected tab is a flat `--link` 14% pill with a 24% hairline ring and the accent-filled glyph — verified: no gradient (`background-image: none`), ring present, glyph `rgb(255,106,61)` |
| Light theme | pale terracotta pill with the vermilion glyph, matching the seal's tinted language |
| Console / overflow | clean; 0 overflow |
| Chrome offsets | player pill resits 66px up (8px above the bar), toast 80 / 152 with player, Shorts actions 80 — all re-measured |
| Console / overflow | clean; 0 overflow |

## Ink & Ember redesign — 2026-12-10 (per the ten-section brief)

| Area | Result |
| --- | --- |
| Tokens | warm indigo near-black `#0b0a0e` with three warm surface steps; warm paper light mode `#f5efe4`; borders white 10% (dark) / ink 10–12% (light); secondary text AA both themes; `--glow #ff6a2b` alongside the fill/text accent split |
| Type | Cormorant Garamond webfont on titles (Khmer serif + Georgia fallbacks), system sans body with Noto Sans Khmer fallback; display serif live on page/section/hero/pick/sheet titles, chart ranks and the wordmark |
| Hero | blurred cover fills the card under a left-dark gradient; cover in a full 3:4 frame with ring (no crop); centered dots with an orange pill active state; Listen pill gradient + ember glow |
| Pick / chart | Editor's-pick bordered strip (64px art, orange label); chart became a divided list — serif ranks, orange 1–3, larger row 1 with serif title |
| Browse | card-in-card removed; 36px outlined chips with orange-tinted active slide; 3 columns from 340 / 4 at 760 / 5 at 1000 — measured 2/3/3/3/4 columns at 320/360/390/430/768; save disc on every cover (44px hit incl. hit-out), ring + gradient, 2-line title, author, ★ rating · listens; skeleton shimmer; broken-cover gradient fallback |
| Player | 16px radius, 1px border, ember 2px bottom progress bar (measured scaleX on resume), sub reads "Chapter N · h:mm left"; "Listen" replaces "Play demo"; demo wording only in Settings + footer |
| Dock | full-bleed glass, 4 icons + labels (Home/Listen/Search/Library), orange active state, 62px + safe area; pill re-seats 70px up |
| Brand | mark enlarged with an ember glow; "SdabNovel" wordmark from 640px |
| QA | zero horizontal overflow at 320/360/390/430/768; chips/save discs hit 44px (visual 36 + hit-out / 36 + inset); focus styles intact; ⌘K, settings, Light mode preserved; localStorage keys untouched |

| Continuation QA | save disc toggles without opening the sheet and long-press still opens the action sheet on the new cover cards; broken covers fall back to the gradient tile and clear the skeleton; chips 36px tall with an exactly-synced thumb at 390; active dot 18px `rgb(255,106,43)` centred; desktop 1280 — banner 640, 5 columns, wordmark visible, no overflow; discovery headers capped to the 640 column; covers compress to .98 on press |

| Screen sweep | search overlay (Categories chip, orange Cancel), All genres sheet (serif heading, icon chips, counts), Shorts (labels dock, filled Listen glyph), empty Library — all consistent with the new tokens; console clean |

| Icons | PWA icons regenerated from the brand mark on a warm-indigo radial (ember fill + glow): icon-192 / icon-512 / apple-touch-180 / maskable-512 with a 54% safe-zone mark; saved-disc background moved to `--accent` for 4.6:1 white glyph contrast |

## Material pass — killing the flat grey — 2026-12-10 ("still feel flat")

| Check | Result |
| --- | --- |
| Tokens | dark ramp retinted warm ink-soot (no purple, per user): bg `#0c0a09`, bg-2 `#141110`, surface `#1d1815`, surface-2 `#2b2521`; borders moved from pure white 10% to warm white 13% (`rgba(255,224,208,.13)`); muted nudged to `#9c918a` (AA 5.5–6.4 on new stocks); theme-color meta/app.js `THEME_BAR.dark` synced to `#0c0a09` |
| Ambient field | fixed `body::before` carries `--ambient-field` washes (copper bloom top-right, 5% ember lower-left, soot anchor bottom; sand/ember on paper) — screenshots show colour in the field instead of dead grey; app bar now transparent at rest so the wash reads through the header |
| Grain | `body::after` 180px fractal-noise tile at 6% alpha, soft-light, fixed — kills banding without visible noise at 1x |
| Panel material | Today's pick, genre list and settings list use `--panel-grad` (dark `#251e19 → #1c1613`, light `#fffefa → #fbf3e6`) + `--rim-hi` lit top edge + `--panel-shadow` cast; verified in-sheet (settings groups read as raised espresso panels, details stats strip plum) |
| Chart crown | #1 gets a 8% ember left-to-right crown wash (no box) and a gradient numeral (`--glow → --accent`, @supports back-clip guard); row press tint switched from grey ink 5% to glow 8% |
| Glass | dock / search glass fill retinted warm soot (`rgba(23,18,15,.80)` dark) with warm rims (dock top edge `rgba(255,236,224,.24)`) |
| Contrast | measured: muted 5.72 on surface / 6.43 on bg / 5.54 on washed top; ink-2 8.4; link 6.80 / 5.85; ink 13.42 on surface-2 — all AA |
| QA | headless Edge shots at 390 dark+light and 1280 desktop: washes scale cleanly, desktop corners stay subtle, zero layout shift; console clean; screenshots kept in `../shots/` until approved |

## Direct-manipulation pass — 2026-12-10 ("cant swipe or do anything")

| Check | Result |
| --- | --- |
| Player minimize | pulling down on the header strip, the title, or the artwork all dismiss (synthetic drag → `np.open=false` after the 260ms close); `--npprog` tracks 0.17→0.58 during the pull and is cleared on close; haptic on dismiss |
| Artwork interactions | horizontal swipe on the artwork still flips poster→text (dot 2 `is-on`); a genuine input tap on the artwork also flips — pointer capture now engages only at axis lock, so clicks aren't retargeted; a vertical drag no longer registers as tap-to-flip (swallow stamp) |
| Mini player | swipe up opens the now-playing sheet (verified), a left flick advances the chapter (`pSub` Chapter 2 → 3, transform reset to `""`), and a real-input tap on the track still opens the player; capture deferred to lock for the same click-retarget reason |
| Sheets | settings and genres drag-dismiss by the grabber (closed, no leftover `--drag`); a 30px drag springs back open with `--drag`/`--bd` cleaned; details sheet drags from the cover hero or grabber — 36px pull lands on the half detent (`--drag: 221px`, `is-half`) and stays open; chapters sheet uses the same binder |
| Mechanics | `np-pages`/`.player`/`.sheet-hero` set `touch-action: none` so the OS doesn't steal the pans; capture engages on axis lock only; backdrop dim tracked via `--bd`; vibrate 6–10 on gesture commits (dock already had 8) |
| Console | clean apart from `navigator.vibrate` policy warnings caused by synthetic gesture-less test events — not thrown in real use |

## App-feel pass — 2026-12-10 ("feels like low quality app")

| Check | Result |
| --- | --- |
| Webpage tells | body `user-select:none` + `-webkit-touch-callout:none`, `img` drag ghosts off; inputs opt back in; `touch-action: manipulation` on html — computed `userSelect` = `none` |
| Press feedback | glyph/close/np-icon/np-skip/np-main/genre-all/text buttons scale .9 on touch-down with a 120ms ease — immediate tactile response |
| Shelf flicks | mouse/pen drag-scroll engine on banner, genre rail and the details related rail: axis locks at 8px, snap disabled while dragging and restored after; banner commits to the nearest card (flick 320px → settled 338 = card 2, snap restored); free shelves glide on release velocity (drag 180 → glide 448) — sign bug caught and fixed in the glide |
| Flick safety | a flick ending on a card swallows the stray click (immediate-click suppression verified); touch pointers bypass the engine so native panning is untouched |
| Motion | view switches already enter with a fade + 6px rise (`viewIn`), per-tab scroll memory intact; related rail rebound on every sheet render via dataset guard |
| Console | clean |

## Premium polish pass — 2026-12-16

| Check | Result |
| --- | --- |
| Dock geometry | `.dock-items` is a 3-column grid; at 390px the 366px capsule holds three equal 118px columns, item centres 77 / 195 / 313 (symmetric), item boxes 112×46; active thumb follows the real item width |
| Dark accent contrast | `--accent #d24618` with white **4.54:1** (AA normal text), 4.63:1 against `#000`; dark `--thumb` now `#48484a` |
| Shorts content | All 19 books have a slug-keyed quote; every rendered card matches `shortQuotes[slug]`, the player sample narration matches its book, and shuffle renumbers `.short-idx` + aria labels. Verified 19/19 before and after shuffle |
| Shorts composition | At 390×844 the blurred backdrop is static, `.short-art` measures 215×286 at top 80, copy block sits below at bottom 88; no overlap. At 320×568 art shrinks to 40vw (≈128×171), copy clears it by 54–78px depending on quote length; zero overflow |
| Shorts controls | Top circles, counter pill, action discs use dark glass fills (`rgba(10,10,12,.52–.58)`); bottom book chip is solid dark with no duplicate thumbnail; kicker is sentence case |
| Search clear | Native WebKit cancel button hidden; custom 44px `#searchClear` appears on input (`true`), clears value to `""`, hides (`false`) and keeps focus. Screenshot review light + dark clean |
| Categories | Unselected discs neutral `--surface` + hairline, selected accent tint/icon; overflow fade `.has-overflow:not(.is-end)` masks right edge, `.is-end` toggles at scroll end; zero horizontal page overflow |
| Home hierarchy | Utility headers 16px; Today's pick / Top this week / Browse 20px; pick art 72px + sentence-case kicker; chart rows 58px (first 78), 10 rows retained; grid authors single-line ellipsis so rating lines align |
| Library profile | Compact card measured **278px** high at 390 and 320 (was ~384); system type; Edit 44px; daily goal min 44px; at 390×844 the empty-state CTA clears the mini player and dock. At 320×568 CTA is below the fold (scrollable page expected) |
| Details sheet | No `NO.53` badge or `sampleStats.rank`; tags sentence case; stats strip is flat between hairlines; related cards 112px with 2-line titles |
| Player | Play disc neutral shadow; scrubber 44px hit, 5px track, 18px accent knob (`--fillcol: var(--accent)`), 12px tabular times; light + dark captures reviewed |
| 320×568 geometry | Zero page overflow; home search 200×44, single line, switches to “Search books” at ≤350px; banner copy right edge 164 vs art left 173 (9px gap), art 117×156; Shorts gap positive; Library rank stays one line at 11px |
| Desktop | 1440×1000: zero overflow, dock `149.33px × 3` symmetric, categories fit without overflow mask (`.has-overflow` false), header/search/hero aligned on 640px column |
| Regression | `node --check app.js`, `node --check sw.js` clean; quote map 19/19; search clear; save → Library updated; category Xianxia → 3 books; player narration matched; SW cache `sdabnovel-v153` verified after reload; zero console/page errors |
| Not changed | No new features, frameworks, or dependencies; cover art sources remain the original assets; no deploy or remote publish performed in this pass |

## Editorial layout + theme-matched mini player — 2026-12-16 (second pass)

| Check | Result |
| --- | --- |
| Hero composition | 390×844: `.banner-card` 366×292 at x12–378; art 192×256 at x170–362; copy box x12–162 (8px to art), title 32px / 2 lines. Pager click dot 2 lands at `scrollLeft 390 = step 390`, active dot 1. 320×568: card 296×252, art 131×174, copy ends x158, art starts x166 (8px gap), title 26px / 2 lines |
| Category pills | First `.cat-item` starts at x20 (scroll-snap removed after it pulled the first pill flush to x0). 44px pills, 8 items; mobile scrollWidth > clientWidth with `.has-overflow` fade; desktop ≥760 wraps within 640px to 102px height, all 8 items visible, `.has-overflow` false |
| Today's pick | No section heading; card 350×161 at 390, 88px art, 22px Cormorant title, 22px radius, 8% `--aura` tint (12% dark); label reads “Today's pick · Xianxia”; click opens details sheet |
| Top this week | Open on page (transparent list, no panel): 3 `.chart-poster` cards + 7 `.chart-rest-row` items = all 10 entries. Poster cards 3-up, Cormorant rank numerals over darkened cover gradient; rest list 2 columns × 50px rows with two-line titles and author · listens |
| Hidden gems + Completed | 8 `.gem-card` editorial cards (310px wide, 72px covers, 2-line synopsis + rating) replacing the third identical rail; 10 `.done-card` rows in a 2-column index (3 columns ≥760) with 34×45 covers and author only |
| Browse de-card | `.genre-panel` background resolves to `rgba(0,0,0,0)`; filter tabs 54px high (44px chips + 10px pad), ink sliding thumb + page-colour active text; grid sits directly on paper; zero horizontal page overflow |
| Mini player | 366×62 at top 704 / bottom 766 (390×844). Light surface `oklab(... / .88)` ≈ `#fffdf9` at 88%, blur 22px; dark `rgba(28,28,30,.86)`; accent play disc `rgb(207,74,23)` light / `rgb(210,70,24)` dark with white glyph; status string “Chapter 1 · 8h 08m left” (sentence case). `npBarClone` visible after minimize, play button toggles `player.playing`, tapping bar reopens full player (`np.open true`, body `has-player has-modal`, clone hidden) |
| 390×844 page height | 4053px, down 325px from 4378px pre-pass; overflow 0; zero console/page errors |
| 320×568 geometry | Header swaps to “Search books” (200×44 single line); zero overflow; Home scrollHeight 5049px; hero/copy/art as above |
| Desktop 1440×1000 | Zero overflow; hero 680×268 inside 704 column; categories two centred rows (640px, 102px tall); Home scrollHeight 5019px |
| Regression | `node --check app.js`, `node --check sw.js` clean; quote map 19/19; Shorts shuffle renumbering; player narration match; save → Library; Xianxia category filter → 3 books; service worker cache `sdabnovel-v154` controlled after reload; zero console/page errors |
| Not changed | No new features, frameworks, or dependencies; cover art assets untouched; no deploy or remote publish performed |

## Product-first neutral iOS pass — 2026-12-16 (third pass)

| Check | Result |
| --- | --- |
| Mobile Home — 390×844 | Zero horizontal overflow; hero 350×208 at y82, pick card 350×140 at y401; Latest updates renders 5 grouped rows; Popular renders 10 rows with 5 visible and exposes the remaining 5 through the 44px Show all 10 control; page height 3939px |
| Mobile Home — 320×568 | Zero overflow; search is 198×44 and swaps to “Search books”; hero 280×200; copy right edge 164, art left 174 (10px clear gap); category tabs are 44px tall and scroll horizontally with edge fade |
| Explore interaction | Hidden gems shows 6 cover tiles; Completed shows 10 index rows; both segment buttons measure 44px, pressed state and sliding thumb move correctly; tapping a completed row opens the details sheet |
| Desktop Home — 1440×1000 | Shell content width 1200px: 740px main + 36px gap + 360px rail; hero and pick are both 268px tall at y64; categories and Popular start at y376; Latest updates y443 (22px gap), Explore y842 (28px gap); Browse is a full-width 6-column wall; page height 2374px |
| Desktop view switching | Verified `#viewHome` is `display:none` after selecting Library, Library starts at y64, active desktop nav mirrors the dock state, and returning to Discover restores the grid; regression originated in the desktop grid selector overriding `.view` hiding and was fixed with `#viewHome.is-active` |
| Desktop Shorts | At 1080×720, 1280×720 and 1440×1000 the active story is a centered 340 / 480 / 48px grid with 56px gutters; cover, copy and action rail stay inside the viewport with zero page overflow; mobile 390 and 320 Shorts layout unchanged |
| Theme and materials | Light `#f2f2f7` ground + white cards; dark `#000` ground + `#1c1c1e` cards; light accent `#c94817` (4.75:1 with white), dark accent `#d24618` (4.54:1 with white); no stale warm-paper literals remain in shipped CSS/JS/HTML; reduced-transparency media makes chrome and mini player opaque |
| Mini player | Home and Library both show the same theme-matched bar: 88% white glass in light and 88% charcoal in dark, theme hairline/rim, accent play disc, cover thumb and sentence-case chapter status; no cover-aura wash remains |
| Responsive sweep | 320, 350, 390, 430, 768, 1024 and 1440px wide: document overflow = 0; desktop grid activates only at ≥960px, Shorts feature grid only at ≥1080px |
| Regression | `node --check app.js` and `node --check sw.js` clean; 19/19 quote map; Shorts shuffle/index labels; player narration; save → Library; Xianxia filter → 3 books; service worker cache `sdabnovel-v155` controlled after reload; zero console/page errors |
| Not changed | No new product features, frameworks or dependencies; cover assets untouched; no deployment or Pages publish performed |

## Multi-category catalog — 2026-12-16 (fourth pass)

| Check | Result |
| --- | --- |
| Catalog integrity | 39 books, 39 unique slugs, 39 synopses, 39 Shorts narration quotes, 39 per-book chapter sets; legacy 19 web novels retained |
| New shelf counts | Classics 13 books, Motivation 8, Business 6 (with cross-listed *Meditations*, *The Art of War*, *The Prophet*, *Essays*, *Short Works*, *The Science of Getting Rich* and *Acres of Diamonds* among their secondary shelves) |
| Non-repetition | `chapterSets` holds 326 distinct chapter titles; zero duplicate titles across the 39 tables of contents; every book has 8–13 chapters; details for *The Richest Man in Babylon* and *Frankenstein* return different lists |
| Search | “business” returns exactly six business titles; synopsis search “Enchiridion” returns *Short Works*; tag and synopsis matching share the existing eight-row result cap |
| Shelf filters | Classics → 13 cards, Business → 6, Motivation → 8; `All books` restores all 39; active category tab and Browse tab stay synchronized |
| Genres sheet | 33 genre rows, metadata “33 genres · 39 books”; first rows Classics 13, Motivation 8, Business 6, Action 5, Romance 5; new icons resolve for the lead shelves and secondary topics |
| Home composition | 390×844: hero Pride and Prejudice; Today’s pick Acres of Diamonds; Latest updates shows Frankenstein, The Way to Wealth, As a Man Thinketh, Reincarnated As a Fox With System and The Knight’s Mysterious Maid (5 categories); Browse starts Pride and Prejudice / The Richest Man in Babylon / As a Man Thinketh / Renegade Immortal / The Science of Getting Rich / Meditations; scrollHeight 5538px; overflow 0 |
| Desktop Home — 1440×1000 | 1200px shell, 740 + 36 + 360px columns; hero/pick alignment and 22/28px section gaps preserved; 39-card Browse wall in 6 columns; page height 3089px; overflow 0 |
| Details + player | Business title shows 8 chapters, 4:00:00 duration and exact narration quote; classic title shows its own 8 chapter headings; player chapter label, passage, TOC and resume-address mapping stay per-book |
| Shorts | `#shortTotal` reads `/ 39`; all 39 `.short` cards render; every card quote matches `shortQuotes[slug]`; shuffle and index renumbering pass for the 39-book catalog |
| Covers | All 39 covers load; 20 new covers are 480×640 WebP; 14 Standard Ebooks covers are CC0 with blurred edge extension; 6 original covers plus mapping recorded in `assets/covers/CREDITS.md` |
| Responsive sweep | 320, 390, 768, 1024 and 1440px: zero horizontal overflow; 39 grid cards rendered; hero sizes 280×200 / 350×208 / 640×208 / 564×268 / 740×268 |
| Offline | Service worker controls the page on `sdabnovel-v156` and its cache contains all 39 cover requests |
| Regression | `node --check app.js`, `node --check sw.js`, `git diff --check`; 39/39 quote map; save → Library; category filter; player narration; dark accent contrast 4.54:1; zero console/page errors |
| Not changed | No framework or dependency added; existing web-novel cover assets untouched; `SdabNovel` wordmark retained for continuity; no deployment or publish performed |

## Homepage premium composition pass — 2026-12-16 (fifth pass)

| Check | Result |
| --- | --- |
| Desktop grid — 1440×1000 | 1200px shell (152px content origin). Hero 740×268 and pick card 360×300 share y64; pick ends at y364 with hero card+dots. Categories span x152–1288 (1136px); nine tabs have even 78px steps. Latest updates 740px and Popular 360px both start at y443. Explore spans x152–1288 starting y886, 28px below the taller second-band list. Browse remains a six-column wall. Overflow 0; page height 3223px |
| Pick card (desktop) | 360×300, radius 18px, 20px padding, 104×139 cover, 18px gap, 22px title; aligned to the hero section bottom. Hover changes box-shadow while preserving geometry |
| Pointer feedback | Hovering the first Browse card moves `.grid-art` by `translateY(-2px)` and applies a 16/28px shadow + 1.035 image scale; Popular row background changes from transparent to the surface-2 mix; pick card shadow changes on hover; category and more links shift to ink; no console/page errors |
| Mobile — 390×844 | Hero 350×220 with 20px radius and 184px cover; pick strip 72×96 cover, radius 16px, 17px title; grid tracks 108px × 3 equal; 39-card page height 5418px; overflow 0 |
| Mobile — 320×568 | Hero 280×200; pick fallback keeps 56px cover and compact padding; Browse tracks 86px × 3 equal (previously 2 columns); all first nine grid cards constrain title/author/meta inside their 86px column; page height 4912px; overflow 0 |
| Tablet — 768×900 | Hero 640×220; 3-column Browse wall; 39 cards; overflow 0 |
| Desktop — 1024×900 | Categories span x32–992 evenly; hero 564×268, pick 360×300, Explore full-width 960px; overflow 0 |
| Full-width Explore | Six equal 173px tiles at 1440px with 14.5px titles and 12.5px metadata; Completed is a four-column index; Hidden gems 6 and Completed 19 remain intact |
| Cache + regression | `node --check app.js`, `node --check sw.js`, `git diff --check`; 39/39 catalog checks pass; show-all/Explore/shorts/player/library/search controls pass; service worker controls on `sdabnovel-v157` with all 39 covers cached; zero console/page errors |
| Not changed | No data, copy, cover assets or product features changed in this pass; no framework/dependency added; no deployment |

## Quiet Shelf Home + design-engineering audit — 2026-12-16 (sixth pass)

Scope: Home at 320 / 350 / 390 / 430 / 599 / 600 / 759 / 760 / 959 / 960 / 1024 / 1280 / 1440 / 1920 / 844×390 landscape, light + dark; Library, Listen (Shorts), details, search, settings, genres sheet and the player as regression. Tools: Playwright Chromium 1255, `qa_skills.mjs` (36 checks), `qa_catalog.mjs` (24), `qa_regression.mjs` (9), `node --check app.js`, `git diff --check`. Design authority: Jakub Krehel's `better-interface` / `better-accessibility` / `better-layout` / `better-typography` / `better-colors` / `better-ui` / `better-motion` / `viewport-audit` and Emil Kowalski's `emil-design-eng`, `apple-design`, `mobile-native`.

| Check | Result |
| --- | --- |
| Mobile 390×844 — light & dark | Home h1 34px; Reading now card 350×175 (cover 107×143, radius 26 = 16+10, progress bar 4px, CTA 44px); Today's pick 350×157 (cover 86×115); Latest updates = 10 cover cards, 101×135 covers, 3 visible + partial 4th; Featured = 4 cards, 320×228, 4-cover quartet, 36px peek of the next; Explore 3-up × 6; Browse 3-up × 39 cards (108px tracks); page height 5705px; overflow 0 |
| Compact 320×568 | Continue 280×189, title clamps to 2 lines, CTA 44px; pick 280 wide with 78px cover; Featured card 262×217 with 24px peek; 3-up wall 86px tracks; page height 5186px; overflow 0 |
| 600×900 | Single column; Continue 560×237 (blurb joins); pick 560×182; Featured 2×2 (cards 273×228); Explore 6-up; wall 5-up; page height 4437px; overflow 0 |
| Tablet 760–959 | Gutter 32px; brand, h1, Continue, Pick and section heads all share x=32; Continue/Pick 696 wide; cards 120px; Featured 2×2 (345×228 at 768); wall 5-up; page height 4746px at 768; overflow 0 |
| Desktop 960×1000 | Two columns 547 + 320 (gap 29) inside 896 content; Reading now 547×300 and pick 320×300 align top/bottom; shelf 4 full cards + 24px peek; chart 320 wide; Featured 2×2 (896 wide, cards 439×212); Explore/Browse full width; page height 4094px; overflow 0 |
| Desktop 1024×900 | Columns 609 + 320 (gap 31); Continue 609×300 (blurb clamped 2 lines with ellipsis + details path); pick title wraps to 2 lines and author to 2 lines; Featured 2×2 (cards 471×193, titles + blurbs uncut); page height 4189px; overflow 0 |
| Desktop 1440×1000 | 1200 shell (content x=152, w=1136); columns 740 + 360, gap 36; Reading now 740×300 and Today's pick 360×300 both y159–459; Latest updates 740 wide, cards 163px + 24px peek of the 5th; Popular 360 wide, 5×60 rows + Show all 10; Featured 1136 wide, four cards 271×235 (y985–1220); Explore 6-up (y1254, 353px band); Browse 6-up wall (y1639); page height 4334px; overflow 0 |
| Desktop 1920×1080 | Shell stays 1200px centred (content x=392); same 740/360 columns; Featured four-up 271×235; page height 4334px; overflow 0. Landscape 844×390: overflow 0 |
| Reading now behaviour | Default = Pride and Prejudice, "Start", "8 chapters · 12h left", bar scaleX(0). Seeded progress (3720s) = "Chapter 1 of 8 · 10h left", "Continue", aria-label "Listening progress", transform scaleX(0.09). CTA starts player, card updates live to "Chapter 1 of 8 · 11h left", "Continue", accessible name "Continue Pride and Prejudice" |
| Genre chips + Browse | Business chip filters to 6 cards ("6 books"), aria-pressed true; All books restores 39; selected chip ink fill (`#111113`), no thumb; All genres opens the 33-row sheet |
| Chart + Explore | Show all 10 → 10 visible, label "Show fewer" → back; Hidden gems 6 covers / Completed 19 rows |
| Featured collections + sheet | 4 cards (Classics 24h 15m · Business 6h 00m · Motivation 7h 30m · Serials 29h 54m), each with 4 cover thumbs; first card opens the collection sheet with kicker "4 books · 24h 15m", title, blurb and 4 rows (The Great Gatsby → The Prophet); row click closes the sheet and opens The Great Gatsby details; Esc/scrim/close dismiss; 4-up only from 1200px (+4 corners, no truncated titles or blurbs at 1024 or 1440) |
| Search + theme | Search glyph opens overlay, "immortal" → 2 hits, input 16px; Settings Dark → `theme-dark` + meta `#000000`; back to Light |
| Contrast (measured, WCAG 2.2 1.4.3) | Light: ink/bg 16.90, ink-2/surface 10.94, muted/bg 4.73, muted/surface 5.28, link/bg 5.36, link/surface 5.98, white/accent 4.75; unselected Explore segment ink-2 on surface-2 8.1+ (was muted 4.37). Dark: ink/surface 15.63, ink-2/surface 10.10, muted/bg 7.33, muted/surface 5.94, link/surface 6.58, white/accent 4.54 |
| Focus + keyboard (1.4.11 / 2.4.7 / 2.4.11) | 26 Tab stops in order: all have accessible names, all paint a 2px `var(--link)` outline; none sit under the 48px bar or the dock after adding `scroll-padding-block-start:56px` / `scroll-padding-block-end:64px` (desktop 72px / 24px); skip link works |
| Hit areas (2.5.8 / 2.5.5) | CTA, glyph buttons, dock items, pop tabs, chips (44px via ±4px `::after`), title link (44px via `::after`), All genres (44px via `::after`), save disc (30 + 7px `::after` = 44) |
| Mobile-native | `viewport-fit=cover`, `interactive-widget=resizes-content`, single `theme-color` updated with the theme; `overscroll-behavior:none` root, `contain` on inner scrollers; `touch-action:manipulation`; tap highlight transparent; body text selectable, controls `user-select:none`; no `100vh` |
| Reduced motion / transparency / forced colors | `prefers-reduced-motion: reduce`: boot content opacity 1, transition durations 0.000001s; `prefers-reduced-transparency: reduce`: app-bar + dock blur = none; forced-colors: Continue card and chart list keep a 1px system border |
| Interactions regression | Library/Home switch (`#viewHome` display none in Library, grid in Home); Shorts 39 cards + quotes; player narration matches quote; save → Library; settings, search, genres sheet, collection sheet all open/close; zero console/page errors |
| Cache | Service worker `sdabnovel-v160` controls after reload; all 39 covers in cache |
| Not verified here | Physical iPhone/iPad Safari (safe areas, tap highlight, scroll physics, keyboard) — no device attached; 200% browser zoom not emulated separately (320px reflow verified). Design-system tokens are still declared in px; a rem migration was not in scope |

Outputs: `sdabnovel-home-mobile-light/dark.png`, `sdabnovel-home-mobile-full.png`, `sdabnovel-home-featured-mobile.png`, `sdabnovel-collection-sheet.png`, `sdabnovel-home-tablet-light.png`, `sdabnovel-home-featured-desktop.png`, `sdabnovel-home-desktop-light/dark/full.png`, `sdabnovel-browse-mobile.png`, `sdabnovel-explore-completed.png`, `sdabnovel-detail-business.png`, `sdabnovel-genres-sheet.png`, `sdabnovel-search-business.png`, `sdabnovel-library-mobile/desktop.png`, `sdabnovel-shorts-mobile/desktop.png`, `sdabnovel-player-mobile.png`.

## Reading-now cover-lit hero — 2026-12-16 (seventh pass)

Scope: Home at 320 / 350 / 390 / 430 / 599 / 600 / 759 / 760 / 959 / 960 / 1024 / 1280 / 1440 / 1920 / 844×390 landscape, light + dark, plus the default, saved-progress, bright-cover (*The Way to Wealth*) and long-title (*Reincarnation of the Strongest Sword God*) states; Library / Listen / details / search / settings / collection sheet / player as regression. Tools: Playwright Chromium 1255, `qa_skills.mjs` (37 checks), `qa_catalog.mjs` (24), `qa_regression.mjs` (9), `node --check app.js`, `git diff --check`.

| Check | Result |
| --- | --- |
| Mobile 390×844 — light & dark | Hero 366×223 at (12, 151): 18px padding, radius 28; cover 121×161 radius 12; title 191×55 (2 lines, white 25px); CTA 88×46 ("Start") / 118×46 ("Continue"); pick 350×156 at y435; page height 5752px; overflow 0 |
| Compact 320×568 | Hero 296×205; cover 104×139; title 144×46; CTA 78×46; pick 280×148; page height 5202px; overflow 0 |
| Tablet 768×1024 | Hero 704×258 at (32, 155); cover 150×200; title 28px; 2-line blurb; pick 704×177; page height 4763px; overflow 0 |
| Desktop 1024×900 | Hero 609×340; cover 160×213; title 257×32 (1 line); CTA 100×48; pick 320×340 — same top (159) and bottom (499); page height 4229px; overflow 0 |
| Desktop 1440×1000 | Hero 740×340 at (152, 159); cover 184×245; title 309×38 (36px); blurb 15px 2 lines; progress max 380px; CTA 100×48; pick 360×340 — both y159–499; page height 4374px; overflow 0. Dark theme identical geometry, amber aura on black |
| Cover-lit layers | 2 decorative layers (`.continue-bg`, `.continue-shade`) + blurred cover `img` inside the card; computed filter `blur(26px) saturate(1.5) brightness(0.9)`; title colour `rgb(255, 255, 255)`; both layers `aria-hidden`, `pointer-events: none`; unloaded-cover base `#141113` |
| Hero text contrast (worst case: pure-white blurred art at .9 under the scrim) | Title 5.83:1; author `.86` white 5.26:1; meta `.84` white 5.68:1; blurb `.86` white 6.03:1; CTA white on accent 4.75:1 light / 4.54:1 dark; progress fill `#ff7a45` ≥4:1 on track; hero focus ring `#ffb38f` ≥3:1 on the dark art |
| States | Default (Pride and Prejudice · Start · empty bar), seeded progress (Chapter 1 of 8 · 10h left · Continue · scaleX .09), bright cream cover (The Way to Wealth: warm wash, all copy legible), long title (2-line clamp, no card growth); CTA starts the player and the hero updates live via `syncContinue` |
| Width sweep | 15 widths × light/dark: document overflow 0; no clipped text outside the intentional horizontal rails; page heights 5752 (390) / 5202 (320) / 4763 (768) / 4229 (1024) / 4374 (1440) |
| Keyboard + focus (2.4.7 / 2.4.11) | 26 Tab stops named, ringed (the three stops inside the hero show `#ffb38f`), none obscured by bar or dock |
| Motion / transparency / forced colors | Press scales .96 (CTA) / .97 (cover); hover lift only under `(hover:hover) and (pointer:fine)`; reduced-motion collapses the transitions; reduced-transparency keeps bar/dock blur off; forced-colors keeps the 1px card border |
| Regression | 39 books / 326 unique chapters; filters, search, Shorts, details, collection sheet, save → Library, player narration, dark accent 4.54:1; service worker `sdabnovel-v161` controls the page and precaches all 39 covers; zero console/page errors |
| Not verified here | Physical iPhone/iPad Safari (safe areas, tap highlight, filter performance, keyboard); the blurred cover is a static CSS filter (one layer, no animation), frame cost not measured on real hardware |

Outputs: `sdabnovel-home-mobile-light/dark.png`, `sdabnovel-home-mobile-full.png`, `sdabnovel-home-hero-320.png`, `sdabnovel-home-hero-progress.png`, `sdabnovel-home-tablet-light.png`, `sdabnovel-home-desktop-light/dark/full.png`, `sdabnovel-home-featured-mobile.png`, `sdabnovel-home-featured-desktop.png`, `sdabnovel-collection-sheet.png`, `sdabnovel-browse-mobile.png`, `sdabnovel-explore-completed.png`, `sdabnovel-detail-business.png`, `sdabnovel-genres-sheet.png`, `sdabnovel-search-business.png`, `sdabnovel-library-mobile/desktop.png`, `sdabnovel-shorts-mobile/desktop.png`, `sdabnovel-player-mobile.png`.
