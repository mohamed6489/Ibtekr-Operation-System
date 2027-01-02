// Every kind of page, in both languages, on every screen people hold (tests/looks/every-width.mjs). GitHub runs it in
// three engines: Chrome's here, and with SHOP_ENGINE=webkit and SHOP_ENGINE=firefox the ones of Safari and Firefox.
// The pages with a cart in them are walked the same way on the real shop (tests/real/widths.real.mjs).
import { expect, test } from '@playwright/test';
import { brokenOn, SCREENS, TURNS } from '../looks/every-width.mjs';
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
  '/imagine/',
  '/no-such-page/',
];
const IN = { en: '', ar: '/ar' };
const openShop = useShop();

/** Opens a page, and waits for what «imagine» draws after it. */
async function open(page, path) {
  await openShop(page, path);
  if (!path.endsWith('/imagine/')) return;
  await page.waitForFunction(() =>
    document.querySelector('#ibtekr-imagine')?.shadowRoot?.querySelector('main, section, button')
  );
}

/** What is broken on a page now, each with the screen before it. */
const brokenAt = async (page, [name, width]) => (await brokenOn(page)).map((one) => `${name} (${width}): ${one}`);

for (const path of PAGES) {
  for (const [lang, home] of Object.entries(IN)) {
    test(`${path} in ${lang} holds on every screen`, async ({ page }) => {
      test.setTimeout(90_000);
      const broken = [];
      for (const screen of SCREENS) {
        const [, width, height] = screen;
        await page.setViewportSize({ width, height });
        await open(page, home + path);
        broken.push(...await brokenAt(page, screen));
      }
      expect(broken).toEqual([]);
    });
  }
}

// a phone keeps the page as it was laid out first, and a desk with a narrow window does not: isMobile is what shows it.
// Firefox has no such phone
if (ENGINE !== 'firefox') {
  test.describe('turned while it is open', () => {
    test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    for (const path of PAGES) {
      for (const [lang, home] of Object.entries(IN)) {
        test(`${path} in ${lang} holds when the phone is turned, and turned back`, async ({ page }) => {
          await open(page, home + path);
          const broken = [];
          for (const turn of TURNS) {
            const [, width, height] = turn;
            await page.setViewportSize({ width, height });
            broken.push(...await brokenAt(page, turn));
          }
          expect(broken).toEqual([]);
        });
      }
    }
  });
}
