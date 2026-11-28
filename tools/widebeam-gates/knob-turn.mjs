// The WIDTH knob's turn for the projector page's section 3 (WbpFace.astro, face.ts): only the frames the turn shows.
// The plugin's sprite src/assets/widebeam/knob-width.webp (4224x3840, 11 x 10 frames of 384 px, frame f = WIDTH / 2)
// stays as it is; this cuts frames 68-85 (WIDTH 136-170) into a 6 x 3 grid, row by row, at the plugin's 384 px:
// knob-width-turn.webp (2304x1152, 94 KB at q82; the knob is at most 182 CSS px, 364 px at DPR 2). A phone-sized copy
// (208 px frames, 1248x624) measured 97 KB at the same settings and 59 KB at q70 (this file: 71 KB at q70); the phone
// budget had room, so a phone loads this file too.
// Frame i (0-17) sits at column i % 6, row floor(i / 6). Re-make: node tools/widebeam-gates/knob-turn.mjs
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('../../src/assets/widebeam/', import.meta.url));
const SRC = dir + 'knob-width.webp', CELL = 384, COLS_IN = 11;
const FIRST = 68, LAST = 85, COLS = 6, ROWS = 3;

const frames = [];
for (let f = FIRST; f <= LAST; f++) {
  const left = (f % COLS_IN) * CELL, top = Math.floor(f / COLS_IN) * CELL;
  frames.push(await sharp(SRC).extract({ left, top, width: CELL, height: CELL }).png().toBuffer());
}
await sharp({ create: { width: COLS * CELL, height: ROWS * CELL, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite(frames.map((input, i) => ({ input, left: (i % COLS) * CELL, top: Math.floor(i / COLS) * CELL })))
  .webp({ quality: 82, alphaQuality: 90, effort: 6, smartSubsample: true })
  .toFile(dir + 'knob-width-turn.webp');
console.log('knob-width-turn.webp', COLS * CELL + 'x' + ROWS * CELL);
