/* "What's inside" as a pile of tags (Dan, 2026-12-13: the tags should stay in place
   while you scroll and change there, "a card that comes out of all the cards"; he
   picked "1 · Dealt onto the pile" of three on branch feat/inside-deck). On laptops
   the section sticks in the middle of the screen while an empty runway div scrolls
   under it, and each next tag is dealt up from below and lands on the last one,
   moving with the scroll; scrolling back lifts it off again.
   No scroll capture: the grid is native position:sticky, the scroll only reads off
   progress, and a stop half-way through a deal lets the tag glide to the nearer
   rest without moving the page. A pose is a pure function of where a tag sits
   against the current position, so a fling, an anchor jump or scrolling back up
   always lands right. Laptops with motion on only (≥901px, no reduced motion, no
   high contrast); everyone else keeps the list. GSAP folds each tag's CSS tilt
   (`rotate`) into its own transform, so every pose sets `rotation`. Hidden tags go
   to opacity 0, never visibility, so a screen reader still reads all of them. */
import { gsap, ScrollTrigger } from './motion';
import { clamp, type DeckEnv, type DeckMotion, type MotionFactory, type PoseFn } from './deck-motion/types';
import { today } from './deck-motion/today';
import { slide } from './deck-motion/a-slide';
import { toss } from './deck-motion/b-toss';
import { heavy } from './deck-motion/c-heavy';

type Opts = {
  root: HTMLElement;
  steps: HTMLElement[];
  mq: MediaQueryList;
  setActive: (i: number) => void;
};

const STEP_VH = 0.42; // scroll per tag, in screen heights (the list was 36vh cards + gaps)
const ENDS = 0.35;    // extra rest, in tags, before the first deal and after the last
const PEEK = 3;       // how many tags show under the top one

/* The motions (src/lib/deck-motion/). The live site runs today's; A, B and C are dev-only
   candidates until Dan picks one (?deal=a|b|c, or the switch in the corner of the page).
   The build drops them: import.meta.env.DEV is false there. */
const MOTIONS: Record<string, MotionFactory> = import.meta.env.DEV ? { today, a: slide, b: toss, c: heavy } : { today };

// Fixed "random" per tag, so the pile looks the same every visit.
const rnd = (i: number, k: number): number => {
  const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

/** Turns the walkthrough into the pile when the page has a runway. Laptop-only;
 *  adds `.deck` to the section while it is on. */
export function initDeck({ root, steps, mq, setActive }: Opts): void {
  const n = steps.length;
  const grid = root.querySelector<HTMLElement>('.walk-grid');
  const copy = root.querySelector<HTMLElement>('.walk-copy');
  const run = root.querySelector<HTMLElement>('[data-deck-run]');
  if (!grid || !copy || !run || n < 2) return;
  const html = document.documentElement;

  // Each tag's own resting offset in the pile (px, px, deg).
  const pile = steps.map((_, i) => ({
    x: (rnd(i, 1) - 0.5) * 16,
    y: (rnd(i, 2) - 0.5) * 12,
    r: (rnd(i, 3) - 0.5) * 6,
  }));

  let on = false;
  let st: ScrollTrigger | null = null;
  let idx = -1;           // the tag on top (drives setActive)
  let fromBelow = 0;      // how far below the pile a dealt tag starts
  let motion: DeckMotion | null = null;
  let motionName = 'today';
  if (import.meta.env.DEV) {
    const q = new URLSearchParams(location.search).get('deal');
    if (q && MOTIONS[q]) motionName = q;
  }

  const measure = (): void => {
    const deckH = Math.max(...steps.map((s) => s.offsetHeight)) + 56;
    grid.style.setProperty('--deck-h', `${Math.round(deckH)}px`);
    run.style.height = `${Math.round((n - 1 + 2 * ENDS) * STEP_VH * window.innerHeight)}px`;
    // Stick the unit in the middle of the screen under the nav, not tight under it:
    // the stage shot is wide and short.
    const stage = root.querySelector<HTMLElement>('.walk-stage');
    const base = (stage && parseFloat(getComputedStyle(stage).top)) || 100;
    const unitH = Math.max(deckH, stage?.offsetHeight ?? 0) + 40; // + the counter under the pile
    const top = Math.round(base + Math.max(0, (window.innerHeight - base - unitH) / 2));
    grid.style.setProperty('--deck-top', `${top}px`);
    const center = top + copy.offsetTop + deckH / 2;
    fromBelow = window.innerHeight - center + deckH / 2 + 40;
  };

  // Scroll progress -> tag position s in [0, n-1].
  const sOf = (progress: number): number => clamp(progress * (n - 1 + 2 * ENDS) - ENDS, 0, n - 1);

  const draw = (p: number, pose: PoseFn): void => {
    if (!on) return; // a glide still running when the pile turned off must not draw it back
    steps.forEach((el, i) => {
      const f = i === 0 ? 1 : clamp(p - i + 1); // 0 = still in the hand, 1 = landed
      const b = clamp(p - i);                    // how far the next tag has covered it
      const depth = Math.floor(p) - i;
      if (f <= 0 || depth > PEEK) {
        gsap.set(el, { opacity: 0, zIndex: i + 1 });
        return;
      }
      gsap.set(el, { ...pose(i, f, b), opacity: depth === PEEK ? 1 - (p - Math.floor(p)) : 1, zIndex: i + 1 });
    });
    const top = Math.round(p);
    if (top !== idx) { idx = top; setActive(top); }
  };

  const env: DeckEnv = {
    n,
    pile,
    fromBelow: () => fromBelow,
    sOf,
    live: () => (on && st && st.isActive ? st.progress : null),
    draw,
  };

  const stuckLine = (): number => (parseFloat(getComputedStyle(grid).top) || 0) + grid.offsetHeight;

  const enable = (): void => {
    if (on) return;
    on = true;
    root.classList.add('deck');
    idx = -1;
    measure();
    motion = MOTIONS[motionName](env);
    st = ScrollTrigger.create({
      trigger: run,
      start: () => `top ${stuckLine()}px`,
      end: () => `bottom ${stuckLine()}px`,
      onUpdate: (self) => motion?.progress(self.progress, false),
      onRefresh: (self) => motion?.progress(self.progress, true),
    });
    ScrollTrigger.addEventListener('refreshInit', measure);
    ScrollTrigger.refresh();
    motion.progress(st.progress, true);
  };

  const disable = (): void => {
    if (!on) return;
    on = false;
    st?.kill();
    st = null;
    motion?.kill();
    motion = null;
    ScrollTrigger.removeEventListener('refreshInit', measure);
    gsap.killTweensOf(steps);
    gsap.set(steps, { clearProps: 'all' }); // the tags carry no inline style of their own
    root.classList.remove('deck');
    run.style.height = '';
    grid.style.removeProperty('--deck-h');
    grid.style.removeProperty('--deck-top');
    ScrollTrigger.refresh();
  };

  const sync = (): void => (mq.matches && !html.classList.contains('hc') ? enable() : disable());
  sync();
  mq.addEventListener('change', sync);
  // The a11y toggle switches high contrast live.
  new MutationObserver(sync).observe(html, { attributes: true, attributeFilter: ['class'] });
  // The Showroom font changes every tag's height once it lands, and the lazy stage
  // shot sets the unit's height: re-measure after each.
  document.fonts?.ready.then(() => { if (on) ScrollTrigger.refresh(); });
  const shot = root.querySelector<HTMLImageElement>('.stage-frame .walk-shot.base');
  if (shot && !shot.complete) shot.addEventListener('load', () => { if (on) ScrollTrigger.refresh(); }, { once: true });

  // Dev only: swap the motion in place, same scroll position, no layout change.
  if (import.meta.env.DEV) {
    const swap = (name: string): void => {
      if (!MOTIONS[name]) return;
      motionName = name;
      if (!on || !st) return;
      motion?.kill();
      gsap.killTweensOf(steps);
      motion = MOTIONS[name](env);
      motion.progress(st.progress, true);
      motion.settleNow?.();
    };
    (window as unknown as { __deck?: object }).__deck = { names: Object.keys(MOTIONS), get: () => motionName, set: swap, isOn: () => on };
    import('./deck-motion/dev-switch').then((m) => m.mountDealSwitch());
  }
}
