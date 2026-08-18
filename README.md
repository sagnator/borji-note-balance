# Borji — Note Balance Over Time

An interactive section showing how a fragrance's composition redistributes over
the hours after it is applied. Pick an hour and every note's share changes; the
columns re-proportion and re-sort to match.

```bash
npm install
npm run dev      # http://localhost:5184
npm run build
```

`?hour=4` in the URL opens the section at a given stop.

## Architecture

Data flows one way. Nothing below the controller writes back up.

```
data/fragrance.js       the dataset — the only file you edit per product
        │
FragranceModel          validation, normalisation to 100%, interpolation
        │
TimelineController      the playhead: eased transitions, per-frame state
        │
CompositionBands        amCharts 5 Partition — proportional geometry
        │
NoteColumns             the rendering of that geometry
        └── TimeSelector, Ticker
```

## Live

<https://sagnator.github.io/borji-note-balance/> — the device switcher is on by
default on this review build (`?preview=off` hides it); add `?tune` for the
typography panel. The client hand-off build has the switcher module removed
outright rather than merely switched off.

Deployed by `.github/workflows/deploy.yml` on every push to `main`. Vite's `base`
switches to the repository sub-path only when `GITHUB_ACTIONS` is set, so local
development still runs at the root. Note that the note images are root-relative
strings in the dataset, which Vite cannot rewrite — `NoteColumns` prefixes them
with `BASE_URL` at render time so they resolve under the sub-path.

### Where amCharts sits

`am5hierarchy.Partition` is this design's quantitative primitive: it divides one
extent among the notes in proportion to their values, which is exactly what the
column band is. The chart solves that division and `NoteColumns` renders it, so
the same data model stays able to drive a conventional amCharts visualisation
without anything else changing.

Note the orientation. A *horizontal* partition is an icicle running
left-to-right — each depth gets a column and siblings stack down it, so every
sibling is the same width and value lands in the height. The default vertical
orientation is the one that lays siblings across the extent with width
proportional to value.

The partition **does** set the column widths. Getting there took one fix: its
layout normally solves on amCharts' next animation frame, so reading it back
immediately returned the *previous* hour's geometry and silently froze every
column. `CompositionBands.applyState()` therefore forces a synchronous solve
after writing the values, and `readProportions()` returns null if the layout has
no geometry yet, in which case the caller falls back to the model's shares —
which the partition only ever agrees with.

### Column widths and order

Each column is a grid `minmax(var(--col-min), <share>fr)`. Above the floor the
width is honestly proportional; the floor keeps a 1% note wide enough to read
its own name. That floor is *measured* from the longest rendered note name
rather than hard-coded, so a fragrance with longer ingredient names still reads
instead of ellipsing.

Order depends on the layout, because the two read differently.

The **band** keeps the dataset's own order, most volatile to longest lasting. It
is a row, not a list: holding it still lets the eye follow one note across the
hours, and gives the section its clearest reading — the weight of the
composition visibly travels from the left of the row to the right as the hours
pass.

The **bento** holds that same order, for the same reason — it is an arrangement
read spatially, and a tile that moves every hour has to be hunted for rather
than followed.

The **single narrow column** ranks it, strongest note first. That one is a list,
and a list is more useful ranked. It is therefore the only layout that ever
reorders, and it animates: each row slides from where it was to where it now is.
Re-sorting happens on settle rather than per frame, so a note overtaking another
mid-transition does not swap rows repeatedly on the way through.

### Surviving a suspended clock

Some embedded contexts (preview panes, webviews) report `document.hidden` for a
page the user is plainly looking at, and suspend `requestAnimationFrame` with
it. Every rAF-driven transition would sit there forever. `TimelineController`
therefore arms a timer alongside each tween: if the animation has not finished
by the time it should have, the playhead lands on its target anyway. Losing the
in-between motion is acceptable; ignoring the interaction is not.

## Swapping the fragrance

Edit `src/data/fragrance.js`. Nothing else names an ingredient or an hour.
Changing the dataset changes the notes, their imagery, the colours, the copy,
the timeline stops, the column floor and the accessible descriptions.

`phase` is metadata only — it groups nothing visually, and exists so the
caption can name whichever part of the composition currently leads ("At 10
Hours Base Notes Leads"). Ties break toward the later phase.

`image` is optional. A note that omits it renders as a soft mark in its family
colour rather than borrowing a photograph of something it is not — useful for a
synthetic or abstract accord. Every note in the sample dataset now carries
imagery, so that path is unused here but still supported.

The model validates on construction and throws on a malformed dataset: unknown
family, a missing value row, a row whose length does not match the timeline, or
a negative or non-finite value. Rows need not sum to 100 — each stop is
normalised.

## Responsive behaviour

The section has two layouts, and which one runs is decided by whether the
columns actually **fit** — not by a viewport breakpoint.

`NoteColumns.updateLayout()` compares the measured column floor times the number
of notes against the available width, and adds `.is-stacked` when they no longer
fit. That matters because the floor is derived from the data: a fragrance with
more notes, or longer ingredient names, stacks on a wider screen than one with
fewer. A fixed breakpoint got this wrong in both directions — at 820px the band
was still trying to lay out eight 99px columns in 752px and pushed the whole
page into a horizontal scroll.

- **Band** — columns side by side, width proportional to share.
- **Bento** (stacked, 620px and up) — two columns of tiles, each holding the
  same row as above. A tile is the same width as its neighbour, so the share
  lives in the tile's **height**. Plain white with a hairline border, no fills.
  The grid uses 1px rows so a tile can span exactly the height it wants, and
  `dense` packing tiles them.

  Each tile carries an explicit `grid-column`, chosen by
  `FragranceModel.balancedSplit()`. Left to pack them itself the grid re-solves
  as the values change and flips a tile into the other column partway through a
  transition, which is a jump with no meaning behind it. The split is picked once
  and picked to hold at *every* stop rather than just the first — for the sample
  dataset the columns stay within 8 points of each other across the whole
  timeline — so a tile never has to move. `dense` still closes vertical gaps, but
  only within a tile's own column.

  `levelColumns()` then closes the columns on the same line. The slack goes in
  as a uniform scale across every tile in the short column, not into its last
  tile: dumping it there inflated one cell by a third and left a 4% note taller
  than a 15% one, inverting the very thing height is there to show. Scaling
  keeps the ranking inside each column exact; only the pixels-per-percent
  differs between columns, by the few percent they were out by. It runs on
  settle, not per frame, because it forces a synchronous layout read.

  Three columns were tried on wider screens and packed worse — 100px of rag
  against 40px at two — so it stays at two.

- **Metered rows** (stacked, below 620px) — one note per row: name, ingredient,
  percentage, with a meter beneath carrying the share. The meter doubles as the
  rule between rows, which is why those rows have no borders. Row spans are not
  used here; only the bento tiles them.

A subtlety worth keeping: `measureFloor()` always measures against the **band**
layout, even when currently stacked. The stacked rules use a different name size
and drop the column's side padding, so measuring in that state returns a smaller
floor (92px rather than 106px) — which says the columns fit, which switches back
to the band, which measures the larger floor again. Pinning one basis breaks the
loop. The fit test also measures the parent rather than `.notes` itself, whose
side borders exist in one layout and not the other.

The hour stops and the tick meter are fluid at every width: the stops divide the
container equally, and the meter derives its tick count from the space it has,
so the marks keep their spacing instead of being stretched. Below 760px the
stops also grow to a 40px tap target.

`grid-template-columns` is written to a `--tracks` custom property rather than
straight onto the element, because an inline style would beat the stylesheet and
the stacked layout could never take over.

## Previewing devices

Add `?preview` for a Mobile / Tablet / Desktop switcher, with a live readout of
the width the section is actually getting:

```
http://localhost:5184/?preview
```

It constrains the section rather than the window, which only works because the
layout keys off its **container's** width — the band/bento/rows decision is
measured in `NoteColumns.updateLayout()`, and the remaining breakpoint is a
`@container` query, not `@media`. The section's inline padding uses `cqi` for
the same reason: with `vw` a 390px preview would be padded as though it were on
a 1400px screen.

That container-relative sizing is worth having regardless of the switcher — it
means the section can sit in a narrow column of a wider page and lay itself out
correctly, which a viewport-driven version could not.

Like `?tune`, the panel is a separate chunk that only loads when the flag is
present.

## Tuning the type

Every size and tracking resolves through a custom property on `:root`, so the
whole scale can be driven from one place. Add `?tune` to the URL for a live
control panel:

```
http://localhost:5184/?tune
```

Sliders for the section title, caption, hour labels, ingredient names and
percentages, plus a tabular/proportional figures toggle. Changes apply
immediately and persist in localStorage. **Copy CSS** puts the current values on
the clipboard as a `:root` block ready to paste into `styles.css` to make them
permanent; **Reset** returns to whatever that file says.

The panel only loads when `?tune` is present — it is a separate chunk, so it
costs visitors nothing.

Note that changing name size or tracking also moves the column floor (the floor
is measured from the longest word), so the proportional spread shifts with it.
The panel re-measures on every change.

## Accessibility

- Timeline stops are real buttons carrying `aria-pressed` and a spoken label
  ("4 hours after application").
- The caption under the columns *is* the live region, so what a screen reader
  hears and what the page shows are the same sentence, with no hidden second
  copy to drift out of sync. It only writes when the text actually changes —
  a live region rewritten every frame is unusable.
- The tick meter is decorative and hidden from assistive technology; the
  percentages are real text in the columns.
- `prefers-reduced-motion` removes transition time and the FLIP reordering.

## Assets

Ingredient cutouts live in `public/notes`, downscaled to 224px (they arrived at
1024px, ~6.8 MB total, for a 56px slot — now 412 KB).

PP Neue Montreal is the only face in use — title, tagline, hour labels,
ingredient names and percentages all set in it. BeauSite Classic set the
percentages at one point and its file is still in `public/fonts`, but nothing
references it; re-adding it means one `@font-face` block and one
`font-family`.

Note that the source mock's image labels were shuffled: its "jasmine" is a
freesia, and its "white musk" is a jasmine. They are mapped correctly here.
