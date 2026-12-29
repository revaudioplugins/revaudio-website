/* The home TV's loading stage (TempHero.astro): the parts that run before the TV is in the page, both put in by
   index.astro. STAGE_ART, in the head ahead of the stylesheets, sends the gauge's pictures on their way at once: asked
   for after the styles (where the stage is decided), they came after the page's own code on a slow line and the gauge
   never had its turn (a 200 KB/s line, 2026-12-13). Only the garage's visitors (html.ho-on, decided later) get them for
   nothing, and the garage is a pin only for now (HomeOpening.astro, SHARE 0). STAGE_START goes just before <WordWall>,
   after HomeOpening's gate, so the stage is decided (html.th-on, html.ld-on) before the TV's set is parsed: a first paint
   in the middle of a slow page never shows the cabinet ahead of its turn.

   The pictures: RevLimiter's own gauge in layers (Dan 2026-12-11: "the real gauge of Rev Limiter ... just like really
   pixelated"), each the 512 level that the gauge's code (src/lib/revlimiter-gauge.js, the bench's own) makes of the
   plugin's 1024 layers, cut the same way by the bench's tools/cut512.cjs
   (~/Pictures/project-renders/revaudio/2026-12-11-revlimiter-gauge-bench/), so every level the code makes on the site is
   the bench's. The lamp is the plugin's check engine glow at its own size (the code reads a box of its pixels). No
   REVAUDIO name layer: Dan's gauge reads REVLIMITER.
   Light enough to come before a slow page is ready (66 KB; at 124 KB they came after it on a 200 KB/s line, so the gauge
   never showed): the ring and the marks are AVIF (colour 55, edges 70), the glass WebP 70 with its edges at 50, the
   rest WebP 80-90. Drawn through the gauge's code they are nearer the bench's own pictures than the 124 KB set was
   (2026-12-13: mean 1.8 of 255 off, at most 12, over the dark glass). A browser without AVIF gets no gauge: the frame,
   then the switch-on, as on a quick page. */
import face from '../assets/loading-gauge/face.webp';
import ring from '../assets/loading-gauge/ring.avif';
import ticks from '../assets/loading-gauge/ticks.avif';
import glass from '../assets/loading-gauge/glass.webp';
import carets from '../assets/loading-gauge/carets.webp';
import hub from '../assets/loading-gauge/hub.webp';
import needle from '../assets/loading-gauge/needle.webp';
import name from '../assets/loading-gauge/name.webp';
import lamp from '../assets/loading-gauge/lamp.webp';

export const GAUGE_ART: Record<string, string> = {
  face: face.src, ring: ring.src, ticks: ticks.src, glass: glass.src, carets: carets.src,
  hub: hub.src, needle: needle.src, name: name.src, lamp: lamp.src,
};

// the pictures, where the stage can play: not high contrast, a link straight to a plugin, or a Christmas arrival (all
// known in the head; the garage is not, see the top)
export const STAGE_ART = `(function () {
  var H = document.documentElement;
  if (H.classList.contains('hc') || H.classList.contains('xm-arrive') || H.classList.contains('ny-arrive') || location.hash || /[?&](plugin|cat)=/.test(location.search)) return;
  // first in the line with the page's own code and type: on a slow line the hidden menu's pictures would take it
  var art = ${JSON.stringify(GAUGE_ART)}, L = window.__thArt = {};
  for (var k in art) { var i = new Image(); i.decoding = 'async'; i.fetchPriority = 'high'; i.src = art[k]; i.k = k; L[k] = i; }
})();`;

export const STAGE_START = `(function () {
  var H = document.documentElement, q = location.search;
  // not where the garage plays (its walk ends on the TV), high contrast (the plain list), a link straight to a plugin
  // (?plugin= / ?cat= / #...)
  if (H.classList.contains('ho-on') || H.classList.contains('hc') || location.hash || /[?&](plugin|cat)=/.test(q)) return;
  H.classList.add('th-on');
  // the season's cover (BaseLayout's xm-arrive / ny-arrive) is the wait on an arrival from another page: no stage under it
  if (H.classList.contains('xm-arrive') || H.classList.contains('ny-arrive')) return;
  H.classList.add('ld-on');
  // the set is on screen by 1.5 s whatever becomes of the stage's own script (which fades it in sooner)
  setTimeout(function () { if (H.classList.contains('ld-on')) H.classList.add('ld-fr'); }, 1500);
})();`;
