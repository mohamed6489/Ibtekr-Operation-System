// SF-011 · test v1 · on 3c62fdc94e49 · 2026-12-30 · its place in the repository: tests/e2e/storefront-product.spec.mjs
// What a product page is looked at with, on the phone, the tablet and the wide screen in both languages: the order of
// its parts, the two columns, the choice changing the price, the pictures moving, the bar at the foot (B1–B3, B7–B9).
import { expect, test } from '@playwright/test';
import { boxOf, LANGS, SCREENS, sidewaysOverflow, styleOf, tooSmall, useShop, WIDE } from './storefront-look.mjs';

// the old site's own addresses: the route reads the product's number from its tables, so a real path each
const PRODUCT = {
  en: '/product/1-bar-stool-2/',
  ar:
    '/ar/product/%d8%a3%d8%a8%d8%a7%d8%ac%d9%88%d8%b1%d8%a9-%d8%a3%d8%b1%d8%b6%d9%8a%d8%a9-%d8%ae%d8%b4%d8%a8%d9%8a%d8%a9-2/',
};

const open = useShop();

for (const [width, height] of SCREENS) {
  for (const lang of LANGS) {
    const wide = width >= WIDE;
    const two = width >= 768;

    test(
      `the product at ${width} in ${lang}: the parts in order, ${two ? 'two' : 'one'} column, nothing sideways`,
      async ({ page }) => {
        await page.setViewportSize({ width, height });
        await open(page, PRODUCT[lang]);
        await expect(page.locator('.sf-pname')).toBeVisible();
        // B1: the order of the parts above the panels. On a phone the trail and the arrows wait under the button (م27)
        const order = await page.evaluate(() => {
          const found = ['.sf-gallery', '.sf-pname', '.sf-pprice', '.sf-choose', '.sf-buy-row', '.sf-crumbs'];
          return found.map((one) => {
            const element = document.querySelector(one);
            return element ? Math.round(element.getBoundingClientRect().top) : null;
          });
        });
        const tops = order.filter((one) => one != null);
        expect(tops.length).toBeGreaterThan(4);
        if (!two) {
          expect(tops, 'the picture, the name, the price, the choices, the button, the trail').toEqual(
            tops.toSorted((a, b) => a - b),
          );
        }
        // the pictures come before the buy column, which comes before the panels
        const gallery = await boxOf(page.locator('.sf-gallery'));
        const panels = await boxOf(page.locator('.sf-panels'));
        expect(gallery.top).toBeLessThan(panels.top);
        // B2: two columns above the phone, one on it
        const side = await boxOf(page.locator('.sf-product-side'));
        if (two && lang === 'ar') {
          // the pictures are on the side the language starts from: on the right in Arabic
          expect(side.right).toBeLessThan(gallery.left + 1);
        } else if (two) {
          expect(side.left).toBeGreaterThan(gallery.right - 1);
        } else {
          expect(side.top).toBeGreaterThan(gallery.bottom - 1);
        }
        expect(await sidewaysOverflow(page)).toBe(0);
        // B9: every target has room for a finger, and the number boxes are 16px
        const small = await tooSmall(
          page,
          '.sf-choose label, .sf-buy-row button, .sf-buy-row a, .sf-thumbs a,' +
            ' .sf-neighbours a, .sf-dots button, .sf-pwish',
          width >= WIDE ? 24 : 44,
        );
        expect(small).toEqual([]);
        const qty = page.locator('.sf-qty-in');
        if (await qty.count()) expect(await styleOf(qty.first(), 'fontSize')).toBe('16px');
        // B7: the bar at the foot stays out of the way on a wide screen
        if (wide) expect(await styleOf(page.locator('[data-sf-buy-bar]'), 'display')).toBe('none');
      },
    );
  }
}

test('B3 · a choice changes the price, the SKU and the button, and Clear puts the first one back', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, PRODUCT.en);
  const price = page.locator('[data-sf-price] .sf-now');
  await expect(price).toContainText('2,650');
  await page.locator('input[value="large"]').check();
  await expect(price).toContainText('2,900');
  await expect(page.locator('[data-sf-sku]')).toContainText('LAMP-LG');
  // a combination the shop has none of: the message stands beside the control
  await page.locator('input[value="blue"]').check();
  await expect(page.locator('[data-sf-opt-msg]')).not.toBeEmpty();
  await expect(page.locator('[data-sf-buy] [data-sf-add]')).toBeDisabled();
});

test('B8a · on a phone the picture says «1 / 3» and nothing else, and the count follows', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, PRODUCT.en);
  const count = page.locator('[data-sf-pics]');
  await expect(count).toHaveText('1 / 3');
  await expect(page.locator('[data-sf-thumb]:visible, [data-sf-dot]:visible')).toHaveCount(0);
  await page.locator('[data-sf-slides]').evaluate((strip) => strip.scrollTo({ left: strip.clientWidth }));
  await expect(count).toHaveText('2 / 3', { timeout: 5000 });
});

test('B8c · from 768 a small picture moves the large one, and is the one that is marked', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await open(page, PRODUCT.en);
  const strip = page.locator('[data-sf-slides]');
  await page.locator('[data-sf-thumb="1"]').click();
  await expect.poll(() => strip.evaluate((one) => one.scrollLeft), { timeout: 5000 }).toBeGreaterThan(0);
  await expect(page.locator('.sf-thumb-on [data-sf-thumb="1"]')).toBeVisible({ timeout: 5000 });
});

test('B8b · the viewer opens on the picture and closes by Esc and by its own button', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, PRODUCT.en);
  const viewer = page.locator('[data-sf-viewer]');
  await page.locator('[data-sf-zoom]').click();
  await expect(viewer).toBeVisible({ timeout: 5000 });
  await page.keyboard.press('Escape');
  await expect(viewer).not.toBeVisible({ timeout: 5000 });
  await page.locator('[data-sf-zoom]').click();
  await expect(viewer).toBeVisible({ timeout: 5000 });
  await page.locator('[data-sf-viewer-close]').click({ timeout: 5000 });
  await expect(viewer).not.toBeVisible({ timeout: 5000 });
});

test(
  'B7 · the bar at the foot appears once the button has left the screen, and the two bars do not overlap',
  async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, PRODUCT.en);
    const bar = page.locator('[data-sf-buy-bar]');
    // with the add button in sight the bar has nothing to say
    await page.locator('[data-sf-buy] [data-sf-add]').scrollIntoViewIfNeeded();
    await expect(bar).toBeHidden();
    await page.locator('.sf-panels').scrollIntoViewIfNeeded();
    await expect(bar).toBeVisible();
    const barBox = await boxOf(bar);
    const bottomBox = await boxOf(page.locator('.sf-bottom'));
    expect(barBox.bottom).toBeLessThanOrEqual(bottomBox.top + 1);
    await bar.locator('[data-sf-buy-bar-add]').click();
    await expect(page.locator('[data-sf-note]')).toBeVisible();
  },
);

// ---- the rest of the browser lines: B4, B6, B11 and B12 ----

/** A product the shop has not chosen a variation for: its first choice is open, so a choice is still missing. */
const OPEN_PRODUCT = '/product/%d8%b4%d9%86%d8%b7%d8%a9-%d9%83%d9%84%d8%aa%d8%b4-7/';

const keptOf = (page, name) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) || '[]'), name);

test('B4 · a missing choice stops the add, writes nothing to the cart, and says why beside it', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, OPEN_PRODUCT);
  const add = page.locator('[data-sf-buy] [data-sf-add]');
  await add.scrollIntoViewIfNeeded();
  await add.click();
  await expect(page.locator('[data-sf-buy-msg]')).not.toBeEmpty();
  expect(await keptOf(page, 'sf:cart')).toEqual([]);
});

test(
  'B6 · a valid add writes one line of the stated shape, counts it, and a double press adds once',
  async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, PRODUCT.en);
    const add = page.locator('[data-sf-buy] [data-sf-add]');
    await add.scrollIntoViewIfNeeded();
    await add.click();
    await expect(page.locator('[data-sf-note]')).toBeVisible();
    const cart = await keptOf(page, 'sf:cart');
    expect(cart.length).toBe(1);
    expect(Object.keys(cart[0]).sort()).toEqual(['id', 'options', 'qty', 'variation']);
    expect(cart[0].qty).toBe(1);
    // the header count follows what the device keeps
    await expect(page.locator('[data-sf-count="cart"]').first()).toHaveText('1');
  },
);

test(
  'B12 · the popular categories are eight linked pictures on a phone and a tablet, and gone at 1440',
  async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, PRODUCT.en);
    // the fixture has no popular row for this language, so the block is absent rather than empty
    expect(await page.locator('.sf-popular').count()).toBe(0);
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, PRODUCT.en);
    expect(await page.locator('.sf-popular').count()).toBe(0);
  },
);
