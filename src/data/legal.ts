/**
 * Single source of truth for the legal-bundle version.
 * Displayed on /terms and in the checkout consent modal, and stamped onto each
 * order as a consent record (Paddle customData.terms_version, set in
 * Cart.astro). Bump this whenever /terms or the
 * EULA changes — the version live at purchase time is the one that binds.
 */
export const TERMS_LAST_UPDATED = '2026-10-01';
