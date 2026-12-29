import './e2e/clock.mjs'; // the e2e clock moved off a month's first and last days, in every worker before any spec (e2e/clock.mjs)
import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';
const baseURL = 'http://localhost:4173';
// Cloud sandbox only: its pre-installed Chromium (/opt/pw-browsers) is an older build than this Playwright expects.
// Elsewhere the path doesn't exist and Playwright uses its own downloaded browser.
const sandboxChromium = '/opt/pw-browsers/chromium';
const launchOptions = existsSync(sandboxChromium) ? { executablePath: sandboxChromium } : {};
// http-server 14.1.1 trips Node's DEP0066 warning on every run; silence just that one.
const serverEnv = { NODE_OPTIONS: [process.env.NODE_OPTIONS, '--disable-warning=DEP0066'].filter(Boolean).join(' ') };
const use = { ...devices['Desktop Chrome'], launchOptions };
// The specs that walk every page of the system: a third of the run's time in 4% of its tests. A project of their own, so that CI
// gives them parts of their own (.github/workflows/ci.yml); a run on a machine («npm run e2e», or a spec by its name) is as before.
const WALKS = /(ui-rhythm|teach-map|teacher-tours|touch-targets|layer-keys)[^/]*\.spec\.mjs$/;
export default defineConfig({
  testDir: 'e2e',
  reporter: 'list',
  webServer: { command: 'npm run serve', url: baseURL, reuseExistingServer: true, env: serverEnv },
  // the page's zone is the team's: IBOrders.today() and every local date of the page go by the browser's clock, and the app counts
  // its days in Cairo — on a runner in UTC the page was a day behind itself from 22:00Z to midnight (e2e/cairo.mjs)
  use: { baseURL, locale: 'ar-EG', timezoneId: 'Africa/Cairo' },
  projects: [
    { name: 'chromium', testIgnore: WALKS, use },
    { name: 'walks', testMatch: WALKS, use },
  ],
});
