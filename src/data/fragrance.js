/**
 * The dataset. This is the only file you edit to retarget the section at a
 * different fragrance — every layer downstream (columns, imagery, timeline,
 * copy, accessible text) derives from what is here. Nothing else names an
 * ingredient or an hour.
 *
 * Shape contract (validated in `core/FragranceModel.js`):
 *   families  id -> { label, color }
 *   notes     each references a family; `image` is optional — a note with no
 *             botanical form (a synthetic musk, an accord) simply omits it and
 *             is rendered with an abstract mark instead of a wrong picture
 *   timeline  `steps` are the labelled stops; `values[noteId]` is a parallel
 *             array of percentages, one per step. Rows need not sum to 100 —
 *             the model normalises them.
 */

export const fragrance = {
  house: 'Borji',
  name: 'Nuit Blanche',
  title: 'Note Balance Over Time',

  // Phases are metadata only — they carry no visual grouping in this design.
  // The caption under the columns names whichever one currently leads.
  phases: [
    { id: 'top',   label: 'Top' },
    { id: 'heart', label: 'Heart' },
    { id: 'base',  label: 'Base' }
  ],

  families: {
    fruity:   { label: 'Fruity',   color: '#c98b5e' },
    aqueous:  { label: 'Aqueous',  color: '#6fa8a0' },
    spicy:    { label: 'Spicy',    color: '#c25f5a' },
    floral:   { label: 'Floral',   color: '#d98aa2' },
    powdery:  { label: 'Powdery',  color: '#8f83ab' },
    woody:    { label: 'Woody',    color: '#a8763f' },
    musk:     { label: 'Musk',     color: '#a9a096' }
  },

  notes: [
    { id: 'pear',        name: 'Pear',        phase: 'top',   family: 'fruity',  image: '/notes/pear.png' },
    { id: 'melon',       name: 'Melon',       phase: 'top',   family: 'aqueous', image: '/notes/melon.png', rotate: 45 },
    { id: 'pink-pepper', name: 'Pink Pepper', phase: 'top',   family: 'spicy',   image: '/notes/pink-pepper.png' },
    { id: 'freesia',     name: 'Freesia',     phase: 'heart', family: 'floral',  image: '/notes/freesia.png' },
    { id: 'jasmine',     name: 'Jasmine',     phase: 'heart', family: 'floral',  image: '/notes/jasmine.png' },
    { id: 'orris',       name: 'Orris',       phase: 'heart', family: 'powdery', image: '/notes/orris.png' },
    { id: 'sandalwood',  name: 'Sandalwood',  phase: 'base',  family: 'woody',   image: '/notes/sandalwood.png' },
    // White musk is synthetic — there is no plant to photograph, so it carries
    // no image and the column renders an abstract mark in its place.
    { id: 'white-musk',  name: 'White Musk',  phase: 'base',  family: 'musk' }
  ],

  timeline: {
    unit: 'HR',
    steps: [1, 2, 4, 8, 10],
    //                      1hr  2hr  4hr  8hr 10hr
    values: {
      'pear':        [ 38,  26,  13,   5,   3 ],
      'melon':       [ 22,  15,   8,   3,   2 ],
      'pink-pepper': [  9,   7,   4,   2,   1 ],
      'freesia':     [ 15,  22,  27,  16,   9 ],
      'jasmine':     [  6,  12,  18,  14,   9 ],
      'orris':       [  4,   7,  12,  15,  14 ],
      'sandalwood':  [  4,   7,  11,  26,  34 ],
      'white-musk':  [  2,   4,   7,  19,  28 ]
    }
  }
};
