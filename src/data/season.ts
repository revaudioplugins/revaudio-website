// Christmas 2026 (Gil 2026-12-08: "a very nice Christmas vibe, snow, Christmas trees, lights, mistletoe";
// 40% off the whole site with code SANTA, the % still 30 or 40, to be confirmed). Like the Black Friday sale
// (src/data/sale.ts) the browser picks it up from these instants (BaseLayout head gate) and the skin follows,
// nobody pushes at midnight. Kept apart from sale.ts on purpose: html[data-sale] also puts the BF/CM bundle
// back on the TV and in the cart, and its Paddle price is Black Friday's only. All times US Pacific.
//
// Preview before it is live: `npm run dev`, then open any page with ?season=xmas (?season=off clears).
// Dev builds only; production ignores it.

export const christmas = {
  id: 'xmas' as const,
  name: 'Christmas',
  /** PLACEHOLDER start until Gil sets it. */
  start: '2026-12-18T00:00:00-08:00',
  /** Gil 2026-12-08: ends Dec 30, 12 a.m. PT (a New Year's skin follows, not built yet). Exclusive. */
  end: '2026-12-30T00:00:00-08:00',
  /** PLACEHOLDER: 30 or 40, Gil to confirm. Every number on the skin reads this. */
  pct: 40,
  /** The Paddle discount code (it has to exist in Paddle, on every product, before the start). */
  code: 'SANTA',
  /** Shown to screen readers as the countdown's plain-words end. */
  endLabel: 'Wednesday, December 30, 00:00 Pacific',
};
