// A customer's browser on the real shop: one page at a time, with a cart in it before it opens, and nothing fetched
// from outside this machine.
import { existsSync } from 'node:fs';
import { chromium, firefox, webkit } from '@playwright/test';

import { lineOf } from '../../tools/storefront/real/visitor.mjs';
import { ARABIC, beigeLarge, ITEM } from './behind.mjs';

const KEPT = '/opt/pw-browsers/chromium'; // the browser of the cloud sessions; everywhere else Playwright's own
const ENGINES = { chromium, firefox, webkit };

/** The start of each language's addresses. */
export const LANGS = { en: '', ar: '/ar' };

/** The browser: Chrome's engine, or the one SHOP_ENGINE names. */
export function launched() {
  const name = process.env.SHOP_ENGINE ?? 'chromium';
  return ENGINES[name].launch(name === 'chromium' && existsSync(KEPT) ? { executablePath: KEPT } : {});
}

/** The lamp and the vase with its choices, as a page in this language keeps them. */
export function cartIn(lang) {
  const own = lang === 'ar' ? ARABIC : 0;
  const choice = { ...beigeLarge, variation: beigeLarge.variation + own * 10 };
  return [lineOf(ITEM.lamp + own), lineOf(ITEM.vase + own, 1, choice)];
}

/** A page of the shop, open and still, on a screen of this size. Its context is the caller's to close. */
export async function opened({ browser, shop, width, height = 900, path, cart = [] }) {
  const context = await browser.newContext({ viewport: { width, height }, timezoneId: 'Africa/Cairo' });
  await context.addInitScript((lines) => localStorage.setItem('sf:cart', JSON.stringify(lines)), cart);
  const page = await context.newPage();
  await page.route((url) => !url.href.startsWith(shop.url), (route) => route.abort());
  await page.goto(shop.url + path, { waitUntil: 'networkidle' }); // the sum of the cart has come, and is drawn
  return page;
}
