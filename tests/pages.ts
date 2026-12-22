// One list of the pages that must always answer 200 with no console errors.
// Used by tests/smoke.spec.ts (the built preview, on every push) and site-watch/live.spec.ts (the live site).
// Pages that should always return 200 and render without throwing JS errors.
// This is a smoke suite, not visual regression: it exists to catch build/render
// breakage (bad imports, broken client scripts, dead links) before it ships.
export const STATIC_PAGES = [
  '/',
  '/about',
  '/contact',
  '/support',
  '/affiliate',
  '/beta',
  '/eula',
  '/privacy',
  '/terms',
  '/accessibility',
  '/gas',
  '/thank-you',
  '/widebeam', // the WIDE BEAM page (unlisted until launch): 200 and no console errors; tests/widebeam.spec.ts holds its own assertions
  '/obdtune', // the OBDTUNE page: 200 and no console errors
  '/revamp', // the RevAmp page: 200 and no console errors
  '/plugins',
  '/downloads',
];

export const PLUGIN_SLUGS = ['revlimiter', 'radio-roulette', 'gas', 'drift', 'the-ac'];
