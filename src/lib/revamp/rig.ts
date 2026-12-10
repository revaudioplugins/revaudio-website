/**
 * /revamp's browser rig: a Web Audio SKETCH of RevAmp's controls (never its engine; the page says so, sketchNote).
 * A plucked-string guitar (Karplus-Strong, rendered once per note) -> the board, in the visitor's order -> the amp
 * (drive shaper, tone stack, tremolo, spring send) -> RevAmp's own synthetic cab IR (public/revamp/cab.wav, never the
 * licensed bank) -> master -> a safety limiter. Parameters use the plugin's ids and units (src/data/revamp.ts).
 */

type Params = Record<string, number>;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const dbToGain = (db: number) => Math.pow(10, db / 20);

function curve(fn: (x: number) => number, n = 2048) {
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) c[i] = fn((i / (n - 1)) * 2 - 1);
  return c;
}

function noiseIR(ctx: BaseAudioContext, seconds: number, decay: number, opts: { spring?: boolean; predelay?: number; bright?: number } = {}) {
  const sr = ctx.sampleRate, len = Math.max(1, Math.floor(sr * seconds));
  const buf = ctx.createBuffer(2, len, sr);
  const pre = Math.floor((opts.predelay ?? 0) * sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0;
    const k = opts.bright ?? 0.5;
    for (let i = pre; i < len; i++) {
      const t = (i - pre) / sr;
      let n = Math.random() * 2 - 1;
      lp += (n - lp) * k; n = lp;
      // the spring's flutter: a fast comb-ish wobble in the envelope
      const flutter = opts.spring ? 0.6 + 0.4 * Math.sin(2 * Math.PI * 23 * t) * Math.sin(2 * Math.PI * 3.1 * t) : 1;
      d[i] = n * Math.pow(1 - (i - pre) / (len - pre), decay) * flutter;
    }
  }
  return buf;
}

/** one effect slot: input -> (dry | fx) -> output, crossfaded by the stomp */
class Slot {
  input: GainNode; output: GainNode; dry: GainNode; wet: GainNode;
  constructor(ctx: AudioContext) {
    this.input = ctx.createGain(); this.output = ctx.createGain();
    this.dry = ctx.createGain(); this.wet = ctx.createGain(); this.wet.gain.value = 0;
    this.input.connect(this.dry).connect(this.output);
    this.wet.connect(this.output);
  }
  setOn(ctx: AudioContext, on: boolean) {
    const t = ctx.currentTime;
    this.dry.gain.setTargetAtTime(on ? 0 : 1, t, 0.015);
    this.wet.gain.setTargetAtTime(on ? 1 : 0, t, 0.015);
  }
}

interface Pedal { slot: Slot; set(p: Params): void; tick?(): void }

function lfo(ctx: AudioContext, type: OscillatorType = 'sine') {
  const o = ctx.createOscillator(); o.type = type; const g = ctx.createGain(); o.connect(g); o.start(); return { o, g };
}

/** the pedals, by Presets.h id. Each reads its own ids from the shared param map. */
function makePedal(ctx: AudioContext, id: number, rig: Rig): Pedal {
  const s = new Slot(ctx);
  const t = () => ctx.currentTime;
  const ramp = (a: AudioParam, v: number) => a.setTargetAtTime(v, t(), 0.03);
  switch (id) {
    case 0: { // GREENLINE overdrive
      const pre = ctx.createGain(), hp = ctx.createBiquadFilter(), sh = ctx.createWaveShaper(), mid = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter(), lvl = ctx.createGain();
      hp.type = 'highpass'; hp.frequency.value = 220; mid.type = 'peaking'; mid.frequency.value = 720; mid.Q.value = 0.8; mid.gain.value = 6; lp.type = 'lowpass';
      sh.curve = curve((x) => Math.tanh(x * 1.6) / Math.tanh(1.6)); sh.oversample = '4x';
      s.input.connect(hp).connect(pre).connect(sh).connect(mid).connect(lp).connect(lvl).connect(s.wet);
      return { slot: s, set: (p) => { ramp(pre.gain, dbToGain(p.od_drive * 3.2)); ramp(lp.frequency, 1200 + p.od_tone * 520); ramp(lvl.gain, dbToGain((p.od_level - 5) * 2 - p.od_drive * 1.9)); } };
    }
    case 1: { // BLUESHIFT chorus
      const d = ctx.createDelay(0.05), mix = ctx.createGain(), dry = ctx.createGain(); const l = lfo(ctx);
      d.delayTime.value = 0.014; l.g.connect(d.delayTime);
      s.input.connect(dry).connect(s.wet); s.input.connect(d).connect(mix).connect(s.wet);
      return { slot: s, set: (p) => { ramp(l.o.frequency, 0.15 + p.ch_rate * 0.45); ramp(l.g.gain, 0.0006 + p.ch_depth * 0.0006); ramp(mix.gain, p.ch_mix / 10); ramp(dry.gain, 1 - p.ch_mix / 20); } };
    }
    case 2: { // TAILLIGHT analog delay
      const d = ctx.createDelay(1.2), fb = ctx.createGain(), tone = ctx.createBiquadFilter(), mix = ctx.createGain(), dry = ctx.createGain();
      tone.type = 'lowpass';
      s.input.connect(dry).connect(s.wet);
      s.input.connect(d); d.connect(tone).connect(fb).connect(d); tone.connect(mix).connect(s.wet);
      return { slot: s, set: (p) => {
        const bpmT = 60 / rig.bpm * 0.75;
        ramp(d.delayTime, p.dl_sync ? bpmT : 0.06 + p.dl_time * 0.09);
        ramp(fb.gain, Math.min(0.88, p.dl_fb * 0.095)); ramp(tone.frequency, 900 + p.dl_tone * 520);
        ramp(mix.gain, p.dl_mix / 7); ramp(dry.gain, 1 - p.dl_mix / 25);
      } };
    }
    case 3: { // CAMSHAFT phaser
      const aps = [0, 1, 2, 3].map(() => { const f = ctx.createBiquadFilter(); f.type = 'allpass'; f.frequency.value = 700; f.Q.value = 0.6; return f; });
      const fb = ctx.createGain(), wet = ctx.createGain(), dry = ctx.createGain(); const l = lfo(ctx);
      let n: AudioNode = s.input; aps.forEach((a) => { n.connect(a); n = a; l.g.connect(a.frequency); });
      n.connect(fb).connect(aps[0]); n.connect(wet).connect(s.wet); s.input.connect(dry).connect(s.wet);
      return { slot: s, set: (p) => { ramp(l.o.frequency, 0.08 + p.ph_rate * 0.32); ramp(l.g.gain, 120 + p.ph_depth * 52); ramp(fb.gain, p.ph_reso * 0.07); wet.gain.value = 0.6; dry.gain.value = 0.6; } };
    }
    case 4: { // REDLINE distortion
      const hp = ctx.createBiquadFilter(), pre = ctx.createGain(), sh = ctx.createWaveShaper(), sh2 = ctx.createWaveShaper(), scoop = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter(), lvl = ctx.createGain();
      hp.type = 'highpass'; hp.frequency.value = 160; sh.curve = curve((x) => Math.tanh(x * 4)); sh2.curve = curve((x) => clamp(x * 1.4, -0.9, 0.9)); sh.oversample = '4x';
      scoop.type = 'peaking'; scoop.frequency.value = 650; scoop.Q.value = 0.7; lp.type = 'lowpass'; lp.frequency.value = 5200;
      s.input.connect(hp).connect(pre).connect(sh).connect(sh2).connect(scoop).connect(lp).connect(lvl).connect(s.wet);
      return { slot: s, set: (p) => { ramp(pre.gain, dbToGain(8 + p.mt_gain * 3.4)); ramp(scoop.gain, -p.mt_scoop * 1.6); ramp(lvl.gain, dbToGain((p.mt_level - 5) * 2 - 12)); } };
    }
    case 5: { // NITRO boost
      const g = ctx.createGain(), br = ctx.createBiquadFilter(); br.type = 'highshelf'; br.frequency.value = 1800;
      s.input.connect(br).connect(g).connect(s.wet);
      return { slot: s, set: (p) => { ramp(g.gain, dbToGain(p.bo_boost * 1.5)); ramp(br.gain, p.bo_bright * 0.9); } };
    }
    case 6: { // TUNNEL reverb
      const conv = ctx.createConvolver(), tone = ctx.createBiquadFilter(), mix = ctx.createGain(), dry = ctx.createGain();
      tone.type = 'lowpass'; s.input.connect(dry).connect(s.wet); s.input.connect(conv).connect(tone).connect(mix).connect(s.wet);
      let key = '';
      return { slot: s, set: (p) => {
        const mode = p.rv_mode | 0, k = mode + ':' + Math.round(p.rv_decay);
        if (k !== key) {
          key = k;
          const secs = [1.2, 2.6, 0.7, 3.4][mode] * (0.5 + p.rv_decay / 6);
          conv.buffer = noiseIR(ctx, secs, mode === 2 ? 2.5 : 1.6, { predelay: [0.008, 0.025, 0.004, 0.03][mode], bright: mode === 3 ? 0.9 : 0.45 });
        }
        ramp(tone.frequency, 1800 + p.rv_tone * 900); ramp(mix.gain, p.rv_mix / 6); ramp(dry.gain, 1 - p.rv_mix / 22);
      } };
    }
    case 7: { // CRUISE compressor
      const c = ctx.createDynamicsCompressor(), g = ctx.createGain(); c.ratio.value = 8; c.attack.value = 0.004; c.release.value = 0.25;
      s.input.connect(c).connect(g).connect(s.wet);
      return { slot: s, set: (p) => { ramp(c.threshold, -10 - p.cp_sustain * 4); ramp(g.gain, dbToGain(p.cp_sustain * 1.6 + (p.cp_level - 5) * 1.5)); } };
    }
    case 8: { // BACKFIRE fuzz
      const pre = ctx.createGain(), bias = ctx.createConstantSource(), sh = ctx.createWaveShaper(), lp = ctx.createBiquadFilter(), hp = ctx.createBiquadFilter(), lvl = ctx.createGain();
      sh.curve = curve((x) => x > 0 ? Math.tanh(x * 6) : Math.max(-0.55, Math.tanh(x * 9))); sh.oversample = '4x';
      lp.type = 'lowpass'; lp.frequency.value = 3400; hp.type = 'highpass'; hp.frequency.value = 40; bias.start(); bias.connect(sh);
      s.input.connect(pre).connect(sh).connect(hp).connect(lp).connect(lvl).connect(s.wet);
      return { slot: s, set: (p) => { ramp(pre.gain, dbToGain(6 + p.fz_fuzz * 3.2)); ramp(bias.offset, (p.fz_bias - 5) * 0.05); ramp(lvl.gain, dbToGain((p.fz_level - 5) * 2 - 9)); } };
    }
    case 9: { // GEARBOX octaver: up = the analog rectifier trick; down = a dark sub layer (a sketch)
      const up = ctx.createWaveShaper(), upF = ctx.createBiquadFilter(), upG = ctx.createGain(), dn = ctx.createBiquadFilter(), dnSh = ctx.createWaveShaper(), dnG = ctx.createGain(), dry = ctx.createGain();
      up.curve = curve((x) => Math.abs(x) * 1.6 - 0.4); upF.type = 'highpass'; upF.frequency.value = 180;
      dn.type = 'lowpass'; dn.frequency.value = 180; dnSh.curve = curve((x) => Math.tanh(x * 3));
      s.input.connect(dry).connect(s.wet); s.input.connect(up).connect(upF).connect(upG).connect(s.wet); s.input.connect(dn).connect(dnSh).connect(dnG).connect(s.wet);
      return { slot: s, set: (p) => { ramp(upG.gain, p.oc_up / 10); ramp(dnG.gain, p.oc_down / 6); ramp(dry.gain, p.oc_dry / 10); } };
    }
    case 10: { // THROTTLE auto filter: follows the playing (an envelope read each frame)
      const f = ctx.createBiquadFilter(), an = ctx.createAnalyser(), g = ctx.createGain(); an.fftSize = 512;
      s.input.connect(an); s.input.connect(f).connect(g).connect(s.wet);
      const buf = new Float32Array(an.fftSize); let env = 0, P: Params = {};
      return { slot: s, set: (p) => { P = p; f.type = (['lowpass', 'bandpass', 'highpass'] as BiquadFilterType[])[p.af_mode | 0]; ramp(f.Q, 1 + p.af_reso * 1.1); g.gain.value = (p.af_mode | 0) === 1 ? 2.2 : 1; },
        tick: () => {
          an.getFloatTimeDomainData(buf); let pk = 0; for (const v of buf) pk = Math.max(pk, Math.abs(v));
          env = Math.max(pk, env * 0.9);
          const e = clamp(env * (0.5 + (P.af_sens ?? 5) * 0.5), 0, 1), lo = 280, hi = 600 + (P.af_range ?? 6) * 280;
          const fr = P.af_down ? hi - (hi - lo) * e : lo + (hi - lo) * e;
          f.frequency.setTargetAtTime(fr, ctx.currentTime, 0.02);
        } };
    }
    case 11: { // MIRAGE: HAZE pitch wobble, SWIRL ring mod, MELT swell
      const d = ctx.createDelay(0.1), l = lfo(ctx), ring = ctx.createGain(), car = ctx.createOscillator(), wet = ctx.createGain(), dry = ctx.createGain(), swell = ctx.createConvolver();
      d.delayTime.value = 0.02; l.g.connect(d.delayTime); car.start(); ring.gain.value = 0; car.connect(ring.gain);
      swell.buffer = noiseIR(ctx, 2.2, 0.6, { bright: 0.3 });
      s.input.connect(dry).connect(s.wet);
      const hazeIn = ctx.createGain(), ringIn = ctx.createGain(), meltIn = ctx.createGain();
      s.input.connect(hazeIn).connect(d).connect(wet); s.input.connect(ringIn).connect(ring).connect(wet); s.input.connect(meltIn).connect(swell).connect(wet);
      wet.connect(s.wet);
      return { slot: s, set: (p) => {
        const m = p.ps_mode | 0;
        hazeIn.gain.value = m === 0 ? 1 : 0; ringIn.gain.value = m === 1 ? 1 : 0; meltIn.gain.value = m === 2 ? 0.5 : 0;
        ramp(l.o.frequency, 0.1 + p.ps_drift * 0.25); ramp(l.g.gain, 0.0008 + p.ps_trip * 0.0009); ramp(car.frequency, 80 + p.ps_trip * 90);
        ramp(wet.gain, p.ps_mix / 8); ramp(dry.gain, 1 - p.ps_mix / 14);
      } };
    }
    case 12: { // WIPERS tremolo
      const g = ctx.createGain(), l = lfo(ctx), off = ctx.createConstantSource(); off.start();
      g.gain.value = 0; off.connect(g.gain); l.g.connect(g.gain); s.input.connect(g).connect(s.wet);
      return { slot: s, set: (p) => {
        l.o.type = (['sine', 'triangle', 'square'] as OscillatorType[])[p.tr_mode | 0];
        const depth = p.tr_depth / 10 * 0.5; ramp(off.offset, 1 - depth); ramp(l.g.gain, depth);
        ramp(l.o.frequency, p.tr_sync ? rig.bpm / 60 * 2 : 1 + p.tr_rate * 0.9);
      } };
    }
    case 13: { // HEAT HAZE uni-vibe
      const aps = [0, 1, 2, 3].map(() => { const f = ctx.createBiquadFilter(); f.type = 'allpass'; f.Q.value = 0.4; f.frequency.value = 500; return f; });
      const d = ctx.createDelay(0.05), l = lfo(ctx), dg = ctx.createGain(), wet = ctx.createGain(), dry = ctx.createGain();
      d.delayTime.value = 0.004; l.o.connect(dg); dg.connect(d.delayTime);
      let n: AudioNode = s.input; aps.forEach((a) => { n.connect(a); n = a; l.g.connect(a.frequency); }); n.connect(d).connect(wet).connect(s.wet);
      s.input.connect(dry).connect(s.wet);
      return { slot: s, set: (p) => { ramp(l.o.frequency, 0.6 + p.vb_speed * 0.7); ramp(l.g.gain, 80 + p.vb_intensity * 70); ramp(dg.gain, 0.0004 + p.vb_intensity * 0.0003); const vib = (p.vb_mode | 0) === 1; dry.gain.value = vib ? 0 : 0.7; wet.gain.value = vib ? 1 : 0.7; } };
    }
    case 14: { // RIMS rotary
      const pan = ctx.createStereoPanner(), am = ctx.createGain(), l = lfo(ctx), amL = ctx.createGain(), off = ctx.createConstantSource(), d = ctx.createDelay(0.02), dl = ctx.createGain(), wet = ctx.createGain(), dry = ctx.createGain();
      off.start(); am.gain.value = 0; off.connect(am.gain); l.o.connect(amL).connect(am.gain); l.g.connect(pan.pan); d.delayTime.value = 0.003; l.o.connect(dl).connect(d.delayTime);
      s.input.connect(d).connect(am).connect(pan).connect(wet).connect(s.wet); s.input.connect(dry).connect(s.wet);
      let goal = 0.8;
      return { slot: s, set: (p) => {
        const m = p.ro_mode | 0; goal = [0.8, 6.4, 0.05][m];
        l.o.frequency.setTargetAtTime(goal, t(), 0.3 + p.ro_ramp * 0.25);
        const dep = p.ro_depth / 10; ramp(l.g.gain, 0.8 * dep); ramp(amL.gain, 0.25 * dep); ramp(off.offset, 1 - 0.25 * dep); ramp(dl.gain, 0.0012 * dep);
        ramp(wet.gain, p.ro_mix / 10); ramp(dry.gain, 1 - p.ro_mix / 10);
      } };
    }
    case 15: default: { // DYNO 7-band EQ
      const fs = [100, 200, 400, 800, 1600, 3200, 6400].map((f) => { const b = ctx.createBiquadFilter(); b.type = 'peaking'; b.frequency.value = f; return b; });
      const lvl = ctx.createGain(); let n: AudioNode = s.input; fs.forEach((b) => { n.connect(b); n = b; }); n.connect(lvl).connect(s.wet);
      return { slot: s, set: (p) => { fs.forEach((b, i) => { ramp(b.gain, p['dy_b' + (i + 1)] ?? 0); b.Q.value = 0.6 + (10 - (p.dy_width ?? 5)) * 0.15; }); ramp(lvl.gain, dbToGain((p.dy_level - 5) * 2)); } };
    }
  }
}

/* ------------------------------------------------------------------ the guitar */
const STR = [40, 45, 50, 55, 59, 64]; // E2 A2 D3 G3 B3 E4 (midi)
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

class Guitar {
  cache = new Map<string, AudioBuffer>();
  onNote?: (string: number, when: number, vel: number) => void;
  constructor(private ctx: AudioContext, private out: AudioNode) {}
  note(midi: number, mute: boolean): AudioBuffer {
    const k = midi + (mute ? 'm' : '');
    let b = this.cache.get(k);
    if (b) return b;
    const sr = this.ctx.sampleRate, f = mtof(midi), N = Math.max(2, Math.round(sr / f));
    const secs = mute ? 0.32 : 2.6, len = Math.floor(sr * secs);
    b = this.ctx.createBuffer(1, len, sr);
    const d = b.getChannelData(0), ring = new Float32Array(N);
    // pick position comb + a soft noise burst
    for (let i = 0; i < N; i++) ring[i] = (Math.random() * 2 - 1) * (0.6 + 0.4 * Math.sin(Math.PI * i / N));
    const damp = mute ? 0.86 : 0.996 - (midi - 40) * 0.0004;
    let idx = 0, prev = 0;
    for (let i = 0; i < len; i++) {
      const cur = ring[idx], next = ring[(idx + 1) % N];
      const v = damp * 0.5 * (cur + next);
      ring[idx] = v; idx = (idx + 1) % N;
      // body: a gentle one-pole lowpass, the attack stays a touch brighter
      prev += (cur - prev) * (mute ? 0.35 : 0.6);
      d[i] = prev * (i < 40 ? i / 40 : 1);
    }
    this.cache.set(k, b);
    return b;
  }
  play(midi: number, when: number, vel = 0.8, mute = false, string = -1) {
    if (string < 0) { string = 0; for (let i = 0; i < 6; i++) if (midi >= STR[i]) string = i; }
    this.onNote?.(string, when, vel);
    const src = this.ctx.createBufferSource(), g = this.ctx.createGain();
    src.buffer = this.note(midi, mute); g.gain.value = vel * 0.55;
    src.connect(g).connect(this.out); src.start(when);
    return src;
  }
  strum(shape: (number | null)[], when: number, down = true, vel = 0.8, mute = false) {
    const notes = shape.map((fret, s) => (fret === null ? null : [STR[s] + fret, s])).filter((n): n is number[] => n !== null);
    (down ? notes : notes.reverse()).forEach(([n, s], i) => this.play(n, when + i * (mute ? 0.006 : 0.014), vel * (0.85 + Math.random() * 0.2), mute, s));
  }
}

type Step = (g: Guitar, t: number, beat: number) => void;
// four riffs, each one bar of 8 eighths at the rig's tempo, looped
const E = [0, 2, 2, 1, 0, 0], C = [null, 3, 2, 0, 1, 0], G = [3, 2, 0, 0, 0, 3], D = [null, null, 0, 2, 3, 2], Am = [null, 0, 2, 2, 1, 0];
const RIFFS: Record<string, { bpm: number; bars: number; step: Step }> = {
  chords: { bpm: 96, bars: 4, step: (g, t, b) => {
    const ch = [E, C, G, D][Math.floor(b / 8) % 4], pos = b % 8;
    if ([0, 3, 6].includes(pos)) g.strum(ch, t, true, pos === 0 ? 0.9 : 0.7);
    if ([2, 5, 7].includes(pos)) g.strum(ch, t, false, 0.5);
  } },
  blues: { bpm: 104, bars: 2, step: (g, t, b) => {
    const lick = [[40, 0.9], [47, 0.7], [40, 0.8], [49, 0.7], [40, 0.9], [47, 0.7], [52, 0.8], [50, 0.7], [57, 0.9], [55, 0.8], [52, 0.8], [55, 0.7], [57, 0.9], [59, 0.8], [57, 0.7], [52, 0.8]][b % 16];
    g.play(lick[0], t, lick[1]); if (b % 4 === 0) g.play(lick[0] + 7, t + 0.01, 0.5);
  } },
  chug: { bpm: 132, bars: 2, step: (g, t, b) => {
    const pos = b % 16, accent = [0, 3, 6, 10, 12].includes(pos);
    if (accent) g.strum([0, 2, 2, null, null, null], t, true, 0.95); else g.strum([0, 2, null, null, null, null], t, true, 0.7, true);
  } },
  arps: { bpm: 84, bars: 4, step: (g, t, b) => {
    const ch = [Am, C, G, E][Math.floor(b / 8) % 4];
    const order = [1, 2, 3, 4, 5, 4, 3, 2], s = order[b % 8];
    const fret = ch[s] ?? ch.find((x) => x !== null)!;
    g.play(STR[s] + fret, t, 0.75, false, s);
  } },
};

const PLUCK_FRETS: Record<string, (number | null)[]> = { chords: E, blues: [0, 0, 2, 2, 2, 0], chug: [0, 2, 2, 0, 0, 0], arps: [0, 0, 2, 2, 1, 0] };

/* ------------------------------------------------------------------ the rig */
export class Rig {
  ctx: AudioContext;
  bpm = 96;
  params: Params;
  board: number[] = [];
  on = new Set<number>();
  pedals = new Map<number, Pedal>();
  guitarIn: GainNode; boardIn: GainNode; boardOut: GainNode;
  inAn: AnalyserNode; outAn: AnalyserNode;
  private amp: { pre: GainNode; sh: WaveShaperNode; bass: BiquadFilterNode; mid: BiquadFilterNode; treb: BiquadFilterNode; vol: GainNode; tremG: GainNode; trem: ReturnType<typeof lfo>; tremOff: ConstantSourceNode; spring: GainNode; cab: ConvolverNode; cabTone: BiquadFilterNode; cabLow: BiquadFilterNode; master: GainNode; hiss: GainNode; out: GainNode };
  private guitar: Guitar;
  private riff: string | null = null;
  private nextT = 0; private beat = 0; private timer = 0; private raf = 0;
  onBeat?: (riff: string | null) => void;
  /** the show (show.ts): every note as it sounds, every eighth as it lands (audio-clock times) */
  onNote?: (string: number, when: number, vel: number) => void;
  onStep?: (beat: number, when: number, riff: string) => void;

  constructor(params: Params) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = this.ctx = new AC({ latencyHint: 'interactive' });
    this.params = { ...params };
    this.guitarIn = ctx.createGain(); this.boardIn = ctx.createGain(); this.boardOut = ctx.createGain();
    this.inAn = ctx.createAnalyser(); this.outAn = ctx.createAnalyser(); this.inAn.fftSize = this.outAn.fftSize = 1024;
    this.guitarIn.connect(this.inAn); this.guitarIn.connect(this.boardIn);

    const pre = ctx.createGain(), sh = ctx.createWaveShaper(), bass = ctx.createBiquadFilter(), mid = ctx.createBiquadFilter(), treb = ctx.createBiquadFilter(), vol = ctx.createGain();
    sh.curve = curve((x) => (x >= 0 ? Math.tanh(x * 1.3) : Math.tanh(x * 1.1) * 0.96)); sh.oversample = '4x';
    bass.type = 'lowshelf'; bass.frequency.value = 120; mid.type = 'peaking'; mid.frequency.value = 520; mid.Q.value = 0.7; treb.type = 'highshelf'; treb.frequency.value = 2600;
    const tremG = ctx.createGain(), trem = lfo(ctx, 'sine'), tremOff = ctx.createConstantSource(); tremOff.start(); tremG.gain.value = 0; tremOff.connect(tremG.gain); trem.g.connect(tremG.gain);
    const spring = ctx.createGain(), springConv = ctx.createConvolver(); springConv.buffer = noiseIR(ctx, 2.2, 2.2, { spring: true, predelay: 0.012, bright: 0.35 });
    const cab = ctx.createConvolver(), cabTone = ctx.createBiquadFilter(), cabLow = ctx.createBiquadFilter(), master = ctx.createGain(), lim = ctx.createDynamicsCompressor(), out = ctx.createGain();
    cabTone.type = 'lowpass'; cabLow.type = 'peaking'; cabLow.frequency.value = 110; cabLow.Q.value = 0.9;
    lim.threshold.value = -6; lim.ratio.value = 14; lim.attack.value = 0.002; lim.release.value = 0.12;
    // the amp's floor: a little hiss the GATE squelches between notes
    const hissSrc = ctx.createBufferSource(); hissSrc.buffer = noiseIR(ctx, 2, 0, { bright: 0.9 }); hissSrc.loop = true; const hiss = ctx.createGain(); hiss.gain.value = 0; hissSrc.connect(hiss).connect(pre); hissSrc.start();

    this.boardOut.connect(pre).connect(sh).connect(bass).connect(mid).connect(treb).connect(vol).connect(tremG);
    tremG.connect(cab); tremG.connect(spring).connect(springConv).connect(cab);
    cab.connect(cabTone).connect(cabLow).connect(master).connect(lim).connect(out).connect(this.outAn);
    out.connect(ctx.destination);
    this.amp = { pre, sh, bass, mid, treb, vol, tremG, trem, tremOff, spring, cab, cabTone, cabLow, master, hiss, out };
    fetch('/revamp/cab.wav').then((r) => r.arrayBuffer()).then((a) => ctx.decodeAudioData(a)).then((b) => { cab.buffer = b; })
      .catch(() => { cab.buffer = noiseIR(ctx, 0.02, 6, { bright: 0.25 }); });

    this.guitar = new Guitar(ctx, this.guitarIn);
    this.guitar.onNote = (st, when, vel) => this.onNote?.(st, when, vel);
    for (let id = 0; id < 16; id++) this.pedals.set(id, makePedal(ctx, id, this));
    this.applyAmp(); this.pedals.forEach((p) => p.set(this.params));
    this.setBoard([]);
    const loop = () => { this.pedals.get(10)!.tick?.(); this.gateTick(); this.raf = requestAnimationFrame(loop); };
    this.raf = requestAnimationFrame(loop);
  }

  resume() { return this.ctx.state === 'suspended' ? this.ctx.resume() : Promise.resolve(); }

  set(id: string, v: number) {
    this.params[id] = v;
    if (/^[a-z]{2}_/.test(id)) {
      const pid = PREFIX_TO_ID[id.slice(0, 2)];
      if (id.endsWith('_on')) { this.setOn(pid, !!v); return; }
      this.pedals.get(pid)?.set(this.params);
    } else this.applyAmp();
  }
  setAll(p: Params) { this.params = { ...p }; this.applyAmp(); this.pedals.forEach((x) => x.set(this.params)); }

  setOn(id: number, on: boolean) { if (on) this.on.add(id); else this.on.delete(id); this.pedals.get(id)?.slot.setOn(this.ctx, on); }

  setBoard(order: number[]) {
    this.board = [...order];
    this.boardIn.disconnect(); this.pedals.forEach((p) => p.slot.output.disconnect());
    let n: AudioNode = this.boardIn;
    for (const id of order) { const p = this.pedals.get(id)!; n.connect(p.slot.input); n = p.slot.output; }
    n.connect(this.boardOut);
    this.pedals.forEach((p, id) => p.slot.setOn(this.ctx, order.includes(id) && this.on.has(id)));
  }

  private applyAmp() {
    const p = this.params, a = this.amp, t = this.ctx.currentTime, r = (x: AudioParam, v: number) => x.setTargetAtTime(v, t, 0.03);
    const volDb = 0.5 * p.gain - 12; // the plugin's VOLUME law: -12 .. +6 dB into the second stage
    r(a.pre.gain, dbToGain(volDb + p.drive * 2.6 + 4));
    r(a.vol.gain, dbToGain(-p.drive * 1.6 - Math.max(0, volDb) * 0.6 - 4));
    r(a.bass.gain, p.bass * 0.8); r(a.mid.gain, p.mid * 0.8); r(a.treb.gain, p.treble * 0.8);
    r(a.trem.o.frequency, 1.2 + p.speed * 0.75);
    const depth = (p.intensity / 10) * 0.48; r(a.tremOff.offset, 1 - depth); r(a.trem.g.gain, depth);
    r(a.spring.gain, p.reverb / 7);
    const four = (p.cab_model | 0) === 1;
    r(a.cabTone.frequency, four ? 4200 : 6200); r(a.cabLow.gain, four ? 4 : -1);
    r(a.master.gain, dbToGain(p.master + 8));
  }

  private gateBuf = new Float32Array(1024);
  private gateTick() {
    // the gate: open while the guitar sounds, the floor's hiss squelched under the threshold
    this.inAn.getFloatTimeDomainData(this.gateBuf);
    let pk = 0; for (const v of this.gateBuf) pk = Math.max(pk, Math.abs(v));
    const db = 20 * Math.log10(pk + 1e-9), open = db > (this.params.gate ?? -80);
    const floor = (this.params.gate ?? -80) <= -79 ? 0.004 : open ? 0.004 : 0;
    this.amp.hiss.gain.setTargetAtTime(floor * (1 + this.params.drive / 3), this.ctx.currentTime, open ? 0.005 : 0.08);
  }

  level(an: AnalyserNode) {
    an.getFloatTimeDomainData(this.gateBuf);
    let pk = 0; for (const v of this.gateBuf) pk = Math.max(pk, Math.abs(v));
    return 20 * Math.log10(pk + 1e-9);
  }

  /** a power-on thump + the tubes' little hum */
  powerOn() {
    const t = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.frequency.value = 60; o.type = 'sine'; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.18, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    o.connect(g).connect(this.amp.cab); o.start(t); o.stop(t + 1);
  }

  get playing() { return this.riff; }

  play(riff: string | null) {
    this.riff = riff;
    clearInterval(this.timer);
    if (!riff) { this.onBeat?.(null); return; }
    const R = RIFFS[riff]; this.bpm = R.bpm; this.pedals.forEach((p) => p.set(this.params));
    this.beat = 0; this.nextT = this.ctx.currentTime + 0.06;
    const eighth = 60 / R.bpm / 2;
    const sched = () => {
      while (this.nextT < this.ctx.currentTime + 0.15) {
        R.step(this.guitar, this.nextT, this.beat);
        this.onStep?.(this.beat, this.nextT, riff);
        this.beat = (this.beat + 1) % (R.bars * 8); this.nextT += eighth;
      }
    };
    sched(); this.timer = window.setInterval(sched, 40);
    this.onBeat?.(riff);
  }

  /** one open string, plucked on the page's strings (fret: the riff's chord when one plays) */
  pluck(string: number, vel = 0.85) { this.guitar.play(STR[string] + (PLUCK_FRETS[this.riff ?? ''] ?? E)[string]!, this.ctx.currentTime + 0.005, vel, false, string); }

  dispose() { clearInterval(this.timer); cancelAnimationFrame(this.raf); this.ctx.close(); }
}

const PREFIX_TO_ID: Record<string, number> = { od: 0, ch: 1, dl: 2, ph: 3, mt: 4, bo: 5, rv: 6, cp: 7, fz: 8, oc: 9, af: 10, ps: 11, tr: 12, vb: 13, ro: 14, dy: 15 };
export const pedalIdOf = (param: string) => PREFIX_TO_ID[param.slice(0, 2)];
