/* A · "Clean slide" (candidate, dev only until Dan picks). The tag is a pure function of
   the scroll: no overshoot to park on, a slower arc that is fastest mid-way and never
   more than 1.25x its average speed, lifted a little (bigger) in the air and set down
   onto the pile, and the tag under it nudged at the moment of contact (its pile offset
   and a 4 px push come in over the last fifth of the deal, not across the whole deal).
   A stop part-way glides to the nearer rest in 0.18-0.33 s, 80 ms after the scroll
   stops (follow.ts). */
import { follow, glider } from './follow';
import { clamp, smooth, type DeckEnv, type MotionFactory, type PoseFn } from './types';

const HOLD = 0.24; // a bit less rest than today's 0.3, so the deal has more scroll and moves slower

/** Shared with C: the same path, C only reaches it through a heavier hand. */
export const slidePose = (env: DeckEnv): PoseFn => (i, f, b) => {
  const u = 0.5 * f + 0.5 * smooth(f); // up: in and out at half speed, 1.25x the average mid-way
  const side = 1 - (1 - f) * (1 - f);   // across: arrives first, so the path is an arc
  const c = clamp((b - 0.8) / 0.2);      // the next tag touching down on this one
  const nb = smooth(c);
  const pl = env.pile[i];
  return {
    x: (1 - side) * 56 + pl.x * nb,
    y: (1 - u) * env.fromBelow() + pl.y * nb + 4 * Math.sin(Math.PI * c),
    rotation: (1 - side) * 10 + pl.r * nb,
    scale: 1 + 0.045 * 4 * u * (1 - u),
  };
};

export const slide: MotionFactory = (env) => {
  const pose = slidePose(env);
  const g = glider((p) => env.draw(p, pose));
  const f = follow(env, HOLD, {
    scroll: (p) => g.scroll(p),
    jump: (p) => g.jump(p),
    settle(p) {
      const r = Math.round(p);
      g.glide(r, 0.18 + 0.3 * Math.abs(r - p), 'sine.inOut');
      return r;
    },
  });
  return {
    progress: f.progress,
    kill() { f.kill(); g.kill(); },
  };
};
