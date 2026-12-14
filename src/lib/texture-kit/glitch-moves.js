// MIRROR OF revaudio-shared skills/tuning-bench/templates/texture-kit/modules/glitch-moves.js @ e9aac9a (the texture bench's kit, Dan 2026-12-14). Copy it again from there; never edit it here.
/* texture-kit · modules/glitch-moves.js — Glitch moves (INTERFACE.md).
   Short tape faults for the kit's one scheduler, each with on/off, strength and how often. The module is the outermost
   wrapper (order 10), so a move made on its wrapper carries every texture inside it.
   - Slice shift, Rewind streak: copies of everything inside the wrapper (the line and the inner modules' layers), each in
     a holder of this module's own, clipped to a band; the original is hidden for that moment (visibility only).
   - Freeze: the running animations under the target hold still (a paused tape shakes between its two fields), then
     jump ahead by the time they were held.
   - Roll: the wrapper itself slips up a little and snaps back (strength 1), or from 1.5 rolls up out of its box and
     back in from below, clipped at the bleed.
   - Block pixels: the line's words drawn into a tiny canvas, shown with hard pixels OVER the live line for a split
     second (the line is not hidden: its glow and 3D side stay, and at strength 1 the words stay readable).
   - Snag, Drop-out, Warble, Tracking band, Skip: the live site's five (same keyframes, timings and distances at
     strength 1), made generic: they move this module's wrapper, so they can aim at one line or all.
   Every move ends where it started; nothing is left on the wrapper when it ends or when the module goes off. */
(function () {
  'use strict';
  const MOD = 'glitch-moves';
  const SEL = `.kt-w[data-kt-mod="${MOD}"]`;
  const runs = new WeakMap(); // wrapper -> the cleanup of the move now running on it

  const rnd = (a, b) => a + Math.random() * (b - a);
  const sgn = () => (Math.random() < 0.5 ? -1 : 1);
  const px = (v) => (+v).toFixed(2) + 'px';
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  const size = (ctx) => (ctx.p.size == null ? 1 : +ctx.p.size);
  const fringe = (ctx) => (ctx.p.fringe == null ? 1 : +ctx.p.fringe);
  const K = (ctx, amt) => Math.max(0, +amt || 0) * size(ctx); // distances: strength x glitch size
  // the red/blue split of a jolt, as a pair of hard drop shadows (0 = clean, same list shape so it interpolates)
  const split = (d) => (d <= 0.05
    ? 'drop-shadow(0px 0px 0px rgb(255 60 90 / 0)) drop-shadow(0px 0px 0px rgb(40 215 255 / 0))'
    : `drop-shadow(${px(-d)} 0px 0px rgb(255 60 90 / .38)) drop-shadow(${px(d)} 0px 0px rgb(40 215 255 / .3))`);

  // the wrapper's own content: the next module's wrapper, or the line itself
  const inner = (w) => { for (const k of w.children) if (!k.hasAttribute('data-kt-ovl')) return k; return null; };
  // sizes in the wrapper's own px (offset sizes ignore the TV's scale and every transform)
  const geo = (ctx, t) => {
    const W = t.wrap.offsetWidth, H = t.wrap.offsetHeight, b = ctx.bleed;
    return { W, H, b, lw: Math.max(1, W - 2 * b), lh: Math.max(1, H - 2 * b) };
  };

  // one move per target at a time: a new one ends the one before (the panel's play buttons can overlap moves)
  const begin = (t) => {
    const prev = runs.get(t.wrap);
    if (prev) prev();
    const R = { kids: [], anims: [], hid: false, resume: null, done: false };
    R.end = () => {
      if (R.done) return;
      R.done = true;
      if (R.resume) { const f = R.resume; R.resume = null; f(); }
      R.anims.forEach((a) => a.cancel());
      R.kids.forEach((e) => e.remove());
      if (R.hid) t.wrap.classList.remove('gm-hide');
      if (runs.get(t.wrap) === R.end) runs.delete(t.wrap);
    };
    runs.set(t.wrap, R.end);
    return R;
  };
  const anim = (R, el, kf, opt) => { const a = el.animate(kf, opt); R.anims.push(a); return a; };
  const hide = (t, R) => { t.wrap.classList.add('gm-hide'); R.hid = true; };
  const ovl = (ctx, t, R, tag, cls) => { const e = ctx.ovl(tag, t.id, cls); R.kids.push(e); return e; };

  // a copy of everything inside the wrapper, in a holder laid out exactly like the wrapper (so the copy sits where the
  // original sits, the line keeps its own translate / rotate, and its CSS animations are set to the original's moment)
  const nodes = (root) => { const out = [root]; const walk = (n) => { for (const k of n.children) { out.push(k); walk(k); } }; walk(root); return out; };
  // the original's CSS animations, keyed by node index + pseudo + name (read once per move, shared by its copies)
  const animKey = (L, an) => L.indexOf(an.effect && an.effect.target) + '|' + ((an.effect && an.effect.pseudoElement) || '') + '|' + (an.animationName || '');
  const animMap = (src) => {
    const A = nodes(src), at = {};
    for (const an of src.getAnimations({ subtree: true })) if (an.animationName) at[animKey(A, an)] = an;
    return at;
  };
  const copy = (ctx, t, R) => {
    const src = inner(t.wrap);
    if (!src) return null;
    if (!R.src || R.src !== src) { R.src = src; R.at = animMap(src); }
    const hold = ovl(ctx, t, R, 'div', 'gm-hold');
    const c = src.cloneNode(true);
    [c, ...c.querySelectorAll('[id]')].forEach((n) => n.removeAttribute('id'));
    c.inert = true;
    hold.append(c);
    const B = nodes(c);
    for (const bn of c.getAnimations({ subtree: true })) {
      const an = R.at[animKey(B, bn)];
      if (!an) continue;
      if (an.currentTime != null) bn.currentTime = an.currentTime;
      if (an.playState === 'paused') bn.pause();
    }
    c.querySelectorAll(`[data-kt-ovl="${MOD}"]`).forEach((n) => n.remove());
    return hold;
  };
  // clip a holder to horizontal bands [[y0, y1], ...] of the wrapper (px); sideways it is never cut (glows stick out)
  const bands = (el, list, g) => {
    const v = list.length === 1
      ? `inset(${px(list[0][0])} -100% ${px(g.H - list[0][1])} -100%)`
      : 'path("' + list.map(([a, b]) => `M${-2 * g.W} ${a.toFixed(2)}H${3 * g.W}V${b.toFixed(2)}H${-2 * g.W}Z`).join('') + '")';
    el.style.clipPath = v;
    el.style.webkitClipPath = v;
  };

  // ---- the moves ---------------------------------------------------------------------------------------------------
  const slice = (ctx, targets, amt) => {
    const k = K(ctx, amt), u = ctx.u;
    if (k <= 0) return 60;
    const dur = Math.round(150 + 30 * Math.min(2, amt));
    for (const t of targets) {
      if (!t.wrap) continue;
      const R = begin(t), g = geo(ctx, t);
      const n = Math.random() < 0.5 ? 3 : 4;
      const cuts = [];
      for (let i = 1; i < n; i++) cuts.push(Math.round(g.b + g.lh * (i + rnd(-0.32, 0.32)) / n));
      const edges = [-g.H, ...cuts, 2 * g.H];
      // each band either stays or makes one of two jumps (A: the big one, with the colour split; B: a smaller one):
      // at most three copies, since a copy carries every inner layer and is not free
      const A = { s1: sgn() * rnd(9, 15) * k * u, s2: Math.random() < 0.6 ? sgn() * rnd(2, 6) * k * u : 0, list: [], big: true };
      const Bj = { s1: -Math.sign(A.s1) * rnd(4, 9) * k * u, s2: Math.random() < 0.5 ? sgn() * rnd(2, 5) * k * u : 0, list: [] };
      const S = { s1: 0, s2: 0, list: [] };
      const pick = [];
      for (let i = 0; i < n; i++) { const r = Math.random(); pick.push(r < 0.35 ? A : r < 0.65 ? Bj : S); }
      if (!pick.includes(A)) pick[1] = A;
      pick.forEach((gr, i) => gr.list.push([edges[i], edges[i + 1]]));
      const groups = [A, Bj, S].filter((gr) => gr.list.length);
      hide(t, R);
      for (const gr of groups) {
        const h = copy(ctx, t, R);
        if (!h) continue;
        bands(h, gr.list, g);
        if (gr.big && fringe(ctx) > 0) h.style.filter = split(2 * fringe(ctx) * Math.min(1.5, amt) * u);
        anim(R, h, [
          { offset: 0, translate: px(gr.s1) + ' 0px', easing: 'steps(1, end)' },
          { offset: 0.55, translate: px(gr.s2) + ' 0px', easing: 'steps(1, end)' },
          { offset: 1, translate: px(gr.s2) + ' 0px' },
        ], { duration: dur });
      }
      ctx.later(R.end, dur);
    }
    return dur + 20;
  };

  const freeze = (ctx, targets, amt) => {
    const a = Math.max(0, +amt || 0), k = K(ctx, amt), u = ctx.u;
    if (a <= 0) return 60;
    const hold = Math.round(200 + 220 * Math.min(2, a));
    for (const t of targets) {
      if (!t.wrap) continue;
      const R = begin(t), g = geo(ctx, t);
      // hold everything that is moving under the target (the line's own animations and the inner modules')
      const list = t.wrap.getAnimations({ subtree: true }).filter((an) => {
        const el = an.effect && an.effect.target;
        return an.playState === 'running' && el && el !== t.wrap && !(el.closest && el.closest(`[data-kt-ovl="${MOD}"]`));
      });
      list.forEach((an) => an.pause());
      const t0 = ctx.now();
      R.resume = () => {
        if (ctx.kit.paused()) return; // the page's own Pause owns them now; its Play resumes them
        const held = ctx.now() - t0;
        for (const an of list) if (an.playState === 'paused') { an.play(); if (an.currentTime != null) an.currentTime = an.currentTime + held; }
      };
      // a paused tape shakes between its two fields, with a bar of noise across the picture
      const j = 1.5 * k * u;
      if (j > 0) anim(R, t.wrap, [
        { offset: 0, translate: '0px 0px' }, { offset: 0.5, translate: '0px 0px' },
        { offset: 0.5, translate: '0px ' + px(-j) }, { offset: 1, translate: '0px ' + px(-j) },
      ], { duration: 70, iterations: Math.max(1, Math.floor(hold / 70)) });
      const bar = ovl(ctx, t, R, 'i', 'gm-bar');
      bar.style.top = px(g.b + g.lh * rnd(0.55, 0.85));
      bar.style.height = px(Math.max(1, 2.5 * Math.min(2, k) * u));
      const o = clamp(0.5 * k, 0, 0.9);
      anim(R, bar, [
        { offset: 0, opacity: o, translate: '0px 0px', easing: 'steps(1, end)' },
        { offset: 0.3, opacity: o * 0.6, translate: px(3 * u) + ' 0px', easing: 'steps(1, end)' },
        { offset: 0.55, opacity: o, translate: px(-2 * u) + ' 0px', easing: 'steps(1, end)' },
        { offset: 0.8, opacity: o * 0.7, translate: px(1 * u) + ' 0px', easing: 'steps(1, end)' },
        { offset: 1, opacity: o * 0.7, translate: px(1 * u) + ' 0px' },
      ], { duration: hold });
      // ...and then it jumps on: the held animations catch up at once, the picture hops
      ctx.later(() => {
        if (R.done) return;
        if (R.resume) { const f = R.resume; R.resume = null; f(); }
        bar.remove();
        anim(R, t.wrap, [
          { offset: 0, translate: '0px ' + px(-3 * k * u), easing: 'steps(1, end)' },
          { offset: 0.5, translate: '0px ' + px(1 * k * u), easing: 'steps(1, end)' },
          { offset: 1, translate: '0px 0px' },
        ], { duration: 70 });
      }, hold);
      ctx.later(R.end, hold + 80);
    }
    return hold + 100;
  };

  const rewind = (ctx, targets, amt) => {
    const k = K(ctx, amt), u = ctx.u;
    if (k <= 0) return 60;
    const dur = 440;
    for (const t of targets) {
      if (!t.wrap) continue;
      const R = begin(t), g = geo(ctx, t);
      // it slides back, faster and faster, then snaps home
      anim(R, t.wrap, [
        { offset: 0, translate: '0px 0px' },
        { offset: 0.12, translate: px(-2.5 * k * u) + ' 0px' },
        { offset: 0.32, translate: px(-6 * k * u) + ' 0px' },
        { offset: 0.55, translate: px(-10 * k * u) + ' 0px' },
        { offset: 0.78, translate: px(-15 * k * u) + ' 0px', easing: 'steps(1, end)' },
        { offset: 0.84, translate: px(2.5 * k * u) + ' 0px' },
        { offset: 1, translate: '0px 0px' },
      ], { duration: dur });
      // smear: thin bands of the line itself, stretched out behind it (all in one copy)
      const m = k > 1.3 ? 4 : 3, list = [];
      for (let i = 0; i < m; i++) {
        const y = Math.round(g.b + g.lh * (i + rnd(0.15, 0.85)) / m), th = Math.max(1, rnd(2, 4.5) * Math.min(1.6, 0.6 + 0.4 * k) * u);
        list.push([y, y + th]);
      }
      const h = copy(ctx, t, R);
      if (h) {
        bands(h, list, g);
        h.style.transformOrigin = px(g.b) + ' 50%';
        h.style.opacity = '0';
        const op = clamp(0.55 * Math.min(1.4, k), 0, 0.75);
        anim(R, h, [
          { offset: 0, opacity: 0, transform: 'translateX(0px) scaleX(1)' },
          { offset: 0.1, opacity: op, transform: `translateX(${px(2 * k * u)}) scaleX(${(1 + 0.08 * k).toFixed(3)})` },
          { offset: 0.76, opacity: op * 0.85, transform: `translateX(${px(7 * k * u)}) scaleX(${(1 + 0.3 * k).toFixed(3)})`, easing: 'steps(1, end)' },
          { offset: 0.78, opacity: 0, transform: 'translateX(0px) scaleX(1)' },
          { offset: 1, opacity: 0, transform: 'translateX(0px) scaleX(1)' },
        ], { duration: dur });
      }
      // the rewind's search bars rolling up through it
      for (let i = 0; i < 2; i++) {
        const bar = ovl(ctx, t, R, 'i', 'gm-bar');
        bar.style.top = px(g.b);
        bar.style.height = px(Math.max(1, 2 * Math.min(2, k) * u));
        const o = clamp(0.55 * k, 0, 0.9);
        anim(R, bar, [
          { offset: 0, opacity: 0, translate: '0px ' + px(g.lh) },
          { offset: 0.15, opacity: o },
          { offset: 0.85, opacity: o },
          { offset: 1, opacity: 0, translate: '0px ' + px(-0.1 * g.lh) },
        ], { duration: dur * 0.62, delay: i * dur * 0.32 });
      }
      ctx.later(R.end, dur);
    }
    return dur + 20;
  };

  const roll = (ctx, targets, amt) => {
    const f = Math.min(2, K(ctx, amt)), u = ctx.u;
    if (f <= 0) return 60;
    // under 1.5 the hold only slips: the picture creeps up a little and snaps back. From 1.5 it rolls right round
    const full = f >= 1.5;
    const dur = full ? Math.round(560 / (1 + 0.5 * (f - 1))) : 420;
    for (const t of targets) {
      if (!t.wrap) continue;
      const R = begin(t), g = geo(ctx, t);
      // y = how far up the picture has rolled, in % of the wrapper's height; the clip keeps the wrapper's own box
      const kf = (off, y, ease) => {
        const o = { offset: off, translate: `0px ${(-y).toFixed(3)}%`, clipPath: `inset(${y.toFixed(3)}% -100% ${(-y).toFixed(3)}% -100%)` };
        if (ease) o.easing = ease;
        return o;
      };
      // the dark bar between two frames: under the picture going out, over the one coming in
      // (hugging the line's own box, inside the bleed, so a small line's bar never crosses its neighbour)
      let bh = Math.max(2 * u, Math.min(g.b - 4 * u, Math.round(g.lh * 0.12)));
      const bar = (top, h, frames) => {
        const b = ovl(ctx, t, R, 'i', 'gm-vbar');
        b.style.top = px(top);
        b.style.height = px(h);
        anim(R, b, frames, { duration: dur });
      };
      let K1;
      if (full) {
        const bounce = Math.min(3, 1 + 2 * (f - 1)) * u / g.H * 100;
        K1 = [kf(0, 0), kf(0.1, 3), kf(0.22, 9), kf(0.4, 50), kf(0.5, 100),
          kf(0.5, -100), kf(0.62, -45), kf(0.76, -6), kf(0.84, 0), kf(0.9, -bounce), kf(1, 0)];
        const F = [{ offset: 0, opacity: 0 }, { offset: 0.08, opacity: 0.55 }, { offset: 0.84, opacity: 0.55 }, { offset: 1, opacity: 0 }];
        bar(g.b + g.lh + 2 * u, bh, F);
        bar(g.b - bh - 2 * u, bh, F);
      } else {
        // the slip, in px: a tall block slips further than one small line; strength 1 = about a tenth of a big block
        const d = (6 * u + 0.07 * g.lh) * f * f, y = d / g.H * 100, back = Math.min(1.5, f) * u / g.H * 100;
        K1 = [kf(0, 0, 'cubic-bezier(.45,0,.9,.55)'), kf(0.55, y, 'steps(1, end)'), kf(0.63, -back, 'ease-out'), kf(1, 0)];
        // only the bar under the picture shows, thin and faint, for as long as the picture is up
        bh = Math.max(2 * u, Math.min(bh, d * 0.6));
        const o = clamp(0.36 * f, 0, 0.55);
        bar(g.b + g.lh + 2 * u, bh, [{ offset: 0, opacity: 0 }, { offset: 0.3, opacity: o * 0.6 }, { offset: 0.55, opacity: o, easing: 'steps(1, end)' }, { offset: 0.63, opacity: 0 }, { offset: 1, opacity: 0 }]);
      }
      K1.forEach((x) => { x.webkitClipPath = x.clipPath; });
      anim(R, t.wrap, K1, { duration: dur });
      ctx.later(R.end, dur);
    }
    return dur + 20;
  };

  // the words of a target drawn into a tiny canvas, one canvas pixel = one block (B wrapper px)
  const blockCanvas = (t, g, B) => {
    const w = t.wrap, src = inner(w);
    const WR = w.getBoundingClientRect();
    const s = w.offsetWidth ? WR.width / w.offsetWidth : 1; // the page's scale (a scaled TV)
    const cw = Math.ceil(g.W / B) + 1, ch = Math.ceil(g.H / B) + 1;
    const cv = document.createElement('canvas');
    cv.width = cw; cv.height = ch;
    const c2 = cv.getContext('2d');
    c2.scale(1 / B, 1 / B);
    const range = document.createRange();
    const walker = document.createTreeWalker(src, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = n.parentElement;
      if (!n.nodeValue.trim() || !el || el.closest('[data-kt-ovl]')) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden') continue;
      range.selectNodeContents(n);
      const r = range.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      let deg = 0;
      for (let e = el; e && e !== w; e = e.parentElement) {
        const m = /(-?[\d.]+)deg/.exec(getComputedStyle(e).rotate || '');
        if (m) deg += +m[1];
      }
      const up = cs.textTransform === 'uppercase' ? 1 : cs.textTransform === 'lowercase' ? -1 : 0;
      const tt = (x) => (up > 0 ? x.toUpperCase() : up < 0 ? x.toLowerCase() : x);
      c2.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      const fm = c2.measureText('Hg');
      const fs = parseFloat(cs.fontSize) || 16;
      const asc = fm.fontBoundingBoxAscent || fs * 0.8, desc = fm.fontBoundingBoxDescent || fs * 0.2;
      const rad = (deg * Math.PI) / 180, ca = Math.abs(Math.cos(rad)), sa = Math.abs(Math.sin(rad));
      c2.textBaseline = 'alphabetic';
      c2.fillStyle = cs.color;
      // one piece of text drawn where its box r is on the page: centred on the box, turned with the line
      const draw = (text, r, fit) => {
        const bw = r.width / s, bh = r.height / s;
        let w0 = bw;
        if (sa > 0.01 && ca * ca - sa * sa > 0.2) w0 = (bw * ca - bh * sa) / (ca * ca - sa * sa); // the box before the turn
        c2.save();
        c2.translate((r.left - WR.left) / s + bw / 2, (r.top - WR.top) / s + bh / 2);
        if (rad) c2.rotate(rad);
        if (fit) {                                         // a whole run, squeezed to the width it has on the page
          const mw = c2.measureText(text).width;
          c2.scale(mw ? clamp(w0 / mw, 0.5, 2) : 1, 1);
          c2.textAlign = 'center';
          c2.fillText(text, 0, (asc - desc) / 2);
        } else {                                           // one letter, at the left of its own box
          c2.textAlign = 'left';
          c2.fillText(text, -w0 / 2, (asc - desc) / 2);
        }
        c2.restore();
      };
      // letter by letter, each where the page has it: the blocks then lie exactly on the live line (its letter
      // spacing and kerning included). Scripts whose letters join or stack are drawn as one run instead
      const raw = n.nodeValue;
      let plain = true;
      for (let i = 0; i < raw.length && plain; i++) {
        const c = raw.charCodeAt(i);
        plain = c < 0x300 || (c >= 0x370 && c < 0x530) || (c >= 0x5d0 && c < 0x5eb) || (c >= 0x2000 && c < 0x2070);
      }
      if (plain) {
        for (let i = 0; i < raw.length; i++) {
          if (!raw[i].trim()) continue;
          range.setStart(n, i); range.setEnd(n, i + 1);
          const q = range.getBoundingClientRect();
          if (q.width && q.height) draw(tt(raw[i]), q, false);
        }
      } else draw(tt(raw.replace(/\s+/g, ' ').trim()), r, true);
    }
    // hard blocks: a block is lit or not
    const im = c2.getImageData(0, 0, cw, ch), d = im.data;
    for (let i = 3; i < d.length; i += 4) d[i] = d[i] > 70 ? 255 : 0;
    c2.putImageData(im, 0, 0);
    cv.className = 'gm-px';
    cv.setAttribute('data-kt-ovl', MOD);
    cv.setAttribute('aria-hidden', 'true');
    cv.style.width = px(cw * B);
    cv.style.height = px(ch * B);
    w.append(cv);
    return cv;
  };
  const blocks = (ctx, targets, amt) => {
    const k = K(ctx, amt), u = ctx.u;
    if (k <= 0) return 60;
    const d1 = 60, d2 = 50, d3 = 45, dur = d1 + d2 + d3;
    for (const t of targets) {
      if (!t.wrap) continue;
      const R = begin(t), g = geo(ctx, t);
      // at strength 1 the blocks are small (4 px, then 2): the picture breaks up, the words stay readable
      const B1 = Math.max(2, Math.round(3.5 * k * u)), B2 = Math.max(2, Math.round(2 * k * u));
      const c1 = blockCanvas(t, g, B1), c2 = blockCanvas(t, g, B2);
      R.kids.push(c1, c2);
      // the blocks lie OVER the live line, which is never hidden: its glow and 3D side burn on under them, and at
      // low strength the letters show faintly through
      const o = clamp(0.5 + 0.3 * k, 0, 1);
      anim(R, c1, [
        { offset: 0, opacity: o, translate: '0px 0px', easing: 'steps(1, end)' },
        { offset: d1 / dur, opacity: 0, translate: '0px 0px', easing: 'steps(1, end)' },
        { offset: (d1 + d2) / dur, opacity: 0.45 * o, translate: px(B1) + ' 0px', easing: 'steps(1, end)' },
        { offset: 1, opacity: 0.45 * o, translate: px(B1) + ' 0px' },
      ], { duration: dur });
      anim(R, c2, [
        { offset: 0, opacity: 0, easing: 'steps(1, end)' },
        { offset: d1 / dur, opacity: o, easing: 'steps(1, end)' },
        { offset: (d1 + d2) / dur, opacity: 0 },
        { offset: 1, opacity: 0 },
      ], { duration: dur });
      ctx.later(R.end, dur);
    }
    return dur + 20;
  };

  // ---- today's five, as on the live site (strength 1 = the site's numbers) ------------------------------------------
  const ST = 'steps(1, end)';
  const snagKF = (ctx, k, amt) => {
    const u = ctx.u, F = fringe(ctx) * Math.min(1.5, amt) * u;
    return [
      { offset: 0, translate: '0px 0px', filter: split(0) },
      { offset: 0.18, translate: px(14 * k * u) + ' 0px', filter: split(6 * F), easing: ST },
      { offset: 0.4, translate: px(-7 * k * u) + ' 0px', filter: split(6 * F), easing: ST },
      { offset: 0.62, translate: px(3 * k * u) + ' 0px', filter: split(3 * F), easing: ST },
      { offset: 1, translate: '0px 0px', filter: split(0) },
    ];
  };
  const five = {
    snag(ctx, t, R, k, amt) { anim(R, t.wrap, snagKF(ctx, k, amt), { duration: 260 }); return 260; },
    drop(ctx, t, R, k) {
      const o = (x) => clamp(1 - x * k, 0, 1);
      anim(R, t.wrap, [
        { offset: 0, opacity: 1 },
        { offset: 0.15, opacity: o(0.75), easing: ST },
        { offset: 0.3, opacity: o(0.1), easing: ST },
        { offset: 0.45, opacity: o(0.88), easing: ST },
        { offset: 0.65, opacity: 1 },
        { offset: 1, opacity: 1 },
      ], { duration: 300 });
      return 300;
    },
    warble(ctx, t, R, k, amt) {
      const F = fringe(ctx) * Math.min(1.5, amt) * ctx.u, E = 'ease-in-out';
      const tf = (sk, sx) => `skewX(${(sk * k).toFixed(3)}deg) scaleX(${(1 + sx * k).toFixed(4)})`;
      anim(R, t.wrap, [
        { offset: 0, transform: tf(0, 0), filter: split(0), easing: E },
        { offset: 0.2, transform: tf(2.5, 0.01), filter: split(3 * F), easing: E },
        { offset: 0.45, transform: tf(-2, 0), filter: split(2.5 * F), easing: E },
        { offset: 0.7, transform: tf(1, 0), filter: split(2 * F), easing: E },
        { offset: 1, transform: tf(0, 0), filter: split(0) },
      ], { duration: 500 });
      return 500;
    },
    track(ctx, t, R, k, amt) {
      const g = geo(ctx, t), a = Math.min(2, k);
      const b = ovl(ctx, t, R, 'i', 'gm-band');
      b.style.left = px(g.b - 0.08 * g.lw);
      b.style.width = px(g.lw * 1.16);
      b.style.top = px(g.b);
      b.style.height = px(Math.max(3 * ctx.u, 0.16 * g.lh));
      b.style.background = `linear-gradient(transparent,rgb(255 236 214 / ${(0.1 * a).toFixed(3)}) 35%,rgb(255 236 214 / ${(0.16 * a).toFixed(3)}) 50%,rgb(255 236 214 / ${(0.1 * a).toFixed(3)}) 65%,transparent),repeating-linear-gradient(90deg,rgb(255 255 255 / ${(0.06 * a).toFixed(3)}) 0 ${px(2 * ctx.u)},transparent ${px(2 * ctx.u)} ${px(7 * ctx.u)})`;
      anim(R, b, [
        { offset: 0, opacity: 0, translate: '0px ' + px(g.lh) },
        { offset: 0.12, opacity: 1, translate: '0px ' + px(g.lh * (1 - 0.12 * 1.2)) },
        { offset: 0.88, opacity: 1, translate: '0px ' + px(g.lh * (1 - 0.88 * 1.2)) },
        { offset: 1, opacity: 0, translate: '0px ' + px(-0.2 * g.lh) },
      ], { duration: 600 });
      anim(R, t.wrap, snagKF(ctx, k, amt), { duration: 260, delay: 200 });
      return 600;
    },
    skip(ctx, t, R, k) {
      const u = ctx.u;
      anim(R, t.wrap, [
        { offset: 0, translate: '0px 0px' },
        { offset: 0.2, translate: '0px ' + px(-8 * k * u), easing: ST },
        { offset: 0.45, translate: '0px ' + px(4 * k * u), easing: ST },
        { offset: 0.7, translate: '0px 0px' },
        { offset: 1, translate: '0px 0px' },
      ], { duration: 240 });
      return 240;
    },
  };
  const today = (kind) => (ctx, targets, amt) => {
    const k = K(ctx, amt);
    let dur = { snag: 260, drop: 300, warble: 500, track: 600, skip: 240 }[kind];
    if (k <= 0) return 60;
    for (const t of targets) {
      if (!t.wrap) continue;
      const R = begin(t);
      dur = five[kind](ctx, t, R, k, amt);
      ctx.later(R.end, dur);
    }
    return dur + 20;
  };

  TextureKit.register({
    id: MOD,
    name: 'Glitch moves',
    desc: 'Short tape faults that move the whole line: slices, freeze, rewind, roll, blocks and today\'s five',
    order: 10,
    defaultOn: false,
    defaultTarget: 'all',
    params: [
      { key: 'size', label: 'Glitch size', min: 0, max: 2, step: 0.05, def: 1,
        tip: 'How far every move throws the line, on top of each move\'s strength. 1 = as designed, 0 = the moves stay in place' },
      { key: 'fringe', label: 'Colour split', min: 0, max: 2, step: 0.05, def: 1,
        tip: 'The red and blue split a jolt adds for a moment (snag, warble, tracking band, the widest slice). 0 = clean. High values cost a little on phones' },
    ],
    setup(ctx) {
      ctx.css(`
${SEL}.gm-hide>:not([data-kt-ovl]){visibility:hidden}
${SEL}>.gm-hold{position:absolute;inset:0;margin:0;display:grid;padding:var(--kt-bleed);pointer-events:none}
${SEL}>.gm-bar{position:absolute;left:0;right:0;opacity:0;pointer-events:none;
  background:repeating-linear-gradient(90deg,rgb(255 250 240 / .55) 0 calc(3 * var(--kt-u)),rgb(255 250 240 / .12) 0 calc(5 * var(--kt-u)),transparent 0 calc(9 * var(--kt-u)));
  -webkit-mask:linear-gradient(90deg,transparent,#000 12%,#000 88%,transparent);mask:linear-gradient(90deg,transparent,#000 12%,#000 88%,transparent)}
${SEL}>.gm-vbar{position:absolute;left:0;right:0;opacity:0;pointer-events:none;
  background:linear-gradient(rgb(0 0 0 / .55),rgb(0 0 0 / .85) 30%,rgb(0 0 0 / .85) 70%,rgb(0 0 0 / .55));
  -webkit-mask:linear-gradient(90deg,transparent,#000 10%,#000 90%,transparent);mask:linear-gradient(90deg,transparent,#000 10%,#000 90%,transparent)}
${SEL}>.gm-band{position:absolute;opacity:0;pointer-events:none}
${SEL}>.gm-px{position:absolute;left:0;top:0;opacity:0;pointer-events:none;image-rendering:-webkit-optimize-contrast;image-rendering:crisp-edges;image-rendering:pixelated}
`);
    },
    teardown(ctx) {
      for (const t of ctx.all()) { const end = t.wrap && runs.get(t.wrap); if (end) end(); }
    },
    moves: [
      { id: 'slice', name: 'Slice shift', def: { on: true, amt: 1, w: 1 },
        tip: 'The line is cut into a few bands and each one jumps sideways for a moment, like a tape losing its grip', run: slice },
      { id: 'freeze', name: 'Freeze', def: { on: true, amt: 1, w: 0.8 },
        tip: 'The picture holds still for a beat, shaking a little like a paused tape, then jumps on. Strength = how long it holds', run: freeze },
      { id: 'rewind', name: 'Rewind streak', def: { on: true, amt: 1, w: 0.8 },
        tip: 'The line slides back with thin smears behind it and search bars rolling up, like a VHS rewind, then snaps home', run: rewind },
      { id: 'roll', name: 'Roll', def: { on: true, amt: 1, w: 0.6 },
        tip: 'The vertical hold slips: the line creeps up a little and snaps back, a faint dark bar under it. Higher = further; from 1.5 it rolls right out of its place and back in from below', run: roll },
      { id: 'blocks', name: 'Block pixels', def: { on: true, amt: 1, w: 0.7 },
        tip: 'For a split second the picture breaks up into small square blocks over the line, which stays readable under them. Strength = block size: at 2 the blocks are coarse and swallow small words', run: blocks },
      { id: 'snag', name: 'Snag', def: { on: true, amt: 1, w: 0.5 },
        tip: 'Today\'s snag: it jumps sideways and back with a flash of colour split (0.26 s)', run: today('snag') },
      { id: 'drop', name: 'Drop-out', def: { on: true, amt: 1, w: 0.5 },
        tip: 'Today\'s drop-out: it flickers away and back (0.3 s)', run: today('drop') },
      { id: 'warble', name: 'Warble', def: { on: true, amt: 1, w: 0.5 },
        tip: 'Today\'s warble: it wobbles, leaning one way then the other (0.5 s)', run: today('warble') },
      { id: 'track', name: 'Tracking band', def: { on: true, amt: 1, w: 0.5 },
        tip: 'Today\'s tracking band: a pale band rolls up through it and it snags on the way (0.6 s)', run: today('track') },
      { id: 'skip', name: 'Skip', def: { on: true, amt: 1, w: 0.5 },
        tip: 'Today\'s skip: it hops up a line and drops back (0.24 s)', run: today('skip') },
    ],
  });
})();
