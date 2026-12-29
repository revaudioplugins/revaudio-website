// The New Year's TV cabinet (roll 5): roll 2, untouched, with two props set on its top corners and some gold confetti
// stuck to the bezel. The props are single objects (Higgsfield, 2026-12-28), transparent PNGs.
// Everything sits inside the corner patches (tv-broken.json "5".slice): the runs between them are stretched by the page.
//   node tools/make-newyear-tv-frame.mjs <ball.png> <bow.png>
import sharp from 'sharp';
const [ballSrc, bowSrc] = process.argv.slice(2);
const DIR = 'src/assets/seasons/drift/';
const W = 2544, H = 1844;
let seed = 2027;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

const prop = async (src, width, angle, dim) => {
  const cut = await sharp(src).trim({ threshold: 10 }).toBuffer();
  const small = await sharp(cut).resize({ width }).modulate({ brightness: dim }).png().toBuffer();
  return sharp(small).rotate(angle, { background: '#00000000' }).png().toBuffer();
};
// a soft contact shadow, down-right: the house light comes from the upper left
const shadow = async (buf) => {
  const { width, height } = await sharp(buf).metadata();
  // two steps: in one pipeline sharp pads before it takes the alpha out, and the padding comes out opaque
  const alpha = await sharp(buf).ensureAlpha().extractChannel(3).png().toBuffer();
  const padded = await sharp(alpha).extend({ top: 30, bottom: 30, left: 30, right: 30, background: '#000' }).png().toBuffer();
  const a = await sharp(padded).blur(11).linear(0.7, 0).extractChannel(0).raw().toBuffer();
  const w = width + 60, h = height + 60;
  const px = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) px[i * 4 + 3] = a[i];
  return sharp(px, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
};

const ball = await prop(ballSrc, 390, 0, 0.88);
const bow = await prop(bowSrc, 330, 9, 0.86);
const bowW = (await sharp(bow).metadata()).width;
const at = { ball: [26, 18], bow: [W - bowW - 22, 22] };

// confetti on the bezel: the four corner patches only, never over the glass
const COL = ['#e8c878', '#c9a35c', '#fff0c2', '#8c6f3a', '#d8d4cc'];
const spots = [
  ...Array.from({ length: 16 }, () => [60 + rnd() * 540, 1640 + rnd() * 150]),
  ...Array.from({ length: 12 }, () => [1960 + rnd() * 440, 1640 + rnd() * 150]),
  ...Array.from({ length: 9 }, () => [440 + rnd() * 220, 40 + rnd() * 80]),
  ...Array.from({ length: 7 }, () => [50 + rnd() * 110, 1400 + rnd() * 220]),
  ...Array.from({ length: 7 }, () => [W - 160 + rnd() * 100, 440 + rnd() * 150]),
];
const flecks = spots.map(([x, y]) => {
  const w = 9 + rnd() * 9, h = 5 + rnd() * 7, r = rnd() * 180, c = COL[Math.floor(rnd() * COL.length)];
  return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${r.toFixed(0)})"><rect x="2" y="3" width="${w}" height="${h}" fill="#000" opacity=".5"/><rect width="${w}" height="${h}" fill="${c}" opacity=".85"/></g>`;
}).join('');

await sharp(`${DIR}tv-broken-2.png`).composite([
  { input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${flecks}</svg>`), left: 0, top: 0 },
  { input: await shadow(ball), left: at.ball[0] - 20, top: at.ball[1] - 16 },
  { input: await shadow(bow), left: at.bow[0] - 20, top: at.bow[1] - 16 },
  { input: ball, left: at.ball[0], top: at.ball[1] },
  { input: bow, left: at.bow[0], top: at.bow[1] },
]).png({ compressionLevel: 9 }).toFile(`${DIR}tv-broken-5.png`);
