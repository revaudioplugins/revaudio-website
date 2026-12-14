/* Today's motion (live since 2026-12-13, Dan's pick 1 "Dealt onto the pile"), moved
   here unchanged so A, B and C can be shown next to it. The tag is dealt up from below
   with power3.out across and back.out(1.15) up (~5% past, then settles), the pile
   offsets are scrubbed across the whole deal, and a quickTo smooths the scroll. Rest
   for HOLD of every stretch; a stop half-way glides to the nearer rest on ScrollTrigger's
   scrollEnd. Measured 2026-12-14 (tools/deck-trace/baseline-2026-12-14/): a stop part-way
   leaves the tag hanging above the pile for 0.2-0.5 s, the next scroll lands it a second
   time (settle() and onProgress() disagree), and it flies at ~6x the scroll. */
import { gsap, ScrollTrigger } from '../motion';
import { clamp, type MotionFactory } from './types';

const HOLD = 0.3; // part of each tag's stretch where nothing moves

export const today: MotionFactory = (env) => {
  const { n, pile, fromBelow, sOf, live, draw } = env;
  const easeOut = gsap.parseEase('power3.out');
  const easeLand = gsap.parseEase('back.out(1.15)');
  const held = (s: number): number => {
    const k = Math.floor(s);
    return Math.min(n - 1, k + clamp((s - k - HOLD / 2) / (1 - HOLD)));
  };
  const pose = (i: number, f: number, b: number) => {
    const m = easeOut(f);
    return {
      x: (1 - m) * 70 + pile[i].x * b,
      y: (1 - easeLand(f)) * fromBelow() + pile[i].y * b,
      rotation: (1 - m) * 14 + pile[i].r * b,
      scale: 1 + 0.035 * Math.sin(Math.PI * f),
    };
  };
  const state = { p: 0 };
  const quickP = gsap.quickTo(state, 'p', { duration: 0.22, ease: 'power2.out', onUpdate: () => draw(state.p, pose) });
  const settle = (): void => {
    const pr = live();
    if (pr === null) return;
    const r = Math.round(sOf(pr));
    if (Math.abs(state.p - r) > 0.001) quickP(r);
  };
  ScrollTrigger.addEventListener('scrollEnd', settle);
  return {
    progress(progress, jump) {
      const p = held(sOf(progress));
      if (jump) quickP(p, p);
      else quickP(p);
    },
    kill() {
      ScrollTrigger.removeEventListener('scrollEnd', settle);
      gsap.killTweensOf(state);
    },
    settleNow() {
      const pr = live();
      if (pr === null) return;
      const r = Math.round(sOf(pr));
      quickP(r, r);
    },
  };
};
