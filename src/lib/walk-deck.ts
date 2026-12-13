/* "What's inside" as a deck (Dan, 2026-12-13): on laptops the section stays in
   place while you scroll, and the tags swap inside it instead of scrolling past
   the plugin. Three motions to pick from, chosen by ?deck=:
     a  Dealt onto the pile: each next tag is dealt up from below and lands on
        the last one (scrubbed: the tag moves with the scroll).
     b  To the back of the deck: the top tag lifts out of a neat deck and tucks
        in behind it (triggered: once you pass the line it plays out on its own
        weight, the scroll only decides when).
     c  Card file: the front tag tips forward toward you, like a card in a
        Rolodex, and the next one stands up behind it (scrubbed).
     today  the walkthrough exactly as it is on main (walkthrough.ts).
   No scroll capture: the grid is native position:sticky over a runway div, the
   scroll only reads off progress. A pose is a pure function of where a tag is
   against the current index, so a fling, an anchor jump or scrolling back up
   always lands right. Laptops with motion on only (≥901px, no reduced motion,
   no high contrast); everyone else keeps today's layout. GSAP folds each tag's
   CSS tilt (`rotate`) into its own transform, so every pose sets `rotation`. Hidden tags go to
   opacity 0, never visibility, so a screen reader still reads all of them. */
import { gsap, ScrollTrigger } from './motion';

export type DeckMode = 'a' | 'b' | 'c';

/** The deck this page shows. `today` (or anything unknown) = main's walkthrough. */
export function deckModeFromUrl(): DeckMode | null {
  const q = new URLSearchParams(location.search).get('deck');
  if (q === 'a' || q === 'b' || q === 'c') return q;
  if (q) return null;
  return 'b'; // the branch's default until Dan picks: my pick
}

type Opts = {
  root: HTMLElement;
  steps: HTMLElement[];
  mode: DeckMode;
  mq: MediaQueryList;
  setActive: (i: number) => void;
};

const STEP_VH = 0.42; // scroll per tag, in screen heights (today's cards are 36vh + gaps)
const ENDS = 0.35;    // extra rest, in tags, before the first swap and after the last
const HOLD = 0.3;     // part of each tag's stretch where nothing moves (scrubbed decks)
const PEEK = 3;       // how many tags show under the top one

const clamp = (v: number, a = 0, b = 1): number => Math.min(b, Math.max(a, v));
// Fixed "random" per tag, so the pile looks the same every visit.
const rnd = (i: number, k: number): number => {
  const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return x - Math.floor(x);
};
const easeOut = gsap.parseEase('power3.out');
const easeLand = gsap.parseEase('back.out(1.15)'); // ~5% past, then settles
const easeFall = (g: number): number => g ** 1.25; // a touch of gravity, without hiding the next tag too long

export function initDeck({ root, steps, mode, mq, setActive }: Opts): void {
  const n = steps.length;
  const grid = root.querySelector<HTMLElement>('.walk-grid');
  const copy = root.querySelector<HTMLElement>('.walk-copy');
  const run = root.querySelector<HTMLElement>('[data-deck-run]');
  if (!grid || !copy || !run || n < 2) return;
  const html = document.documentElement;

  // Each tag's own resting offset in a pile (px, px, deg).
  const pile = steps.map((_, i) => ({
    x: (rnd(i, 1) - 0.5) * 16,
    y: (rnd(i, 2) - 0.5) * 12,
    r: (rnd(i, 3) - 0.5) * 6,
  }));

  let on = false;
  let st: ScrollTrigger | null = null;
  let idx = -1;           // the tag on top (drives setActive)
  const state = { p: 0 }; // continuous position for the scrubbed decks
  let deckH = 0;
  let fromBelow = 0;      // deck a: how far below the deck a dealt tag starts

  const measure = (): void => {
    deckH = Math.max(...steps.map((s) => s.offsetHeight)) + 56;
    grid.style.setProperty('--deck-h', `${Math.round(deckH)}px`);
    run.style.height = `${Math.round((n - 1 + 2 * ENDS) * STEP_VH * window.innerHeight)}px`;
    // Stick the unit in the middle of the screen under the nav, not tight under it:
    // the stage shot is wide and short, and motion b needs headroom to lift a tag.
    const stage = root.querySelector<HTMLElement>('.walk-stage');
    const base = (stage && parseFloat(getComputedStyle(stage).top)) || 100;
    const unitH = Math.max(deckH, stage?.offsetHeight ?? 0) + 40; // + the counter under the deck
    const top = Math.round(base + Math.max(0, (window.innerHeight - base - unitH) / 2));
    grid.style.setProperty('--deck-top', `${top}px`);
    const center = top + copy.offsetTop + deckH / 2;
    fromBelow = window.innerHeight - center + deckH / 2 + 40;
  };

  // Scroll progress -> tag position s in [0, n-1].
  const sOf = (progress: number): number => clamp(progress * (n - 1 + 2 * ENDS) - ENDS, 0, n - 1);
  // Scrubbed decks rest for HOLD of every stretch, so a stop is usually a still deck.
  const held = (s: number): number => {
    const k = Math.floor(s);
    const u = s - k;
    return Math.min(n - 1, k + clamp((u - HOLD / 2) / (1 - HOLD)));
  };

  const top = (i: number): void => {
    if (i === idx) return;
    idx = i;
    setActive(i);
  };

  /* ── a: dealt onto the pile ── */
  const renderA = (p: number): void => {
    steps.forEach((el, i) => {
      const f = i === 0 ? 1 : clamp(p - i + 1);      // 0 = still in the hand, 1 = landed
      const b = clamp(p - i);                         // how far the next tag has covered it
      const depth = Math.floor(p) - i;
      if (f <= 0 || depth > PEEK) {
        gsap.set(el, { opacity: 0, zIndex: i + 1 });
        return;
      }
      const m = easeOut(f);
      const land = easeLand(f);
      gsap.set(el, {
        x: (1 - m) * 70 + pile[i].x * b,
        y: (1 - land) * fromBelow + pile[i].y * b,
        rotation: (1 - m) * 14 + pile[i].r * b,
        scale: 1 + 0.035 * Math.sin(Math.PI * f),
        opacity: depth === PEEK ? 1 - (p - Math.floor(p)) : 1,
        zIndex: i + 1,
      });
    });
    top(Math.round(p));
  };

  /* ── c: card file ── */
  const renderC = (p: number): void => {
    steps.forEach((el, i) => {
      const d = i - p;
      if (d <= -1 || d >= PEEK + 1) {
        gsap.set(el, { opacity: 0, zIndex: 100 - i });
        return;
      }
      if (d < 0) {
        const g = -d; // 0 = standing, 1 = fallen flat toward you
        gsap.set(el, {
          y: 0,
          scale: 1,
          rotation: 0,
          rotationX: -92 * easeFall(g), // past -50 deg by g 0.65, where the next tag takes the light
          opacity: 1 - clamp((g - 0.7) / 0.3),
          zIndex: 100 - i,
        });
        return;
      }
      gsap.set(el, {
        y: -d * 18,
        scale: 1 - d * 0.04,
        rotation: pile[i].r * 0.4 * Math.min(d, 1), // the front tag stands straight, the ones behind a little crooked
        rotationX: Math.min(d, 1) * 5,
        opacity: clamp(PEEK + 1 - d),
        zIndex: 100 - i,
      });
    });
    // The next tag takes the light once the falling one is past half-way down, not at the start of its fall.
    top(Math.min(n - 1, Math.floor(p + 0.35)));
  };

  /* ── b: to the back of the deck ── */
  // Place in the deck when tag `a` is on top: the rest in order, then the ones already seen.
  const depthB = (i: number, a: number): number => (i >= a ? i - a : n - a + i);
  const poseB = (i: number, d: number): gsap.TweenVars => ({
    x: Math.min(d, PEEK) * 7,
    y: Math.min(d, PEEK) * 8,
    rotation: d === 0 ? 0 : pile[i].r * 0.6,
    scale: 1 - Math.min(d, PEEK) * 0.012,
    opacity: d <= PEEK ? 1 : 0,
  });
  const settleB = (a: number, animate: boolean, skip = -1): void => {
    steps.forEach((el, i) => {
      if (i === skip) return;
      const d = depthB(i, a);
      gsap.set(el, { zIndex: 100 - d });
      if (animate) gsap.to(el, { ...poseB(i, d), duration: 0.5, delay: 0.1, ease: 'expo.out', overwrite: 'auto' });
      else gsap.set(el, poseB(i, d));
    });
  };
  const goB = (a: number): void => {
    const prev = idx;
    if (prev < 0) { settleB(a, false); top(a); return; }
    if (a === prev) return;
    gsap.killTweensOf(steps);
    // High enough that most of the tag clears the deck before it goes behind it.
    const lift = steps[Math.min(a, prev)].offsetHeight * 0.8;
    if (a === prev + 1) {
      // The top tag rises out of the deck, goes behind it at the top of its arc, and drops in at the back.
      const el = steps[prev];
      const d = depthB(prev, a);
      gsap.timeline()
        .to(el, { y: -lift, x: -14, rotation: -4, scale: 1.03, duration: 0.3, ease: 'power2.out' })
        .set(el, { zIndex: 0 })
        .to(el, { ...poseB(prev, Math.min(d, PEEK)), opacity: 1, duration: 0.45, ease: 'power3.inOut' })
        .set(el, { opacity: d <= PEEK ? 1 : 0 });
      settleB(a, true, prev);
    } else if (a === prev - 1) {
      // Scrolling back: the tag comes up from behind the deck and lands on top.
      const el = steps[a];
      gsap.set(el, { ...poseB(a, PEEK), opacity: 1, zIndex: 0 });
      gsap.timeline()
        .to(el, { y: -lift, x: -14, rotation: -4, scale: 1.03, duration: 0.3, ease: 'power2.out' })
        .set(el, { zIndex: 200 })
        .to(el, { ...poseB(a, 0), duration: 0.45, ease: 'back.out(1.05)' });
      settleB(a, true, a);
    } else {
      settleB(a, true); // a jump of more than one tag: everyone straight to place
    }
    top(a);
  };

  /* ── wiring ── */
  const quickP = gsap.quickTo(state, 'p', {
    duration: 0.22,
    ease: 'power2.out',
    onUpdate: () => (mode === 'a' ? renderA(state.p) : renderC(state.p)),
  });
  const onProgress = (progress: number, jump = false): void => {
    const s = sOf(progress);
    if (mode === 'b') { goB(Math.round(s)); return; }
    const p = held(s);
    if (jump) quickP(p, p); // straight there, no glide
    else quickP(p);
  };

  // Stopped half-way through a swap on a scrubbed deck: the tags glide to the nearer rest.
  // Only the tags move, never the page: a page scroll here would pull a one-notch reader
  // back every time and trap them (docs/motion-plan.md: no scroll-jacking).
  const settle = (): void => {
    if (!on || !st || mode === 'b' || !st.isActive) return;
    const r = Math.round(sOf(st.progress));
    if (Math.abs(state.p - r) > 0.001) quickP(r);
  };

  const stuckLine = (): number => (parseFloat(getComputedStyle(grid).top) || 0) + grid.offsetHeight;

  const enable = (): void => {
    if (on) return;
    on = true;
    root.classList.add('deck', `deck--${mode}`);
    idx = -1;
    measure();
    st = ScrollTrigger.create({
      trigger: run,
      start: () => `top ${stuckLine()}px`,
      end: () => `bottom ${stuckLine()}px`,
      onUpdate: (self) => onProgress(self.progress),
      onRefresh: (self) => onProgress(self.progress, true),
    });
    ScrollTrigger.addEventListener('refreshInit', measure);
    ScrollTrigger.addEventListener('scrollEnd', settle);
    ScrollTrigger.refresh();
    onProgress(st.progress, true);
  };

  const disable = (): void => {
    if (!on) return;
    on = false;
    st?.kill();
    st = null;
    ScrollTrigger.removeEventListener('refreshInit', measure);
    ScrollTrigger.removeEventListener('scrollEnd', settle);
    gsap.killTweensOf(steps);
    gsap.set(steps, { clearProps: 'all' }); // the tags carry no inline style of their own; GSAP also moves their CSS rotate inline
    root.classList.remove('deck', `deck--${mode}`);
    run.style.height = '';
    grid.style.removeProperty('--deck-h');
    grid.style.removeProperty('--deck-top');
    ScrollTrigger.refresh();
  };

  const allowed = (): boolean => mq.matches && !html.classList.contains('hc');
  const sync = (): void => (allowed() ? enable() : disable());
  sync();
  mq.addEventListener('change', sync);
  // The a11y toggle switches high contrast live.
  new MutationObserver(sync).observe(html, { attributes: true, attributeFilter: ['class'] });
  // The Showroom font changes every tag's height once it lands, and the lazy stage
  // shot sets the unit's height: re-measure after each.
  document.fonts?.ready.then(() => { if (on) ScrollTrigger.refresh(); });
  const shot = root.querySelector<HTMLImageElement>('.stage-frame .walk-shot.base');
  if (shot && !shot.complete) shot.addEventListener('load', () => { if (on) ScrollTrigger.refresh(); }, { once: true });

  // Dev-only switcher: mark the deck on show.
  root.querySelectorAll<HTMLAnchorElement>('[data-deck-pick]').forEach((a) => {
    if (a.dataset.deckPick === mode) a.setAttribute('aria-current', 'true');
  });
}
