// The crane door's haul (src/components/CraneDropZone.astro): seconds from the crane starting to the door home. Must stay ~4.73 s
// in Chrome (Dan's 4.7 s, 2026-12-14). Run: PORT=8954 NODE_PATH=<repo>/node_modules node tools/deck-trace/door-timing.cjs chromium|webkit
// Seconds from the pickup (the crane starts the moment you scroll up from the bottom) to the door back in its seat.
const pw = require('playwright');
const engine = process.argv[2] || 'chromium';
const W = engine === 'webkit' ? { width: 1141, height: 636 } : { width: 1312, height: 734 };
const init = () => { localStorage.setItem('ra-cookie-consent','declined'); localStorage.setItem('ra-welcome10','got'); sessionStorage.setItem('ra-popup-shown-s','1'); sessionStorage.setItem('ra-welcome10-s','1'); };
(async () => {
  const b = await pw[engine].launch(engine === 'chromium' ? { channel: 'chrome' } : {});
  const ctx = await b.newContext({ viewport: W }); await ctx.addInitScript(init);
  const p = await ctx.newPage();
  await p.goto(`http://127.0.0.1:${process.env.PORT || 8954}/${process.env.SLUG || 'revlimiter'}/${process.env.Q || ''}`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
  await p.mouse.move(600, 400);
  for (let k = 0; k < 40; k++) { await p.mouse.wheel(0, 2500); await p.waitForTimeout(25); }
  await p.waitForTimeout(2500);
  await p.evaluate(() => { const z = document.querySelector('[data-crane-dropzone]'), s = document.querySelector('[data-crane-stage]'); window.__pd = {};
    new MutationObserver(() => { if (z.classList.contains('dz-pickup') && !window.__pd.a) window.__pd.a = performance.now(); }).observe(z, { attributes: true, attributeFilter: ['class'] });
    new MutationObserver(() => { if (!s.classList.contains('crane-released') && !window.__pd.b) window.__pd.b = performance.now(); }).observe(s, { attributes: true, attributeFilter: ['class'] }); });
  for (let k = 0; k < 40; k++) { await p.mouse.wheel(0, -2500); await p.waitForTimeout(20); }
  for (let i = 0; i < 300; i++) { await p.waitForTimeout(100); const d = await p.evaluate(() => window.__pd.b); if (d) break; }
  const r = await p.evaluate(() => window.__pd);
  console.log(engine, process.env.SLUG || 'revlimiter', process.env.Q || 'new', 'pickup -> home', ((r.b - r.a) / 1000).toFixed(2), 's');
  await b.close();
})();
