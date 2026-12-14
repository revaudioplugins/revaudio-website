/* C · "Heavy hand" (candidate, dev only until Dan picks). A's path, but the tag follows
   the scroll through a critically damped spring: it trails a flick by ~0.1 s and comes
   to rest without bouncing, like a weighted part settling, never a jump. A stop part-way
   turns the spring's target to the nearer rest 80 ms after the scroll stops
   (follow.ts). gsap's lagSmoothing is off site-wide, so the step is clamped and split. */
import { gsap } from '../motion';
import { follow } from './follow';
import { slidePose } from './a-slide';
import type { MotionFactory } from './types';

const HOLD = 0.24;
const W = 22; // rad/s: the spring's stiffness: trails a steady scroll by 2/W = 0.09 s, settles a half deal in ~0.3 s

export const heavy: MotionFactory = (env) => {
  const pose = slidePose(env);
  const sp = { x: 0, v: 0, to: 0 };
  let ticking = false;
  const stop = (): void => {
    if (ticking) gsap.ticker.remove(tick);
    ticking = false;
  };
  function tick(_t: number, dtMs: number): void {
    const dt = Math.min(dtMs / 1000, 1 / 30);
    const k = Math.max(1, Math.ceil(dt * 240));
    const h = dt / k;
    for (let j = 0; j < k; j++) {
      sp.v += (W * W * (sp.to - sp.x) - 2 * W * sp.v) * h;
      sp.x += sp.v * h;
    }
    if (Math.abs(sp.to - sp.x) < 6e-4 && Math.abs(sp.v) < 0.01) { sp.x = sp.to; sp.v = 0; stop(); }
    env.draw(sp.x, pose);
  }
  const aim = (p: number): void => {
    sp.to = p;
    if (!ticking) { ticking = true; gsap.ticker.add(tick); }
  };
  const f = follow(env, HOLD, {
    scroll: aim,
    settle(p) { const r = Math.round(p); aim(r); return r; },
    jump(p) { stop(); sp.x = sp.to = p; sp.v = 0; env.draw(p, pose); },
  });
  return {
    progress: f.progress,
    kill() { f.kill(); stop(); },
  };
};
