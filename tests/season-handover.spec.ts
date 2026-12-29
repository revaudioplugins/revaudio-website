import { test, expect, type Page } from '@playwright/test';
import { christmas, newYear } from '../src/data/season';

// The seasons switch by the visitor's clock, nobody pushes at midnight: Christmas until its end, New Year's from that
// same second, nothing after Jan 3 00:00 PT. On a fresh load and with the page left open.
// setSystemTime, not setFixedTime: GSAP's ticker reads the clock (see sale-bundle-tv.spec.ts).
const at = (iso: string, plus = 0) => new Date(Date.parse(iso) + plus);

async function open(page: Page, when: Date, path = '/about/') {
  await page.route(/cloudflareinsights/, (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
  await page.addInitScript(() => {
    try { localStorage.setItem('ra-cookie-consent', 'declined'); localStorage.setItem('ra-welcome10', String(Date.now())); } catch {}
  });
  await page.clock.setSystemTime(when);
  await page.goto(path);
}
const season = (page: Page) => page.evaluate(() => document.documentElement.dataset.season ?? '');

test('New Year\'s starts the second Christmas ends, and ends Jan 3 00:00 Pacific', () => {
  expect(newYear.start).toBe(christmas.end);
  expect(at(newYear.end).toISOString()).toBe('2027-01-03T08:00:00.000Z');
});

for (const [name, when, want] of [
  ['a minute before Christmas ends', at(christmas.end, -60e3), 'xmas'],
  ['a second after Christmas ends', at(christmas.end, 1000), 'newyear'],
  ['a minute before New Year\'s ends', at(newYear.end, -60e3), 'newyear'],
  ['a second after New Year\'s ends', at(newYear.end, 1000), ''],
] as const) {
  test(`${name}: a fresh page`, async ({ page }) => {
    await open(page, when);
    await page.waitForTimeout(1500); // past the strips' own clocks
    expect(await season(page)).toBe(want);
    await expect(page.locator('[data-xmas-strip]')).toBeVisible({ visible: want === 'xmas' });
    await expect(page.locator('[data-ny-strip]')).toBeVisible({ visible: want === 'newyear' });
  });
}

test('the page left open over both midnights changes in place', async ({ page }) => {
  await open(page, at(christmas.end, -60e3));
  await expect.poll(() => season(page)).toBe('xmas');
  await page.clock.setSystemTime(at(christmas.end, 1000));
  await expect.poll(() => season(page)).toBe('newyear');
  await page.waitForTimeout(2200); // the two clocks must not fight over it
  expect(await season(page)).toBe('newyear');
  await expect(page.locator('[data-ny-code]')).toHaveText(new RegExp(newYear.code));
  await page.clock.setSystemTime(at(newYear.end, 1000));
  await expect.poll(() => season(page)).toBe('');
});

test('the TV wears the New Year\'s cabinet', async ({ page }) => {
  await open(page, at(newYear.start, 3600e3), '/plugins/');
  await expect(page.locator('[data-wordwall]')).toHaveAttribute('data-ww-frame', '5');
});
