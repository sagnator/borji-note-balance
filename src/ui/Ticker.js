/**
 * The time meter.
 *
 * A ruler of hairlines that fills as the timeline advances. Tick count is
 * derived from the available width rather than fixed, so the marks keep their
 * spacing and stay exactly one pixel at any viewport instead of being stretched
 * by the SVG.
 *
 * The leading edge is drawn in a mid tone for the last couple of ticks, which
 * gives the fill a soft head rather than a hard stop.
 */

const SPACING = 13;
const HEIGHT = 14;
const LEAD = 2;

export class Ticker {
  constructor(element, model, controller) {
    this.el = element;
    this.model = model;
    this.count = 0;

    this.el.setAttribute('aria-hidden', 'true');
    this._build();
    controller.subscribe((state) => this._sync(state));

    new ResizeObserver(() => {
      if (this._build()) this._sync(this._last);
    }).observe(element);
  }

  /** @returns {boolean} whether the tick set was rebuilt */
  _build() {
    const width = this.el.clientWidth;
    if (width < 1) return false;
    const count = Math.max(2, Math.floor(width / SPACING) + 1);
    if (count === this.count) return false;

    this.count = count;
    const gap = count > 1 ? (width - 1) / (count - 1) : 0;
    this.el.innerHTML = `
      <svg width="${width}" height="${HEIGHT}" viewBox="0 0 ${width} ${HEIGHT}" fill="none">
        ${Array.from({ length: count }, (_, i) => {
          const x = (i * gap + 0.5).toFixed(2);
          return `<line x1="${x}" x2="${x}" y1="0" y2="${HEIGHT}" stroke-width="1" />`;
        }).join('')}
      </svg>
    `;
    this.ticks = [...this.el.querySelectorAll('line')];
    return true;
  }

  _sync(state) {
    this._last = state;
    if (!this.ticks) return;
    // Continuous, so dragging the timeline fills the meter smoothly rather than
    // jumping a fifth at a time.
    const progress = (state.position + 1) / (this.model.lastPosition + 1);
    const filled = Math.round(progress * this.count);
    this.ticks.forEach((tick, i) => {
      const state = i < filled - LEAD ? 'on' : i < filled ? 'lead' : 'off';
      if (tick.dataset.state !== state) tick.dataset.state = state;
    });
  }
}
