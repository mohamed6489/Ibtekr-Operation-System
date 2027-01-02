// Do the browsing pages look as they must? Every piece of tests/looks/browsing.mjs is measured on the phone, the
// tablet and the desk, in both languages. One line for every difference, with where the measure is from. The pages that
// buy are measured on the real shop (tests/real/looks.real.mjs).
import { expect, test } from '@playwright/test';
import { serve } from '../../tools/storefront/serve.mjs';
import { BROWSING } from '../looks/browsing.mjs';
import { WIDTHS, wrongOn } from '../looks/measure.mjs';

const PICTURE =
  `<svg xmlns="http://www.w3.org/2000/svg" width="1050" height="1200"><rect width="100%" height="100%"/></svg>`;
const IS_PICTURE = /\.(png|jpe?g|webp|gif|avif)$/i;

let site;
test.beforeAll(async () => {
  site = await serve(0);
});
test.afterAll(() => site?.close?.());

const VISITS = BROWSING.flatMap(({ paths, ...rest }) => paths.map((path) => ({ path, ...rest })));
for (const { path, of, pieces } of VISITS) {
  for (const width of WIDTHS) {
    test(`${of} · ${path} at ${width} looks as it must`, async ({ page }) => {
      await page.route(
        (url) => IS_PICTURE.test(url.pathname),
        (route) => route.fulfill({ contentType: 'image/svg+xml', body: PICTURE }),
      );
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`http://localhost:${site.port}${path}`, { waitUntil: 'load' });
      const wrong = await wrongOn(page, pieces, width);
      const { scrollWidth, clientWidth } = await page.evaluate(() => document.documentElement);
      expect.soft(scrollWidth, 'the page goes sideways').toBe(clientWidth);
      expect(wrong).toEqual([]);
    });
  }
}
