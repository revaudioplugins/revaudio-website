// Christmas 2026 (Gil 2026-12-08: "a very nice Christmas vibe, snow, Christmas trees, lights, mistletoe";
// 40% off the whole site with code SANTA, Dec 10 00:00 PT to Dec 30 00:00 PT; a New Year's skin follows). Like the Black Friday sale
// (src/data/sale.ts) the browser picks it up from these instants (BaseLayout head gate) and the skin follows,
// nobody pushes at midnight. Kept apart from sale.ts on purpose: html[data-sale] also puts the BF/CM bundle
// back on the TV and in the cart, and its Paddle price is Black Friday's only. All times US Pacific.
//
// Preview before it is live: `npm run dev`, then open any page with ?season=xmas (?season=off clears).
// Dev builds only; production ignores it.

export const christmas = {
  id: 'xmas' as const,
  name: 'Christmas',
  start: '2026-12-10T00:00:00-08:00',
  /** Gil 2026-12-08: ends Dec 30, 12 a.m. PT (a New Year's skin follows, not built yet). Exclusive. */
  end: '2026-12-30T00:00:00-08:00',
  /** Every number on the skin reads this. */
  pct: 40,
  /** The Paddle discount code (it has to exist in Paddle, on every product, before the start). */
  code: 'SANTA',
  /** Shown to screen readers as the countdown's plain-words end. */
  endLabel: 'Wednesday, December 30, 00:00 Pacific',
};

// New Year's 2027 (Gil 2026-12-28: "the same concept, but for New Year's"; code NY2027): starts the second Christmas
// ends, off Jan 3, 12 a.m. PT. 30% off (Gil 2026-12-28; Christmas was 40). Its own pieces: NewYearStrip, NewYearSkin, NewYearTransition and
// the TV's roll 5. Preview in dev: ?season=newyear.
export const newYear = {
  id: 'newyear' as const,
  name: "New Year's",
  start: christmas.end,
  /** Exclusive. */
  end: '2027-01-03T00:00:00-08:00',
  pct: 30,
  /** Has to exist in Paddle, on every product, before the start. */
  code: 'NY2027',
  endLabel: 'Sunday, January 3, 00:00 Pacific',
};

/** Every season, in order. The head gate, the cart and the price lines read this; they never overlap. */
export const seasons = [christmas, newYear];
