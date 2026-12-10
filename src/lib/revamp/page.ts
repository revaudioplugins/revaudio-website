/**
 * /revamp page script: the stage (power, knobs, meter, odometer, tape), the garage (stomps, knobs, modes, board order
 * with live cables), the setlist, the sticky pill and the launch form. The rig (rig.ts) is built on the first gesture:
 * browsers start audio only from one.
 */
import { lenis } from '../motion';
import { Rig } from './rig';
import { Show } from './show';
import { PEDALS, AMP_KNOBS, BOARD_SLOTS, RIFF_FOR_SET } from '../../data/revamp';

type Params = Record<string, number>;
interface PresetFile { sets: { set: string; presets: { name: string; board: number[]; params: Params; desc: string }[] }[] }

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** every parameter at its factory default (applyPreset resets to these before a preset's own pairs) */
function defaults(): Params {
  const p: Params = { cab_model: 0 };
  AMP_KNOBS.forEach((k) => { p[k.param] = k.def; });
  PEDALS.forEach((d) => {
    p[d.on] = 0;
    d.knobs.forEach(([id, , def]) => { p[id] = def; });
    if (d.modes) p[d.modes.param] = 0;
  });
  for (let i = 1; i <= 7; i++) p['dy_b' + i] = 0;
  return p;
}

export function initRevamp(root: HTMLElement) {
  const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = root) => r.querySelector<T>(s);
  const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = root) => [...r.querySelectorAll<T>(s)];
  const data = JSON.parse($('#ra-presets')!.textContent || '{}') as PresetFile;
  const flat = data.sets.flatMap((s, si) => s.presets.map((p, pi) => ({ ...p, set: s.set, key: `${si}:${pi}` })));

  let params = defaults();
  let rig: Rig | null = null;
  let current = -1;
  const stage = $('[data-ra-stage]')!;
  const show = new Show(root, stage);
  show.onPluck = (st, vel) => {
    if (!rig) { if (vel < 0.5) return; ensureRig(); if (current < 0) loadPreset(0, false); }
    rig!.pluck(st, vel);
  };

  /* ---------------- power ---------------- */
  const jewel = $<HTMLButtonElement>('[data-ra-power]')!;
  const ensureRig = () => {
    if (rig) { rig.resume(); return rig; }
    rig = new Rig(params);
    rig.setBoard(boardOrder());
    rig.onBeat = (riff) => paintRiff(riff);
    show.attach(rig);
    root.classList.add('is-on'); jewel.setAttribute('aria-pressed', 'true');
    rig.resume().then(() => rig?.powerOn());
    show.burst(160);
    startMeter();
    return rig;
  };
  const powerOff = () => {
    if (!rig) return;
    rig.dispose(); rig = null; show.attach(null);
    root.classList.remove('is-on'); jewel.setAttribute('aria-pressed', 'false'); paintRiff(null);
  };
  jewel.addEventListener('click', () => {
    if (rig) { powerOff(); return; }
    ensureRig();
    if (current < 0) loadPreset(0, false);
    rig!.play('chords');
  });

  /* ---------------- dials (amp knobs + pedal knobs share one drag law) ---------------- */
  const dialOf = (el: HTMLElement, v: number) => { const a = +el.dataset.min!, b = +el.dataset.max!; return ((v - a) / (b - a)) * 10; };
  const valueOf = (el: HTMLElement, d: number) => { const a = +el.dataset.min!, b = +el.dataset.max!; return a + (d / 10) * (b - a); };

  function paintDial(el: HTMLElement, v: number) {
    const d = clamp(dialOf(el, v), 0, 10);
    el.setAttribute('aria-valuenow', d.toFixed(1));
    if (el.classList.contains('ra-knob')) el.style.setProperty('--r', `${d * 27}deg`);
    else {
      el.querySelector<HTMLElement>('.ra-pk-body')!.style.setProperty('--r', `${d * 27 - 135}deg`);
      el.querySelector('em')!.textContent = d.toFixed(1);
    }
  }
  function setParam(id: string, v: number, from?: HTMLElement) {
    params[id] = v;
    rig?.set(id, v);
    $$(`[data-param="${id}"][role="slider"]`).forEach((el) => { if (el !== from) paintDial(el, v); });
    if (from) paintDial(from, v);
    const strip = $<HTMLInputElement>(`[data-ra-strip="${id}"]`);
    if (strip && document.activeElement !== strip) { const k = AMP_KNOBS.find((x) => x.param === id)!; strip.value = (((v - k.range[0]) / (k.range[1] - k.range[0])) * 10).toFixed(1); }
    $$<HTMLButtonElement>(`[role="radio"][data-param="${id}"]`).forEach((b) => b.setAttribute('aria-checked', String(+b.dataset.v! === Math.round(v))));
    if (id.startsWith('dy_b')) paintDyno();
  }
  const paintDyno = () => $$('.ra-dyno span').forEach((s) => { const v = params['dy_b' + s.dataset.band] ?? 0; s.style.setProperty('--v', String(clamp(v / 12, -1, 1))); });

  function bindDial(el: HTMLElement) {
    if (!el.dataset.min) { el.dataset.min = '0'; el.dataset.max = '10'; }
    let y0 = 0, d0 = 0, id = 0;
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation(); ensureRig();
      el.setPointerCapture(e.pointerId); id = e.pointerId; y0 = e.clientY; d0 = dialOf(el, params[el.dataset.param!] ?? +el.dataset.def!);
      el.classList.add('is-turning');
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id || !el.hasPointerCapture(id)) return;
      const d = clamp(d0 + (y0 - e.clientY) / (e.shiftKey ? 60 : 16), 0, 10);
      setParam(el.dataset.param!, valueOf(el, Math.round(d * 10) / 10), el);
    });
    const end = () => el.classList.remove('is-turning');
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    el.addEventListener('dblclick', () => setParam(el.dataset.param!, +el.dataset.def!, el));
    el.addEventListener('wheel', (e) => {
      if (!el.matches(':hover, :focus')) return;
      e.preventDefault(); ensureRig();
      const d = clamp(dialOf(el, params[el.dataset.param!]) - Math.sign(e.deltaY) * 0.2, 0, 10);
      setParam(el.dataset.param!, valueOf(el, d), el);
    }, { passive: false });
    el.addEventListener('keydown', (e) => {
      const step = { ArrowUp: 0.5, ArrowRight: 0.5, ArrowDown: -0.5, ArrowLeft: -0.5, PageUp: 2, PageDown: -2 }[e.key];
      let d: number | undefined;
      if (step !== undefined) d = dialOf(el, params[el.dataset.param!]) + step;
      if (e.key === 'Home') d = 0; if (e.key === 'End') d = 10;
      if (d === undefined) return;
      e.preventDefault(); e.stopPropagation(); ensureRig();
      setParam(el.dataset.param!, valueOf(el, clamp(d, 0, 10)), el);
    });
  }
  $$('[role="slider"][data-param]').forEach(bindDial);
  $$<HTMLInputElement>('[data-ra-strip]').forEach((inp) => inp.addEventListener('input', () => {
    ensureRig(); const k = AMP_KNOBS.find((x) => x.param === inp.dataset.raStrip)!;
    setParam(k.param, k.range[0] + (+inp.value / 10) * (k.range[1] - k.range[0]));
  }));

  /* ---------------- pedals: stomp, modes, move ---------------- */
  const rail = $('[data-ra-rail]')!, shelf = $('[data-ra-shelf]')!, note = $('[data-ra-boardnote]')!;
  const boardOrder = () => $$('.ra-pedal', rail).map((p) => +p.dataset.pedal!);
  const pedalEl = (id: number) => $(`.ra-pedal[data-pedal="${id}"]`)!;
  const say = (m: string) => { note.textContent = m; clearTimeout((say as unknown as { t: number }).t); (say as unknown as { t: number }).t = window.setTimeout(() => { note.textContent = ''; }, 3200); };

  function paintStomp(id: number) {
    const el = pedalEl(id), on = !!params[PEDALS.find((p) => p.id === id)!.on];
    el.classList.toggle('is-on', on); el.querySelector('.ra-stomp')!.setAttribute('aria-pressed', String(on));
  }
  $$('.ra-pedal').forEach((el) => {
    const id = +el.dataset.pedal!, def = PEDALS.find((p) => p.id === id)!;
    el.querySelector('.ra-stomp')!.addEventListener('click', (e) => {
      e.stopPropagation(); ensureRig();
      if (el.parentElement !== rail) { if (!toBoard(el)) return; }
      setParam(def.on, params[def.on] ? 0 : 1); paintStomp(id); drawCables();
      stompFx(el, !!params[def.on]);
      if (!rig!.playing) rig!.play(guessRiff());
    });
    el.querySelectorAll<HTMLButtonElement>('[role="radio"]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); ensureRig(); setParam(b.dataset.param!, +b.dataset.v!); }));
    el.querySelector('[data-move]')!.addEventListener('click', (e) => {
      e.stopPropagation();
      if (el.parentElement === rail) toShelf(el); else toBoard(el);
    });
  });

  const boardBox = $('[data-ra-board]')!;
  // a re-hang: the patch is pulled while the pedals glide, then re-laid where they land
  function flip(run: () => void) {
    const els = $$('.ra-pedal'), first = new Map(els.map((e) => [e, e.getBoundingClientRect()]));
    run();
    drawCables();
    if (reduced()) return;
    boardBox.classList.add('is-repatch');
    setTimeout(() => boardBox.classList.remove('is-repatch'), 420);
    els.forEach((e) => {
      const a = first.get(e)!, b = e.getBoundingClientRect(), dx = a.left - b.left, dy = a.top - b.top;
      if (!dx && !dy) return;
      e.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)' });
    });
  }
  const nameOf = (el: Element) => el.querySelector('.ra-pname')!.textContent;
  function offBoard(el: HTMLElement) {
    const def = PEDALS.find((p) => p.id === +el.dataset.pedal!)!;
    if (params[def.on]) { setParam(def.on, 0); paintStomp(def.id); }
  }
  // onto the board; a full board swaps out the pedal nearest the amp (a drag picks which one)
  function toBoard(el: HTMLElement, before?: Element | null) {
    if (boardOrder().length >= BOARD_SLOTS) return swapIn(el, $$('.ra-pedal', rail).at(-1)!);
    flip(() => rail.insertBefore(el, before ?? null));
    syncBoard(); say(`${nameOf(el)} is on the board.`);
    return true;
  }
  function swapIn(el: HTMLElement, out: HTMLElement) {
    flip(() => { const spot = document.createComment(''); el.replaceWith(spot); out.replaceWith(el); spot.replaceWith(out); });
    offBoard(out); syncBoard(); say(`${nameOf(el)} in, ${nameOf(out)} back on the shelf.`);
    return true;
  }
  function toShelf(el: HTMLElement) {
    flip(() => shelf.appendChild(el));
    offBoard(el); syncBoard(); say(`${nameOf(el)} is back on the shelf.`);
  }
  const shelfCount = $('[data-ra-shelfcount]')!;
  const syncBoard = () => { rig?.setBoard(boardOrder()); drawCables(); shelfCount.textContent = `${$$('.ra-pedal', shelf).length} more`; };

  // drag: the pedal lifts out of its slot (a dashed slot keeps its place) and follows the pointer. Over the board the
  // slot opens where it would land; a shelf pedal over a full board swaps with the pedal under it; over the shelf it goes home.
  const within = (r: DOMRect, x: number, y: number, pad = 0) => x > r.left - pad && x < r.right + pad && y > r.top - pad && y < r.bottom + pad;
  $$('.ra-pedal').forEach((el) => {
    let pid = -1, x0 = 0, y0 = 0, sy0 = 0, px = 0, py = 0, raf = 0, dragging = false, ghost: HTMLElement | null = null, home: Comment | null = null, swap: HTMLElement | null = null;
    const setSwap = (p: HTMLElement | null) => { if (swap === p) return; swap?.classList.remove('is-swap'); swap = p; swap?.classList.add('is-swap'); };
    const lift = () => {
      dragging = true;
      const w = el.offsetWidth, l = el.offsetLeft, t = el.offsetTop;
      home = document.createComment('home'); el.before(home);
      ghost = document.createElement('div'); ghost.className = 'ra-ghost'; el.after(ghost);
      Object.assign(el.style, { position: 'absolute', left: `${l}px`, top: `${t}px`, width: `${w}px`, margin: '0' });
      el.classList.add('is-dragging'); boardBox.classList.add('is-lifting');
      drawCables(); // the lifted pedal is unplugged: the chain closes over its empty slot
      // near the top or bottom of the window the page scrolls under the held pedal (shelf -> top tier)
      const edge = () => {
        if (!dragging) return;
        const m = 70, v = py < m ? -(m - py) / 3 : py > innerHeight - m ? (py - innerHeight + m) / 3 : 0;
        if (v) { if (lenis) lenis.scrollTo(scrollY + v, { immediate: true }); else scrollBy(0, v); move(); }
        raf = requestAnimationFrame(edge);
      };
      raf = requestAnimationFrame(edge);
    };
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || (e.target as Element).closest('button, [role="slider"], [role="radio"]')) return;
      pid = e.pointerId; x0 = e.clientX; y0 = e.clientY; sy0 = scrollY; dragging = false; el.setPointerCapture(pid);
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerId !== pid || !el.hasPointerCapture(pid)) return;
      px = e.clientX; py = e.clientY;
      if (!dragging) { if (Math.hypot(px - x0, py - y0) < 6) return; lift(); }
      move();
    });
    function move() {
      const dx = px - x0, dy = py - y0 + scrollY - sy0;
      el.style.transform = `translate(${dx}px, ${dy - 10}px) rotate(${clamp(dx / 40, -6, 6)}deg)`;
      const fromShelf = home!.parentElement === shelf;
      const overBoard = within(boardBox.getBoundingClientRect(), px, py, 30);
      const overShelf = !overBoard && within(shelf.getBoundingClientRect(), px, py, 40);
      const peers = $$('.ra-pedal', rail).filter((p) => p !== el);
      let spot: [Node, Node | null] | null = null, target: HTMLElement | null = null;
      if (overBoard && fromShelf && peers.length >= BOARD_SLOTS) {
        // a full board: the board pedal nearest the pointer is the one it replaces
        let best = Infinity;
        for (const p of peers) { const b = p.getBoundingClientRect(), d = Math.hypot(b.left + b.width / 2 - px, b.top + b.height / 2 - py); if (d < best) { best = d; target = p; } }
        spot = [home!.parentNode!, home!.nextSibling === el ? el.nextSibling : home!.nextSibling];
      } else if (overBoard) {
        // the slot opens before the first pedal (reading order) whose centre is past the pointer
        let before: Element | null = null;
        for (const p of peers) { const b = p.getBoundingClientRect(); if (py < b.bottom + 32 && (py < b.top - 32 || px < b.left + b.width / 2)) { before = p; break; } }
        spot = [rail, before];
      } else if (overShelf && !fromShelf) spot = [shelf, null];
      else spot = [home!.parentNode!, home!.nextSibling === el ? el.nextSibling : home!.nextSibling];
      setSwap(target);
      rail.classList.toggle('is-target', overBoard && !target); shelf.classList.toggle('is-target', overShelf && !fromShelf);
      const [parent, next] = spot;
      if (ghost!.parentNode !== parent || (ghost!.nextSibling !== next && next !== ghost)) { parent.insertBefore(ghost!, next); drawCables(); }
    }
    const end = (e: PointerEvent) => {
      if (e.pointerId !== pid) return;
      pid = -1;
      if (!dragging) return;
      dragging = false; cancelAnimationFrame(raf);
      const g = ghost!, h = home!, target = swap, wasOn = h.parentElement === rail;
      setSwap(null); rail.classList.remove('is-target'); shelf.classList.remove('is-target'); boardBox.classList.remove('is-lifting');
      const settle = () => { el.classList.remove('is-dragging'); ['position', 'left', 'top', 'width', 'margin', 'transform'].forEach((k) => el.style.removeProperty(k)); };
      if (target) { flip(() => { settle(); g.remove(); h.replaceWith(el); }); swapIn(el, target); }
      else {
        flip(() => { settle(); g.replaceWith(el); h.remove(); });
        const nowOn = el.parentElement === rail;
        if (nowOn && !wasOn) say(`${nameOf(el)} is on the board.`);
        if (!nowOn && wasOn) { offBoard(el); say(`${nameOf(el)} is back on the shelf.`); }
        syncBoard();
      }
      ghost = null; home = null;
    };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  });

  /* ---------------- cables: the plugin garage's own patch (RevAmp index.html layoutCables), scaled off its 260 px deck pedal ----------------
   * red tweed painted in layers, a straight 1/4" TS plug seated in each jack nut (the shaft hides under the enclosure),
   * the guitar coming in off the left edge, the amp lead going off the right, and each tier jump folding down behind its rack lip. */
  const CABLE = { th: 11, sag: 120, jit: 1.1, sheen: 0.9, shadow: 0.8, tailDrop: 130, tailH: 120, foldR: 10, foldH: 34 };
  const TWEED = { dark: '#5a1410', mid: '#9c2a20', hi: '#e0705f' };
  const BODY = 198;                          // the enclosure body's width in deck px (the site art is cropped to the body)
  const JACK_Y = 0.68;                       // the jack line, a share of the cropped art's height (deck 259 px)
  const PLUG = { w: 107.1, h: 18.86, barrel: 66, cy: 0.4943 }; // fd-plug-ts on the deck: the barrel stays out, the shaft goes in
  const NUT_FACE = 5.6;                      // the nut's outer face, outside the body edge
  const LIP = 12;                            // the rack lip under each tier (css px)
  const cnv = $<HTMLCanvasElement>('[data-ra-cables]')!, plugBox = $('[data-ra-plugs]')!;
  const plugImgs: HTMLImageElement[] = [];
  const rng = (seed: number) => { let s = seed * 9301 + 49297; return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; };
  type P = [number, number];
  function bez(p0: P, p1: P, p2: P, p3: P, n = 48): P[] {
    const out: P[] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, v = 1 - t;
      out.push([v * v * v * p0[0] + 3 * v * v * t * p1[0] + 3 * v * t * t * p2[0] + t * t * t * p3[0], v * v * v * p0[1] + 3 * v * v * t * p1[1] + 3 * v * t * t * p2[1] + t * t * t * p3[1]]);
    }
    return out;
  }
  function stroke(c: CanvasRenderingContext2D, pts: P[], w: number, col: string, dy = 0, alpha = 1, dash: number[] | null = null) {
    c.save(); c.globalAlpha = alpha; c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = col;
    if (dash) c.setLineDash(dash);
    c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y + dy) : c.moveTo(x, y + dy))); c.stroke(); c.restore();
  }
  function run(c: CanvasRenderingContext2D, pts: P[], u: number) {
    const th = CABLE.th * u;
    stroke(c, pts, th + 5 * u, 'rgba(0,0,0,1)', 5 * u, CABLE.shadow * 0.6);
    stroke(c, pts, th, TWEED.dark);
    stroke(c, pts, th * 0.66, TWEED.mid, -th * 0.1);
    stroke(c, pts, Math.max(1, th * 0.22), TWEED.hi, -th * 0.28, CABLE.sheen);
    stroke(c, pts, th * 0.9, 'rgba(0,0,0,0.35)', 0, 0.75, [3 * u, 4 * u]);
    stroke(c, pts, th * 0.9, 'rgba(255,240,190,0.20)', -1, 0.75, [2 * u, 5 * u]);
  }
  // a cable leaves each plug along its axis (t1, t2) and hangs as a loop below
  function cable(c: CanvasRenderingContext2D, a: P, b: P, seed: number, t1: P, t2: P, u: number) {
    const r = rng(seed), sag = CABLE.sag * u * (1 + CABLE.jit * (r() - 0.5) * 0.8) * 0.7;
    run(c, bez(a, [a[0] + t1[0], a[1] + t1[1] + sag], [b[0] + t2[0], b[1] + t2[1] + sag], b), u);
  }
  // a tier jump: the end hooks beside its plug and drops behind the rack lip, where it vanishes
  function fold(c: CanvasRenderingContext2D, p: P, dir: 1 | -1, yLip: number, seed: number, u: number) {
    const r = rng(seed), xD = p[0] + dir * (CABLE.foldR + 4 * (r() - 0.5)) * u, H = CABLE.foldH * u, yC = Math.max(yLip, p[1] + 44 * u);
    c.save(); c.beginPath(); c.rect(-50, -50, cnv.width, yC + LIP / 2 + 50); c.clip();
    run(c, bez(p, [p[0] + dir * H, p[1]], [xD, Math.max(yC - 60 * u, p[1] + 24 * u)], [xD, yC + 60 * u], 40), u);
    c.restore();
  }
  function drawCables() {
    const W = boardBox.clientWidth, H = boardBox.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
    if (cnv.width !== Math.round(W * dpr) || cnv.height !== Math.round(H * dpr)) { cnv.width = Math.round(W * dpr); cnv.height = Math.round(H * dpr); }
    const c = cnv.getContext('2d')!;
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
    // rest geometry (offsets ignore transforms): a gliding or lifted pedal never drags its cables along
    const els = $$('.ra-pedal', rail).filter((p) => !p.classList.contains('is-dragging'));
    plugImgs.forEach((im) => { im.hidden = true; });
    if (!els.length) return;
    let k = 0;
    const plug = (x: number, y: number, out: boolean, u: number): P => {
      const pw = PLUG.w * u, ph = PLUG.h * u, face = out ? x + NUT_FACE * u : x - NUT_FACE * u;
      const im = plugImgs[k] ?? plugBox.appendChild(Object.assign(document.createElement('img'), { src: '/revamp/plug-ts.webp', alt: '' }));
      plugImgs[k++] = im; im.hidden = false;
      const top = y - PLUG.cy * ph, left = out ? face - (pw - PLUG.barrel * u) : face - PLUG.barrel * u;
      im.style.cssText = `left:${left}px;top:${top}px;width:${pw}px;height:${ph}px;${out ? 'transform:scaleX(-1);' : ''}`;
      return [out ? face + PLUG.barrel * u : face - PLUG.barrel * u, top + ph / 2];
    };
    const jacks = els.map((el) => {
      const x = rail.offsetLeft + el.offsetLeft, y = rail.offsetTop + el.offsetTop, w = el.offsetWidth, h = el.offsetHeight, u = w / BODY;
      const jy = y + h * JACK_Y;
      return { top: y, bottom: y + h, u, x, w, in: plug(x, jy, false, u), out: plug(x + w, jy, true, u) };
    });
    // the rack: one lip under each tier
    const tiers: (typeof jacks)[] = [];
    jacks.forEach((j) => { const t = tiers.find((r) => Math.abs(r[0].top - j.top) < 20); if (t) t.push(j); else tiers.push([j]); });
    const lipOf = (j: (typeof jacks)[number]) => j.bottom + 6;
    for (let i = 0; i < jacks.length - 1; i++) {
      const a = jacks[i], b = jacks[i + 1], u = a.u;
      if (Math.abs(a.top - b.top) < 20) {
        const hd = Math.max(90 * u, Math.min(133 * u, Math.abs(b.in[0] - a.out[0]) * 1.3));
        cable(c, a.out, b.in, 7 + i * 13, [hd, 0], [-hd, 0], u);
      } else { fold(c, a.out, 1, lipOf(a), 61 + i, u); fold(c, b.in, -1, lipOf(b), 73 + i, u); }
    }
    const f = jacks[0], l = jacks[jacks.length - 1];
    cable(c, f.in, [-40, f.in[1] + CABLE.tailDrop * f.u], 31, [-CABLE.tailH * f.u, 0], [CABLE.tailH * f.u * 0.9, -50 * f.u], f.u);      // guitar in
    cable(c, l.out, [W + 40, l.out[1] + CABLE.tailDrop * l.u], 47, [CABLE.tailH * l.u, 0], [-CABLE.tailH * l.u * 0.9, -50 * l.u], l.u); // to the amp
    for (const t of tiers) {
      const x0 = t[0].x - 40 * t[0].u, x1 = t[t.length - 1].x + t[t.length - 1].w + 40 * t[0].u, y = lipOf(t[0]);
      const g = c.createLinearGradient(0, y, 0, y + LIP);
      g.addColorStop(0, '#7a6a55'); g.addColorStop(0.18, '#3b3229'); g.addColorStop(1, '#1a1511');
      c.save(); c.shadowColor = 'rgba(0,0,0,0.6)'; c.shadowBlur = 10; c.shadowOffsetY = 4; c.fillStyle = g;
      c.beginPath(); c.roundRect(x0, y, x1 - x0, LIP, 3); c.fill(); c.restore();
    }
  }
  new ResizeObserver(() => drawCables()).observe(boardBox);
  drawCables();

  /* ---------------- presets: odometer, tape, setlist ---------------- */
  const odoName = $('[data-ra-odo-name]')!, odoSet = $('[data-ra-odo-set]')!, tape = $('[data-ra-tape]')!, desc = $('[data-ra-desc]')!;
  function loadPreset(i: number, autoplay = true) {
    i = (i + flat.length) % flat.length;
    const p = flat[i];
    const dir = i > current ? 1 : -1;
    current = i;
    params = { ...defaults(), ...p.params };
    // the board: the preset's chain in its order; everything else goes back to the shelf
    const order = p.board.slice(0, BOARD_SLOTS);
    flip(() => {
      $$('.ra-pedal', rail).forEach((el) => { if (!order.includes(+el.dataset.pedal!)) shelf.appendChild(el); });
      order.forEach((id) => rail.appendChild(pedalEl(id)));
    });
    Object.entries(params).forEach(([k, v]) => setParam(k, v));
    PEDALS.forEach((d) => paintStomp(d.id));
    if (rig) { rig.setAll(params); rig.setBoard(boardOrder()); order.forEach((id) => rig!.setOn(id, !!params[PEDALS.find((x) => x.id === id)!.on])); }
    // the odometer rolls; the tape gets the name in marker
    odoSet.textContent = p.set;
    if (!reduced()) odoName.animate([{ transform: `translateY(${dir * 100}%)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 320, easing: 'cubic-bezier(.3,1.4,.5,1)' });
    odoName.textContent = p.name.toUpperCase();
    tape.textContent = p.name;
    tape.classList.remove('is-new'); void tape.offsetWidth; tape.classList.add('is-new');
    $$('.ra-song').forEach((b) => b.removeAttribute('aria-current'));
    const song = $(`[data-ra-preset="${p.key}"]`); song?.setAttribute('aria-current', 'true'); song?.classList.add('is-played');
    desc.textContent = `${p.name}: ${p.desc}`;
    $('[data-ra-pill-name]')!.textContent = p.name;
    show.setMood(p.set);
    if (autoplay && rig) rig.play(RIFF_FOR_SET[p.set] ?? 'chords');
  }
  const guessRiff = () => (current >= 0 ? RIFF_FOR_SET[flat[current].set] : 'chords') ?? 'chords';
  $$<HTMLButtonElement>('[data-ra-odo-step]').forEach((b) => b.addEventListener('click', () => { ensureRig(); loadPreset(current + +b.dataset.raOdoStep!); }));
  $$<HTMLButtonElement>('[data-ra-preset]').forEach((b) => {
    const idx = flat.findIndex((x) => x.key === b.dataset.raPreset);
    b.addEventListener('click', () => { ensureRig(); loadPreset(idx); });
    const show = () => { desc.textContent = `${flat[idx].name}: ${flat[idx].desc}`; };
    b.addEventListener('mouseenter', show); b.addEventListener('focus', show);
  });

  /* ---------------- riffs ---------------- */
  function paintRiff(riff: string | null) {
    $$<HTMLButtonElement>('[data-ra-riff]').forEach((b) => b.setAttribute('aria-pressed', String(!!riff && b.dataset.raRiff === riff)));
    root.classList.toggle('is-playing', !!riff);
    $('[data-ra-pill-toggle]')!.textContent = riff ? 'Stop' : 'Play';
  }
  $$<HTMLButtonElement>('[data-ra-riff]').forEach((b) => b.addEventListener('click', () => {
    const r = b.dataset.raRiff || null;
    if (!r) { rig?.play(null); return; }
    ensureRig(); if (current < 0) loadPreset(0, false); rig!.play(r);
    show.setMood(RIFF_MOOD[r]); pickBurst(b);
  }));
  const keyRiff: Record<string, string> = { '1': 'chords', '2': 'blues', '3': 'chug', '4': 'arps' };
  const RIFF_MOOD: Record<string, string> = { chords: 'CLEAN', blues: 'DIRTY', chug: 'METAL', arps: 'SPACEY' };
  addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement;
    if (t.closest('input, textarea, select, [contenteditable]') || e.metaKey || e.ctrlKey || e.altKey) return;
    if (keyRiff[e.key]) { ensureRig(); if (current < 0) loadPreset(0, false); rig!.play(keyRiff[e.key]); show.setMood(RIFF_MOOD[keyRiff[e.key]]); }
    else if (e.key === ' ' && rig?.playing && !t.closest('button, a, [role="slider"]')) { e.preventDefault(); rig.play(null); }
  });
  $('[data-ra-pill-toggle]')!.addEventListener('click', () => { if (!rig) return; rig.play(rig.playing ? null : guessRiff()); });

  /* ---------------- the pill: shows while the rig is on and the stage is away ---------------- */
  let stageVisible = true;
  const pill = $('[data-ra-pill]')!;
  new IntersectionObserver(([e]) => { stageVisible = e.isIntersecting; pill.hidden = stageVisible || !rig; }, { threshold: 0.15 }).observe($('[data-ra-amp]')!);
  setInterval(() => { pill.hidden = stageVisible || !rig; }, 800);

  /* ---------------- the meter bridge ---------------- */
  const meter = $<HTMLCanvasElement>('[data-ra-meter]')!;
  let meterOn = false; const hold = { in: -90, out: -90, tin: 0, tout: 0 };
  function startMeter() {
    if (meterOn) return; meterOn = true;
    const ctx = meter.getContext('2d')!;
    const frame = () => {
      if (!rig) { meterOn = false; ctx.clearRect(0, 0, meter.width, meter.height); return; }
      const r = meter.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
      if (meter.width !== Math.round(r.width * dpr)) { meter.width = Math.round(r.width * dpr); meter.height = Math.round(r.height * dpr); }
      const W = meter.width, H = meter.height, s = W / 156; // the box is 156 x 50 face px
      ctx.clearRect(0, 0, W, H);
      const rows: ['in' | 'out', number, number][] = [['in', rig.level(rig.inAn), 10.5], ['out', rig.level(rig.outAn), 39]];
      const now = performance.now();
      for (const [k, lvl, y] of rows) {
        const hk = k === 'in' ? 'tin' : 'tout';
        if (lvl > hold[k] || now - hold[hk] > 1200) { hold[k] = lvl; hold[hk] = now; }
        for (let i = 0; i < 18; i++) {
          const thr = i === 17 ? -0.5 : -50 + i * 3;
          if (lvl < thr) continue;
          const x = (8.5 + i * 5.5) * s, col = i < 11 ? '120,230,120' : i < 15 ? '255,190,70' : '255,70,50';
          ctx.fillStyle = `rgba(${col},0.95)`; ctx.shadowColor = `rgba(${col},0.9)`; ctx.shadowBlur = 5 * s;
          ctx.beginPath(); ctx.arc(x, y * s, 1.35 * s, 0, Math.PI * 2); ctx.fill();
        }
        ctx.shadowBlur = 0;
        // the readout: the glass under it, then the held peak in amber
        ctx.fillStyle = 'rgb(12,10,9)'; ctx.fillRect(107 * s, (y - 6.5) * s, 40 * s, 13 * s);
        ctx.fillStyle = 'rgb(255,186,84)'; ctx.font = `${9.5 * s}px "Bebas Neue", sans-serif`; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
        ctx.shadowColor = 'rgba(255,170,60,.8)'; ctx.shadowBlur = 4 * s;
        ctx.fillText(hold[k] < -60 ? '-INF DB' : `${hold[k].toFixed(1)} DB`, 146 * s, (y + 0.5) * s);
        ctx.shadowBlur = 0;
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  /* ---------------- FX: stomp shockwave, pick burst, drop-in, the case lid, the bands ---------------- */
  const motion = () => !reduced();
  function stompFx(el: HTMLElement, on: boolean) {
    if (!motion()) return;
    const st = el.querySelector<HTMLElement>('.ra-stomp')!;
    const ring = document.createElement('span'); ring.className = 'ra-shock' + (on ? '' : ' is-off'); st.appendChild(ring);
    ring.addEventListener('animationend', () => ring.remove());
    for (let i = 0; i < (on ? 14 : 6); i++) {
      const sp = document.createElement('i'); sp.className = 'ra-spark';
      const a = Math.random() * Math.PI * 2, d = 40 + Math.random() * 70;
      sp.style.setProperty('--dx', `${Math.cos(a) * d}px`); sp.style.setProperty('--dy', `${Math.sin(a) * d - 20}px`);
      st.appendChild(sp); sp.addEventListener('animationend', () => sp.remove());
    }
    if (on) boardBox.animate([{ transform: 'translate(0,0)' }, { transform: 'translate(-3px,2px)' }, { transform: 'translate(3px,-2px)' }, { transform: 'translate(-1px,1px)' }, { transform: 'none' }], { duration: 260 });
    el.animate([{ transform: 'translateY(0) scale(1)' }, { transform: 'translateY(4px) scale(.985)' }, { transform: 'none' }], { duration: 160 });
  }
  function pickBurst(from: HTMLElement) {
    if (!motion()) return;
    const r = from.getBoundingClientRect();
    const cols = ['#c8452f', '#2f6fa8', '#e8c878', '#4f8a4a', '#efe9df'];
    for (let i = 0; i < 12; i++) {
      const p = document.createElement('i'); p.className = 'ra-flypick';
      p.style.left = `${r.left + r.width / 2}px`; p.style.top = `${r.top + r.height / 2}px`; p.style.background = cols[i % cols.length];
      document.body.appendChild(p);
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2, v = 160 + Math.random() * 260;
      const dx = Math.cos(a) * v, dy = Math.sin(a) * v, rot = (Math.random() - 0.5) * 1080;
      p.animate([
        { transform: 'translate(-50%,-50%) rotate(0deg)', opacity: 1 },
        { transform: `translate(calc(-50% + ${dx * 0.6}px), calc(-50% + ${dy * 0.7}px)) rotate(${rot * 0.6}deg)`, opacity: 1, offset: 0.45 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy * 0.2 + 260}px)) rotate(${rot}deg)`, opacity: 0 },
      ], { duration: 1100 + Math.random() * 500, easing: 'cubic-bezier(.2,.6,.5,1)' }).onfinish = () => p.remove();
    }
  }
  // pedals drop onto the board, the case lid swings open, as each comes into view
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } }), { threshold: 0.08 });
  [rail, shelf, $('[data-ra-casebox]')!, ...$$('.ra-paper')].forEach((x) => io.observe(x));
  $$('.ra-pedal').forEach((p, i) => p.style.setProperty('--d', `${(i % 9) * 70}ms`));
  // the patch goes in once the pedals have landed; after that a pedal moved between board and shelf never replays the drop
  const landed = (row: HTMLElement, ms: number) => new MutationObserver((_, mo) => {
    if (!row.classList.contains('is-in')) return;
    mo.disconnect();
    setTimeout(() => { row.classList.add('is-landed'); if (row === rail) { drawCables(); boardBox.classList.add('is-wired'); } }, reduced() ? 0 : ms);
  }).observe(row, { attributes: true, attributeFilter: ['class'] });
  landed(rail, 1300); landed(shelf, 1400);
  // the gaffer tape slaps on as it comes into view
  $$('[data-ra-brk]').forEach((x) => io.observe(x));
  // the footswitches: stomp them; all three lit throws picks
  const fss = $$<HTMLButtonElement>('[data-ra-fs]');
  fss.forEach((b) => b.addEventListener('click', () => {
    const on = b.getAttribute('aria-pressed') !== 'true';
    b.setAttribute('aria-pressed', String(on));
    if (motion()) b.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(3px) scale(.98)' }, { transform: 'none' }], { duration: 140 });
    if (on && fss.every((x) => x.getAttribute('aria-pressed') === 'true')) pickBurst(b);
  }));
  // they light in turn as the row arrives
  new IntersectionObserver((es, o) => es.forEach((e) => {
    if (!e.isIntersecting) return; o.disconnect();
    fss.forEach((b, i) => setTimeout(() => b.setAttribute('aria-pressed', 'true'), motion() ? 350 + i * 320 : 0));
  }), { threshold: 0.6 }).observe($('[data-ra-fsrow]')!);

  paintDyno();
}
