# Polish plan — review findings and fixes

## Context

The app is now feature-complete for its demo scope: discover shelf, continue/
recent/saved rails, per-book resume, bookmarks, genre index, related rail,
chaptered player with Poster/Text pages, 目录 sheet, search with recents,
Shorts, settings (appearance, clears), copy/deep links, keyboard transport, and
a token-driven motion system. This pass is not new features — it closes the
gaps a fresh review found and makes the surface consistent at the edges.

## Review findings (measured 2026-12-09)

1. **Dead code**: `.sheet-note` still has 3 CSS rules with no consumer;
   `@keyframes iconSwap` is orphaned after the settings sheet replaced the
   theme glyph. `quality-check.md` still lists stale open issues (desktop,
   scroll-title) that were verified in later passes.
2. **Chips clip hard**: the row overflows (`scrollWidth > clientWidth` = true)
   with **no edge affordance** (`mask-image: none`), so the eighth chip and
   *All genres* look cut off. Selecting a genre from the sheet also never
   scrolls the active chip into view.
3. **目录 sizing at short heights**: `max-block-size: calc(70dvh - 264px)` can
   collapse the chapter list toward 0 on a 568px-tall phone once the bookmark
   button and Bookmarks section exist. Measured at 406×662: list 200px, sheet
   464px — fine here, risky below.
4. **Toast placement is fixed** at `150px + safe`; with the player visible it
   floats mid-air, and on Shorts (player hidden) it looks misplaced.
5. **Deep links persist**: `?book=slug` stays in the URL after the sheet
   closes, so a refresh reopens it and copied URLs carry stale state.
6. **New surfaces lack press feedback**: `.set-row` and `.genre-row` rows
   respond only with color; older rows (chips, cards) compress.
7. **Unverified by eye** (surface hidden for days): focus rings, light-mode
   aura strength, desktop alignment, Shorts text/action collision at 320px,
   sheet spacing rhythm in the new Settings/Genres sheets.

## P0 — correctness & hygiene (~45 min)

- Remove `.sheet-note` rules and `@keyframes iconSwap`; prune the stale open
  issues in `quality-check.md` (desktop + iframes were verified later).
- **Chip edge fade**: `mask-image: linear-gradient(to right, #000 calc(100% -
  24px), transparent)` on `.chips`; keep the fade off once scrolled to the end
  (`.chips.is-end` toggled on scroll) so the last chip is never dimmed.
- **Active chip visibility**: in `selectGenre` and chip taps,
  `scrollIntoView({ inline: "center", block: "nearest" })`.
- **TOC guard**: `max-block-size: max(132px, calc(70dvh - 264px))` and verify
  at 320×568 and 812×375 (short-height media already compacts the player).
- **Toast anchoring**: `body.has-player .toast { bottom: calc(124px +
  var(--safe-bottom)) }` else `bottom: calc(76px + var(--safe-bottom))`;
  verify on Home, player-open, and Shorts.
- **Deep link hygiene**: on drawer close, if `?book` is present,
  `history.replaceState` to strip it (share links stay valid; reload stops
  reopening).

## P1 — craft & visual (~90 min)

- **Desktop pass by eye** (768/1280 iframes + screenshots): bar alignment,
  hero peek widths, centered sheets, chips fade, toast, settings typography.
  Fix whatever reads off (expect small paddings, not layout).
- **Focus rings**: verify `:focus-visible` on dark sheets and the white disc;
  normalize offset (3px) and test traversal Home → sheet → player.
- **Light mode aura**: if the 34% wash on `#f2f2f7` reads muddy in screenshots,
  drop to 28%; colored shadows already fall back to neutral.
- **Shorts at 320px**: clamp quotes to 4 lines and confirm actions clear the
  text; check the counter pill vs the back/shuffle circles.
- **Sheet rhythm**: unify `.sub-head` margins across details/目录/Settings;
  align bookmark times with a min-width so columns stop jittering.
- **Hero dots become controls**: 24px tap targets, `aria-label="Go to N"`,
  tapping scrolls the shelf to that card (dots currently decorative and
  `aria-hidden`).
- Bookmarks empty state: align with the new 16px-radius surface instead of
  bare text.

## P2 — motion feel (~45 min)

- Press feedback for `.set-row` and `.genre-row` (background flash at
  `--d-1`, matching chapter rows).
- Re-audit reduced motion for the new features (theme segment, chip mask is
  static, toast transitions collapse).
- Verify two stacked dialogs (player + 目录) on light theme: scrim layering and
  that the player behind doesn't peek oddly at the sheet's top corners.
- Keep motion additions minimal beyond this — the system is complete.

## P3 — verification & docs (~40 min)

- Scripted regression: resume, bookmarks add/jump/remove, genres pick, related
  navigation, copy/deep-link (with URL cleanup), settings (theme modes, each
  clear), keyboard (Space/←/→ blocked in dialogs), Shorts double-tap save.
- Iframe sizes 320/768/1280 with screenshots; contrast on changed surfaces
  (chips fade must not affect text; toast on both anchor positions).
- Update `design.md` (chip fade, toast rule, dots as controls) and
  `quality-check.md` (new rows + prune stale issues). Rebuild `dist`.

## Explicitly not in this plan

No new features beyond making the hero dots interactive; no morphs
(removed by request); no fabricated data; no framework or dependency changes.

## Deploy runbook (only when asked)

Commit the worktree → push `polish/sdabnovel-materials`; rebuild `dist` and run
`prepare_site` → `publish_site` (same project 01a24f2f…) → `get_publish_status`
→ verify the host serves the new build → `show_publish_confirmation`.

## Suggested order & total

P0 → P3 verification of P0 (30m), then P1, then P2, then final P3 sweep.
Total ≈ 3.5–4 hours; each tier is independently shippable.

## Status — executed 2026-12-09

P0, P1 (except by-eye review), P2 and P3 are implemented and measured:

- Dead code removed (`.sheet-note`, `iconSwap`, `themeToggle` leftovers);
  stale quality-check issues annotated as resolved.
- Chips: edge mask + `.is-end`, active chip centres on selection.
- 目录 list: `max(132px, calc(70dvh - 264px))` guard.
- Toast: 76px / 124px (`body.has-player`) anchoring.
- Deep links: `?book=` stripped on sheet close via `replaceState`.
- Hero dots: 24px buttons with labels/`aria-current`, tap scrolls the shelf.
- Press feedback on settings/genre rows; Shorts quotes clamp at 5 lines;
  bookmark time column 56px; `.sub-head` rhythm unified.
- SW cache bumped to `sdabnovel-v3` after catching a stale-cache iframe.

Final regression on a fresh load: 19 cards, 9 chips, 6 dots, SW controlling,
zero overflow, resume caption correct, related rail 2, Space pauses, console
clean. `dist/` rebuilt (708 KB).

Deferred (surface hidden — measurement-only): by-eye desktop/light-theme review,
focus-ring screenshot, stacked-dialog light-mode screenshot. Deploy runbook not
executed.
