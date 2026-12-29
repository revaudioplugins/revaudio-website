import { test, expect, type Page } from '@playwright/test';

// The trial plate (TrialPlates.astro, #trial) on a phone: the page the paid
// ads open. (a) An empty press on "Get it" must show itself: the plate's top
// comes to just under the sticky top bars with the error line and the key on
// screen, the field takes focus, and nothing is sent or reported (card 20,
// 2026-12-17).
// (b) A real address sends one register call and reports the conversion once.
// The register endpoint is mocked: a suite must never register real trials.
// The Meta / Google tags exist on the live page only after the visitor accepts
// cookies; here both are stubs that count their calls, set before any page
// script runs, so the reporting is reached with the cookie box declined.

// A day outside every sale and one inside the Christmas sale (its strip adds a
// second sticky bar above the nav). setSystemTime, not setFixedTime: Lenis
// runs on GSAP's ticker, which reads the clock, so a frozen clock freezes the
// smooth scroll (see sale-bundle-tv.spec.ts).
const DAYS = [
  { name: 'a plain day', at: '2027-03-10T12:00:00Z' },
  { name: 'the Christmas sale', at: '2026-12-20T12:00:00Z' },
  { name: 'the New Year\'s sale', at: '2027-01-01T12:00:00Z' },
];

type Call = unknown[];

async function open(page: Page, at: string) {
  // the Cloudflare beacon is never reached: an empty script answers
  await page.route(/cloudflareinsights/, (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
  await page.addInitScript(() => {
    try {
      localStorage.setItem('ra-cookie-consent', 'declined');
      localStorage.setItem('ra-welcome10', String(Date.now()));
    } catch {}
    const w = window as unknown as { __calls: unknown[][]; fbq: unknown; gtag: unknown };
    w.__calls = [];
    w.fbq = (...a: unknown[]) => { w.__calls.push(['fbq', ...a.slice(0, 2)]); };
    w.gtag = (...a: unknown[]) => { w.__calls.push(['gtag', ...a.slice(0, 2)]); };
  });
  await page.clock.setSystemTime(new Date(at));
  await page.goto('/revlimiter/');
  await expect(page.locator('#trial [data-tp-email]')).toBeAttached();
}

const calls = (page: Page) => page.evaluate(() => (window as unknown as { __calls: Call[] }).__calls.slice());

// the form's box against the clear area: below the sticky top bars, above the bottom edge
const view = (page: Page) => page.evaluate(() => {
  const top = document.querySelector('[data-site-nav]')!.getBoundingClientRect().bottom;
  const f = document.querySelector('#tp-form')!.getBoundingClientRect();
  const e = document.querySelector('#trial [data-tp-err]')!.getBoundingClientRect();
  const k = document.querySelector('#trial .get-btn')!.getBoundingClientRect();
  return { top, formTop: f.top, formBottom: f.bottom, errTop: e.top, errBottom: e.bottom, keyTop: k.top, keyBottom: k.bottom, vh: innerHeight };
});

test.describe('the trial plate on a phone', () => {
  test.use({ viewport: { width: 402, height: 714 }, hasTouch: true, isMobile: true });

  for (const day of DAYS) {
    test(`${day.name}: an empty press shows the plate and sends nothing`, async ({ page }) => {
      const register: string[] = [];
      page.on('request', (r) => { if (r.url().includes('/download/register')) register.push(r.method()); });
      await open(page, day.at);

      // start with the plate half under the top bars (the "Get it" key stays on screen)
      await page.evaluate(() => {
        const top = document.querySelector('[data-site-nav]')!.getBoundingClientRect().bottom;
        const f = document.querySelector('#tp-form')!;
        window.scrollTo(0, Math.round(f.getBoundingClientRect().top + scrollY - (top - 80)));
      });
      await expect.poll(async () => { const v = await view(page); return v.formTop < v.top; }).toBe(true);
      // The headlines above the plate rise word by word once scrolled past (splittext.ts), then revert to
      // plain text, ~7px shorter each: wait until every one above the plate has reverted, so the plate is
      // where the visitor sees it before the press (the component re-checks on arrival for a revert mid-glide)
      await expect.poll(() => page.evaluate(() => {
        const formTop = document.querySelector('#tp-form')!.getBoundingClientRect().top;
        return [...document.querySelectorAll('[data-split]')]
          .filter((h) => h.getBoundingClientRect().top < formTop && h.childElementCount > 0).length;
      }), { message: 'the headlines above the plate have finished their reveal' }).toBe(0);
      const before = (await calls(page)).length;

      await page.locator('#trial .get-btn').tap();

      await expect(page.locator('[data-tp-err]')).toHaveText(/doesn.t look like an email/);
      await expect(page.locator('#trial [data-tp-email]')).toBeFocused();
      // the plate's top lands just under the bars; at 402x714 the error line and "Get it" are on screen with it
      await expect.poll(async () => {
        const v = await view(page);
        return Math.round(v.formTop - v.top);
      }, { message: 'the plate top ends 0-24px under the top bars' }).toBeGreaterThanOrEqual(0);
      await expect.poll(async () => {
        const v = await view(page);
        return Math.round(v.formTop - v.top);
      }, { message: 'the plate top ends 0-24px under the top bars' }).toBeLessThanOrEqual(24);
      const v = await view(page);
      expect(v.errTop >= 0 && v.errBottom <= v.vh, 'the error line is on screen').toBe(true);
      expect(v.keyTop >= 0 && v.keyBottom <= v.vh, '"Get it" is fully on screen').toBe(true);
      await page.waitForTimeout(300);
      expect(register, 'no register request').toEqual([]);
      expect((await calls(page)).slice(before), 'no fbq / gtag call').toEqual([]);
    });
  }

  test('a valid address sends one register call and reports the conversion once', async ({ page }) => {
    const posts: string[] = [];
    // cross-origin worker: the real one answers the CORS preflight too
    await page.route('**/download/register', (route) => {
      const headers = {
        'access-control-allow-origin': '*',
        'access-control-allow-methods': 'POST',
        'access-control-allow-headers': 'content-type',
      };
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
      posts.push(route.request().postData() ?? '');
      return route.fulfill({ status: 200, contentType: 'application/json', headers, body: JSON.stringify({ ok: true }) });
    });
    await open(page, DAYS[0].at);
    const before = (await calls(page)).length;

    await page.locator('#trial [data-tp-email]').fill('qa@example.invalid');
    await page.locator('#trial .get-btn').tap();

    await expect(page.locator('#trial')).toHaveClass(/issued/);
    await page.waitForTimeout(300);
    expect(posts).toHaveLength(1);
    expect(JSON.parse(posts[0])).toEqual({ email: 'qa@example.invalid', plugin: 'revlimiter' });
    const fired = (await calls(page)).slice(before);
    expect(fired.filter((c) => c[0] === 'fbq')).toEqual([['fbq', 'track', 'StartTrial']]);
    expect(fired.filter((c) => c[0] === 'gtag')).toEqual([['gtag', 'event', 'conversion']]);
  });
});
