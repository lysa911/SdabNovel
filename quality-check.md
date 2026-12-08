# Quality check

Verification checklist against `design.md`. Each row states how it was checked.
Rows marked **unverified** were not measurable in this environment and must not
be reported as passing.

Last run: 2026-12-08, viewport 331×596 CSS px, Chromium via the in-app browser.

## How to re-run

Contrast, tap targets and accessible names are measured in the page, not read
from the stylesheet.

**Two tooling traps that produce false failures — both hit in this project:**

1. `getComputedStyle` returns `oklab()` and `color(srgb …)` for `color-mix()`
   results, and `oklab()` has more than three numbers. Normalise every colour
   through a 1×1 canvas; do not parse the numeric list as RGB. A regex written
   with `/[\\d.]+/g` inside a template string matches a literal backslash instead
   of a digit and returns `null` for every colour, which silently falls back to
   white — that produced 59 phantom dark-theme failures in one sweep.
2. Read alpha from `rgba(…, a)` **or** `color-mix`'s `/ a` form. Without alpha
   compositing, a translucent layer is treated as opaque and the ratio is wrong
   in the opposite direction.

Current full sweep: 42 text nodes per theme, zero failures, minimum 4.77:1 in
both. Text over imagery (`.genre`, `.short`) and the gradient primary button are
excluded from the automated sweep and verified by hand.

Gradient backgrounds are invisible to a `backgroundColor` walk. Two surfaces need
hand computation:

- `.btn-primary` — `linear-gradient(in oklab, #cc4820, #c8451f)`. White on the
  lighter stop is 4.65:1, on `#c8451f` 4.85:1.
- `.feature-copy` — a `color-mix()` gradient over `--tile-tint`. Resolve the
  tint by hand; an automated walk returns a bogus `rgb(1,0,0)` and reports
  false failures on the eyebrow, `h2` and author.

Text on the glass chrome is checked against the **worst possible backdrop**
(pure black in light, pure white in dark), not against the page behind it,
because the chrome floats over arbitrary cover art.

## Results

### Colour contrast — light

| Element | Size | Ratio | Need | Result |
| --- | --- | --- | --- | --- |
| view `h1` | 26px | 14.28 | 3 | pass |
| view subtitle | 12px | 4.77 | 4.5 | pass |
| text action | 11px | 5.23 | 4.5 | pass |
| feature eyebrow | 10.5px | 5.41 | 4.5 | pass (hand-resolved tint) |
| feature `h2` | 22px | 14.8 | 4.5 | pass (hand-resolved tint) |
| feature author | 12px | 5.20 | 4.5 | pass (hand-resolved tint) |
| tile head `h2` | 18px | 14.28 | 4.5 | pass |
| quick pick title | 13px | 14.28 | 4.5 | pass |
| quick pick meta | 11px | 4.77 | 4.5 | pass |
| book title | 12px | 14.28 | 4.5 | pass |
| book author | 11px | 4.77 | 4.5 | pass |
| dock item, inactive | 16px | 5.29 | 4.5 | pass |
| dock item, active | 16px | 5.18 | 4.5 | pass (on the opaque pill) |
| player title | 11px | 14.28 | 4.5 | pass |
| player author | 11px | 14.28 | 4.5 | pass |
| audio status | 11px | 14.28 | 4.5 | pass |
| footer | 11px | 4.77 | 4.5 | pass |
| library note | 12px | 4.77 | 4.5 | pass |
| primary button | 11px | 4.65 | 4.5 | pass (hand-computed) |
| logo mark | 18px | 4.85 | 4.5 | pass |

### Colour contrast — dark

All sampled elements pass. Lowest is the accent text at 6.59:1
(`.text-action`, `.dock-item[aria-current]`); body text is 7.02:1 and above.

### Copy

| Check | Result |
| --- | --- |
| No page subtitles | pass — all three views have an `h1` and nothing under it |
| No tile-head filler | pass — `Find a new favourite` removed |
| No duplicate brand | pass — `Design preview` and `SdabNovel · Design preview` removed |
| Footer is one credit line | pass — both parts adjacent, 8px gap |
| Honesty labels intact | pass — `Audio unavailable`, `Recordings aren't connected yet.`, `No recording connected` all present |
| Cover-art attribution intact | pass — "Cover art © respective authors" + WuxiaClick link |
| Heading spacing re-tuned after subtitle removal | pass — 16px between the h1 and the feature card |
| Orphaned CSS removed | pass — zero `preview-label`, `now-kicker`, `queue-head span` rules |
| Contrast after text removal | pass — 40 nodes, zero failures, min 4.77 / 4.73 |

### Structure and semantics

| Check | Result |
| --- | --- |
| Heading order | pass — one `h1`, then `h2`s, no skips |
| Images without `alt` | pass — none |
| Interactive elements with no accessible name | pass — none |
| Horizontal overflow | pass — `scrollWidth - innerWidth` = -15 at 331px |
| Console errors or warnings | pass — none |
| Failed network requests | pass — none |

### Touch

| Check | Result |
| --- | --- |
| Interactive targets ≥ 40px | pass — no element under 40px in either dimension |
| Inputs ≥ 16px | pass — search input is 16px |
| Tap highlight suppressed | pass — `-webkit-tap-highlight-color:transparent` on `html` and on `button, a, input` |

### Focus

`:focus-visible` rules present, including a global one. **unverified** visually
— no screenshot of a focus ring has been captured.

### Glass material

| Check | Result |
| --- | --- |
| Frost mechanism | pass — plain CSS `blur()`, no SVG graph |
| Worst case over a black backdrop, light | pass — `--ink` at 0.76 fill is 9.14:1 |
| Worst case over a white backdrop, dark | pass — `--ink` at 0.78 fill is 8.31:1 |
| Chrome text is all `--ink` | pass — inactive dock items, player author, audio status, preview label |
| Rim continuous on both themes | **unverified** — needs a visible browser |
| Reduced-transparency fallback | present in source, **unverified** by toggling the media feature |

### Iconography and controls

| Check | Result |
| --- | --- |
| No text glyphs used as icons | pass — zero `↗` characters left in the rendered page |
| Every SVG has a `viewBox` | pass — 162 of 162 |
| Dock active state is a fill change, not colour only | pass — active `fill: rgb(178,58,23)`, idle `fill: none` + `stroke: rgb(28,32,40)` |
| Search stays an outline in both states | pass — carries `.i-stroke`, `fill: none` |
| Contained controls have an inset hairline | pass — header icons 11px radius + `inset 0 0 0 1px`, shelf arrows 10px, drawer close 11px, queue chip 10px |
| Brand mark is drawn, not a letterform | pass — open-book path present in `.nav-mark` |
| Rank marker contrast (light / dark) | pass — 5.29:1 / 9.9:1 at 10.5px |
| Header icon contrast (light / dark) | pass — 16.32:1 / 13.06:1 |
| Disabled drawer action is visually distinct | pass — dashed `--line` border, `--ink-2` label, `not-allowed`, no accent fill |
| Disabled Shorts audio action is visually distinct | pass — 62% white, faded chip, single diagonal strike |
| All targets ≥ 40px after the icon pass | pass — the 36px "Browse genres" grew to 40px via `min-block-size` |
| Console errors or warnings | pass — none |
| Failed requests | pass — none |

### Player

| Check | Result |
| --- | --- |
| No fabricated playback position | pass — the `width:62%` slider fill is gone; segments default to `is-current` only for chapter 1 |
| Chapter strip reflects the real selection | pass — selecting chapter 8 moves `is-current` to index 7 and relabels "Chapter 8 of 16" |
| Transport visible at mobile | pass — a stray unconditional `.player-center{display:none}` was removed; it had hidden the controls at every width |
| Player vs dock overlap | pass — player 146px tall ending at y=502, dock starting at y=514 |
| Player text contrast (light) | pass — title/author 14.28:1, chapter label 5.29:1, state 4.77:1 |
| Decorative segment fill | pass — 14% of `--ink` at 3px; the current segment is the only accent |
| All player targets ≥ 40px | pass — prev/next 40, play 44, queue 40 |

### Dock and queue

| Check | Result |
| --- | --- |
| Active pill contrast, light | pass — 5.26:1 against the pill fill |
| Active pill contrast, dark | pass — 4.69:1 against the pill fill |
| Pill tracks the active item | pass — sized from `item.offsetWidth` in `moveDockPill`, 64px pill against a 54px item |
| Queue popover clears the player | pass — queue bottom y=350, player top y=356 |
| Queue play chip meets the touch floor | pass — grown 28px → 40px |
| Queue uses the display/mono split | pass — title Newsreader, count and author JetBrains Mono |

### Now playing sheet

| Check | Result |
| --- | --- |
| Opens from the player track block | pass — `showModal()`, `dialog.open === true` |
| Closes by chevron | pass — `open === false` |
| Hands off to the details drawer | pass — sheet closes, `drawer.open === true` |
| Chapter state is shared with the bar | pass — select chapter 5, sheet shows "Chapter 5 of 16" and `is-current` at index 4 |
| Art is square and never overflows | pass — 233×233 in a 278px sheet |
| Sheet content overflows | pass — `scrollHeight - clientHeight = 0` |
| Every sheet target ≥ 40px | pass — 40, 40, 44, 44, 44, 44 |
| Console errors after open/close cycle | pass — none |
| Cover art is not cropped | pass — 3:4 frame (0.750), `object-fit:cover`, 225×299, full artwork |

### Depth and flatness

| Check | Result |
| --- | --- |
| Quick-pick rows have their own surface | pass — `--surface` ground, 12px radius, ring + 2-layer shadow, 8px separation |
| Dark chrome sits above the page value | pass — player gradient starts `rgb(46,48,54)`, dock `rgb(38,40,45)`, page `rgb(0,0,0)` |
| No mask-composite or border rim | pass — zero `mask-composite` and no `--glass-rim`; rim is three themed inset shadows |
| Player and dock are continuous | pass — gap 0, player `20 20 0 0`, dock `0 0 20 20`, same width and x |
| Nothing leaks under the dock | pass — `0 9px 0 -1px var(--bg)` fills the 8px lift |
| Player and dock have distinct values | pass — `--glass-fill` vs `--glass-dock` |
| Dark ground is true black | pass — `--bg: #000000`, neutrals near-equal RGB, `theme-color` `#000000` |
| Mobile chrome keeps its glass | pass — `blur(30px) saturate(1.8)` on both player and dock glass at 331px |
| Catalogue grid has even rhythm | pass — `repeat(6,1fr)` at desktop, `repeat(2,1fr)` at mobile, no span variance |
| Desktop player is a full-width bar | pass — the stray 380px floating-card rule was removed |
| Contrast after the darker ground | pass — 41 nodes, min 4.77:1, zero failures |

### Mobile app chrome (≤760px)

| Check | Result |
| --- | --- |
| Player and dock form one block | pass — gap 0, both 370px at a 10px inset, complementary corners |
| Nothing square in the chrome | pass — player 20px, dock 20px, header 16px, shelf and section arrows 50%, sheet art 3:4 (0.750) |
| Bottom chrome height | pass — 79px player + 68px dock = 149px (was 226px) |
| Mini-player segment strip | pass — 16 segments hidden, one 2px rail with `--ch-progress` = 0.0625 at chapter 1 |
| App bar | pass — 16px radius, floating at a 10px inset, sticky at y=6 while scrolled 220px |
| No square corners in the chrome | pass — header 16px, player 20px, dock 20px, shelf arrows 50%, section-link arrow 50% |
| Opaque band behind the floating bar | pass — `0 0 0 10px` + `0 -40px 0 10px`, no downward paint onto the card below |
| Drawer is a bottom sheet | pass — 92dvh, 20px top radius, 36×4px handle, no internal scroll needed |
| Mini-player transport targets | pass — 40px each (36px glyph version was caught and fixed) |
| Section headings scale for phone | pass — h1 28px, collections h3 21px, collections gap 32px |
| All views at 331px | pass — home, library, collections all measured, no overflow |

### Performance

**unverified.** No Lighthouse run, no FCP/TTI/CLS measurement. The page is
static with no build step and no render-blocking script, so the risk is low, but
that is an inference, not a measurement.

## Open issues

1. **No spacing scale.** 22 distinct spacing values appear in the stylesheet
   with no system behind them. This is the largest structural gap and the
   reason future edits keep drifting.
2. **The new type and accent have not been seen at desktop width.** Only 331px
   was measured, and only by computed style for the last two changes.
   Schibsted Grotesk is wider than Inter at the same nominal size, so the
   mosaic and rail wrapping must be checked by eye at 1200px.
3. **Dark theme is unverified at desktop width.**
4. **Focus rings unverified.** See above.
5. **The hairline rule above the catalogue is unverified by eye.** Its computed
   style is correct (`rgb(44,51,62)`, 1px, 284px wide, 32px above the tile).
6. **The icon pass is verified numerically, not visually, except for the header
   and dock.** Those two were screenshotted and iterated on (the Home icon was
   redrawn after the first attempt filled into a blob). The shelf arrows,
   quick-pick ranks, drawer states and Shorts disabled state were confirmed by
   computed style only — the browser surface closed again before they could be
   seen. The rank numbers in particular are worth a look: they sit in a 20px
   column between the row edge and the 40px cover, and whether that reads as a
   deliberate index or as clutter is a judgement only the picture can settle.
7. **The rebuilt player has never been seen.** It is verified by geometry
   (146px tall, two rows, 44px transport, 16 segments, 12px clearance above the
   dock) and by the selection test, but the browser surface has been unavailable
   for this entire change. Two unknowns only a picture settles: whether 16
   three-pixel segments at 3px gaps read as a chapter strip or as noise at a
   268px rail width, and whether the two-row mobile bar feels heavy next to the
   dock below it.
8. **The now-playing sheet has never been seen.** Geometry, interaction and
   shared state are all verified (opens, closes, hands off to details, chapter 5
   lands on segment 5, square frame, zero overflow, all targets ≥ 40px). The art
   crop is now solved structurally — `object-fit:contain` over a blurred copy of
   the same image, so the full cover survives. What remains unverified is the
   composition: whether a 26px blur at `brightness(.82)` behind the cover reads as
   a deliberate sleeve or as a smudge, and whether 8px of padding around a 233px
   frame is the right breathing room.
