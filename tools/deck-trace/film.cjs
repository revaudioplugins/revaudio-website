// Films of the "What's inside" pile, one per motion, from the same scroll script, for a side-by-side look.
// The page runs on Playwright's fake clock and is stepped one frame at a time (30 fps), so every film is evenly
// paced however loaded the machine is. The scroll goes in as real wheel events through Lenis, like a trackpad:
// a steady deal of two tags, a stop part-way through a deal, then on the same way, a flick, back one tag, and
// three mouse-wheel notches. Frames are cut to the pile; ffmpeg makes <name>.mp4.
// Run from an output folder, against a dev server:
//   NODE_PATH=<repo>/node_modules node tools/deck-trace/film.cjs 8954 b ''   (pairs of name + query string; the four
//   of 2026-12-14 were filmed with the dev-only ?deal=a|b|c switch, gone since the bake of B)
// ENGINE=webkit (1141x636) runs the same script in the Safari engine; NOSHOT=1 logs the poses only (no frames, no film).
const pw = require('playwright');
const fs = require('fs');
const { execFileSync } = require('child_process');
const [port = '8954', ...pairs] = process.argv.slice(2);
const engine = process.env.ENGINE || 'chromium';
const W = engine === 'webkit' ? { width: 1141, height: 636 } : { width: 1312, height: 734 };
const NOSHOT = !!process.env.NOSHOT;
const pre = engine === 'webkit' ? 'webkit-' : '';
const FPS = 30, DT = 1000 / FPS;
const init = () => { localStorage.setItem('ra-cookie-consent','declined'); localStorage.setItem('ra-welcome10','got'); sessionStorage.setItem('ra-popup-shown-s','1'); sessionStorage.setItem('ra-welcome10-s','1'); };
const ease = (t) => 0.5 - 0.5 * Math.cos(Math.PI * t); // a trackpad push: in and out
// The script: [ms, px/s at time t (ms into the segment)] per segment; `notch` segments send one 100 px wheel step.
const script = (S) => {
  const push = (px, ms) => [ms, (t) => (px * Math.PI / (2 * ms / 1000)) * Math.sin(Math.PI * t / ms)]; // area = px
  return [
    ['still', 500, () => 0],
    ['deal two', ...push(2.05 * S, 2200)],
    ['still', 500, () => 0],
    ['stop part-way', ...push(0.6 * S, 650)],
    ['still', 1100, () => 0],
    ['on the same way', ...push(0.4 * S, 550)],
    ['still', 600, () => 0],
    ['flick', 1300, (t) => 2200 * Math.exp(-t / 350)],
    ['still', 900, () => 0],
    ['back one', ...push(-1.0 * S, 800)],
    ['still', 900, () => 0],
    ['wheel x3', 600, 'notch3'],
    ['still', 1100, () => 0],
  ];
};
(async () => {
  const b = await pw[engine].launch(engine === 'chromium' ? { channel: 'chrome' } : {});
  for (let k = 0; k < pairs.length; k += 2) {
    const name = pairs[k], q = pairs[k + 1] || '';
    const ctx = await b.newContext({ viewport: W, deviceScaleFactor: 1 });
    await ctx.addInitScript(init);
    const p = await ctx.newPage();
    await p.clock.install();
    await p.goto(`http://127.0.0.1:${port}/revlimiter/${q}`, { waitUntil: 'networkidle' });
    for (let i = 0; i < 30; i++) { await p.clock.runFor(100); await p.waitForTimeout(30); }
    const geo = await p.evaluate(() => {
      const run = document.querySelector('[data-deck-run]'); const r = run.getBoundingClientRect();
      const grid = document.querySelector('.features.deck .walk-grid');
      const stuck = parseFloat(getComputedStyle(grid).top) + grid.offsetHeight;
      const n = document.querySelectorAll('.features.deck .walk-step').length;
      return { runTop: r.top + scrollY, runH: r.height, stuck, n, step: r.height / (n - 1 + 0.7) };
    });
    const S = geo.step;
    const yAt = (s) => geo.runTop - geo.stuck + ((s + 0.35) / (geo.n - 1 + 0.7)) * geo.runH;
    await p.evaluate((y) => window.scrollTo(0, y), yAt(0.9));
    for (let i = 0; i < 20; i++) { await p.clock.runFor(100); await p.waitForTimeout(20); }
    const clip = await p.evaluate(() => {
      const copy = document.querySelector('.features.deck .walk-copy').getBoundingClientRect();
      const grid = document.querySelector('.features.deck .walk-grid');
      const top = parseFloat(getComputedStyle(grid).top);
      return { x: Math.max(0, Math.round(copy.left - 70)), y: Math.max(0, Math.round(top - 30)), width: Math.round(copy.width + 150), height: Math.round(innerHeight - top + 30) };
    });
    clip.width -= clip.width % 2; clip.height -= clip.height % 2;
    await p.addStyleTag({ content: '#deal-switch{display:none!important}' }); // the dev switch stays out of the film
    await p.mouse.move(clip.x + clip.width / 2, clip.y + clip.height / 2);
    const dir = `frames-${pre}${name}`; if (!NOSHOT) { fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir); }
    let f = 0; let carry = 0;
    const poses = [];
    const shoot = async () => {
      poses.push(await p.evaluate(() => ({ sy: scrollY, tags: [...document.querySelectorAll('.features.deck .walk-step')].map((el, i) => { const cs = getComputedStyle(el); if (+cs.opacity === 0) return null; const m = new DOMMatrix(cs.transform); return [i, +m.e.toFixed(2), +m.f.toFixed(2), +Math.hypot(m.a, m.b).toFixed(4), +cs.opacity]; }).filter(Boolean) })));
      if (NOSHOT) f++; else await p.screenshot({ path: `${dir}/${String(f++).padStart(4, '0')}.jpg`, clip, type: 'jpeg', quality: 90 });
    };
    const marks = [];
    for (const [label, ms, v] of script(S)) {
      marks.push([label, +(f / FPS).toFixed(2)]);
      const frames = Math.round(ms / DT);
      for (let i = 0; i < frames; i++) {
        if (v === 'notch3') { if (i % Math.round(200 / DT) === 0 && i < 3 * Math.round(200 / DT)) await p.mouse.wheel(0, 100); }
        else {
          const px = v(i * DT) * DT / 1000 + carry; const whole = Math.trunc(px); carry = px - whole;
          if (whole) await p.mouse.wheel(0, whole);
        }
        await p.clock.runFor(DT);
        await shoot();
      }
    }
    fs.writeFileSync(`${pre}${name}-marks.json`, JSON.stringify({ fps: FPS, frames: f, clip, marks }));
    fs.writeFileSync(`${pre}${name}-poses.json`, JSON.stringify(poses)); // per frame: scrollY and every visible tag [i, x, y, scale, opacity]
    if (!NOSHOT) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', `${dir}/%04d.jpg`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-preset', 'medium', '-movflags', '+faststart', `${pre}${name}.mp4`]);
    console.log(engine, name, q || '(today)', f, 'frames', `${(f / FPS).toFixed(1)} s`, JSON.stringify(clip));
    await ctx.close();
  }
  await b.close();
})();
