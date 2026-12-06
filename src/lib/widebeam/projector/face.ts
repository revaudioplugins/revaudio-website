/**
 * Section 3 (WbpFace.astro), the mock-up's s3: when the knob is on screen (60 % of it) the WIDTH knob makes one turn, from where
 * the plugin opens (136, server-rendered) to 170: a 0.5 s wait, then 1.7 s on a cubic ease in and out, the LCD counting
 * with it and the road in the lamps' glass widening (the mock-up's setWidth). Once per page load; under reduced motion
 * it stays at 136 (a jump is motion too). The lamps breathe (s3.css .is-alive) only while the face is on screen and the
 * tab is visible. The rAF ends with the turn. No sound, no keys: nothing here listens to the keyboard.
 */
export function initFace(s3: HTMLElement) {
  const face = s3.querySelector<HTMLElement>('[data-wbp-face]'), knob = s3.querySelector<HTMLElement>('[data-wbp-knob]');
  const lcd = s3.querySelector<HTMLElement>('[data-wbp-lcd]'), road = s3.querySelector<HTMLElement>('.wbp-road');
  if (!face || !knob || !lcd || !road) return;
  const from = Number(face.dataset.from), to = Number(face.dataset.to), words = face.dataset.lcd || '';
  const first = Math.round(from / 2), last = Math.round(to / 2); // the sprite's frames (WbpFace: frame = WIDTH / 2)
  const rm = matchMedia('(prefers-reduced-motion: reduce)');

  function setWidth(v: number) {
    const i = Math.min(last, Math.max(first, Math.round(v / 2))) - first, c = i % 6, r = Math.floor(i / 6);
    knob!.style.backgroundPosition = `${(c / 5) * 100}% ${(r / 2) * 100}%`;
    lcd!.textContent = words.replace('{n}', String(Math.round(v)));
    const k = Math.max(0, (v - 100) / 70);
    road!.style.opacity = (0.55 * k).toFixed(3);
    // both <img>s: the deferred one, and the <noscript> one if a browser parsed it
    road!.querySelectorAll('img').forEach((im) => { im.style.transform = `scaleX(${(1 + 0.32 * k).toFixed(4)})`; });
  }

  let inView = false, turned = false;
  const alive = () => s3.classList.toggle('is-alive', inView && !document.hidden);
  function turn() {
    turned = true;
    if (rm.matches) return;
    const t0 = performance.now() + 500, dur = 1700;
    const step = (t: number) => {
      const u = Math.min(1, Math.max(0, (t - t0) / dur));
      const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      setWidth(from + (to - from) * e);
      if (u < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  new IntersectionObserver((es) => {
    for (const e of es) inView = e.isIntersecting;
    alive();
  }).observe(face);
  // the turn waits for the knob itself: at half the face (the mock-up's trigger) a laptop still has the knob below the fold
  const knobSeen = new IntersectionObserver((es) => {
    if (turned || !es.some((e) => e.intersectionRatio >= 0.6)) return;
    knobSeen.disconnect();
    turn();
  }, { threshold: 0.6 });
  knobSeen.observe(knob);
  document.addEventListener('visibilitychange', alive);
}
