/**
 * The timeline stops.
 *
 * One button per labelled hour. Selecting a stop eases to it rather than
 * switching — the underlying values animate, which is the behaviour this
 * section is built around.
 */

export class TimeSelector {
  constructor(element, model, controller) {
    this.el = element;
    this.model = model;
    this.controller = controller;

    this._render();
    controller.subscribe((state) => this._sync(state));
  }

  _spoken(value) {
    const unit = this.model.unit === 'HR' ? 'hour' : this.model.unit.toLowerCase();
    return `${value} ${unit}${value === 1 ? '' : 's'}`;
  }

  _render() {
    this.el.innerHTML = `
      <div class="stops" role="group" aria-label="Time since application">
        ${this.model.steps
          .map(
            (step, index) => `
          <button type="button" class="stop" data-index="${index}" aria-pressed="false"
                  aria-label="${this._spoken(step)} after application">
            ${step}${this.model.unit}
          </button>`
          )
          .join('')}
      </div>
    `;

    this.stops = [...this.el.querySelectorAll('.stop')];
    this.stops.forEach((stop) =>
      stop.addEventListener('click', () => this.controller.goTo(Number(stop.dataset.index)))
    );
  }

  _sync(state) {
    const nearest = this.model.nearestStep(state.position);
    const settled = Math.abs(state.position - nearest) < 0.02;
    this.stops.forEach((stop, index) => {
      const active = settled && index === nearest;
      stop.classList.toggle('is-active', active);
      stop.setAttribute('aria-pressed', String(active));
    });
  }
}
