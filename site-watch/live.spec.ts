import { test, expect, type Page, type Route } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STATIC_PAGES, PLUGIN_SLUGS } from '../tests/pages';

// Site watch: checks the LIVE revaudio.net the way a first-time visitor meets it.
// Each check writes one JSON record to site-watch/out/results/; report.mjs builds the email from them.
//
// The watcher must never count as a visitor or write anything:
// - it has pressed Decline on the cookie banner (set before the page loads), so the Meta / Google tags never load (and are not checked);
// - the Cloudflare analytics POST (/cdn-cgi/rum) is answered here with 204: CSP is still enforced
//   on it (the browser checks CSP before the request leaves), but no visit reaches the dashboard;
// - every request that is not a GET, and every call to a *.workers.dev worker, is answered here
//   and logged ("writes"), so a form, a trial ping or a lead never reaches a server;
// - it never submits a form and never opens a checkout (the price check only asks Paddle for prices).
//
// SITEWATCH_CONTROL=1 adds four known-bad controls (a 404 page, a JS error, a CSP-blocked script,
// a price that is off by $1). Every one of them must turn the report red.

const OUT = join(dirname(fileURLToPath(import.meta.url)), 'out');
const CONTROL = process.env.SITEWATCH_CONTROL === '1';
const CONTROL_404 = '/site-watch-control-404';

const PAGES = [...new Set([...STATIC_PAGES, ...PLUGIN_SLUGS.map((s) => `/${s}`), ...(CONTROL ? [CONTROL_404] : [])])];

// how many page records a complete run writes: report.mjs flags a run that wrote fewer (a broken watch is never "all clear")
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'expected.json'), JSON.stringify({ pages: PAGES.length, projects: 2 }));

type Rec = Record<string, unknown>;
function save(kind: string, name: string, rec: Rec) {
  const dir = join(OUT, 'results');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${kind}__${name}.json`), JSON.stringify(rec, null, 2));
}
const slugOf = (path: string) => (path === '/' ? 'home' : path.replace(/^\/|\/$/g, '').replace(/[^a-z0-9-]+/gi, '_'));

// Hosts whose failures are not ours to report (third-party beacons that may 4xx without consent)
const THIRD_PARTY_NOISE = /googletagmanager|google-analytics|doubleclick|googleadservices|facebook\.(com|net)|profitwell|fonts\.g/;
// Engine noise, not the site: WebKit on macOS logs its own video-control icons ("pip-placard", "airplay-placard") as errors
const ENGINE_NOISE = /^Button failed to load, iconName = [a-z-]*placard/;

async function guard(page: Page) {
  const writes: string[] = [];
  const answer = (route: Route, why: string) => {
    const r = route.request();
    writes.push(`${why}: ${r.method()} ${r.url().slice(0, 200)}`);
    return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"ok":true}' });
  };
  await page.route('**/*', (route) => {
    const r = route.request();
    const url = r.url();
    if (/\/cdn-cgi\/rum/.test(url)) {
      writes.push(`analytics (answered 204): ${r.method()} ${url.slice(0, 120)}`);
      return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' }, body: '' });
    }
    if (/\.workers\.dev\//.test(url)) return answer(route, 'worker (answered locally)');
    // Paddle's price preview is a read (a POST by API design): the price check needs the real answer
    if (r.method() === 'POST' && url.startsWith('https://api.paddle.com/pricing-preview')) return route.continue();
    // Paddle Retain (ProfitWell) loads with Paddle.Initialize: keep it off, it is a tracker, not the store
    if (/public\.profitwell\.com/.test(url)) return route.abort();
    if (r.method() !== 'GET' && r.method() !== 'HEAD' && r.method() !== 'OPTIONS') return answer(route, 'write (answered locally)');
    return route.continue();
  });
  return writes;
}

async function watch(page: Page) {
  const errors: string[] = [];
  const csp: string[] = [];
  await page.addInitScript(() => {
    // the visitor has already pressed Decline (CookieBanner.astro keeps it in localStorage): the picture shows the
    // page, not the banner, and no Meta / Google tag loads (Dan, 2026-11-29)
    try { localStorage.setItem('ra-cookie-consent', 'declined'); } catch {}
    (window as any).__swCsp = [];
    document.addEventListener('securitypolicyviolation', (e: any) => {
      (window as any).__swCsp.push(`${e.effectiveDirective || e.violatedDirective} blocked ${e.blockedURI || '(inline)'}`);
    });
  });
  page.on('pageerror', (e) => errors.push(`JS error: ${e.message}`.slice(0, 400)));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const t = m.text();
    if (/Content Security Policy|Refused to (load|connect|execute|frame)/i.test(t)) csp.push(t.slice(0, 400));
    else if (!THIRD_PARTY_NOISE.test(m.location().url || '') && !ENGINE_NOISE.test(t)) errors.push(`console error: ${t}`.slice(0, 400));
  });
  page.on('response', (r) => {
    const url = r.url();
    if (r.status() >= 400 && !THIRD_PARTY_NOISE.test(url) && !/\.workers\.dev\//.test(url)) errors.push(`HTTP ${r.status()}: ${url.slice(0, 200)}`);
  });
  return { errors, csp };
}

for (const path of PAGES) {
  test(`page ${path}`, async ({ page }, info) => {
    const name = slugOf(path);
    const writes = await guard(page);
    const { errors, csp } = await watch(page);
    if (CONTROL && path === '/') {
      await page.addInitScript(() => {
        window.addEventListener('load', () => {
          setTimeout(() => { throw new Error('site-watch control: a deliberate JS error'); }, 50);
          const s = document.createElement('script');
          s.src = 'https://example.com/site-watch-control.js';
          document.head.appendChild(s);
        });
      });
    }
    let status = 0;
    try {
      const res = await page.goto(path, { waitUntil: 'load', timeout: 45_000 });
      status = res?.status() ?? 0;
    } catch (e) {
      errors.push(`did not load: ${String(e).slice(0, 200)}`);
    }
    await page.waitForTimeout(2500); // let the opening animation settle before the picture
    try { csp.push(...(await page.evaluate(() => (window as any).__swCsp || []))); } catch {}
    const shotRel = join('shots', info.project.name, `${name}.jpg`);
    mkdirSync(join(OUT, 'shots', info.project.name), { recursive: true });
    try { await page.screenshot({ path: join(OUT, shotRel), type: 'jpeg', quality: 60, scale: 'css' }); } catch {}
    const links = await page.$$eval('a[href^="/"]', (as) => as.map((a) => a.getAttribute('href') || '')).catch(() => [] as string[]);
    const problems = [
      ...(status !== 200 ? [`HTTP ${status || 'no answer'} for the page itself`] : []),
      ...errors,
      ...[...new Set(csp)].map((c) => `CSP: ${c}`),
    ];
    save('page', `${info.project.name}__${name}`, {
      kind: 'page', path, project: info.project.name, status, problems, writes, links: [...new Set(links)], shot: shotRel,
      url: new URL(path, info.project.use.baseURL as string).toString(),
    });
    expect(problems, `problems on ${path} (${info.project.name})`).toEqual([]);
  });
}

test('internal links answer', async ({ request }, info) => {
  test.skip(info.project.name !== 'laptop', 'links are checked once');
  test.setTimeout(240_000);
  const found = new Map<string, string>(); // link -> first page it was seen on
  for (const path of PAGES.filter((p) => p !== CONTROL_404)) {
    const res = await request.get(path).catch(() => null);
    if (!res || !res.ok()) continue;
    const html = await res.text();
    for (const m of html.matchAll(/href="(\/[^"#?]*)/g)) {
      const href = m[1];
      if (/^\/\//.test(href) || /^\/cdn-cgi\//.test(href) || /\.(xml|txt|ico|webmanifest|zip|exe|pkg|dmg|wav|mp3|mp4)$/i.test(href)) continue;
      if (!found.has(href)) found.set(href, path);
    }
  }
  const broken: string[] = [];
  for (const [href, from] of [...found].slice(0, 400)) {
    // HEAD first (no body), GET only when HEAD is refused
    let r = await request.head(href, { maxRedirects: 5 }).catch(() => null);
    if (r && r.status() === 405) r = await request.get(href, { maxRedirects: 5 }).catch(() => null);
    const st = r ? r.status() : 0;
    if (st >= 400 || st === 0) broken.push(`${href} answers ${st || 'nothing'} (linked from ${from})`);
  }
  save('links', 'all', { kind: 'links', checked: found.size, problems: broken });
  expect(broken).toEqual([]);
});

test('buy prices match Paddle', async ({ page }, info) => {
  test.skip(info.project.name !== 'laptop', 'prices are checked once');
  await guard(page);
  await page.goto('/', { waitUntil: 'load', timeout: 45_000 });
  const result = await page.evaluate(async ({ control }) => {
    const cat = JSON.parse(document.querySelector('[data-cart-catalog]')?.textContent || '{}');
    const mapEl = document.querySelector('[data-checkout-map]');
    const map = JSON.parse(mapEl?.textContent || '{}');
    const token = mapEl?.getAttribute('data-paddle-token') || '';
    for (let i = 0; i < 40 && !(window as any).Paddle; i++) await new Promise((r) => setTimeout(r, 250));
    const P = (window as any).Paddle;
    if (!P || !token) return { error: 'Paddle.js did not load on the home page (or the client token is missing)', rows: [] };
    try { if (!P.Initialized) P.Initialize({ token }); } catch {}
    for (let i = 0; i < 40 && !P.Initialized; i++) await new Promise((r) => setTimeout(r, 250));
    if (!P.Initialized) return { error: 'Paddle.js loaded but never finished Initialize with the site token', rows: [] };
    const rows: Rec[] = [];
    const now = Date.now();
    for (const [slug, priceId] of Object.entries(map) as [string, string][]) {
      const item = cat[slug];
      if (!item) { rows.push({ slug, priceId, problem: 'in the checkout map but not in the cart catalogue' }); continue; }
      if (item.until && item.until < now) continue; // a sale item after its end date
      const expected = Number(item.price) + (control && slug === Object.keys(map)[0] ? 1 : 0);
      try {
        const res = await P.PricePreview({ items: [{ priceId, quantity: 1 }], address: { countryCode: 'US' } });
        const li = res?.data?.details?.lineItems?.[0];
        // the list price (before tax and before any code): what the site's buy key and cart show
        const unit = li?.price?.unitPrice;
        const paddle = unit ? Number(unit.amount) / 100 : NaN;
        const shown = unit ? `$${paddle} ${unit.currencyCode}` : '';
        const currency = unit?.currencyCode ?? res?.data?.currencyCode;
        if (li?.price?.status && li.price.status !== 'active') { rows.push({ slug, priceId, site: expected, problem: `the Paddle price is ${li.price.status}, not active` }); continue; }
        rows.push({ slug, priceId, site: expected, paddle, currency, shown,
          problem: currency && currency !== 'USD' ? `Paddle answered in ${currency}, not USD` : paddle !== expected ? `the site charges $${expected}, Paddle charges ${shown || '(nothing)'}` : '' });
      } catch (e: any) {
        rows.push({ slug, priceId, site: expected, problem: `Paddle does not know this price id (${String(e?.message || e).slice(0, 120)})` });
      }
    }
    return { rows };
  }, { control: CONTROL });
  const problems = [
    ...(result.error ? [result.error] : []),
    ...result.rows.filter((r: Rec) => r.problem).map((r: Rec) => `${r.slug} (${r.priceId}): ${r.problem}`),
  ];
  save('prices', 'all', { kind: 'prices', rows: result.rows, problems });
  expect(problems).toEqual([]);
});

test('download links (worker board)', async ({ request }, info) => {
  test.skip(info.project.name !== 'laptop', 'checked once');
  const url = 'https://revlimiter-license.revaudio.workers.dev/health/builds';
  const r = await request.get(url).catch(() => null);
  const status = r ? r.status() : 0;
  let board: unknown = null;
  try { board = r ? await r.json() : null; } catch {}
  const problems = status === 200 ? [] : [`the download-link board answers ${status || 'nothing'} (503 = a download link is BROKEN)`];
  save('downloads', 'all', { kind: 'downloads', url, status, board, problems });
  expect(problems).toEqual([]);
});
