/* The pile's motions (walk-deck.ts) share one engine: walk-deck owns the runway, the
   ScrollTrigger, the measuring and the teardown; a motion only turns the runway's
   scroll progress into a top position p and a pose per tag. Today's motion is
   `today.ts`; A, B and C are dev-only candidates (?deal=a|b|c) until Dan picks one. */

export type Pile = { x: number; y: number; r: number };
export type Pose = { x: number; y: number; rotation: number; scale: number };

/** Tag i's pose for its own deal f (0 = still in the hand, 1 = landed) and b, how far
 *  the next tag has been dealt over it. */
export type PoseFn = (i: number, f: number, b: number) => Pose;

export type DeckEnv = {
  n: number;
  pile: Pile[];
  /** How far below its rest a dealt tag starts, px (re-measured on every refresh). */
  fromBelow: () => number;
  /** Scroll progress of the runway -> tag position s in [0, n-1]. */
  sOf: (progress: number) => number;
  /** The runway's progress right now, or null when the pile is off or out of range. */
  live: () => number | null;
  /** Draws every tag for top position p (2.4 = tag 3 four tenths of the way onto tag 2). */
  draw: (p: number, pose: PoseFn) => void;
};

export type DeckMotion = {
  /** A scroll update; jump = go straight there (refresh, resize, a variant switch). */
  progress: (progress: number, jump: boolean) => void;
  /** Stops every tween and ticker the motion started. */
  kill: () => void;
  /** Dev switch only: come to rest now, as after a stop (today's motion settles only on scrollEnd). */
  settleNow?: () => void;
};

export type MotionFactory = (env: DeckEnv) => DeckMotion;

export const clamp = (v: number, a = 0, b = 1): number => Math.min(b, Math.max(a, v));
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (t: number): number => t * t * (3 - 2 * t);
