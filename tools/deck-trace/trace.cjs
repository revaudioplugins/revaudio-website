// The "What's inside" pile (src/lib/walk-deck.ts): a trackpad-like scroll (one exact position per frame, no wheel
// smoothing) records every visible tag's pose per frame and checks the pass marks (tasks/handoff.md, 2026-12-14).
// Runs: steady 800 px/s; a flick (2200 px/s decaying); a stop 0.62 of the way through a deal (300 px/s); "again" =
// that stop, 1.2 s still, then on the same way (a second landing shows here); back one tag (-500 px/s); a fling to the
// end and one back to the start (the counter must read 14 and 01); a resize to 800 px (no inline style may stay).
// Run from the folder that should get the t2-*.json traces, against a dev server:
//   NODE_PATH=<repo>/node_modules node tools/deck-trace/trace.cjs chromium 8954 '' revlimiter   (1312x734, real Chrome)
//   NODE_PATH=<repo>/node_modules node tools/deck-trace/trace.cjs webkit 8954 '' revlimiter     (1141x636)
// Arg 3 is a query string, e.g. '?deal=b', for a dev-only variant. Numbers of 2026-12-14: baseline-2026-12-14/.
// Columns: card/scroll = how far the fastest tag moves per px of scroll over 4 frames (timing-free; the pass mark is
// <= ~3); px/s = top speed over 4 frames (max and 95th percentile); drops = frames later than 25 ms;
// hung = ms the top tag stays >3 px above rest or >101% after the stop, and the most px it sits above rest; still = ms from the stop to the last
// frame any tag moves; relift = px the settled top tag rises when the scroll goes on the same way.
const pw = require('playwright');
const fs = require('fs');
const [engine = 'chromium', port = '8954', q = '', slug = 'revlimiter'] = process.argv.slice(2);
const W = engine === 'webkit' ? { width: 1141, height: 636 } : { width: 1312, height: 734 };
const init = () => { localStorage.setItem('ra-cookie-consent','declined'); localStorage.setItem('ra-welcome10','got'); sessionStorage.setItem('ra-popup-shown-s','1'); sessionStorage.setItem('ra-welcome10-s','1'); };
const tag = `${engine}${q ? '-' + q.replace(/\W/g, '') : ''}`;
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
  const S = geo.step;
  const summary = { engine, q: q || 'today', step: Math.round(S), runs: {} };
  // profile: array of [durationMs, kind, a, b]: 'const' a px/s, 'decay' a px/s with time constant b s. Runs in-page
  // with rAF and records every visible tag's pose per frame.
  const record = async (prof, tail) => p.evaluate(async ({ prof, tail }) => {
    const steps = [...document.querySelectorAll('.features.deck .walk-step')];
    const out = []; const t0 = performance.now(); let last = t0; let y = scrollY; let seg = 0, segT = 0;
    const vel = (k, t) => { const [, kind, a, b2] = prof[k]; if (kind === 'const') return a; if (kind === 'decay') return a * Math.exp(-t / b2); return 0; };
    const total = prof.reduce((s, x) => s + x[0], 0);
    return await new Promise((res) => {
      const loop = (now) => {
        const dt = (now - last) / 1000; last = now;
        if (seg < prof.length) { segT += dt * 1000; if (segT > prof[seg][0]) { seg++; segT = 0; } }
        if (seg < prof.length) { y += vel(seg, segT / 1000) * dt; window.scrollTo(0, Math.round(y)); }
        const row = { t: Math.round(now - t0), sy: Math.round(scrollY), tags: [] };
        steps.forEach((el, i) => { const cs = getComputedStyle(el); if (+cs.opacity === 0) return; const m = new DOMMatrix(cs.transform); row.tags.push([i, +m.e.toFixed(1), +m.f.toFixed(1), +(Math.atan2(m.b, m.a) * 180 / Math.PI).toFixed(2), +Math.hypot(m.a, m.b).toFixed(4), +cs.opacity]); });
        out.push(row);
        if (now - t0 > total + tail) return res(out);
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    });
  }, { prof, tail });
  const metrics = (rec, stopT) => {
    const speeds = []; const ratios = []; let maxUp = 0, hung = 0, lastMove = stopT, drops = 0;
    for (let k = 1; k < rec.length; k++) {
      const dtMs = rec[k].t - rec[k - 1].t; if (dtMs > 25) drops++;
      const dt = dtMs / 1000 || 0.016; const dsy = Math.abs(rec[k].sy - rec[k - 1].sy);
      let frameMax = 0, moved = false;
      for (const tg of rec[k].tags) {
        const pr = rec[k - 1].tags.find((x) => x[0] === tg[0]);
        if (!pr) { if (tg[5] > 0.02) moved = true; continue; }
        const d = Math.hypot(tg[1] - pr[1], tg[2] - pr[2]);
        frameMax = Math.max(frameMax, d);
        if (d > 0.25 || Math.abs(tg[3] - pr[3]) > 0.05 || Math.abs(tg[4] - pr[4]) > 0.0005 || Math.abs(tg[5] - pr[5]) > 0.01) moved = true;
        if (tg[2] < maxUp) maxUp = tg[2];
      }
      if (rec[k - 1].tags.some((pr) => !rec[k].tags.find((x) => x[0] === pr[0]))) moved = true;
      // Speeds over 4 frames (~67 ms): the trace sets the scroll itself, and WebKit sometimes applies it to the pile a
      // frame late (a still frame, then a double one); a window measures the motion, not that aliasing.
      if (k >= 4) {
        const a = rec[k - 4]; const wdt = (rec[k].t - a.t) / 1000 || 0.067; const wsy = Math.abs(rec[k].sy - a.sy);
        let wMax = 0;
        for (const tg of rec[k].tags) { const pr = a.tags.find((x) => x[0] === tg[0]); if (pr) wMax = Math.max(wMax, Math.hypot(tg[1] - pr[1], tg[2] - pr[2])); }
        speeds.push(wMax / wdt);
        if (wsy >= 12) ratios.push(wMax / wsy);
      }
      if (moved && rec[k].t > stopT) lastMove = rec[k].t;
    }
    // hung: time after the scroll stopped that the TOP tag (highest index shown) is >3 px above its rest or above
    // 101% scale. Only the top tag: covered tags rest on their messy pile offsets (y up to +-6 px).
    let parkStart = null; for (const r of rec) { if (r.t < stopT + 50) continue; const top = r.tags[r.tags.length - 1]; const up = !!top && (top[2] < -3 || top[4] > 1.01); if (up && parkStart === null) parkStart = r.t; if (!up && parkStart !== null) { hung = Math.max(hung, r.t - parkStart); parkStart = null; } }
    if (parkStart !== null) hung = Math.max(hung, rec[rec.length - 1].t - parkStart);
    // above: the most px the top tag sits above its rest after the stop (today's back.out hang)
    let above = 0; for (const r of rec) { if (r.t < stopT + 50) continue; const top = r.tags[r.tags.length - 1]; if (top) above = Math.max(above, -top[2]); }
    const pct = (a, x) => { if (!a.length) return 0; const s = [...a].sort((m, n) => m - n); return s[Math.min(s.length - 1, Math.floor(x * s.length))]; };
    return { maxV: Math.round(Math.max(0, ...speeds)), p95V: Math.round(pct(speeds, 0.95)), ratioMax: +Math.max(0, ...ratios).toFixed(2), ratioP95: +pct(ratios, 0.95).toFixed(2), maxUp, hung, above: +above.toFixed(1), still: Math.max(0, lastMove - stopT), drops };
  };
  const run = async (name, startS, prof, tail = 1500) => {
    await p.evaluate((y) => window.scrollTo(0, y), yAt(startS)); await p.waitForTimeout(1300);
    const rec = await record(prof, tail);
    fs.writeFileSync(`t2-${name}-${tag}.json`, JSON.stringify(rec));
    const m = metrics(rec, prof.reduce((s, x) => s + x[0], 0));
    summary.runs[name] = m;
    console.log(engine, q || 'today', name.padEnd(9), `| card/scroll max ${m.ratioMax} p95 ${m.ratioP95} | px/s max ${m.maxV} p95 ${m.p95V} | highest ${m.maxUp} px | hung ${m.hung} ms, ${m.above} px above | still ${m.still} ms | drops ${m.drops}`);
    return rec;
  };
  const only = process.env.ONLY; // ONLY=jumps: just the jump checks below
  if (!only) {
  await run('steady800', 1, [[Math.round(2 * S / 800 * 1000), 'const', 800]]);
  await run('flick', 1, [[1400, 'decay', 2200, 0.35]]);
  await run('halfstop', 1, [[Math.round(0.62 * S / 300 * 1000), 'const', 300]]);
  await run('back', 3, [[Math.round(1 * S / 500 * 1000), 'const', -500]]);
  // again: the half stop, 1.2 s still, then on the same way for 0.3 of a stretch. relift = how far the tag that was on
  // top at the end of the wait goes up (or grows) while the scroll goes on; today it lands a second time here.
  {
    const d1 = Math.round(0.62 * S / 300 * 1000), d2 = Math.round(0.3 * S / 300 * 1000);
    await p.evaluate((y) => window.scrollTo(0, y), yAt(1)); await p.waitForTimeout(1300);
    const rec = await record([[d1, 'const', 300], [1200, 'const', 0], [d2, 'const', 300]], 1000);
    fs.writeFileSync(`t2-again-${tag}.json`, JSON.stringify(rec));
    const tC = d1 + 1200; const before = [...rec].reverse().find((r) => r.t < tC);
    const top = before.tags[before.tags.length - 1];
    let relift = 0, grow = 0;
    for (const r of rec) { if (r.t < tC) continue; const tg = r.tags.find((x) => x[0] === top[0]); if (!tg) continue; relift = Math.max(relift, top[2] - tg[2]); grow = Math.max(grow, tg[4] - top[4]); }
    const settleM = metrics(rec.filter((r) => r.t < tC), d1);
    summary.runs.again = { relift: +relift.toFixed(1), grow: +grow.toFixed(4), stillAfterFirstStop: settleM.still, topIdx: top[0] };
    console.log(engine, q || 'today', 'again    ', `| settled top tag ${top[0] + 1} at y ${top[2]}; going on the same way it rises ${relift.toFixed(1)} px, grows ${(grow * 100).toFixed(2)}% | still after the first stop ${settleM.still} ms`);
  }
  // flings to both ends: the counter and the top tag's rest pose; landings fired (dev counter, B only)
  const readOut = () => p.evaluate(() => {
    const cur = document.querySelector('.features.deck .walk-count .wc-cur')?.textContent?.trim();
    const steps = [...document.querySelectorAll('.features.deck .walk-step')];
    const vis = steps.map((el, i) => [i, el]).filter(([, el]) => +getComputedStyle(el).opacity > 0);
    const [i, el] = vis[vis.length - 1]; const m = new DOMMatrix(getComputedStyle(el).transform);
    return { cur, top: i + 1, pose: [+m.e.toFixed(2), +m.f.toFixed(2), +(Math.atan2(m.b, m.a) * 180 / Math.PI).toFixed(2), +Math.hypot(m.a, m.b).toFixed(4)], landings: window.__deckLandings ?? null };
  });
  {
    await p.evaluate((y) => window.scrollTo(0, y), yAt(-0.3)); await p.waitForTimeout(1300);
    const l0 = (await readOut()).landings;
    await record([[1600, 'decay', 9000, 0.5]], 1500);   // ~4,300 px: past the last tag
    const end = await readOut();
    await record([[1800, 'decay', -9000, 0.6]], 1500);  // ~5,100 px back: before the first
    const start = await readOut();
    const fired = end.landings === null ? null : end.landings - (l0 ?? 0);
    summary.runs.fling = { end, start, landingsOnFling: fired };
    console.log(engine, q || 'today', 'fling    ', `| to the end: counter ${end.cur}, top tag ${end.top} pose ${JSON.stringify(end.pose)} | back: counter ${start.cur}, top tag ${start.top} pose ${JSON.stringify(start.pose)} | timed landings during the fling: ${fired ?? 'n/a'}`);
  }
  }
  // jumps: a stop part-way settles; then a refresh (resize away and back) and, on the dev server, a motion swap must
  // leave the top tag at rest, not pop it back to the part-way pose. Then the resize to 800 px must leave no style.
  const topPose = () => p.evaluate(() => {
    const vis = [...document.querySelectorAll('.features.deck .walk-step')].filter((el) => +getComputedStyle(el).opacity > 0);
    const m = new DOMMatrix(getComputedStyle(vis[vis.length - 1]).transform);
    return [+m.e.toFixed(1), +m.f.toFixed(1), +(Math.atan2(m.b, m.a) * 180 / Math.PI).toFixed(2), +Math.hypot(m.a, m.b).toFixed(4)];
  });
  const atRest = (q) => Math.abs(q[0]) < 0.6 && Math.abs(q[1]) < 0.6 && Math.abs(q[2]) < 0.1 && Math.abs(q[3] - 1) < 0.002;
  {
    await p.evaluate((y) => window.scrollTo(0, y), yAt(2)); await p.waitForTimeout(900);
    await record([[Math.round(0.62 * S / 300 * 1000), 'const', 300]], 1200); // stop part-way, let it settle
    const settled = await topPose();
    await p.setViewportSize({ width: W.width, height: W.height - 40 }); await p.waitForTimeout(700);
    await p.setViewportSize(W); await p.waitForTimeout(700);
    const afterRefresh = await topPose();
    let afterSwap = null;
    const hasDeck = await p.evaluate(() => !!window.__deck);
    if (hasDeck) { await p.evaluate(() => window.__deck.set(window.__deck.get())); await p.waitForTimeout(700); afterSwap = await topPose(); }
    const ok = atRest(settled) && atRest(afterRefresh) && (!afterSwap || atRest(afterSwap));
    summary.runs.jumps = { settled, afterRefresh, afterSwap, ok };
    console.log(engine, q || 'today', 'jumps    ', `| ${ok ? 'ok' : 'FAIL'}: settled ${JSON.stringify(settled)}, after a refresh ${JSON.stringify(afterRefresh)}, after a swap ${JSON.stringify(afterSwap)} (rest = [0,0,0,1])`);
  }
  // resize to 800 px: the pile turns off and must leave no inline style on any tag; back to laptop: on again
  {
    await p.evaluate((y) => window.scrollTo(0, y), yAt(2.5)); await p.waitForTimeout(700);
    await p.setViewportSize({ width: 800, height: W.height }); await p.waitForTimeout(900);
    const off = await p.evaluate(() => ({ deck: !!document.querySelector('.features.deck'), styled: [...document.querySelectorAll('[data-walk-step]')].filter((el) => (el.getAttribute('style') || '').trim()).length }));
    await p.setViewportSize(W); await p.waitForTimeout(900);
    const back = await p.evaluate(() => !!document.querySelector('.features.deck'));
    summary.runs.resize = { ...off, backOn: back };
    console.log(engine, q || 'today', 'resize   ', `| at 800 px: pile ${off.deck ? 'STILL ON' : 'off'}, tags with inline style ${off.styled} | back at ${W.width} px: pile ${back ? 'on' : 'OFF'}`);
  }
  summary.errors = errs;
  fs.writeFileSync(`summary-${tag}.json`, JSON.stringify(summary, null, 1));
  console.log('step px', Math.round(S), 'errors', errs.length, errs.slice(0, 3).join(' | '));
  await b.close();
})();
