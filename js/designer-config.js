/* Clawlture nail designer: configuration.
 *
 * ┌──────────────────────────────────────────────────────────────────────┐
 * │  PLACEHOLDER PRICING. These are prototype numbers, not real rates.     │
 * │  Replace every value marked PLACEHOLDER with the studio's pricing      │
 * │  before this page goes live. The designer only shows an *estimate*;    │
 * │  the studio still quotes each custom set manually over DM.             │
 * └──────────────────────────────────────────────────────────────────────┘
 */
window.CLAWLTURE_DESIGNER = {
  pricing: {
    currency: '₹',
    baseSet: 1299,                 // PLACEHOLDER: 10 painted press-ons, any single shade
    shape: {                       // PLACEHOLDER: surcharge per set, by shape
      almond: 0,
      round: 0,
      square: 0,
      coffin: 100,
      stiletto: 150
    },
    frenchTipPerNail: 30,          // PLACEHOLDER: per nail with a french tip
    chromePerNail: 40,             // PLACEHOLDER: per nail using any chrome shade
    charms: {                      // PLACEHOLDER: per charm placed
      star: 60,
      dagger: 90,
      heart: 60,
      pearl: 50,
      crystal: 80
    }
  },

  // Same handoff as the "Just DM me the order" button on order-XX.html.
  studioName: 'Mimi by Nandini',
  instagramDM: 'https://ig.me/m/xd_nandinee',

  maxCharmsPerNail: 4,

  // Press-on sizes (0 = widest). Order: thumb, index, middle, ring, pinky.
  sizePresets: {
    XS: [5, 7, 6, 8, 9],
    S:  [4, 6, 5, 7, 9],
    M:  [3, 5, 4, 6, 8],
    L:  [2, 4, 3, 5, 7],
    XL: [1, 3, 2, 4, 6]
  },

  shades: [
    { id: 'midnight',   name: 'Midnight Black', hex: '#121014', finish: 'gloss' },
    { id: 'wine',       name: 'Wine Stain',     hex: '#6d0a1e', finish: 'gloss' },
    { id: 'bloodrose',  name: 'Blood Rose',     hex: '#a3123a', finish: 'gloss' },
    { id: 'bubblegum',  name: 'Bubblegum',      hex: '#ff4fa3', finish: 'gloss' },
    { id: 'fuchsia',    name: 'Hex Fuchsia',    hex: '#d8157a', finish: 'gloss' },
    { id: 'candyfloss', name: 'Candy Floss',    hex: '#ffb3d9', finish: 'gloss' },
    { id: 'plum',       name: 'Plum Hex',       hex: '#4b1740', finish: 'gloss' },
    { id: 'navy',       name: 'Navy Noir',      hex: '#14204a', finish: 'gloss' },
    { id: 'mauve',      name: 'Smoke Mauve',    hex: '#8a6a78', finish: 'gloss' },
    { id: 'nude',       name: 'Nude Satin',     hex: '#e2b9a2', finish: 'gloss' },
    { id: 'ballet',     name: 'Ballet Sheer',   hex: '#f3cfc6', finish: 'sheer' },
    { id: 'pearl',      name: 'Pearl White',    hex: '#f6efe7', finish: 'gloss' },
    { id: 'goldchrome', name: 'Gold Chrome',    hex: '#c9a24b', finish: 'chrome' },
    { id: 'rosechrome', name: 'Rose Chrome',    hex: '#e48fb4', finish: 'chrome' },
    { id: 'silverchrome', name: 'Dagger Silver', hex: '#c9c6d2', finish: 'chrome' }
  ],

  charms: [
    { id: 'star',    name: 'Star',    src: 'images/clawlture/charm-star.webp',    w: 30, h: 33 },
    { id: 'dagger',  name: 'Dagger',  src: 'images/clawlture/charm-dagger.webp',  w: 16, h: 46 },
    { id: 'heart',   name: 'Heart',   src: 'images/clawlture/charm-heart.webp',   w: 31, h: 28 },
    { id: 'pearl',   name: 'Pearl',   src: 'images/clawlture/charm-pearl.webp',   w: 24, h: 28 },
    { id: 'crystal', name: 'Crystal', src: 'images/clawlture/charm-crystal.webp', w: 14, h: 45 }
  ]
};
