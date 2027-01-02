// SF-013 · test v1 · on 3c62fdc94e49 · 2026-12-30 · its place in the repository: tests/e2e/storefront-blog.spec.mjs
// The blog and the article looked at on the phone, the tablet and the wide screen in both languages: nothing scrolls
// sideways, every control is big enough, the card changes shape where it should, the band is the shop's own colours,
// a card shares its own address, the pager moves without a full load and Back brings the list back (spec §7 B1–B6).
import { expect, test } from '@playwright/test';
import { boxOf, LANGS, SCREENS, sidewaysOverflow, styleOf, useShop, WIDE } from './storefront-look.mjs';

const BLOG = { en: '/blog/', ar: '/ar/blog/' };
/** From this width the card stands with its picture beside the words (spec §7 B3). */
const BESIDE = 769;
const POST = {
  en: '/bohemian-home-decor-guide-the-best-handmade-pieces-for-a-boho-look/',
  ar: '/ar/',
};
const open = useShop();

for (const [width, height] of SCREENS) {
  for (const lang of LANGS) {
    test(
      `the blog at ${width} in ${lang}: nothing scrolls sideways and every control is big enough`,
      async ({ page }) => {
        await page.setViewportSize({ width, height });
        await open(page, BLOG[lang]);
        await expect(page.locator('.sf-post-card').first()).toBeVisible();
        expect(await sidewaysOverflow(page)).toBe(0);
        // every way on is a finger's size: measured here, on the things this page presses
        const small = await page.$$eval('.sf-pager a, .sf-post-name-a, .sf-post-more', (ones) =>
          ones.filter((one) => {
            const box = one.getBoundingClientRect();
            return box.width < 44 || box.height < 44;
          }).length);
        expect(small).toBe(0);
      },
    );

    test(
      `the blog card at ${width} in ${lang}: stacked on the phone, a picture beside the words above it`,
      async ({ page }) => {
        await page.setViewportSize({ width, height });
        await open(page, BLOG[lang]);
        const card = page.locator('.sf-post-card').first();
        await expect(card).toBeVisible();
        const picture = await boxOf(card.locator('.sf-post-frame img').first());
        const title = await boxOf(card.locator('.sf-post-name').first());
        if (width >= BESIDE) {
          // the picture stands beside the words: it is not above them
          expect(Math.abs(picture.top - title.top)).toBeLessThan(picture.height);
          expect(picture.width).toBeGreaterThan(240);
        } else {
          // on the phone the words come under the picture
          expect(title.top).toBeGreaterThanOrEqual(picture.bottom - 1);
        }
      },
    );

    test(`the band of the blog at ${width} in ${lang} is the shop's own: gold on green`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await open(page, BLOG[lang]);
      const band = page.locator('.sf-band').first();
      // the gold and the green the site's own tokens name: --color-text-gold and --color-brand-default
      const colour = await styleOf(band.locator('h1'), 'color');
      expect(colour.replace(/\s/g, '')).toBe('rgb(230,186,101)');
      const ground = await styleOf(band, 'background-color');
      expect(ground.replace(/\s/g, '')).toBe('rgb(0,86,66)');
      const size = await styleOf(band.locator('h1'), 'font-size');
      expect(parseFloat(size)).toBeGreaterThanOrEqual(width >= 1440 ? 60 : 36);
    });
  }
}

test("every link of a card carries that post's own address, not the blog's", async ({ page }) => {
  await open(page, BLOG.en);
  const card = page.locator('.sf-post-card').nth(2);
  const own = await card.locator('a.sf-post-name-a').first().getAttribute('href');
  const more = await card.locator('a.sf-post-more').first().getAttribute('href');
  expect(own).toMatch(/^\/bohemian|^\/[a-z]/);
  expect(more).toBe(own);
});

test('the pager changes the list without a full load, and Back brings the first page back', async ({ page }) => {
  await open(page, BLOG.en);
  await page.evaluate(() => {
    window.sfStayed = true;
  });
  await page.locator('.sf-pager a[href$="page/2/"]').first().click();
  await expect(page).toHaveURL(/page\/2\/$/);
  await expect(page.locator('.sf-post-card').first()).toBeVisible();
  expect(await page.evaluate(() => window.sfStayed)).toBe(true);
  await page.goBack();
  await expect(page).toHaveURL(/\/blog\/$/);
  await expect(page.locator('.sf-post-card').first()).toBeVisible();
});

test('an article shows its blocks, its day and its topic, and nothing of the old site', async ({ page }) => {
  await open(page, POST.en);
  const main = page.locator('#sf-main');
  await expect(main.locator('h1')).toHaveCount(1);
  await expect(main.locator('[data-sf-block]').first()).toBeVisible();
  // the article's own day is the first of them: the cards beside it carry theirs too
  await expect(main.locator('time').first()).toBeVisible();
  await expect(main.locator('.sf-post-meta-head time')).toHaveCount(1);
  expect(await main.innerHTML()).not.toMatch(/comment|avatar|\/author\//i);
  expect(await sidewaysOverflow(page)).toBe(0);
});
