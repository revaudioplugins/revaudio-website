// MIRROR OF revaudio-shared skills/tuning-bench/templates/texture-kit/modules/worn-print.js @ e9aac9a (the texture bench's kit, Dan 2026-12-14). Copy it again from there; never edit it here.
/* texture-kit · modules/worn-print.js — the letters as an old print that has been used a lot (INTERFACE.md).
   An enamel badge, a screen-printed decal, a cinema print run many times: film grain on the ink, small pits and nicks
   that stay put, patchy ink that did not take, a slight aged cast, and now and then a scratch or a few dust specks.
   How: one copy (clone) of each line over it, its text transparent and the texture as background layers clipped to
   the text (background-clip:text) on every element that holds text. So the texture sits on the letter faces only:
   never on the glass, never on the line's own glow or 3D side, and it rises, turns and skews with the line. The
   tiles are small canvas PNGs (data: URIs, real alpha) made once per page load from a fixed seed; a value change
   repaints only that tile's alpha. Motion (grain boil, scratches, dust) is a few CSS variables on the copies, stepped
   at most ~12 times a second from frame(). */
(function () {
  // one seed per page load: the grain, pits and ink patches stay the same through Replay, retargeting and value changes
  let seed = (Math.random() * 4294967296) >>> 0;
  const rnd = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const G = 96;                       // grain tile, canvas px (one = "Grain size" design px)
  const WT = 160;                     // wear tile, canvas px = design px
  const IW = 200, IH = 60, IS = 4;    // ink tile, canvas px; one = IS design px (soft patches 40-ish px across)
  const grainN = Float32Array.from({ length: G * G }, () => rnd() + rnd() + rnd() + rnd() - 2);   // ~gaussian, signed
  const pits = [];
  for (let i = 0; i < 18; i++) {      // pits and chips: 1-3 dots each, a few bigger
    const x = rnd() * WT, y = rnd() * WT, n = 1 + Math.floor(rnd() * 3), big = rnd() < 0.15;
    for (let k = 0; k < n; k++) pits.push({ x: x + (rnd() - 0.5) * 3, y: y + (rnd() - 0.5) * 3, r: (big ? 1.1 : 0.45) + rnd() * (big ? 1.1 : 0.7), a: 0.55 + rnd() * 0.4 });
  }
  const nicks = Array.from({ length: 4 }, () => ({ x: rnd() * WT, y: rnd() * WT, l: 4 + rnd() * 10, ang: (rnd() - 0.5) * 1.2 + (rnd() < 0.5 ? 0 : Math.PI / 2), a: 0.3 + rnd() * 0.2 }));
  const inkV = (() => {               // two octaves of smooth value noise, tiling, 0..1
    const lat = (c, r) => { const g = Array.from({ length: r * c }, rnd); return (x, y) => g[(((y % r) + r) % r) * c + (((x % c) + c) % c)]; };
    const o1 = lat(20, 6), o2 = lat(50, 15);
    const sm = (t) => t * t * (3 - 2 * t);
    const val = (f, cx, cy) => { const x0 = Math.floor(cx), y0 = Math.floor(cy), fx = sm(cx - x0), fy = sm(cy - y0);
      const a = f(x0, y0) + (f(x0 + 1, y0) - f(x0, y0)) * fx, b = f(x0, y0 + 1) + (f(x0 + 1, y0 + 1) - f(x0, y0 + 1)) * fx; return a + (b - a) * fy; };
    const out = new Float32Array(IW * IH);
    for (let y = 0; y < IH; y++) for (let x = 0; x < IW; x++) out[y * IW + x] = 0.72 * val(o1, x / 10, y / 10) + 0.28 * val(o2, x / 4, y / 4);
    return out;
  })();
  const lineOff = {};                 // per line: where its pits and ink patches start (fixed per load)
  const offFor = (id) => lineOff[id] || (lineOff[id] = { wx: rnd() * WT, wy: rnd() * WT, ix: rnd() * IW * IS, iy: rnd() * IH * IS });

  const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), c); return c.toDataURL('image/png'); };
  const img = {
    grain: (s) => (s <= 0 ? 'none' : 'url("' + canvas(G, G, (g) => {
      const d = g.createImageData(G, G), D = d.data;
      for (let i = 0; i < G * G; i++) {
        const n = grainN[i], dark = n < 0;
        D[i * 4] = dark ? 18 : 255; D[i * 4 + 1] = dark ? 11 : 243; D[i * 4 + 2] = dark ? 6 : 222;
        D[i * 4 + 3] = Math.min(235, Math.abs(n) * s * (dark ? 0.12 : 0.045) * 255);
      }
      g.putImageData(d, 0, 0);
    }) + '")'),
    wear: (s) => (s <= 0 ? 'none' : 'url("' + canvas(WT, WT, (g) => {
      for (const p of pits) for (const dx of [-WT, 0, WT]) for (const dy of [-WT, 0, WT]) {   // drawn wrapped: the tile repeats
        g.fillStyle = `rgb(16 9 5 / ${Math.min(0.95, p.a * s * 0.27)})`;
        g.beginPath(); g.arc(p.x + dx, p.y + dy, p.r, 0, Math.PI * 2); g.fill();
      }
      g.lineCap = 'round'; g.lineWidth = 0.7;
      for (const k of nicks) {
        g.strokeStyle = `rgb(16 9 5 / ${Math.min(0.9, k.a * s * 0.45)})`;
        g.beginPath(); g.moveTo(k.x, k.y); g.lineTo(k.x + Math.cos(k.ang) * k.l, k.y + Math.sin(k.ang) * k.l); g.stroke();
      }
    }) + '")'),
    // the thin patches with the aged cast baked in (one layer instead of two: the copy repaints with the line)
    ink: ([s, tint, hex]) => (s <= 0 && tint <= 0 ? 'none' : 'url("' + canvas(IW, IH, (g) => {
      const d = g.createImageData(IW, IH), D = d.data, m = /^#?([0-9a-f]{6})$/i.exec(hex || ''), h = m ? parseInt(m[1], 16) : 0xa8743c;
      const tc = [h >> 16, (h >> 8) & 255, h & 255], ta = Math.min(0.5, Math.max(0, tint) * 0.05), pc = [22, 13, 7];
      for (let i = 0; i < IW * IH; i++) {
        const v = inkV[i], t = Math.max(0, Math.min(1, (v - 0.48) / 0.34));
        const pa = Math.min(0.86, (t * t * (3 - 2 * t) * 0.105 + v * 0.02) * Math.max(0, s)), a = pa + ta * (1 - pa);
        for (let c = 0; c < 3; c++) D[i * 4 + c] = a ? (pc[c] * pa + tc[c] * ta * (1 - pa)) / a : 0;
        D[i * 4 + 3] = a * 255;
      }
      g.putImageData(d, 0, 0);
    }) + '")'),
  };

  const M = '.kt-w[data-kt-mod="worn-print"]';
  const C = M + ' .wp-c';
  const dust = [1, 2, 3].map((n) => `radial-gradient(circle var(--wp-d${n}r) at calc(var(--wp-d${n}x) - var(--wp-ox)) calc(var(--wp-d${n}y) - var(--wp-oy)), var(--wp-d${n}c) 40%, transparent 100%)`);
  // at rest three layers (pits, grain, ink + cast); while a scratch or dust shows, four more on top (.wp-live)
  const BASE = {
    size: `calc(${WT} * var(--kt-u)) calc(${WT} * var(--kt-u)),calc(${G} * var(--worn-print-gsize) * var(--kt-u)) calc(${G} * var(--worn-print-gsize) * var(--kt-u)),calc(${IW * IS} * var(--kt-u)) calc(${IH * IS} * var(--kt-u))`,
    pos: 'calc(var(--wp-wx) - var(--wp-ox)) calc(var(--wp-wy) - var(--wp-oy)),var(--wp-gx) var(--wp-gy),calc(var(--wp-ix) - var(--wp-ox)) calc(var(--wp-iy) - var(--wp-oy))',
  };
  const DUST = dust.join(',');
  const CSS = `
${C}{--wp-scol:transparent;--wp-sx:-999px;--wp-sw:1px;--wp-gx:0px;--wp-gy:0px;--wp-ix:0px;--wp-iy:0px;--wp-wx:0px;--wp-wy:0px;
  --wp-d1x:-99px;--wp-d1y:-99px;--wp-d1r:1px;--wp-d1c:transparent;--wp-d2x:-99px;--wp-d2y:-99px;--wp-d2r:1px;--wp-d2c:transparent;
  --wp-d3x:-99px;--wp-d3y:-99px;--wp-d3r:1px;--wp-d3c:transparent;--wp-ox:0px;--wp-oy:0px}
${C}{will-change:transform}
${C},${C} *{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important;-webkit-text-stroke:0!important;filter:none!important;box-shadow:none!important}
${C}:not(.wp-ink),${C} :not(.wp-ink){background:none!important}
${C}::before,${C}::after,${C} *::before,${C} *::after{visibility:hidden!important}
${C}.wp-ink,${C} .wp-ink{
  background-size:${BASE.size}!important;background-position:${BASE.pos}!important;
  background-repeat:repeat!important;-webkit-background-clip:text!important;background-clip:text!important}
${C}.wp-live.wp-ink,${C}.wp-live .wp-ink{
  background-size:auto,auto,auto,var(--wp-sw) 100%,${BASE.size}!important;
  background-position:0 0,0 0,0 0,calc(var(--wp-sx) - var(--wp-ox)) 0,${BASE.pos}!important;
  background-repeat:no-repeat,no-repeat,no-repeat,no-repeat,repeat,repeat,repeat!important}
`;

  // the elements of a copy that hold text themselves (a line, or its words when they are their own boxes)
  const leavesOf = (root) => [root, ...root.querySelectorAll('*')].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()));
  const offsetIn = (el, root) => { let x = 0, y = 0, n = el; while (n && n !== root) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; } return { x, y }; };
  const setv = (el, k, v) => el.style.setProperty(k, v);

  const imgCss = (ctx) => {
    const W = ctx._wp, p = ctx.p, key = (k, v) => { const j = JSON.stringify(v); if (W.k[k] !== j) { W.k[k] = j; W.u[k] = img[k](v); } };
    key('grain', +p.grain); key('wear', +p.wear); key('ink', [+p.ink, +p.tint, p.tintc]);
    // the tiles go into the rules as they are, never through a CSS variable: a variable holding a long data: URI is
    // parsed again on every style change of the copy (each grain step, each frame of the page's own tape faults)
    const im = `${W.u.wear},${W.u.grain},${W.u.ink}`;
    if (im === W.im) return;                               // boil, size, scratches: no new tiles, nothing to rewrite
    W.im = im;
    W.style.textContent = `${C}.wp-ink,${C} .wp-ink{background-image:${im}!important}
${C}.wp-live.wp-ink,${C}.wp-live .wp-ink{background-image:${DUST},linear-gradient(var(--wp-scol),var(--wp-scol)),${im}!important}`;
  };

  // a scratch: one screen x, through every copy it crosses (as a scratch runs down the whole film frame)
  const startScratch = (ctx, now, amt) => {
    const W = ctx._wp, L = W.lines; if (!L.length) return;
    const pick = L[Math.floor(Math.random() * L.length)], pr = pick.el.getBoundingClientRect(), pk = pick.el.offsetWidth ? pr.width / pick.el.offsetWidth : 1;
    const lf = pick.leaves[Math.floor(Math.random() * pick.leaves.length)] || { x: 0, w: pick.el.offsetWidth };
    const sx = pr.left + (lf.x + (0.06 + Math.random() * 0.88) * lf.w) * pk;   // on a word, not in the gap between two
    const light = Math.random() < 0.8;
    W.scr = { until: now + 260 + Math.random() * 640 * Math.min(1.5, amt), light, a: Math.min(0.75, 0.42 * Math.sqrt(amt)), w: (0.7 + Math.random() * 0.8) * ctx.u, xs: [] };
    for (const l of L) { const r = l.el.getBoundingClientRect(); const k = l.el.offsetWidth ? r.width / l.el.offsetWidth : 1; W.scr.xs.push((sx - r.left) / (k || 1)); }
    live(W);
  };
  const stepScratch = (ctx, now) => {
    const W = ctx._wp, S = W.scr;
    if (!S) return;
    if (now > S.until) { W.lines.forEach((l) => setv(l.c, '--wp-scol', 'transparent')); W.scr = null; live(W); return; }
    const f = 0.55 + Math.random() * 0.45;                // film scratches flicker and wander a little
    W.lines.forEach((l, i) => {
      S.xs[i] += (Math.random() - 0.5) * 0.9 * ctx.u;
      setv(l.c, '--wp-sx', S.xs[i].toFixed(2) + 'px');
      setv(l.c, '--wp-sw', S.w.toFixed(2) + 'px');
      setv(l.c, '--wp-scol', S.light ? `rgb(255 246 228 / ${(S.a * f).toFixed(3)})` : `rgb(14 9 5 / ${(S.a * 1.15 * f).toFixed(3)})`);
    });
  };
  const live = (W) => { const on = !!(W.scr || W.dustOff); for (const l of W.lines) l.c.classList.toggle('wp-live', on); };
  // dust: one to three specks on the letters for a frame or two (dust on a film print shows for one frame)
  const clearDust = (W) => { for (const l of W.lines) for (const n of [1, 2, 3]) setv(l.c, `--wp-d${n}c`, 'transparent'); };
  const putDust = (ctx, n, amt) => {
    const W = ctx._wp; clearDust(W);
    for (let i = 1; i <= n; i++) {
      const l = W.lines[Math.floor(Math.random() * W.lines.length)], lf = l.leaves[Math.floor(Math.random() * l.leaves.length)];
      if (!lf) continue;
      const light = Math.random() < 0.25;
      setv(l.c, `--wp-d${i}x`, (lf.x + Math.random() * lf.w).toFixed(1) + 'px');
      setv(l.c, `--wp-d${i}y`, (lf.y + (0.15 + Math.random() * 0.7) * lf.h).toFixed(1) + 'px');
      setv(l.c, `--wp-d${i}r`, ((0.8 + Math.random() * 1.6) * ctx.u).toFixed(2) + 'px');
      const a = Math.min(0.9, (light ? 0.5 : 0.7) * Math.min(1.4, amt));
      setv(l.c, `--wp-d${i}c`, light ? `rgb(255 246 228 / ${a.toFixed(2)})` : `rgb(12 8 5 / ${a.toFixed(2)})`);
    }
    W.dustOff = ctx.now() + 45 + Math.random() * 70;
    live(W);
  };

  TextureKit.register({
    id: 'worn-print',
    name: 'Worn print',
    desc: 'The letters as an old print used a lot: grain, pits, patchy ink, a scratch now and then',
    order: 40,
    defaultTarget: 'all',
    params: [
      { key: 'grain', label: 'Grain', min: 0, max: 3, step: 0.05, def: 1, tip: 'Fine film grain on the letters only (never on the glass around them). 1 = felt more than seen' },
      { key: 'gsize', label: 'Grain size', unit: 'px', min: 0.5, max: 4, step: 0.1, def: 1.3, tip: 'How big one grain is. Small = a fine cinema print, big = a coarse decal' },
      { key: 'boil', label: 'Grain boil', unit: '/s', min: 0, max: 12, step: 1, def: 6, tip: 'How many times a second the grain changes, like film running. 0 = still, like a printed badge. Each change repaints the letters: 12 costs the most' },
      { key: 'wear', label: 'Wear', min: 0, max: 3, step: 0.05, def: 1, tip: 'Small pits, chips and nicks in the ink that stay put, like a badge handled for years' },
      { key: 'ink', label: 'Uneven ink', min: 0, max: 3, step: 0.05, def: 1, tip: 'Soft patches where the ink is thinner, as if it did not take everywhere. Fixed for this page load' },
      { key: 'drift', label: 'Ink drift', min: 0, max: 1, step: 0.05, def: 0, tip: 'The thin patches creep very slowly, like a print shifting in the gate. Repaints the letters about 12 times a second while on' },
      { key: 'scratch', label: 'Scratches', min: 0, max: 3, step: 0.05, def: 1, tip: 'Now and then a thin scratch runs down through the letters for a moment, or a few dust specks flash on them. Higher = more often and a little stronger' },
      { key: 'tint', label: 'Ink colour shift', min: 0, max: 3, step: 0.05, def: 1, tip: 'A slight aged cast on the ink, toward the colour below. 0 = the colours as designed' },
      { key: 'tintc', label: 'Age colour', type: 'color', def: '#a8743c', tip: 'The colour old ink turns toward (an amber brown by default)' },
    ],
    setup(ctx) {
      const W = (ctx._wp = { lines: [], k: {}, u: {}, scr: null, dustOff: 0, burst: 0, nextScr: 0, nextDust: 0, step: 0, boil: 0, drift: 0 });
      ctx.css(CSS);
      W.style = ctx.css('');
      imgCss(ctx);
      // one copy per LINE, also when the module applies to all: a copy of the whole block would sit outside it and
      // stay behind when the page moves the block (today's tape snags it sideways)
      const lines = ctx.targets().flatMap((t) => (t.group ? ctx.all().filter((x) => !x.group) : [t]));
      for (const t of lines) {
        const c = ctx.clone(t.id);
        if (!c) continue;
        c.classList.add('wp-c');
        const leaves = leavesOf(c).map((e) => {
          e.classList.add('wp-ink');
          const o = offsetIn(e, c);
          setv(e, '--wp-ox', o.x + 'px'); setv(e, '--wp-oy', o.y + 'px');
          return { x: o.x, y: o.y, w: e.offsetWidth, h: e.offsetHeight };
        });
        const o = offFor(t.id);
        setv(c, '--wp-wx', o.wx.toFixed(1) + 'px'); setv(c, '--wp-wy', o.wy.toFixed(1) + 'px');
        setv(c, '--wp-ix', o.ix.toFixed(1) + 'px'); setv(c, '--wp-iy', o.iy.toFixed(1) + 'px');
        W.lines.push({ id: t.id, el: t.el, c, leaves, o });
      }
    },
    update(ctx) { if (ctx._wp) imgCss(ctx); },
    frame(ctx, now) {
      const W = ctx._wp, p = ctx.p;
      if (!W || !W.lines.length || now - W.step < 80) return;       // ~12 steps a second at most
      W.step = now;
      if (p.boil > 0 && p.grain > 0 && now - W.boil >= 1000 / p.boil) {
        W.boil = now;
        const t = G * p.gsize * ctx.u;
        for (const l of W.lines) { setv(l.c, '--wp-gx', (Math.random() * t).toFixed(1) + 'px'); setv(l.c, '--wp-gy', (Math.random() * t).toFixed(1) + 'px'); }
      }
      if (p.drift > 0 && p.ink > 0) {
        W.drift += 0.08 * p.drift * ctx.u;                             // about 1 px a second at 1
        for (const l of W.lines) { setv(l.c, '--wp-ix', (l.o.ix + W.drift).toFixed(2) + 'px'); setv(l.c, '--wp-iy', (l.o.iy + Math.sin(now / 9000) * 14 * p.drift * ctx.u).toFixed(2) + 'px'); }
      }
      const s = +p.scratch, burst = now < W.burst;
      if (W.dustOff && now > W.dustOff) { clearDust(W); W.dustOff = 0; live(W); }
      if (s > 0 || burst) {
        if (!W.nextScr) W.nextScr = now + 1500 + Math.random() * 7000 / Math.max(s, 0.1);
        if (!W.nextDust) W.nextDust = now + 800 + Math.random() * 2600 / Math.max(s, 0.1);
        if (s > 0 && !W.scr && now > W.nextScr) { startScratch(ctx, now, s); W.nextScr = now + (2500 + Math.random() * 9000) / s; }
        if (burst ? Math.random() < 0.6 : (s > 0 && now > W.nextDust)) {
          putDust(ctx, burst ? 2 + Math.floor(Math.random() * 2) : 1 + Math.floor(Math.random() * Math.min(3, 1 + s)), burst ? W.burstAmt : s);
          W.nextDust = now + (900 + Math.random() * 3200) / Math.max(s, 0.1);
        }
      }
      stepScratch(ctx, now);
    },
    moves: [
      { id: 'weave', name: 'Gate weave', def: { on: true, amt: 1, w: 0.6 },
        tip: 'The print shivers a pixel or two for half a second, like film riding loose in the projector gate, then settles exactly where it was',
        run(ctx, targets, amt) {
          const k = amt * ctx.u, P = [[0, 0], [0.6, -1.1], [-0.5, 0.7], [0.8, 0.3], [-0.3, -0.9], [0.4, 0.5], [-0.2, -0.3], [0, 0]];
          for (const t of targets) t.wrap.animate(P.map(([x, y]) => ({ transform: `translate(${(x * k).toFixed(2)}px,${(y * k).toFixed(2)}px)`, easing: 'steps(1,end)' })), { duration: 520 });
          return 560;
        } },
      { id: 'dust', name: 'Dust burst', def: { on: true, amt: 1, w: 0.6 },
        tip: 'A flurry of dust specks and one scratch over the letters for under half a second, as when a dirty reel runs',
        run(ctx, targets, amt) {
          const W = ctx._wp, now = ctx.now();
          if (!W || !W.lines.length) return 420;
          if (amt <= 0) return 420;
          W.burst = now + 400; W.burstAmt = amt;
          startScratch(ctx, now, Math.max(1, amt)); W.scr.until = now + 380;
          stepScratch(ctx, now); putDust(ctx, 2 + Math.floor(Math.random() * 2), amt);   // at once, not at the next step
          return 420;
        } },
    ],
  });
})();
