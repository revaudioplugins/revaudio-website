import { test, expect, type Page } from '@playwright/test';
import { salePhases, saleBundle } from '../src/data/sale';

// The bundle on the TV (Dan's pick A, 2026-11-25; every day since 2026-12-20, $99): /plugins opens on ALL like any
// day (Yoni 2026-11-30), BUNDLES shows the bundle's own page, and its button puts the bundle in the cart, on the
// sale's days and off them. This runs the real date path on the built site (the ?sale= preview is dev only).
// setSystemTime, not setFixedTime: GSAP's ticker reads Date.now, so a frozen clock freezes every channel change.

const mid = (a: string, b: string) => new Date((Date.parse(a) + Date.parse(b)) / 2);
const last = salePhases[salePhases.length - 1];

const tv = (page: Page) => page.evaluate(() => ({
  pressed: [...document.querySelectorAll<HTMLElement>('.ww-cat[aria-pressed="true"]')].map((b) => b.dataset.wwCat),
  on: document.querySelector<HTMLElement>('[data-wordwall]')?.dataset.wwOn,
}));

async function open(page: Page, at: Date) {
  // the Cloudflare beacon is never reached: an empty script answers (JSON parsed as JS would be a page error)
  await page.route(/cloudflareinsights/, (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
  // a returning customer: the welcome pop-up's timer would otherwise land on the button (mobile Safari)
  await page.addInitScript(() => { try { localStorage.setItem('ra-welcome10', 'customer'); } catch {} });
  await page.clock.setSystemTime(at);
  await page.goto('/plugins/');
  const decline = page.getByRole('button', { name: 'Decline' }); // the cookie bar, off the button
  if (await decline.isVisible().catch(() => false)) await decline.click();
}

// the BUNDLES tab alone shows the bundle's own page (Yoni 2026-11-30)
async function pickBundle(page: Page) {
  await page.locator('[data-ww-cat="bundles"]').click();
  await expect.poll(() => tv(page)).toMatchObject({ pressed: ['bundles'], on: 'bundle' });
}

const days = [
  ...salePhases.map((ph) => ({ name: ph.name, at: mid(ph.start, ph.end) })),
  { name: 'after the sale', at: new Date(Date.parse(last.end) + 30 * 86400e3) },
];

test.describe('the bundle on the TV', () => {
  for (const day of days) {
    test(`${day.name}: /plugins opens on ALL, and "Add all" puts the bundle in the cart`, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await open(page, day.at);
      await expect.poll(() => tv(page)).toMatchObject({ pressed: ['all'] });
      expect((await tv(page)).on).not.toBe('bundle');
      await pickBundle(page);
      await expect(page.locator('[data-ww-panel="bundle"] .ww-price')).toHaveText(`$${saleBundle.priceUsd}`);
      const add = page.locator('[data-ww-panel="bundle"] [data-add-to-cart][data-slug="bundle"]');
      await expect(add).toBeVisible();
      await add.click();
      await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('revaudio_cart_v2') || '[]').map((i: { slug: string }) => i.slug)))
        .toEqual(['bundle']);
      expect(errors, 'page errors').toEqual([]);
    });
  }

  test('a bundle left in the cart stays there after a reload', async ({ page }) => {
    await open(page, days[days.length - 1].at);
    await pickBundle(page);
    await page.locator('[data-ww-panel="bundle"] [data-add-to-cart][data-slug="bundle"]').click();
    await page.reload();
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('revaudio_cart_v2') || '[]').map((i: { slug: string }) => i.slug)))
      .toEqual(['bundle']);
  });
});
