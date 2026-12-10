/**
 * /revamp's show: everything on the stage that moves with the sound. One rAF loop, drawn only while the stage is on
 * screen. Reads the rig's output level and its note / step events (rig.ts onNote / onStep).
 *   - the light rig: moving-head beams from a truss, colours by the set that is playing, intensity by the level
 *   - haze + dust in the beams, a pyro spark fountain on METAL hits
 *   - the crowd: silhouettes in front of the stage that bob on the beat and throw their hands up when it is loud
 *   - the strings: six glowing strings under the amp that ring with every note and can be strummed
 *   - --lvl on the page root (0..1) for the CSS (amp thump, title glow, jewel)
 * Photosensitivity: no full-frame flashes; every pulse eases over 80 ms or more and the beams never strobe.
 * prefers-reduced-motion: the beams hold still, no crowd bounce, no sparks; the strings still show the notes.
 */
import type { Rig } from './rig';

type Mood = { beams: string[]; haze: string; pyro: boolean; hands: number; phones: number };
const MOODS: Record<string, Mood> = {
  idle: { beams: ['255,236,200'], haze: '255,228,190', pyro: false, hands: 0, phones: 0 },
  CLEAN: { beams: ['255,214,150', '255,240,215', '255,190,110'], haze: '255,220,170', pyro: false, hands: 0.15, phones: 0.35 },
  BEGINNER: { beams: ['255,206,120', '255,240,210'], haze: '255,214,160', pyro: false, hands: 0.2, phones: 0.25 },
  DIRTY: { beams: ['255,90,50', '255,170,70', '255,230,190'], haze: '255,140,90', pyro: false, hands: 0.4, phones: 0.05 },
  METAL: { beams: ['255,40,30', '255,250,240', '255,80,40'], haze: '255,70,50', pyro: true, hands: 0.75, phones: 0 },
  SPACEY: { beams: ['90,140,255', '170,110,255', '80,230,220'], haze: '120,130,255', pyro: false, hands: 0.1, phones: 0.6 },
  EXPERIMENTAL: { beams: ['255,70,200', '90,255,170', '255,220,80'], haze: '200,90,230', pyro: false, hands: 0.3, phones: 0.2 },
};

interface Fan { x: number; h: number; w: number; phase: number; react: number; hand: number; horns: boolean; phone: boolean; shade: number; bob: number }
interface Spark { x: number; y: number; vx: number; vy: number; life: number; max: number; hot: boolean }
interface Ring { a: number; v: number; t0: number }

export class Show {
  private lights: HTMLCanvasElement; private crowd: HTMLCanvasElement; private strings: HTMLCanvasElement;
  private lc: CanvasRenderingContext2D; private cc: CanvasRenderingContext2D; private sc: CanvasRenderingContext2D;
  rig: Rig | null = null;
  mood = 'idle';
  private lvl = 0; private kick = 0; private beatPulse = 0;
  private fans: Fan[] = []; private sparks: Spark[] = []; private motes: { x: number; y: number; r: number; v: number; p: number }[] = [];
  private ring: Ring[] = Array.from({ length: 6 }, () => ({ a: 0, v: 0, t0: 0 }));
  private visible = true; private raf = 0; private t0 = performance.now();
  private queue: { at: number; fn: () => void }[] = [];
  private reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  onPluck?: (string: number, vel: number) => void;

  constructor(private root: HTMLElement, stage: HTMLElement) {
    this.lights = stage.querySelector('[data-ra-lights]')!; this.crowd = stage.querySelector('[data-ra-crowd]')!; this.strings = stage.querySelector('[data-ra-strings]')!;
    this.lc = this.lights.getContext('2d')!; this.cc = this.crowd.getContext('2d')!; this.sc = this.strings.getContext('2d')!;
    for (let i = 0; i < 46; i++) {
      this.fans.push({ x: (i + Math.random() * 0.8) / 46, h: 0.62 + Math.random() * 0.4, w: 0.85 + Math.random() * 0.35, phase: Math.random() * 6, react: 0.6 + Math.random() * 0.8, hand: 0, horns: Math.random() < 0.45, phone: Math.random() < 0.35, shade: Math.random(), bob: 0 });
    }
    for (let i = 0; i < 90; i++) this.motes.push({ x: Math.random(), y: Math.random(), r: 0.4 + Math.random() * 1.5, v: 0.00008 + Math.random() * 0.0003, p: Math.random() * 6 });
    new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; }, { rootMargin: '100px' }).observe(stage);
    this.bindStrings();
    const loop = () => { this.frame(); this.raf = requestAnimationFrame(loop); };
    this.raf = requestAnimationFrame(loop);
  }

  attach(rig: Rig | null) {
    this.rig = rig;
    if (!rig) { this.queue = []; return; }
    rig.onNote = (st, when, vel) => this.at(when, () => this.hitString(st, vel));
    rig.onStep = (beat, when, riff) => this.at(when, () => this.step(beat, riff));
  }

  setMood(set: string | null) { this.mood = set && MOODS[set] ? set : 'idle'; }

  /** an audio-clock time -> run on the frame nearest it */
  private at(when: number, fn: () => void) { const r = this.rig; if (!r) return; this.queue.push({ at: performance.now() + Math.max(0, when - r.ctx.currentTime) * 1000, fn }); }

  private hitString(s: number, vel: number) { const g = this.ring[s]; g.a = Math.min(1.4, g.a + vel); g.t0 = performance.now(); }

  private step(beat: number, riff: string) {
    const down = beat % 8 === 0, accent = riff === 'chug' ? [0, 3, 6, 10, 12].includes(beat % 16) : beat % 2 === 0;
    if (accent) this.kick = 1;
    if (down) this.beatPulse = 1;
    if (this.reduced) return;
    this.fans.forEach((f) => { if (accent && Math.random() < f.react * 0.8) f.bob = 1; });
    if (MOODS[this.mood].pyro && (down || (accent && Math.random() < 0.35))) this.burst(down ? 70 : 26);
  }

  /** a pyro fountain from both stage wings */
  burst(n: number) {
    if (this.reduced) return;
    for (let i = 0; i < n; i++) {
      const left = i % 2 === 0;
      this.sparks.push({ x: left ? 0.05 + Math.random() * 0.03 : 0.92 + Math.random() * 0.03, y: 0.96, vx: (left ? 1 : -1) * (0.0006 + Math.random() * 0.0035), vy: -(0.012 + Math.random() * 0.012), life: 0, max: 50 + Math.random() * 50, hot: Math.random() < 0.3 });
    }
    if (this.sparks.length > 900) this.sparks.splice(0, this.sparks.length - 900);
  }

  private fit(c: HTMLCanvasElement) {
    const dpr = Math.min(2, devicePixelRatio || 1), w = Math.round(c.clientWidth * dpr), h = Math.round(c.clientHeight * dpr);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    return [w, h, dpr] as const;
  }

  private frame() {
    const now = performance.now(), t = (now - this.t0) / 1000;
    for (let i = this.queue.length - 1; i >= 0; i--) if (this.queue[i].at <= now) { const q = this.queue[i]; this.queue.splice(i, 1); q.fn(); }
    // the level, eased: fast up, slow down
    let target = 0;
    if (this.rig) { const db = this.rig.level(this.rig.outAn); target = Math.max(0, Math.min(1, (db + 42) / 40)); }
    this.lvl += (target - this.lvl) * (target > this.lvl ? 0.45 : 0.08);
    this.kick *= 0.86; this.beatPulse *= 0.93;
    this.root.style.setProperty('--lvl', this.lvl.toFixed(3));
    this.root.style.setProperty('--kick', this.kick.toFixed(3));
    if (!this.visible) return;
    this.drawLights(t);
    this.drawCrowd(t);
    this.drawStrings(t, now);
  }

  /* ---------------- lights, haze, dust, sparks ---------------- */
  private drawLights(t: number) {
    const [W, H, dpr] = this.fit(this.lights), c = this.lc, m = MOODS[this.mood], on = !!this.rig;
    c.clearRect(0, 0, W, H);
    c.globalCompositeOperation = 'lighter';
    const heads = on ? 7 : 1;
    const inten = on ? 0.22 + this.lvl * 0.55 + this.beatPulse * 0.18 : 0.16;
    for (let i = 0; i < heads; i++) {
      const hx = heads === 1 ? 0.5 : 0.08 + (i / (heads - 1)) * 0.84;
      const sweep = this.reduced || !on ? 0 : Math.sin(t * (0.35 + i * 0.07) + i * 1.7) * (0.35 + this.lvl * 0.25);
      const ang = (heads === 1 ? 0 : (0.5 - hx) * 0.9) + sweep;
      const col = m.beams[i % m.beams.length];
      const x0 = hx * W, y0 = 0, len = H * 1.15;
      const x1 = x0 + Math.sin(ang) * len, y1 = y0 + Math.cos(ang) * len;
      const spread = (heads === 1 ? 0.2 : 0.07 + this.lvl * 0.03) * len;
      const nx = Math.cos(ang) * spread, ny = -Math.sin(ang) * spread;
      const g = c.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, `rgba(${col},${0.55 * inten})`); g.addColorStop(0.55, `rgba(${col},${0.16 * inten})`); g.addColorStop(1, `rgba(${col},0)`);
      c.fillStyle = g;
      c.beginPath(); c.moveTo(x0 - 3 * dpr, y0); c.lineTo(x1 - nx, y1 - ny); c.lineTo(x1 + nx, y1 + ny); c.lineTo(x0 + 3 * dpr, y0); c.closePath(); c.fill();
      // the lamp head
      const hg = c.createRadialGradient(x0, 4 * dpr, 0, x0, 4 * dpr, 26 * dpr);
      hg.addColorStop(0, `rgba(${col},${Math.min(1, inten * 1.6)})`); hg.addColorStop(1, `rgba(${col},0)`);
      c.fillStyle = hg; c.fillRect(x0 - 26 * dpr, 0, 52 * dpr, 30 * dpr);
    }
    // haze: soft drifting light where the stage is
    const hz = m.haze;
    for (let k = 0; k < 4; k++) {
      const hx = (0.5 + Math.sin(t * 0.05 + k * 2) * 0.35) * W, hy = (0.45 + Math.cos(t * 0.04 + k) * 0.2) * H, r = (0.35 + k * 0.08) * W;
      const g = c.createRadialGradient(hx, hy, 0, hx, hy, r);
      g.addColorStop(0, `rgba(${hz},${(on ? 0.05 + this.lvl * 0.05 : 0.02)})`); g.addColorStop(1, `rgba(${hz},0)`);
      c.fillStyle = g; c.fillRect(0, 0, W, H);
    }
    // dust
    if (!this.reduced) {
      c.fillStyle = '#f3e2c0';
      for (const d of this.motes) {
        d.y -= d.v; d.p += 0.02; if (d.y < 0) { d.y = 1; d.x = Math.random(); }
        c.globalAlpha = (0.15 + 0.25 * Math.sin(d.p)) * (on ? 0.6 + this.lvl : 0.4);
        c.beginPath(); c.arc(d.x * W, d.y * H, d.r * dpr, 0, Math.PI * 2); c.fill();
      }
      c.globalAlpha = 1;
    }
    // sparks
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.x += s.vx; s.y += s.vy; s.vy += 0.00042; s.life++;
      if (s.life > s.max || s.y > 1.02) { this.sparks.splice(i, 1); continue; }
      const k = 1 - s.life / s.max, x = s.x * W, y = s.y * H;
      c.strokeStyle = s.hot ? `rgba(255,255,230,${k})` : `rgba(255,${120 + 100 * k | 0},40,${k})`;
      c.lineWidth = (s.hot ? 2.2 : 1.4) * dpr;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x - s.vx * W * 2.5, y - s.vy * H * 2.5); c.stroke();
    }
    c.globalCompositeOperation = 'source-over';
  }

  /* ---------------- the crowd ---------------- */
  private drawCrowd(t: number) {
    const [W, H, dpr] = this.fit(this.crowd), c = this.cc, m = MOODS[this.mood], on = !!this.rig;
    c.clearRect(0, 0, W, H);
    const rim = m.beams[0];
    const loud = this.lvl > 0.55;
    for (const f of this.fans) {
      f.bob *= 0.86;
      const wantHand = on && (Math.random() < 0.02) ? (loud && f.shade < m.hands ? 1 : 0) : f.hand > 0.5 ? 1 : 0;
      f.hand += ((on && f.shade < m.hands && loud ? 1 : wantHand) - f.hand) * 0.08;
      const sway = this.reduced ? 0 : Math.sin(t * 1.3 + f.phase) * 2 * dpr;
      const x = f.x * W + sway, base = H, hh = H * 0.5 * f.h, y = base - hh - f.bob * 14 * dpr;
      const hr = 15 * dpr * f.w, sw = 40 * dpr * f.w;
      c.fillStyle = `rgb(${6 + f.shade * 6 | 0},${5 + f.shade * 4 | 0},${4 + f.shade * 3 | 0})`;
      // shoulders + head
      c.beginPath(); c.moveTo(x - sw, base); c.quadraticCurveTo(x - sw, y + hr * 1.6, x - hr * 0.8, y + hr * 1.3); c.lineTo(x + hr * 0.8, y + hr * 1.3); c.quadraticCurveTo(x + sw, y + hr * 1.6, x + sw, base); c.fill();
      c.beginPath(); c.ellipse(x, y, hr * 0.85, hr, 0, 0, Math.PI * 2); c.fill();
      // the stage's rim light on the head
      if (on) { c.strokeStyle = `rgba(${rim},${0.18 + this.lvl * 0.35})`; c.lineWidth = 1.6 * dpr; c.beginPath(); c.ellipse(x, y, hr * 0.85, hr, 0, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); }
      // an arm up: devil horns for the loud sets, a phone light for the soft ones
      if (f.hand > 0.05) {
        const side = f.phase > 3 ? 1 : -1, ax = x + side * sw * 0.55, ay = y + hr * 1.4, top = y - hr * 2.6 * f.hand - f.bob * 10 * dpr;
        c.strokeStyle = c.fillStyle; c.lineWidth = 9 * dpr * f.w; c.lineCap = 'round';
        c.beginPath(); c.moveTo(ax, ay); c.lineTo(ax + side * 6 * dpr, top); c.stroke();
        if (f.horns) { c.lineWidth = 3.4 * dpr; c.beginPath(); c.moveTo(ax + side * 6 * dpr - 4 * dpr, top); c.lineTo(ax + side * 6 * dpr - 6 * dpr, top - 12 * dpr); c.moveTo(ax + side * 6 * dpr + 4 * dpr, top); c.lineTo(ax + side * 6 * dpr + 6 * dpr, top - 12 * dpr); c.stroke(); }
      }
      if (on && f.phone && f.shade < m.phones) {
        const px = x + (f.phase > 3 ? 1 : -1) * sw * 0.4, py = y - hr * 2.2 + Math.sin(t * 1.3 + f.phase) * 3 * dpr;
        const g = c.createRadialGradient(px, py, 0, px, py, 22 * dpr); g.addColorStop(0, 'rgba(255,250,235,.85)'); g.addColorStop(0.2, 'rgba(255,240,210,.35)'); g.addColorStop(1, 'rgba(255,240,210,0)');
        c.fillStyle = g; c.fillRect(px - 22 * dpr, py - 22 * dpr, 44 * dpr, 44 * dpr);
      }
    }
  }

  /* ---------------- the strings ---------------- */
  private drawStrings(t: number, now: number) {
    const [W, H, dpr] = this.fit(this.strings), c = this.sc, m = MOODS[this.mood];
    c.clearRect(0, 0, W, H);
    const col = m.beams[0];
    for (let s = 0; s < 6; s++) {
      const g = this.ring[s], age = (now - g.t0) / 1000;
      g.a *= 0.965;
      const y = H * (0.14 + (5 - s) * 0.144), thick = (2.6 - s * 0.3) * dpr;
      const amp = this.reduced ? 0 : g.a * (7 + (5 - s)) * dpr;
      c.lineWidth = thick;
      c.strokeStyle = g.a > 0.05 ? `rgba(${col},${0.45 + Math.min(0.55, g.a)})` : 'rgba(205,196,182,.38)';
      c.shadowColor = `rgba(${col},${Math.min(1, g.a)})`; c.shadowBlur = 14 * dpr * Math.min(1, g.a);
      c.beginPath();
      for (let x = 0; x <= W; x += 6 * dpr) {
        const u = x / W, env = Math.sin(Math.PI * u);
        const yy = y + env * amp * Math.sin(age * (60 + s * 14) + u * (2 + s)) * Math.sin(Math.PI * u * (1 + (s % 2)));
        if (x === 0) c.moveTo(x, yy); else c.lineTo(x, yy);
      }
      c.stroke();
    }
    c.shadowBlur = 0;
    // frets
    c.fillStyle = 'rgba(220,210,190,.12)';
    for (let f = 1; f < 13; f++) { const x = W * (1 - Math.pow(0.94, f * 1.6)); c.fillRect(x, H * 0.08, 1.5 * dpr, H * 0.84); }
  }

  private bindStrings() {
    const el = this.strings;
    let last: number | null = null, down = false;
    const stringAt = (e: PointerEvent) => { const r = el.getBoundingClientRect(), u = (e.clientY - r.top) / r.height; return Math.max(0, Math.min(5, Math.round(5 - (u - 0.14) / 0.144))); };
    el.addEventListener('pointerdown', (e) => { down = true; el.setPointerCapture(e.pointerId); last = stringAt(e); this.onPluck?.(last, 0.9); });
    el.addEventListener('pointermove', (e) => {
      const s = stringAt(e);
      // a sweep across: every string crossed rings (hovering strums too, gently)
      if (last !== null && s !== last) { const dir = s > last ? 1 : -1; for (let k = last + dir; k !== s + dir; k += dir) this.onPluck?.(k, down ? 0.85 : 0.45); }
      last = s;
    });
    const up = () => { down = false; };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('pointerleave', () => { last = null; });
  }

  dispose() { cancelAnimationFrame(this.raf); }
}
