# Design audit — SdabNovel

Run 2026-12-08. Method: gstack `/design-review` checklist applied against the
rendered page at 331–406px, light and dark, plus computed-style extraction.
Screenshots: home, light and dark. Not a source review.

**Design Score: C+ → B−**  ·  **AI Slop Score: A−**

AI Slop is the one place this site genuinely wins. It does not look generated.
The gap to a professional app is system discipline, not originality.

---

## Phase 1 — First impression

The site communicates **a curated reading catalogue with editorial intent**.
Calm, deliberate, not shouting.

I notice the feature cover is the loudest thing on screen, the serif "Discover"
gives the page a literary voice, and the vermilion button is the only saturated
element. Those three read as one decision.

First three things my eye hits: **1.** the feature cover art, **2.** the word
"Discover", **3.** the "Explore story" button. That is the intended order — the
hierarchy is not lying.

One word: **editorial** — which is also the problem. It reads like a literary
magazine app. Not an Apple app.

**Page area test** — every region is nameable in under two seconds: header,
page title + action, featured book, quick picks, player, tab bar. Pass.

---

## Phase 2 — Design system actually rendered

| Property | Measured | Verdict |
|---|---|---|
| Font families | 3 (Newsreader, Schibsted Grotesk, JetBrains Mono) | at the limit |
| Live font sizes | 9 | good (was 15) |
| Border-radius values | **11** | fail — Apple ships 3–4 |
| Spacing values | **21** | fail — no 4pt or 8pt base |
| Elements with a shadow | **49** | fail — Apple ships ~0 outside sheets |
| Tinted surfaces | 20 | high |
| Accent colour | 1 (burnt vermilion) | pass |
| Text contrast | min 4.73:1, 41 nodes | pass |

---

## Phase 3 — Findings, ranked

### HIGH

**F1 — The light-mode feature card does not separate from the page.**
Card fill resolves to ≈`#F8F6F5` on a `#EDF0F4` ground — roughly 3% apart. The
quick-pick cards are pure white and lift; the feature card looks like dirty white.
`styles.css` `.tile-feature { background: var(--tile-tint) }`, where
`--tile-tint` is a 5% accent mix over white.
*Impact:* the hero is the first thing seen and it reads as a printing error.

**F2 — 49 drop shadows carry no structural information.**
Squint test: remove every shadow and the layout still reads. That means the
shadows are decoration, which is the definition of noise. Apple's depth comes from
the ground/surface value step plus one sheet shadow, not from per-card elevation.
*Impact:* the page looks busier than it is, and "flat" and "shadowy" coexist.

**F3 — No spacing or radius scale.** 21 spacing values, 11 radii. This is why
nothing lines up optically; the eye catches 1–2px drift before the brain names it.
*Impact:* the whole surface feels slightly unresolved, everywhere.

### MEDIUM

**F4 — Three type families fragment the UI voice.** 39% of visible text is serif,
23% mono, 38% the UI sans. Apple apps are ~100% one family. The serif is a
deliberate literary choice, but it is applied to *UI chrome* (page titles, section
heads, row titles), not just to content.
*Impact:* reads editorial-web, which is the opposite of native.

**F5 — The "Quick picks" cards are cards without a job.** Rows on the page ground
would read the same and carry less weight. Litmus test 5 fails: the cards are not
the interaction, the row is.
*Impact:* inflated visual weight on the least important content.

**F6 — Four sections share one identical header module.** Discover / Quick picks /
Get lost in a story / Browse by genre / Explore the catalogue all use
`.tile-head` — an `h2` plus a right-hand link, same height, same margin.
*Impact:* template rhythm. Every section looks equally important, so none does.

**F7 — 40px touch targets, not 44.** Apple's minimum is 44pt. Every transport
control, the queue button and the header icons sit at 40.
*Impact:* measurably below platform convention on a phone-first product.

**F8 — Rank numbers "01"–"06" imply a ranking that doesn't exist.** They are
array order, not popularity. Decorative data dressed as information.
*Impact:* small dishonesty in the one place the app is otherwise scrupulous.

### POLISH

**F9 — "Browse genres" (accent, top right) and "Explore story" (accent, in card)
compete.** Two accent-coloured actions in the first viewport.

**F10 — Desktop dock overlapped the player bar.** Fixed during the type pass
(`@media (min-width:761px) .dock{ bottom:109px }`), noted for the record.

---

## Litmus checks

1. Brand unmistakable in first screen — **yes**
2. One strong visual anchor — **yes** (feature cover)
3. Understandable scanning headlines only — **yes**
4. Each section has one job — **mostly** (see F6)
5. Are cards actually necessary — **no** (F5)
6. Does motion improve hierarchy — **neutral**
7. Premium with all decorative shadows removed — **yes, cleaner** → F2

## Hard rejection criteria

None triggered. No SaaS card grid, no generic hero copy, no purple gradient, no
decoration blobs, no `system-ui` as a typographic surrender. The site is not AI
slop. It is un-systematised.

---

## Grades

| Category | Grade | Driver |
|---|---|---|
| Visual Hierarchy | B | clear anchor; two competing accents |
| Typography | B | Apple ladder in place; three families fragment it |
| Spacing & Layout | C | 21 spacing values, 11 radii |
| Colour & Contrast | B | AA verified; feature card fails to separate |
| Interaction States | B | focus rings present; 40px not 44px |
| Responsive | B | mobile sound; desktop dock bug fixed |
| Content & Microcopy | C | phantom ranks, four identical headers |
| AI Slop | A− | genuinely clean |
| Motion | C+ | functional, no orchestration |
| Performance feel | B | static, unmeasured |

---

## Quick wins, in order

1. **F1** — give the light feature card a real surface (white on a deeper ground,
   or raise `--tile-tint` to ~12%). One value.
2. **F7** — 40 → 44px on transport and header icons. One media query.
3. **F3a** — collapse 11 radii to 3 (8 / 16 / 22).
4. **F8** — delete the rank numbers, or label them "01" only when sorted.
5. **F6** — demote two of the four section heads to a smaller style so one
   section is clearly primary.

## Not fixable in CSS

The cover art is scraped from different sources with different typography,
density and palettes baked in. Every Apple app has commissioned, art-directed
imagery. No stylesheet closes that gap. If the goal is App Store polish, this is
the largest remaining item and it is a content problem.

---

## Fix log (2026-12-08, same session)

| Finding | Status | Change |
|---|---|---|
| F1 feature card separation | **fixed** | Light `--bg` `#edf0f4` → `#e8ebf0`; `--tile-tint` → `var(--surface)`. The card was `#F8F6F5` (a 5% accent mix that read as dirty white); it is now white and separates from a ground 4% deeper. |
| F3 radii | **fixed** | 11 values → 4: 8 / 16 / 22 / pill (plus circles and 2px hairline bars). |
| F7 touch targets | **fixed** | Every interactive element now ≥44px. Transport, header icons, queue button, shelf arrows, text actions, footer link, primary CTA. Header grew 56 → 60px as a result. |
| F8 phantom ranks | **fixed** | `01`–`06` removed from Quick picks; grid retemplated to 3 columns. They were array order, not a ranking. |
| F9 competing accents | **fixed** | The "IN THE SPOTLIGHT" eyebrow moved from `--link` to `--ink-2`. The accent now marks only interactive things. |
| F2 49 shadows | **deferred, deliberate** | Apple ships almost no shadows, but this user has rejected "flat" seven times. Removing them would trade a written rule for a demonstrated preference. Shadows stay; the count can come down later by removing them from small controls only. |
| F5 quick-pick cards | **deferred** | Rows instead of cards would reduce weight, but the cards were added specifically to fix an earlier "flat" complaint. Do not revert without the user's call. |
| F6 identical section heads | **open** | Four sections still share one header module. Needs a decision about which section is primary. |

Verified after the fixes: 35 text nodes per theme, zero contrast failures
(light min 4.56:1, dark 4.73:1), zero targets under 44px, no clipping, no
horizontal overflow, no console errors.

**Not verified:** the dark-theme screenshot for this final state. The Browser
surface dropped repeatedly; dark is confirmed by computed style only
(`--bg #000`, feature card warm tint above it, all 44px targets).

### Scores after fixes

Spacing (21 values) is still the weakest category, and the copy art is still the
largest gap to App Store polish. Design Score moves **C+ → B**: separation,
radii, targets and accent discipline are resolved; spacing scale, section rhythm
and art direction are not.

---

## Second pass (same session)

**Desktop was genuinely broken.** Measuring the page inside a fixed 1280px iframe
(the Browser panel keeps flipping between 331 and 1246) found the dock overlapping
the player bar by 9px. My earlier fix had used `bottom:109px`, assuming an 81px
player at desktop; it is actually 102px. Corrected to 130px, and the queue popover
to 210px so it clears the dock. Measured again: 17px gap, no overlap.

Also fixed at desktop: five controls were still under 44px (player save 34,
prev/next 34, play 42, search field 38). All now 44.

**Spacing scale shipped.** 24 distinct values → 9 steps (4/8/12/16/20/24/32/48/64),
282 declarations remapped. Verified after: no clipped text, no horizontal overflow,
every target ≥44px, at both 406px and 1280px. Contrast unchanged (light 4.56, dark
4.73, zero failures).

## Still open

- **F6 section rhythm** — four identical `.tile-head` modules.
- **Desktop header is square and full-bleed** while mobile is a floating rounded
  card. The corners sit at the viewport edge so they are not visible as 90°
  corners, but it is inconsistent with the phone treatment.
- **Art direction** — the largest gap to App Store polish, and not a CSS problem.
- **Nothing committed** — git has no identity on this machine.
