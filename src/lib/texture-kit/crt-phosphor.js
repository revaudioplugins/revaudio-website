// MIRROR OF revaudio-shared skills/tuning-bench/templates/texture-kit/modules/crt-phosphor.js @ e9aac9a (the texture bench's kit, Dan 2026-12-14). Copy it again from there; never edit it here.
/* texture-kit · modules/crt-phosphor.js — the light of an old picture tube (INTERFACE.md).
   Bloom, afterglow, flicker, scanlines across the letters, gun convergence; three tube moves (a brightness pop, a degauss,
   a raster squash). How it is built:
   - Standing layers are copies of each LINE (ctx.clone), even when the module applies to All: a copy sits in this
     module's wrapper of that line, so it rides everything that moves the block (the page's own tape faults, outer
     modules). Bloom and the convergence copies sit BEHIND the line (only what spills past the letters shows, the faces
     stay exact); the scanline copy sits on top with its text cut out of a striped background (the letters only, never
     the glass). Copies drop the line's text-shadows and ::before/::after (no 3D side, no glint) so they stay cheap.
   - A module nested inside this one (a higher order) that moves its wrapper: its transform is copied onto the layers
     each frame while it is on, so they keep up with it.
   - Afterglow: while any module's glitch runs (the glitch hook) the line's place on screen is sampled each frame; when it
     jumps, a frozen copy stays where it was and fades (phosphor persistence). Outer moves are cancelled out by measuring.
   - Flicker is a CSS opacity animation on the wrapper (compositor only). Nothing here reads the visitor's motion setting:
     the kit turns the module off under reduced motion. */
(function () {
  const ID = 'crt-phosphor';
  const V = (k) => `var(--${ID}-${k})`;
  const U = 'var(--kt-u)';
  let S = null; // this page's working state (one kit per page)

  // ---- small helpers ------------------------------------------------------------------------------------------
  const nodes = (root, skipOvl) => {
    const out = [root];
    const walk = (n) => { for (const k of n.children) { if (skipOvl && k.hasAttribute('data-kt-ovl')) continue; out.push(k); walk(k); } };
    walk(root);
    return out;
  };
  // a copy moved into its container restarts its CSS animations: put them back in step with the line's
  const sync = (a, b, freeze) => {
    const A = nodes(a, true), B = nodes(b, false);
    const key = (list, an) => list.indexOf(an.effect && an.effect.target) + '|' + ((an.effect && an.effect.pseudoElement) || '') + '|' + (an.animationName || '');
    const at = {};
    for (const an of a.getAnimations({ subtree: true })) at[key(A, an)] = an;
    for (const bn of b.getAnimations({ subtree: true })) {
      const an = at[key(B, bn)];
      if (an && an.currentTime != null) bn.currentTime = an.currentTime;
      if (freeze || (an && an.playState === 'paused')) bn.pause();
    }
  };
  const mid = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width }; };
  const scaleOf = (t) => { const s = t.wrap.closest('.kt-slot') || t.wrap; return (s.getBoundingClientRect().width / (s.offsetWidth || 1)) || 1; };
  const lines = (ctx) => { const t = ctx.targets()[0]; return !t ? [] : t.group ? ctx.all().filter((x) => !x.group) : [t]; };
  // the transform of one element as a matrix (translate, rotate, scale, then transform: CSS order)
  const matOf = (cs) => {
    let m = new DOMMatrix();
    if (cs.translate && cs.translate !== 'none') { const p = cs.translate.split(' ').map(parseFloat); m = m.translate(p[0] || 0, p[1] || 0); }
    if (cs.rotate && cs.rotate !== 'none') { const p = cs.rotate.split(' '); const a = parseFloat(p[p.length - 1]) || 0; m = m.rotate(/turn$/.test(p[p.length - 1]) ? a * 360 : /rad$/.test(p[p.length - 1]) ? a * 57.2958 : a); }
    if (cs.scale && cs.scale !== 'none') { const p = cs.scale.split(' ').map(parseFloat); m = m.scale(p[0], p.length > 1 ? p[1] : p[0]); }
    if (cs.transform && cs.transform !== 'none') m = m.multiply(new DOMMatrix(cs.transform));
    return m;
  };
  const angOf = (el) => { const m = matOf(getComputedStyle(el)); return Math.atan2(m.b, m.a) * 57.2958; };

  // a layer: a container of ours in this module's wrapper of a line, holding a copy of the line
  const layer = (ctx, t, cls, behind, freeze) => {
    const box = ctx.ovl('div', t.id, 'crt-L ' + cls);
    if (!box) return null;
    // behind = under the line even when the line is a plain in-flow box (no transform): z-index -1 inside our wrapper,
    // which gets isolation (its own stacking context; no change to layout)
    if (behind) { t.wrap.insertBefore(box, t.wrap.firstChild); box.classList.add('crt-back'); t.wrap.classList.add('crt-iso'); }
    const c = ctx.clone(t.id);
    if (!c) { box.remove(); return null; }
    box.append(c);
    try { sync(t.el, c, freeze); } catch (e) { /* timing only */ }
    return { box, c, t };
  };
  // the module wrappers between ours and the line (nested inside this one): their moves are copied onto our layers
  const chainOf = (t) => { const out = []; let n = t.wrap.firstElementChild; while (n && n !== t.el) { if (n.classList.contains('kt-w')) { out.push(n); n = n.firstElementChild; } else n = n.nextElementSibling; } return out; };

  const build = (ctx) => {
    const p = ctx.p;
    S.layers = [];
    S.lines = lines(ctx).map((t) => {
      const L = { t, chain: chainOf(t), boxes: [] };
      // the line's own place and turn, for the convergence spread (its visual middle) and the scanline angle
      const k = scaleOf(t), w = t.wrap.getBoundingClientRect(), m = mid(t.el);
      L.ox = (m.x - (w.left + w.width / 2)) / k;
      L.oy = (m.y - (w.top + w.height / 2)) / k;
      L.half = Math.max(20, t.el.offsetWidth / 2);
      L.ang = angOf(t.el);
      const add = (cls, behind) => { const l = layer(ctx, t, cls, behind); if (l) { L.boxes.push(l.box); S.layers.push(l); } return l; };
      // behind the line, deepest first: bloom, then the red and blue guns; on top: the scanlines
      if (p.conv > 0) { const b = add('crt-nt crt-gun crt-gb', true); const r = add('crt-nt crt-gun crt-gr', true); if (b && r) r.box.after(b.box); }
      if (p.bloom > 0) add('crt-nt crt-bloom', true); // inserted last = first child = the deepest
      if (p.scan > 0) {
        const s = add('crt-nt crt-scan', false);
        // the stripes go on each element that holds text itself (a parent's text clip can miss its transformed children)
        if (s) [s.c, ...s.c.querySelectorAll('*')].forEach((n) => {
          if ([...n.childNodes].some((x) => x.nodeType === 3 && x.textContent.trim())) n.classList.add('crt-tx');
        });
      }
      return L;
    });
    S.shape = [p.bloom > 0, p.conv > 0, p.scan > 0].join();
    place(ctx);
  };
  // per-line values the CSS needs: the convergence spread (more toward the ends), the scanline angle
  const place = (ctx) => {
    for (const L of S.lines) for (const b of L.boxes) {
      const e = (ctx.p.conv * ctx.u) / L.half;
      b.style.setProperty('--crt-ox', L.ox.toFixed(2) + 'px');
      b.style.setProperty('--crt-oy', L.oy.toFixed(2) + 'px');
      b.style.setProperty('--crt-sr', (1 + e).toFixed(5));
      b.style.setProperty('--crt-sb', (1 - e).toFixed(5));
      b.style.setProperty('--crt-ang', (180 - L.ang).toFixed(2) + 'deg');
    }
  };
  const clear = () => {
    if (!S) return;
    for (const l of S.layers || []) l.box.remove();
    S.layers = []; S.lines = [];
  };

  // ---- afterglow ------------------------------------------------------------------------------------------------
  // a frozen copy of the target where its light was, fading like phosphor; P = that place on screen (centre)
  const ghost = (ctx, t, P, gain, keep) => {
    const a = ctx.p.after;
    if (a <= 0 || !t.wrap) return null;
    if (S.ghosts.filter((g) => g.t.id === t.id).length >= 4) return null;
    const l = layer(ctx, t, 'crt-ghost', true, true);
    if (!l) return null;
    const k = scaleOf(t), C = mid(l.c), W = mid(t.wrap);
    const g = { box: l.box, t, k, P: P || { x: C.x, y: C.y }, O: { x: C.x - W.x, y: C.y - W.y } };
    const ms = keep || Math.round(90 + 160 * a);
    const op = Math.min(0.7, 0.3 * Math.sqrt(a)) * (gain || 1);
    l.box.animate([{ opacity: op }, { opacity: op * 0.35, offset: 0.3 }, { opacity: 0 }], { duration: ms, easing: 'cubic-bezier(.2,.7,.4,1)', fill: 'forwards' });
    S.ghosts.push(g);
    hold(g);
    ctx.later(() => { l.box.remove(); S.ghosts = S.ghosts.filter((x) => x !== g); }, ms + 30);
    return g;
  };
  // keep a ghost where it was while its wrapper moves (an outer module's move, the block's own fault)
  const hold = (g) => {
    const W = mid(g.t.wrap);
    g.box.style.translate = ((g.P.x - W.x - g.O.x) / g.k).toFixed(2) + 'px ' + ((g.P.y - W.y - g.O.y) / g.k).toFixed(2) + 'px';
  };
  const track = (ctx, ms) => {
    if (ctx.p.after <= 0) return;
    const now = ctx.now();
    S.trackUntil = Math.max(S.trackUntil, now + ms);
    // each LINE is watched (on All too: a glitch may move one line and not the block); its ghost stays in its own wrapper
    for (const t of lines(ctx)) if (!S.trk[t.id]) S.trk[t.id] = { prev: mid(t.el), last: -1e9 };
  };

  // ---- CSS --------------------------------------------------------------------------------------------------------
  const CSS = `
.kt-w[data-kt-mod="${ID}"]>.crt-L{position:absolute;inset:0;pointer-events:none;transform:var(--crt-m,translate(0,0))}
.kt-w[data-kt-mod="${ID}"].crt-iso{isolation:isolate}
.kt-w[data-kt-mod="${ID}"]>.crt-L.crt-back{z-index:-1}
.crt-L.crt-nt *{text-shadow:none!important;-webkit-text-stroke:0!important}
.crt-L.crt-nt *::before,.crt-L.crt-nt *::after{content:none!important}
.crt-L.crt-bloom{--crt-bo:min(.9,calc(.3 * ${V('bloom')}));opacity:var(--crt-bo);
  filter:blur(calc((3.5 + 3 * ${V('bloom')}) * ${U})) saturate(1.25);will-change:opacity}
.kt-on .crt-L.crt-bloom,.kt-on.crt-flk .crt-L.crt-bloom{animation:crt-breathe 3.1s linear infinite}
.crt-L.crt-gun{opacity:.8;will-change:transform;
  transform:var(--crt-m,translate(0,0)) translate(var(--crt-ox),var(--crt-oy)) translateY(calc(var(--crt-dy) * ${V('conv')} * ${U})) scale(var(--crt-s),1) translate(calc(-1 * var(--crt-ox)),calc(-1 * var(--crt-oy)))}
.crt-L.crt-gr{--crt-dy:-.35;--crt-s:var(--crt-sr)}
.crt-L.crt-gb{--crt-dy:.35;--crt-s:var(--crt-sb)}
.crt-L.crt-gr *{color:rgb(255 52 36)!important;-webkit-text-fill-color:rgb(255 52 36)!important}
.crt-L.crt-gb *{color:rgb(52 120 255)!important;-webkit-text-fill-color:rgb(52 120 255)!important}
.crt-L.crt-scan *{color:transparent!important;-webkit-text-fill-color:transparent!important}
.crt-L.crt-scan .crt-tx{background:repeating-linear-gradient(var(--crt-ang,180deg),rgb(0 0 0 / min(.8,calc(.03 * ${V('scan')} + .03 * ${V('scan')} * ${V('scan')}))) 0 calc(1 * ${U}),transparent calc(1 * ${U}) calc(3 * ${U}))!important;
  -webkit-background-clip:text!important;background-clip:text!important}
.crt-L.crt-ghost{filter:blur(calc(.7 * ${U}))}
.crt-L.crt-flash{mix-blend-mode:screen;opacity:0;filter:blur(calc(1.6 * ${U})) brightness(1.15)}
.crt-L.crt-dg{opacity:0}
.crt-L.crt-dg.crt-gr,.crt-L.crt-dg.crt-gb,.crt-L.crt-dg.crt-gg{transform:var(--crt-m,translate(0,0))}
.crt-L.crt-gg *{color:rgb(60 255 120)!important;-webkit-text-fill-color:rgb(60 255 120)!important}
.kt-w.kt-on[data-kt-mod="${ID}"].crt-flk{animation:crt-flicker 2.3s linear infinite}
@keyframes crt-flicker{
  0%,100%{opacity:1} 6%{opacity:calc(1 - .018 * ${V('flicker')})} 11%{opacity:calc(1 - .006 * ${V('flicker')})}
  19%{opacity:calc(1 - .03 * ${V('flicker')})} 24%{opacity:calc(1 - .012 * ${V('flicker')})} 37%{opacity:1}
  44%{opacity:calc(1 - .022 * ${V('flicker')})} 48%{opacity:calc(1 - .008 * ${V('flicker')})} 61%{opacity:calc(1 - .026 * ${V('flicker')})}
  67%{opacity:calc(1 - .01 * ${V('flicker')})} 79%{opacity:calc(1 - .02 * ${V('flicker')})} 86%{opacity:calc(1 - .004 * ${V('flicker')})}
  93%{opacity:calc(1 - .016 * ${V('flicker')})}}
@keyframes crt-breathe{
  0%,100%{opacity:var(--crt-bo)} 17%{opacity:calc(var(--crt-bo) * (1 - .1 * ${V('flicker')}))} 33%{opacity:calc(var(--crt-bo) * (1 + .05 * ${V('flicker')}))}
  52%{opacity:calc(var(--crt-bo) * (1 - .14 * ${V('flicker')}))} 70%{opacity:var(--crt-bo)} 84%{opacity:calc(var(--crt-bo) * (1 - .07 * ${V('flicker')}))}}
`;

  TextureKit.register({
    id: ID,
    name: 'CRT phosphor',
    desc: 'The light of an old tube: glow, afterglow, flicker, scanlines, gun convergence',
    order: 20,
    defaultTarget: 'all',
    params: [
      { key: 'bloom', label: 'Bloom', min: 0, max: 3, step: 0.05, def: 1,
        tip: 'The light spreads a little past the letters, in their own colour (a soft blurred copy behind each line). The costliest value here (a blur on big text); on this bench every value at its top still held 60 fps in Chrome and WebKit, laptop and phone size, but a real old phone may feel it first' },
      { key: 'after', label: 'Afterglow', min: 0, max: 3, step: 0.05, def: 1,
        tip: 'When a line jumps (any glitch, or the tape), a fading ghost stays where it was: 1 = about a quarter second, 3 = over half a second' },
      { key: 'flicker', label: 'Flicker', min: 0, max: 3, step: 0.05, def: 1,
        tip: 'A faint, uneven brightness shimmer of the tube and its glow; never a strobe (1 = dips of 1 to 3 percent)' },
      { key: 'scan', label: 'Scanlines', min: 0, max: 3, step: 0.05, def: 1,
        tip: 'Fine dark horizontal lines across the letters only (the glass keeps its own): 1 = faint, 3 = clearly striped' },
      { key: 'conv', label: 'Convergence', unit: 'px', min: 0, max: 4, step: 0.05, def: 0.8,
        tip: 'The three colour guns a touch out of line: thin red and blue edges, growing toward each line\'s ends (px at the ends). Not the tape fringe, which is even across the line' },
    ],
    setup(ctx) {
      S = { layers: [], lines: [], ghosts: [], trk: {}, trackUntil: 0, inner: false, shape: '' };
      ctx.css(CSS);
      build(ctx);
    },
    update(ctx) {
      if (!S) return;
      for (const t of ctx.targets()) t.wrap.classList.toggle('crt-flk', ctx.p.flicker > 0);
      if (S.shape !== [ctx.p.bloom > 0, ctx.p.conv > 0, ctx.p.scan > 0].join()) { clear(); build(ctx); } else place(ctx);
    },
    frame(ctx, now) {
      if (!S) return;
      // a module nested inside this one moving the line: our layers follow it
      let inner = false;
      for (const L of S.lines) {
        const on = L.chain.filter((w) => w.classList.contains('kt-on'));
        if (!on.length) { if (L.moved) { L.boxes.forEach((b) => b.style.removeProperty('--crt-m')); L.moved = false; } continue; }
        inner = true;
        let m = new DOMMatrix();
        for (const w of on) m = m.multiply(matOf(getComputedStyle(w)));
        const s = m.isIdentity ? 'translate(0,0)' : m.toString();
        if (s !== L.ms) { L.boxes.forEach((b) => b.style.setProperty('--crt-m', s)); L.ms = s; }
        L.moved = true;
      }
      // afterglow: sample where each target is while a glitch runs; a jump leaves a ghost
      if (now < S.trackUntil) {
        for (const t of lines(ctx)) {
          const r = S.trk[t.id];
          if (!r) continue;
          const c = mid(t.el), k = scaleOf(t);
          const d = Math.hypot(c.x - r.prev.x, c.y - r.prev.y);
          if (d > 2.5 * ctx.u * k && now - r.last > 35) { if (ghost(ctx, t, r.prev)) r.last = now; }
          r.prev = c;
        }
      } else if (S.trackUntil) { S.trackUntil = 0; S.trk = {}; }
      for (const g of S.ghosts) hold(g);
    },
    glitch(ctx, ev) { if (S) track(ctx, ev.ms + 80); },
    teardown() { S = null; },
    moves: [
      {
        id: 'pop', name: 'Brightness pop', def: { on: true, amt: 1, w: 1 },
        tip: 'The tube flares for a blink: the letters burn brighter and the picture swells a hair, then settles',
        run(ctx, targets, amt) {
          const ms = 300;
          for (const t of lines(ctx)) {
            const l = layer(ctx, t, 'crt-nt crt-flash', false);
            if (!l) continue;
            l.box.animate([{ opacity: 0 }, { opacity: Math.min(1, 0.75 * amt), offset: 0.1 }, { opacity: 0.22 * amt, offset: 0.42 }, { opacity: 0 }], { duration: ms, easing: 'ease-out' });
            ctx.later(() => l.box.remove(), ms + 20);
          }
          for (const t of targets) t.wrap.animate([{ transform: 'none' }, { transform: `scale(${1 + 0.011 * amt})`, offset: 0.14 }, { transform: 'none' }], { duration: ms, easing: 'cubic-bezier(.2,.7,.3,1)' });
          return ms;
        },
      },
      {
        id: 'degauss', name: 'Degauss', def: { on: true, amt: 1, w: 0.45 },
        tip: 'The degauss coil thumps: colour edges swirl round the letters and the picture shivers, dying away',
        run(ctx, targets, amt) {
          const ms = 680, A = 3.2 * amt * ctx.u;
          const cols = [['crt-gr', 0], ['crt-gg', 2.1], ['crt-gb', 4.2]];
          for (const t of lines(ctx)) {
            for (const [c, ph] of cols) {
              const l = layer(ctx, t, 'crt-nt crt-dg ' + c, true);
              if (!l) continue;
              const kf = [];
              for (let i = 0; i <= 10; i++) {
                const f = i / 10, a = A * Math.pow(1 - f, 1.6), th = ph + f * 14;
                kf.push({ translate: `${(a * Math.cos(th)).toFixed(2)}px ${(a * 0.6 * Math.sin(th)).toFixed(2)}px`, opacity: i === 10 ? 0 : Math.min(0.85, 0.7 * (1 - f * 0.7)) * (i === 0 ? 0 : 1) });
              }
              l.box.animate(kf, { duration: ms, easing: 'linear' });
              ctx.later(() => l.box.remove(), ms + 20);
            }
          }
          const r = 0.32 * amt;
          for (const t of targets) t.wrap.animate([
            { transform: 'none' }, { transform: `rotate(${r}deg) skewX(${-r}deg)` }, { transform: `rotate(${-r * 0.75}deg) skewX(${r * 0.6}deg)` },
            { transform: `rotate(${r * 0.45}deg)` }, { transform: `rotate(${-r * 0.2}deg)` }, { transform: 'none' }], { duration: ms, easing: 'ease-out' });
          return ms;
        },
      },
      {
        id: 'squash', name: 'Raster squash', def: { on: true, amt: 1, w: 0.8 },
        tip: 'The picture height hiccups: the lines squash flat for a moment and spring back, the old frame glowing on behind',
        run(ctx, targets, amt) {
          const ms = 340, s1 = Math.max(0.5, 1 - 0.13 * amt), s2 = 1 + 0.025 * amt;
          for (const t of targets) {
            const g = ghost(ctx, t, null, 1.1, ms);
            t.wrap.animate([{ transform: 'none' }, { transform: `scaleY(${s1})`, offset: 0.22 }, { transform: `scaleY(${s2})`, offset: 0.55 }, { transform: 'none' }],
              { duration: ms, easing: 'cubic-bezier(.3,.6,.3,1)' });
            if (g) g.box.animate([{ transform: 'none' }, { transform: `scaleY(${1 / s1})`, offset: 0.22 }, { transform: `scaleY(${1 / s2})`, offset: 0.55 }, { transform: 'none' }],
              { duration: ms, easing: 'cubic-bezier(.3,.6,.3,1)' });
          }
          return ms;
        },
      },
    ],
  });
})();
