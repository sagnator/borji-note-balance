/**
 * amCharts-compatible visualisation state.
 *
 * An `am5hierarchy.Partition` fed the same normalised state the columns render,
 * so the data model stays able to drive a conventional amCharts visualisation
 * without anything else changing.
 *
 * It supplies the column widths the band renders. The partition is solved
 * synchronously on every state change, which is what makes that safe: reading
 * it back before it re-solved was returning the previous hour's geometry.
 */

import * as am5 from '@amcharts/amcharts5';
import * as am5hierarchy from '@amcharts/amcharts5/hierarchy';

const LAYOUT_WIDTH = 1000; // arbitrary; only the ratios are ever read

export class CompositionBands {
  constructor(element, model) {
    this.model = model;
    this.element = element;

    const root = am5.Root.new(element);
    root._logo?.dispose();
    this.root = root;

    this.series = root.container.children.push(
      am5hierarchy.Partition.new(root, {
        // Default (vertical) orientation on purpose. A *horizontal* partition
        // is an icicle running left-to-right: each depth gets a column and
        // siblings stack down it, so every sibling ends up the same width and
        // value is encoded in height. Vertical lays siblings out across the
        // extent with width proportional to value, which is this design.
        valueField: 'value',
        categoryField: 'name',
        childDataField: 'children',
        idField: 'id',
        topDepth: 1,
        initialDepth: 1,
        animationDuration: 0,
        width: LAYOUT_WIDTH,
        height: 40
      })
    );
    this.series.labels.template.set('forceHidden', true);
    this.series.nodes.template.set('toggleKey', 'none');

    this._buildHierarchy();
  }

  _buildHierarchy() {
    const tree = {
      id: '__root__',
      name: this.model.name,
      children: this.model.notes.map((note) => ({
        id: note.id,
        name: note.name,
        noteId: note.id,
        value: 0
      }))
    };
    this.series.data.setAll([tree]);
    this.series.set('selectedDataItem', this.series.dataItems[0]);

    this.leaves = new Map();
    (this.series.dataItems[0].get('children') || []).forEach((item) => {
      this.leaves.set(item.dataContext.noteId, item);
    });
  }

  /** Push one sampled composition in. The controller has already interpolated. */
  applyState(state) {
    this.leaves.forEach((dataItem, noteId) => {
      const share = state.shares.get(noteId) ?? 0;
      dataItem.setRaw('value', share);
      dataItem.set('valueWorking', share);
    });
    this.series.markDirtyValues();

    // Solve now rather than on amCharts' next animation frame. Reading the
    // layout back before it has re-solved returns the *previous* hour's
    // geometry, which silently froze the columns anywhere frames are throttled.
    // `_prepareChildren` is internal, hence the guard and the pinned dependency;
    // if it ever goes away `readProportions` returns null and the caller falls
    // back to the model's shares, which the partition only ever agrees with.
    if (typeof this.series._prepareChildren === 'function') {
      this.series._prepareChildren();
    }
  }

  /**
   * Each note's share of the whole, as solved by the partition layout.
   *
   * Returns null until the layout has produced real geometry, so the caller can
   * fall back to the model rather than render a collapsed band.
   */
  readProportions() {
    const widths = new Map();
    let total = 0;
    this.leaves.forEach((dataItem, noteId) => {
      const width = dataItem.get('rectangle')?.width?.() ?? 0;
      widths.set(noteId, width);
      total += width;
    });
    if (total <= 0) return null;
    widths.forEach((width, id) => widths.set(id, (width / total) * 100));
    return widths;
  }

  dispose() {
    this.root.dispose();
  }
}
