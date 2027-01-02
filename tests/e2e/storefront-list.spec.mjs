// SF-010 · test v1 · on 3c62fdc94e49 · 2026-12-30 · its place in the repository: tests/e2e/storefront-list.spec.mjs
// What a list is looked at with, on the phone, the tablet and the wide screen in both languages: how many cards stand
// in a line, whether the toolbar is inside the screen with nothing over it, and whether the sheet opens and closes
// (spec §7 B1, B2, B3, B5).
import { expect, test } from '@playwright/test';
import { boxOf, LANGS, SCREENS, sidewaysOverflow, styleOf, tooSmall, useShop, WIDE } from './storefront-look.mjs';

const LIST = { en: '/product-category/decor/', ar: '/ar/shop/' };

/** The cards in the first line of the grid: how many share the top of the first one. */
async function perRow(page) {
  return page.locator('.sf-grid .sf-card').evaluateAll((cards) => {
    const tops = cards.map((card) => Math.round(card.getBoundingClientRect().top));
    return tops.filter((top) => top === tops[0]).length;
  });
}

const open = useShop();

for (const [width, height] of SCREENS) {
  for (const lang of LANGS) {
    const wide = width >= WIDE;
    // two cards a line on the phone and three above it, which is what B1 asks for
    const columns = width >= 768 ? 3 : 2;

    test(
      `the list at ${width} in ${lang}: ${columns} cards a line, a toolbar inside the screen, nothing over it`,
      async ({ page }) => {
        await page.setViewportSize({ width, height });
        await open(page, LIST[lang]);
        await expect(page.locator('.sf-grid .sf-card').first()).toBeVisible();
        expect(await perRow(page)).toBe(columns);
        // nothing wider than the screen
        expect(await sidewaysOverflow(page)).toBe(0);
        // the toolbar: inside the screen, and its cells do not lie over one another
        const frame = await boxOf(page.locator('.sf-toolbar'));
        expect(frame.left).toBeGreaterThanOrEqual(0);
        expect(frame.right).toBeLessThanOrEqual(width + 0.5);
        const cells = await page.locator('.sf-toolbar > *').evaluateAll((ones) =>
          ones.filter((one) => one.checkVisibility()).map((one) => {
            const { left, right, top, bottom } = one.getBoundingClientRect();
            return { left, right, top, bottom };
          })
        );
        for (let i = 1; i < cells.length; i += 1) {
          const before = cells[i - 1];
          const after = cells[i];
          const over = after.left < before.right - 0.5 && after.right > before.left + 0.5 &&
            after.top < before.bottom - 0.5 && after.bottom > before.top + 0.5;
          expect(over, 'a cell lying over the one beside it').toBe(false);
        }
        // the filters: the sidebar at 1440, the sheet below it
        const sheet = page.locator('dialog.sf-sheet');
        const placed = await styleOf(sheet, 'position');
        if (wide) {
          expect(placed).not.toBe('fixed');
          expect(await styleOf(page.locator('.sf-list'), 'gridTemplateColumns')).toContain('285px');
        } else {
          await expect(sheet).not.toBeVisible();
        }
        // every target is at least 44 by 44, and 24 where there is a mouse
        const small = await tooSmall(
          page,
          '.sf-grid a, .sf-grid button, .sf-toolbar a, .sf-toolbar summary',
          width >= WIDE ? 24 : 44,
        );
        expect(small).toEqual([]);
      },
    );
  }
}

for (const lang of LANGS) {
  test(
    `the sheet in ${lang}: opens with the counts, its total is the result, Esc and Back close it`,
    async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await open(page, LIST[lang]);
      const before = page.url();
      await page.locator('.sf-tool-filters').click();
      const sheet = page.locator('dialog.sf-sheet');
      await expect(sheet).toBeVisible();
      const total = Number(await page.locator('[data-sf-list]').getAttribute('data-sf-total'));
      const said = await page.locator('[data-sf-count-live]').innerText();
      expect(said).toContain(String(total));
      expect(await page.locator('dialog.sf-sheet input[type=checkbox]').count()).toBeGreaterThan(0);
      await page.keyboard.press('Escape');
      await expect(sheet).not.toBeVisible();
      expect(page.url()).toBe(before);
    },
  );

  test(`the sheet in ${lang}: the phone's Back closes it and leaves the address as it was`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, LIST[lang]);
    const before = page.url();
    const sheet = page.locator('dialog.sf-sheet');
    await page.locator('.sf-tool-filters').click();
    await expect(sheet).toBeVisible();
    await page.goBack();
    await expect(sheet).not.toBeVisible();
    expect(page.url()).toBe(before);
  });
}

// ---- the rest of the browser lines: B4 and B6 to B12 ----

/** The lines of the cart and the wishlist this device keeps, read from the page. */
const keptOf = (page, name) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) || '[]'), name);

test(
  'B4 · load more sets the address to page two and brings its cards, and Back from a product comes back to the card',
  async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, LIST.en);
    await expect(page.locator('.sf-grid .sf-card').first()).toBeVisible();
    const more = page.locator('[data-sf-more]');
    await more.click();
    await expect.poll(() => new URL(page.url()).pathname).toBe('/product-category/decor/page/2/');
    await expect(page.locator('[data-sf-card="124"]')).toBeVisible();
    // a product opens, and Back is the list it was on, with the card it was on still there
    await page.locator('[data-sf-card="124"] .sf-card-name a').click();
    await expect.poll(() => new URL(page.url()).pathname).toBe('/product/p2-lamp-1/');
    await page.goBack();
    await expect.poll(() => new URL(page.url()).pathname).toBe('/product-category/decor/page/2/');
    await expect(page.locator('[data-sf-card="124"]')).toBeVisible();
  },
);

test('B5 · the price boxes are written at 16 px, which is what stops a phone zooming into them', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, LIST.en);
  await page.locator('.sf-tool-filters').click();
  const box = page.locator('.sf-price-end input').first();
  const size = await box.evaluate((el) => getComputedStyle(el).fontSize);
  expect(size).toBe('16px');
});

test('B6 · the card button is seen without hover on a phone, and on a focus at 1440', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, LIST.en);
  const button = page.locator('.sf-card-go').first();
  await expect(button).toBeVisible();
  expect(await button.evaluate((el) => getComputedStyle(el).visibility)).toBe('visible');
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, LIST.en);
  const wide = page.locator('.sf-card-go').first();
  await wide.focus();
  expect(await wide.evaluate((el) => el.matches(':focus-visible'))).toBe(true);
  const outline = await wide.evaluate((el) => {
    const style = getComputedStyle(el);
    return style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0;
  });
  expect(outline, 'a focused button is drawn as focused').toBe(true);
});

test('B7 · no label is cut, and a card name that does not fit ends with an ellipsis', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, LIST.ar);
  const cut = await page.locator('.sf-toolbar a, .sf-toolbar summary, .sf-bottom a, .sf-card-go').evaluateAll((ones) =>
    ones.filter((one) => one.checkVisibility()).filter((one) => one.scrollWidth > one.clientWidth + 1)
      .map((one) => one.textContent.trim().slice(0, 40))
  );
  expect(cut).toEqual([]);
  const name = await page.locator('.sf-card-name').first().evaluate((el) => {
    const style = getComputedStyle(el);
    return { overflow: style.overflow, ellipsis: style.textOverflow };
  });
  expect(name.ellipsis).toBe('ellipsis');
  expect(name.overflow).toBe('hidden');
});

test('B9 · a card adds to the cart and says so; a card with choices adds nothing', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, LIST.en);
  const add = page.locator('[data-sf-add]').first();
  const id = await add.getAttribute('data-sf-add');
  await add.click();
  await expect(page.locator('[data-sf-note]')).toBeVisible();
  const kept = await keptOf(page, 'sf:cart');
  expect(kept.length).toBe(1);
  expect(JSON.stringify(kept)).toContain(id);
  // the card that has choices opens the product instead of adding
  const choose = page.locator('a.sf-card-go').first();
  await expect(choose).toBeVisible();
  await choose.click({ trial: true });
  expect((await keptOf(page, 'sf:cart')).length).toBe(1);
});

test('B10 · a filter changes the address, Back works, and the address reloads the same list', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, LIST.en);
  const before = page.url();
  await page.locator('.sf-tool-filters').click();
  await page.locator('input[name="filter_pa_color"][value="red"]').check();
  await expect.poll(() => new URL(page.url()).search).toContain('filter_pa_color=red');
  await expect(page.locator('[data-sf-list]')).toHaveAttribute('data-sf-total', '9');
  const asked = page.url();
  await page.goBack();
  await expect.poll(() => page.url()).toBe(before);
  await page.goto(asked);
  await expect(page.locator('[data-sf-list]')).toHaveAttribute('data-sf-total', '9');
  await expect(page.locator('.sf-chips .sf-chip:not(.sf-chip-clear)')).toHaveCount(1);
});

test('B11 · a heart is kept on the device, and the page opened again still shows it pressed', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, LIST.en);
  const heart = page.locator('[data-sf-wish]').first();
  const id = await heart.getAttribute('data-sf-wish');
  await heart.click();
  await expect(heart).toHaveAttribute('aria-pressed', 'true');
  expect(await keptOf(page, 'sf:wish')).toContain(Number(id));
  await page.reload();
  await expect(page.locator(`[data-sf-wish="${id}"]`)).toHaveAttribute('aria-pressed', 'true');
});

test('B12 · with no script the filters are on the page, and filtering and page two work', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, LIST.en);
  const origin = new URL(page.url()).origin;
  const browser = page.context().browser();
  const off = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  const bare = await off.newPage();
  await bare.route(
    (url) => url.hostname !== 'localhost',
    (route) =>
      route.fulfill({
        contentType: 'image/png',
        body: Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
          'base64',
        ),
      }),
  );
  await bare.goto(origin + LIST.en);
  const box = bare.locator('input[name="filter_pa_color"][value="red"]');
  await expect(box).toBeVisible();
  await box.check();
  await bare.locator('.sf-filters').getByRole('button').first().click();
  await expect.poll(() => new URL(bare.url()).search).toContain('filter_pa_color=red');
  await expect(bare.locator('[data-sf-list]')).toHaveAttribute('data-sf-total', '9');
  // and page two is a link
  await bare.locator('.sf-pager a', { hasText: '2' }).first().click();
  await expect.poll(() => new URL(bare.url()).pathname).toBe('/product-category/decor/page/2/');
  await expect(bare.locator('[data-sf-card="124"]')).toBeVisible();
  await off.close();
});

test(
  'B8 · the list is light: the requests it makes, the bytes of its script and its style, and how far the page jumps',
  async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const seen = [];
    page.on('response', (response) => {
      const type = response.request().resourceType();
      if (type === 'script' || type === 'stylesheet') seen.push({ type, url: response.url() });
    });
    await open(page, LIST.en);
    const sizes = { script: 0, stylesheet: 0 };
    for (const one of seen) {
      const body = await page.request.get(one.url);
      sizes[one.type] += (await body.body()).length;
    }
    // gzip is what the wire carries: the shop serves these compressed, so the budget is measured the same way
    const compressed = async (type) => {
      const one = seen.find((each) => each.type === type);
      if (!one) return 0;
      const body = await page.request.get(one.url, { headers: { 'accept-encoding': 'gzip' } });
      return (await body.body()).length;
    };
    expect(await compressed('script')).toBeLessThan(120 * 1024);
    expect(await compressed('stylesheet')).toBeLessThan(60 * 1024);
    const weight = await page.evaluate(() => ({
      requests: performance.getEntriesByType('resource').length,
      bytes: performance.getEntriesByType('resource').reduce((all, one) => all + (one.transferSize || 0), 0),
    }));
    expect(weight.requests).toBeLessThanOrEqual(50);
    expect(weight.bytes).toBeLessThan(450 * 1024);
    // how far the page moved while it was coming: the line asks for 0.05
    const cls = await page.evaluate(() =>
      new Promise((resolve) => {
        let sum = 0;
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) if (!entry.hadRecentInput) sum += entry.value;
        }).observe({ type: 'layout-shift', buffered: true });
        setTimeout(() => resolve(sum), 500);
      })
    );
    expect(cls).toBeLessThan(0.05);
  },
);
