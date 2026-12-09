# SdabNovel design system

Source of truth for visual decisions. Every value here is read from
`styles.css` / `app.js` — if the code and this file disagree, one of them is
wrong; fix it.

Scope: static HTML + CSS + vanilla JS. No framework, no build step, no package
manager, no test suite. Do not introduce one.

## The idea

**A shelf at night.** The covers are the only artwork the app owns, so the
interface is built around showing them lit: a true-black ground (light theme is
the daylight variant), one paged shelf of large covers at the top, and one
colour — burnt vermilion — reserved for action. Each book carries a **chroma**
sampled from its own cover; that chroma is the only ambient light in the app.
Nothing else glows, tints, or decorates.

Three references shaped it, and each contributed one idea:

- **ElevenReader** (App Store iPhone finalist, 2026): oversized tight type, and
  per-entity colour as identity.
- **Pocket Casts** (Apple TV finalist, 2026): black canvas, artwork as the hero,
  chrome that stays out of the way.
- **Fable**: editorial confidence — a feed of covers is enough, no ornament.

## Colour

Light (`.theme-light`)

| Token | Value | Role |
| --- | --- | --- |
| `--bg` | `#f2f2f7` | page |
| `--bg-2` | `#ffffff` | sheets |
| `--surface` | `#ffffff` | cards, fields |
| `--surface-2` | `#e8e8ee` | pressed / highlight |
| `--ink` | `#000000` | primary text |
| `--ink-2` | `#3c3c43` | secondary text (blurbs) |
| `--muted` | `#66666c` | metadata — 5.11:1 on `--bg`, the floor |
| `--line` | `#d9d9e0` | rules, grabber |
| `--line-soft` | `#e6e6ec` | hairlines, chip rings |
| `--accent` | `#c8451f` | accent fill, white on top (4.85:1) |
| `--link` | `#b23a17` | accent text |

Dark (`.theme-dark`) — true black.

| Token | Value | Role |
| --- | --- | --- |
| `--bg` | `#000000` | page |
| `--bg-2` | `#0f0f11` | sheets |
| `--surface` | `#161618` | cards, chapter list |
| `--surface-2` | `#232326` | highlight |
| `--ink` | `#f5f5f7` | primary |
| `--ink-2` | `#a9a9b0` | secondary |
| `--muted` | `#8e8e93` | metadata — 6.44:1 on black |
| `--line` | `#2a2a2d` | rules |
| `--line-soft` | `#1d1d20` | hairlines |
| `--accent` | `#c8451f` | unchanged — it carries white text |
| `--link` | `#ff6a3d` | accent text (6.6:1 on black) |

Rules:

- `--accent` is never used as text. Accent **text** is `--link`; accent
  **fills** are `--accent` with white on top. White on `#c8451f` is 4.85:1 and
  is the reason the fill is not lightened in dark mode.
- One accent only. No second hue anywhere, including charts or badges.
- Chrome text is all `--ink` or `--muted`; hierarchy is size and weight, not a
  ladder of greys.
- Every text token clears 4.5:1 in both themes. Do not lighten `--bg` in light
  mode or the white surfaces stop separating.

## The aura (signature material)

Every book has a chroma, `c`, stored next to its data — sampled offline from
its cover (dominant hue, lifted to L≈0.30–0.46, S≥0.30 so it reads as light,
not mud). It is applied as a CSS variable `--aura` and used in exactly three
places:

1. `.hero::before` — a 460px radial wash behind the shelf, `--aura` at 36%,
   which cross-fades to the centred book's chroma as the shelf is swiped.
2. `.hero-card` / `.grid-art` / `.sheet-art` — a coloured drop shadow
   (`color-mix(--aura, transparent)`), giving each cover a lit edge against
   black.
3. `.sheet-hero::before` — the same wash behind the detail art.

In light mode the washes drop to ~33% and the coloured shadows fall back to
neutral greys; colour at these alphas on `#f2f2f7` reads as dirt, not light.

Nothing else uses `--aura`. No page background, no tinted cards, no gradient
text. One material, three placements.

## The seal (signature interaction)

Saving is a vermilion disc that carries a bookmark glyph. Unsaved: transparent
with a 1.5px `--link` ring and `--link` glyph. Saved: solid `--accent`, white
glyph, plus an inset hairline that reads as a carved rim. On save it stamps —
scale 1.35 → 0.92 → 1 with a −8° → 2° rotation, 340ms, `--ease-out`. Reduced
motion skips the stamp.

The seal appears in the details sheet and in Shorts ("Save" → "Saved"), and a
24px version of it sits on the top-right of any saved cover in the Discover
grid — never in Library, where every card is saved. The Library holds what it
stamps. It is the one playful element; everything around it stays quiet.

## Typography

One family: `-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI
Variable Text", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`.
Native faces only; no webfonts.

| Role | Size / line | Weight | Tracking |
| --- | --- | --- | --- |
| Large title (`h1`, in content) | 34 / 1.12 | 700 | −.032em |
| Sheet book title | 24 / 1.15 | 700 | −.02em |
| Hero book title | clamp(22, 6.4vw, 30) / 1.1 | 700 | −.02em |
| Section (`h2`) | 20 / 1.25 | 700 | −.015em |
| Sub-head | 16 | 700 | −.01em |
| Grid title | 15 / 1.3 | 600 | −.01em |
| Body / blurb | 15 / 1.45 | 400 | 0 |
| Chip | 14 | 600 | 0 |
| Metadata / author | 13 | 400 | 0 |
| Eyebrow | 13 | 600 | −.005em |
| Dock label | 10 | 500 | .01em |
| Compact bar title | 17 | 600 | −.02em |

Rules:

- Nothing below 10px (dock labels only). Body-adjacent text is 15–17px.
- Headings use weight 700 and negative tracking; do not use a serif — on
  Windows it degrades to a different, cheaper face and the app stops feeling
  like an app.
- No monospace. Numbers use `font-variant-numeric: tabular-nums` where they
  align (counts, chapter numbers).
- `text-wrap: balance` on hero and sheet titles; `pretty` on Shorts quotes.

## Spacing and radius

Spacing: `4 · 8 · 12 · 16 · 20 · 24 · 32 · 48`. Gutter `--gutter` is 20px on
phones, 32px at ≥760px. Section rhythm is 32px.

Radius: **14** covers and search thumbs, **16** chapter list and Shorts book
chip, **20** hero cards, **28** sheet top, **pill** chips and buttons. No other
values.

## Layout

Home, top to bottom: large title (34px) → "New this week" label → a paged
cover shelf (78% width, 3:4, snap-centre, page-control dots) → genre picker
→ "All books" 2-column grid with title and author under each cover.

```
┌─────────────────────────┐
│                      ⚙  │  bar: tinted glyph only at rest
│ Discover                │  large title, hands off to the bar
│ New this week           │
│ ╭───────────╮┌──┐       │  hero shelf, snap-centred
│ │  cover    ││  │       │  title+author on scrim
│ │ Ch  Title ││  │       │
│ ╰───────────╯└──┘       │
│ ● ○ ○ ○ ○ ○             │  page-control dots
│ ⬤ ⬤ ⬤ ⬤ ⬤ ⬤ ⬤          │  genre picker, icon above name
│ All books            19 │
│ ╭────╮ ╭────╮           │  2-up grid
│ │    │ │    │           │
│ ╰────╯ ╰────╯           │
│ Title  Title            │
│ Author Author           │
└─────────────────────────┘
│ (⌂  ▤  ⌕  ⛉)            │  floating glass capsule
```

- The hero is a **focused shelf**: the card nearest the centre sits at scale 1,
  its neighbours at 0.955 (a `--shrink` value set per frame from scroll
  distance). Transform only — no opacity dip, no blur. Cards snap-stop so a
  fast swipe moves exactly one book, and a focused card scrolls itself to the
  centre. Inside each card the cover drifts up to 12px against the swipe
  (`scale(1.055)` under the crop), so the shelf reads as depth rather than a
  strip of images.
- The app bar is 52px and starts empty except for the tinted settings glyph.
  Each scrollable view opens with an **iOS large title** (34px/700, the page's
  `h1`) in its content; once the title scrolls under the bar, the 17px inline
  bar title fades in (`html.title-inline`, toggled from the scroll frame). The
  bar is a flat colour at rest and takes the blur plus a hairline after 28px
  of scroll.
- Four dock items: Home, Shorts, Search, Library. Search is an action, not a
  view. The dock is a **floating glass capsule** (12px inset, 460px cap,
  radius 30, soft shadow). Selected item takes the `--link` tint on its solid
  glyph; idle items are outlines in `--muted`. Tabs remember their scroll
  position while you switch (instant restore, never smooth); re-tapping the
  active tab returns to the top, as on iOS.
- The search overlay is a full-screen `<dialog>` with a 44px field and 16px
  input (no iOS zoom).
- The details sheet is a bottom `<dialog>`: 28px top corners, 36×4 grabber,
  88dvh max, art 3:4 at 116px beside the title, a **Play demo** button and the
  seal, then the blurb and sample-chapter list (48px rows). Tapping a chapter
  starts demo playback at that chapter.
- **Home rails are honest.** *Continue* is the first module once demo playback
  exists: cover, chapter, rail, time left, from `sdabnovel-player`. *Recently
  opened* lists the last six actually-opened books; *Saved* mirrors the seal.
  All three are hidden when empty. Mini cards carry title and author under the
  cover (both ellipsised). This is the audiobook-home order (resume →
  activity → saved → catalogue) with nothing invented beyond the marked demo
  timeline.
- **The player** is a 60px floating glass pill (12px inset, 460px cap, radius
  22) sitting 8px above the dock capsule (2px progress line, 38px art, title
  plus "Chapter N · demo · h:mm left", 44px play/pause).
  Tapping it opens the **full-screen player** on a **flat near-black surface** —
  `linear-gradient(#0d0d10, #060608)`, no blurred artwork and no gradient
  blobs. The covers carry baked-in title lettering, so blurring them ghosts
  text and reads as smudge; a glow wash reads as the AI-blob pattern this
  project bans. The cover is the only colour on screen.
- The player has **two pages** with no text labels: swipe horizontally, or tap
  one of the two dots under the pages. The pager follows the finger, resists at
  the ends, and commits past 44px (or 22% of the width); dots are 26px targets,
  inactive at 42% white, and the active dot stretches into an 18px pill.
  *Poster* shows the cover (18px radius, deep two-layer shadow); *Text* is the
  subtitle page — its eyebrow carries the real chapter identity
  ("Chapter N · title"), then the book's sample passage at 19px/700 with a
  **karaoke read-fill** driven by chapter progress, an honest
  "Sample text · demo sync" note, and the synopsis beneath. Tapping the cover
  also opens Text. The title block, slider (elapsed / total), transport (plain
  prev/next + white 70px disc) and the three glass pills (Timer · Speed ·
  Chapters) stay put across both pages. "Demo" lives as a small outlined tag in
  the meta line. Tapping **Continue** on Home slides the player
  up from the bottom (a plain panel rise, no shared-element morph); every
  control compresses to .95 on press.
- Shorts is a fixed, full-screen vertical snap feed. The app bar is hidden, but
  the dock stays — tabs remain one tap away, floating over the feed, with the
  copy and actions raised to clear it (88px / 94px above the safe area). Copy
  sits bottom-left with the quote at ~27px; actions stack on the right; a pill
  counter ("03 / 19") replaces the top-bar hint and updates as cards settle;
  the book card opens details.
- Search opens on a one-line hint ("Search by title, author, or genre.") and
  replaces it with results as you type.

## Responsive

- **< 380px:** pill padding tightens, passage drops to 18px — the player's
  action row still fits on one line at 320px.
- **≥ 760px:** gutter 32; catalogue is `auto-fill` (5 columns at 1280); the
  Continue card caps at 640 and centres; the content column is 1080; the dock
  capsule caps at 460; details and 目录 sheets cap at 760 / 560. **The player
  becomes a centred 472px device card** — radius 30, 92dvh max, blurred
  backdrop — instead of a full-screen page.
- **Height < 560px:** the player compacts (pager 150px, title 19px, pills
  36px) rather than opening scrolled.
- Verified at 320 / 375 / 768 / 1280 in same-origin iframes: zero horizontal
  overflow at every width.

## Depth

- No card borders as the primary separator. Surfaces separate by value first
  (`#f2f2f7` page vs `#fff` card; `#000` page vs `#161618` card).
- Cards use a two-layer shadow — a tight contact plus a wide soft falloff —
  and in dark mode the wide layer takes the cover's chroma.
- The dock capsule and the player pill are the translucent surfaces:
  `--glass-fill` (78% in dark, 72% in light) over `blur(28px) saturate(1.8)`,
  with an inset `.5px` hairline and a soft drop shadow so the capsule floats
  above the page. No rim gradients, no `mask-composite` rings (they stair-step
  at fractional DPR).

## Motion

- `--ease: cubic-bezier(.4,0,.2,1)`, `--ease-out: cubic-bezier(.16,1,.3,1)`.

**Duration scale.** Every transition/entrance uses a token; no literal
durations remain in `transition`/`animation` declarations.

| Token | Value | Used for |
| --- | --- | --- |
| `--d-1` | 120ms | press compression, colour shifts |
| `--d-2` | 180ms | hover, small fades, row stagger |
| `--d-3` | 240ms | view enter, grid swap, closing sheets, pills |
| `--d-4` | 320ms | pager slide, player entrance, stamp |
| `--d-5` | 480ms | boot fades, image settles |
| `--d-6` | 640ms | choreography (boot translate, shorts burst) |

**Continuous motion is compositor-only.** Progress fills (mini bar, Continue
rail, 目录 row, slider track) animate `transform: scaleX` — never `width` —
driven by one rAF clock while playing: fill every frame, clock text at 4Hz,
saves at 0.5Hz, plus a 1s interval driver while the tab is hidden so the demo
timeline keeps time. Pausing stops the loop entirely (zero work, the fill
freezes; the old width transition kept creeping for up to 500ms). Scrubbing
does a light paint (times + fills) and pays the full paint only on release.

**The karaoke fill is two text layers** — a `.35` base and a white copy
clipped with `clip-path: inset(0 calc(100% - var(--read)))` — updated on the
clock tick and only while the Text page is visible, instead of repainting a
`background-clip: text` gradient.

**No animation on blurred full-screen layers.** Sheet backdrops appear in one
step, and drags no longer dim them per pointermove (opacity on a
`backdrop-filter` surface re-blurs the screen every frame). The sheet's own
position still follows the drag.

**View transitions are theme-only.** The root-snapshot suppression
(`::view-transition-old/new(root){animation:none}`) applies only under
`html.theme-vt`, added around the circular reveal. There are **no
shared-element morphs** — panels slide up from the bottom (the poster-fly
entrance was removed at the user's request) and closing is a plain close.

**Focus never scrolls the page.** Hero cards centre only on `:focus-visible`;
the player restores focus to its opener with `preventScroll`.

- **First paint is one beat.** The shelf and the genre picker rise 16px and
  fade in on the spring, picker 90ms behind; the large title and bar are
  already there.
  `boot-in` is added on the second frame (or immediately in a hidden tab, with
  a 900ms head-script fallback) so the entrance never leaves the page blank.
- **Every state change moves.** View switches fade up 6px (`--d-3`); search
  results and 目录 rows rise in with an 8–10ms stagger capped at 8 rows (the
  detail sheet does not stagger its 16 chapters); the grid swaps up when
  filters change; dock icons pop on selection; covers, chips and controls
  compress to .95 on press.
- Sheets rise 28px and fade (420ms spring); the backdrop dims and blurs 8px.
- **Panels also exit.** Closing a sheet/player slides its panel down (240ms)
  and the search overlay fades (180ms) before the dialog closes; reopening
  mid-exit cancels the pending close (`__closeTimer` cleared in `openSheet`).
- **Play demo hands off.** Pressing it starts the demo, slides the details
  sheet away and opens the player in one gesture — the sheet never sits behind
  the player.
- **Shorts choreograph per card.** The active card's copy and actions rise
  14px and fade on the spring each time they become active (`shortIn`), and
  its cover settles from 1.05 to 1 over 1.2s beneath the text.
- **Search finds meaning, not just rows.** Matched substrings render as
  `<mark>` in accent ink inside the result title.
- **Covers fade in once decoded.** Every cover/sheet/player image gets
  `.img-fade` and reveals over `--d-5` on load (already-decoded images resolve
  immediately), so lazy art never pops into place.
- **Chapter changes read.** Jumping chapters crossfades the player's chapter
  label and passage (`is-turning`, 280ms). Selected chips pop on the spring
  (`chipPop`), and the mini rails snap at their card starts.
- Hero aura cross-fades 450ms (two opacity layers) as the shelf settles; it
  also **drifts 48px against the page over the first 640px of scroll** via
  `animation-timeline: scroll()` — compositor-driven, `@supports`-guarded, and
  switched off by name under reduced motion (scroll timelines ignore
  `animation-duration`).
- Grid covers scale to .98 on press.
- **Covers dim under the finger** (black `::before` at 7% over `--d-1`) and the
  hero card compresses to .97 on the spring — the iOS cell highlight. Dots
  squish to .75 while pressed.
- **The mini player rises** 16px on the spring when it first appears, and a new
  book slides the art and meta in (`playerSwap`); the Continue card does the
  same when it is built (`cardIn`).
- Filtering swaps the section head with the grid (`gridSwap`), so the title,
  count and "Show all" move as one piece.
- Theme switch uses a view transition when available.
- `prefers-reduced-motion` collapses animation and transition durations.
  `prefers-reduced-transparency` swaps every blur for a solid fill.

## Copy rules

Only a name, a number, or an honest limit appears on screen.

- **Demo audio is marked, not disguised.** The simulated timeline is labelled
  everywhere it surfaces: a "Demo" chip in the player bar, "Demo audio" on the
  Continue card, "Simulated playback · demo only" in the Now Playing sheet,
  "Play demo" on the detail button, "Audio is simulated for this demo." in
  Library. Durations are deterministic per book (a hash of the slug), not
  random.
- Honesty lines stay: "Saved on this device.", "Sample text · not an excerpt".
- The cover-art credit stays ("Cover art © respective authors · WuxiaClick");
  it is attribution, not decoration.
- No taglines under page titles, no "Design preview" labels, no filler
  subtitles, no empty-state apology copy. An empty Library says what to do
  ("Open a story and press the seal.").
- A control's name is used consistently everywhere it appears (Save → Saved).

## Interaction

- **Panels slide up; nothing flies.** Tapping a cover (or Continue) opens its
  sheet/player with a plain rise from the bottom — no shared-element morph. The
  poster-fly entrance was removed at the user's request; the view-transition
  API is now used only for the theme reveal.
- **Spring, not a curve.** The sheet rises on a sampled damped spring
  (ζ .85, ω 30, 0.6% overshoot, 420ms) delivered through CSS `linear()`, with
  the old cubic-bezier as the `@supports` fallback.
- **Drag the sheet down** by its grabber (34px, `touch-action:none`). The sheet
  follows the pointer with resistance past 220px; the backdrop stays fixed
  during the drag (re-rendering a blurred scrim per frame is expensive).
  Release dismisses at 140px, or past 70px with downward velocity above
  0.9px/ms; otherwise it springs back on the `--spring` token (450ms). All drag
  state is removed on close and on reopen.
- **Theme switch is a circular reveal** from the toggle button: 520ms
  `clip-path` circle animating `::view-transition-new(root)`, with the default
  cross-fade disabled. Reduced motion swaps instantly.
- **Double-tap a Short** to save: the seal stamps a 76px burst at the tap
  point, the action flips to Saved, and the live region announces it.
  Single taps do nothing; taps on any control are excluded.
- **Micro-pops.** Switching tabs pops the incoming dock icon from .82 on the
  spring; the theme button rotates its icon in (−70°, .7 scale) while the
  circular reveal runs; a chip change fades the catalogue up 6px; the search
  sheet scales from .988. All transform/opacity only, all skipped under reduced
  motion.
- **Recent searches**: the last five queries persist (`sdabnovel-recent`),
  render as chips under the search field, refill the query on tap, and can be
  cleared. All search text is rendered through `textContent` — user input is
  never interpolated into `innerHTML`.
- **Focused shelf**: neighbour cards shrink to .955, snap-stop steps one card,
  a focused card scrolls itself to centre.
- Any dialog open compensates for the scrollbar (`padding-inline-end`), so the
  page does not shift when the sheet or search opens.

## Performance

- **Opening a book is one frame of work.** The sheet's DOM is built *before*
  `startViewTransition`, the snapshot callback only opens the dialog, and the
  home rails (*Recently opened*) re-sync after `vt.finished` — nothing renders
  or lays out between the two snapshots. Scrollbar compensation uses a cached
  width so the callback never forces a synchronous layout. The dimmed
  backdrop appears in one step: animating its opacity would re-render a
  blurred, full-screen layer every frame.
- While any dialog is open, the app bar, dock and player drop their
  `backdrop-filter` — they sit under the scrim, so the stacked blurs are pure
  cost.
- The theme class lives on `<html>` and is applied by an inline head script
  before first paint, so there is no light flash on a dark system and the
  overscroll canvas is the right colour.
- Shorts cards are built on the first visit to the feed, not at boot (0 → 19
  sections, each `content-visibility: auto` with an intrinsic 100dvh).
- The hero aura updates once per settled swipe (90ms debounce); only the page
  dots update per scroll frame.
- The bar's `backdrop-filter` exists only in the scrolled state. At rest it is
  a flat colour — no compositing while the page sits still.
- Only the first hero cover is eager (`fetchpriority="high"`); every other
  image is lazy, `decoding="async"`, with explicit dimensions. All 19 covers
  total 456KB.
- No webfonts, no framework, no build step.

## Accessibility floor

- Text 4.5:1 minimum (3:1 for ≥24px or bold ≥18.66px), both themes.
- Targets ≥ 40px in both dimensions. Chips are 40, chapter rows 48, dock
  items 56, seal 52, sheet close 40.
- `:focus-visible` on every control, 2px `--link` ring with 3px offset.
- Visible labels on every icon-only control (`aria-label`); the app bar's
  `h1` names the current view and is the only heading above the sections.
- Inputs at 16px so iOS does not zoom.

## Functions (2026-12-08)

- **Per-book resume.** `sdabnovel-progress` maps slug → `{pos, speed, updated}`.
  Play demo and the Shorts Listen button resume that book's own position and
  speed; the details sheet prints "Resume at Chapter N · m:ss" or "Starts at
  Chapter 1". The mini bar and Continue keep targeting the most recent book via
  the global `sdabnovel-player` entry.
- **Bookmarks.** `sdabnovel-bookmarks` holds up to 20 per book; the 目录 sheet
  gains "Bookmark this position" and a Bookmarks list (tap to jump and play,
  × to remove, 5-second duplicate guard).
- **Discovery.** The details sheet ends chapter-adjacent with a "More in
  {tag}" rail of three same-tag books; the chip row ends with **All genres**,
  opening a sheet of every tag with real counts (selecting filters the grid).
- **Share + deep link.** The sheet's copy button writes
  `?book=<slug>` and shows a toast; loading that URL opens the sheet on boot.
- **Settings.** The bar's single glyph is now a sliders mark opening Settings:
  Appearance Auto/Light/Dark (Auto follows the OS and clears the stored key;
  the circular reveal still runs from the tapped segment), two-step clear rows
  for progress/recents/bookmarks/saved, a keyboard legend, and the demo-audio
  honesty line.
- **Keyboard.** Space toggles playback, ←/→ seek ±15s — only with a player
  loaded, never inside a field or an open dialog.

## Polish pass (2026-12-09)

- **The genre picker never clips silently.** The rail masks its right edge
  (`mask-image: linear-gradient(to right, #000 calc(100% - 28px), transparent)`)
  and drops the mask at scroll end via `.is-end`; choosing a genre — from a
  picker tile or the All-genres sheet — filters the grid below, retitles it and
  offers "Show all".
- **Hero dots are controls.** Each dot is a 24px button ("Show {title}") that
  scrolls that card to centre; the active one carries `aria-current`. The
  visual is an iOS page control: 7px dots, active at 85% ink, idle at 20%.
  The row is no longer `aria-hidden`.
- **Toast anchors to the chrome**: 94px above the bottom normally, 166px when
  `body.has-player` so it clears the floating player pill.
- **Deep links don't stick.** Closing the details sheet strips `?book=` with
  `history.replaceState`, so refresh stops reopening it and copied URLs stay
  honest entry points.
- **The 目录 chapter list can't collapse**: `max-block-size:
  max(132px, calc(70dvh - 264px))` keeps a usable list once the bookmark
  button and bookmarks section are present.
- **Rows of the new sheets press like older rows** (background flash at
  `--d-1`), Shorts quotes clamp at five lines, bookmark times get a 56px
  end-aligned column, and `.sub-head` rhythm is unified at 24/10.
