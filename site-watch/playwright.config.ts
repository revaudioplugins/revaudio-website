import { defineConfig, devices } from '@playwright/test';

// Site watch: the LIVE site (https://revaudio.net), not a local build. Run:
//   npx playwright test -c site-watch/playwright.config.ts
// Results land in site-watch/out/ (git-ignored); site-watch/report.mjs turns them into the email.
export default defineConfig({
  testDir: '.',
  testMatch: /live\.spec\.ts$/,
  outputDir: './out/test-results',
  fullyParallel: true,
  workers: process.env.CI ? 4 : 3,
  retries: 1, // one retry: a live network blip must not mail anyone
  timeout: 90_000,
  reporter: [['list'], ['json', { outputFile: './out/playwright.json' }]],
  use: {
    baseURL: process.env.SITEWATCH_BASE || 'https://revaudio.net',
    trace: 'off',
    serviceWorkers: 'block',
  },
  projects: [
    // Dan's laptop: Chrome at 100% = 1312x734 (measured on his MacBook)
    { name: 'laptop', use: { ...devices['Desktop Chrome'], viewport: { width: 1312, height: 734 } } },
    // A real iPhone engine (WebKit) at an iPhone size
    { name: 'phone', use: { ...devices['iPhone 14 Pro'] } },
  ],
});
