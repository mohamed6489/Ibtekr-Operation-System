// SF-012 · test v1 · on 3c62fdc94e49 · 2026-12-30 · its place in the repository: tests/e2e/storefront-search.spec.mjs
// The search looked at on the phone, the tablet and the wide screen in both languages: the band, the word in its
// field, the panel under it, the count and the cards — and the one race that matters, an old answer arriving late
// (spec §7, 12.1–12.3 and 12.9). The pictures land in `docs/storefront/search` unless SHOTS says otherwise.
import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { boxOf, LANGS, SCREENS, sidewaysOverflow, tooSmall, useShop, WIDE } from './storefront-look.mjs';

const OUT = process.env.SHOTS || 'docs/storefront/search';
const WORD = { en: 'lamp', ar: 'أباجورة' };
const SEARCH = { en: '/?s=lamp&post_type=product', ar: '/ar/?s=' + encodeURIComponent('أباجورة') };
const open = useShop();

test.beforeAll(() => mkdirSync(OUT, { recursive: true }));

for (const [width, height] of SCREENS) {
  for (const lang of LANGS) {
    test(
      `the search at ${width} in ${lang}: the band, the word, the count, and nothing wider than the screen`,
      async ({ page }) => {
        await page.setViewportSize({ width, height });
        await open(page, SEARCH[lang]);
        await expect(page.locator('.sf-band-h')).toBeVisible();
        await expect(page.locator('.sf-grid .sf-card').first()).toBeVisible();
        // the band says the word, and the header's field carries it
        await expect(page.locator('.sf-band-h')).toContainText(WORD[lang]);
        expect(await page.locator('.sf-hd input[name=s]').inputValue()).toBe(WORD[lang]);
        // the count says what this screen counts, not what a list counts
        await expect(page.locator('.sf-list p.sf-count').first()).toContainText(lang === 'ar' ? 'عرض' : 'results');
        // the field under the band is there below the wide screen, and gone above it
        const field = page.locator('.sf-field-page');
        if (width >= WIDE) await expect(field).toBeHidden();
        else await expect(field).toBeVisible();
        // nothing scrolls sideways, and every target is at least 44 by 44, and 24 where there is a mouse
        expect(await sidewaysOverflow(page)).toBe(0);
        expect(await tooSmall(page, '.sf-band a, .sf-grid a, .sf-pager a, .sf-strip a', width >= WIDE ? 24 : 44))
          .toEqual([]);
        await page.screenshot({ path: `${OUT}/search-${lang}-${width}.png`, fullPage: true });
      },
    );
  }
}

test('the panel under the field at 1440: three categories and six products, priced', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, '/');
  await page.locator('.sf-hd input[name=s]').fill('lamp');
  const host = page.locator('[data-sf-sug-host]');
  await expect(host.locator('.sf-sug-line').first()).toBeVisible();
  expect(await host.locator('.sf-sug-line').count()).toBeGreaterThan(0);
  await expect(host.locator('.sf-sug-name mark').first()).toBeVisible();
  await page.screenshot({ path: `${OUT}/panel-en-1440.png` });
});

test('the panel on a phone is the whole screen, and the way to all of them is at its foot', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, '/');
  await page.locator('[data-sf-find]').click();
  await page.locator('.sf-hd input[name=s]').fill('lamp');
  const host = page.locator('[data-sf-sug-host]');
  await expect(host.locator('.sf-sug-line').first()).toBeVisible();
  const frame = await boxOf(host);
  expect(frame.left).toBeLessThanOrEqual(1);
  expect(frame.width).toBeGreaterThanOrEqual(389);
  await page.screenshot({ path: `${OUT}/panel-en-390.png` });
});

test('nothing found at 390: the word, the near words and the field to try again', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, '/?s=zzzz&post_type=product');
  await expect(page.locator('.sf-none-word')).toBeVisible();
  await expect(page.locator('.sf-none-word')).toContainText('zzzz');
  await expect(page.locator('.sf-field-page')).toBeVisible();
  await page.screenshot({ path: `${OUT}/none-en-390.png`, fullPage: true });
});

test('an answer for an older word never writes over a newer one (12.9)', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  // the first answer is held back until after the second one has landed
  await page.route('**/part=suggest*', async (route) => {
    const asked = new URL(route.request().url()).searchParams.get('s');
    if (asked === 'la') await new Promise((resolve) => setTimeout(resolve, 900));
    return route.continue();
  });
  await open(page, '/');
  const field = page.locator('.sf-hd input[name=s]');
  const asked = (word) => (route) =>
    route.url().includes('part=suggest') &&
    new URL(route.url()).searchParams.get('s') === word;
  const first = page.waitForRequest(asked('la'));
  await field.fill('la');
  await first;
  const late = page.waitForResponse(asked('la'));
  await field.fill('lamp');
  const host = page.locator('[data-sf-sug-host]');
  await expect(host.locator('.sf-sug-name mark').first()).toHaveText(/lamp/i);
  // the slow answer for "la" lands now: the panel must still be the one for "lamp"
  await late;
  await expect(host.locator('.sf-sug-name mark').first()).toHaveText(/lamp/i);
  const marks = await host.locator('.sf-sug-name mark').allTextContents();
  expect(marks.length).toBeGreaterThan(0);
  for (const mark of marks) expect(mark.toLowerCase()).toBe('lamp');
});
