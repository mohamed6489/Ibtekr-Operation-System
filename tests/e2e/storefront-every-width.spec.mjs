// Every kind of page, in both languages, on every screen people hold (tests/looks/every-width.mjs). GitHub runs it in
// three engines: Chrome's here, and with SHOP_ENGINE=webkit and SHOP_ENGINE=firefox the ones of Safari and Firefox.
// The pages with a cart in them are walked the same way on the real shop (tests/real/widths.real.mjs).
import { expect, test } from '@playwright/test';
import { brokenOn, SCREENS } from '../looks/every-width.mjs';
import { useShop } from './storefront-look.mjs';

const ENGINE = process.env.SHOP_ENGINE;
if (ENGINE) test.use({ browserName: ENGINE, launchOptions: {} });

const PAGES = [
  '/',
  '/shop/',
  '/?s=lamp&post_type=product',
  '/product/1-bar-stool-2/',
  '/blog/',
  '/how-to-style-your-living-room-with-macrame-wall-decor/',
  '/about-us/',
  '/wishlist/',
  '/login/',
  '/order-tracking/',
  '/no-such-page/',
];
const IN = { en: '', ar: '/ar' };
const open = useShop();

for (const path of PAGES) {
  for (const [lang, home] of Object.entries(IN)) {
    test(`${path} in ${lang} holds on every screen`, async ({ page }) => {
      test.setTimeout(90_000);
      const broken = [];
      for (const [name, width, height] of SCREENS) {
        await page.setViewportSize({ width, height });
        await open(page, home + path);
        broken.push(...(await brokenOn(page)).map((one) => `${name} (${width}): ${one}`));
      }
      expect(broken).toEqual([]);
    });
  }
}
