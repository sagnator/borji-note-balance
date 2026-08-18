/**
 * The line under the columns.
 *
 * Reads "At 10 Hours Base Notes Leads", with the phase set apart so the part
 * that actually changes is the part the eye lands on. It is also the section's
 * live region: it says the same thing a screen reader needs, so there is no
 * second, hidden announcement to keep in sync with it.
 */

export class Caption {
  constructor(element, model, controller) {
    this.el = element;
    this.model = model;

    this.el.innerHTML = `
      <span data-lead></span>
      <span class="caption__subject" data-subject></span>
      <span data-tail></span>
    `;
    this.lead = this.el.querySelector('[data-lead]');
    this.subject = this.el.querySelector('[data-subject]');
    this.tail = this.el.querySelector('[data-tail]');

    controller.subscribe((state) => this._sync(state));
  }

  _sync(state) {
    const { lead, subject, tail } = this.model.caption(state);
    // Only write when the text actually changes — this runs every frame of a
    // transition, and a live region that rewrites itself 60 times a second is
    // unusable with a screen reader.
    if (this.lead.textContent !== lead) this.lead.textContent = lead;
    if (this.subject.textContent !== subject) this.subject.textContent = subject;
    if (this.tail.textContent !== tail) this.tail.textContent = tail;
  }
}
