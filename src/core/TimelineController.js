/**
 * Timeline / interpolation controller.
 *
 * Owns the playhead. Moving it between stops eases over time rather than
 * jumping, which is the behaviour the prototype established: values animate,
 * they never switch instantly. Subscribers receive a fully sampled composition
 * on every frame of a transition, so the chart and the WebGL layer stay in
 * lockstep without knowing about each other.
 */

const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)');

/** Slow start, slow stop — the same easing family the prototype used. */
function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export class TimelineController {
  constructor(model, { duration = 2000 } = {}) {
    this.model = model;
    this.baseDuration = duration;
    this.position = 0;
    this.listeners = new Set();

    this._from = 0;
    this._to = 0;
    this._startedAt = 0;
    this._duration = 0;
    this._frame = null;
    this._settleListeners = new Set();
  }

  get reducedMotion() {
    return REDUCED_MOTION.matches;
  }

  /** True while a transition is in flight. Renderers use this to decide how
   *  hard to work — the chart only re-runs its layout every frame while moving. */
  get isAnimating() {
    return this._frame !== null;
  }

  subscribe(listener) {
    this.listeners.add(listener);
    listener(this.state());
    return () => this.listeners.delete(listener);
  }

  /** Fires once each time the playhead comes to rest. */
  onSettle(listener) {
    this._settleListeners.add(listener);
    return () => this._settleListeners.delete(listener);
  }

  state() {
    return this.model.sampleAt(this.position);
  }

  /** Jump straight to a position — used while dragging, where the pointer is
   *  already providing the smoothness. */
  scrubTo(position) {
    this._cancel();
    this.position = this.model.clampPosition(position);
    this._emit();
  }

  /** Ease to a position. Distance-scaled so a one-step move is not as slow as
   *  a jump across the whole timeline. */
  goTo(position, { duration } = {}) {
    const target = this.model.clampPosition(position);
    if (Math.abs(target - this.position) < 1e-4) {
      this._cancel();
      this.position = target;
      this._emit();
      this._settle();
      return;
    }

    const span = Math.abs(target - this.position);
    const scaled = this.baseDuration * (0.55 + 0.45 * Math.min(1, span / 2));
    this._duration = duration ?? (this.reducedMotion ? 0 : scaled);

    if (this._duration <= 0) {
      this.scrubTo(target);
      this._settle();
      return;
    }

    this._from = this.position;
    this._to = target;
    this._startedAt = performance.now();
    if (!this._frame) this._frame = requestAnimationFrame(this._tick);

    // Safety net. A browser that considers the page hidden suspends
    // requestAnimationFrame outright — which some embedded contexts do while
    // the page is plainly on screen — and the tween would then never advance,
    // leaving the timeline unresponsive to its own controls. Timers still fire,
    // so if the animation has not finished by the time it should have, land on
    // the target anyway: losing the in-between motion is acceptable, silently
    // ignoring the interaction is not.
    clearTimeout(this._fallback);
    this._fallback = setTimeout(() => this._finish(), this._duration + 250);
  }

  /** Complete the current transition immediately. */
  _finish() {
    if (!this._frame && this.position === this._to) return;
    this._cancel();
    this.position = this._to;
    this._emit();
    this._settle();
  }

  _tick = (now) => {
    const elapsed = now - this._startedAt;
    const t = Math.min(1, elapsed / this._duration);
    this.position = this._from + (this._to - this._from) * easeInOutCubic(t);
    this._emit();

    if (t < 1) {
      this._frame = requestAnimationFrame(this._tick);
    } else {
      this._frame = null;
      clearTimeout(this._fallback);
      this.position = this._to;
      this._emit();
      this._settle();
    }
  };

  _cancel() {
    if (this._frame) {
      cancelAnimationFrame(this._frame);
      this._frame = null;
    }
    clearTimeout(this._fallback);
  }

  _emit() {
    const state = this.state();
    this.listeners.forEach((listener) => listener(state));
  }

  _settle() {
    const state = this.state();
    this._settleListeners.forEach((listener) => listener(state));
  }

  dispose() {
    this._cancel();
    this.listeners.clear();
    this._settleListeners.clear();
  }
}
