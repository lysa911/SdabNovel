# SdabNovel design system

Source of truth for visual decisions. Every value here is read from
`styles.css` / `app.js` in this worktree — if the code and this file disagree,
the code is wrong or this file is stale.

Scope: static HTML + CSS + vanilla JS. No framework, no build step, no package
manager. Do not introduce one.

## Colors

Light (`.theme-light`) — the default. Must stay genuinely light.

| Token | Value | Role |
| --- | --- | --- |
| `--bg` | `#edf0f4` | page |
| `--bg-alt` | `#f6f7fa` | alternate band |
| `--surface` | `#ffffff` | cards, tiles |
| `--surface-2` | `#e3e7ed` | recessed fills, hover |
| `--ink` | `#1c2028` | primary text |
| `--ink-2` | `#5c6370` | secondary text |
| `--muted` | `#626a78` | tertiary text, metadata |
| `--line` | `#cbd0d8` | strong rules |
| `--line-soft` | `#e1e5ea` | hairlines |
| `--blue` | `#c8451f` | accent **fill** — carries white text |
| `--blue-hover` | `#a93715` | accent fill, hover |
| `--link` | `#b23a17` | accent **text** — one step deeper than the fill |

Dark (`.theme-dark`) — **true black**, not blue-grey.

| Token | Value |
| --- | --- |
| `--bg` | `#000000` |
| `--bg-alt` | `#0a0a0c` |
| `--surface` | `#141417` |
| `--surface-2` | `#1d1e22` |
| `--ink` | `#f5f5f7` |
| `--ink-2` | `#a8a8b0` |
| `--muted` | `#8c8c95` |
| `--line` | `#2e2f34` |
| `--line-soft` | `#1f2024` |
| `--link` | `#ff6a3d` |

The neutrals are near-equal RGB (no blue cast) and climb in small even steps —
`#000` → `#0a0a0c` → `#141417` → `#1d1e22`. That is what keeps cards separable on
a pure-black ground. Do not re-introduce a tinted dark (the previous `#0b0d11`
family read as grey-blue and was rejected). `theme-color` is set to `#000000` so
the OS chrome matches.

`--blue` is deliberately **not** overridden in dark: it is a fill that carries
white text, and white on `#c8451f` is 4.85:1. The bright `#ff6a3d` is text-only
(6.64:1 on `--bg`); as a fill under white text it would drop to 2.84:1.

Rules:

- The page must stay darker than `--surface` in light mode, otherwise white
  cards stop separating from the page. `#edf0f4` vs `#ffffff` is the minimum
  separation; do not lighten `--bg`.
- Text on `--bg` must clear 4.5:1. `--muted` is the token that fails most
  easily — verify it after any change.
- **In dark mode the chrome must sit lighter than the page.** On a `#000` ground a
  sheet at `rgba(20,23,29,.82)` is ~9 levels off the page and disappears;
  `--glass-fill` now starts at `rgba(32,33,37,.92)`. Light mode is the mirror:
  chrome is lighter than a `#edf0f4` page, which is why the same pattern reads
  correctly there.
- **Base rules must precede media queries.** Three separate mobile-chrome rules
  were silently dead because a base `.player` rule sat at line ~1938, after every
  media query. Any rule at the end of the file beats a media query earlier in it
  at equal specificity. When a responsive override "does nothing", check where
  the base rule lives before debugging the breakpoint.
- One accent only. Burnt vermilion is the sole brand colour; there is no
  secondary hue.
- Never use `--blue` as a text colour on a pale surface. A mid-tone vermilion
  on a light tint lands around 3.2:1. Accent **text** always uses `--link`;
  accent **fills** always use `--blue` with white on top.

## Typography

Three faces, three jobs. Do not add a fourth.

| Role | Face | Used for |
| --- | --- | --- |
| Display | Newsreader | titles, book titles, quotes |
| Body | Schibsted Grotesk | UI, body copy, controls |
| Utility | JetBrains Mono | eyebrows, chapter numbers, durations, status, footer |

**The scale is Apple's iOS ladder at the Large (default) Dynamic Type size**, taken
from the HIG Typography spec — not invented. Since this is a phone-shaped app, the
iOS table is the right reference:

| Token | Size | Apple style | Leading | Used for |
| --- | --- | --- | --- | --- |
| `--fs-large-title` | 34 | Large Title | 1.21 | page `h1` |
| `--fs-title2` | 22 | Title 2 | 1.27 | section `h2`, sheet title |
| `--fs-title3` | 20 | Title 3 | 1.25 | feature title (desktop) |
| `--fs-body` | 17 | Body | 1.29 | book titles, row titles, drawer copy |
| `--fs-subhead` | 15 | Subhead | 1.33 | authors, metadata, buttons |
| `--fs-footnote` | 13 | Footnote | 1.38 | footer, chapter numbers, ranks |
| `--fs-caption1` | 12 | Caption 1 | 1.18 | mono eyebrows, rail label, status |
| `--fs-caption2` | 11 | Caption 2 | 1.18 | dock labels only |

Apple publishes **17pt as the iOS default and 11pt as the minimum**. That is the
whole rule: 17 is the body size, nothing goes below 11, and 11 is reserved for the
tab bar. Before this pass the most-used size on the page was 11px × 29 elements and
54% of all text was under 12px, which is what made it read as a desktop site shrunk
to phone width. It is now 17px × 28 and 17% under 12px.

Line heights come from Apple's leadings (`size / leading`), not an arbitrary ratio.
The old sheet sat at a flat 1.47.

Display weights stay at 400–500. Newsreader at 600+ reads as a different, cheaper
typeface.

Two sizes are deliberately outside the ladder: the search input stays at 16px so
iOS does not zoom on focus, and the feature title stays on its own clamp.

## Spacing

A 9-step scale, normalised from 24 ad-hoc values:

`4 · 8 · 12 · 16 · 20 · 24 · 32 · 48 · 64`

Every `margin`, `padding`, `gap`, `row-gap` and `column-gap` in the stylesheet was
remapped to the nearest step (282 declarations). Values below 2px and above 96px
were left alone: hairlines and the fixed chrome offsets are not spacing.

Use these steps and nothing else. A one-off 7px or 18px is how the sheet drifted
the first time.

## Radius

Four values: **8** (covers, chips, small controls), **16** (cards, header),
**22** (player + dock sheet, feature card), **pill** (`--r-pill`), plus circles
(50%) and 2px for hairline bars. Collapsed from 11 values.

## Radius

| Token | Value | Used for |
| --- | --- | --- |
| `--r-sm` | 8px | inline controls |
| `--r-md` | 12px | small surfaces |
| `--r-lg` | 18px | tiles |
| `--r-xl` | 28px | feature card, drawer |
| `--r-pill` | 980px | buttons, chips, dock |

## Elevation

Shadows are layered: contact, penumbra, then two ambient layers. A single wide
low-alpha shadow reads as haze, not depth.

- `--glass-shadow` light: `0 1px 1px rgba(25,35,53,.10), 0 3px 8px -2px rgba(25,35,53,.10), 0 18px 36px -18px rgba(25,35,53,.30), 0 46px 84px -40px rgba(25,35,53,.36)`
- `--shadow-card`, `--shadow-lift`, `--shadow-cover`, `--shadow-chrome`,
  `--shadow-ambient` follow the same four-layer construction.

## Glass material

Applies to `.workspace-bar`, `.dock-glass`, `.player`. Three layers, and each
one has a job:

1. **Frost** — plain CSS `backdrop-filter: blur() saturate() brightness()`.
   Bar `24px`, dock and player `30px`, saturation `1.7` / `1.8`, brightness
   `--glass-bright` (`1.04` light, `1.14` dark).
2. **Fill** — `--glass-fill`, a top-lit gradient. Light `.80 / .76 / .78` white,
   dark `.82 / .78 / .80` of `rgb(20,23,29)`.
3. **Rim** — `::after`, 1px ring via `padding:1px` + `mask-composite:exclude`,
   painted with `--glass-rim` at 150deg. Never fully transparent in the middle;
   the ring must stay continuous so the edge reads on both themes. On the light
   theme the bright half is white-on-white, so the ring carries an ink hairline
   from 44% onward.

The fill can stay translucent because **every piece of text on the chrome is
`--ink`** — `.dock .dock-item:not([aria-current])`, `.workspace-bar .preview-label`.
Hierarchy on the chrome comes from size and weight, not from a grey. Do not
reintroduce `--ink-2` or `--muted` on glass.

**The rim is not a border and not a mask.** A `mask-composite:exclude` ring and a
1px `border` both rasterise without antialiasing along a large radius — at 1.25
DPR a 1px border resolves to 0.8 device px and stair-steps, which is the
"pixelated edge" the user saw. The rim is now three inset shadows themed by
`--rim-hi` / `--rim-mid` / `--rim-lo`: a lit top edge, a mid ring, and a shadowed
bottom edge. Inset shadows are antialiased along the curve.

**The player and dock are one stack, not two panels.** A 12px gap between them let
a quick-pick card's border show through as a hard horizontal line across the
chrome — the single most "broken glass" artefact on the screen. They now butt
together: the player rounds `20px 20px 0 0`, the dock rounds `0 0 20px 20px`, and
the dock carries `box-shadow: 0 9px 0 -1px var(--bg)` to fill the 8px lift so
nothing shows beneath it while the corners stay round.

**The two planes have different values.** They share a blur but not a fill:
`--glass-fill` for the player, `--glass-dock` one step darker for the tab bar. An
identical fill on two adjacent panels merges them into one grey slab.

Hard rules learned the expensive way:

- **Do not build the frost out of an SVG `backdrop-filter` graph.** A
  `feImage` → `feDisplacementMap` → `feGaussianBlur` → `feColorMatrix` chain was
  measured in this worktree and the `feGaussianBlur` contributed nothing: at
  `stdDeviation="30"` the text behind the dock was exactly as legible as with
  `backdrop-filter: none`. The refraction and saturation stages did render, so
  the graph looked alive while the frost silently did not. Plain CSS `blur()`
  has no such failure mode and needs no per-resize canvas repaint.
- No `feBlend` as the final primitive of a backdrop-filter graph — it silently
  kills the whole filter. Use `feMerge`.
- No CSS filter functions after `url()` in `backdrop-filter` — they are dropped.
  This is the reason the SVG route could never carry its own blur from CSS.
- No painted speculars (`inset 0 20px 26px -24px` and similar). The rim carries
  the light.

## Components

- **Player**: a three-zone bar, like a music player — what is playing, the
  transport, the queue. Hands off to `--ink-2` metadata and a display-face title.
  There is **no progress bar**, because there is no playback: the centre carries a
  chapter strip with one 3px segment per chapter, filled only for the chapter
  that is actually selected. A progress fill would be fabricated playback data.
  The transport is inert (no recording connected), so the play button is a
  hairline ring rather than a black disc — a solid disc promises playback the app
  cannot deliver. On mobile it stays a real player: a two-row grid with a 44px
  transport and the full strip, not a collapsed title strip. Anything that sits
  above it (queue popover, toast) is offset to clear 146px, and the workspace's
  bottom padding grows to 250px.
- **Now playing sheet**: tapping the track block opens a full-screen `dialog`
  modelled on a music app — art as the hero, then title, chapter strip, status,
  transport. The art frame is **3:4**, matching the covers, so the image fills it
  exactly with `object-fit:cover` and nothing is cropped. A square frame was
  wrong twice: it cut these portrait covers and it read as a thumbnail rather
  than a sleeve. Set it with `block-size:100%; inline-size:auto` plus
  `aspect-ratio` — `flex:1` alone squeezes the ratio to 0.64. It is a *second
  view of the same state*, not a second player: it reads `currentBook` and
  `currentChapterNo`, so selecting chapter 5 anywhere moves segment 5 in both the
  bar and the sheet. Closes on the chevron, on the backdrop, or by handing off to
  the details drawer.
- **Button primary**: pill radius, `linear-gradient(in oklab, #cc4820, #c8451f)`,
  white label. White on the lighter stop is 4.65:1, on `#c8451f` 4.85:1.
- **Feature card**: art bleeds full-height to the card's left edge and is
  clipped by the card radius. Copy column carries its own padding **on all four
  sides** — a zero left padding puts the eyebrow flush against the cover edge
  and reads as clipped text.
- **Dock**: five items, pill indicator on the active item, `aria-current="page"`.
  `.dock-glass` is a sibling of `.dock-items`, not an ancestor — scope dock rules
  on `.dock`, never on `.dock-glass`. The active pill is a lifted accent-tinted
  surface: an inset white top light, a 1px accent ring, a 1px contact shadow and
  a soft accent-cast shadow. A flat tint reads as a hover state, not a selection.
  The pill is sized by JS from the active item's width, so it overhangs the icon
  by ~5px each side at every width.
- **Queue popover**: same type system as the player — display-face title, mono
  count, mono author line — and a 40px play chip that fills with accent on row
  hover. Rows use `:active` as well as `:hover`, since the popover is primarily
  a touch surface.
- **Saved state**: solid `--blue` fill with a white glyph, not accent-on-tint.
- **Book tile**: cover with a spine shadow, display-face title, mono metadata.
- **Quick pick row**: a real card — `--surface` ground, 12px radius, a 1px
  hairline ring, a contact shadow and a 14px-deep penumbra; lifts 1px on hover.
  Bare hairlines on the page ground were one of the main reasons the home screen
  read flat, because a 1px line gives the eye no surface to read a plane from.
- **Catalogue grid**: an even `repeat(6, 1fr)` on desktop, 2-up on phones. It used
  to be an 11-track grid where items spanned 2 and every 7th spanned 3 — ragged
  widths with no rhythm, which read as a broken layout rather than a designed one.
  Variation is carried by the feature tile and the rails, not by the index.
- **Empty state**: typographic only — display heading, one sentence naming the
  real control, one action. No dashed-border box.

## Iconography

One 24×24 grid, drawn as `<path>` with `stroke-linecap:round`,
`stroke-linejoin:round`. Never a text glyph — the `↗` characters that used to
sit at 19px next to 11px labels were the single most "unfinished" detail on the
page, because a character inherits the text font's weight and metrics instead of
the icon weight.

- **Weight**: 1.7 stroke at 20px, 1.9 for 14–17px, 2.2 for the 14px glyph inside
  a 32px filled chip. Below 1.6 an outline disappears on the light ground.
- **Two-state dock icons**: the active item is a *solid silhouette*
  (`.dock-item[aria-current] svg{ fill:currentColor; stroke-width:0 }`), idle
  items are outlines. The shape change carries "you are here"; the colour shift
  alone does not survive a sunlit screen. Search is the exception — a filled
  magnifier reads as a blob, so it carries `.i-stroke` and stays an outline in
  both states. Shorts uses an explicit `.d-line` / `.d-fill` pair for the same
  reason: a filled rounded-rect swallows its play triangle.
- **The brand mark** is an open book, `currentColor` fill with the spine cut in
  `var(--blue)`, on a 9px-radius accent tile. A letterform in a circle is a
  placeholder, not a logo.
- **Contained controls, not bare glyphs.** Every icon that sits alone —
  header search/theme, shelf arrows, drawer close, player queue — is a 32–40px
  rounded-square or pill with `background:var(--surface)` and
  `inset 0 0 0 1px var(--line-soft)`. A glyph floating on the page background
  reads as decoration and gives no hit target.
- **Primary button** carries its depth by graduating *downward* into a deeper
  vermilion (`--blue` → `#b23a17`) plus an inset bottom shadow. White text pins
  the accent at its lightest legal value, so a lighter top stop is not available.
- **Disabled is a state, not a bug.** The drawer's unavailable action is a
  dashed hairline with an ink-2 label and a leading dot; the Shorts "No audio"
  action greys out, dashes its glyph and strikes it. Never leave a real
  `disabled` control looking like a broken primary button.

## Copy rules

The screen is mostly chrome and content; anything that only narrates the UI is
cut. Removed in the cleanup pass and must not come back:

- Taglines under a page title (`Find your next world.`, `Saved stories, all in
  one place.`, `Follow a genre into your next story.`) — an `h1` names the page.
- Right-aligned filler in tile heads (`Find a new favourite`) — a heading is
  already the label.
- `Design preview` in the header, and `SdabNovel · Design preview` in the footer —
  the brand mark is directly above both.
- `Now previewing` in the sheet and `Story previews` in the queue head.
- Redundant state: `Sample chapter list · recordings not connected` became
  `Recordings aren't connected yet.`

**What remains is either a name, a number, or an honest limit.** The
`recordings aren't connected` / `Audio unavailable` / `No recording connected`
lines stay — they are the only thing stopping the UI from implying playback it
cannot do. The cover-art credit stays; it is an attribution, not decoration.

When a subtitle is removed, its spacing must be re-tuned: `#viewHome >
.workspace-heading` was `margin-block-end: 2px` because a `<p>` used to sit under
the `h1`. With the subtitle gone the title nearly touched the feature card; it is
now 16px.

## Mobile app chrome

On a phone the shell is a native app, not a website with floating panels. Below
760px:

- **One docked composite.** The player and the tab bar are flush — `gap: 0` —
  inset 10px from each side, both **fully rounded 20px** and lifted 8px off the
  screen edge, so the pair is a single floating card. The gradient below them is
  the mobile app pattern. Do not square any corner of the chrome: the header,
  shelves, section links and dock all use circles or large radii, and a single
  90° corner anywhere in the chrome was rejected twice. Total height is 149px,
  down from 226px.
- **No segmented chapter strip on the mini player.** Sixteen 3px segments at 2px
  gaps render as a dashed border on a phone. It collapses to one 2px rail with a
  single accent fill driven by `--ch-progress`. The full segment strip survives
  only in the now-playing sheet, where there is room for it to read as data.
- **App bar.** A floating rounded card: 16px radius, inset 10px with a 6px top
  gap, sticky so content slides under it. Full-bleed with square corners read as a
  website masthead and was rejected. The band behind it must be asymmetric — a
  symmetric `0 0 0 24px` spread paints *below* the bar and slices whatever card
  sits beneath it; use `0 0 0 10px` plus `0 -40px 0 10px` to cover the gutters and
  the top gap only.
- **Bottom sheet for details.** The drawer rises to 92dvh over a scrim with a
  36×4px grab handle and 20px top corners, and slides up 14px on open. A
  full-height side panel is a desktop pattern.
- Mini-player transport is inline with the track at 40px hit areas; glyphs shrink
  to 15px but the targets do not.

## Motion

- Easing: `--ease: cubic-bezier(.4,0,.2,1)`, `--ease-out: cubic-bezier(.16,1,.3,1)`.
- View transitions via `<meta name="view-transition" content="same-origin">`.
- `prefers-reduced-motion` disables cover and genre transforms.
- `prefers-reduced-transparency` replaces glass with a solid `--surface` and
  removes the rim.

## Accessibility floor

- Text contrast 4.5:1; large text 3:1.
- Interactive targets at least 40px tall.
- Visible `:focus-visible` on every control.
- Inputs at 16px so iOS does not zoom on focus.
- No soft-keyboard autofocus when a panel opens.
