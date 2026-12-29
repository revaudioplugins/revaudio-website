import { test, expect, type Page } from '@playwright/test';
import { christmas, newYear, seasons } from '../src/data/season';
import { saleBundle } from '../src/data/sale';
import { plugins } from '../src/data/plugins';

// The cart's foot during a season's code (Dan's pick C, 2026-12-20): the subtotal stays the full price, set
// small; Gil's sentence names the code; a row of its own, "You pay", carries the price after the code as the
// big number. Shown exactly when the sentence is: a season is live and its code takes something off. The code takes
// its cut off the bundle too (Gil 2026-12-20). Off a season the foot is today's.
// setSystemTime, not setFixedTime: GSAP's ticker reads the clock (see sale-bundle-tv.spec.ts).

const mid = (a: string, b: string) => new Date((Date.parse(a) + Date.parse(b)) / 2);
const XMAS = mid(christmas.start, christmas.end);
const NEW_YEAR = mid(newYear.start, newYear.end);
const LAST = seasons[seasons.length - 1];
const AFTER = new Date(Date.parse(LAST.end) + 14 * 86400e3);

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
// a colour token as this page resolves it (high-contrast mode gives the tokens other values)
const tokenColor = (page: Page, token: string) => page.evaluate((t) => {
  const probe = document.createElement('span');
  probe.style.color = `var(${t})`;
  document.body.appendChild(probe);
  const c = getComputedStyle(probe).color;
  probe.remove();
  return c;
}, token);

async function expectRow(page: Page, sub: number, pay: number) {
  await expect(row(page)).toBeVisible();
  await expect(row(page)).toContainText('You pay');
  await expect(row(page)).toContainText(money(pay));
  await expect(subtotal(page)).toHaveText(money(sub));
  expect(await subRem(page)).toBe(1);
  // Dan's note (2026-12-20): the subtotal is struck through, the price before the code
  await expect(subtotal(page)).toHaveCSS('text-decoration-line', /line-through/);
  // and dimmed like the site's other old prices, in --fg-dim (--fg-faint misses 4.5:1 on the drawer's gradient)
  await expect(subtotal(page)).toHaveCSS('color', await tokenColor(page, '--fg-dim'));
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
  await expect(subtotal(page)).toHaveCSS('text-decoration-line', 'none');
  await expect(subtotal(page)).not.toHaveCSS('color', await tokenColor(page, '--fg-dim'));
  expect(await youPays(page)).toBe(0);
}

test.describe('the cart\'s "You pay" row', () => {
  test('one plugin inside the Christmas sale: the row carries the price after the code', async ({ page }) => {
    await open(page, XMAS, ['revlimiter']);
    const full = price('revlimiter');
    await expectRow(page, full, after(full, christmas.pct));
    await expect(sentence(page)).toHaveText(`${christmas.name}: ${christmas.pct}% off with code ${christmas.code}, applied automatically at payment.`);
  });

  test('one plugin inside the New Year\'s sale: the row and the sentence carry its own code', async ({ page }) => {
    await open(page, NEW_YEAR, ['revlimiter']);
    const full = price('revlimiter');
    await expectRow(page, full, after(full, newYear.pct));
    await expect(sentence(page)).toHaveText(`${newYear.name}: ${newYear.pct}% off with code ${newYear.code}, applied automatically at payment.`);
  });

  test('only the bundle inside the sale: the row takes the code off the bundle', async ({ page }) => {
    await open(page, XMAS, [saleBundle.slug]);
    await expectRow(page, saleBundle.priceUsd, after(saleBundle.priceUsd, christmas.pct));
  });

  test('a plugin and the bundle inside the sale: the row takes the code off both', async ({ page }) => {
    await open(page, XMAS, ['revlimiter', saleBundle.slug]);
    const sub = price('revlimiter') + saleBundle.priceUsd;
    await expectRow(page, sub, after(sub, christmas.pct));
  });

  test('only the bundle after the sale: no row, today\'s foot', async ({ page }) => {
    await open(page, AFTER, [saleBundle.slug]);
    await expectToday(page, saleBundle.priceUsd);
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

  // The "You pay" row makes the foot taller. In a short window (Dan's own Safari, 1141x636) the helper line
  // "Next, enter your details..." gives its room back, so "Continue to payment" stays whole at open, as today.
  // A tall window and a cart off a season keep the helper line. Viewport set before the page loads (the
  // mobile-safari project's own 393x660 is a short window).
  const helper = (page: Page) => page.locator('[data-cart-foot] .cd-next');
  const keyInsideScrollArea = (page: Page) => page.evaluate(() => {
    const d = document.querySelector('[data-cart-drawer]')!;
    const body = d.querySelector('.cd-body')!;
    const b = body.getBoundingClientRect();
    const k = d.querySelector('[data-checkout]')!.getBoundingClientRect();
    return body.scrollTop === 0 && k.top >= b.top && k.bottom <= Math.min(innerHeight, b.bottom);
  });

  test('a short window in the sale: the helper line steps aside and "Continue to payment" is whole at open', async ({ page }) => {
    await page.setViewportSize({ width: 1141, height: 636 });
    await open(page, XMAS, ['revlimiter']);
    await expect(row(page)).toBeVisible();
    await expect(helper(page)).toBeHidden();
    await expect.poll(() => keyInsideScrollArea(page)).toBe(true);
  });

  test('the same short window after the sale: today\'s foot, helper line included', async ({ page }) => {
    await page.setViewportSize({ width: 1141, height: 636 });
    await open(page, AFTER, ['revlimiter']);
    await expectToday(page, price('revlimiter'));
    await expect(helper(page)).toBeVisible();
    await expect(helper(page)).toHaveText('Next, enter your details and choose a payment method.');
  });

  test('a tall window in the sale: the row and the helper line both show', async ({ page }) => {
    await page.setViewportSize({ width: 1312, height: 734 });
    await open(page, XMAS, ['revlimiter']);
    await expect(row(page)).toBeVisible();
    await expect(helper(page)).toBeVisible();
  });

  test('the sale ends with the drawer open: a change to the cart takes the row away', async ({ page }) => {
    await open(page, new Date(Date.parse(LAST.end) - 10 * 60e3), ['revlimiter', 'radio-roulette']);
    const both = price('revlimiter') + price('radio-roulette');
    await expectRow(page, both, after(both, LAST.pct));
    await page.clock.setSystemTime(new Date(Date.parse(LAST.end) + 1000));
    await page.locator('[data-cart-items] [data-remove="radio-roulette"]').click();
    await expectToday(page, price('revlimiter'));
  });
});
