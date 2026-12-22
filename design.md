# SdabNovel design system

Source of truth for visual decisions. Every value here is read from
`styles.css` / `app.js` — if the code and this file disagree, one of them is
wrong; fix it.

Scope: static HTML + CSS + vanilla JS. No framework, no build step, no package
manager, no test suite. Do not introduce one.

> **Current system snapshot (2026-12-16, Quiet Shelf pass).** The dated
> sections below preserve the design history; where an older section conflicts
> with this snapshot or with the newest dated pass, the snapshot and newest
> pass win. Current build: iOS grouped neutrals (`#f2f2f7` light / `#000000`
> dark ground, `#ffffff` / `#1c1c1e` surfaces, `#e9e9ee` / `#2c2c2e` wells), one
> vermilion accent (`#c94817` / `#d24618`, 4.75:1 / 4.54:1 with white) and no
> secondary hues. System SF type only; no webfonts. The toolbar is 48px on
> mobile (brand mark, search glyph, settings glyph over a transparent ground
> that turns frosted once content scrolls under) and 64px at ≥960px (wordmark,
> Home / Listen / Library, 340px search field). Home opens on an iOS large
> title, **Home**, then a quiet reading shelf in the Apple Books / Readwise
> register: **Reading now** (a cover-lit hero: the current book's own cover, blurred
> and darkened as the card's backdrop, a large raised cover, white 25–36px title,
> author, progress bar, chapter/time, one accent CTA) → **Today's pick** (cover, title,
> author · shelf, 2-line blurb, rating) → **Latest updates** (cover-first rail of
> ten fresh cards) → **Popular this week** (inset grouped chart, 5 rows + Show
> all 10) → **Featured** (four editorial collections drawn from the catalogue —
> a cover quartet, title, blurb and total runtime, opening a collection sheet)
> → **Explore** (segmented Hidden gems / Completed) → **Browse** (filled
> ink genre chips over the 39-cover wall). There is no rotating banner and no
> second category rail. At ≥960px Home is a 1200px two-column reading shell:
> Reading now + Today's pick share a 340px band, Latest updates (4 covers + 24px
> peek) + Popular share the next, then Featured (2×2 at 960–1199, four across at
> ≥1200), Explore and Browse span both columns. The dock
> is a standard iOS tab bar (23px icon, 10.5px label, blur 24px, hairline). The
> mini player shares the dock glass (88–90% theme fill, accent play disc). The
> Library reader profile is a compact system-type card; Shorts uses a blurred
> aura backdrop, one centred 3:4 cover, dark-glass controls and per-book quotes;
> the details sheet has no fabricated rank badge; search uses a custom iOS clear
> control. Covers are 8px (Continue 10px) with layered shadows and a 1px inner
> outline. Interactive targets clear 44px; reading copy is selectable.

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
| `--accent` | `#e04a1c` | fill, luminous over black — white on top (4.6:1) |
| `--link` | `#ff6a3d` | accent text (6.6:1 on black) |

Rules:

- `--accent` is never used as text. Accent **text** is `--link`; accent
  **fills** are the vermilion gradient with white on top. The dark fill is
  the brighter vermilion (`#e04a1c`, 4.6:1 with white) — the light-theme
  `#c8451f` (4.85:1) turns to brick over black, and the palette was called
  lifeless because of it.
- Rating stars and chart ranks 1–3 take `--link`, not `--accent`: small
  color events in otherwise grey metadata lines.
- One accent family only. No second hue anywhere, including charts or badges.
- Chrome text is all `--ink` or `--muted`; hierarchy is size and weight, not a
  ladder of greys.
- Every text token clears 4.5:1 in both themes. Do not lighten `--bg` in light
  mode or the white surfaces stop separating.

## The aura (signature material)

Every book has a chroma, `c`, stored next to its data — sampled offline from
its cover (dominant hue, lifted to L≈0.30–0.46, S≥0.30 so it reads as light,
not mud). It is applied as a CSS variable `--aura` and used in exactly four
places:

1. `.pick-card::before` — a soft radial wash behind the featured book on
   Today's pick, `--aura` at 30%.
2. `.banner-card::before` — a whisper of the book's chroma (10–12% into the
   surface) behind the banner copy; the ambient plum below is constant.
3. `.grid-art` / `.mini-art` / `.sheet-art` — a coloured drop shadow
   (`color-mix(--aura, transparent)`), giving each cover a lit edge against
   black.
4. `.sheet-hero::before` — the same wash behind the detail art.

In light mode the washes drop to ~33% and the coloured shadows fall back to
neutral greys; colour at these alphas on `#f2f2f7` reads as dirt, not light.

Nothing else uses `--aura`. No page background, no tinted cards, no gradient
text. One material, three placements.

## The seal (signature interaction)

Saving is a vermilion disc that carries a bookmark glyph. Unsaved: a 50px
tinted button — `--link` at 16% fill with a `--link` glyph, no outline ring.
Saved: solid `--accent`, white glyph, and the same physical rim as the filled
CTAs (light top edge, shaded bottom edge). On save it stamps —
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
| Banner title | clamp(19, 5.4vw, 23) / 1.15 | 700 | −.02em |
| Pick card title | 19 / 1.2 | 700 | −.02em |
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

- Nothing below 10px, and the dock carries no text at all — it is
  icon-only. Body-adjacent text is 15–17px.
- Headings use weight 700 and negative tracking; do not use a serif — on
  Windows it degrades to a different, cheaper face and the app stops feeling
  like an app.
- No monospace. Numbers use `font-variant-numeric: tabular-nums` where they
  align (counts, chapter numbers).
- `text-wrap: balance` on sheet titles; `pretty` on Shorts quotes.

## Spacing and radius

Spacing: `4 · 8 · 12 · 16 · 20 · 24 · 32 · 48`. Gutter `--gutter` is 20px on
phones, 32px at ≥760px. Section rhythm is 32px.

Radius: **14** covers and search thumbs, **16** chapter list, Shorts book
chip and the banner, **20** chart and list surfaces, **24** the pick card,
**28** sheet top, **pill** chips and buttons. No other values.

## Layout

Home, top to bottom: sticky bar carrying the search field → **featured
banner** (rotating wide cards) → **Today's pick** (tinted discovery card) →
**Top this week** (six-row chart) → Recently opened rail (when present) →
the **genre browse panel**: a grouped card holding a
segmented strip of genre cells on top
and a 2-column grid of covers with title and author below. There is no separate
catalogue section — the panel *is* the catalogue.

```
┌─────────────────────────┐
│ (⌕ Search titles…)  ⚙   │  sticky bar: search field, settings glyph
│ ╭─────────────────────╮ │  featured banner, r16
│ │XIANXIA · ER GEN ┌──┐│ │  flat chroma panel, hairline, art right
│ │Renegade Immortal│  ││ │  kicker, title, rating
│ │9.3 ★ · 171.6K   │ar││ │  (▶ Listen) starts demo audio
│ │(▶ Listen)       └──┘│ │
│ ╰─────────────────────╯ │
│ ● ○ ○ ○ ○               │  page dots; autoplay stops on touch
│ Today's pick            │
│ ╭─────────────────────╮ │  tinted pick card, r24, aura wash
│ │╭───╮FANTASY · SUIYAN│ │  kicker: tag · author
│ ││art│Death… And Me   │ │  title + 2-line blurb clamp
│ │╰───╯9.6 ★ · 243K    │ │  rating · listens
│ ╰─────────────────────╯ │
│ Top this week  By listens│
│ ╭─────────────────────╮ │  one chart card, hairline rows
│ │ 1 ▮ The Martial U…  │ │  rank, 44×58 thumb, listens
│ │ 2 ▮ The Knight's M… │ │  ranks 1–3 in the link accent
│ ╰─────────────────────╯ │
│ Browse by genre    19 › │
│ ╭─────────────────────╮ │  grouped panel, r28, hairline ring
│ │ (All books) Action Fa│ │  segmented cells, thumb on the active one
│ │                     │ │
│ │ ╭─────╮  ╭─────╮    │ │  2-up cover grid
│ │ │cover│  │cover│    │ │
│ │ ╰─────╯  ╰─────╯    │ │
│ │ Title    Title      │ │
│ ╰─────────────────────╯ │
└─────────────────────────┘
│ (⌂  ▤  ⌕  ⛉)            │  full-bleed glass tab bar
```

- **Home opens on a rotating banner; the search lives in the bar.** On home
  the sticky bar holds a 40px glass search field (radius 13, blur + hairline
  rim,
  magnifier + "Search titles, authors, genres") in place of the inline title —
  it is a button, not an input, and opens the Search overlay. Other views
  swap it back for their title. Below the bar, the featured banner pages
  through five curated books: one wide card (196px, radius 16) cut as an
  editorial split — a **flat chroma panel** (`--aura` mixed into the surface,
  no gradient wash) closed by a hairline, the whole cover flush on the right
  with square-ish 6px corners. Copy: `tag · author` kicker, title,
  `rating ★ · listens`, a vermilion **Listen** pill that starts demo audio.
  Auto-advance runs every 5.2s with a 6px page-dot row; any touch, wheel or
  dot press stops it for the session, and it never advances while the tab is
  hidden or a dialog is open. Exact-step paging: the card plus its gutter
  margins equal the viewport, so nothing peeks at the edge.
  *Today's pick* is a tinted card
  (radius 24, `--aura` radial wash): 96px art, `tag · author` kicker, title
  and blurb clamped to two lines, `rating ★ · listens` meta; the whole card
  opens the sheet. *Top this week* is one surface card of six 68px rows —
  rank, 44×58 thumb, title plus `author · tag`, listens right-aligned —
  divided by hairlines, ranks 1–3 in the link accent. Rating stars in the
  banner and pick metas take `--link` too, and the active dock tab sits on a
  12% `--link` tinted pill.
- The app bar is 52px: it leads with the **calligraphic brand mark** (23×25,
  ink in both themes, `currentColor`), then the glass search field (home) or
  the inline view title, and the settings glass squircle at the end. An SVG
  favicon of the same mark (vermilion fill) sits first in the icon links.
  Each scrollable view opens with an **iOS large title** (34px/700, the page's
  `h1`) in its content; once the title scrolls under the bar, the 17px inline
  bar title fades in (`html.title-inline`, toggled from the scroll frame). The
  bar is a flat colour at rest and takes the blur plus a hairline after 28px
  of scroll.
- Four dock items: Home, Shorts, Search, Library — icons only, no visible
  labels; the names live in each button's `aria-label`. Search is an action,
  not a view. The dock is a **full-bleed glass tab bar**: flush to both screen
  edges and the bottom (58px + safe area, no radius), frosted at
  blur(21px) saturate(2.1) with a lit top edge, a hairline ring and a crisp
  seam where it meets scrolled content; the item grid is capped at 520px and
  centred, so it never stretches on desktop. The selected item is a **quiet
  tinted pill** — `--link` at 14% fill with a 24% hairline ring and the
  accent-filled glyph — the same button language as the seal, with no
  gradient or glow on the glass; idle items are outlines in `--muted`.
  Tabs remember their scroll
  position while you switch (instant restore, never smooth); re-tapping the
  active tab returns to the top, as on iOS.
- **The page carries ambient light.** A fixed plum wash (radial, 40% mix,
  46vh tall) sits behind the content at the top of the viewport in both
  themes — constant identity, so the top of the page glows instead of
  sitting on flat black. The home search and the settings button are glass
  squircles (blur 16px, hairline rim, inner top highlight); the chart rows
  are individual glass cards (radius 14, 6px gaps) with a whisper top edge.
- The search overlay is a full-screen `<dialog>` with a 44px field and 16px
  input (no iOS zoom). Typing shows **suggestions above the rows**: matching
  genres as chips (tap → filters the panel and jumps Home) and matching
  authors as chips (tap → sets the query), then the highlighted book rows.
- **Library has two sections** — a Saved / History segmented control in the
  same track-and-thumb language as Appearance. History is real: it reads the
  progress map, newest first, and prints "Chapter N of M" under each cover;
  both tabs carry honest empty states.
- The details sheet is a bottom `<dialog>`: 28px top corners, 36×4 grabber,
  88dvh max, art 3:4 at 116px beside the title, a **Play demo** button and the
  seal, then the blurb and sample-chapter list (48px rows). Tapping a chapter
  starts demo playback at that chapter. The tag line opens with a vermilion
  `NO.{n}` rank chip, and a three-cell stat strip — Rating / Listens /
  Chapters — sits under the hero; the figures are sample data and the demo
  note under the actions says so.
- **Home rails are honest.** *Recently opened* lists the last six
  actually-opened books and hides when empty. Saved books live in Library —
  the home Saved rail was removed at the user's request on 2026-12-09, and
  the seal still stamps from every card and sheet.
- **Discovery fills the rest of home.** *Today's pick* rotates through the
  catalogue by calendar day; *Top this week* ranks by the same sample listens
  the details sheets show. Both cap at 640 and centre from 760px.
  The home order is discovery → activity → saved → catalogue, with resume
  living in the floating mini player instead of a home card, and nothing
  invented beyond the marked demo timeline.
- **The player** is a 60px floating glass pill (12px inset, 460px cap, radius
  22) sitting 8px above the dock capsule (38px art, title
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
  the meta line. Tapping the **mini player** slides the full player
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
  discovery modules (pick, chart) cap at 640 and centre; the content column
  is 1080; the dock capsule caps at 460; details and 目录 sheets cap at
  760 / 560. **The player becomes a centred 472px device card** — radius 30, 92dvh max, blurred
  backdrop — instead of a full-screen page.
- **Height < 560px:** the player compacts (pager 150px, title 19px, pills
  36px) rather than opening scrolled.
- Verified at 320 / 375 / 768 / 1280 in same-origin iframes: zero horizontal
  overflow at every width.

## Depth

- No card borders as the primary separator. Surfaces separate by value first
  (`#f2f2f7` page vs `#fff` card; `#000` page vs `#161618` card); covers keep
  only the inset `.5px` edge ring.
- Cards use a **three-plane lift**: a 1px contact shadow, a near falloff
  (6–18px) and a far spread (16–80px), so covers visibly sit above the page.
  In dark mode a black contact sits under a wide layer that takes the cover's
  chroma — composed on the card itself, because `var(--aura)` inside a token
  declared on `<html>` would bake in the fallback black.
- The scrolled app bar adds a soft 14px shadow under its hairline; the dock and
  player carry a 24px/48px drop so they read as floating chrome.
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

**Continuous motion is compositor-only.** Progress fills (mini bar, 目录 row,
slider track) animate `transform: scaleX` — never `width` —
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

**Focus never scrolls the page.** The player restores focus to its opener with
`preventScroll`.

- **First paint is one beat.** The discovery modules and the genre browse
  panel rise 16px and fade in on the spring — pick, chart 60ms behind, panel
  120ms behind; the large title and bar are already there.
  `boot-in` is added on the second frame (or immediately in a hidden tab, with
  a 900ms head-script fallback) so the entrance never leaves the page blank.
- **Every state change moves.** View switches fade up 6px (`--d-3`); search
  results and 目录 rows rise in with an 8–10ms stagger capped at 8 rows (the
  detail sheet does not stagger its 16 chapters); filter changes replace the
  covers in place — the new cards rise in on a 12ms stagger capped at 9 and
  the section head never animates (it read as a page reload); dock icons pop
  on selection; covers, chips and controls compress to .95 on press.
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
- Grid covers scale to .98 on press.
- **Covers dim under the finger** (black `::before` at 7% over `--d-1`) — the
  iOS cell highlight.
- **The mini player rises** 16px on the spring when it first appears, and a new
  book slides the art and meta in (`playerSwap`).
- Theme switch uses a view transition when available.
- `prefers-reduced-motion` collapses animation and transition durations.
  `prefers-reduced-transparency` swaps every blur for a solid fill.

## Copy rules

Only a name, a number, or an honest limit appears on screen.

- **Demo audio is marked, not disguised.** The simulated timeline is labelled
  everywhere it surfaces: a "Demo" chip in the player bar, "Simulated
  playback · demo only" in the Now Playing sheet, "Play demo" on the detail
  button, "Audio is simulated for this demo." in Library. Durations are
  deterministic per book (a hash of the slug), not random.
- Honesty lines stay: "Saved on this device.", "Sample text · not an excerpt".
- The cover-art credit stays ("Cover art © respective authors · WuxiaClick");
  it is attribution, not decoration.
- No taglines under page titles, no "Design preview" labels, no filler
  subtitles, no empty-state apology copy. An empty Library says what to do
  ("Open a story and press the seal.").
- A control's name is used consistently everywhere it appears (Save → Saved).

## Interaction

- **Panels slide up; nothing flies.** Tapping a cover opens its
  sheet/player with a plain rise from the bottom — no shared-element morph. The
  poster-fly entrance was removed at the user's request; the view-transition
  API is now used only for the theme reveal.
- **Spring, not a curve.** The sheet rises on a sampled damped spring
  (ζ .85, ω 30, 0.6% overshoot, 420ms) delivered through CSS `linear()`, with
  the old cubic-bezier as the `@supports` fallback.
- **The details sheet has two detents.** Its grabber (34px, `touch-action:
  none`) drags the sheet between full (88dvh) and half (~34vh down), snapping
  to the nearer detent on the `--spring`; a decisive downward fling picks the
  lower one. Past half + 120px it dismisses (backdrop stays fixed during the
  drag; re-rendering a blurred scrim per frame is expensive). All drag state
  is removed on close and on reopen.
- **The player's top bar drags down to minimize** — same distance/velocity
  math; releasing past 120px (or a fast 60px fling) slides the panel away and
  leaves the pill playing. A 36px grabber in the bar makes the gesture
  discoverable, and while dragging the panel scales to .965 and dims toward
  60%, so the collapse reads as depth.
- **Swipe a chapter left to bookmark it**: the row follows the finger to
  −88px over a vermilion bookmark field; releasing past −64px saves that
  chapter's start into the same bookmark map the 目录 sheet lists (with a
  haptic and toast), otherwise it springs back. The click after a swipe is
  swallowed.
- **Reduce motion is a setting.** Appearance gains a switch (persisted as
  `sdabnovel-motion`) that mirrors the media query through a
  `reduce-motion` class — durations collapse, banner autoplay stands down —
  and shows as on when the OS already reduces motion.
- **Long-press a cover** — grid card, banner, chart row or mini card — opens
  an iOS action sheet after 430ms: Open details / Save to library / Copy
  link / Cancel, with `vibrate(12)` where supported and the native callout
  suppressed. The synthetic click from the same gesture is swallowed only on
  the pressed card, never on the menu.
- **Pull to refresh on Home**: a touch pull translates the workspace with
  resistance and reveals a ring spinner; past 68px it re-renders discovery
  and toasts "Up to date" (honest — there is nothing to fetch).
- **Swipe right on Shorts** returns Home; the feed is a covered page, so it
  gets the only back-swipe in the app.
- **Share uses the OS sheet.** The details sheet's round button calls
  `navigator.share` (title, text, `?book=` link); without the API — or when
  the sheet is dismissed — it falls back to copying the link. The long-press
  menu keeps an explicit Copy link.
- **The screen stays awake while "playing".** `navigator.wakeLock` is
  requested on play, released on pause / close / clearing progress, and
  re-acquired when the tab returns; failures are silent.
- **Install flow.** Settings → App → Install app: uses the captured
  `beforeinstallprompt` where the browser provides one, otherwise opens a
  three-step Add-to-Home-Screen sheet. The app bar status style is
  `black-translucent` so standalone runs edge-to-edge.
- **Offline works cold.** The service worker precaches the shell plus all 19
  covers and 6 icons (cache v7), so an offline boot renders real art;
  offline/online transitions toast honestly.
- **Theme switch is a circular reveal** from the toggle button: 520ms
  `clip-path` circle animating `::view-transition-new(root)`, with the default
  cross-fade disabled. Reduced motion swaps instantly.
- **Double-tap a Short** to save: the seal stamps a 76px burst at the tap
  point, the action flips to Saved, and the live region announces it.
  Single taps do nothing; taps on any control are excluded.
- **Micro-pops.** Switching tabs pops the incoming dock icon from .82 on the
  spring (with `vibrate(8)` where supported; re-tap hums 6 and returns to the
  top); the theme button rotates its icon in (−70°, .7 scale) while the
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
- The bar's `backdrop-filter` exists only in the scrolled state. At rest it is
  a flat colour — no compositing while the page sits still.
- The pick card's cover is eager (`fetchpriority="high"`); every other
  image is lazy, `decoding="async"`, with explicit dimensions. All 19 covers
  total 456KB.
- One self-hosted variable webfont (Cormorant Garamond latin, 37KB, preloaded in `assets/fonts/`); no other webfonts, no framework, no build step.

## Accessibility floor

- Text 4.5:1 minimum (3:1 for ≥24px or bold ≥18.66px), both themes.
- Targets ≥ 40px in both dimensions; genre cells clear 44. Chips are 40,
  chapter rows 48, dock cells 62, seal 52, sheet close 40.
- `:focus-visible` on every control, 2px `--link` ring with 3px offset.
- Visible labels on every icon-only control (`aria-label`); the home view
  carries a screen-reader h1 and the bar names the current view — no heading
  sits above the sections.
- Inputs at 16px so iOS does not zoom.

## Functions (2026-12-08)

- **Per-book resume.** `sdabnovel-progress` maps slug → `{pos, speed, updated}`.
  Play demo and the Shorts Listen button resume that book's own position and
  speed; the details sheet prints "Resume at Chapter N · m:ss" or "Starts at
  Chapter 1". The mini bar keeps targeting the most recent book via the
  global `sdabnovel-player` entry.
- **Bookmarks.** `sdabnovel-bookmarks` holds up to 20 per book; the 目录 sheet
  gains "Bookmark this position" and a Bookmarks list (tap to jump and play,
  × to remove, 5-second duplicate guard).
- **Discovery.** The details sheet ends chapter-adjacent with a "More in
  {tag}" rail of three same-tag books; the genre browse panel's section head
  ends with **All genres**, opening a sheet of every tag with real counts
  (selecting one filters the panel and adds it to the cell strip).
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

- **Genre browse is a grouped panel.** One card (radius 28, surface fill, a
  `.5px` `--edge` ring plus `--shadow-panel`, no hard border) holds the genre
  cells on top and the cover grid below. The cells are an iOS segmented
  control: `--surface-2` pills 44px tall, radius 12, 8px apart, 29% of the
  row on phones so a fourth peeks, equal `1 1 0` columns with a 96px floor
  from 520px up. The selection rides a raised `.genre-thumb` (white in light,
  `#454549` in dark, three-layer shadow) that slides on `--spring`; the
  selected pill drops its fill and takes `--ink`. In dark the panel adds an
  inset top hairline (`rgba(255,255,255,.06)`) so it reads raised against the
  black ground. The strip's edge fade is a painted `.genre-panel::before`
  gradient cleared at scroll end via `.is-end` — a `mask-image` on the
  scroller would re-rasterize every touch frame. The rail has no scroll-snap,
  and selecting a cell scrolls the row itself (`scrollTo`) to 12px
  clearance, never `scrollIntoView`, which would also move the page. The
  first cell is **All books**; a genre chosen in the All-genres sheet joins
  the strip next to it. The catalogue is this panel — there is no separate
  "All books" section.
- **The grid steps its columns** instead of `auto-fill`: 2 below 520, 3 from
  520, 4 from 680, 5 from 1000 — `auto-fill` collapsed to one column at 320px
  and re-flowed at the 760px gutter change.
- **The opening modules changed.** The hero shelf ("New this week"), the
  home Continue card, the quick-genre chips and the home Saved rail were all
  removed at the user's request on 2026-12-09 — the landing opens on the
  bar-pinned search and the featured banner, resume lives only in the
  floating mini player and the Now Playing sheet, saved books live in
  Library, and the genre panel is reached by scrolling.
- **Home lost its large title on request.** The view's heading is a
  screen-reader-only h1; on non-home views the bar shows the inline title as
  before, and on home the bar holds the search field instead.
- **Buttons and icons follow the iOS grammar.** One size ladder: 50px
  primary (Play demo, the seal) with a 16px label, 40px in-card CTA (banner
  Listen, 14px), 40–44px discs. Filled CTAs are a vertical gradient —
  `#ff9a5c` at the top edge falling through `#ea5623`/`#d94516` to `#b1360f` —
  with a white `.5px` top rim at 45%, a `−1px` dark base, a `.5px` dark ring
  and an accent under-glow (80%, 24px). The pale amber lives only in the top
  24% where no label sits, so the text zone stays ≥4.5:1 while the top edge
  catches light. Icon-only
  buttons (bar glyph, sheet close, copy, player close, Shorts circles) are
  40–44px circular targets with no border: flat or tinted at one tone above
  the sheet, on
  touch they flash one fill step darker and compress to .94 (the bar glyph
  also shrinks its glyph to .9). Filled CTAs compress to .95 on the spring
  and dim 10%. Text buttons
  fade to .6. Every press animates transform, filter or background only,
  never layout. Page dots are the modern iOS control on both the banner and
  the player: 6px idle circles, the active one stretches into an 18px pill.
  Chips are tinted capsules with no hairline ring. Outline icons share one
  1.8 stroke (2 on the close xmark).
- **Toast anchors to the chrome**: 94px above the bottom normally, 166px when
  `body.has-player` so it clears the floating player pill.
- **Deep links don't stick.** Closing the details sheet strips `?book=` with
  `history.replaceState`, so refresh stops reopening it and copied URLs stay
  honest entry points.
- **The details sheet reads like an album page** (Ximalaya reference): a
  `NO.{n}` rank chip opens the tag line, and a three-cell strip under the hero
  carries Rating / Listens / Chapters — the chapter count is real, the other
  two are deterministic per slug, and the demo note names them as sample
  figures.
- **The 目录 chapter list can't collapse**: `max-block-size:
  max(132px, calc(70dvh - 264px))` keeps a usable list once the bookmark
  button and bookmarks section are present.
- **Rows of the new sheets press like older rows** (background flash at
  `--d-1`), Shorts quotes clamp at five lines, bookmark times get a 56px
  end-aligned column, and `.sub-head` rhythm is unified at 24/10.

## Ink & Ember redesign (2026-12-10)

The 2026-12-10 brief supersedes the earlier pure-black / single-family / capsule
notes below. Current state:

- **Palette**: dark ground is ink-soot — a warm espresso black (`#0c0a09`)
  with three warm surface steps (`#1d1815`, `#2b2521` + sheet `#141110`).
  No purple anywhere: the chroma is copper, not violet. Light mode is warm
  paper (`#f5efe4` / `#fcf8f1` / `#fffdf9`), not iOS grey. Borders are warm
  white at 13% in dark (`rgba(255,224,208,.13)`), warm ink in light —
  pure-white hairlines read as grey wireframe and are banned. Secondary text
  clears AA in both themes (`--ink-2` `#b8b2ab`, `--muted` `#9c918a` dark;
  `#3f352b` / `#6b5f52` light). Accent: fill `#e04a1c` dark / `#cf4a17`
  light, text `--link` `#ff7a45` dark / `#b23a17` light, with `--glow`
  `#ff6a2b` for under-glows. Orange is reserved for active states, rank
  numbers, primary buttons and progress.
- **Material**: the page sits in a lit room — fixed ambient washes
  (`--ambient-field`: copper bloom top-right, 5% ember low-left, soot anchor
  bottom) over a 6% soft-light film grain so the ground never reads as flat
  grey. Grouped panels (Today's pick, genre list, settings list) use the
  `--panel-grad` paper/espresso sheet with a lit top rim (`--rim-hi`) and a
  soft cast shadow; the app bar is transparent at rest (glass appears on
  scroll); the chart leader gets an ember crown wash and a gradient numeral;
  dock and search glass carry warm-tinted rims and fills (`--glass-fill`
  rgba(23,18,15,.80) dark).
- **Type**: display is Cormorant Garamond (webfont, weight 600/700, with
  Noto Serif Khmer / Georgia fallbacks) on page titles, section heads, hero,
  pick and sheet titles, chart ranks and the wordmark; body stays the system
  SF stack with a Noto Sans Khmer fallback. One webfont family only; system
  text elsewhere.
- **Hero**: the blurred, darkened cover itself fills the card behind a
  left-dark gradient; the cover sits right in a full 3:4 frame (never
  cropped), centered dots with an orange pill active state, and the Listen
  pill is the orange gradient with an ember glow.
- **Today's pick** is a compact bordered strip (64px art, "Editor's pick" in
  orange, 2-line blurb) — deliberately unlike the hero.
- **Top this week** is a divided ranking list — no boxed rows. Display-serif
  ranks (orange for 1–3), row 1 larger with a serif title, listens right.
- **Browse** (renamed from "Browse by genre"): no card-in-card — chips and
  grid sit on the page. 36px outlined chips with an orange-tinted active
  slide; 3 columns from 340px (2 below), 4 at 760, 5 at 1000. Every cover
  carries the translucent save disc (orange when saved), a 1px ring, a
  bottom gradient, a 2-line title, author, and a ★ rating · listens row.
  Covers shimmer while loading and fall back to a branded gradient with the
  title on error.
- **Player**: 16px radius, 1px border, glass fill, 2px ember progress bar on
  the bottom edge, 8px above a 62px labeled dock, with sub-line
  "Chapter N · h:mm left" — no "demo" wording anywhere on the main UI.
- **Dock**: full-bleed glass, icons + 10px labels (Home · Listen · Search ·
  Library), orange active icon+label, safe-area padding.
- **Direct manipulation**: the mini player is an object — pull it up to
  open the player, flick it sideways to skip chapters, swipe it down to
  dismiss by sinking into the dock's upper lip: it translates down while a
  clip keeps its visible slice pinned to the dock's top edge (never entering
  the dock body, never passing through the frosted glass), so it is
  swallowed exactly at the dock's top line and unregisters there (playback
  stops, the entry is removed, the book keeps its resume position); a clean
  tap still opens. The full player minimizes by pulling down anywhere non-interactive
  (header, title, artwork), and the artwork still flips poster ⇄ text on a
  horizontal swipe or tap. Every sheet drags down by its grabber — details
  also by its cover hero, keeping the half detent — and springs back or
  dismisses; chapter rows swipe left to bookmark. Pointer-based, so it works
  with touch and with a mouse in preview.
- **App-level feel**: UI text is not selectable and images never
  ghost-drag (user-select none, -webkit-touch-callout none,
  -webkit-user-drag none; only inputs opt back in); icon buttons scale
  0.9 on touch-down (120ms); horizontal shelves flick with a mouse or pen
  via driven scrollLeft — the banner commits to the nearest card with
  smooth scroll, free shelves glide with release velocity, and the stray
  click after a flick is swallowed; touch keeps native panning.
- **Copy**: the simulated audio and sample figures are disclosed once in
  Settings and once in the footer credit; buttons read "Listen".

## App-feel correction pass (2026-12-10, afternoon)

- **Back is a dismiss gesture.** Every dialog owns one history entry per modal
  session: Android back, browser back and the iOS edge swipe close the top
  surface (stacked sheets close one per press) and leave the docked mini
  player running. A close-then-open (menu → details) reuses the entry instead
  of racing a traversal. Deep links strip `?book=` before the sheet pushes
  its entry, so back lands on clean home.
- **Launch is instant.** The service worker serves the shell
  stale-while-revalidate (cache v9, font precached): an installed launch
  paints from cache immediately and updates in the background, instead of
  waiting on the network before falling back.
- **The display face is self-hosted.** Cormorant Garamond latin (variable
  600–700, 37KB) ships with a `<link rel=preload>`; the Google Fonts CDN and
  preconnects are gone. First paint no longer waits on a cross-origin
  stylesheet, and offline keeps the brand face.
- **The Text page scrolls.** `.np-pages` is `touch-action: pan-y`: the
  passage and blurb scroll under a finger, horizontal swipes still flip
  pages, and pull-to-minimize starts from the header strip and title block
  only.
- **Search clears the keyboard.** `visualViewport` writes a `--kb` inset
  that shortens the results viewport; the "no matches" query is rendered
  with `textContent` (`No books match “…”` is text, never markup).
- **Targets are 44 again.** Settings glyph, home search field, sheet close,
  Shorts circles, player pills and segment buttons are 44px; page dots keep
  their 6px look with a 44px hit area; chips clear 44; "All genres" extends
  its hit area with a pseudo-element.
- **Hover regression fixed.** The desktop recent rail no longer ships a
  permanently scaled cover; zoom happens only on hover.
- **Duplicates removed**: the second `.sr-only`, the second pick-card trio,
  three `shortIn` copies and the doubled genre-grid rules are consolidated.

## iOS native pass (2026-12-10, evening)

Supersedes the Ink & Ember material rules where they conflict.

- **Ground is flat.** The ambient copper/ember washes and the 6% film grain
  are gone (`body::before/after` removed): the page is a clean system
  background (warm paper light / espresso dark), and depth comes from value
  steps, hairlines and the glass chrome only.
- **System type for chrome.** Large titles (34/700/−.032em), section heads
  (21/700), sheet/player titles (22/700) and the wordmark run on the SF
  stack. The display serif survives only in content artwork titles — the
  banner and Today's pick. Chart ranks are system numerals, solid accent for
  the top three.
- **Solid tint buttons.** The vermilion gradient, inset rims and colored
  under-glows are removed from every filled CTA (seal, banner Listen, demo
  CTA, empty-state button): iOS fills are flat `--accent` with white text,
  press feedback is brightness/scale only. The player progress bar is a flat
  2px accent.
- **Floating capsule dock (iOS 26).** The tab bar is a 460px-capped capsule,
  inset 12px with 26px corners and glass fill; the active tab wears a 12%
  accent tinted capsule behind icon and label. The player pill sits 8px above
  the dock.
- **System controls.** The segmented control is a raised `--surface` segment
  on a `--surface-2` track; the reduce-motion switch is 51×31 with a 27px
  thumb; "All genres" is a plain accent text action; grouped lists (pick
  card, settings, genres, chapters, bookmarks, stats) are flat surfaces; the
  chart leader's ember wash and gradient rank text are gone.
- **No glows.** The brand mark's ember drop-shadow, the dark-mode aura cover
  glow and the sheet-hero aura wash are removed.

## Motion pass (2026-12-10, night)

- **The dock selects like iOS 26.** A tinted capsule (`--link` 12%) slides
  between items on the 240ms sampled spring; the per-item background flash is
  gone, so only one capsule moves.
- **Segmented controls slide.** Library Saved/History and Settings
  appearance use a raised `--surface` plate that travels and resizes on the
  spring (the chairs behind it go transparent; only the plate is lit). The
  plate arms itself after its first placement so first open never flies in.
- **Glyphs crossfade.** Play ⇄ pause is a 140ms opacity/scale crossfade in
  both the mini bar and the white player disc (stacked grid-area SVGs), not a
  display swap.
- **Values pop when they change.** Sleep-timer and speed pills bump their
  value (`bumpPop`, 260ms) each time they cycle.
- **Library staggers.** Switching Saved/History or opening the tab rises the
  cards on the same 12ms stagger as catalogue filtering (capped at 9).
- **Tab switches fade only.** View changes are a 180ms opacity fade — the
  6px rise read as a page reload.
- **Chapter fills ease.** The 目录 row progress fill transitions 420ms
  instead of jumping.

## Grouped home (2026-12-10, evening)

The homepage adopts the Settings sheet's inset grouped language:

- **Top this week** is one 16px-radius grouped card (`--panel-grad`, lit rim,
  panel shadow) with rows separated by inset `.5px` hairlines starting after
  the thumbnail column; press flashes `--surface-2`.
- **Recently opened** is a grouped row list — 34×45 thumb, title, author, and
  a right-aligned chapter value — not a cover rail. It still hides when empty.
- **Browse** is one grouped card holding the genre strip (hairline beneath it)
  and the cover grid; chip padding tightens to the card inset and the edge
  fade follows.
- Home section labels drop to the Settings sub-head scale (16/700) with a
  26px section rhythm; Today's pick already used the same card material.
- **Mini player redesigned (same pass):** a 60px editorial bar at radius 16 —
  near-opaque `--bg-2` surface with a 9% aura whisper and hairline rim
  (blur 20 / saturate 2.1); **progress is a 2px hairline across the top
  edge** (accent fill on an 8% ink track), not an inset widget. 40px art at
  radius 6–8, title 14.5/600, and a status micro-caps line (10/600/.08em,
  tabular, leading dot that lights while playing). Playback is a plain 21px
  glyph in a 44px hit area. Reference decisions: NTS/Apple status-line and
  top-edge progress adopted; marquee titles, waveform fiction, blurred-art
  backdrops and an expand chevron rejected (see the 2026-12-10 note below).
  The accessible name carries the book title.
- **Poster-derived player palette:** the full-screen player and the mini pill
  both receive the book's chroma (`--aura`, written from its cover colour when
  the player paints). The full player layers a 30% aura radial at the top over
  a gradient mixing 15%→5% aura into near-black; the mini pill's glass carries
  a 13% aura tint. The cover image itself is still never blurred — only its
  palette lights the surface.

## Transition architecture (2026-12-10, late)

The app was flickering, not stuttering: frame time was already ~7ms. What read
as jank was motion that started from nothing, replayed on content that had not
changed, or left a surface and its scrim out of step. These rules replaced the
per-component animation tweaks, and every new transition follows them.

**Rules**

1. Animate only `transform`, `translate` and `opacity`, on a composited layer.
   No `clip-path`, `inline-size`, `height` or `filter` in a per-frame path.
2. Nothing replays unless the content is genuinely new. Returning to a tab, or
   re-rendering the same list, must paint the same pixels with no entrance.
3. Every enter has a matching exit, and a scrim always fades with its surface —
   a scrim that pops, hard-cuts, or lags a drag is the loudest flicker there is.
4. Clip statically, move with transforms. The clip lives on a wrapper that
   never animates; the moving element sits inside it.
5. Programmatic scrolls land in one frame — no global `scroll-behavior: smooth`.

**Timing tokens.** `--d-out: 260ms` for dismissals (short, so the surface is
gone before it lands) and `--d-in: 440ms` for presentations, paired with
`--ease` for exits and `--spring` for entrances.

**Dialogs** (`.sheet`, `#np`, `#ctx`) are transition-based, not keyframe-based:
the closed state is the base rule, `[open]` is the open state, and
`@starting-style` supplies the first frame. That makes enter and exit
interruptible and symmetric, with no JS double-`requestAnimationFrame` hacks.
`@starting-style` cascades at normal specificity, so its rules must come
**after** the `[open]` rules they override — placed before them, the scrim
starts fully opaque and snaps. Closing adds `.is-closing` for `--d-out`, then
`close()`; a drag-dismiss must not touch the scrim (`--bd`) while the finger is
down.

**Dragged dismissals keep their offset.** On release, the dragged element holds
where the finger left it and the surface carries it out. Springing the inner
back to zero first made the player hop *upward* before leaving; holding the
offset keeps total travel monotonic. Verified: full player 170→820px and book
sheet 362→934px with no reversal.

**The player expands out of the mini bar.** Tapping the mini player does not
slide a sheet up: it runs Material 3's container transform, so the surface is
never an empty container. Timing comes from the M3 tokens rather than taste —
the container enters on **emphasized decelerate** (`cubic-bezier(.05,.7,.1,1)`)
over 400ms, and leaves on **emphasized accelerate**
(`cubic-bezier(.3,0,.8,.15)`) over 260ms.

Only the artwork can be shared. The mini bar is light glass with dark text and
the player is near-black with white text, so morphing the bar's chrome into the
player's would cross a colour scheme; Apple Music and Spotify resolve the same
case by sharing the artwork alone. The cover therefore **leads**: it runs its
400ms container curve in 300ms, so at 55ms the surface is already 72% tall with
a 144px cover inside it instead of a blank slab. The plate reaches full opacity
in 80ms, because a half-transparent plate lets the page read straight through it
and that is the cheapest-looking frame in the sequence.

The chrome does not slide in — it resolves out of 92% (`npContentIn`, 300ms
after a 90ms beat), which is Material's fade-through and keeps the eye on the
cover. Both the plate and the flying cover wear the rim the bar and the poster
already wear, and the cover carries the poster's shadow for the whole trip, so
it is the same physical object at both ends.

The surface is split so the shape can change without wrecking the paint.
`.np-plate` carries the vertical gradient — which survives a non-uniform scale,
since only its stops move — and the aura radial, which cannot survive that scale
(a stretched radial is the giveaway that a card is being resized), lives on
`.np-bg` and blooms in at rest size. The radius is a plain 16px → 0; dividing it
by the scale to hold it constant made the corners bulge to ~80px mid-flight.

The scrim reaches 52% in 250ms: enough that the page never competes with the
growing surface, but never full black, or a near-black plate would have nothing
to grow against.

Closing mirrors all of it. The pager's text page falls back to the same growth
without the flying cover (no poster is on screen to leave from), and opening
from the banner or the detail sheet still uses the plain spring entrance — the
expansion is reserved for the mini player, the only surface the player is
literally growing out of.

**The mini player** lives in a fixed `.player-slot` whose bottom sits on the
dock's top lip, with `overflow: clip` and a fixed block size. The bar is
`position: absolute` inside it and moves only with `translate`, so a swipe-down
dismiss is clipped by the dock edge instead of animating `clip-path` on a
`backdrop-filter` element.

**Tabs swap instantly.** A fade on every switch reads as a flash when the
content is already there; a native tab bar does not animate. The bar title is
also frozen (`html.is-switching`, two frames) so it does not re-blur on a view
change — it only animates when the page scrolls under it.

**Staggers are gated by content signature.** `renderGrid` and `renderLibrary`
early-return when the rendered signature is unchanged, and search rows stagger
only on a fresh open or a cleared query — never on a keystroke that returns the
same list.

**The dock** moves its selection capsule with `transform` only (`will-change:
transform`, no `inline-size` transition) and crossfades outline ⇄ filled glyphs
that are stacked in one grid area, so selecting a tab changes no layout and no
glyph pops.

## Premium polish pass (2026-12-16)

Brief: make the app feel more premium and less "AI slop" while keeping the
iOS mobile-app language. The pass corrected shipped defects first, then
removed decorative noise without adding a new feature or dependency.

- **Dock alignment fixed.** Three tabs were sitting in a 4-column grid,
  leaving an empty column on the right. `.dock-items` is now
  `repeat(3, 1fr)`; measured item centres at 390px are 77 / 195 / 313 inside a
  366px capsule, symmetric to the pixel. The selection thumb resizes and
  translates from the real item boxes, so no JS change was needed.
- **Contrast fixed.** Dark `--accent` moved from `#e04a1c` (4.07:1 with white)
  to `#d24618` (4.54:1 with white, 4.63:1 against black). Dark `--thumb` moved
  to `#48484a` so the segmented plate stays legible without the heavy mid-grey
  slab.
- **Categories de-slopped.** Unselected category discs are now neutral
  `--surface` with a hairline; only the selected genre takes the accent tint
  and icon colour. The genre `--aura` values no longer leak into the rail, and
  an overflow mask fades the clipped edge until the rail reaches its end
  (`.has-overflow` / `.is-end`, updated on scroll and resize).
- **Home hierarchy sharpened.** Category, Fresh, Hidden gems and Completed
  labels stay at 16px; Today's pick, Top this week and Browse sit at 20px.
  Today's pick art grew 64 → 72px, its meta label lost all-caps tracking, and
  its rating star now uses the accent. Chart rows tightened 64 → 58px (first
  row 86 → 78px) with smaller covers and tabular numerals; all 10 entries stay.
- **Library profile compacted.** The reader bookplate moved to system type,
  shrank the seal 64 → 52px, tightened head/stats/goal/week spacing, removed
  the extra divider above the local-profile note, and reduced the card to
  about 278px high. At 390×844 the empty-state CTA now clears the mini player
  and dock without scrolling. Edit and daily-goal targets are explicit 44px.
- **Details sheet quieted.** Removed the fabricated `NO.53` rank chip and its
  `sampleStats.rank` field; tags are sentence-case metadata. The filled stats
  pill became a flat three-column typographic strip between two hairlines.
  Related-rail cards widened to 112px and allow two title lines.
- **Player material refined.** The play disc lost its coloured halo; the
  scrubber is now a 44px control with a 5px track, an 18px accent knob and an
  accent-filled progress segment. Times are 12px tabular.
- **Search native leak removed.** WebKit's blue search-cancel glyph is hidden
  and replaced with a real 44px clear button (`#searchClear`) inside the
  field; it appears only when there is a query, clears in place and returns
  focus to the input.
- **Shorts rebuilt around crisp art.** Full-bleed text-heavy covers are now a
  blurred 26px aura backdrop (`scale(1.16)` → `1.10` when active). Each story
  shows a crisp 3:4 cover (`min(55vw, 220px)`, top 80px) and bottom copy over a
  darkened gradient. Quote and book are now slug-keyed (`shortQuotes[slug]`),
  fixing the book/quote mismatch in both Shorts and the player's sample text;
  shuffle also renumbers `.short-idx` and each card's aria label. The bottom
  book chip lost its duplicate thumbnail and glass blur (solid dark surface),
  while top circles, action discs and the counter use dark glass fills so
  contrast survives any cover. At ≤680px height the cover shrinks to 40vw and
  the quote clamps to four lines.
- **320px layout repaired.** Home search stays one line and swaps to
  "Search books" at ≤350px (full wording returns above 350px). The banner
  copy gets a 144px column with the cover centred at 117×156px, leaving a 9px
  gap instead of colliding; cards stay 224px tall. Grid authors are single-line
  ellipsised so rating rows align. Library rank tightens to 11px so it stays
  on one line at 320px.
- **Cache + docs.** Service worker cache bumped `sdabnovel-v152` → `v153`.
  `quality-check.md` records the pass; no framework or dependency was added.

## Editorial layout pass (2026-12-16, second pass)

The first polish pass fixed components but left the Home page as a vertical
stack of near-identical cards and cover rails. This pass changes the
composition so every screenful has a clear editorial role.

- **Hero becomes the anchor.** `#bannerSec` / `.banner-card` grew from a
  350×212 inset card to 366×292 with 12px gutters, a 24px radius, 192×256
  cover art and a 31–36px display title in a 162px copy column. Kickers are
  sentence case (no tracked all-caps), CTA grows to 46px, and the five-page
  snap step stays 390px at a 390px viewport. Compact ≤350px mode keeps a
  296×252 card, 131×174 cover and 150px copy column.
- **Categories become filter pills.** Removed the visible "Categories"
  heading (`aria-label` carries the section name). Each `.cat-item` is a
  44px capsule with an 18px glyph and label; selected state is ink fill with
  page-colour text, unselected is theme surface with hairline. The overflow
  fade stays and the rail no longer uses scroll-snap (which was snapping the
  first pill flush off the left edge). On ≥760px the rail wraps to two centred
  rows within the 640px column so every genre is visible without scrolling.
- **Today's pick drops its heading and becomes an editorial panel.** Removed
  the repeated section head; the card now owns the "Today's pick" label.
  Art grew 72 → 88px, title to 22px Cormorant, card to 22px radius, and the
  surface carries an 8% light / 12% dark tint of the book's own `--aura`.
- **Fresh gets a lead card.** The first cover in Fresh this week is 152px;
  the rest stay 128px, creating a visual entry point without changing data.
- **Top this week is no longer a 10-row slab.** The list opens on the page
  (no white panel): ranks 1–3 are poster cards in a three-column grid with a
  large Cormorant numeral over the lower cover gradient, title and
  author · listens beneath; ranks 4–10 live in a two-column index with short
  50px rows (rank, two-line title, author · listens). This cuts roughly 200px
  of vertical repetition while keeping all ten entries.
- **Hidden gems gets a different rhythm.** Instead of an eighth cover rail,
  `#gemsRail` now holds 310px-wide editorial cards: 72×96 cover, 15px title,
  two-line synopsis and rating/listens. Completed becomes a two-column index
  of compact 34×45-thumbnail rows (3 columns ≥760px), not a third identical rail.
- **Browse is de-carded.** Removed the white `.genre-panel` box and its
  padding. Filter tabs sit directly on the paper at 44px height with an ink
  sliding thumb and page-colour active text; the cover grid begins on the page
  beneath them with the standard gutter. The panel edge fade now tracks the
  tab row only.
- **Mini player matches the theme.** Removed the cover-tinted gradient wash
  (which turned light mode olive-beige and pulled dark mode off its neutral
  surface ramp). Light uses `#fffdf9` at 88% with blur 22px, dark uses
  `rgba(28,28,30,.86)`; both use the dock's hairline/rim language. The play
  control is now a 44px `--accent` disc with white glyph (matching the full
  player's disc), the cover is 42×42 with a theme ring, the article is
  "Chapter 1 · 8h 08m left" in sentence case (no micro-caps), and the 2px top
  progress hairline uses the accent. Both mini-player variants and the
  full-player morph clone use the same `.player` rules.
- **Cache + QA.** Service worker cache bumped `sdabnovel-v153` → `v154`.
  Re-captured 390 light/dark, 320×568, Shorts and 1440 desktop; Home measures
  4053px at 390×844 (down 325px from 4378px in the previous pass), 5049px at
  320×568 and 5019px at 1440×1000 while keeping all ten chart entries and all
  Book/Gem/Completed items.

## Product-first neutral iOS pass (2026-12-16, third pass)

The second pass changed the composition but kept the warm cream, editorial serif and terracotta concept-card language that kept reading as generated. This pass supersedes that surface layer with a neutral iOS product UI on mobile and a real two-column web app shell on desktop.

- **System surfaces and type.** Light is now the iOS grouped palette (`#f2f2f7` ground, white cards, `#e9e9ee` controls, near-black ink); dark is true black (`#000000` ground, `#1c1c1e` cards, `#2c2c2e` wells). Cormorant Garamond's `@font-face` and preload are gone; `--font-display` aliases the platform system stack. Heading levels are 20px bold section titles, 14.5px list titles and 12px metadata — a product hierarchy rather than a magazine one. The light/dark accent pair is `#c94817` / `#d24618` (4.75:1 / 4.54:1 with white).
- **Home rebuilt from shipped app parts.** The dark feature card is 350×208 at 390px with a 3:4 cover, system title, meta and one filled pill CTA. Categories are text tabs on a hairline with an accent underline, not icon pills. Today's pick is a plain 64px-cover strip. Latest updates is one grouped list of five rows (cover, title, author · genre, `+n ch`, Today). Popular this week is a grouped ranked list of five rows with an explicit 44px `Show all 10` control; the same element expands and collapses rows 6–10. Browse is an open, de-carded cover wall.
- **Explore is one module.** Hidden gems (six compact cover tiles) and Completed (ten two-column, three-column on desktop index rows) share a 44px segmented control; switching swaps only the panel and moves the thumb from the real button geometry.
- **Desktop is an app, not a stretched phone.** At ≥960px the bar has the wordmark, Discover / Listen / Library navigation, a 340px search field and settings, aligned to a 1200px shell. Home is a 740px main column plus a 360px sidebar (36px gap): hero and Today's pick align at top and height, categories and Popular align on the next row, Latest updates carries a 22px top gap, Explore a 28px gap, and Browse spans the full width as a six-column cover wall. The desktop grid selector is scoped to `#viewHome.is-active`, so switching to Library or Listen truly hides Home and starts the new view at the top of the page.
- **Desktop Shorts is a three-column feature.** At ≥1080px the active story is a centered 340px cover, 480px narration column and 48px action rail with 56px gutters over the same blurred cover backdrop. The top back / counter / shuffle controls and keyboard scrolling are unchanged.
- **Mini player and reader profile match the shell.** The cover-tinted wash is gone. The mini player uses 88% white glass in light and 88% charcoal glass in dark, the same hairline/rim language as the tab bar, and an accent disc matching the full player. The reader monogram uses the single app accent rather than hashed rainbow auras. Reduced-transparency mode makes the bar, dock and player opaque.
- **Theme chrome.** `meta theme-color`, the inline boot script and the manifest now agree on `#f2f2f7` / `#000000`; the service worker cache is `sdabnovel-v155` and no longer precaches the unused display-font file.

Measurements and the final regression matrix are recorded in `quality-check.md`. No framework, dependency or new data feature was introduced.

## Multi-category catalog — books beyond web novels (2026-12-16, fourth pass)

The app no longer reads as a single-genre fiction feed. The original 19 web novels remain untouched in place, and 20 curated public-domain titles join them across Classics, Business and Motivation, bringing the shelf to **39 books and 33 genres**.

- **Classics added:** *Pride and Prejudice*, *The Great Gatsby*, *Frankenstein*, *The Picture of Dorian Gray*, *Jane Eyre*, *Moby-Dick*, *The Adventures of Sherlock Holmes*, *Little Women*, *Meditations*, *The Prophet*, *Essays* (Ralph Waldo Emerson) and *Short Works* (Epictetus). Several titles deliberately bridge shelves: *Meditations* is Classics + Motivation + Stoicism; *The Art of War* is Business + Strategy + Classics.
- **Business added:** *The Art of Money Getting*, *The Science of Getting Rich*, *The Richest Man in Babylon*, *The Way to Wealth*, *Acres of Diamonds* and *The Art of War*.
- **Motivation added:** *As a Man Thinketh*, *The Game of Life and How to Play It*, *The Prophet*, *Essays* and *Short Works*, plus the cross-listed *Meditations*, *The Science of Getting Rich* and *Acres of Diamonds*.
- **Curated taxonomy, not raw counts:** `FEATURED_TAGS` drives both the Home category tabs and Browse rail with the order All books / Classics / Business / Motivation / Fantasy / Romance / Sci-fi / Action / Adventure. The full genre sheet still sorts by count and reports 33 genres · 39 books; new glyphs cover Classics (open book), Business (briefcase), Motivation (flame), Finance, Wealth, Strategy, Philosophy, Stoicism, Mindset, Mystery, Poetry, Economics and Success.
- **No repeated contents:** every title now has its own synopsis, Shorts narration line and chapter list. `chapterSets` contains 39 tables of contents — 326 distinct chapter titles in total, 8–13 per book — and `metaFor` / the details sheet read `chaptersFor(slug)` instead of one shared list. New titles carry realistic `mins` values (e.g. *The Way to Wealth* 45m, *As a Man Thinketh* 60m, *The Richest Man in Babylon* 4h); chapter rounding is remainder-balanced so totals land exactly. Search also matches synopsis keywords, so “Enchiridion” finds *Short Works* and “Self-Reliance” finds *Essays*.
- **Home composition:** the hero rotates through a mixed set — Pride and Prejudice, The Richest Man in Babylon, As a Man Thinketh, Renegade Immortal and Meditations. The Browse grid opens with a mix of Classics, Business, Motivation and the existing novels. Latest updates picks one fresh chapter from each lead shelf before filling remaining slots, so one category cannot swallow the whole list. Popular this week keeps all ten rows and now visibly includes business and classic titles. Explore Hidden gems shows 6 mixed covers; Completed shows 19 rows.
- **Covers:** 14 new covers come from [Standard Ebooks](https://standardebooks.org/) under CC0 and were converted from 1400×2100 to 480×640 WebP with blurred side extensions (no title cropping). Six original business/motivation covers were designed locally as code-native editorial art: The Richest Man in Babylon, The Science of Getting Rich, The Way to Wealth, Acres of Diamonds, As a Man Thinketh and The Game of Life and How to Play It. `assets/covers/CREDITS.md` records the full mapping. Existing 19 covers are unchanged.
- **Product chrome:** `<title>`, meta description, manifest description/categories and the footer now speak about novels, classics, business and motivation books; the footer credits both WuxiaClick and Standard Ebooks. The `SdabNovel` wordmark remains for continuity. Shorts total is driven from `books.length` (`/ 39`), and the service-worker cache is `sdabnovel-v156` with all 39 covers precached.

See `quality-check.md` for the final catalog matrix and measurements.

## Homepage premium composition pass (2026-12-16, fifth pass)

This pass keeps the neutral iOS product language but rebalances Home so desktop reads like a composed publication dashboard and mobile feels denser and more deliberate.

- **Desktop becomes a balanced three-band grid.** At ≥960px the top band stays 740px hero + 360px Today’s pick. Categories move to a full-width 1136px rail, with the nine labels distributed evenly by `justify-content: space-between` (78px visual steps at 1440). Latest updates and Popular this week become a paired second band, both starting at y443 and ending within 44px of each other. Explore moves out of the left-only column into a full-width six-up cover band. Browse remains a full-width six-column wall.
- **Today’s pick is now a true sidebar feature.** The card grows to 360×300 so it ends exactly with the hero section (card + dots) at y364. It uses a 104×139 cover, 18px gutter, 20px padding, 22px title, 3-line blurb and an 18px radius. It keeps the existing neutral surface and adds only a quiet elevation shadow that deepens on hover.
- **Mobile hero gains presence.** At 390px the feature card is 350×220 with a 20px radius, 184px cover and 23px system title; the 320px mode stays 280×200. Dot spacing increases by 2px. The pick strip grows its cover from 64 to 72px, radius from 14 to 16px, and title from 16 to 17px, while 320px keeps its compact 56px-cover fallback.
- **Browse grid is now truly three-up from 320px.** The grid breakpoint moves 340 → 320 and every track uses `minmax(0, 1fr)` with `min-inline-size: 0`; titles, authors and ratings are width-constrained to their card so ellipsis works instead of text colliding across columns. At 320 the tracks are exactly 86px / 86px / 86px and the full 39-book page drops from ~7,600px to 4,912px. At 390 they are 108px each and the page is 5,418px.
- **Explore is a full-width editorial shelf on desktop.** The six covers grow to about 173px each with 14.5px titles, 12.5px metadata and 18/20px gaps. Completed expands to a four-column index. On mobile the established 3-column, 6-item collection remains unchanged.
- **Pointer polish without noise.** Under `(hover: hover) and (pointer: fine)`, cover tiles lift 2px with a soft shadow while their artwork scales to 1.035, chart and update rows tint to a 72% surface-2 mix, pick cards deepen their shadow, category tabs shift to ink, more buttons shift to ink, and play discs brighten by 6%. Touch press states remain unchanged.
- **Cache.** Service worker bumped `sdabnovel-v156` → `sdabnovel-v157`.

Exact coordinates and final measurements are in `quality-check.md`.

## Quiet Shelf Home — Apple Books / Readwise register (2026-12-16, sixth pass)

The user rejected the rotating dark hero and the grouped "dashboard" feed ("it
looks ugly and not a premium mobile app at all", "the designs still AI slop")
and picked the Apple Books / Readwise benchmark: a quiet native reading app,
compact app bar, a Continue card, cover-first shelves, restrained accent, no
giant hero. This pass rebuilds the front page of Home and audits it with Jakub
Krehel's `better-interface` family (`better-accessibility`, `better-layout`,
`better-typography`, `better-colors`, `better-ui`, `better-motion`,
`viewport-audit`) and Emil Kowalski's `emil-design-eng`, `apple-design` and
`mobile-native` skills. All other surfaces keep their behaviour.

- **Home opens on your book, not an ad.** `#bannerSec` (5-book rotating hero +
  dots) and `#catSec` (the duplicate category rail) are gone with
  `buildBanner` / `buildCategories`. `#continueSec` ("Reading now") shows one
  book — live player first, then newest saved progress, then the last opened
  book, then the lead title — as a 350×175 card: 107×143 cover, 20–24px title,
  author, 4px progress bar, `Chapter n of m · Xh left`, and one accent CTA
  (`Start` / `Continue`). The bar uses `transform: scaleX()` and is kept
  current from `paintProgress` (and `aria-valuenow`, `aria-label`) while audio
  plays, so the card never lies about where you are.
- **One genre control, at the foot of Home.** Browse keeps the nine curated
  chips over the 39-book wall. Chips are now filled ink capsules when selected
  (no sliding thumb), 36px tall with a 44px hit area via `::after` and
  `.96` press scale. The legacy duplicate rail on top of Home is removed.
- **Today's pick is a quiet editorial card** with its own section heading:
  cover, title, `author · shelf`, 2-line blurb, rating. It carries a 12%
  (light) / 20% (dark) whisper of the book's own `--aura` and a 24px radius.
- **Latest updates is a cover-first shelf.** Ten fresh cards spanning four+
  shelves (one per featured tag, then by freshness), each a 3:4 cover with a
  2-line title, author and `+n ch · when` meta (12px floor). At 390px three
  cards fit with a 24px peek of the fourth; at 600–959px cards are 120px; at
  ≥960px the rail is four even columns plus a 24px peek of the fifth
  (`grid-auto-columns: calc((100% - 88px) / 4)`).
- **Popular this week** stays an inset grouped chart: 60px rows, rank / cover
  / title+author+shelf / listens, inset separators, `Show all 10` disclosure.
  Its section meta reads "Most listened".
- **Featured collections give Home its editorial panel.** A new `#featuredSec`
  sits between Popular and Explore, built from the real catalogue:
  "The classics, without the homework" (Gatsby, Frankenstein, The Picture of
  Dorian Gray, The Prophet · 24h 15m), "A short course in business" (The Way to
  Wealth, Acres of Diamonds, The Art of War, The Science of Getting Rich ·
  6h 00m), "Motivation, without the fluff" (As a Man Thinketh, The Game of Life
  and How to Play It, The Prophet, The Science of Getting Rich · 7h 30m) and
  "Serials to disappear into" (Renegade Immortal, The Martial Unity,
  Reincarnated As a Fox With System, The Knight's Mysterious Maid · 29h 54m).
  Each card carries a quartet of 42–48px covers, a 20px/700 title, a 2-line
  blurb, a `4 books · total` footer and chevron, tinted with its lead cover's
  `--aura`; radius 22 = 16 + 6 (20 compact, 24 on desktop with 18px padding).
  Mobile is a horizontal rail (`min(82vw, 320px)` → 36px peek at 390, 24px at
  320); 600–1199px is a 2×2 grid (titles and blurbs stay uncut); ≥1200px is
  four even columns across the 1136px shell (271px at 1440). Tapping opens a
  collection sheet — kicker, title, blurb, four rows with cover, title and
  `author · shelf · duration` — whose rows hand off to the details sheet. Esc,
  scrim and the close control dismiss it, and it joins the shared sheet-drag
  binder.
- **Desktop is the same reading surface, composed.** ≥960px: 1200px shell
  (`padding: 0 32px`), `minmax(0,1fr) clamp(320px, 28vw, 360px)` columns and
  `clamp(24px, 3vw, 36px)` gap. Reading now (740×300 at 1440) and Today's pick
  (360×300) share row one and align to the pixel; Latest updates (163px cards +
  24px peek) and Popular share row two; Explore (6-up) and Browse (6-up wall)
  span both columns. 600–959px is a single column with the 32px gutter; 600px
  gets 5-up Explore and 5-up wall.
- **Quiet chrome.** The 48px toolbar is transparent at rest (no hairline) and
  becomes `color-mix(bg 78%, transparent)` + `blur(22px) saturate(1.8)` + a
  hairline at `scrollY > 6`; the large title hands over to the inline
  `Home` title when it passes under the bar (`title-inline`). Mobile shows
  brand mark + search glyph + settings glyph; ≥960px adds the wordmark,
  Home / Listen / Library nav and the 340px search field. The dock is a
  standard tab bar: 56px, 23px icons with outline/fill pairs, 10.5px labels,
  `surface 84%` + `blur(24px) saturate(1.8)` + hairline. Bar, dock and player
  drop blur and go opaque under `prefers-reduced-transparency`.
- **Cover craft.** One 8px radius for shelf-size covers (Continue 10px),
  layered shadows (0.5px ring + contact lift + ambient), a 1px inner
  `outline` on every cover image (`rgba(0,0,0,.10)` / `rgba(255,255,255,.10)`),
  and `border: 1px solid transparent` on cards that use a shadow ring so
  forced-colors mode still draws an edge. Continue card radius 26 = 16 + 10
  (concentric); pick card 24 = 16 + 8.
- **Type, colour, targets.** Type scale: 34px/700 Home, 22px/700 section
  headings (tracking -.028em), 19–22px pick title, 14px copy at 13.5–14px shelf
  titles, 12–12.5px metadata with `tabular-nums` on every changing number; no
  meta below 12px. The unselected Explore segment moved from `--muted` (4.37:1
  on `--surface-2`, failing 1.4.3) to `--ink-2` (8.1:1+). Every text pair now
  clears 4.5:1 (measured: light muted on bg 4.73 / on surface 5.28, link 5.36 /
  5.98, white on accent 4.75; dark muted 7.33 / 5.94, link 8.12 / 6.58, white
  on accent 4.54). Hit-area extensions: continue title button `::after`
  -10px/-4px, genre chips -4px, "All genres" -5px/-8px, save disc 30px + -7px.
- **What the skills audit caught and this pass fixed.**
  - Legacy ≥760px `.bar-row` cap (704px/centred) left the brand 18px right of
    the content edge at 760–959px; base is now full-width and the tablet block
    pads by `--gutter`. Brand, h1, Continue and Pick share x=32 at 760px.
  - Legacy ≥760px `.pick-card` `max-inline-size: 640px` left the pick card
    640px, left-anchored, beside a 696px sibling; reset. `#pickCardWrap` now
    flexes, so the desktop pick card fills its 300px band (was 223px).
  - The desktop shelf was five 88px columns at 960px and hid half the ten
    items with no cue; now four columns + 24px peek and a 320px right column
    floor (covers 120px at 960, 163px at 1440).
  - Long titles escaped the 2-line clamp because it sat on the `h2` wrapper,
    not the button that wraps the text; moved to `.continue-title-btn`.
  - `user-select: none` on `body` removed (reading copy is selectable again);
    only controls/chrome opt out.
  - All hover styling is inside `(hover: hover) and (pointer: fine)`;
    progress animates `transform`, not width; press scales are .96–.99 with
    `ease-out`; no colour transition uses a spring; reduced motion/motion
    setting collapse durations.
  - `html` scroll padding (56px top, `64px + safe` bottom; 72px / 24px on
    desktop) keeps every tab stop clear of the sticky bar and dock — verified
    across 26 keyboard stops.
  - Icon strokes at 2px for the 17px semibold toolbar icons; CTA side padding
    trimmed 2–3px on the icon side; genre chips moved from a width-animating
    thumb to an ink-filled state.
- **User direction kept for future passes.** Home never opens on a rotating
  promotional hero or poster banner — the first thing is the reader's current
  book with real progress (user: the old banner "looks ugly and not a premium
  mobile app at all"). There is one genre control, in Browse; do not add a
  second category rail at the top of Home (user: "the contents are repeat").
  Chrome stays SF on iOS-grouped neutrals; covers carry the colour and the
  accent is reserved for action and progress. No concept-card layer, no
  cobalt-poster experiment.
- **Cache.** Service worker `sdabnovel-v159` → `sdabnovel-v160`.

Exact coordinates, contrast ratios and the 36-check audit are in `quality-check.md`.

## Reading-now cover-lit hero (2026-12-16, seventh pass)

The user said the quiet white Reading-now card did not catch the eye ("i dont like the reading now section, it should be something that catch user's eyes"). This pass turns Reading now into the one lit stage on Home — still in the Apple Books / Readwise register, still one accent action — without bringing back the rotating ad banner or a loud poster.

- **The card is lit by its own book.** `.continue-card` keeps its personal source order (live player → newest saved progress → last opened → lead title) and gains two decorative layers behind the content: `.continue-bg` (the same cover, `filter: blur(26px) saturate(1.5) brightness(.9)`, `scale(1.16)`) and `.continue-shade` (an aura bloom from the book's own `--aura` at 55% from the top-left, a 90° scrim `.24 → .58 → .84` that keeps the copy side dark, and a bottom scrim `.48 → transparent 50%`). The card base is `#141113`, so a slow cover never flashes a light void. Both layers are `aria-hidden` and `pointer-events: none`.
- **Scale and hierarchy.** 390px: 366×223 at 12px margins (the hero may sit 8px wider than the 20px content gutter — content bleeds, controls stay inset), 18px padding, radius 28, cover 121×161 radius 12, title `clamp(22px, 6.4vw, 27px)`/1.1 at -.03em in white, author 14px, 5px progress bar with `#ff7a45` fill, 12.5px meta, 46px accent CTA. 320px: 296×205, cover 104×139, title 21px. 600–959px: 704×258 at 768, cover 150×200, title 28px, 2-line blurb joins. ≥960px: 740×340 at 1440 (padding 28, gap 28, radius 30, cover `clamp(160px, 13vw, 184px)`, title `clamp(30px, 2.6vw, 36px)`/1.06, blurb 15px/1.5, progress max 380, 48px CTA); the pick card beside it stretches to the same 340px band.
- **Contrast, measured against the worst case.** With a pure-white blurred image at brightness .9 under the scrim: title white **5.83:1**, author (`rgba(255,255,255,.86)`) **5.26:1**, meta (`.84`) **5.68:1**, blurb (`.86`) **6.03:1**; CTA white on accent 4.75:1 light / 4.54:1 dark; the progress fill `#ff7a45` clears 4:1 on the `rgba(255,255,255,.22)` track. Focus rings inside the hero switch to `#ffb38f` (≥3:1 on the dark art — the light-theme `--link` would fail there). The cover keeps its own 1px white inner outline; the generic dark outline no longer matches `.continue-art img`.
- **Skills checks kept.** One accent-filled action per view (Start / Continue); hover lift only under `(hover: hover) and (pointer: fine)`; press scale .96 on the CTA, .97 on the cover, .6 opacity on the title; reduced motion removes the transitions; reduced transparency is unaffected (a static image filter, not backdrop glass); forced colors keeps the 1px transparent border; the `continue-title-btn` 44px hit extension, `aria-valuenow` / `aria-label` live updates and `syncContinue` transform writes are unchanged; the decorative art never intercepts a tap.
- **Cache.** Service worker `sdabnovel-v160` → `sdabnovel-v161`.

## Type-floor craft pass (2026-12-18, eighth pass)

Headless QA at 390 and 320 in both themes found two live sub-12px metadata elements violating the "no meta below 12px" rule (line 1192). The dock label stays at its documented 10.5px iOS tab-bar size (line 33-35).

- `.acct-day em` (Library week strip day labels) raised 9.5px → 12px.
- `.acct-note` (Library reader-card footnote) raised 10.5px → 12px.
- No other live sub-11px text remains; dead CSS (`.shelf-badge`, `.chart-rest-main`, `.banner-kicker`, `.banner-card`, `.chart-poster-meta`) is untouched — removal is a separate cleanup pass.
- **Cache.** Service worker `sdabnovel-v161` → `sdabnovel-v162`.

Measurements in `quality-check.md`.

## UI/UX review pass (2026-12-19, v189 → v190)

A UI/UX Pro Max review of the v189 screens (Home, Library, Community, Profile, Shorts, detail, player, search, sheets; 320/390/768/1280, both themes) found five issues and fixed them without changing the design language.

- **Desktop Home grid hole.** Removing Today's pick left the ≥960px grid with an empty right column on rows 1–2 and "Popular this week" (`grid-column: 2`) stranded below Featured with the left column blank. The hero and chart now share row 2 (chart as the right rail, the role Today's pick used to play; the hero stretches to the row height, capped at 520px), and Latest updates (6 across), Featured (4 across ≥1200) and Browse run full width below. "Home" is pinned to row 1.
- **Community column alignment ≥760px.** `Reader notes` sat at the viewport gutter while the 640px feed was centred, and the feed cards were inset 20px against the Shorts banner. `#viewCommunity .sec` is now capped to 640px with the head and feed padding zeroed: banner, heading and cards share both edges at 768 and 1280.
- **Gradient CTAs failed contrast.** White on `#FF9F0A → #F0501C` measured 2.06–3.58:1 (Community Shorts banner, Profile Bookshelf pill) and the seal monogram on `#FFB020 → #E23E0C` 1.9–2.9:1. All accent gradients now use the committed accent family: banner `#c8451f → #bd3f15 → #a8350f` (white ≥4.85:1, subtitle at .95 alpha ≥4.54:1), Bookshelf pill `#c8451f → #b13a15` (4.85–6.03:1), seal `#e8630f → #c8451f → #a8350f` (white monogram 3.37–6.60:1, large text ≥3:1), goal bar and week bars match.
- **Type floor.** `.feat-kicker` was 11.5px → 12px. Only the documented 10.5px dock label remains below 12px.
- **Tap targets under 44px.** `--dock-h` 56 → 60 (items 42 → 46px; the dock top now also meets the 70px player-slot bottom exactly); hero title button gets padding-block 8px with −8px margins (the old `::after` hit extension was clipped by the button's own `overflow: hidden`) → 53px at 390, 46px at 320; `.me-edit` 42 → 44; `.prof-link` gains a 44px `::after` hit area; desktop `.desk-link` 38 → 44 and `.home-search` 40 → 44.
- **Cache.** Service worker `sdabnovel-v189` → `sdabnovel-v190`.

## Mobile polish: editorial reader notes and a richer Library (2026-12-19, v190 → v191)

The review pass was nearly invisible on a phone; this pass makes the two weakest mobile surfaces visibly better without changing the design language.

- **Reader notes become an editorial feed.** The stack of identical rounded cards is gone. Each note sits on the page ground under a hairline: byline inline (28px aura avatar, name · time), the quote as the loudest text in the row (18px medium, -.014em), then the book row (26×34 cover) with likes/notes right-aligned. Press feedback is an opacity dip; no card chrome.
- **Library header.** `#libSub` under the title states the shelf in numbers ("4 saved · 2 in progress"), tabular muted figures, hidden when both are zero. The Saved/History segment sits 12px below it.
- **Authors on grid cards.** `gridCard()` emits `.grid-author` under the title (CSS already existed); Library and Home's Browse wall read title → author at 12px.
- **Cache.** Service worker `sdabnovel-v190` → `sdabnovel-v191`.

## Home rebuild: reader's front door (2026-12-19, v191 → v192)

User verdict on the hero Home: "If I was the user, I will leave the app after seeing the homepage." A first screen that is one billboard for one book gives a new reader no door that matches their taste. Home was rebuilt as a feed-first front door; the hero billboard, its pager JS and its CSS are removed.

- **Above the fold:** `Home` title, a full-width search field (`#homeFind` → the existing search overlay), and a genre chip row (All books + the 8 featured tags → `setGenre` then scroll to Browse). Chips share the `aria-pressed` state with the Browse tabs.
- **Trending now (`#trendSec`):** horizontal rail of the top 4 ranked books. Each `trend-card` carries a mono-free eyebrow `#rank · genre`, title, author, `★ rating · chapters · listens`, a foot with `+ch · when` and an accent `Listen` pill that starts playback and opens the player. The whole card body opens details. The #1 cover colour sets `--home-aura` for the page wash.
- **Top today (`#topSec`)** follows as the ranked list with listens; then Latest updates, Featured, Recently opened / More like this when present, and Browse.
- **Desktop ≥960:** Trending now is a 2-column grid in column 1 with Top today as the right rail (same row); shelves stay full width. The in-view search and chips hide (the bar owns search, Browse owns genres).
- **Removed:** `#continueSec` hero, `renderContinue`/`syncContinue`/`heroSlide`/`wireHero`/`featuredPick`, `.feat-*`/`.hero-*`/`.continue-*` main CSS, the ≥959 hero overlap rules, the hidden `#exploreSec` markup.
- **Cache.** Service worker `sdabnovel-v191` → `sdabnovel-v192`.

## Trending now becomes a square-panel wall (2026-12-19, v192 → v193)

The horizontal Trending cards (cover thumbnail, four lines of text, orange pill) read as generic AI card UI. Replaced with a 2×2 wall of square art panels:

- `.trend-grid` (2 columns on phones) of square `.trend-tile`s. The cover fills the square (`object-fit: cover`, positioned 32% down), `.trend-shade` carries a top scrim (rank legibility) and a deep bottom scrim (title, stats), `#1` sat top-left, the title and `★ rating · ch · listens` ride the art bottom-left, and Listen is a 40px accent circle top-right (44px hit via `::after`).
- Desktop ≥960: row 2 is the full-width Trending wall (4 square panels across); row 3 pairs Latest updates (left, 4-up + peek) with Top today as the right rail.
- **Cache.** `sdabnovel-v192` → `sdabnovel-v193`.

## Trending now: one full-bleed novel panel (2026-12-19, v193 → v194)

The square grid was not what the user meant: "a novel panel full side to side in that section". Replaced the grid with a full-bleed scroll-snap deck.

- `.trend-deck` holds one `.trend-panel` per top-4 book. On phones each panel is 100vw square (1:1), edge to edge, the cover filling it; no card chrome.
- Overlay: `#1 · GENRE` kicker with an accent dash, title `clamp(28px, 8.4vw, 40px)`, author, `★ rating · chapters · listens`, and a white "Listen now" pill. The panel beneath opens details via a full-bleed `.trend-hit` button layer; scrims carry the kicker (top) and copy (bottom + left), plus an aura radial from the book.
- Dots (`#trendDots`) sync on scroll; `--home-aura` follows the active slide.
- ≥760: 640-wide 16:9 rounded panel (radius 26) with a peek of the next slide; ≥960: one full-content-width 2.4:1 panel capped at 460px.
- **Cache.** `sdabnovel-v193` → `sdabnovel-v194`.

## Home: search-first top, docked header search (2026-12-19, v194 → v195)

- Removed the large "Home" title and the genre chip row from Home; the page now opens directly on the search field (`#homeFind`) and Trending now.
- Mobile bar: Home shows no bar title and no search circle (`body.view-home .bar-title, #barSearch { display: none }`). Once scrolled (`html.is-scrolled`) the bar shows the search field (`body.view-home .home-search`), so the page search docks into the header while scrolling.
- Desktop: the h1 row is gone from the Home grid; Trending now is row 1 (24px top margin), Latest updates + Top today are row 2.
- Removed the dead `.home-chip*` CSS and `buildHomeChips()`.
- **Cache.** `sdabnovel-v194` → `sdabnovel-v195`.

## Original header restored: logo, long search, settings (2026-12-19, v195 → v196)

- Restored the `<svg class="brand">` mark in the app bar (taken from 3ac08d9) and made the phone/tablet bar the original header on every tab: brand mark, the long `#homeSearch` field ("Search titles, authors, genres"), and the `#settingsBtn` sliders glyph.
- The bar title and the circle `#barSearch` are hidden ≤959px; the old `#settingsBtn { display: none !important }` rule is removed.
- Dropped the in-page search (`#homeFind` / `.home-find-wrap`) and the v195 dock-on-scroll rule: the header now carries search at rest and on scroll.
- Desktop unchanged: the bar search field stays Home-only, other views keep the circle.
- **Cache.** `sdabnovel-v195` → `sdabnovel-v196`.

## Trending now comes alive (2026-12-19, v196 → v197)

Three calm motion layers on the full-bleed panel deck, all off under reduced motion:

- **Ken Burns drift.** The active slide's `.trend-bg` runs `trend-drift-a`/`-b` (14s, ease-in-out, alternate; scale 1.04 → 1.11 with a small opposite pan on even slides). Offscreen panels stay still. The old press-scale on the art is removed.
- **Auto-advance + timer dot.** `queueTrendAuto()` waits `TREND_DWELL` (5600ms) and calls `trendRail.scrollTo({ left: next * step, behavior: "smooth" })`, wrapping to the first slide. The active dot is a 24px track whose `::after` fills over 5600ms (`trend-dot-fill`). Any `pointerdown`/`touchstart`/`wheel` on the deck calls `stopTrendAuto()`: timer cleared, `is-manual` added, dot reads solid. Skips ticks while `document.hidden`, off Home, or reduced motion.
- **Per-slide copy stagger.** `.trend-panel.is-current` plays `trend-rise` (520ms, backwards fill) on kicker → title → byline → meta → CTA with 50ms delays; the class moves in the scroll handler so each swap re-choreographs.
- **Cache.** `sdabnovel-v196` → `sdabnovel-v197`.

## Trending feathers (2026-12-19, v197 → v198)

- Added `.trend-feathers`: six soft white feather plumes (inline SVG) drifting down across each panel with lateral sway and rotation (`trend-feather-fall`, 16–25s loops, negative delays so they are mid-flight at load, 13–27px, opacity .34–.52, two blurred for depth). Pointer-events none, layered above the scrim and below the copy.
- Hidden under reduced motion (`html.reduce-motion` and `prefers-reduced-motion`).
- **Cache.** `sdabnovel-v197` → `sdabnovel-v198`.

## Trending aura sampled from the square crop (2026-12-19, v198 → v199)

- The square panel crops the 3:4 poster (`object-fit: cover`, `object-position` 30%), so the stored book colour `b.c` no longer matched what is on screen. `coverAuraFromImage(img)` draws the visible square (source y 10%..85%) into a 20×20 canvas, averages pixels weighted by saturation and luminance, lifts chroma ×1.45, clamps the top channel into 96..190 and returns a hex.
- On image load each `.trend-panel` gets `--aura` = its sampled colour and `dataset.aura`; the scroll handler feeds `--home-aura` from it (falls back to `b.c` until the image resolves). Page wash, Top today's 12% tint and the panel's aura radial all follow the crop now.
- Measured samples: the-martial-unity `#8b7c63`, the-knights-mysterious-maid `#705940`, acres-of-diamonds `#a8bda6`, hidden-marriage `#b5abbe`.
- **Cache.** `sdabnovel-v198` → `sdabnovel-v199`.

## Wash crossfade on swipe (2026-12-19, v199 → v200)

- `@property --home-aura { syntax: "<color>"; inherits: true; initial-value: #c94817; }` registers the wash colour as a typed custom property; `body.view-home { transition: --home-aura 720ms var(--ease); }` interpolates it whenever the active panel changes, so the page wash, Top today's tint and the panel radial crossfade instead of snapping. Reduced motion collapses it via the global transition override.
- Probed: `transition-property: --home-aura`, `duration: 0.72s`, computed aura `rgb(139, 124, 99)` for slide 1.
- **Cache.** `sdabnovel-v199` → `sdabnovel-v200`.

## Trending panel melts into the page on both edges (2026-12-19, v200 → v201)

- `.trend-panel` is transparent and carries `--melt-top: 46px`, `--melt-bottom: 42px` and a shared `--melt-mask` (transparent → opaque at the top edge, opaque → transparent at the bottom edge). `.trend-bg`, `.trend-shade` and `.trend-feathers` all wear the mask, so the poster dissolves into the page ground: black on the dark ground, white/light on the light one, automatically matching the wash.
- The top dark scrim is gone (the art itself melts upward into the "Trending now" section); the bottom scrim was stretched up (`.97 / .86 @40% / .55 @62% / 0 @86%`) and `.trend-body` clears the melt (`padding-bottom: calc(var(--melt-bottom) + 10px)`), so the copy and the white Listen pill sit above the fade.
- **Cache.** `sdabnovel-v200` → `sdabnovel-v201`.

## Trending melt, corrected (2026-12-19, v201 → v202)

- The full-edge mask (v201) let bright art bleed through the bottom melt and read muddy in light mode; removed.
- The mask now covers only the top edge (`--melt-mask: transparent 0 → #000 var(--melt-top) → #000 100%`), so the top of the poster melts into the section ground while the bottom keeps the solid scrim fade from v200.
- Light theme gets its own melt: `.theme-light .trend-shade` paints a paper-white bottom fade (`color-mix(home-aura 10%, bg)` at the edge, `bg 88%` @34%, `bg 50%` @58%, transparent @84%) plus a 20% aura radial; the copy switches to ink: kicker and title `--ink`, byline and meta `--ink-2`, star `--link`, and an ink CTA pill with white text.
- **Cache.** `sdabnovel-v201` → `sdabnovel-v202`.

## Longer eased top melt (2026-12-19, v202 → v203)

- The 46px top fade read as a smudge band. `--melt-mask` now eases the top over ~38% of the panel height (`transparent 0% → .14 @10% → .45 @22% → .82 @31% → #000 @38%`), so the poster rises out of the section ground instead of ending at a seam. Bottom fade unchanged.
- **Cache.** `sdabnovel-v202` → `sdabnovel-v203`.

## Drop the "Trending now" heading (2026-12-19, v203 → v204)

- Removed the `#trendSec` `.sec-head` (h2 "Trending now"); the section is labelled with `aria-label="Trending novels"` only, so the poster opens right under the header and its top melt blends into the wash.
- **Cache.** `sdabnovel-v203` → `sdabnovel-v204`.

## Poster clear again, section to the top (2026-12-19, v204 → v205)

- The v203/v204 top melt (38% of the panel) plus the v201 bottom scrim (clear only at 86% from the bottom) buried the poster. `--melt-mask` now eases over the top 18% only (`transparent 0% → .16 @4% → .52 @9% → .86 @14% → #000 @18%`).
- Bottom scrim pulled back to the copy zone: dark `linear-gradient(0deg, .96 @0% → .88 @24% → .66 @42% → .30 @54% → 0 @64%)` with a lighter left gradient (`.36 → .08 @42% → 0 @60%`); light theme paper fade mirrors it (`bg 94% @24% → 78% @42% → 46% @54% → transparent @64%`). Ink/white copy stays legible on all four slides.
- `#viewHome #trendSec{ margin-block-start: 0 }` (also in the ≥960 grid): the section starts directly under the header instead of 26px/24px down, so the poster opens higher on screen.
- **Cache.** `sdabnovel-v204` → `sdabnovel-v205`.

## Trending panel as a 3:4 portrait poster (2026-12-19, v205 → v206)

- Phone `.trend-panel` changed from `aspect-ratio: 1 / 1` to `3 / 4`, the exact cover art ratio: the full poster shows without cropping and extends down the screen. Tablet (16:9) and desktop (2.4:1) unchanged.
- `--melt-mask` moved from percentage stops to fixed pixels (`transparent 0 → .16 @16px → .52 @34px → .86 @54px → #000 @68px`) so the melt stays a slim edge on the taller panel and the cover's own title stays visible.
- **Cache.** `sdabnovel-v205` → `sdabnovel-v206`.

## Copy sweep + flat hairline controls (2026-12-20, v206 → v207)

- Copy: rewrote the generic marketing voice across `<title>`/meta/manifest ("Read, listen, grow" / "Discover novels, timeless classics…" → "A reading app demo: 39 novels and classics, a personal shelf, listening history and sample narration"). Community Shorts entry: "Swipe the lines readers love" → "One line from every book". Collection cards lose the slogan titles ("The classics, without the homework", "Motivation, without the fluff") for concrete ones ("Classics for a weekend", "Business in six hours", "Four short books on starting") and blurbs that name the actual books. Library empty states stop saying "press the seal"; profile goal hint and install sheet shortened; `demo.html` legacy labels aligned (Home, Latest updates, View all, Nothing saved yet, Browse books).
- Shorts + Community quotes: the 20 public-domain titles now carry authentic lines (Austen, Marcus Aurelius, Gibran, Melville, Emerson, Epictetus, Franklin, Conwell, Wilde, Brontë, Alcott, Shelley, Fitzgerald, Allen, Shinn, Barnum, Sun Tzu, Wattles); the web novels use plain story hooks instead of invented aphorisms. Synopses edited to the same plain voice.
- Controls: one flat hairline button system (`--r-btn: 12px`). Label buttons are 12px rounded rects — primary = solid `--accent` with white text, no gradient, gloss or glow (`.btn-demo`, `.btn`, `.me-pill--fill`); secondary = `--surface` + 1px hairline (`.me-pill--ink`, `.more-btn`, `.prof-empty`); the on-art `.trend-cta` is paper in dark / ink in light. Sheet actions `.seal`, `.sheet-copy`, `.sheet-close` share one neutral hairline disc with the seal filling accent only when saved; `.sheet-copy` joins the 50px row. Icon-only controls stay circular. `.chip` and `.genre-tab` become 10px rounded tags. Player: flat accent play discs (`.np-main`, `.player-btn`), `.np-pill` keys are 12px rounded glass. Community Shorts banner becomes a flat surface feature row with a 12px accent play tile; `.me-badge` is a tinted stamped tag, not an outlined capsule. Press = 1px settle + dim; hovers only under `(hover: hover) and (pointer: fine)`.
- Checked 390 dark/light, 320, 1280; audits clean (only the documented 10.5px dock labels; `.prof-link` keeps its 44px `::after` hit area).
- **Cache.** `sdabnovel-v206` → `sdabnovel-v207`.

## Quiet labels: no dashes, no tracked caps (2026-12-20, v207 → v208)

- Trending kicker drops the accent dash and the uppercase tracking: `#1 · MARTIAL ARTS` → `#1 in Martial Arts` (13px/600 sentence case, white 86% in dark, ink in light).
- Tracked uppercase micro-labels become sentence case: search "Browse genres" / "Categories" / "Authors", player text page "Chapter 1 · Wang Lin Leaves the Village" and "Sample narration", Shorts counter tracking removed. Shorts card kicker drops its leading "01" (the top bar already carries `01 / 39`).
- Community counts read as plain words: `711 likes  56 replies` (no ♥ glyph, no accented number).
- Listens are rounded to whole-K (`388K` instead of `387.9K`) in the app and `demo.html` — no fake decimal precision.
- Profile: "Daily goal" (drops "· change"), the "Tap to change the target." subtitle is removed, footer reads "Profile saved on this device"; the settings sheet drops its empty "SdabNovel" subtitle.
- **Cache.** `sdabnovel-v207` → `sdabnovel-v208`.

## Symbol and metadata sweep (2026-12-20, v208 → v209)

- Removed the remaining decorative glyphs: the `★` rating star in Trending (now "9.2 rating, 8 chapters, 388K listens"), the flame beside the streak label, the text `×` bookmark-delete glyph (now an SVG cross like the sheet close), and the sparkle Fantasy genre icon (now a crown).
- Metadata chains move from middle dots and shorthand to plain words and commas: Latest updates cards read "5 new chapters" in muted text (no `+n ch · when`), feature foot "4 books, 24h 15m", collection kicker muted "4 books, 6h 00m", collection rows "Author, Genre, 45m", genres sheet "33 genres, 39 books", chapters sheet "Renegade Immortal, 8 chapters", mini player "Chapter 1, 5h 02m left", resume line "Resume at Chapter 1, 0:00", sheet tags "Sci-fi, Dark", search rows "Author, Genre, Genre", Shorts book row "Author, Genre", Community byline "Aiko, 12m ago" (negative margin pulls the comma tight in flex rows), profile handle "No. 5443, 30 min to Level 6", player "Er Gen, Chapter 1 of 8".
- Shorts counter reads "1 of 39" (no zero-pad, no slash).
- Em dashes removed from the last descriptions and the offline toast ("You're offline. The app still works.").
- `demo.html` aligned: "Sample chapters", "18:04", commas instead of middle dots, SVG close cross.
- **Cache.** `sdabnovel-v208` → `sdabnovel-v209`.

## App-mode polish (2026-12-20, v209 → v210)

- Tabs are history entries: `syncViewUrl` pushes `{sdabView}` and `?view=<tab>` on every view change (Home clears the param), `popstate` restores the view it lands on (`setView(name, { fromHistory: true })`), and boot accepts any view from `?view=` before replacing the entry state; the `?book=` cleanup keeps `history.state`.
- Shorts is an origin-aware branch: `shortsOrigin` remembers the tab it was opened from; its back button (now "Back") and right-swipe call `leaveShorts()` → `history.back()` when pushed from a tab, otherwise Home via replace. A dock tap while in Shorts returns to the origin tab or replaces the Shorts entry, never stacking Shorts under a tab.
- Scroll position is remembered for all four tabs (`viewScroll` covers community and profile too), so back between tabs lands where each was left.
- Standalone launch: `html.is-standalone` from `display-mode: standalone` / `navigator.standalone` (and `appinstalled`) hides the Settings App / Install app rows via class and `@media (display-mode: standalone)`. `apple-mobile-web-app-status-bar-style` switches between `black-translucent` and `default` with the theme (head script + `setTheme`).
- Manifest: `shortcuts` (Shorts, Library, Community → `./?view=…`) and two `screenshots` (780×1688, Home and Community notes, in `assets/screenshots/`).
- Inputs and touch: `.set-input` 16px so iOS never zooms the Settings sheet on focus; `enterkeyhint="done"` on Display name; `format-detection: telephone=no`; `navigator.storage.persist()` requested at SW registration so an installed app keeps its shelf under storage pressure.
- Checked: `?view=library` and `?view=community` boot, standalone Settings hides App, Shorts back returns to Home, dock navigation and boot audits clean (`errs=[]`, 390), manifest parses and both screenshots serve 200.
- **Cache.** `sdabnovel-v209` → `sdabnovel-v210`.

## Taller mobile poster, clearer art (2026-12-20, v210 → v211)

- Phone `.trend-panel` aspect 3/4 → 2/3: at 390 the poster runs 520 → 585px, ending near the fold with the dots and Top today still in view; tablet (16:9) and desktop (2.4:1) unchanged. `object-fit: cover` crops ~6% from each side of the 3:4 cover.
- Scrims lightened and reshaped into a bottom-left pool instead of a full-width fade: dark `.trend-shade` = short bottom blend (`linear-gradient(0deg, .72 @0%, .34 @9%, 0 @22%)`) + `radial-gradient(165% 92% at 0% 100%, .95 @0%, .91 @34%, .76 @58%, .38 @76%, .12 @88%, 0 @98%)` + aura 30%. The top half of the poster is unscrimmed; the left-bottom copy zone stays ≥ .8 darkening for 4.5:1 even on cream covers.
- Light theme mirrors the pool with paper: `radial-gradient(165% 92% at 0% 100%, bg @0%, 96% @34%, 84% @58%, 46% @76%, 16% @88%, 0 @98%)` plus a 22% bottom blend, so the top and right of the cover stay clear.
- Manifest `screenshots/home.png` refreshed (780×1688) with the taller panel.
- Checked 390 dark/light on the darkest and brightest covers and 320 (no overflow, audits clean).
- **Cache.** `sdabnovel-v210` → `sdabnovel-v211`.

## Dots belong to the poster (2026-12-20, v211 → v212)

- `.trend-dots` is absolutely positioned on the bottom edge of `#trendSec` (`inset: auto 0 16px; padding: 0; z-index: 4; pointer-events: none`) instead of sitting in flow beneath the deck: the pagination rides the poster's bottom on phone, tablet and desktop, and the gap to "Top today" returns to the regular 26px section rhythm.
- Manifest `screenshots/home.png` refreshed.
- Checked 390 dark/light, 320 light, 768 light, 1280 dark; audits clean.
- **Cache.** `sdabnovel-v211` → `sdabnovel-v212`.

## Close the poster's bottom gap (2026-12-20, v212 → v213)

- `--melt-bottom` 42 → 24px (`.trend-body` bottom padding 52 → 34px), dots move to 12px from the poster edge, and `#viewHome #topSec` margin-top drops 26 → 18px below 960px: the space from the Listen now button to Top today shrinks from ~78px to ~46px (478px: CTA bottom 701, dots 717–723, poster edge 735, heading 753).
- Manifest `screenshots/home.png` refreshed.
- Checked 458, 390 and 320 in both themes; audits clean.
- **Cache.** `sdabnovel-v212` → `sdabnovel-v213`.

## Pagination on the control row (2026-12-20, v213 → v214)

- After v213 the centered dots hugged the CTA and the poster edge and read as stranded in the gap, especially in light mode where the poster edge dissolves into paper. `.trend-dots` now sits on the Listen now baseline at the right edge of the poster (`inset: auto 20px 54px auto` phone, `44px` bottom at ≥760, right edge aligned with the copy inset; tablet uses a 704 centred track with 80px end padding to hit the panel's right edge past the 24px peek). The poster closes with one clean control row: CTA left, pagination right, 34px of scrim beneath.
- Verified visually at 458 (preview), 390, 320, 768 and 1280 in both themes; audits clean. Manifest `screenshots/home.png` refreshed.
- **Cache.** `sdabnovel-v213` → `sdabnovel-v214`.

## Subtract dead weight from Home (2026-12-20, v214 → v215)

- Removed the superseded Home modules end to end. JS: the explore seg/panel/`exploreBook`/`doneCard`/`renderExplore`/`exploreData` code, the today's-pick block and `pickWrap`, the unused `done` stat. Markup hooks: none shipped; only `pickSec`/`exploreSec`/`bannerSec`/`catSec`/`gemsSec`/`doneSec`/`continueSec` ids and their classes remained in CSS/JS.
- CSS: a one-off selector pruner (`live/prune-css-v215.js`) dropped 217 rules and trimmed grouped lists for classes/ids no source references (banner, catalogue rail, pick, chart-poster, shelf, gems, done, explore, continue, hero/home-title, plus stale `star`, `grid-meta`, `short-idx`, `rhythm-sub`, `d-line`/`d-fill`/`i-stroke`). `styles.css` 6,487 → 5,480 lines (191 → 163 KB); `app.js` −92 lines.
- Verification: audits clean at 390 (Home, Community, Library, drawer, player), 320 and 458 captures unchanged, braces balanced. `sdabnovel-verify` skill refreshed: `qa-harness.html` gains `view=` and `still=1` (settles transitions, adds `boot-in`), checklist matches the current Home layout/params/quirks.
- **Cache.** `sdabnovel-v214` → `sdabnovel-v215`.

## Retire demo.html (2026-12-20, v215 → v216)

- `demo.html` was a standalone 596-line legacy prototype with its own inline CSS, JS, book data and copy, unlinked from the app, so app copy sweeps never reached most of it and it kept showing old strings.
- Replaced with a 16-line redirect stub (`meta refresh` + `location.replace("./" + search + hash)` + `noindex`): `/demo.html` and `/demo.html?theme=dark` land on the app Home.
- Checked in headless Edge (`/demo.html?theme=dark` renders Home in dark) and via curl on the preview server (200, stub served).
- **Cache.** `sdabnovel-v215` → `sdabnovel-v216`.

## Loading and heading pass (2026-12-20, v216 → v217)

- Preload the first Home hero cover in `<head>` (`assets/covers/the-martial-unity.webp`, `fetchpriority="high"`) so the download starts with CSS/app.js instead of after `renderTrend()` runs. Update the href if the #1 trend book changes.
- Trend deck art: only slide 1 loads `eager` + `fetchpriority="high"`; slides 2–4 are `loading="lazy"`, so three covers no longer compete with the hero at first paint.
- Trend panel titles are `<h2 class="trend-ptitle">` instead of `h3`: the first heading on Home is now an h2 like every section head, with no visual change.
- `#searchInput` has an explicit `aria-label` instead of relying on the placeholder fallback.
- Checked 390 (audit clean), slide 2 lazy-loads on swipe, 1280 desktop unchanged.
- **Cache.** `sdabnovel-v216` → `sdabnovel-v217`.

## Drop dead fonts, add a smoke gate (2026-12-20, v217 → v218)

- `assets/fonts/` (5 woff2 files, ~395 KB) was shipped but nothing loaded it after `demo.html` retired; the profile tokens named "Schibsted Grotesk" / "JetBrains Mono" without an `@font-face`, so they only ever fell back to the system stack. Removed the folder and aliased `--f-display` / `--f-ui` to `var(--font)` and `--f-mono` to the platform mono stack. Untracked font files parked in `live/retired-fonts/`; the two tracked ones are deleted from git.
- Added `scripts/smoke.js` to the verify skill: copies the harness, runs 14 settled audit captures (Home 390 dark/light, 320, 458, 1280; Community, Library, Profile, Shorts, drawer, player, search, settings, genres), removes `_qa.html`, exits non-zero on console errors, overflow, sub-12px text, sub-44px tap or contrast hits. Run: `node .qoder/skills/sdabnovel-verify/scripts/smoke.js`.
- The audit now prints inputs by `#id`; the smoke allow-list encodes the documented hit-area exceptions (`.prof-link` → `#profShelfAll`, `.np-dot`, `.save-btn`, `.chip`, `#searchInput`, `#setName`).
- Smoke result: 14/14 pass. **Cache.** `sdabnovel-v217` → `sdabnovel-v218`.

## Keyboard and AT pass for the player (2026-12-20, v218 → v219)

- Now Playing focus: `openNp()` records the opener (`np.__opener`) and moves focus to `.np-inner`; the existing close handler now actually restores focus to the opener (guarded by `getClientRects()` so a dismissed mini bar cannot steal focus to a hidden control).
- Parked bar: `enterBar()` marks `.np-inner` inert and moves focus to the active dock item if it sat inside the player; `expandFromBar()` clears inert and refocuses `.np-inner`.
- Tab is trapped inside the expanded player (`keydown` wrap on first/last focusable, Shift+Tab from the inner goes to last); Escape already minimizes/expands.
- Announcements and value text: `jumpChapter` announces "Chapter N of M: title"; the speed pill announces "Speed 1.25×"; `#npRange` gets `aria-valuetext` ("53:00 of 8:08:23") on every paint.
- Verified with a headless probe against the preview: opener focused, focus enters player, chapter/speed announcements land in `#status`, Tab and Shift+Tab wrap, parked state is inert with dock focus, expand restores inner focus, dismiss returns focus to the trend CTA. Smoke gate 14/14.
- **Cache.** `sdabnovel-v218` → `sdabnovel-v219`.

## Sample reader: a real reading surface (2026-12-20, v219 → v220)

- New full-screen reader (`dialog.reader`, opened from the details sheet's "Read sample" secondary button beside the resume line): serif book typography (ui-serif / New York / Iowan / Georgia), a slim bar with close + book title + `Aa`, chapter kicker and chapter title, the title's sample line as a drop-capped opening paragraph, hairline "End of sample" mark, and a footer with "Chapter N of M" plus a Listen button that starts playback and opens the player.
- `Aa` toggles a flat settings panel: text size (Small / Medium / Large → `--r-size` 17/20/23px) and theme (Paper `#f7f2e8`, Sepia `#eee1c9`, Night `#0b0b0d`), persisted in `sdabnovel-reader`; the default theme follows the app theme until a choice is saved. Controls follow the reader palette.
- Uses `openSheet(reader)`, so Escape / Android back close it and focus returns natively; the scroll container takes focus on open.
- Checked: night, paper, sepia and large captures at 390, details-sheet entry, audits clean in every reader state; smoke gate extended to 16 checks (reader, reader-panel) and passes 16/16.
- **Cache.** `sdabnovel-v219` → `sdabnovel-v220`.

## Streaming-grade controls (2026-12-20, v220 → v221)

- Accent-filled rounded rects on every CTA plus hairline-outline secondaries still read as template buttons. Rebuilt the control language around Netflix/iOS patterns.
- Primaries are white-on-dark / ink-on-light: `--cta-bg` / `--cta-ink` tokens (`#ffffff` / `#0b0b0d` in dark, `#0e0e10` / `#fff` in light), weight 700, tracking -.015em. Applied to `.btn-demo`, `.btn`, `.me-pill--fill`, `.trend-cta` (48px / 16px / 700), `.player-btn`, `.comm-shorts-badge`, `.reader-listen`; `.np-main` follows the player palette (`--np-ink` disc, `--np-plate-1` glyph — white disc on dark player, ink disc on the light one).
- Secondaries are borderless translucent fills (`--fill-1`; press/hover `--fill-2`) with ink glyphs: `.me-pill--ink`, `.me-pill--circle`, `.sheet-read`, `.more-btn`, `.prof-empty`, `.sheet-close`, `.sheet-copy`, `.seal` (accent only when saved), `.chip`, `#viewHome .genre-tab`, `.np-pill`, `.comm-shorts`, `.reader-btn`, `.reader-opts button`.
- Accent is reserved for state and marks: saved seal, saved Shorts action, active genre tab, rank numbers, links, progress, aura.
- Fixes from the audit: `.me-pill--fill` lost to the base `.me-pill` (same specificity, later) and is re-declared after it; `.comm-shorts-copy span` uses `--ink-2` on the gray block (muted fell to ~3.6:1); the QA harness contrast audit now blends translucent fills over white in light theme instead of black (which produced 1.04 false positives), with a checklist note.
- Verified visually at 390 dark/light (Home, details, Profile, Community, Library, Player, Reader, Shorts, Search) and through the 16-check smoke gate with audits clean. Manifest `screenshots/home.png` refreshed.
- **Cache.** `sdabnovel-v220` → `sdabnovel-v221`.

## Player inert fix + liquid glass controls (2026-12-20, v221 → v222)

- Player fix: pulling the parked mini bar up (`barMorphStart`) removed `.is-bar` without clearing `npInner.inert`, so the reopened player was unclickable; `barMorphStart` and the `np.close` handler now clear inert (probe: parked inert true, morph started, inert false after drag-up).
- Controls became translucent glass first: frosted primaries and clear secondaries with blur + saturation.

## Gold palette, centered hero poster, tight rails (2026-12-20, v222 → v224)

- Palette moved from vermilion to the reference's black + gold: dark `--accent #f5c84b`, light `--accent #e0aa26`, ink text on gold `--accent-ink #17130a`; links dark `#f5c84b` / light `#8a5a05`; profile hero, seal gradient, goal/week bars, rank numbers, active dot and reader aura remapped to the gold family.
- Primaries are flat solid gold capsules (no gloss, no glow): `.btn-demo`, `.btn`, `.me-pill--fill` (re-declared after the base `.me-pill` glass rule so it wins), `.trend-cta` (52px / 700), `.reader-listen`; play discs (`np-main`, `player-btn`) and `.comm-shorts-badge` are flat gold too. Saved seal / saved Shorts action use gold fill with ink glyphs; the profile monogram is ink on the gold seal ring.
- Secondaries are restrained frosted glass: `--gl-fill` with `blur(20px) saturate(2.1)` and stacked directional rims (lit top-left, shaded bottom-right, 1px ring, low shadow) instead of a broad top sheen; label secondaries are capsules, icon controls stay discs; chips stay 10px tags; `np-pill` / reader controls follow their palettes.
- Home hero: copy centered on the art (title, byline, one 12.5px meta line) with the gold pill and the dots centered under it (bottom 12px); the kicker is removed; the scrim pool is centered at the bottom of the poster in both themes.
- Poster rhythm: Latest updates is a 3-up rail (`calc((100vw - 40px - 20px)/3)`, 10px gaps) and the Browse grid uses 10px column gaps (18px rows), matching the reference's even poster spacing.
- Smoke allow-list documents the `.acct-mono` gradient false positive; smoke passes 16/16; manifest screenshots refreshed.
- **Cache.** `sdabnovel-v221` → `sdabnovel-v224`.

## Cinematic Stage home + Chinese-app immersion pass (2026-12-22, v229 → v230 → v232)

- Arena branch `arena/home-cinematic` (v230): Home as a dark-first stage — full-bleed 4:5 poster on phones melting into the ground, a framed cover card over a bloom of its own art from 760px, a lockup (kicker, bold title, author, meta, gold pill) riding the scrim, peeking shelves, a rank wall, art cards and a chip wall; page ground carries an aura bloom from the hero.
- v232 (branch `polish/home-cn`), from user reference of a Chinese audiobook app: the page ground takes a deep wash of the cover's sampled aura (dark: 56% aura mix at the top fading through 34% / 14% / 4% to pure black by 1500px; light: 26%→12% into warm paper 1000px); the phone panel is transparent (3:4) so the art and its bottom scrim melt into that wash instead of ending on a hard poster, with the top fade mixed from the same aura.
- Danmaku was tried in v232 (four translucent chapter pills per slide from `metaFor(slug).chapters` floating over the art) and removed on user request the same day — hero keeps the aura wash, chips, quote and glass play-disc capsule.
- Lockup additions: `.trend-chips` glass capsules for rating / chapters / runtime (non-breaking) / listens (white 14% glass dark, 78% white ink light); `.trend-quote` shows the book's real `quoteFor(slug)` line; `.trend-cta` becomes a frosted capsule with a white circular play disc (dark/glass and light/white variants).
- Now Playing polish (v233): `.np-plate` takes a cover-aura wash across the whole sheet (dark radial 62%→44%→26%→12%→4% into #060608, light 38%→20%→9% into warm white); `.np-art` 22px radius and deeper grounded shadow; title 25px/800 `-.034em`; author + chapter become two frosted chips (`#npAuthor`, `#npChapter`); scrubber is now ink/slim (4px track, 16px knob, ink fill); `.np-main` is an 84px frosted glass disc with a 30px glyph (white glass + ink glyph in light); skips 54px; timer/1×/Chapters pills unchanged.
- Below-the-fold controls join the glass system (v234): `Show all 10` becomes a frosted capsule (white glass in light), genre chips become glass capsules (999px) with a solid ink active pill (white pill in dark, ink pill in light), `All genres` becomes a 44px capsule, and rank thumbnails round to 10px.
- Minimalist pass below the hero (v235, user: "its not minimalist"): the boxes go away. Genre tabs become quiet text labels on a nowrap scroller (active = ink text + 2px gold underline; 44px tall, padded hit width, fade mask on phones, wrapping from 960px). `All genres` and `Show all 10` are plain muted text controls (44/46px tap area, no fill, ring or blur). Featured cards flatten to transparent hairline outlines (`inset 0 0 0 1px var(--line-soft)`, radius 20) with one framed cover on the right (40% art column, cover inset 18px) and the coloured `.feature-art::before` wash removed. The Trending-now hero, Latest updates shelf, rank list and player are unchanged from v232–v233.
- Browse covers a touch larger on phones (v236): under 760px the grid keeps its 3 columns with 10px side padding and `16px 6px` gaps (390px: each cover 110px → 120px, ~9% wider); tablet 5-up and desktop 6-up unchanged.
- Lighter header controls (v237, user: smaller search + rounded-rectangle settings): the search field is a 36px visual bar (`::before` inset 4px, radius 11px, surface + hairline ring) inside its 44px hit box, no longer fills the row (phone `min(64vw, 248px)` after the brand with `margin-inline-end: auto`, desktop 288px), 13.5px text and 16px glyph. In the app bar, `.glyph-btn` (settings, bar search) becomes a 36px rounded square — `::before` inset 4px, radius 12px, surface + hairline — inside its 44px hit box, 19px glyph; other glyph buttons elsewhere are untouched. Hit boxes stay 44px so no audit tap exceptions are needed.
- Search centred on phone headers (v238, user: "position is a bit left, make it more centre"): at ≤959px `.bar-row` is relative with `space-between`, and `.home-search` is pinned `inset-inline-start: 50%` + `translate: -50% 0`, `inline-size: min(62vw, 240px)`, `margin-inline: 0`; settings returns to the right edge. Applies to every tab; the ≥960 desktop header is unchanged.
- Search stretched across the phone header (v239, user: "longer to left and right"): the centred field widens to `calc(100% - 112px)` — from just after the brand to just before the settings button, same 6px gaps at every width (390: 278px, 320: 208px, 768: 656px).
- Sections removed + sticky genre tabs (v240, user annotations: remove Latest updates and Featured; keep the genre tabs stuck under the header like the webnovel app): `<section id="freshSec">` and `<section id="featuredSec">` deleted from `index.html` — Home is now hero → Top today → Browse (+ seeded Recently opened / More like this). `buildShelves()` returns early when `#freshRail` is absent, `enableDragScroll(freshRail)` is guarded, `buildFeatured()` was already guarded; the collection sheet and legacy Fresh/Featured CSS stay in place harmlessly. At ≤959px `#genreTabs` is `position: sticky; inset-block-start: calc(var(--safe-top) + 48px)`, z-index 20, on a glass strip (`var(--bg)` 88% + blur 18px + bottom hairline, fade mask off) so it pins through the whole cover grid and leaves with the panel. At ≥960 `#topSec` spans `1 / -1` so Top today runs the full row.
- Recently opened, More like, and All genres removed (v241, user annotations): `<section id="recentSec">`, `<section id="moreSec">` and the Browse `All genres` button (`#genresOpen`) deleted from `index.html`. `renderHomeRows()` returns early without `#recentSec`/`#moreSec`, the `genresOpen` click listener is guarded; Home is now hero → Top today → Browse only.
- Audiobook player redesigned to the minimal reference (v242, user: "redesign the audiobook player to be like this, i love minimalism"): `.np-pages` goes full-bleed (`inline-size: 100vw; margin-inline: calc(50% - 50vw)`) with the cover as edge-to-edge art melting into a deep cover-aura wash (`--np-plate` radial 68%→54%→38%→22%→8% aura into #060608; light keeps the tinted-white wash); `.np-art` fills the pager with a bottom mask; the pager dots moved into the top bar as `Cover` / `Text` tabs (`#npDots` inside `.np-top`, active tab ink + gold dot, 44px targets); new `.np-quote` line under the author/chapter chips shows the book's `quoteFor(slug)` (hidden via `:has()` on the Text page); `.np-actions` (Timer · Speed · Chapters) became a plain transparent icon row above the scrubber; the range now sits in `.np-seek` flanked by new `#npBack15`/`#npFwd15` 44px 15-second skip buttons (`skip(∓15)`), times inset under the slider; title 27px/800; big frosted play disc and 54px chapter skips kept.
- Player fixes after review (v243, user: "look not right, pls analyse and fix, also the play button is too big"): `.np-pages` pulled up under the top bar (`margin-block-start: calc(-54px - var(--safe-top))`, taller `clamp(320px, 52vh, 500px)`) so the cover bleeds from the top edge; `#pagePoster::before` adds a 132px top scrim (dark `rgba(5,6,8,.62)`→clear, light white scrim) to keep the Cover/Text tabs legible over bright art; the art mask lengthened/softened (`#000 44% → .78 64% → .34 82% → clear 100%`); `.np-plate` wash becomes one continuous gradient (aura 50% → 38% → 27% → 14% into #050608; light 32% → 16% into #fbfaf8/#f7f5f2); play disc 84 → 64px (glyph 24px), chapter skips 54 → 48px (25px glyph), controls gap 30.
- Book details sheet modernised (v244, user: "polish the book details page to look more modern and match our app styles, also i want the option to be listen and read (instead of read sample) near to each other, so move the save and share buttons"): `renderSheet` sets `--aura` on `#drawerInner`; `#drawer .sheet-inner` takes the cover-aura wash (dark 40%→27%→13% aura into #07080a; light 32%→14% into #fffdf8→#f7f5f2), 26px top radius; grab handle no longer sticky; **Save + Share + Close moved into a `.sheet-tools` glass toolbar at top-right** (44px frosted circles; saved seal stays accent-filled); hero widened to 132px cover at 18px radius + 18px gap; tags become glass chips; stats become glass chips (`9.6 Rating` / `39K Listens` / `8 Chapters`, vertical rules removed); **Listen (gold) and Read (glass, book glyph, label "Read", aria-label "Read sample") sit side by side as equal half-width capsules** in `.sheet-actions`, with the resume note as a small muted line beneath; blurb 15px/1.55.
- Sheet toolbar balance + per-book comments (v245, user: "the share and save buttons place so weird. also i wanna add comments under the page too, so people can comment on that novel"): `.sheet-tools` now spans the sheet width — Close (chevron-down) left, Save + Share right (`.seal{ margin-inline-start: auto }`), aligned with the grab handle (`block-size: 56px`, tools `top: 6px`); meta top padding reset. New `book-comments` section under the blurb: seeded deterministic comments (2 per book from `COMMENT_SEEDS` + `COMMUNITY_READERS`, distinct names, relative time via `agoFrom`), a frosted composer (`#bookCommentInput`, 16px text, 44px gold `#bookCommentSend`), and localStorage persistence under `sdabnovel-comments` `{slug: [{n, t, at}]}`; comments render via DOM `textContent` (no HTML injection) and show the author from `readName()`; count chip `#bookCommentCount`; posting announces "Comment posted".
- Details cleanup + chapter picker (v246, user: "remove the sample chapters, and create another page for chapters. like, if we click listen, we have to choose chapter. also i think the designs in details page isnt modern yet, especially the comments, down arrow, and save and share"): "Sample chapters" list deleted from `renderSheet`. `#drawerPlay` (Listen) now calls `openChapterPicker(b)`: the `#toc` chapters sheet enters `is-picker` mode (`tocPickerSlug`, aura set on `toc`, Bookmark button + Bookmarks hidden, rows from `buildTocRows(slug, true)`). Picking a row runs `startDemo(slug, no, true)`, closes toc + drawer and calls `openNpFromMini()`; `paintPlayer()` skips its player-TOC paint while `tocPickerSlug` is set; the player's Chapters button clears picker state; `toc close` resets it. Details header drops the glass circles: bare chevron-down left, bare Bookmark/Share icons right (saved icon filled `var(--link)`), grab-bar visual hidden (10px drag strip kept; `.sheet-tools` top 10, hero 44px top padding). Comments become soft cards (`bc-item` 16px radius, ink 6% fill + hairline, 28px avatar, time right-aligned). The Chapters sheet takes the aura wash (`#toc .toc-inner`, light variant) and a transparent grab strip.
- Debug pass (v247, 2026-12-22): end-to-end probes (`arena/probes.js`, dark + light, state assertions routed through the QA error channel) found two defects. (1) Chapters picker mode leaked: choosing a chapter nulled `tocPickerSlug` before the dialog's async `close` event, so `toc.is-picker` stayed on the dialog; `closeSheet()` and `hardCloseDialog()` now reset `tocPickerSlug` and remove `is-picker` synchronously (the `close` listener also clears unconditionally as backstop). (2) Player on ≥760px: the phone full-bleed pager (`inline-size: 100vw`) was clipped by the 472px player card into a zoomed art crop; `.np-pages` now fills the card at ≥760 (`inline-size: 100%; margin-inline: 0; block-size: clamp(260px, 42vh, 360px)`). Re-run: probes 12/12 OK (Listen → picker → chapter 3 → player open, drawer/toc closed, has-modal; Read opens and returns to drawer; comment posts and persists; search finds results; settings opens; tab switches library/community/profile/shorts/home), smoke gate 16/16, desktop player 1280 + tablet 768 audited clean and verified by eye.
- Verified: 320 / 390 / 768 / 1280 both themes, top and scrolled, audits clean (dock labels only; Profile/Library unchanged); sticky tabs confirmed at 390 scroll 1600 and 2600; player audited dark/light 390 + 320 and Text page (660–780×1560 shots), `.np-dot` taps no longer surface in the capture; details sheet audited dark/light 390 + 320, comments scrolled, posted comment, Listen → Chapters picker (dark/light) and chapter 3 starting at 2:00:33 ("Chapter 3 of 8") in the player. Headless caps: lazy-cover blanks in some scrolled shots are capture artifacts.
- **Cache.** `sdabnovel-v230` → `sdabnovel-v232` → `sdabnovel-v233` → `sdabnovel-v234` → `sdabnovel-v235` → `sdabnovel-v236` → `sdabnovel-v237` → `sdabnovel-v238` → `sdabnovel-v239` → `sdabnovel-v240` → `sdabnovel-v241` → `sdabnovel-v242` → `sdabnovel-v243` → `sdabnovel-v244` → `sdabnovel-v245` → `sdabnovel-v246` → `sdabnovel-v247` → `sdabnovel-v248`.

## Modern profile + real edit-profile system (v248, 2026-12-22)

- User: "polish the profile page to be modern and functional works, like change cover and change profile, real system professionally".
- Data: localStorage `sdabnovel-cover` (`art:<slug>` preset or uploaded `data:image/jpeg` URL), `sdabnovel-avatar` (256px square JPEG data URL), `sdabnovel-bio` (80 chars); name stays in `sdabnovel-name`. `readProfile()` reads them; `paintLibUser()` now keys on cover/bio/avatar too and applies hero `--cover` + `.has-cover`, seal photo (`#libPhoto`, `.acct-seal.has-photo` hides the monogram while the progress ring stays), and the bio line (`#libBio`).
- Edit Profile sheet (`#editProfile`, opened by the cover pencil `#libEdit` instead of Settings): draft state `epDraft`; avatar preview + Change photo / Remove (hidden file inputs, `shrinkImage()` canvas downscale — avatar center-crop 256px, cover max 1280×720, JPEG .72/.78); name + bio fields (16px inputs); live cover preview; preset cover grid (default gold + 8 book covers + "Your photo" upload tile, `aria-pressed` selection); Save writes all keys, syncs the Settings name field, repaints, announces "Profile saved" (storage-full is caught and reported); Cancel/backdrop/Escape discard. Existing settings name input still works and both paths repaint.
- Profile visuals: faint gold aura wash at the top (`#viewProfile::before`), hero 184px radius 24 with cover image under a legibility gradient, stats row converted from the 4-col card to a 2×2 grid of quiet tiles (`value + label` inline), glass action pills kept, bio line under the handle.
- Verified: `arena/profile-probe.js` 7/7 (default + Edit sheet dark/light, custom cover/photo/bio dark/light, and a save-flow assertion probe that checks localStorage, `libName`, `.has-cover`, bio shown, photo in seal, sheet closed); the only audit entries left are the documented `#profShelfAll` hit-area and `.acct-mono` gradient exceptions; smoke gate 16/16 on the source dist build.

## Player/mini-player poster morph fix (v249, 2026-12-22, cache `sdabnovel-v249`)

- User: "fix the mini audio player and audio player poster animations. because when in audiobook player, the poster was fade, and when i try to swipe down, the poster loaded full which cause a flick".
- Root cause: the v242/v243 full-bleed poster changed the resting art (0 radius, `object-position: 50% 26%`, bottom fade mask, no shadow, top scrim) but the morph flyer `#npFly` still drew the old card cover: default 50% crop, border-radius `18→8px`, ring + drop shadow, no mask; and the bar thumb used the default crop too. The moment a swipe began, `.is-artflying` hid the masked poster and showed the unmasked rounded shadowed flyer at the same rect (and across the opening landing) — the "poster loaded full" flick.
- Fix: `.np-fly` now carries the poster's `object-position: 50% 26%`, the same bottom fade mask and `box-shadow: none` (both themes); `.player-art img` shares the 26% crop; `dragPaint`'s `placeFlyer` radius goes `0 → 10px` (`10 * w`) matching the art's 0 edge and the bar thumb's 10px radius; `#pagePoster::before` (top scrim) fades out over .16s while `is-artflying` so the shaded stage does not linger behind the flying cover.
- Verified: `arena/morph-probe.js` 3/3 — computed styles assert flyer object-position/mask equal `npArt`, flyer shadow none, thumb crop equal art; a synthetic mid-drag (`dragPaint 0.35`) draws the flyer at art width with radius 0 and `dragPaint 0.95` lands near 10px radius; mid-drag captures reviewed; smoke gate 16/16.

## Mini player: progress ring around the play button (v250, 2026-12-23, cache `sdabnovel-v250`)

- User: "i dont like mini audiobook player buttons and the small time bar on it. make the time bar around the button itself".
- Removed the hairline `.player-fill` time bar on the mini bar (`display: none`; the element stays for the morph clone's style sync). Progress now draws as a 2.5px conic ring around the play/pause disc (`.player .player-btn::before`, `inset: -5px`, radial mask, `--p` in turns; gold arc in dark, `--link` arc in light on an ink 14–16% track).
- The mini play button becomes a frosted glass disc matching the player: ink 10% fill + hairline ring + blur (white glass in light), ink glyph, no gold fill or shadow; 44px target kept.
- JS: `setBarProgress(p)` writes `--p` on `playerEl` and `npBarClone` (so the bar copy in the morph carries the same ring) and still writes the legacy `playerFill` transform; `paintProgress()` and `paintPlayer()` call it.
- Verified: `arena/mini-probe.js` 4/4 (dark/light/320/mini→player): `--p` ≈ 0.45 after seeking 45%, `.player-fill` computed display none, `::before` background-image is a conic-gradient with a mask, player `is-playing`; captures show the half-filled ring around the frosted pause disc in both themes; smoke gate 16/16.

## Smaller play buttons (v251, 2026-12-23, cache `sdabnovel-v251`)

- User: "play buttons too big".
- Full player: `.np-main` 64 → 54px, glyph 24 → 21px, controls gap 30 → 28px.
- Mini bar: the 44px hit box stays, but the frosted disc is now drawn by `.player-btn::after` at `inset: 5px` (34px) with the ring `::before` at `inset: 0` (44px outer, 2.5px arc) and 16px glyph; the button box itself is transparent with no shadow/blur, active states move to the pseudo-disc.
- Verified: `mini-probe.js` 4/4 with clean audits, captures of the mini bar (dark/light/320) and the open player at the new sizes; smoke gate 16/16.

## Profile cleanup: Top 4, pfp ring fix, rhythm/actions removed (v252, 2026-12-23, cache `sdabnovel-v252`)

- User annotations: remove the Reading rhythm section, remove the History/Bookshelf/Shorts/Settings button row, "i wanna make this as user's top 4 books (like letterbox)" on My bookshelf, "fix the circle in the pfp" on the avatar SVG ring, remove the "Profile saved on this device" note.
- Removed from `#viewProfile`: `.me-cta` (whole pill row), `.rhythm-block`, `.acct-note`; JS drops those listeners and the rhythm paints in `paintLibUser()` (goal value/bar/week/streak/best), while the four stat tiles + `uID`/level ring remain. Settings stays reachable from the header gear; edit profile from the cover pencil.
- **Top 4**: replaces My bookshelf (`#profTop4` / `#top4Grid`). Data lives in `sdabnovel-top4` (array of 4 slugs); when unset it derives from the first four saved books. Four 3:4 cover slots; filled slots open details and carry a corner pencil (`44px` hit box with a 28px disc visual) that opens the "Choose a book" sheet (`#top4Sheet`, 4-column cover picker excluding books already in other slots, current marked `aria-pressed`, "Remove from Top 4" pill when filled). Empty slots are dashed "+ Add" tiles. `writeTop4` persists and repaints; `paintLibUser` calls `paintTop4()`; key now includes `savedSlugs` order.
- **pfp ring**: `.acct-seal` is now transparent with the gold disc on `::before` inset 6px and the progress ring SVG at the seal's outer edge (track ink 16%, arc accent / light `--link`); the pfp photo sits inset 6px inside the ring (`z-index` 1 under ring 2), monogram above the disc. Fixes the ring drawing over the photo.
- Chooser covers: `block-size: auto` on `.top4-opt img` (its `height="640"` attribute was pinning height at 640px).
- Verified: `arena/top4-probe.js` 10/10 — default profile dark/light, seeded avatar/top4 dark/light, picker sheet, plus probes for pick-first-book, replace (current marked pressed, alternatives only), remove (slot clears, 4 empties), and slot → details drawer; audits clean apart from the documented `.acct-mono` gradient exception; smoke gate 16/16.
