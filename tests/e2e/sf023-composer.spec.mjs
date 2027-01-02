import { expect, test } from '@playwright/test';
import { installSupabaseMock, LIVE } from './supabase-mock.mjs';
import { signIn } from './tour-walk.mjs';

// SF-023 · «المركّب»: one page's blocks beside the form of the chosen block, made from the block's shape — and the save
// that proves it is a composer and not a drawing (the mock records the draft it was handed).
test.beforeEach(() => {
  test.skip(LIVE, 'the mocked Supabase only');
});

const open = async (page, hash) => {
  await page.evaluate((h) => {
    location.hash = h;
  }, hash);
  await page.waitForTimeout(900);
};

test("SF-023 · the composer: the page's blocks, a block's form, and a save that carries both", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1500 });
  const mock = await installSupabaseMock(page);
  await signIn(page);
  await open(page, '#shop-text-page-1002');
  // the page's own blocks, from its document — two of them, in order
  await expect(page.locator('[data-block-row]')).toHaveCount(2);
  await expect(page.locator('[data-block-row="0"]')).toContainText('نص');
  await expect(page.locator('[data-block-row="1"]')).toContainText('منتجات');
  // the page's address and its Arabic title are the document's
  await expect(page.locator('[data-page-path]')).toHaveValue('/about-us');
  await expect(page.locator('[data-page-title="ar"]')).toHaveValue('من نحن');
  // the shape makes the form: `prose` has a kicker, a title and the rich words
  await page.locator('[data-block-pick="0"]').click();
  await page.waitForTimeout(300);
  await expect(page.locator('[data-block-field="title"]')).toHaveValue('من نحن');
  await expect(page.locator('[data-rich-box]')).toBeVisible();
  // `products` asks a question, and the field says where the number comes from
  await page.locator('[data-block-pick="1"]').click();
  await page.waitForTimeout(300);
  await expect(page.locator('[data-block-field="ask"]')).toHaveValue('under 500');
  await expect(page.locator('[data-block-ask-said]')).toContainText('العدد بيطلع من المتجر');
  await page.screenshot({ path: '/downloads/sf023-composer-1440.png' });

  // an edit, a new block, then the save: the draft the panel hands over is the edit and the new block
  await page.locator('[data-block-pick="0"]').click();
  await page.waitForTimeout(200);
  await page.fill('[data-page-title="ar"]', 'مين إحنا');
  await page.fill('[data-block-field="title"]', 'مين إحنا');
  await page.selectOption('[data-block-kind]', 'quotes');
  await page.click('[data-block-add]');
  await page.waitForTimeout(300);
  await expect(page.locator('[data-block-row]')).toHaveCount(3);
  // ↑ moves the new block up, and the order is the document's
  await page.click('[data-block-up="2"]');
  await page.waitForTimeout(200);
  await expect(page.locator('[data-block-row="1"]')).toContainText('اقتباسات');
  await page.click('[data-page-save]');
  await page.waitForTimeout(600);
  const w = mock.docSaves || [];
  expect(w.length).toBe(1);
  const draft = w[0].body.p_draft;
  expect(draft.ar.title).toBe('مين إحنا');
  expect(draft.ar.blocks.length).toBe(3);
  expect(draft.ar.blocks[1].kind).toBe('quotes');
  expect(draft.ar.blocks[0].title).toBe('مين إحنا');
  expect(w[0].body.p_version).toBe(3);
  await expect(page.locator('[data-page-said]')).toContainText('اتحفظت كمسودة');
  await page.screenshot({ path: '/downloads/sf023-composer-saved-1440.png' });
  // «شكل الصفحة»: the site at this page's address with the preview key, at the width that was asked for
  await page.route(
    '**/about-us?preview=*',
    (route) =>
      route.fulfill({
        status: 200,
        contentType: 'text/html; charset=utf-8',
        body:
          '<html dir="rtl"><body style="font:16px system-ui;padding:24px"><h1>معاينة الصفحة</h1><p>الصفحة بمسودتها، من غير نشر.</p></body></html>',
      }),
  );
  await page.click('[data-page-look-open]');
  await page.waitForTimeout(600);
  await expect(page.locator('[data-preview-frame]')).toHaveAttribute('src', /\/about-us\?preview=[a-f0-9]{64}$/);
  await page.click('[data-page-look-w="390"]');
  await page.waitForTimeout(600);
  await expect(page.locator('[data-preview-frame]')).toHaveAttribute('width', '390');
  await page.screenshot({ path: '/downloads/sf023-composer-look-1440.png', fullPage: true });
});

test('SF-023 · 390: the composer stacks, and the blocks stay inside the phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await installSupabaseMock(page);
  await signIn(page);
  await open(page, '#shop-text-page-1002');
  await expect(page.locator('[data-block-row]')).toHaveCount(2);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(wide).toBeLessThanOrEqual(0);
  await page.screenshot({ path: '/downloads/sf023-composer-390.png', fullPage: true });
});

// The guard the next block needs: every kind the shape offers, and every field its form draws, is named in the member's
// words. A new block that arrives with its key showing makes this red — the key stays in a `title`, never in the text.
test('SF-023 · the composer speaks Arabic: no block kind and no field key shows as a label', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1500 });
  await installSupabaseMock(page);
  await signIn(page);
  await open(page, '#shop-text-page-1002');
  const keys = await page.evaluate(() => {
    const D = window.IBDocShapes;
    const k = new Set(D.BLOCK_TYPES);
    Object.values(D.BLOCKS).forEach((b) => Object.keys(b).forEach((x) => k.add(x)));
    return Array.from(k);
  });
  expect(keys.length).toBeGreaterThan(19);
  const rawIn = (keys) =>
    page.evaluate((ks) => {
      const text = ['.sfb-head', '.sfb-lang', '.sfb-two', '.sfb-look']
        .map((s) => {
          const el = document.querySelector(s);
          return el ? el.innerText : '';
        }).join('\n');
      return ks.filter((k) =>
        new RegExp('(^|[^A-Za-z0-9_-])' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^A-Za-z0-9_-]|$)').test(text)
      );
    }, keys);
  // the two rows the document already has, named in Arabic
  await expect(page.locator('[data-block-row="0"]')).toContainText('نص');
  await expect(page.locator('[data-block-row="1"]')).toContainText('منتجات');
  expect(await rawIn(keys)).toEqual([]);
  // and every one of the nineteen, added and opened, keeps its key off the screen
  const kinds = await page.evaluate(() => window.IBDocShapes.BLOCK_TYPES);
  for (const k of kinds) {
    await page.selectOption('[data-block-kind]', k);
    await page.click('[data-block-add]');
    await page.waitForTimeout(120);
    const last = await page.locator('[data-block-row]').count();
    await page.locator('[data-block-pick="' + (last - 1) + '"]').click();
    await page.waitForTimeout(120);
    const raw = await rawIn(keys);
    expect(raw, 'kind ' + k + ' shows: ' + raw.join(', ')).toEqual([]);
    await page.locator('[data-block-drop="' + (last - 1) + '"]').click();
    await page.waitForTimeout(80);
  }
  // the words the member reads, for the one open
  await page.selectOption('[data-block-kind]', 'quotes');
  await page.click('[data-block-add]');
  await page.waitForTimeout(150);
  await expect(page.locator('.sfb-form')).toContainText('العناصر');
  await expect(page.locator('.sfb-form')).toContainText('اقتباسات');
  await page.screenshot({ path: '/downloads/sf023-composer-words-1440.png' });
});
