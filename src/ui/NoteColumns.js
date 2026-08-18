/**
 * The columns.
 *
 * One column per note, its width proportional to that note's share of the
 * composition. Width is set as a grid `fr` inside a `minmax()`, so a note at 1%
 * still keeps a column wide enough to read its name while the space above that
 * floor stays honestly proportional.
 *
 * The order is fixed for the whole timeline: it is the dataset's own order,
 * which runs from the most volatile note to the longest-lasting one. Holding it
 * still means a note stays where you last saw it, and scrubbing the hours reads
 * as the weight of the composition travelling steadily from the left of the row
 * to the right. Re-sorting by share every hour showed the same numbers but made
 * them harder to follow, because nothing stayed where you left it.
 */

// Bento tiling. Cell height is a floor plus a share-proportional part; the grid
// uses 1px rows so a cell can span exactly the height it wants, and `dense`
// packing then closes the gaps a mixed set of heights would otherwise leave.
const CELL_FLOOR = 118;
const CELL_UNIT = 2.2;
const CELL_GAP = 10;

// Container width at which the stacked layout becomes a two-column bento.
const BENTO_MIN = 620;

export class NoteColumns {
  constructor(element, model, { onHover } = {}) {
    this.el = element;
    this.model = model;
    this.onHover = onHover;
    this.columns = new Map();
    this.order = null;
    // Fixed column per note for the tiled layout, chosen to stay balanced at
    // every stop so a tile never has to move between columns.
    this.split = model.balancedSplit(2);
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this._render();

    // Width alone decides band vs stacked, and the element is the same width in
    // both, so observing it cannot feed back into itself.
    new ResizeObserver(() => this.updateLayout()).observe(element);
  }

  /**
   * The narrowest a column may get.
   *
   * This floor decides how proportional the band can look: every pixel of it is
   * taken off the top before any share is distributed, so a floor sized to the
   * longest *name* leaves so little to divide that most columns end up
   * identical and the proportions stop reading.
   *
   * So it is sized to the longest **word** instead — names wrap onto a second
   * line — and never below what the image itself needs. Measured rather than
   * hard-coded, so a dataset with longer ingredient names still fits.
   */
  measureFloor() {
    const sample = this.el.querySelector('.note__name');
    const column = this.el.querySelector('.note');
    if (!sample || !column) return;

    // Measure against the band layout even when currently stacked. The stacked
    // rules use a different name size and drop the column's side padding, so
    // measuring in that state returns a smaller floor — which says the columns
    // fit, which switches back to the band, which measures a larger floor
    // again. Forcing one basis breaks that loop. Nothing paints in between, so
    // the class is safe to drop for the duration of the measurement.
    const wasStacked = this.el.classList.contains('is-stacked');
    this.el.classList.remove('is-stacked');

    const probe = sample.cloneNode(false);
    probe.style.cssText = 'position:absolute;visibility:hidden;white-space:pre;width:auto';
    this.el.appendChild(probe);
    const widest = this.model.notes
      .flatMap((note) => note.name.split(/\s+/))
      .reduce((max, word) => {
        probe.textContent = word;
        return Math.max(max, probe.getBoundingClientRect().width);
      }, 0);
    probe.remove();

    const style = getComputedStyle(column);
    const padding = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
    const figure = this.el.querySelector('.note__figure');
    const imageWidth = figure ? figure.getBoundingClientRect().width : 56;

    this.el.style.setProperty(
      '--col-min',
      `${Math.ceil(Math.max(widest, imageWidth) + padding + 6)}px`
    );

    if (wasStacked) this.el.classList.add('is-stacked');
    this.updateLayout();
  }

  /**
   * Band or stacked.
   *
   * Decided by whether the columns actually fit at their floor, not by a fixed
   * viewport breakpoint — the floor is measured from the data, so a fragrance
   * with more notes (or longer names) stacks sooner and one with fewer keeps
   * the band down to a narrower screen. A hardcoded breakpoint got this wrong
   * in both directions and let the band overflow the page.
   */
  updateLayout() {
    const floor = parseFloat(getComputedStyle(this.el).getPropertyValue('--col-min'));
    if (!floor) return;
    // Measured on the parent, not on the element itself: `.notes` carries side
    // borders in the band layout and none when stacked, and that 2px swing is
    // enough to make the decision flip back and forth at the boundary.
    const available = this.el.parentElement?.clientWidth ?? this.el.clientWidth;
    const before = this.el.className;
    const stacked = floor * this.model.notes.length > available;
    // Bento above the threshold, single metered column below it. Measured on
    // the container, not the viewport, so the section responds to the space it
    // is actually given — which is what makes the preview switcher faithful and
    // what it would need anyway to sit in a narrow column of a wider page.
    const bento = stacked && this.el.clientWidth >= BENTO_MIN;
    this.el.classList.toggle('is-stacked', stacked);
    this.el.classList.toggle('is-bento', bento);

    // Row spans only exist in the tiled layout, so a change of mode rewrites them.
    if (this.el.className !== before && this._lastState) {
      this.setState(this._lastState, this._lastProportions);
      // Band and stacked want different orders, so a mode change re-sorts.
      this.applyOrder(this._lastState);
      this.levelColumns();
    }
  }

  _render() {
    this.el.innerHTML = '';
    this.model.notes.forEach((note) => {
      const column = document.createElement('div');
      column.className = 'note';
      column.dataset.noteId = note.id;
      column.style.setProperty('--note-color', note.color);

      // A note with no botanical form gets an abstract mark rather than a
      // borrowed or invented photograph.
      //
      // The dataset holds root-relative paths, which Vite cannot rewrite because
      // they are plain runtime strings. Prefixing with BASE_URL is what keeps
      // them resolving when the site is served from a sub-path, as on Pages.
      const src = note.image?.startsWith('/')
        ? import.meta.env.BASE_URL.replace(/\/$/, '') + note.image
        : note.image;
      const figure = note.image
        ? `<img src="${src}" alt="" loading="lazy" decoding="async"
                style="${note.rotate ? `transform: rotate(${note.rotate}deg)` : ''}" />`
        : `<span class="note__mark" aria-hidden="true"></span>`;

      column.innerHTML = `
        <p class="note__name">${note.name}</p>
        <div class="note__figure">${figure}</div>
        <p class="note__value"><span data-value>0</span>%</p>
        <span class="note__meter" aria-hidden="true"><i></i></span>
      `;

      column.addEventListener('pointerenter', () => this.onHover?.(note.id));
      column.addEventListener('pointerleave', () => this.onHover?.(null));

      this.el.appendChild(column);
      this.columns.set(note.id, { column, value: column.querySelector('[data-value]') });
    });
  }

  /**
   * @param {object} state
   * @param {Map<string, number>|null} [proportions]  solved by the amCharts
   *        partition; the model's shares are used when it has no geometry yet.
   */
  setState(state, proportions) {
    this._lastState = state;
    this._lastProportions = proportions ?? null;
    // Written as a custom property rather than straight onto `grid-template-
    // columns`, so a media query can ignore it and stack the notes instead. An
    // inline style would win over the stylesheet and the mobile layout could
    // never take over.
    this.el.style.setProperty(
      '--tracks',
      this.model.notes
        .map((note) => {
          const share = proportions?.get(note.id) ?? state.shares.get(note.id) ?? 0;
          // Guard the fr against zero so a vanished note collapses to the floor
          // rather than to nothing.
          return `minmax(var(--col-min), ${Math.max(share, 0.001).toFixed(4)}fr)`;
        })
        .join(' ')
    );

    const tiled = this.el.classList.contains('is-bento');

    this.columns.forEach((entry, id) => {
      const share = state.shares.get(id) ?? 0;
      entry.value.textContent = Math.round(share);
      entry.column.classList.toggle('is-trace', share < 1.5);
      // Drives the cell's size when the notes are stacked and a column's width
      // can no longer carry the proportion itself.
      entry.column.style.setProperty('--share', share.toFixed(3));

      // Row span has to be an integer, which CSS cannot derive from a custom
      // property — so the tiling is computed here and the band clears it again.
      if (tiled) {
        entry.baseSpan = Math.round(CELL_FLOOR + share * CELL_UNIT + CELL_GAP);
        entry.column.style.gridRowEnd = `span ${entry.baseSpan}`;
        // Pinned, not packed. Left to place tiles itself the grid re-solves as
        // the heights change and flips one into the other column partway
        // through a transition — a jump with no meaning behind it.
        entry.column.style.gridColumn = String((this.split.get(id) ?? 0) + 1);
      } else {
        // Band and metered-rows both size themselves; spans would fight them.
        entry.baseSpan = 0;
        entry.column.style.gridRowEnd = '';
        entry.column.style.gridColumn = '';
      }
    });

    // Level on every frame, not only once the values settle. Levelling only at
    // the end meant the tiles sat ragged for the whole transition and then
    // snapped up to 6px into place on the last frame — a visible jolt at the end
    // of every hour switch. It costs one layout read per frame, which measures
    // well under a tenth of a millisecond.
    if (tiled) this.levelColumns();
  }

  /**
   * Close the columns level.
   *
   * Cell heights come from the data, so the columns rarely total the same and
   * the block ends ragged. The slack is spread across every cell in the short
   * column as a uniform scale, rather than dumped into its last tile — dumping
   * it inflated one cell by a third and left a 4% note taller than a 15% one,
   * which inverts the very thing the height is there to show. Scaling keeps the
   * ranking inside each column exact; only the pixels-per-percent differs
   * between columns, and only by the few percent they were out by.
   *
   * Called from `setState`, so the columns are level on every frame of a
   * transition rather than snapping into place on the last one.
   */
  levelColumns() {
    if (!this.el.classList.contains('is-bento')) return;

    const entries = [...this.columns.values()].filter((entry) => entry.baseSpan > 0);
    if (entries.length < 2) return;

    // Reset to true heights first, so repeated calls do not accumulate.
    entries.forEach((entry) => {
      entry.column.style.gridRowEnd = `span ${entry.baseSpan}`;
    });

    // Group by the column each cell actually landed in.
    const columns = new Map();
    entries.forEach((entry) => {
      const key = Math.round(entry.column.getBoundingClientRect().left);
      if (!columns.has(key)) columns.set(key, []);
      columns.get(key).push(entry);
    });
    if (columns.size < 2) return;

    const totals = [...columns.values()].map((group) =>
      group.reduce((sum, entry) => sum + entry.baseSpan, 0)
    );
    const target = Math.max(...totals);

    columns.forEach((group) => {
      const total = group.reduce((sum, entry) => sum + entry.baseSpan, 0);
      if (total >= target) return;
      const scale = target / total;
      let used = 0;
      group.forEach((entry, index) => {
        const span =
          index === group.length - 1
            ? target - used // absorb rounding so the column lands exactly
            : Math.round(entry.baseSpan * scale);
        used += span;
        entry.column.style.gridRowEnd = `span ${span}`;
      });
    });
  }

  /**
   * Order the notes.
   *
   * Only the single narrow column ranks them, strongest first: it is a list,
   * and a list is more useful ranked. The band and the bento both hold the
   * dataset's own order — most volatile to longest lasting — because both are
   * arrangements the eye reads spatially, and holding them still lets one note
   * be followed across the hours instead of being hunted for after every jump.
   *
   * The ranked column is therefore also the only one that ever reorders, and it
   * animates: each row slides from where it was to where it now is.
   */
  applyOrder(state) {
    const ranked =
      this.el.classList.contains('is-stacked') && !this.el.classList.contains('is-bento');
    const next = ranked
      ? state.ranking.map((entry) => entry.note.id)
      : this.model.notes.map((note) => note.id);

    if (this.order && this.order.join() === next.join()) return;

    const animate = ranked && !this.reducedMotion;
    const before = animate ? this._measure() : null;

    this.order = next;
    next.forEach((id) => this.el.appendChild(this.columns.get(id).column));
    if (this._lastState) this.setState(this._lastState, this._lastProportions);

    if (before) this._flip(before);
  }

  _measure() {
    const positions = new Map();
    this.columns.forEach(({ column }, id) => {
      const rect = column.getBoundingClientRect();
      positions.set(id, { x: rect.left, y: rect.top });
    });
    return positions;
  }

  /** FLIP: each row slides from where it was to where it now is. */
  _flip(before) {
    this.columns.forEach(({ column }, id) => {
      const from = before.get(id);
      const rect = column.getBoundingClientRect();
      const dx = from.x - rect.left;
      const dy = from.y - rect.top;
      if (!dx && !dy) return;
      column.animate(
        [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0, 0)' }],
        { duration: 620, easing: 'cubic-bezier(0.2, 0.9, 0.25, 1)' }
      );
    });
  }

  setHovered(noteId) {
    this.el.classList.toggle('has-hover', Boolean(noteId));
    this.columns.forEach(({ column }, id) =>
      column.classList.toggle('is-hovered', id === noteId)
    );
  }
}
