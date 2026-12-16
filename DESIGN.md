# Synopsify – design language

## Concept
**A scholar's collation table, not a dashboard.** Synopsify is a sibling of Love at First Cite. Both are
reading rooms (warm paper, a serif for the texts, a clear sans for the chrome), but this one is about
*laying witnesses side by side*. The page has one hero, the synopsis table. Everything else (inputs,
tabs, notices) is quiet and sits around it.

- **Ink:** a deep *collator's indigo* (`#34417a`) for actions, links, focus and the base witness.
  It is cooler than Love at First Cite's teal, and it belongs to the same family as the Excel
  unit-label blue (`#D9E1F2`), so the table and the chrome agree.
- **Accent:** *ochre* (`#94500f`, mark tone `#c0601a`): the colour of a reading that differs. It is
  the deeper version of the variant fill (`#FCE4D6`), and it marks the variant cell in the logo,
  the dotted underline under variant words, and the deviating-sigla row. It is never used for errors.
  Errors use a separate red (`--danger`).
- **The mark:** a tiny collation table. There are three witnesses (rows) of three words (columns),
  set right-aligned like Hebrew so the columns line up on their right edge. One word is a variant
  (ochre) and one is absent (a hairline dash). It sits on a 3-unit grid of a 48-unit viewBox, so it is
  pixel-crisp at 16, 32 and 48 px. It has no text.
- No gradients, no glow. Two textures carry meaning: a faint diagonal hatch on lacunae (damaged text),
  and a ghost grid in the empty state.

## Color tokens (`src/styles.css`, `:root`)
| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#f4f2ec` | `#13151c` | page |
| `--surface` | `#fffefa` | `#1b1e27` | panels, controls, plain cells |
| `--surface-sunk` | `#efece4` | `#161921` | wells, footer, header rows |
| `--border` / `--border-strong` | `#dcd6c9` / `#948b76` | `#2d3240` / `#6a7187` | hairlines / control outlines (≥ 3:1) |
| `--text` | `#1d2030` | `#e8e6df` | body |
| `--text-muted` | `#565c6c` | `#a7abb8` | hints, labels |
| `--ink` / `--ink-hover` | `#34417a` / `#27325f` | `#9fb0ec` / `#bac7f3` | primary, links, base witness |
| `--ink-soft` | `#e6e9f4` | `#232a44` | hover wash, info notice |
| `--on-ink` | `#ffffff` | `#121628` | text on `--ink` |
| `--accent` / `--accent-soft` | `#94500f` / `#fbeadb` | `#e6a45e` / `#3a2a1a` | variant reading text, collab card |
| `--accent-mark` | `#c0601a` | `#e6a45e` | graphics only: logo cell, variant underline |
| `--danger` / `--danger-soft` | `#a8323c` / `#f8e5e5` | `#ef8f98` / `#3a2226` | error toast, bug card, error notice |
| `--warn-text` / `--warn-bg` / `--warn-border` | `#6c4800` / `#fbf1d8` / `#e3c47e` | `#f0c56c` / `#2c2615` / `#6b5520` | warnings (possible typo, unreproducible transcription) |
| `--focus` | `#4a5ca8` | `#aab9f2` | focus ring |

### Synopsis cell states
Light values match the Excel export, so what is on screen and in the `.xlsx` is the same.
| Token | Light | Dark | Excel | Use |
|---|---|---|---|---|
| `--cell-bg` / `--cell-text` | = surface / text | = surface / text | – | agreeing word |
| `--cell-variant-bg` / `--cell-variant-text` | `#fce4d6` / `#1d2030` | `#4a2f1c` / `#f1ebe2` | FCE4D6 | variant vs. base |
| `--cell-variant-mark` | = accent-mark | = accent-mark | – | dotted underline (non-colour cue) |
| `--cell-absent-bg` / `--cell-absent-text` | `#ededed` / `#5f5f5f` | `#262830` / `#9a9ca6` | EDEDED | absent word, "—" |
| `--cell-lacuna-bg` / `--cell-lacuna-text` | `#ddebf7` / `#1d2a3d` | `#1e3247` / `#d6e6f5` | DDEBF7 | lacuna, merged cell, hatched |
| `--cell-lacuna-hatch` | 7 % of lacuna text | 7 % of lacuna text | – | diagonal hatch |
| `--cell-bracket-text` | `#5d6270` | `#a3a8b6` | – | supplementary-line words (italic) |
| `--cell-base-bg` | `#f3f4fa` | `#1f2333` | – | base witness row |
| `--unit-bg` / `--unit-text` | `#d9e1f2` / `#1f2a4d` | `#263150` / `#dde4f7` | D9E1F2 | unit-label row |
| `--nums-bg` / `--nums-text` | = surface-sunk / muted | same | – | slot-number row |
| `--diff-bg` / `--diff-text` | = surface-sunk / `#8a4a0e` | = surface-sunk / `#e6a45e` | – | deviating-sigla row |
| `--rule` | `#dcd6c9` | `#2c3140` | – | cell hairlines |
| `--rule-unit` | `#3a3f52` | `#8a91a8` | thick | end of a syntactic unit |
| `--hover-wash` / `--row-wash` | indigo 9 % / 4 % | indigo-light 12 % / 5 % | – | column / row hover |
| `--group-1..4` / `--on-group` | `#44546a` `#7b5c3e` `#3e6b5c` `#6b3e5c` / `#fff` | same | 44546A 7B5C3E 3E6B5C 6B3E5C | witness-group labels |

Dark values switch automatically via `prefers-color-scheme: dark`. Dark cell fills are the same hues,
deep and low-chroma, so a wide table stays calm at night.

### Measured contrast (WCAG 2.x)
| Pair | Light | Dark |
|---|---|---|
| text / surface | 15.99 | 13.33 |
| text / bg | 14.41 | 14.60 |
| muted / surface | 6.62 | 7.26 |
| muted / sunk (nums row, footer) | 5.66 | 7.66 |
| ink / surface (links, secondary buttons) | 9.53 | 7.84 |
| on-ink / ink (primary button) | 9.62 | 8.45 |
| ink / ink-soft | 7.94 | 6.66 |
| accent / surface (variant reading) | 6.10 | 7.80 |
| danger text on toast | 6.59 | 8.03 |
| warn text / warn bg | 7.28 | 9.25 |
| **variant** text / variant fill | 13.22 | 10.34 |
| variant underline mark / variant fill (graphic, ≥ 3) | 3.49 | 5.74 |
| **absent** text / absent fill | 5.45 | 5.38 |
| **lacuna** text / lacuna fill | 11.92 | 10.29 |
| **bracket** text / surface | 6.04 | 7.00 |
| bracket text / variant fill (both states) | 4.99 | 5.15 |
| **base** row text / base fill | 14.70 | 12.49 |
| ink (base name) / base fill | 8.76 | 7.35 |
| **unit** text / unit fill | 10.69 | 10.08 |
| diff text / sunk | 5.80 | 8.23 |
| unit-end rule / surface (graphic) | 10.34 | 5.31 |
| control border / surface (graphic) | 3.35 | 3.43 |
| white / group 1–4 | 7.71 · 6.10 · 6.07 · 8.51 | same |

The pastel fills themselves are only 1.2–1.4:1 against plain cells. They are a reading aid, not the
only cue. Each state also has a cue that does not depend on colour: variants have a dotted ochre
underline, absent words show "—", lacunae have a hatch and their own `<…>` text, bracket words are
italic, unit ends have a 3 px rule.

## Typography
- **UI:** Assistant (Hebrew + Latin) → Segoe UI, Arial Hebrew, Arial, system-ui.
- **Witness text (`--font-text`):** Frank Ruhl Libre first, because the texts are Hebrew, then Source
  Serif 4, David Libre, David, Times New Roman.
- **Display (`--font-display`):** Source Serif 4 for the Latin wordmark "Synopsify".
- Loaded via one Google Fonts `<link>` with `display=swap` (same families as Love at First Cite).
- Scale (rem): 0.75 · 0.8125 · 0.9375 · **1.0625 (UI base)** · **1.125 (Hebrew text)** · 1.25 · 1.625 · 2.125.
  UI line-height 1.5, witness textareas 1.8, table cells 1.45 (1.3 compact).
- Field labels are uppercase and tracked in English, and plain and slightly larger in Hebrew.
- Hebrew has no true italic. Bracket words get a synthetic oblique *and* a muted colour, so they read
  as different even where the slant is weak.

## Spacing & shape
- Spacing on a 4 px grid: `--sp-1..7` = 4, 8, 12, 16, 24, 32, 48 px.
- Radii: `--r-xs` 3 (legend swatches), `--r-sm` 6, `--r-md` 10 (controls, table scrollers),
  `--r-lg` 14 (panels, witness cards), `--r-pill`.
- Controls are at least 44 px (`--control-h`), including tabs, menu items and the density checkbox row.
- Table cells are square-cornered. A table is a grid, not a set of cards.
- Synopsis metrics are variables so density is one class: `--syn-fs`, `--syn-pad-b`, `--syn-pad-i`,
  `--syn-units-h`, `--syn-name-w`, `--syn-group-w`, `--syn-unit-border`.

## Components
- **Header:** mark (2.75 rem) + wordmark (Latin, `lang="en" dir="ltr"`) + tagline. `.lang-toggle` is a ghost button.
- **Buttons:** `.btn-primary` (indigo fill, one per area), `.btn-secondary`, `.btn-ghost`, `.btn-icon`
  (round 44 px; inside a witness card it turns red on hover, because there it removes the witness).
- **Witness card** (`.witness-card` in `.witness-list`): its head holds the name (grows), the siglum
  (4.5 rem, serif, centred), the group (9 rem), a "base witness" radio (`.witness-base`) and the remove
  button pushed to the end. Below it is `.witness-text`, a serif RTL textarea on a sunk well. A 4 px
  inline-start stripe shows the group colour (`data-group="1..4"`). The base card gets an indigo
  outline, through `.is-base` or automatically via `:has(input:checked)`. `.add-witness` is a full-width
  dashed button.
- **Bulk paste** (`.bulk-paste`): the same well, 20 rem tall, `unicode-bidi: plaintext` so Latin name
  lines and Hebrew text lines each take their own direction.
- **Tabs:** underline tabs. `[aria-selected="true"]` gets ink text and a 3 px ink underline.
- **Stats:** pill chips with tabular numbers, the figure in `<strong>`.
- **Notice:** `.notice` (info, indigo wash), `.notice--warn`, `.notice--error`. Optional `.notice__body`,
  `.notice__title`, leading `.icon`.
- **Legend:** `.legend__item` with a `.legend__swatch--{variant|absent|lacuna|bracket|unit-end|unit|base|diff}`.
  An empty swatch draws its own sample glyph ("—", "<…>", "[א]").
- **Synopsis table** (`.synopsis-scroll` > `table.synopsis`):
  - `border-collapse: separate` (collapsed borders vanish on sticky cells). Each cell draws its own
    block-end and inline-end hairline.
  - `th.syn-name` is sticky on the inline-start side (right in RTL), 10 rem wide, and wraps. A
    `.syn-siglum` span shows the siglum muted.
  - Optional `th.syn-group` column before it, sticky at 0. Add `.has-groups` to the table so the names
    stick after it. The group colour comes from `data-group`.
  - `tr.syn-units th.syn-unit` is sticky at the top (fixed height `--syn-units-h`, no wrapping) and
    always closes with the thick unit rule. `tr.syn-nums td` sticks just below it.
  - Corner cells (the name/group cells in those rows, or a `.syn-corner`) stick on both axes, z-index 5.
  - `td.syn-cell`: centred, no wrapping, Hebrew serif. Modifiers: `.is-variant`, `.is-absent`,
    `.is-lacuna` (use `colspan` for merged lacunae; content is isolated), `.is-bracket`, `.is-unit-end`
    (`border-inline-end`, so it lands on the **left** in RTL, which is where a unit ends), `.is-base`
    (or `tr.is-base`).
  - `tr.syn-diff td`: small bold ochre sigla. The row sticks to the **bottom** of the scroller.
  - Hover: the row wash is pure CSS. JS adds `.is-hover-col` to every cell of a column, including the
    number and unit cells, for a crosshair. Washes are background-image overlays, so state fills stay visible.
  - `.synopsis.is-compact`: 15 px text, 2/5 px padding, a narrower name column, a 2 px unit rule.
- **Units view** (`.units-view`): first column is the unit letter (unit fill, sticky), then one column
  per witness (serif, wraps at 24 rem). Accepts the same `.is-*` state classes and `<mark>` for inline variants.
- **Variants list** (`.variants-list`): columns are unit no. · unit · base reading · variant reading
  · witness. Readings are in serif, the variant reading in accent. `tr.is-unit-start` draws a rule
  between units.
- **Toast:** an inverted pill, bottom centre. `.toast-error` uses `--danger`.
- **Empty state:** a ghost collation grid behind a faded logo mark, a serif title and a hint.
- **Footer:** the same contact cards and mail menu as Love at First Cite. The bug card is red, the
  collaboration card is ochre.

## RTL / LTR
- Only logical properties (`inset-inline-start`, `border-inline-end`, `padding-inline`, `text-align: start`),
  so `<html dir="rtl">` mirrors everything. The one exception is the select chevron, which uses physical
  borders so it does not mirror.
- Hebrew is the default: `index.html` ships `lang="he" dir="rtl"`, and the pre-paint script switches to
  LTR only when `localStorage('ui-lang') === 'en'`.
- The synopsis table is always RTL (`dir="rtl"` on the table or scroller), whatever the UI language.
  Rabbinic texts run right to left, so the witness names stick on the right and units end on the left.
- The brand name is always Latin (`lang="en" dir="ltr"`). Lacuna markers like `<...>` sit in an
  isolated LTR run (`<bdi dir="ltr">`).

## Accessibility
- Contrast: see the table above. All text is ≥ 4.5:1 (most ≥ 6:1). Control borders and state marks are ≥ 3:1.
- 3 px `--focus` outline on every focusable element via `:focus-visible`. Text fields use a 3 px halo.
  Give the scroller `tabindex="0"` and a label so keyboard users can scroll it.
- Cell states never rely on colour alone (see above). Expose the state to screen readers too: a
  `title` or visually hidden text such as "חסר", "פגום".
- Witness names are `th scope="row"`, unit labels are `th scope="colgroup"`.
- `prefers-reduced-motion` removes transitions. `forced-colors` restores borders, keeps the unit rules,
  turns the variant underline solid in `Highlight`, and dashes lacunae.
- 44 px touch targets.

## Layout & print
- Max width 76 rem for the input area. The results section may use `.wrap--wide` (120 rem). The
  table scroller is capped at `min(78vh, 56rem)` high so the sticky headers do their job.
- Mobile (≤ 800 px): narrower name and group columns, one-column footer. ≤ 520 px: the witness name takes
  a full line, and tabs and toolbar buttons stretch.
- Print: landscape, 10 mm margins. Chrome, inputs, tabs and toolbars are hidden (also `.no-print`).
  Fills print (`print-color-adjust: exact`) and sticky positioning is switched off. A table wider than
  the page is clipped by the browser. The Excel export is the real deliverable for full synopses, and
  print is for short passages.
