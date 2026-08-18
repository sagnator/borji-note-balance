/**
 * Wiring.
 *
 *   fragrance dataset
 *     -> FragranceModel        normalised percentage state
 *     -> TimelineController    interpolation across the timeline
 *     -> CompositionBands      amCharts partition — proportional geometry
 *     -> NoteColumns           the rendering of that geometry
 *
 * The arrows only point one way. Nothing below the controller writes back.
 */

import './ui/styles.css';

import { fragrance } from './data/fragrance.js';
import { FragranceModel } from './core/FragranceModel.js';
import { TimelineController } from './core/TimelineController.js';
import { CompositionBands } from './charts/CompositionBands.js';
import { NoteColumns } from './ui/NoteColumns.js';
import { TimeSelector } from './ui/TimeSelector.js';
import { Ticker } from './ui/Ticker.js';
import { Caption } from './ui/Caption.js';

const model = new FragranceModel(fragrance);
const controller = new TimelineController(model, { duration: 1600 });

// Copy comes from the dataset, so the section never contradicts its own data.
document.querySelectorAll('[data-bind]').forEach((element) => {
  element.textContent = model[element.dataset.bind] ?? '';
});
document.title = `${model.house} — ${model.title}`;

const notesEl = document.getElementById('notes');
const bands = new CompositionBands(document.getElementById('chart-host'), model);
const columns = new NoteColumns(notesEl, model, {
  onHover: (noteId) => columns.setHovered(noteId)
});

new TimeSelector(document.getElementById('time-selector'), model, controller);
new Caption(document.getElementById('caption'), model, controller);

// Ranked order is re-applied once the values come to rest, not per frame: a note
// overtaking another mid-transition would otherwise swap rows repeatedly on the
// way through.
controller.onSettle((state) => columns.applyOrder(state));

// `setState` levels the bento on every frame; a resize changes the available
// width without touching the state, so it needs its own pass.
new ResizeObserver(() => columns.levelColumns()).observe(notesEl);
new Ticker(document.getElementById('ticker'), model, controller);

// One subscription drives every consumer, so they cannot drift apart.
controller.subscribe((state) => {
  // The partition solves the proportional geometry; the columns render it.
  bands.applyState(state);
  columns.setState(state, bands.readProportions());
});

// The column floor depends on the rendered width of the longest name, so it can
// only be measured once the real face is in use rather than the fallback.
columns.measureFloor();
document.fonts?.ready.then(() => columns.measureFloor());

// Device preview. Constrains the section to a device width so all three layouts
// can be checked without resizing the browser. On by default because this build
// is a review copy; `?preview=off` hides it. The client hand-off build has the
// module removed entirely rather than merely switched off.
if (new URLSearchParams(location.search).get('preview') !== 'off') {
  import('./ui/ViewportSwitcher.js').then(({ ViewportSwitcher }) => {
    new ViewportSwitcher(document.getElementById('stage'), {
      onChange: () => {
        columns.measureFloor();
        columns.levelColumns();
      }
    });
  });
}

// Typography controls, opt-in with `?tune`. Kept out of the default page so it
// can be used against any build without shipping a panel to visitors.
if (new URLSearchParams(location.search).has('tune')) {
  import('./ui/TypeTuner.js').then(({ TypeTuner }) => {
    // Type metrics feed the column floor, so re-measure whenever they change.
    new TypeTuner({ onChange: () => columns.measureFloor() });
  });
}

if (import.meta.env.DEV) {
  window.__scent = { model, controller, bands, columns };
}

// A deep link to a stop, so the section can be shared mid-drydown.
const requested = new URLSearchParams(location.search).get('hour');
const stepIndex = model.steps.indexOf(Number(requested));
controller.goTo(stepIndex > 0 ? stepIndex : 0, { duration: 0 });
