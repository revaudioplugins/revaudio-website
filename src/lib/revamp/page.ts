/**
 * /revamp page script: the stage (power, knobs, meter, odometer, tape), the garage (stomps, knobs, modes, board order
 * with live cables), the setlist, the sticky pill and the launch form. The rig (rig.ts) is built on the first gesture:
 * browsers start audio only from one.
 */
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

  function flip(run: () => void) {
    const els = $$('.ra-pedal'), first = new Map(els.map((e) => [e, e.getBoundingClientRect()]));
    run();
    if (reduced()) { drawCables(); return; }
    els.forEach((e) => {
      const a = first.get(e)!, b = e.getBoundingClientRect(), dx = a.left - b.left, dy = a.top - b.top;
      if (!dx && !dy) return;
      e.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)' });
    });
    drawCables(); setTimeout(drawCables, 400);
  }
  function toBoard(el: HTMLElement, before?: Element | null) {
    if (boardOrder().length >= BOARD_SLOTS) { say(`The board holds ${BOARD_SLOTS}. Take one off first.`); return false; }
    flip(() => rail.insertBefore(el, before ?? null));
    syncBoard(); say(`${el.querySelector('.ra-pname')!.textContent} is on the board.`);
    return true;
  }
  function toShelf(el: HTMLElement) {
    const def = PEDALS.find((p) => p.id === +el.dataset.pedal!)!;
    flip(() => shelf.appendChild(el));
    if (params[def.on]) { setParam(def.on, 0); paintStomp(def.id); }
    syncBoard(); say(`${def.name} is back on the shelf.`);
  }
  const syncBoard = () => { rig?.setBoard(boardOrder()); drawCables(); };

  // drag to reorder on the board (or from the shelf onto it)
  $$('.ra-pedal').forEach((el) => {
    let pid = -1, x0 = 0, y0 = 0, dragging = false, ghost: HTMLElement | null = null;
    el.addEventListener('pointerdown', (e) => {
      if ((e.target as Element).closest('button, [role="slider"], [role="radio"]')) return;
      pid = e.pointerId; x0 = e.clientX; y0 = e.clientY; dragging = false; el.setPointerCapture(pid);
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerId !== pid || !el.hasPointerCapture(pid)) return;
      const dx = e.clientX - x0, dy = e.clientY - y0;
      if (!dragging && Math.hypot(dx, dy) > 6) {
        dragging = true; el.classList.add('is-dragging');
        ghost = document.createElement('div'); ghost.className = 'ra-ghost'; el.after(ghost);
        ghost.style.width = el.offsetWidth + 'px'; ghost.style.height = el.offsetHeight + 'px';
      }
      if (!dragging) return;
      el.style.transform = `translate(${dx}px, ${dy}px) rotate(${clamp(dx / 40, -6, 6)}deg)`;
      // where would it land? the board pedal whose centre is nearest
      const r = rail.getBoundingClientRect();
      const over = e.clientY > r.top - 40 && e.clientY < r.bottom + 40;
      const peers = $$('.ra-pedal', rail).filter((p) => p !== el);
      let before: Element | null = null;
      for (const p of peers) { const b = p.getBoundingClientRect(); if (e.clientY < b.bottom && e.clientX < b.left + b.width / 2) { before = p; break; } }
      rail.classList.toggle('is-target', over);
      if (over && ghost) { if (before) rail.insertBefore(ghost, before); else rail.appendChild(ghost); }
    });
    const end = (e: PointerEvent) => {
      if (e.pointerId !== pid) return;
      pid = -1;
      if (!dragging) return;
      el.classList.remove('is-dragging'); el.style.transform = ''; rail.classList.remove('is-target');
      const onBoard = ghost?.parentElement === rail;
      if (onBoard && ghost) {
        const from = el.parentElement;
        if (from !== rail && boardOrder().length >= BOARD_SLOTS) say(`The board holds ${BOARD_SLOTS}. Take one off first.`);
        else { flip(() => ghost!.replaceWith(el)); syncBoard(); }
      } else if (el.parentElement === rail && e.clientY > rail.getBoundingClientRect().bottom + 80) toShelf(el);
      ghost?.remove(); ghost = null; drawCables();
    };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  });

  /* ---------------- cables: red tweed, re-laid when the order changes ---------------- */
  const svg = $<SVGSVGElement>('[data-ra-cables]')!, boardBox = $('[data-ra-board]')!;
  function drawCables() {
    const B = boardBox.getBoundingClientRect();
    svg.setAttribute('viewBox', `0 0 ${B.width} ${B.height}`);
    const pts: [number, number][] = [];
    const plugIn = $('.ra-plug--in')!.getBoundingClientRect(), plugOut = $('.ra-plug--out')!.getBoundingClientRect();
    pts.push([plugIn.right - B.left, plugIn.top + plugIn.height / 2 - B.top]);
    $$('.ra-pedal', rail).forEach((p) => {
      const r = p.getBoundingClientRect(), y = r.top + r.height * 0.42 - B.top;
      pts.push([r.left - B.left + 2, y], [r.right - B.left - 2, y]);
    });
    pts.push([plugOut.left - B.left, plugOut.top + plugOut.height / 2 - B.top]);
    let d = '';
    for (let i = 0; i < pts.length; i += 2) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1] ?? pts[i];
      const sag = Math.min(90, 26 + Math.abs(bx - ax) * 0.18 + Math.abs(by - ay) * 0.25);
      const wrap = bx < ax; // the next row: the cable loops back under the board
      d += wrap
        ? `M${ax},${ay} C${ax + 70},${ay + sag * 1.6} ${bx - 70},${by - sag * 1.6} ${bx},${by} `
        : `M${ax},${ay} C${ax + (bx - ax) * 0.35},${Math.max(ay, by) + sag} ${bx - (bx - ax) * 0.35},${Math.max(ay, by) + sag} ${bx},${by} `;
    }
    svg.innerHTML = `<path d="${d}" class="ra-cable-shadow"/><path d="${d}" class="ra-cable"/><path d="${d}" class="ra-cable-tweed"/>`;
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
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } }), { threshold: 0.25 });
  [rail, shelf, $('[data-ra-casebox]')!, ...$$('.ra-paper')].forEach((x) => io.observe(x));
  $$('.ra-pedal').forEach((p, i) => p.style.setProperty('--d', `${(i % 9) * 70}ms`));
  // the bands lean into the scroll
  let lastY = scrollY, lean = 0;
  const bands = $$('[data-ra-band]');
  const tickBands = () => {
    const v = scrollY - lastY; lastY = scrollY;
    lean += (Math.max(-14, Math.min(14, v * 0.5)) - lean) * 0.12;
    bands.forEach((b) => b.style.setProperty('--lean', `${lean.toFixed(2)}deg`));
    requestAnimationFrame(tickBands);
  };
  if (motion()) requestAnimationFrame(tickBands);

  /* ---------------- the launch form (the house /form-once contract, src/lib/widebeam/capture.ts) ---------------- */
  const form = $<HTMLFormElement>('[data-ra-form]')!, status = $('[data-ra-status]')!;
  let busy = false;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy) return;
    const fields = Object.fromEntries(new FormData(form)) as Record<string, string>;
    const show = (m: string, ok: boolean) => { status.textContent = m; status.classList.toggle('ok', ok); status.classList.toggle('err', !ok); };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(fields.email || '')) { show('That email looks off. Try again?', false); return; }
    busy = true;
    const face = form.querySelector<HTMLElement>('[data-face]')!, idle = face.innerHTML; face.textContent = 'Sending';
    try {
      const j = await (await fetch(form.dataset.onceUrl!, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ form: 'newsletter', page: location.pathname, ...fields }) })).json().catch(() => null);
      if (j && j.ok) { show(j.already ? form.dataset.msgAlready! : form.dataset.msgOk!, true); form.hidden = true; root.classList.add('is-punched'); }
      else show((j && j.error) || 'Something went wrong. Try again, or email info@revaudio.net.', false);
    } catch { show('Network hiccup. Try again in a moment.', false); }
    face.innerHTML = idle; busy = false;
    status.focus({ preventScroll: true });
  });

  paintDyno();
}
