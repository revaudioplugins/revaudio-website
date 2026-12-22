/* ===== THE GAUGE (this part goes into the site as it is) =====
   RevLimiter's own gauge, drawn through the TV's pixels: the plugin's layers land on a small grid (n pixels across),
   take the tube's colour there, and are blown up in whole blocks, with the dark gaps between them and a soft glow.
   Every layer is the same 1024 square with the needle's pivot dead centre, needle pointing up at 0 degrees. */
const makeGauge = (L) => {
  const cv = (w) => { const c = document.createElement('canvas'); c.width = c.height = w; return c; };
  const c2 = (c, o) => { const g = c.getContext('2d', o); g.imageSmoothingQuality = 'high'; return g; };
  // a picture made smaller without sparkle: halved until it is within twice the size wanted.
  // It gets an empty border on the way (it is 1.25 times as wide now): Chrome trims a round rim that touches the picture's edge
  const halves = new Map(), PAD = 1.25;
  const down = (src, w) => {
    let s = src, sw = 1024;
    do {
      sw /= 2; const k = src.k + sw; let c = halves.get(k);
      if (!c) { c = cv(sw * PAD); if (s === src) c2(c).drawImage(s, sw * .125, sw * .125, sw, sw); else c2(c).drawImage(s, 0, 0, sw * PAD, sw * PAD); halves.set(k, c); }
      s = c;
    } while (sw > w * 2 && sw > 8);
    return s;
  };
  // letters and digits set by hand, pixel by pixel (the photo's own are mush this small): five rows each, "/" between rows
  const F = {};
  const face = (t) => t.split(' ').forEach((x) => { const [c, r] = x.split(':'); F[c] = r.split('/'); });
  face('R:1110/1001/1110/1010/1001 E:111/100/110/100/111 V:10001/10001/10001/01010/00100 L:100/100/100/100/111 I:1/1/1/1/1 M:10001/11011/10101/10001/10001 T:111/010/010/010/010');
  face('A:0110/1001/1111/1001/1001 U:1001/1001/1001/1001/0110 D:1110/1001/1001/1001/1110 O:0110/1001/1001/1001/0110');
  face('r:110/101/110/101/101 a:010/101/111/101/101 u:101/101/101/101/111 d:110/101/101/101/110 o:111/101/101/101/111'); // the narrow ones, for a small grid
  face('0:111/101/101/101/111 1:010/110/010/010/111 2:111/001/111/100/111 3:111/001/011/001/111 4:101/101/111/001/001 5:111/100/111/001/111 6:111/100/111/101/111 -:00/00/11/00/00');
  const wide = (t) => [...t].reduce((a, c) => a + F[c][0].length + 1, -1);
  const type = (g, t, cx, cy, ink) => { // centred on whole pixels
    let x = Math.round(cx - wide(t) / 2); const y = Math.round(cy - 2.5);
    g.globalAlpha = 1; g.fillStyle = ink;
    for (const c of t) { F[c].forEach((r, j) => [...r].forEach((b, i) => { if (b === '1') g.fillRect(x + i, y + j, 1, 1); })); x += F[c][0].length + 1; }
  };
  // the plugin's check engine lamp, set by hand the same way: for a fine grid and for a coarse one (from 150 across it is the plugin's own picture)
  const LAMP = ['.....#####....... .......#......... ...########...... #.##......##..... #.#........##.##. ###.........###.# #.#.............# #.#.............# #.#..........##.# ..##.........#.#. ...###......##... .....########....',
    '...#####... .....#..... ..#######.. #.#.....##. ###......## #.#.......# ..##....##. ...#####...'];
  let key = '', n = 0, N = 0, under, over, hub, ndl, flat, small, sg, glow, gg, img, gim, P, B, T, mask, mkey = '', lit, was = null;
  const prep = (q, s) => {
    const k = [q.toFixed(2), s.num, s.name, s.red, s.dust, s.marks].join();
    if (k === key) return; key = k;
    n = q; N = 2 * Math.ceil(n / 2 + Math.max(4, n * .3)) + 1; // odd: the needle's pivot is the middle of a pixel
    const n1 = n * PAD, at = (g, im, a = 1) => { g.globalAlpha = a; g.drawImage(down(im, n), (N - n1) / 2, (N - n1) / 2, n1, n1); };
    const u = n / 406, m = s.marks / 100, ink = (c) => `rgb(${c.map((v) => Math.min(255, v * m))})`; // the marks' strength carries the letters too
    under = cv(N); let g = c2(under);
    at(g, L.face); at(g, L.ring); at(g, L.ticks, Math.min(1, m));
    g.globalCompositeOperation = 'lighter'; for (let r = m - 1; r > 0.01; r--) at(g, L.ticks, Math.min(1, r)); g.globalCompositeOperation = 'source-over';
    let top = -99;
    if (s.num && n >= 60) for (let i = 0; i < 7; i++) {
      if (i === 6 && s.red) continue; // the red arrow sits on the 0, as in the plugin
      const t = i === 6 ? '0' : (n >= 96 ? '-' : '') + (60 - i * 10), a = (-135 + i * 45) * Math.PI / 180, x = Math.sin(a), y = -Math.cos(a);
      const R = 127 * u - 1.4 - Math.abs(x) * wide(t) / 2 - Math.abs(y) * 2.5; // just inside its mark, never on it
      type(g, t, N / 2 + R * x, N / 2 + R * y, ink(i === 6 ? [205, 84, 56] : n >= 190 ? [215, 178, 112] : [158, 116, 62]));
      if (i === 2) top = Math.round(R * y - 2.5) + 5; // the foot of the -40 and -20
    }
    if (s.name && n >= 190) at(g, s.name === 2 ? L.name2 : L.name);
    else if (s.name && n >= 78) {
      const t = n < 104 ? (s.name === 2 ? 'rEVaudIo' : 'rEVLIMITEr') : s.name === 2 ? 'REVAUDIO' : 'REVLIMITER';
      type(g, t, N / 2, N / 2 + Math.max(-63 * u, top + 4.6), ink([150, 133, 98]));
    }
    over = cv(N); g = c2(over);
    if (s.dust) at(g, L.glass);
    if (s.red) at(g, L.carets);
    hub = cv(N); at(c2(hub), L.hub);
    ndl = down(L.needle, n * 1.2);
    { // the same needle in one even colour, its bright side's: a fast needle's trail is that, not a fan of copies with a dark edge each
      const w = ndl.width, d = c2(ndl, { willReadFrequently: true }).getImageData(0, 0, w, w).data; let r = 0, e = 0, b = 0, k = 0;
      for (let i = 0; i < d.length; i += 4) { const a = d[i + 3] / 255 * (d[i] + d[i + 1] + d[i + 2]); r += d[i] * a; e += d[i + 1] * a; b += d[i + 2] * a; k += a; }
      flat = cv(w); const g = c2(flat); g.drawImage(ndl, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = k ? `rgb(${[r, e, b].map((v) => Math.round(v / k))})` : '#000'; g.fillRect(0, 0, w, w);
    }
    lit = new Float32Array(N * N); // how much of the lamp each pixel holds
    if (n >= 150) { const w = 78 * u, h = w * 105 / 148; g = c2(cv(N)); g.drawImage(L.lamp, 53, 75, 148, 105, N / 2 - w / 2, N / 2 + 88 * u - h / 2, w, h); const d = g.getImageData(0, 0, N, N).data; for (let i = 0; i < lit.length; i++) lit[i] = d[i * 4 + 3] / 255; }
    else { const rows = LAMP[n < 78 ? 1 : 0].split(' '), x = (N - rows[0].length) / 2, y = Math.round(N / 2 + 88 * u - rows.length / 2); rows.forEach((t, j) => [...t].forEach((b, i) => { if (b === '#') lit[(y + j) * N + x + i] = 1; })); }
    small = cv(N); sg = c2(small, { willReadFrequently: true }); glow = cv(N); gg = c2(glow);
    img = sg.createImageData(N, N); gim = gg.createImageData(N, N);
    P = new Float32Array(N * N * 3); B = new Float32Array(N * N * 3); T = new Float32Array(N * N * 3);
  };
  // a running-average blur, r pixels each way, along the rows then the columns
  const blur = (a, t, r) => {
    const d = 1 / (2 * r + 1);
    for (let pass = 0; pass < 2; pass++) {
      const st = pass ? N * 3 : 3, ln = pass ? 3 : N * 3, s = pass ? t : a, o = pass ? a : t;
      for (let i = 0; i < N; i++) for (let c = 0; c < 3; c++) {
        const b = i * ln + c; let v = 0;
        for (let j = 0; j <= r && j < N; j++) v += s[b + j * st];
        for (let j = 0; j < N; j++) { o[b + j * st] = v * d; if (j + r + 1 < N) v += s[b + (j + r + 1) * st]; if (j - r >= 0) v -= s[b + (j - r) * st]; }
      }
    }
  };
  /* one frame. cx, cy, size in the canvas's own pixels; q = pixels across the gauge; deg = the needle; s = the look;
     light = how bright the whole picture is; lamp = the check engine light, 0 to 1; dt = seconds since the last frame;
     zoom = how much smaller than the site this is drawn (the site itself: 1) */
  const draw = (g, cx, cy, size, q, deg, s, { light = 1, alpha = 1, lamp = 0, dt = 0, zoom = 1 } = {}) => {
    prep(q, s);
    let c = size / n; if (Math.abs(c - Math.round(c)) < 1e-6) c = Math.round(c); const W = N * c;
    sg.clearRect(0, 0, N, N);
    sg.drawImage(under, 0, 0);
    const turn = (a, hit, im) => { if (hit <= 0.01) return; sg.save(); sg.translate(N / 2, N / 2); sg.rotate(a * Math.PI / 180); for (let r = hit; r > 0.01; r--) { sg.globalAlpha = Math.min(1, r); sg.drawImage(im, -n * PAD / 2, -n * PAD / 2, n * PAD, n * PAD); } sg.restore(); };
    const keep = s.after ? Math.pow(s.after / 100 * .9, dt * 12) : 0; // how much of the last picture the phosphor still holds
    // where the tube glows on, a fast needle is a smear from its last place to this one, not a fan of needles:
    // even in colour, and fainter the older it is, so it runs on smoothly into what the afterglow kept of the frame before
    const far = s.after && was !== null ? deg - was : 0, m = Math.max(1, Math.min(12, Math.ceil(Math.abs(far) * n * .004))); was = deg;
    const one = s.nb / 100 * Math.pow(m, -.75), w = Math.min(1, (m - 1) / 4); // (the faster, the less light each place gets, and the more it is all smear)
    for (let i = m > 1 ? m : 0; i > 0; i--) turn(deg - far * i / m, one * Math.pow(keep, i / m), flat);
    turn(deg, one * (1 - w), ndl); turn(deg, one * w, flat);
    sg.globalAlpha = 1;
    sg.drawImage(hub, 0, 0); sg.drawImage(over, 0, 0);
    const d = sg.getImageData(0, 0, N, N).data, o = img.data, G = gim.data;
    const con = s.con / 100, bri = s.bri / 100 * light, t = s.tint / 100, st = s.steps, see = (s.see || 0) / 100, am = 178 - 35 * Math.max(0, Math.min(1, (s.gl - 30) / 70));
    for (let i = 0, j = 0; i < d.length; i += 4, j += 3) {
      let a = d[i + 3] / 255, r = d[i], e = d[i + 1], b = d[i + 2];
      if (a) {
        r = ((r - 70) * con + 70) * bri; e = ((e - 70) * con + 70) * bri; b = ((b - 70) * con + 70) * bri;
        if (r < 0) r = 0; if (e < 0) e = 0; if (b < 0) b = 0;
        if (t) { const l = .3 * r + .59 * e + .11 * b, h = l > 128 ? Math.min(1, (l - 128) / 127) : 0, k = Math.min(1, l / 128), z = t * Math.max(.2, Math.min(1, (e / (r + 1) - .25) * 4)); // (the redline stays red)
          r += (255 * k - r) * z; e += (143 * k + 112 * h - e) * z; b += (51 * k + 204 * h - b) * z; }
        if (st) { const l = Math.max(r, e, b), w = l ? Math.max(l > 85 / st ? 1 : 0, Math.round(Math.min(255, l) / 255 * st)) / st * 255 / l : 0; // (what can still be seen doesn't drop to black; a dark face stays dark)
          r *= w; e *= w; b *= w; a = a > .5 ? 1 : 0; }
        if (r > 255) r = 255; if (e > 255) e = 255; if (b > 255) b = 255;
      }
      if (lamp && lit[i >> 2]) { const z = lit[i >> 2] * lamp; r += (255 - r) * z; e += (am - e) * z; b += (28 - b) * z; if (a < z) a = z; } // at its own full light, also when the gauge is dim
      if (keep) { // the phosphor's afterglow: what was lit fades, it doesn't vanish
        const p0 = P[j] * keep, p1 = P[j + 1] * keep, p2 = P[j + 2] * keep;
        if (p0 > r * a) r = a ? p0 / a : 0; if (p1 > e * a) e = a ? p1 / a : 0; if (p2 > b * a) b = a ? p2 / a : 0;
      }
      P[j] = r * a; P[j + 1] = e * a; P[j + 2] = b * a;
      const m = Math.max(r, e, b), f = m > 60 ? (m - 60) / 195 * a : 0; // only what is bright gives light
      B[j] = r * f; B[j + 1] = e * f; B[j + 2] = b * f;
      const c1 = 1 - see * (1 - m / 255), k1 = c1 > .004 ? 1 / c1 : 0; // the darker a pixel, the more of the lit glass shows through it
      o[i] = r * k1; o[i + 1] = e * k1; o[i + 2] = b * k1; o[i + 3] = a * c1 * 255;
    }
    sg.putImageData(img, 0, 0);
    g.save(); g.translate(Math.round(cx - W / 2), Math.round(cy - W / 2)); g.globalAlpha = alpha; // on whole screen pixels: every browser draws it the same
    g.imageSmoothingEnabled = false; g.drawImage(small, 0, 0, W, W);
    const mk = [N, c, zoom, s.gap, s.scan].join();
    if (mk !== mkey) { mkey = mk;
      // dark lines between the blocks, on whole pixels of the site's screen; o = how much of each canvas pixel they cover
      const S = Math.ceil(W), cs = c / zoom, gap = s.gap / 100, gh = 1 - (1 - gap) * (1 - s.scan / 100), line = (want) => { const w = Math.max(1, Math.round(want)), k = Math.min(1, want / w), o = new Float32Array(S + 1); for (let i = 0; i < N; i++) for (let a = i * c, b = a + w * zoom, x = Math.floor(a + 1e-6); x < b - 1e-6 && x < S; x++) o[x] += (Math.min(b, x + 1) - Math.max(a, x)) * k; return o; };
      const v = line(cs * .16), h = line(cs * (.16 + .26 * s.scan / 100)); mask = cv(S); const mg = mask.getContext('2d'), im = mg.createImageData(S, S);
      for (let y = 0, i = 3; y < S; y++) for (let x = 0; x < S; x++, i += 4) im.data[i] = 255 * (h[y] * gh + (1 - h[y]) * v[x] * gap);
      mg.putImageData(im, 0, 0); }
    if (s.gap || s.scan) { g.globalAlpha = 1; g.globalCompositeOperation = 'source-atop'; g.drawImage(mask, 0, 0); } // only where there is a picture
    if (s.gl) {
      blur(B, T, Math.max(1, Math.round(n * .03))); blur(B, T, Math.max(1, Math.round(n * .05)));
      const k = s.gl / 100 * 1.5;
      for (let i = 0, j = 0; i < G.length; i += 4, j += 3) { const r = B[j] * k, e = B[j + 1] * k, b = B[j + 2] * k, m = Math.min(255, Math.max(r, e, b)); if (m < 1) { G[i + 3] = 0; continue; } const f = 255 / Math.max(r, e, b); G[i] = r * f; G[i + 1] = e * f; G[i + 2] = b * f; G[i + 3] = m; }
      gg.putImageData(gim, 0, 0);
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = alpha; g.imageSmoothingEnabled = true; g.drawImage(glow, 0, 0, W, W);
    }
    g.restore();
  };
  return { draw, reset: () => { if (P) P.fill(0); was = null; }, span: () => N / n };
};
