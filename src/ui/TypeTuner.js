/**
 * Live typography controls.
 *
 * Every size and tracking in the section resolves through a custom property, so
 * this panel just writes those properties on `:root` and the whole thing
 * re-renders. Values persist to localStorage, and "Copy CSS" emits a block that
 * can be pasted straight back into `styles.css` to make a setting permanent.
 *
 * Off by default. Add `?tune` to the URL to bring it up, so it can be used
 * against any build without shipping a control panel to visitors.
 */

const STORAGE_KEY = 'borji.type';

const FIELDS = [
  { group: 'Section title',    prop: '--title-size',      label: 'Size',      min: 8,  max: 28, step: 0.5, unit: 'px' },
  { group: 'Section title',    prop: '--title-track',     label: 'Tracking',  min: -0.05, max: 0.4, step: 0.005, unit: 'em' },
  { group: 'Caption',          prop: '--caption-size',    label: 'Size',      min: 10, max: 28, step: 0.5, unit: 'px' },
  { group: 'Caption',          prop: '--caption-track',   label: 'Tracking',  min: -0.05, max: 0.3, step: 0.005, unit: 'em' },
  { group: 'Hour label',       prop: '--hour-size',       label: 'Size',      min: 7,  max: 20, step: 0.5, unit: 'px' },
  { group: 'Hour label',       prop: '--hour-track',      label: 'Tracking',  min: -0.05, max: 0.4, step: 0.005, unit: 'em' },
  { group: 'Ingredient name',  prop: '--name-size',       label: 'Size',      min: 7,  max: 20, step: 0.5, unit: 'px' },
  { group: 'Ingredient name',  prop: '--name-track',      label: 'Tracking',  min: -0.05, max: 0.4, step: 0.005, unit: 'em' },
  { group: 'Percentage',       prop: '--value-size',      label: 'Size',      min: 12, max: 64, step: 1, unit: 'px' },
  { group: 'Percentage',       prop: '--value-track',     label: 'Tracking',  min: -0.12, max: 0.2, step: 0.005, unit: 'em' }
];

export class TypeTuner {
  /** @param {() => void} onChange  called after any value changes */
  constructor({ onChange } = {}) {
    this.onChange = onChange;
    this.defaults = {};
    const root = getComputedStyle(document.documentElement);
    FIELDS.forEach(({ prop }) => {
      this.defaults[prop] = root.getPropertyValue(prop).trim();
    });
    this.defaults['--value-figures'] = root.getPropertyValue('--value-figures').trim();

    this._render();
    this._restore();
  }

  _render() {
    const panel = document.createElement('aside');
    panel.className = 'tuner';
    panel.setAttribute('aria-label', 'Typography controls');

    const groups = [...new Set(FIELDS.map((f) => f.group))];
    panel.innerHTML = `
      <header class="tuner__head">
        <span>Typography</span>
        <button type="button" class="tuner__collapse" aria-expanded="true" title="Collapse">–</button>
      </header>
      <div class="tuner__body">
        ${groups
          .map(
            (group) => `
          <section class="tuner__group">
            <h4>${group}</h4>
            ${FIELDS.filter((f) => f.group === group)
              .map(
                (f) => `
              <label class="tuner__row" data-prop="${f.prop}">
                <span class="tuner__label">${f.label}</span>
                <input type="range" min="${f.min}" max="${f.max}" step="${f.step}" data-unit="${f.unit}" />
                <output></output>
              </label>`
              )
              .join('')}
          </section>`
          )
          .join('')}
        <section class="tuner__group">
          <h4>Figures</h4>
          <label class="tuner__toggle">
            <input type="checkbox" data-figures checked />
            <span>Tabular (equal-width digits)</span>
          </label>
        </section>
        <div class="tuner__actions">
          <button type="button" data-copy>Copy CSS</button>
          <button type="button" data-reset>Reset</button>
        </div>
        <p class="tuner__note" role="status" aria-live="polite"></p>
      </div>
    `;
    document.body.appendChild(panel);
    this.panel = panel;
    this.note = panel.querySelector('.tuner__note');

    // Sliders
    this.inputs = new Map();
    FIELDS.forEach((field) => {
      const row = panel.querySelector(`[data-prop="${field.prop}"]`);
      const input = row.querySelector('input');
      const output = row.querySelector('output');
      this.inputs.set(field.prop, { field, input, output });
      input.addEventListener('input', () => this._apply(field.prop, Number(input.value)));
    });

    this.figures = panel.querySelector('[data-figures]');
    this.figures.addEventListener('change', () => {
      this._set('--value-figures', this.figures.checked ? 'tabular-nums' : 'proportional-nums');
      this._persist();
    });

    panel.querySelector('[data-copy]').addEventListener('click', () => this._copy());
    panel.querySelector('[data-reset]').addEventListener('click', () => this._reset());
    panel.querySelector('.tuner__collapse').addEventListener('click', (event) => {
      const collapsed = panel.classList.toggle('is-collapsed');
      event.target.setAttribute('aria-expanded', String(!collapsed));
      event.target.textContent = collapsed ? '+' : '–';
    });
  }

  _apply(prop, value) {
    const { field, output } = this.inputs.get(prop);
    const text = `${value}${field.unit}`;
    this._set(prop, text);
    output.textContent = text;
    this._persist();
  }

  _set(prop, value) {
    document.documentElement.style.setProperty(prop, value);
    this.onChange?.();
  }

  /** Reflect a value into its slider without re-writing the property. */
  _reflect(prop, raw) {
    const entry = this.inputs.get(prop);
    if (!entry) return;
    entry.input.value = parseFloat(raw);
    entry.output.textContent = raw;
  }

  _current() {
    const root = getComputedStyle(document.documentElement);
    const out = {};
    FIELDS.forEach(({ prop }) => (out[prop] = root.getPropertyValue(prop).trim()));
    out['--value-figures'] = root.getPropertyValue('--value-figures').trim();
    return out;
  }

  _persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this._current()));
    } catch {
      /* private mode — tuning simply will not survive a reload */
    }
  }

  _restore() {
    let saved = null;
    try {
      saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    } catch {
      saved = null;
    }
    const values = saved || this.defaults;
    Object.entries(values).forEach(([prop, value]) => {
      if (!value) return;
      if (saved) document.documentElement.style.setProperty(prop, value);
      this._reflect(prop, value);
    });
    this.figures.checked = (values['--value-figures'] || 'tabular-nums') !== 'proportional-nums';
    this.onChange?.();
  }

  _reset() {
    Object.entries(this.defaults).forEach(([prop, value]) => {
      document.documentElement.style.removeProperty(prop);
      this._reflect(prop, value);
    });
    this.figures.checked = this.defaults['--value-figures'] !== 'proportional-nums';
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* nothing to clear */
    }
    this.onChange?.();
    this._say('Reset to the values in styles.css');
  }

  async _copy() {
    const values = this._current();
    const css = `:root {\n${Object.entries(values)
      .map(([prop, value]) => `  ${prop}: ${value};`)
      .join('\n')}\n}`;
    try {
      await navigator.clipboard.writeText(css);
      this._say('CSS copied — paste into styles.css');
    } catch {
      this._say('Clipboard blocked; CSS logged to console');
      console.log(css);
    }
  }

  _say(message) {
    this.note.textContent = message;
    clearTimeout(this._noteTimer);
    this._noteTimer = setTimeout(() => (this.note.textContent = ''), 2600);
  }
}
