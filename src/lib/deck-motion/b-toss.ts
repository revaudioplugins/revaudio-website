/* B · "Toss and land" (candidate, dev only until Dan picks). The scroll brings the tag up
   to just above the pile (held: a little bigger, a little up, tilted); past TOSS of its
   deal the hand lets go and the drop plays in time, like the crane door: it falls with
   gravity (accelerating), touches down with a 2.5 px catch, and the tag under it is
   nudged into the pile at that moment. Scrolling back past the same point picks it up
   again in time (fast off, then easing into the scroll's pose). A stop part-way drops it
   (more than half-way to the hand) or slides it back down (follow.ts).
   One drop state per tag, run by one ticker: on a fling the next tag rising over a
   falling one finishes its fall by scroll, so a fling never queues a landing per tag. */
import { gsap } from '../motion';
import { follow, glider } from './follow';
import { clamp, mix, smooth, type MotionFactory, type PoseFn } from './types';

const HOLD = 0.06; // the tag sits still after the toss anyway: most of the rest is there
const TOSS = 0.82; // part of the deal the scroll carries the tag; the drop does the rest
const HELD = { x: 9, y: -3, r: 4, s: 1.06 }; // "above" the pile mostly by size: never more than 3 px up the screen
const T_LIFT = 0.22; // s, picked back up
const HOP = 0.14;    // s, the catch after touching down
const HOP_PX = 2.5;

export const toss: MotionFactory = (env) => {
  const { n, pile } = env;
  const d = new Float32Array(n);    // 0 = in the hand, 1 = on the pile (linear in time; weight = d^2)
  const rate = new Float32Array(n); // 1 / drop seconds, set when the fall starts
  const hop = new Float32Array(n).fill(-1); // s since touching down, -1 = none
  let pd = 0;       // the drawn position
  let tossed = -1;  // a tag let go by a stop (before it reached TOSS)
  let tossedG = 0;  // where in its rise it was let go: it falls from there, not via the hand
  let last = 0;
  const w = (i: number): number => d[i] * d[i];
  const fOf = (i: number, p: number): number => (i === 0 ? 1 : clamp(p - i + 1));

  const pose: PoseFn = (i, f) => {
    const g = i === tossed ? tossedG : clamp(f / TOSS);
    const u = 0.5 * g + 0.5 * smooth(g);
    const side = 1 - (1 - g) * (1 - g);
    const wt = w(i);
    const nb = i + 1 < n ? smooth(clamp((w(i + 1) - 0.7) / 0.3)) : 0; // nudged as the next one lands
    const pl = pile[i];
    const hp = hop[i] >= 0 ? HOP_PX * Math.sin(Math.PI * clamp(hop[i] / HOP)) : 0;
    return {
      x: mix(mix(56, HELD.x, side), 0, wt) + pl.x * nb,
      y: mix(mix(env.fromBelow(), HELD.y, u), 0, wt) - hp + pl.y * nb,
      rotation: mix(mix(10, HELD.r, side), 0, wt) + pl.r * nb,
      scale: mix(mix(1, HELD.s, u), 1, wt),
    };
  };
  const draw = (): void => env.draw(pd, pose);

  // Starts a fall for tag i from where it is: farther from the hand falls a bit longer.
  const letGo = (i: number): void => {
    const g = clamp(fOf(i, pd) / TOSS);
    rate[i] = 1 / (0.14 + 0.12 * (1 - g));
  };

  function tick(time: number): void {
    const dt = Math.min(time - last, 1 / 30);
    last = time;
    let moved = false;
    for (let i = 1; i < n; i++) {
      const f = fOf(i, pd);
      const was = d[i];
      if (f >= TOSS || i === tossed) {
        if (d[i] < 1) {
          if (rate[i] === 0) letGo(i);
          d[i] = Math.min(1, d[i] + dt * rate[i]);
          if (d[i] === 1) {
            if (i === tossed) tossed = -1; // landed: back to the scroll's pose (at rest either way, no jump)
            hop[i] = 0;
            if (import.meta.env.DEV) (window as unknown as { __deckLandings: number }).__deckLandings = ((window as unknown as { __deckLandings?: number }).__deckLandings ?? 0) + 1;
          }
        }
      } else if (d[i] > 0) {
        d[i] = Math.max(0, d[i] - dt / T_LIFT);
        rate[i] = 0;
        hop[i] = -1;
      }
      // The next tag rising over this one finishes its fall by scroll (a fling).
      if (i + 1 < n) d[i] = Math.max(d[i], clamp((pd - i) / 0.25));
      if (d[i] === 1 && rate[i] === 0) rate[i] = 1; // landed by scroll: no fall pending
      if (d[i] === 1 && i === tossed) tossed = -1;
      if (hop[i] >= 0) {
        hop[i] += dt;
        if (hop[i] >= HOP) hop[i] = -1;
        moved = true;
      }
      if (d[i] !== was) moved = true;
    }
    if (moved) draw();
  }

  const reset = (p: number): void => {
    for (let i = 0; i < n; i++) {
      d[i] = i === 0 || fOf(i, p) >= TOSS ? 1 : 0;
      rate[i] = d[i];
      hop[i] = -1;
    }
    tossed = -1;
  };

  const g = glider((p) => { pd = p; draw(); });
  const fl = follow(env, HOLD, {
    scroll(p) { g.scroll(p); }, // a tag let go by a stop finishes its fall first (tick)
    jump(p) { reset(p); g.jump(p); },
    settle(p) {
      const k = Math.floor(p);
      const r = (p - k) / TOSS >= 0.5 ? k + 1 : k;
      if (r === k + 1) { tossed = k + 1; tossedG = clamp((p - k) / TOSS); letGo(k + 1); g.glide(r, 0.16, 'power1.in'); }
      else g.glide(r, 0.18 + 0.3 * (p - k), 'sine.inOut');
      return r;
    },
  });
  last = gsap.ticker.time;
  gsap.ticker.add(tick);
  return {
    progress: fl.progress,
    kill() { fl.kill(); g.kill(); gsap.ticker.remove(tick); },
  };
};
