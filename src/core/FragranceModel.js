/**
 * Normalised percentage state.
 *
 * Owns everything quantitative: it validates the raw dataset, normalises each
 * timeline stop so its notes sum to 100, and samples the composition at any
 * continuous position between stops. It knows nothing about amCharts or the
 * DOM — it is the single source of truth every renderer reads from.
 */

const EPSILON = 1e-6;

function fail(message) {
  throw new Error(`[FragranceModel] ${message}`);
}

/** Normalise one row of raw percentages so it sums to exactly 100. */
function normaliseRow(row) {
  const total = row.reduce((sum, v) => sum + v, 0);
  if (total <= EPSILON) fail('a timeline step has no positive values');
  return row.map((v) => (v / total) * 100);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

export class FragranceModel {
  constructor(source) {
    this.source = source;
    this.house = source.house;
    this.name = source.name;
    this.title = source.title;
    this.tagline = source.tagline;
    this.unit = source.timeline.unit;
    this.steps = source.timeline.steps.slice();

    if (this.steps.length < 2) fail('a timeline needs at least two steps');

    this.phases = (source.phases || []).map((phase, index) => ({ ...phase, index }));
    const phaseIds = new Set(this.phases.map((p) => p.id));

    this.notes = source.notes.map((note, index) => {
      const family = source.families[note.family];
      if (!family) fail(`note "${note.id}" references unknown family "${note.family}"`);
      if (note.phase && !phaseIds.has(note.phase)) {
        fail(`note "${note.id}" references unknown phase "${note.phase}"`);
      }
      const row = source.timeline.values[note.id];
      if (!Array.isArray(row)) fail(`note "${note.id}" has no timeline values`);
      if (row.length !== this.steps.length) {
        fail(`note "${note.id}" has ${row.length} values but the timeline has ${this.steps.length} steps`);
      }
      if (row.some((v) => typeof v !== 'number' || v < 0 || !Number.isFinite(v))) {
        fail(`note "${note.id}" has a value that is not a finite, non-negative number`);
      }
      return {
        ...note,
        index,
        familyLabel: family.label,
        color: family.color
      };
    });

    if (!this.notes.length) fail('a fragrance needs at least one note');

    // `matrix[stepIndex][noteIndex]` is a percentage of the whole composition.
    this.matrix = this.steps.map((_, stepIndex) =>
      normaliseRow(this.notes.map((note) => source.timeline.values[note.id][stepIndex]))
    );

    this.peakShare = Math.max(...this.matrix.flat());
    this.lastPosition = this.steps.length - 1;
  }

  /**
   * Split the notes into `count` groups whose shares stay as even as possible
   * across every stop on the timeline.
   *
   * The tiled layout needs each note pinned to a fixed column. Letting the grid
   * pack them freely re-solves as the values change and flips a tile into the
   * other column partway through a transition, which is a visible jump. A split
   * chosen once — and chosen to hold at *every* hour, not just the first — means
   * a tile never has to move.
   *
   * Exhaustive for the note counts a fragrance realistically has; greedy beyond
   * that, where the exact optimum stops being worth the search.
   */
  balancedSplit(count = 2) {
    const n = this.notes.length;
    const totals = (group) => this.matrix.map((row) => group.reduce((sum, i) => sum + row[i], 0));
    const spread = (groups) => {
      const sums = groups.map(totals);
      let worst = 0;
      for (let step = 0; step < this.matrix.length; step++) {
        const at = sums.map((s) => s[step]);
        worst = Math.max(worst, Math.max(...at) - Math.min(...at));
      }
      return worst;
    };

    if (count === 2 && n <= 16) {
      let best = null;
      for (let mask = 0; mask < 1 << n; mask++) {
        const a = [];
        const b = [];
        for (let i = 0; i < n; i++) (mask & (1 << i) ? a : b).push(i);
        // Keep the columns similar in length, or one ends up a stack of slivers.
        if (Math.abs(a.length - b.length) > 1) continue;
        const worst = spread([a, b]);
        if (!best || worst < best.worst) best = { worst, groups: [a, b] };
      }
      return this._assignment(best.groups);
    }

    // Longest-processing-time first: hand each note, largest peak first, to
    // whichever group is currently lightest.
    const groups = Array.from({ length: count }, () => []);
    const load = new Array(count).fill(0);
    this.notes
      .map((note, i) => ({ i, peak: Math.max(...this.matrix.map((row) => row[i])) }))
      .sort((a, b) => b.peak - a.peak)
      .forEach(({ i, peak }) => {
        const lightest = load.indexOf(Math.min(...load));
        groups[lightest].push(i);
        load[lightest] += peak;
      });
    return this._assignment(groups);
  }

  /** @returns {Map<string, number>} note id -> group index */
  _assignment(groups) {
    const out = new Map();
    groups.forEach((group, index) =>
      group.forEach((i) => out.set(this.notes[i].id, index))
    );
    return out;
  }

  clampPosition(position) {
    if (!Number.isFinite(position)) return 0;
    return Math.min(this.lastPosition, Math.max(0, position));
  }

  /**
   * The elapsed hour at a continuous position. Interpolating the step values
   * (rather than assuming they are evenly spaced) keeps the readout honest for
   * a timeline like 1/2/4/8/10, where the stops are not uniform.
   */
  hourAt(position) {
    const p = this.clampPosition(position);
    const low = Math.floor(p);
    const high = Math.min(this.lastPosition, low + 1);
    return lerp(this.steps[low], this.steps[high], p - low);
  }

  /**
   * The composition at a continuous position. Percentages always sum to 100
   * because both endpoints do and a linear blend of two such rows preserves it.
   */
  sampleAt(position) {
    const p = this.clampPosition(position);
    const low = Math.floor(p);
    const high = Math.min(this.lastPosition, low + 1);
    const t = p - low;

    const shares = new Map();
    this.notes.forEach((note, i) => {
      shares.set(note.id, lerp(this.matrix[low][i], this.matrix[high][i], t));
    });

    const ranking = this.notes
      .map((note) => ({ note, share: shares.get(note.id) }))
      .sort((a, b) => b.share - a.share || a.note.index - b.note.index);

    // Phase totals. Not shown as structure anywhere — they exist so the caption
    // can say which part of the composition is currently carrying it.
    const phases = new Map(this.phases.map((phase) => [phase.id, 0]));
    this.notes.forEach((note) => {
      if (phases.has(note.phase)) {
        phases.set(note.phase, phases.get(note.phase) + shares.get(note.id));
      }
    });

    return {
      position: p,
      hour: this.hourAt(p),
      shares,
      ranking,
      phases,
      dominantPhase: this._leadPhase(phases),
      dominant: ranking[0]
    };
  }

  /**
   * Phases can tie exactly — Heart and Base both reach 45% partway through a
   * typical drydown. Break toward the later phase: the composition is moving
   * that way, and it keeps the lead consistent with the notes topping the
   * ranking at that point.
   */
  _leadPhase(phases) {
    if (!phases.size) return null;
    return [...phases.entries()].sort((a, b) => {
      if (b[1] !== a[1]) return b[1] - a[1];
      const ai = this.phases.findIndex((p) => p.id === a[0]);
      const bi = this.phases.findIndex((p) => p.id === b[0]);
      return bi - ai;
    })[0][0];
  }

  /**
   * The line under the columns, as parts so the phase can be emphasised
   * separately: "At 10 Hours" / "Base Notes" / "Leads".
   */
  caption(state) {
    const hour = Math.round(state.hour);
    const unit = this.unit === 'HR' ? 'Hour' : this.unit;
    const phase = this.phases.find((p) => p.id === state.dominantPhase);
    return {
      lead: `At ${hour} ${unit}${hour === 1 ? '' : 's'}`,
      subject: phase ? `${phase.label} Notes` : `${state.dominant.note.name}`,
      tail: 'Leads'
    };
  }

  nearestStep(position) {
    return Math.round(this.clampPosition(position));
  }

  /** Flat text of the same caption, for the live region. */
  describe(state) {
    const { lead, subject, tail } = this.caption(state);
    return `${lead} ${subject} ${tail}`;
  }
}
