import { test, expect, type Page } from '@playwright/test';
import { christmas } from '../src/data/season';
import { salePhases, saleBundle } from '../src/data/sale';
import { plugins } from '../src/data/plugins';

// The cart's foot during a season's code (Dan's pick C, 2026-12-20): the subtotal stays the full price, set
// small; Gil's sentence names the code; a row of its own, "You pay", carries the price after the code as the
// big number. Shown exactly when the sentence is: a season is live and its code takes something off (the
// bundle has its own price, so a cart of only the bundle shows today's foot). Off a season the foot is today's.
// setSystemTime, not setFixedTime: GSAP's ticker reads the clock (see sale-bundle-tv.spec.ts).

const mid = (a: string, b: string) => new Date((Date.parse(a) + Date.parse(b)) / 2);
const XMAS = mid(christmas.start, christmas.end);
const AFTER = new Date(Date.parse(christmas.end) + 14 * 86400e3);
// The bundle lives in the cart only until the last Black Friday phase ends (sale.ts saleBundle.until):
// its cases run inside Cyber Monday, a season of the same kind (seasonCodes in Cart.astro).
const CM = salePhases[salePhases.length - 1];
const IN_CM = mid(CM.start, CM.end);

const price = (slug: string) => {
  const p = plugins.find((x) => x.slug === slug)!;
  return p.introPriceUsd ?? p.regularPriceUsd ?? 0;
};
const money = (v: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 }).format(v);
const after = (full: number, pct: number) => Math.round((full - full * pct / 100) * 100) / 100;

async function open(page: Page, at: Date, cart: string[], path = '/plugins/?cart=open') {
  await page.route(/cloudflareinsights/, (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
  await page.addInitScript((slugs) => {
    try {
      localStorage.setItem('ra-cookie-consent', 'declined');
      localStorage.setItem('ra-welcome10', String(Date.now()));
      localStorage.setItem('revaudio_cart_v2', JSON.stringify(slugs.map((slug) => ({ slug }))));
    } catch {}
  }, cart);
  await page.clock.setSystemTime(at);
  await page.goto(path);
  await expect(page.locator('[data-cart-drawer]')).toHaveAttribute('open', '');
  await expect(page.locator('[data-cart-foot]')).toBeVisible();
}

const foot = (page: Page) => page.locator('[data-cart-foot]');
const row = (page: Page) => page.locator('[data-cart-foot] [data-cart-pay]');
const sentence = (page: Page) => page.locator('[data-cart-foot] [data-cart-season]');
const subtotal = (page: Page) => page.locator('[data-cart-foot] [data-cart-subtotal]');
// the subtotal's size in rem: 1.65 today, 1 while the "You pay" row carries the big number
const subRem = (page: Page) => subtotal(page).evaluate((el) =>
  Math.round(parseFloat(getComputedStyle(el).fontSize) / parseFloat(getComputedStyle(document.documentElement).fontSize) * 100) / 100);
const youPays = (page: Page) => foot(page).evaluate((el) => (el.innerText.match(/You pay/g) || []).length);

async function expectRow(page: Page, sub: number, pay: number) {
  await expect(row(page)).toBeVisible();
  await expect(row(page)).toContainText('You pay');
  await expect(row(page)).toContainText(money(pay));
  await expect(subtotal(page)).toHaveText(money(sub));
  expect(await subRem(page)).toBe(1);
  await expect(sentence(page)).toBeVisible();
  await expect(sentence(page)).not.toContainText('You pay');
  expect(await youPays(page)).toBe(1);
}

async function expectToday(page: Page, sub: number) {
  await expect(row(page)).toHaveCount(1); // the row is in the markup, hidden
  await expect(row(page)).toBeHidden();
  await expect(sentence(page)).toBeHidden();
  await expect(subtotal(page)).toHaveText(money(sub));
  expect(await subRem(page)).toBe(1.65);
  expect(await youPays(page)).toBe(0);
}

test.describe('the cart\'s "You pay" row', () => {
  test('one plugin inside the Christmas sale: the row carries the price after the code', async ({ page }) => {
    await open(page, XMAS, ['revlimiter']);
    const full = price('revlimiter');
    await expectRow(page, full, after(full, christmas.pct));
    await expect(sentence(page)).toHaveText(`${christmas.name}: ${christmas.pct}% off with code ${christmas.code}, applied automatically at payment.`);
  });

  test('only the bundle inside a season: no row, no sentence, today\'s foot', async ({ page }) => {
    await open(page, IN_CM, [saleBundle.slug]);
    await expectToday(page, saleBundle.priceUsd);
  });

  test('a plugin and the bundle inside a season: the row takes the code off the plugin only', async ({ page }) => {
    await open(page, IN_CM, ['revlimiter', saleBundle.slug]);
    const p = price('revlimiter');
    const sub = p + saleBundle.priceUsd;
    await expectRow(page, sub, Math.round((sub - p * CM.pct / 100) * 100) / 100);
  });

  test('a personal ?offer= code inside the Christmas sale: the season wins, its row shows, the offer line hides', async ({ page }) => {
    await open(page, XMAS, [], '/buy/revlimiter/?offer=QATEST1234');
    const full = price('revlimiter');
    await expectRow(page, full, after(full, christmas.pct));
    await expect(page.locator('[data-cart-foot] [data-cart-offer]')).toBeHidden();
  });

  test('a personal ?offer= code after the sale: the offer line, no row, today\'s foot', async ({ page }) => {
    await open(page, AFTER, [], '/buy/revlimiter/?offer=QATEST1234');
    await expectToday(page, price('revlimiter'));
    await expect(page.locator('[data-cart-foot] [data-cart-offer]')).toBeVisible();
    await expect(page.locator('[data-cart-foot] [data-cart-offer]')).toHaveText('Your personal discount on RevLimiter is applied at payment.');
  });

  test('after the sale: no row, the big subtotal', async ({ page }) => {
    await open(page, AFTER, ['revlimiter']);
    await expectToday(page, price('revlimiter'));
  });

  test('the sale ends with the drawer open: a change to the cart takes the row away', async ({ page }) => {
    await open(page, new Date(Date.parse(christmas.end) - 10 * 60e3), ['revlimiter', 'radio-roulette']);
    const both = price('revlimiter') + price('radio-roulette');
    await expectRow(page, both, after(both, christmas.pct));
    await page.clock.setSystemTime(new Date(Date.parse(christmas.end) + 1000));
    await page.locator('[data-cart-items] [data-remove="radio-roulette"]').click();
    await expectToday(page, price('revlimiter'));
  });
});
