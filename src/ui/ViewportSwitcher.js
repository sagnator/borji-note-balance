/**
 * Device preview switcher.
 *
 * Constrains the section to a device width so all three layouts can be checked
 * without resizing the browser. It only works because the section keys off its
 * own container's width rather than the viewport's — a viewport media query
 * would ignore the constraint and keep showing the desktop band.
 *
 * Off by default; add `?preview` to the URL.
 */

const DEVICES = [
  { id: 'mobile', label: 'Mobile', width: 390 },
  { id: 'tablet', label: 'Tablet', width: 820 },
  { id: 'desktop', label: 'Desktop', width: null }
];

export class ViewportSwitcher {
  /** @param {{ onChange?: () => void }} options  re-run layout on width change */
  constructor(stage, { onChange } = {}) {
    this.stage = stage;
    this.onChange = onChange;

    this.el = document.createElement('div');
    this.el.className = 'switcher';
    this.el.setAttribute('role', 'group');
    this.el.setAttribute('aria-label', 'Preview width');
    this.el.innerHTML = `
      ${DEVICES.map(
        (device) =>
          `<button type="button" data-id="${device.id}" aria-pressed="false">${device.label}</button>`
      ).join('')}
      <span class="switcher__width" aria-hidden="true"></span>
    `;
    document.body.appendChild(this.el);
    // The bar is fixed over the foot of the page; without this it hides the
    // last notes, which are exactly the ones worth checking.
    document.body.style.paddingBottom = '80px';

    this.readout = this.el.querySelector('.switcher__width');
    this.buttons = [...this.el.querySelectorAll('button')];
    this.buttons.forEach((button) =>
      button.addEventListener('click', () => this.select(button.dataset.id))
    );

    // Report the width the section actually gets, constrained or not.
    new ResizeObserver(() => this._report()).observe(stage);
    this.select('desktop');
  }

  select(id) {
    const device = DEVICES.find((d) => d.id === id) ?? DEVICES[2];

    if (device.width) {
      this.stage.style.maxWidth = `${device.width}px`;
      this.stage.dataset.preview = device.id;
    } else {
      this.stage.style.maxWidth = '';
      delete this.stage.dataset.preview;
    }

    this.buttons.forEach((button) => {
      const active = button.dataset.id === device.id;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });

    // Synchronously, rather than waiting on the ResizeObserver: layout
    // observers only deliver on an animation frame, and the switcher should
    // show the new layout the instant it is clicked.
    this.onChange?.();
    this._report();
  }

  _report() {
    this.readout.textContent = `${Math.round(this.stage.clientWidth)}px`;
  }
}
