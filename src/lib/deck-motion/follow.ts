/* The pile's scroll engine (toss.ts runs on it; A and C shared it until Dan picked B): the scroll -> position map with a rest around every tag, a stop
   detector, and the settle that never lands a tag twice.
   Today's two faults, fixed here once: (1) the stop was read off ScrollTrigger's
   scrollEnd, 200-250 ms after the last scroll, and a 0.22 s glide came after it; here a
   stop is 80 ms without a scroll change. (2) The glide went to the nearer rest while the
   map kept pointing at the part-way pose, so the next scroll pulled the tag back off the
   rest and landed it again. Here a settle bends the map instead: between the two rests
   around the stop, the map now runs through (stop, the rest it glided to), so the next
   scroll carries on from the pose on screen. Leaving that stretch drops the bend; the
   bent and the plain map meet at its ends, so nothing jumps. */
import { gsap } from '../motion';
import { clamp, type DeckEnv } from './types';

const STOP_MS = 80;

export type Sink = {
  /** The scroll moved: p is the mapped position. */
  scroll: (p: number) => void;
  /** The scroll stopped at p, between two rests: glide there and return the rest (floor or ceil of p). */
  settle: (p: number) => number;
  /** Go straight to p, no glide (refresh, resize, a variant switch). */
  jump: (p: number) => void;
};

export function follow(env: DeckEnv, hold: number, sink: Sink) {
  const { n, sOf } = env;
  let bend: { k: number; a: number; s0: number; r: number; c: number } | null = null;
  let s = -1;       // the scroll's tag position
  let movedAt = 0;  // when s last changed (performance.now)
  let watching = false;

  // Rest for `hold` of every stretch, centred on each tag.
  const held = (x: number): number => {
    const k = Math.floor(x);
    return Math.min(n - 1, k + clamp((x - k - hold / 2) / (1 - hold)));
  };
  const map = (x: number): number => {
    if (bend && (x < bend.a || x > bend.c)) bend = null;
    if (!bend) return held(x);
    const { k, a, s0, r, c } = bend;
    return x <= s0 ? k + (r - k) * clamp((x - a) / (s0 - a)) : r + (k + 1 - r) * clamp((x - s0) / (c - s0));
  };

  const unwatch = (): void => {
    if (watching) gsap.ticker.remove(tick);
    watching = false;
  };
  function tick(): void {
    if (performance.now() - movedAt < STOP_MS) return;
    unwatch();
    const p = map(s);
    const k = Math.floor(p);
    if (p - k < 1e-4 || p - k > 1 - 1e-4) return; // already at a rest
    const r = sink.settle(p);
    if (r !== k && r !== k + 1) return;
    bend = { k, a: k + hold / 2, s0: s, r, c: k + 1 - hold / 2 };
  }

  return {
    progress(progress: number, jump: boolean): void {
      const x = sOf(progress);
      if (jump) {
        // A refresh, a resize or a reload part-way through a deal: straight to the nearer rest, with the map bent
        // through it like a settle, so the tag is never left hanging and the next scroll carries on from there.
        unwatch();
        bend = null;
        s = x;
        let p = map(x);
        const k = Math.floor(p);
        if (p - k > 1e-4 && p - k < 1 - 1e-4) {
          const r = Math.round(p);
          bend = { k, a: k + hold / 2, s0: x, r, c: k + 1 - hold / 2 };
          p = r;
        }
        sink.jump(p);
        return;
      }
      if (x === s) return;
      s = x;
      movedAt = performance.now();
      if (!watching) { watching = true; gsap.ticker.add(tick); }
      sink.scroll(map(x));
    },
    kill(): void {
      unwatch();
      bend = null;
    },
  };
}

/** A position that follows the scroll 1:1, glides on a settle, and if the scroll moves
 *  again mid-glide catches up in ~60 ms instead of jumping. */
export function glider(onChange: (p: number) => void) {
  const st = { p: 0 };
  let target = 0;
  let tw: gsap.core.Tween | null = null;
  let chasing = false;
  const chase = (_t: number, dtMs: number): void => {
    st.p += (target - st.p) * (1 - Math.exp(-Math.min(dtMs, 50) / 60));
    if (Math.abs(target - st.p) < 5e-4) { st.p = target; stopChase(); }
    onChange(st.p);
  };
  const stopChase = (): void => {
    if (chasing) gsap.ticker.remove(chase);
    chasing = false;
  };
  const stopGlide = (): void => {
    tw?.kill();
    tw = null;
  };
  return {
    get p(): number { return st.p; },
    scroll(p: number): void {
      target = p;
      if (tw) { stopGlide(); chasing = true; gsap.ticker.add(chase); }
      if (!chasing) { st.p = p; onChange(p); }
    },
    glide(p: number, duration: number, ease: string): void {
      stopChase();
      stopGlide();
      target = p;
      tw = gsap.to(st, { p, duration, ease, onUpdate: () => onChange(st.p), onComplete: () => { tw = null; } });
    },
    jump(p: number): void {
      stopChase();
      stopGlide();
      target = st.p = p;
      onChange(p);
    },
    kill(): void {
      stopChase();
      stopGlide();
    },
  };
}
