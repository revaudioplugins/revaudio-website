// MIRROR OF revaudio-shared skills/tuning-bench/templates/texture-kit/kit.js @ e9aac9a (the texture bench's kit, Dan 2026-12-14). Copy it again from there; never edit it here.
/*! texture-kit · kit.js · v1
   The core of a "texture + glitch" bench: movement and texture on text lines that are already laid out, with no
   change to their size or place. Generic: it knows nothing about any project. The contract for modules and pages is
   INTERFACE.md beside this file; read it before writing a module.

   What it does:
   - wraps every target (the group of lines, and each line) in a slot that takes over the line's place in the layout,
     then one wrapper per module inside it, nested in module order; a module styles only its own wrappers
   - draws the panel: each module's on/off, "applies to" (All or one line), its values, its glitch moves
   - one glitch scheduler for every module's moves: one rate (every N s plus a random extra), weighted picks
   - undo / redo, an FPS meter, reduced motion (real or previewed: every module off), pause, state / COPY / load
*/
(function () {
  'use strict';
  if (window.TextureKit) return;

  const DEFS = [];
  const ID = /^[a-z][a-z0-9-]*$/;
  const register = (def) => {
    if (!def || !ID.test(def.id || '')) throw new Error('[texture-kit] a module needs a kebab-case id');
    if (DEFS.some((d) => d.id === def.id)) { console.warn('[texture-kit] registered twice:', def.id); return; }
    if (TextureKit.current) console.warn('[texture-kit] ' + def.id + ' registered after create(): it is not on this page');
    def.params = def.params || [];
    def.moves = def.moves || [];
    def.order = def.order == null ? 50 : def.order;
    DEFS.push(def);
  };

  // ---- small helpers -------------------------------------------------------------------------------------------
  const h = (tag, attrs, ...kids) => {
    const e = document.createElement(tag);
    for (const k in attrs || {}) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat()) if (c != null) e.append(c);
    return e;
  };
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const dp = (step) => { const s = String(step); return s.includes('.') ? s.split('.')[1].length : 0; };
  const fmt = (v, step) => String(+(+v).toFixed(Math.min(4, dp(step) + 1)));
  const copyOf = (o) => JSON.parse(JSON.stringify(o));
  const LAYOUT_PROPS = ['marginTop', 'marginRight', 'marginBottom', 'marginLeft', 'alignSelf', 'justifySelf', 'flexGrow',
    'flexShrink', 'flexBasis', 'order', 'gridRowStart', 'gridRowEnd', 'gridColumnStart', 'gridColumnEnd', 'verticalAlign'];

  const BASE_CSS = `
.kt-slot{display:grid}
.kt-w{position:relative;display:grid;margin:calc(-1 * var(--kt-bleed));padding:var(--kt-bleed);pointer-events:none}
.kt-w>:not(.kt-w):not([data-kt-ovl]){pointer-events:auto}
[data-kt-ovl]{pointer-events:none}
.kt-measure .kt-w,.kt-measure [data-kt-ovl]{transform:none!important;translate:none!important;rotate:none!important;scale:none!important}
.kt-panel{--kt-accent:#e8c878;--kt-fg:#efe9df;--kt-mute:#a39a8c;--kt-line:rgb(201 163 92 / .35);--kt-field:#1d1916;color:var(--kt-fg);font:13px/1.4 Inter,system-ui,-apple-system,'Segoe UI',sans-serif}
.kt-panel h4{margin:14px 0 6px;font:600 11px/1 Inter,system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:var(--kt-accent)}
.kt-bar{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center}
.kt-fps{font:600 12px/1 ui-monospace,Menlo,monospace;color:var(--kt-mute);min-width:9.5em}
.kt-fps.bad{color:#ff8a6a}
.kt-panel button{min-height:32px;padding:0 10px;border-radius:7px;border:1px solid var(--kt-line);background:var(--kt-field);color:var(--kt-accent);font:600 12px/1 Inter,system-ui,sans-serif;cursor:pointer}
.kt-panel button:hover{border-color:var(--kt-accent)}
.kt-panel button.on{background:var(--kt-accent);color:#1e1710;border-color:var(--kt-accent)}
.kt-panel :focus-visible{outline:2px solid var(--kt-accent);outline-offset:2px}
.kt-panel label.kt-chk{display:inline-flex;gap:6px;align-items:center;cursor:pointer}
.kt-panel input[type=checkbox]{width:17px;height:17px;accent-color:var(--kt-accent);margin:0}
.kt-row{display:grid;grid-template-columns:112px minmax(0,1fr) 58px;align-items:center;gap:8px;padding:2px 0}
.kt-row>span{cursor:default;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.kt-row>span[title]{cursor:help}
.kt-row input[type=range]{width:100%;accent-color:var(--kt-accent);height:22px;margin:0}
.kt-row input[type=number]{width:100%;background:var(--kt-field);color:var(--kt-fg);border:1px solid var(--kt-line);border-radius:6px;padding:3px 5px;font:12px/1 Inter,system-ui,sans-serif;text-align:right;font-variant-numeric:tabular-nums}
.kt-row select,.kt-row input[type=color]{width:100%;min-height:28px;background:var(--kt-field);color:var(--kt-fg);border:1px solid var(--kt-line);border-radius:6px}
.kt-mod{border:1px solid var(--kt-line);border-radius:9px;margin:8px 0;background:rgb(255 255 255 / .02)}
.kt-mod>summary{list-style:none;display:flex;gap:9px;align-items:center;padding:9px 10px;cursor:pointer}
.kt-mod>summary::-webkit-details-marker{display:none}
.kt-mod>summary b{font:600 14px/1.1 Inter,system-ui,sans-serif;color:var(--kt-fg)}
.kt-mod>summary small{color:var(--kt-mute);font-size:11.5px;display:block;font-weight:400;margin-top:2px}
.kt-mod>summary::after{content:'▸';margin-left:auto;color:var(--kt-mute)}
.kt-mod[open]>summary::after{content:'▾'}
.kt-mod.is-on{border-color:var(--kt-accent)}
.kt-mod.is-broken{border-color:#ff6a5a}
.kt-body{padding:0 10px 10px}
.kt-to{display:flex;flex-wrap:wrap;gap:4px;margin:2px 0 6px}
.kt-to button{min-height:28px;padding:0 8px;font-weight:500}
.kt-mv{display:grid;grid-template-columns:20px minmax(0,1fr) 34px;gap:4px 8px;align-items:center;padding:5px 0;border-top:1px dashed var(--kt-line)}
.kt-mv>span{font-weight:600}
.kt-mv>span[title]{cursor:help}
.kt-mv .kt-row{grid-column:2 / 4;grid-template-columns:76px minmax(0,1fr) 52px}
.kt-mv button{min-height:28px;padding:0;width:34px}
.kt-note{color:var(--kt-mute);font-size:12px;margin:4px 0}
.kt-off .kt-mod,.kt-off .kt-sched{opacity:.45;pointer-events:none}
`;

  // ---- the kit ---------------------------------------------------------------------------------------------------
  function create(opts) {
    const o = Object.assign({ bleed: 40, u: 1, every: 2.7, jitter: 2.6, keys: true, only: null, root: null }, opts);
    if (!o.group || !o.lines || !o.lines.length) throw new Error('[texture-kit] create() needs group and lines');
    if (!document.getElementById('kt-base-css')) document.head.append(h('style', { id: 'kt-base-css', text: BASE_CSS }));

    const defs = DEFS.filter((d) => !o.only || d.base || o.only.includes(d.id)).sort((a, b) => a.order - b.order);
    const T = [{ id: 'all', name: 'All', el: o.group, group: true }].concat(o.lines.map((l) => ({ id: l.id, name: l.name || l.id, el: l.el })));
    const listeners = { change: [], reduced: [] };
    const emit = (k, v) => listeners[k].forEach((f) => { try { f(v); } catch (e) { console.error(e); } });

    // state ------------------------------------------------------------------------------------------------------
    const defaults = () => ({
      v: 1,
      sched: { on: true, every: o.every, jitter: o.jitter },
      mods: Object.fromEntries(defs.map((d) => [d.id, {
        on: !!d.defaultOn,
        to: d.fixedTarget || d.defaultTarget || 'all',
        p: Object.fromEntries(d.params.map((p) => [p.key, p.def])),
        m: Object.fromEntries(d.moves.map((m) => [m.id, Object.assign({ on: true, amt: 1, w: 1 }, m.def || {})])),
      }])),
    });
    let S = defaults();
    const merge = (st) => {
      const D = defaults();
      if (!st || typeof st !== 'object') return D;
      if (st.sched) Object.assign(D.sched, st.sched);
      for (const id in D.mods) {
        const s = st.mods && st.mods[id];
        if (!s) continue;
        const d = D.mods[id];
        if ('on' in s) d.on = !!s.on;
        if (s.to && (s.to === 'all' || T.some((t) => t.id === s.to))) d.to = s.to;
        for (const k in d.p) if (s.p && k in s.p) d.p[k] = s.p[k];
        for (const k in d.m) if (s.m && s.m[k]) Object.assign(d.m[k], s.m[k]);
      }
      return D;
    };

    // reduced motion: the visitor's setting, or the panel's preview -------------------------------------------------
    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    let rmPreview = false;
    const isReduced = () => mq.matches || rmPreview;

    // mounting: slots and wrappers --------------------------------------------------------------------------------
    const wraps = {}; // wraps[mod][target] = element
    const mountSlots = () => {
      for (const t of T) {
        const cs = getComputedStyle(t.el);
        t.savedStyle = t.el.getAttribute('style');
        const slot = h('div', { class: 'kt-slot', 'data-kt-line': t.id });
        slot.style.display = /^inline/.test(cs.display) ? 'inline-grid' : 'grid';
        for (const k of LAYOUT_PROPS) slot.style[k] = cs[k];
        if (cs.position === 'absolute' || cs.position === 'fixed') {
          slot.style.position = cs.position;
          for (const k of ['top', 'right', 'bottom', 'left', 'zIndex']) slot.style[k] = cs[k];
          t.el.style.position = 'relative';
          for (const k of ['top', 'right', 'bottom', 'left']) t.el.style[k] = 'auto';
        }
        slot.style.setProperty('--kt-bleed', o.bleed + 'px');
        slot.style.setProperty('--kt-u', o.u + 'px');
        t.el.style.margin = '0';
        t.el.replaceWith(slot);
        let host = slot;
        for (const d of defs) {
          if (d.wraps === false) continue;
          const w = h('div', { class: 'kt-w', 'data-kt-mod': d.id, 'data-kt-line': t.id });
          (wraps[d.id] = wraps[d.id] || {})[t.id] = w;
          host.append(w);
          host = w;
        }
        host.append(t.el);
        t.slot = slot;
      }
    };
    const unmountSlots = () => {
      for (const t of T.slice().reverse()) {
        if (!t.slot) continue;
        t.slot.replaceWith(t.el);
        if (t.savedStyle == null) t.el.removeAttribute('style'); else t.el.setAttribute('style', t.savedStyle);
        t.slot = null;
      }
      for (const k in wraps) delete wraps[k];
    };

    // per-module context ------------------------------------------------------------------------------------------
    const ctxs = {};
    const live = {}; // live[mod] = { mounted, styles:[], timers:[], broken }
    const tInfo = (d, t) => ({ id: t.id, name: t.name, el: t.el, group: !!t.group, wrap: wraps[d.id] && wraps[d.id][t.id] });
    const makeCtx = (d) => {
      const L = (live[d.id] = { mounted: false, styles: [], timers: [], broken: false });
      const ctx = {
        id: d.id, def: d, kit: api, u: o.u, bleed: o.bleed,
        get p() { return S.mods[d.id].p; },
        get to() { return S.mods[d.id].to; },
        get reduced() { return isReduced(); },
        targets: () => T.filter((t) => t.id === S.mods[d.id].to).map((t) => tInfo(d, t)),
        target: (id) => { const t = T.find((x) => x.id === id); return t ? tInfo(d, t) : null; },
        all: () => T.map((t) => tInfo(d, t)),
        css: (text) => { const s = h('style', { 'data-kt-css': d.id, text }); document.head.append(s); L.styles.push(s); return s; },
        later: (fn, ms) => { const id = setTimeout(() => { L.timers = L.timers.filter((x) => x !== id); safe(d, 'timer', fn); }, ms); L.timers.push(id); return id; },
        every: (fn, ms) => { const id = setInterval(() => safe(d, 'timer', fn), ms); L.timers.push(id); return id; },
        ovl: (tag, targetId, cls) => {
          const w = wraps[d.id] && wraps[d.id][targetId || S.mods[d.id].to];
          const e = h(tag || 'div', { 'data-kt-ovl': d.id, 'aria-hidden': 'true', class: cls || null });
          if (w) w.append(e);
          return e;
        },
        clone: (targetId) => cloneOf(d, targetId || S.mods[d.id].to),
        now: () => performance.now(),
      };
      return (ctxs[d.id] = ctx);
    };
    const safe = (d, hook, fn, ...args) => {
      try { return fn(...args); } catch (e) {
        console.error('[texture-kit] ' + d.id + ' · ' + hook, e);
        live[d.id].broken = true;
        const card = panelEl && panelEl.querySelector(`.kt-mod[data-mod="${d.id}"]`);
        if (card) card.classList.add('is-broken');
        return undefined;
      }
    };

    // a visual copy of a target, over it, for split / ghost / slice effects (aria-hidden, inert, its CSS animations
    // set to the same moment as the original's)
    const cloneOf = (d, targetId) => {
      const t = T.find((x) => x.id === targetId);
      const w = wraps[d.id] && wraps[d.id][targetId];
      if (!t || !w) return null;
      const c = t.el.cloneNode(true);
      c.querySelectorAll('[data-kt-ovl]').forEach((n) => n.remove());
      [c, ...c.querySelectorAll('[id]')].forEach((n) => n.removeAttribute('id'));
      c.setAttribute('data-kt-ovl', d.id);
      c.setAttribute('aria-hidden', 'true');
      c.inert = true;
      c.style.position = 'absolute';
      c.style.inset = 'var(--kt-bleed)';
      c.style.margin = '0';
      c.style.pointerEvents = 'none';
      w.append(c);
      syncAnims(t.el, c);
      return c;
    };
    const nodes = (root, skipOvl) => {
      const out = [root];
      const walk = (n) => { for (const k of n.children) { if (skipOvl && k.hasAttribute('data-kt-ovl')) continue; out.push(k); walk(k); } };
      walk(root);
      return out;
    };
    const syncAnims = (a, b) => {
      try {
        const A = nodes(a, true), B = nodes(b, false);
        const key = (list, an) => list.indexOf(an.effect && an.effect.target) + '|' + ((an.effect && an.effect.pseudoElement) || '') + '|' + (an.animationName || '');
        const at = {};
        for (const an of a.getAnimations({ subtree: true })) at[key(A, an)] = an;
        for (const bn of b.getAnimations({ subtree: true })) {
          const an = at[key(B, bn)];
          if (!an) continue;
          if (an.currentTime != null) bn.currentTime = an.currentTime;
          if (an.playState === 'paused') bn.pause();
        }
      } catch (e) { /* timing only */ }
    };

    // a module on / off / retargeted / new values ----------------------------------------------------------------
    const varsOn = (d) => {
      const st = S.mods[d.id];
      for (const tid in wraps[d.id] || {}) {
        const w = wraps[d.id][tid];
        const on = tid === st.to;
        w.classList.toggle('kt-on', on);
        for (const p of d.params) {
          const name = '--' + d.id + '-' + p.key;
          if (on && (typeof st.p[p.key] === 'number' || typeof st.p[p.key] === 'boolean')) w.style.setProperty(name, +st.p[p.key]);
          else if (on && typeof st.p[p.key] === 'string') w.style.setProperty(name, st.p[p.key]);
          else w.style.removeProperty(name);
        }
      }
    };
    const scrub = (d) => {
      for (const tid in wraps[d.id] || {}) {
        const w = wraps[d.id][tid];
        [...w.children].forEach((k) => { if (k.hasAttribute('data-kt-ovl')) k.remove(); });
        for (const a of [...w.attributes]) if (!['class', 'data-kt-mod', 'data-kt-line'].includes(a.name)) w.removeAttribute(a.name);
        w.className = 'kt-w';
        w.getAnimations().forEach((an) => an.cancel());
      }
      document.querySelectorAll(`[data-kt-ovl="${d.id}"]`).forEach((n) => n.remove());
    };
    const mount = (d) => {
      const L = live[d.id];
      if (L.mounted || L.broken) return;
      L.mounted = true;
      varsOn(d);
      if (d.setup) safe(d, 'setup', d.setup, ctxs[d.id]);
      if (d.update) safe(d, 'update', d.update, ctxs[d.id]);
    };
    const unmount = (d) => {
      const L = live[d.id];
      if (!L.mounted) return;
      if (d.teardown) safe(d, 'teardown', d.teardown, ctxs[d.id]);
      L.timers.forEach((id) => { clearTimeout(id); clearInterval(id); });
      L.timers = [];
      L.styles.forEach((s) => s.remove());
      L.styles = [];
      scrub(d);
      L.mounted = false;
    };
    const refresh = (d, how) => {
      const want = S.mods[d.id].on && !isReduced() && !live[d.id].broken;
      if (!want) { unmount(d); return; }
      if (how === 'remount' || !live[d.id].mounted) { unmount(d); mount(d); return; }
      varsOn(d);
      if (d.update) safe(d, 'update', d.update, ctxs[d.id]);
    };
    const refreshAll = (how) => defs.forEach((d) => refresh(d, how));

    // the glitch scheduler: one rate for every module's moves -------------------------------------------------------
    let schedT = 0, paused = false, busyUntil = 0;
    const pool = () => {
      const out = [];
      for (const d of defs) {
        const st = S.mods[d.id];
        if (!st.on || !live[d.id].mounted) continue;
        for (const m of d.moves) { const ms = st.m[m.id]; if (ms.on && ms.w > 0) out.push({ d, m, w: +ms.w }); }
      }
      return out;
    };
    const fire = (key, amt) => {
      const [mid, vid] = String(key).split(':');
      const d = defs.find((x) => x.id === mid);
      const m = d && d.moves.find((x) => x.id === vid);
      if (!d || !m || !live[d.id].mounted || isReduced()) return 0;
      const a = amt == null ? +S.mods[d.id].m[m.id].amt : +amt;
      const tg = ctxs[d.id].targets();
      const ms = safe(d, 'move ' + m.id, m.run, ctxs[d.id], tg, a);
      const dur = typeof ms === 'number' ? ms : 400;
      busyUntil = performance.now() + dur;
      // every other module that is on hears about it (an afterglow, a noise flare in step with someone else's glitch)
      const ev = { key: d.id + ':' + m.id, mod: d.id, move: m.id, targets: tg.map((t) => t.id), ms: dur, amt: a };
      for (const o2 of defs) if (o2 !== d && o2.glitch && live[o2.id].mounted) safe(o2, 'glitch', o2.glitch, ctxs[o2.id], ev);
      return dur;
    };
    const tick = () => {
      const P = pool();
      if (P.length && performance.now() >= busyUntil) {
        let r = Math.random() * P.reduce((s, x) => s + x.w, 0), pick = P[0];
        for (const x of P) { r -= x.w; if (r <= 0) { pick = x; break; } }
        fire(pick.d.id + ':' + pick.m.id);
      }
      schedule();
    };
    const schedule = (first) => {
      clearTimeout(schedT);
      if (!S.sched.on || paused || isReduced()) return;
      const wait = first != null ? first : (S.sched.every + Math.random() * S.sched.jitter) * 1000;
      schedT = setTimeout(tick, Math.max(50, wait));
    };

    // frames + the FPS meter --------------------------------------------------------------------------------------
    const ft = [];
    let last = performance.now(), fpsEl = null, fpsShown = 0;
    const frame = (now) => {
      const dt = now - last; last = now;
      if (dt > 0 && dt < 1000) { ft.push(dt); if (ft.length > 180) ft.shift(); }
      if (!paused) for (const d of defs) if (d.frame && live[d.id].mounted) safe(d, 'frame', d.frame, ctxs[d.id], now, dt);
      if (fpsEl && now - fpsShown > 500) {
        fpsShown = now;
        const f = fps();
        fpsEl.textContent = f.avg ? `${f.avg} fps · worst ${f.worst} ms` : '-- fps';
        fpsEl.classList.toggle('bad', f.avg && f.avg < 50);
      }
      rafId = requestAnimationFrame(frame);
    };
    let rafId = requestAnimationFrame(frame);
    const fps = () => {
      if (!ft.length) return { avg: 0, p95: 0, worst: 0 };
      const s = ft.slice().sort((a, b) => a - b);
      const mean = s.reduce((x, y) => x + y, 0) / s.length;
      return { avg: Math.round(1000 / mean), p95: +s[Math.floor(s.length * 0.95)].toFixed(1), worst: +s[s.length - 1].toFixed(1) };
    };

    // undo / redo + change events ---------------------------------------------------------------------------------
    let hist = [], fut = [], chT = 0;
    const commit = () => {
      const s = JSON.stringify(S);
      if (hist[hist.length - 1] !== s) { hist.push(s); if (hist.length > 200) hist.shift(); fut = []; }
      clearTimeout(chT);
      chT = setTimeout(() => emit('change', copyOf(S)), 150);
    };
    const restore = (s) => {
      const prev = S;
      S = merge(JSON.parse(s));
      for (const d of defs) refresh(d, prev.mods[d.id].to !== S.mods[d.id].to ? 'remount' : null);
      schedule();
      syncPanel();
      emit('change', copyOf(S));
    };

    // the panel ---------------------------------------------------------------------------------------------------
    let panelEl = null;
    const row = (p, get, set, onCommit) => {
      const tip = p.tip ? { title: p.tip } : {};
      const lab = h('span', tip, p.label + (p.unit ? ` (${p.unit})` : ''));
      let inputs;
      if (p.type === 'bool') {
        const c = h('input', { type: 'checkbox', 'aria-label': p.label });
        c.addEventListener('change', () => { set(c.checked); onCommit(); });
        inputs = [h('span', {}, c), h('span')];
        inputs.sync = () => { c.checked = !!get(); };
      } else if (p.type === 'select' || p.type === 'color') {
        const s = p.type === 'select'
          ? h('select', { 'aria-label': p.label }, p.options.map((x) => h('option', { value: x.v, text: x.label || x.v })))
          : h('input', { type: 'color', 'aria-label': p.label });
        s.addEventListener('input', () => set(s.value));
        s.addEventListener('change', () => { set(s.value); onCommit(); });
        inputs = [s, h('span')];
        inputs.sync = () => { s.value = get(); };
      } else {
        const a = { min: p.min, max: p.max, step: p.step || 0.01 };
        const rg = h('input', Object.assign({ type: 'range', 'aria-label': p.label }, a));
        const nb = h('input', Object.assign({ type: 'number', 'aria-label': p.label + ' value' }, a));
        const put = (v) => { if (v === '' || isNaN(+v)) return; v = clamp(+v, +p.min, +p.max); set(v); rg.value = v; nb.value = fmt(v, a.step); };
        rg.addEventListener('input', () => put(rg.value));
        nb.addEventListener('input', () => put(nb.value));
        rg.addEventListener('change', onCommit);
        nb.addEventListener('change', onCommit);
        inputs = [rg, nb];
        inputs.sync = () => { rg.value = get(); nb.value = fmt(get(), a.step); };
        lab.addEventListener('dblclick', () => { put(p.def); onCommit(); });
      }
      const r = h('label', { class: 'kt-row' }, lab, inputs[0], inputs[1]);
      r.sync = inputs.sync;
      return r;
    };
    const syncers = [];
    const renderPanel = (el) => {
      panelEl = el;
      el.classList.add('kt-panel');
      el.textContent = '';
      syncers.length = 0;
      fpsEl = h('span', { class: 'kt-fps', title: 'Frames per second on this screen, and the slowest frame of the last few seconds' }, '-- fps');
      const rm = h('input', { type: 'checkbox' });
      rm.addEventListener('change', () => api.reducedPreview(rm.checked));
      syncers.push(() => { rm.checked = rmPreview; el.classList.toggle('kt-off', isReduced()); });
      const undo = h('button', { type: 'button', title: 'Undo (⌘Z)', onclick: () => api.undo() }, 'Undo');
      const redo = h('button', { type: 'button', title: 'Redo (⇧⌘Z)', onclick: () => api.redo() }, 'Redo');
      const rmNote = h('p', { class: 'kt-note' });
      syncers.push(() => { rmNote.textContent = isReduced() ? (mq.matches ? 'This device asks for reduced motion: every texture and glitch is off.' : 'Reduced motion preview: every texture and glitch is off, as a visitor who asks for it sees the page.') : ''; });
      el.append(h('div', { class: 'kt-bar' }, fpsEl, undo, redo, h('label', { class: 'kt-chk', title: 'See the page as a visitor who asks for reduced motion' }, rm, 'Reduced motion')), rmNote);

      // the scheduler
      const sOn = h('input', { type: 'checkbox' });
      sOn.addEventListener('change', () => { S.sched.on = sOn.checked; schedule(); commit(); });
      syncers.push(() => { sOn.checked = S.sched.on; });
      const ev = row({ key: 'every', label: 'Every', unit: 's', min: 0.5, max: 12, step: 0.1, def: o.every, tip: 'At most one glitch this often' },
        () => S.sched.every, (v) => { S.sched.every = v; }, () => { schedule(); commit(); });
      const jt = row({ key: 'jitter', label: 'Random extra', unit: 's', min: 0, max: 10, step: 0.1, def: o.jitter, tip: 'Up to this much more, at random, each time' },
        () => S.sched.jitter, (v) => { S.sched.jitter = v; }, () => { schedule(); commit(); });
      syncers.push(ev.sync, jt.sync);
      const one = h('button', { type: 'button', title: 'Fire one glitch now, picked as the scheduler would', onclick: () => { clearTimeout(schedT); tick(); } }, '▶ One now');
      el.append(h('section', { class: 'kt-sched' }, h('h4', {}, 'Glitches'),
        h('div', { class: 'kt-bar' }, h('label', { class: 'kt-chk' }, sOn, 'Glitches on'), one),
        h('p', { class: 'kt-note' }, 'One clock for every module\'s glitch moves below: a move is picked by its "how often".'), ev, jt));

      // the modules
      el.append(h('h4', {}, 'Movement and texture'));
      for (const d of defs) {
        const st = () => S.mods[d.id];
        const on = h('input', { type: 'checkbox', 'aria-label': d.name + ' on' });
        on.addEventListener('click', (e) => e.stopPropagation());
        on.addEventListener('change', () => { st().on = on.checked; refresh(d); schedule(); syncPanel(); commit(); });
        const card = h('details', { class: 'kt-mod', 'data-mod': d.id },
          h('summary', {}, on, h('span', {}, h('b', {}, d.name), d.desc ? h('small', {}, d.desc) : null)));
        const body = h('div', { class: 'kt-body' });
        if (!d.fixedTarget) {
          const to = h('div', { class: 'kt-to', role: 'group', 'aria-label': 'Applies to' });
          for (const t of T) {
            const b = h('button', { type: 'button', 'data-to': t.id }, t.name);
            b.addEventListener('click', () => { if (st().to === t.id) return; st().to = t.id; refresh(d, 'remount'); syncPanel(); commit(); });
            to.append(b);
          }
          body.append(h('div', { class: 'kt-note' }, 'Applies to'), to);
          syncers.push(() => to.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.to === st().to)));
        }
        for (const p of d.params) {
          const r = row(p, () => st().p[p.key], (v) => { st().p[p.key] = v; refresh(d); }, commit);
          syncers.push(r.sync);
          body.append(r);
        }
        for (const m of d.moves) {
          const ms = () => st().m[m.id];
          const c = h('input', { type: 'checkbox', 'aria-label': m.name + ' on' });
          c.addEventListener('change', () => { ms().on = c.checked; commit(); });
          const play = h('button', { type: 'button', title: 'Play it now', 'aria-label': 'Play ' + m.name, onclick: () => fire(d.id + ':' + m.id) }, '▶');
          const amt = row({ label: 'Strength', min: 0, max: 2, step: 0.05, def: (m.def && m.def.amt) || 1, tip: '1 = as designed' }, () => ms().amt, (v) => { ms().amt = v; }, commit);
          const w = row({ label: 'How often', min: 0, max: 3, step: 0.1, def: (m.def && m.def.w) || 1, tip: 'Its share of the glitches (0 = never)' }, () => ms().w, (v) => { ms().w = v; }, commit);
          syncers.push(() => { c.checked = ms().on; }, amt.sync, w.sync);
          body.append(h('div', { class: 'kt-mv' }, c, h('span', m.tip ? { title: m.tip } : {}, m.name), play, amt, w));
        }
        card.append(body);
        syncers.push(() => { on.checked = st().on; card.classList.toggle('is-on', st().on); card.classList.toggle('is-broken', live[d.id].broken); });
        el.append(card);
      }
      syncPanel();
    };
    const syncPanel = () => syncers.forEach((f) => f());

    // keys
    if (o.keys) addEventListener('keydown', (e) => {
      if (e.target.closest && e.target.closest('input,select,textarea')) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? api.redo() : api.undo(); }
    });
    const onMq = () => { refreshAll(); schedule(); syncPanel(); emit('reduced', isReduced()); };
    mq.addEventListener ? mq.addEventListener('change', onMq) : mq.addListener(onMq);

    // the API -----------------------------------------------------------------------------------------------------
    const api = {
      defs,
      targets: () => T.map((t) => ({ id: t.id, name: t.name, el: t.el })),
      state: () => copyOf(S),
      load: (st) => { const prev = S; S = merge(st); for (const d of defs) refresh(d, prev.mods[d.id].to !== S.mods[d.id].to ? 'remount' : null); schedule(); syncPanel(); commit(); },
      reset: () => api.load(null),
      set: (id, patch) => {
        const d = defs.find((x) => x.id === id);
        if (!d) return;
        const st = S.mods[id], prevTo = st.to;
        if ('on' in patch) st.on = !!patch.on;
        if (patch.to) st.to = patch.to;
        if (patch.p) Object.assign(st.p, patch.p);
        if (patch.m) for (const k in patch.m) Object.assign(st.m[k], patch.m[k]);
        refresh(d, prevTo !== st.to ? 'remount' : null);
        schedule(); syncPanel(); commit();
      },
      sched: (patch) => { Object.assign(S.sched, patch); schedule(); syncPanel(); commit(); },
      fire,
      replay: (opt) => {
        opt = opt || {};
        refreshAll('remount');
        for (const d of defs) if (d.replay && live[d.id].mounted) safe(d, 'replay', d.replay, ctxs[d.id]);
        busyUntil = 0;
        clearTimeout(schedT);
        if (!S.sched.on || paused || isReduced()) return;
        schedT = setTimeout(() => {
          const P = pool();
          if (opt.first && P.some((x) => x.d.id + ':' + x.m.id === opt.first)) { fire(opt.first); schedule(); } else tick();
        }, opt.at != null ? opt.at : S.sched.every * 1000);
      },
      pause: (on) => {
        paused = !!on;
        const root = o.root || T[0].slot || o.group;
        root.getAnimations({ subtree: true }).forEach((a) => { if (paused) a.pause(); else if (a.playState === 'paused') a.play(); });
        if (paused) clearTimeout(schedT); else schedule();
      },
      paused: () => paused,
      reducedPreview: (on) => { rmPreview = !!on; onMq(); },
      reduced: isReduced,
      mounted: () => defs.filter((d) => live[d.id].mounted).map((d) => d.id),
      broken: () => defs.filter((d) => live[d.id].broken).map((d) => d.id),
      fps,
      // each target's box with every module's transforms set aside: the layout the modules must never change
      layoutBoxes: (relTo) => {
        const root = relTo || o.root || document.documentElement;
        root.classList.add('kt-measure');
        const R = root.getBoundingClientRect(), out = {};
        for (const t of T) { const r = t.el.getBoundingClientRect(); out[t.id] = { x: +(r.left - R.left).toFixed(2), y: +(r.top - R.top).toFixed(2), w: +r.width.toFixed(2), h: +r.height.toFixed(2) }; }
        root.classList.remove('kt-measure');
        return out;
      },
      wrap: (mod, target) => wraps[mod] && wraps[mod][target],
      copyText: (title) => {
        const L = [`/* ${title || 'texture bench'} · ${new Date().toLocaleString()} */`];
        L.push(`glitches: ${S.sched.on ? 'on' : 'off'} · one every ${S.sched.every} s + up to ${S.sched.jitter} s at random`);
        for (const d of defs) {
          const st = S.mods[d.id];
          if (!st.on) { L.push(`${d.name}: off`); continue; }
          const tn = (T.find((t) => t.id === st.to) || {}).name;
          L.push(`${d.name} (applies to: ${tn}): ` + d.params.map((p) => `${p.label} ${st.p[p.key]}${p.unit || ''}`).join(' · '));
          for (const m of d.moves) { const ms = st.m[m.id]; L.push(`  ${m.name}: ${ms.on && ms.w > 0 ? `on, strength ${ms.amt}, how often ${ms.w}` : 'off'}`); }
        }
        L.push('', 'STATE ' + JSON.stringify(S));
        return L.join('\n');
      },
      renderPanel,
      on: (k, f) => { listeners[k].push(f); },
      undo: () => { if (hist.length < 2) return; fut.push(hist.pop()); restore(hist[hist.length - 1]); },
      redo: () => { if (!fut.length) return; const s = fut.pop(); hist.push(s); restore(s); },
      remount: () => { defs.forEach(unmount); unmountSlots(); mountSlots(); refreshAll(); },
      destroy: () => { clearTimeout(schedT); cancelAnimationFrame(rafId); defs.forEach(unmount); unmountSlots(); if (TextureKit.current === api) TextureKit.current = null; },
    };

    defs.forEach(makeCtx);
    mountSlots();
    refreshAll();
    commit();
    TextureKit.current = api;
    return api;
  }

  const TextureKit = (window.TextureKit = { register, create, defs: DEFS, current: null, version: 1 });
})();
