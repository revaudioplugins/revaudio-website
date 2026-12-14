// The "What's inside" pile (src/lib/walk-deck.ts): a trackpad-like scroll (one exact position per frame, no wheel
// smoothing) records every visible tag's pose per frame and prints the key numbers. Four runs: steady 800 px/s,
// a flick (2200 px/s decaying), a stop 0.62 of the way through a deal (300 px/s), back one tag (-500 px/s).
// Run from the folder that should get the t2-*.json traces, against a dev server:
//   NODE_PATH=<repo>/node_modules node tools/deck-trace/trace.cjs chromium 8954 '' revlimiter   (1312x734, real Chrome)
//   NODE_PATH=<repo>/node_modules node tools/deck-trace/trace.cjs webkit 8954 '' revlimiter     (1141x636)
// Arg 3 is a query string, e.g. '?deal=b', for a dev-only variant. Today's numbers: baseline-2026-12-14/.
const pw = require('playwright');
const [engine = 'chromium', port = '8954', q = '', slug = 'revlimiter'] = process.argv.slice(2);
const W = engine === 'webkit' ? { width: 1141, height: 636 } : { width: 1312, height: 734 };
const init = () => { localStorage.setItem('ra-cookie-consent','declined'); localStorage.setItem('ra-welcome10','got'); sessionStorage.setItem('ra-popup-shown-s','1'); sessionStorage.setItem('ra-welcome10-s','1'); };
(async () => {
  const b = await pw[engine].launch(engine === 'chromium' ? { channel: 'chrome' } : {});
  const ctx = await b.newContext({ viewport: W }); await ctx.addInitScript(init);
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto(`http://127.0.0.1:${port}/${slug}/${q}`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
  const geo = await p.evaluate(() => {
    const run = document.querySelector('[data-deck-run]'); const r = run.getBoundingClientRect();
    const grid = document.querySelector('.features.deck .walk-grid');
    const stuck = parseFloat(getComputedStyle(grid).top) + grid.offsetHeight;
    const n = document.querySelectorAll('.features.deck .walk-step').length;
    return { runTop: r.top + scrollY, runH: r.height, stuck, n, step: r.height / (n - 1 + 0.7) };
  });
  const yAt = (s) => geo.runTop - geo.stuck + ((s + 0.35) / (geo.n - 1 + 0.7)) * geo.runH;
  // profile: array of [durationMs, fn(tSec)->velocity px/s]; runs in-page with rAF, records poses of every visible tag
  const run = async (name, startS, prof, tail = 1500) => {
    await p.evaluate((y) => window.scrollTo(0, y), yAt(startS)); await p.waitForTimeout(1300);
    const rec = await p.evaluate(async ({ prof, tail }) => {
      const steps = [...document.querySelectorAll('.features.deck .walk-step')];
      const out = []; const t0 = performance.now(); let last = t0; let y = scrollY; let seg = 0, segT = 0;
      const vel = (k, t) => { const [d, kind, a, b2] = prof[k]; if (kind === 'const') return a; if (kind === 'decay') return a * Math.exp(-t / b2); return 0; };
      return await new Promise((res) => {
        const loop = (now) => {
          const dt = (now - last) / 1000; last = now;
          if (seg < prof.length) { segT += dt * 1000; if (segT > prof[seg][0]) { seg++; segT = 0; } }
          if (seg < prof.length) { y += vel(seg, segT / 1000) * dt; window.scrollTo(0, Math.round(y)); }
          const row = { t: Math.round(now - t0), sy: Math.round(scrollY), tags: [] };
          steps.forEach((el, i) => { const cs = getComputedStyle(el); if (+cs.opacity === 0) return; const m = new DOMMatrix(cs.transform); row.tags.push([i, +m.e.toFixed(1), +m.f.toFixed(1), +(Math.atan2(m.b, m.a) * 180 / Math.PI).toFixed(2), +Math.hypot(m.a, m.b).toFixed(4), +cs.opacity]); });
          out.push(row);
          if (now - t0 > prof.reduce((s, x) => s + x[0], 0) + tail) return res(out);
          requestAnimationFrame(loop);
        };
        requestAnimationFrame(loop);
      });
    }, { prof, tail });
    require('fs').writeFileSync(`t2-${name}-${engine}${q ? '-' + q.replace(/\W/g, '') : ''}.json`, JSON.stringify(rec));
    // metrics on the top-most moving tag
    let maxV = 0, maxUp = 0, parked = 0, twitch = 0; const lastPose = {};
    for (let k = 1; k < rec.length; k++) {
      const dt = (rec[k].t - rec[k - 1].t) / 1000 || 0.016;
      for (const tg of rec[k].tags) {
        const pr = rec[k - 1].tags.find((x) => x[0] === tg[0]); if (!pr) continue;
        const v = Math.hypot(tg[1] - pr[1], tg[2] - pr[2]) / dt; if (v > maxV) maxV = v;
        if (tg[2] < maxUp) maxUp = tg[2];
      }
    }
    // parked: time after the scroll stopped that the TOP tag (highest index shown) is >3 px above its rest or above
    // 101% scale. Only the top tag: covered tags rest on their messy pile offsets (y up to +-6 px).
    const stopT = prof.reduce((s, x) => s + x[0], 0);
    let parkStart = null; for (const r of rec) { if (r.t < stopT + 50) continue; const top = r.tags[r.tags.length - 1]; const up = !!top && (top[2] < -3 || top[4] > 1.01); if (up && parkStart === null) parkStart = r.t; if (!up && parkStart !== null) { parked = Math.max(parked, r.t - parkStart); parkStart = null; } }
    if (parkStart !== null) parked = Math.max(parked, rec[rec.length - 1].t - parkStart);
    console.log(engine, q || 'today', name.padEnd(10), '| max tag speed', Math.round(maxV), 'px/s | highest above rest', maxUp, 'px | hung in the air after the stop', parked, 'ms');
    return rec;
  };
  const S = geo.step;
  await run('steady800', 1, [[Math.round(2 * S / 800 * 1000), 'const', 800]]);
  await run('flick', 1, [[1400, 'decay', 2200, 0.35]]);
  await run('halfstop', 1, [[Math.round(0.62 * S / 300 * 1000), 'const', 300]]);
  await run('back', 3, [[Math.round(1 * S / 500 * 1000), 'const', -500]]);
  console.log('step px', Math.round(S), 'errors', errs.length);
  await b.close();
})();
