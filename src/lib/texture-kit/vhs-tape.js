// MIRROR OF revaudio-shared skills/tuning-bench/templates/texture-kit/modules/vhs-tape.js @ e9aac9a (the texture bench's kit, Dan 2026-12-14). Copy it again from there; never edit it here.
/* texture-kit · modules/vhs-tape.js — the picture has been through a worn VHS tape (INTERFACE.md).
   Continuous: colour bleed and a luminance smear (soft copies of the line behind it), time-base jitter (thin bands of an
   exact copy stepping sideways), a tracking band that drifts up now and then, head-switching noise at the bottom edge,
   dropout streaks. Moves for the shared scheduler: tracking roll, head-switch burst, dropout burst, colour slip.
   How it is built:
   - Text-shaped layers (copies, bands, streaks) live in this module's wrapper of each LINE, also when the target is
     "all": those wrappers sit inside the group, so whatever moves the group (a page's own glitch) carries them along.
     The tracking band lives in the targeted wrapper (it crosses the whole box); the head-switch strip in the wrapper
     of the lowest line, as wide as that line's words.
   - A band of the line is shown by a box that clips a copy (overflow hidden) and moves it with transforms only. The
     copy's holder has opacity .999, so the copy is drawn as ONE picture before the band cuts it: WebKit clips a line's
     stacked parts (a face over a 3D side from ::before) one by one, a device pixel apart at a band's edge, and the
     dark side then showed through the face as a seam across the letters (measured: a row up to 75/255 darker).
   - Noise is drawn once per page on small canvases and reused as data: images, scaled up; nothing full-size is drawn.
   - The tracking band and the head-switch strip, which change every frame or so, are their own small layers
     (will-change), so the big glowing line under them is not repainted each time. (Band copies as layers cost WebKit more
     than they saved: measured, left off.)
   - Random events run from frame() with next-time checks, so Pause stops them and Off leaves nothing behind. */
(function () {
  'use strict';
  const R = Math.random;
  const rr = (a, b) => a + R() * (b - a);
  const sgn = () => (R() < 0.5 ? -1 : 1);
  const px = (v) => (Math.round(v * 2) / 2) + 'px';

  // ---- noise sprites: 4 frames stacked, drawn once per page ----------------------------------------------------------
  const FW = 128, FH = 16, NF = 4;
  let NOISE = null;
  const noise = () => {
    if (NOISE) return NOISE;
    const sprite = (rowAlpha, density) => {
      const c = document.createElement('canvas');
      c.width = FW; c.height = FH * NF;
      const g = c.getContext('2d');
      for (let f = 0; f < NF; f++) for (let y = 0; y < FH; y++) {
        const ra = rowAlpha(y / (FH - 1));
        if (ra <= 0.01) continue;
        let x = -R() * 10;
        while (x < FW) {
          x += rr(1, 10) / density;                                   // a gap
          const len = rr(1, 6) * (R() < 0.12 ? 3.5 : 1);               // a streak of snow, now and then a long one
          const v = 205 + ((R() * 50) | 0);
          g.fillStyle = `rgba(${v},${v - 4},${v - 12},${(ra * rr(0.2, 1)).toFixed(3)})`;
          g.fillRect(x, f * FH + y, len, 1);
          x += len;
        }
      }
      return c.toDataURL('image/png');
    };
    NOISE = {
      band: sprite((t) => Math.pow(Math.sin(Math.PI * t), 1.4), 0.8),  // soft top and bottom: a tracking band
      strip: sprite((t) => 0.45 + 0.55 * Math.sin(Math.PI * t), 1.1),   // dense: head-switching noise
    };
    return NOISE;
  };

  const SEL = '.kt-w[data-kt-mod="vhs-tape"]';
  const css = (N) => `
${SEL}>.vt-soft{position:absolute;inset:0;z-index:-1;pointer-events:none}
${SEL}>.vt-soft [data-kt-ovl],${SEL}>.vt-soft [data-kt-ovl] *{text-shadow:var(--vt-ts)!important;-webkit-text-fill-color:transparent!important;
  -webkit-text-stroke:0 transparent!important;background:none!important;box-shadow:none!important;border-color:transparent!important;outline:0!important}
${SEL}>.vt-soft [data-kt-ovl]::before,${SEL}>.vt-soft [data-kt-ovl]::after,${SEL}>.vt-soft [data-kt-ovl] *::before,${SEL}>.vt-soft [data-kt-ovl] *::after{content:none!important}
${SEL}>.vt-slot{position:absolute;top:0;height:0;overflow:hidden;visibility:hidden;pointer-events:none}
${SEL}>.vt-slot>.vt-sh{position:absolute;top:0;opacity:.999}
${SEL}>.vt-fr{position:absolute;inset:var(--kt-bleed);pointer-events:none}
${SEL}>.vt-fr>.vt-dr{position:absolute;left:0;top:0;width:0;height:0;opacity:0;border-radius:50%;
  background:linear-gradient(90deg,transparent,rgb(255 250 240 / .85) 18%,rgb(255 255 255) 62%,rgb(255 255 255 / .5) 82%,transparent);
  box-shadow:0 0 calc(2 * var(--kt-u)) rgb(255 250 240 / .35)}
${SEL}>.vt-fr>.vt-trk{position:absolute;left:calc(-28 * var(--kt-u));right:calc(-28 * var(--kt-u));top:0;height:calc(${FH * 1.5} * var(--kt-u));opacity:0;will-change:transform,opacity;
  background:url(${N.band}) 0 0 / calc(${FW * 2.6} * var(--kt-u)) calc(${FH * 1.5 * NF} * var(--kt-u)) repeat-x,linear-gradient(transparent,rgb(255 238 220 / .07) 30%,rgb(255 238 220 / .1) 50%,rgb(255 238 220 / .07) 70%,transparent);image-rendering:pixelated;
  -webkit-mask-image:linear-gradient(90deg,transparent,#000 12%,#000 88%,transparent);mask-image:linear-gradient(90deg,transparent,#000 12%,#000 88%,transparent)}
${SEL}>.vt-fr>.vt-hs{position:absolute;left:calc(-12 * var(--kt-u));right:calc(-12 * var(--kt-u));bottom:calc(-3 * var(--kt-u));height:calc(6 * var(--kt-u));opacity:0;will-change:transform,opacity;
  transform-origin:50% 100%;background:url(${N.strip}) 0 0 / calc(${FW * 1.7} * var(--kt-u)) calc(${6 * NF} * var(--kt-u)) repeat-x;image-rendering:pixelated;
  -webkit-mask-image:linear-gradient(90deg,transparent,#000 6%,#000 94%,transparent);mask-image:linear-gradient(90deg,transparent,#000 6%,#000 94%,transparent)}
`;

  // ---- copies of a line ------------------------------------------------------------------------------------------------
  // the kit's clone() puts the copy in the wrapper with its animations in step; moving it into a holder restarts its
  // CSS animations, so they are set to the original's moment again here
  const walk = (r) => { const out = [r]; const go = (n) => { for (const k of n.children) { if (k.hasAttribute('data-kt-ovl')) continue; out.push(k); go(k); } }; go(r); return out; };
  const resync = (a, b) => {
    const A = walk(a), B = walk(b);
    const key = (L, an) => L.indexOf(an.effect && an.effect.target) + '|' + ((an.effect && an.effect.pseudoElement) || '') + '|' + (an.animationName || '');
    const at = {};
    for (const an of a.getAnimations({ subtree: true })) at[key(A, an)] = an;
    for (const bn of b.getAnimations({ subtree: true })) {
      const an = at[key(B, bn)];
      if (!an || an.currentTime == null) continue;
      bn.currentTime = an.currentTime;
      if (an.playState === 'paused') bn.pause();
    }
  };
  const copyInto = (ctx, L, holder) => {
    if (holder.vtCopy) return holder.vtCopy;
    const c = ctx.clone(L.id);
    if (!c) return null;
    holder.append(c);
    resync(L.el, c);
    holder.vtCopy = c;
    return c;
  };

  // a band slot: a box that clips a copy of the line to a thin strip; both move with transforms only
  const slotShow = (ctx, L, s, y, h, dx) => {
    if (!copyInto(ctx, L, s.sh)) return;
    s.box.style.transform = `translateY(${px(y)})`;
    s.box.style.height = px(Math.max(1, h));
    s.sh.style.transform = `translate(${px(dx)}, ${px(-y)})`;
    if (!s.on) { s.box.style.visibility = 'visible'; s.on = true; }
  };
  const slotHide = (s) => { if (s.on) { s.box.style.visibility = 'hidden'; s.on = false; } };

  // the line's own offset (a translate, a turn), so overlays sit on the visible text
  const ownMove = (el, full) => {
    const cs = getComputedStyle(el);
    const o = { translate: cs.translate || 'none', rotate: full ? (cs.rotate || 'none') : 'none', transform: 'none', origin: cs.transformOrigin };
    const animatesTransform = el.getAnimations().some((a) => a.effect && a.effect.getKeyframes && a.effect.getKeyframes().some((k) => 'transform' in k));
    if (full && !animatesTransform) o.transform = cs.transform || 'none';
    const m = /^(-?[\d.]+)px(?:\s+(-?[\d.]+)px)?/.exec(o.translate);
    o.tx = m ? +m[1] : 0; o.ty = m && m[2] ? +m[2] : 0;
    return o;
  };
  // the part of a line's box that its words fill, as px in from the box's left and right edges (0 0 for a box as wide
  // as its text; a centred line in a wide box gives the room either side)
  const inkX = (el) => {
    const r = el.getBoundingClientRect(), g = document.createRange();
    g.selectNodeContents(el);
    const q = g.getBoundingClientRect();
    if (!(r.width > 0) || !(q.width > 0)) return { l: 0, r: 0 };
    const k = el.offsetWidth / r.width;
    return { l: Math.max(0, (q.left - r.left) * k), r: Math.max(0, (r.right - q.right) * k) };
  };
  const applyMove = (fr, o) => {
    fr.style.translate = o.translate;
    fr.style.rotate = o.rotate;
    fr.style.transform = o.transform;
    fr.style.transformOrigin = o.origin;
  };

  // ---- building one target ---------------------------------------------------------------------------------------------
  const buildLine = (ctx, t, boxWrap) => {
    const w = t.wrap;
    if (!w) return null;
    const b = ctx.bleed, u = ctx.u;
    const L = { id: t.id, el: t.el, w, b, H: w.offsetHeight, W: w.offsetWidth, oy: 0, soft: {}, slots: [], streaks: [] };
    L.lh = Math.max(1, L.H - 2 * b);
    L.lw = Math.max(1, L.W - 2 * b);
    if (boxWrap !== w) {
      const a = boxWrap.getBoundingClientRect(), r = w.getBoundingClientRect();
      const k = a.height / (boxWrap.offsetHeight || 1) || 1;
      L.oy = (r.top - a.top) / k;
    }
    w.style.isolation = 'isolate';                      // keeps the soft copies (z-index -1) under the line, inside this wrapper
    L.mv = ownMove(t.el, true);
    L.bot = t.el.getBoundingClientRect().bottom;        // where it ends on screen: the lowest line carries the head-switch strip
    // soft copies behind the line: the colour bleed and the luminance smear (made only when their value is above 0)
    // each is a copy whose letters are see-through and carry only a row of soft text-shadows to the right: a sideways
    // smear with no filter and no offscreen layer (a blur filter here cost WebKit frames whenever the line moved)
    const soft = (cls) => { const hd = ctx.ovl('div', t.id, 'vt-soft ' + cls); hd.hidden = true; return hd; };
    L.soft.bleed = soft('vt-bleed');
    L.soft.smear = soft('vt-smear');
    // band slots: 0-1 jitter, 2 the tracking tear, 3 the head-switch tear (their copies are made on first use)
    const X = Math.ceil(Math.abs(L.mv.tx)) + b + 40 * u;   // room for a line that is shifted or turned, and its glow
    for (let i = 0; i < 4; i++) {
      const box = ctx.ovl('div', t.id, 'vt-slot');
      box.style.left = box.style.right = -X + 'px';
      const sh = document.createElement('div');
      sh.className = 'vt-sh';
      sh.style.left = sh.style.right = X + 'px';
      sh.style.height = L.H + 'px';
      box.append(sh);
      L.slots.push({ box, sh, on: false });
    }
    // the dropout streaks, in the line's own frame
    L.fr = ctx.ovl('div', t.id, 'vt-fr');
    applyMove(L.fr, L.mv);
    for (let i = 0; i < 5; i++) L.streaks.push({ el: L.fr.appendChild(document.createElement('i')), off: 0 });
    // placed in the turned frame but drawn level: a dropout follows the scanline, not the letters
    const level = /^(-?[\d.]+)deg$/.exec(L.mv.rotate);
    L.streaks.forEach((s) => { s.el.className = 'vt-dr'; if (level) s.el.style.rotate = (-level[1]) + 'deg'; });
    return L;
  };

  const build = (ctx) => {
    const tg = ctx.targets()[0];
    if (!tg || !tg.wrap) return null;
    const b = ctx.bleed, now = ctx.now();
    const B = { w: tg.wrap, b, H: tg.wrap.offsetHeight, W: tg.wrap.offsetWidth, lines: [],
      nextPass: now + rr(2500, 6000), pass: null, roll: null, hsb: null, nextHs: 0, nextTrkF: 0, nextDrop: now + rr(900, 2800), dq: [] };
    B.lh = Math.max(1, B.H - 2 * b);
    const lines = tg.group ? ctx.all().filter((t) => !t.group) : [tg];
    for (const t of lines) { const L = buildLine(ctx, t, tg.wrap); if (L) B.lines.push(L); }
    if (!B.lines.length) return null;
    // the tracking band passes through the target's whole visible box
    B.mv = tg.group ? ownMove(tg.el, false) : B.lines[0].mv;
    B.fr = ctx.ovl('div', tg.id, 'vt-fr');
    applyMove(B.fr, { translate: B.mv.translate, rotate: 'none', transform: 'none', origin: B.mv.origin });
    B.trk = B.fr.appendChild(document.createElement('i')); B.trk.className = 'vt-trk';
    // the head-switch strip sits under the LOWEST line's words, in that line's own wrapper, level on the glass (on
    // "all" too: at the bottom of the block's box it lay on bare glass beside a short last line, a mark tied to nothing)
    const low = B.lines.reduce((a, L) => (L.bot > a.bot ? L : a));
    const ink = inkX(low.el), u = ctx.u;
    B.hfr = ctx.ovl('div', low.id, 'vt-fr');
    applyMove(B.hfr, { translate: low.mv.translate, rotate: 'none', transform: 'none', origin: low.mv.origin });
    B.hs = B.hfr.appendChild(document.createElement('i')); B.hs.className = 'vt-hs';
    B.hs.style.left = px(ink.l - 12 * u);
    B.hs.style.right = px(ink.r - 12 * u);
    B.hy = low.oy + low.b + low.mv.ty + low.lh;          // that line's bottom edge, in the target wrapper's px (the tear's rows)
    return B;
  };

  // a strip of the target box (in the target wrapper's px) shown as a sideways shift on every line it crosses
  const tear = (ctx, B, slotIx, yWrap, h, dx) => {
    for (const L of B.lines) {
      const y = yWrap - L.oy;
      if (y + h <= 0 || y >= L.H) slotHide(L.slots[slotIx]);
      else slotShow(ctx, L, L.slots[slotIx], y, h, dx);
    }
  };
  const tearOff = (B, slotIx) => { for (const L of B.lines) slotHide(L.slots[slotIx]); };

  const flick = (B, u, a, long) => {
    let r = R() * B.lines.reduce((n, x) => n + x.lw * x.lh, 0), L = B.lines[0];   // a bigger line gets more of them
    for (const x of B.lines) { r -= x.lw * x.lh; if (r <= 0) { L = x; break; } }
    if (!L) return;
    const s = L.streaks.find((x) => !x.off) || L.streaks[0];
    const len = Math.min(L.lw * 0.8, rr(12, 42) * u * (long ? rr(1.5, 3) : 1));
    const h = rr(1, 2.2) * u * (long ? 1.3 : 1);
    s.el.style.left = px(rr(0, L.lw - len));
    s.el.style.top = px(rr(0.18, 0.85) * L.lh);
    s.el.style.width = px(len);
    s.el.style.height = px(h);
    s.el.style.opacity = Math.min(1, (long ? 0.6 : 0.42) * a).toFixed(3);
    s.off = performance.now() + rr(30, long ? 90 : 60);
  };

  // Bleed: each letter's own colour, in three soft steps to the right. Smear: a white-ish trail in four fading steps.
  const softSet = (ctx, hd, L, v, lum) => {
    hd.hidden = !(v > 0);
    if (!(v > 0)) return;
    copyInto(ctx, L, hd);
    const x = v * ctx.u, sh = [];
    if (lum) {
      const a = Math.min(0.42, 0.1 + v * 0.01);
      for (let i = 1; i <= 5; i++) sh.push(`${(x * i / 5).toFixed(2)}px 0 ${(0.6 * ctx.u + x * 0.035 * i).toFixed(2)}px rgb(255 248 236 / ${(a * (1.1 - i * 0.18)).toFixed(3)})`);
    } else {
      const a = Math.min(75, 38 + v * 3);
      for (let i = 1; i <= 3; i++) sh.push(`${(x * i * 0.36).toFixed(2)}px 0 ${(0.5 * ctx.u + x * 0.14 * i).toFixed(2)}px color-mix(in srgb, currentColor ${Math.round(a * (1.2 - i * 0.27))}%, transparent)`);
    }
    hd.style.setProperty('--vt-ts', sh.join(','));
  };

  TextureKit.register({
    id: 'vhs-tape',
    name: 'VHS tape',
    desc: 'The picture has been through a worn VHS tape',
    order: 30,
    defaultTarget: 'all',
    params: [
      { key: 'bleed', label: 'Bleed', unit: 'px', min: 0, max: 12, step: 0.1, def: 2.5,
        tip: 'Colour that smears softly to the right, as composite video does: wider and softer than the page\'s thin red/blue fringe. How far it smears; 0 = none' },
      { key: 'smear', label: 'Smear', unit: 'px', min: 0, max: 30, step: 0.5, def: 5,
        tip: 'A faint light trail to the right of the bright strokes, as a worn tape drags a bright picture. How long the trail is; 0 = none' },
      { key: 'jitter', label: 'Jitter', unit: 'px', min: 0, max: 6, step: 0.1, def: 1,
        tip: 'Time-base wobble: thin bands of the line step a few px sideways and back, in jumps, not a slide. How far they step; 0 = still' },
      { key: 'track', label: 'Tracking band', min: 0, max: 2, step: 0.05, def: 1,
        tip: 'Now and then (every 6 to 14 s) a faint band of snow drifts slowly up through the line, tearing it slightly as it passes. 1 = faint, 0 = never' },
      { key: 'head', label: 'Head-switch noise', min: 0, max: 2, step: 0.05, def: 1,
        tip: 'A thin ragged strip of snow that flutters at the bottom edge of the line, with its last rows torn sideways, as at the bottom of a VHS picture. 1 = faint, 0 = none' },
      { key: 'drop', label: 'Dropout lines', min: 0, max: 2, step: 0.05, def: 1,
        tip: 'Now and then a short white streak flicks across a letter for a frame or two, where the tape lost its coating. Higher = more often and brighter; 0 = none' },
    ],

    setup(ctx) {
      ctx.css(css(noise()));
      ctx.vt = build(ctx);
    },

    update(ctx) {
      const B = ctx.vt;
      if (!B) return;
      const p = ctx.p, u = ctx.u;
      for (const L of B.lines) {
        softSet(ctx, L.soft.bleed, L, p.bleed);
        softSet(ctx, L.soft.smear, L, p.smear, true);
        if (!(p.jitter > 0)) { slotHide(L.slots[0]); slotHide(L.slots[1]); }
      }
      if (!(p.head > 0) && !B.hsb) { B.hs.style.opacity = 0; tearOff(B, 3); }
      B.trk.hidden = !(p.track > 0) && !B.roll;            // a value at 0: no layer at all
      B.hs.hidden = !(p.head > 0) && !B.hsb;
    },

    frame(ctx) {
      const B = ctx.vt;
      if (!B) return;
      const t = performance.now(), p = ctx.p, u = ctx.u, b = B.b;

      // jitter: two thin bands per line, re-picked every 60-150 ms
      for (const L of B.lines) {
        if (!(p.jitter > 0) || t < (L.nextJ || 0)) continue;
        L.nextJ = t + rr(60, 150);
        for (let i = 0; i < 2; i++) {
          if (R() < 0.42) slotShow(ctx, L, L.slots[i], b + rr(0, 1) * L.lh, rr(2, 6) * u, sgn() * rr(0.35, 1) * p.jitter * u);
          else slotHide(L.slots[i]);
        }
      }

      // the tracking band: a slow pass now and then, or the roll (a fast one)
      if (B.roll && t - B.roll.t0 >= B.roll.dur) { B.roll = null; B.nextPass = t + rr(5000, 9000); B.trk.style.opacity = 0; tearOff(B, 2); B.trk.hidden = !(p.track > 0); }
      if (B.pass && !(p.track > 0)) { B.pass = null; B.trk.style.opacity = 0; tearOff(B, 2); }
      if (!B.pass && !B.roll && p.track > 0 && t >= B.nextPass) B.pass = { t0: t, dur: Math.min(7000, Math.max(2600, (B.lh + 60) / 55 * 1000)), a: p.track };
      const P = B.roll || B.pass;
      if (P) {
        const k = (t - P.t0) / P.dur;
        if (k >= 1) {
          B.trk.style.opacity = 0; tearOff(B, 2);
          if (P === B.pass) { B.pass = null; B.nextPass = t + rr(6000, 14000); }
        } else {
          const bh = FH * 1.5 * u, y = B.lh + bh * 0.5 - k * (B.lh + bh * 2);   // from under the line to over it
          const env = Math.pow(Math.sin(Math.PI * k), 0.6);
          B.trk.style.transform = `translateY(${px(y)})`;
          B.trk.style.opacity = (Math.min(1, P === B.roll ? 0.8 * P.a : 0.26 * P.a) * env * rr(0.8, 1)).toFixed(3);
          if (t >= B.nextTrkF) {
            B.nextTrkF = t + rr(40, 80);
            B.trk.style.backgroundPosition = `${px(-R() * FW * 2.6 * u)} ${px(-((R() * NF) | 0) * FH * 1.5 * u)}, 0 0`;
            const dx = P === B.roll ? sgn() * rr(2, 4.5) * P.a * u : sgn() * rr(0.5, 1.2) * P.a * u;
            if (R() < (P === B.roll ? 0.95 : 0.6)) tear(ctx, B, 2, b + B.mv.ty + y + bh * 0.2, bh * (P === B.roll ? 0.8 : 0.55), dx);
            else tearOff(B, 2);
          }
        }
      }

      // head-switching: the strip flutters at the bottom edge, its last rows torn sideways
      if (B.hsb && t - B.hsb.t0 >= B.hsb.dur) { B.hsb = null; B.hs.hidden = !(p.head > 0); }
      const hb = B.hsb;
      if ((p.head > 0 || hb) && t >= B.nextHs) {
        B.nextHs = t + rr(45, 95);
        const a = hb ? Math.max(1, p.head) : p.head;
        const grow = hb ? 1 + 2.6 * hb.a * Math.sin(Math.PI * Math.min(1, (t - hb.t0) / hb.dur)) : 1;
        B.hs.style.opacity = (Math.min(1, (hb ? 0.5 + 0.3 * hb.a : 0.11 * a)) * rr(0.5, 1)).toFixed(3);
        B.hs.style.transform = `translateX(${px(sgn() * rr(0, 2) * u)}) scaleY(${grow.toFixed(2)})`;
        B.hs.style.backgroundPosition = `${px(-R() * FW * 1.7 * u)} ${px(-((R() * NF) | 0) * 6 * u)}`;
        B.hs.style.clipPath = `inset(0 ${rr(0, 9).toFixed(1)}% 0 ${rr(0, 9).toFixed(1)}%)`;
        const th = (hb ? 4 + B.lh * 0.16 * hb.a : 3) * u;
        if (hb || R() < 0.4) tear(ctx, B, 3, B.hy - th, th, sgn() * (hb ? rr(3, 6) * hb.a : rr(0.5, 1.2) * p.head) * u);
        else tearOff(B, 3);
      } else if (!(p.head > 0) && !hb && B.hs.style.opacity !== '0') { B.hs.style.opacity = 0; tearOff(B, 3); }

      // dropouts: now and then one streak; a burst queues several
      if (p.drop > 0 && t >= B.nextDrop) { B.nextDrop = t + rr(900, 4800) / p.drop; flick(B, u, p.drop, false); }
      while (B.dq.length && B.dq[0].at <= t) { const q = B.dq.shift(); flick(B, u, q.a, true); }
      for (const L of B.lines) for (const s of L.streaks) if (s.off && t >= s.off) { s.el.style.opacity = 0; s.off = 0; }
    },

    teardown(ctx) { ctx.vt = null; },

    moves: [
      {
        id: 'roll', name: 'Tracking roll', def: { on: true, amt: 1, w: 1 },
        tip: 'The tracking slips: a band of snow races up through the line, tearing it sideways, and the picture hops',
        run(ctx, targets, amt) {
          const B = ctx.vt;
          if (!B || !(amt > 0)) return 600;
          B.pass = null;
          B.roll = { t0: performance.now(), dur: 560, a: amt };
          B.trk.hidden = false;
          const u = ctx.u, e = 'steps(1, end)';
          B.w.animate([
            { transform: 'none', easing: e },
            { transform: `translateY(${px(-3 * amt * u)})`, offset: 0.12, easing: e },
            { transform: `translateY(${px(2 * amt * u)})`, offset: 0.4, easing: e },
            { transform: `translateY(${px(-1 * amt * u)})`, offset: 0.7, easing: e },
            { transform: 'none', offset: 0.85 },
            { transform: 'none' },
          ], { duration: 560 });
          return 600;
        },
      },
      {
        id: 'head', name: 'Head-switch burst', def: { on: true, amt: 1, w: 1 },
        tip: 'The noise at the bottom edge flares up and the bottom of the line tears sideways for a moment',
        run(ctx, targets, amt) {
          const B = ctx.vt;
          if (!B || !(amt > 0)) return 440;
          B.hsb = { t0: performance.now(), dur: 420, a: amt };
          B.hs.hidden = false;
          B.nextHs = 0;
          return 440;
        },
      },
      {
        id: 'drop', name: 'Dropout burst', def: { on: true, amt: 1, w: 1 },
        tip: 'A worn patch of tape: a quick spray of white streaks across the letters',
        run(ctx, targets, amt) {
          const B = ctx.vt;
          if (!B || !(amt > 0)) return 340;
          const t = performance.now(), n = Math.round(4 + 4 * Math.min(2, amt));
          B.dq = [];
          for (let i = 0; i < n; i++) B.dq.push({ at: t + (i === 0 ? 0 : rr(0, 300)), a: amt });
          B.dq.sort((x, y) => x.at - y.at);
          return 340;
        },
      },
      {
        id: 'slip', name: 'Colour slip', def: { on: true, amt: 1, w: 1 },
        tip: 'The colour loses its lock for a moment: the colour smear jumps out to the right and back',
        run(ctx, targets, amt) {
          const B = ctx.vt;
          if (!B || !(amt > 0)) return 460;
          const u = ctx.u, e = 'steps(1, end)';
          for (const L of B.lines) {
            const bl = L.soft.bleed;
            softSet(ctx, bl, L, Math.max(ctx.p.bleed, 2.5) * (1 + 0.8 * amt));   // a stronger smear for the move
            ctx.later(() => softSet(ctx, bl, L, ctx.p.bleed), 450);            // then back to the value (or none)
            bl.animate([
              { translate: '0 0', easing: e },
              { translate: `${px(7 * amt * u)} 0`, offset: 0.08, easing: e },
              { translate: `${px(3 * amt * u)} ${px(-1 * u)}`, offset: 0.35, easing: e },
              { translate: `${px(9 * amt * u)} 0`, offset: 0.55, easing: e },
              { translate: `${px(2 * amt * u)} 0`, offset: 0.78, easing: e },
              { translate: '0 0' },
            ], { duration: 440 });
          }
          return 460;
        },
      },
    ],
  });
})();
