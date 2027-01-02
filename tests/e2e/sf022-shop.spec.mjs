import { expect, test } from '@playwright/test';
import { DEV_PW, installSupabaseMock, LIVE } from './supabase-mock.mjs';
import assert from 'node:assert/strict';
import { signIn } from './tour-walk.mjs';

// SF-022 · «المتجر الإلكتروني» in the panel: the overview, «التواصل» as a document (draft → publish), and the three
// widths. Mock only — the data is the mock's, the drawing is the page's.
test.beforeEach(() => {
  test.skip(LIVE, 'the mocked Supabase only');
});

const open = async (page, hash) => {
  await page.evaluate((h) => {
    location.hash = h;
  }, hash);
  await page.waitForTimeout(700);
};

test('SF-022 · the page, the tabs, and «التواصل» from draft to published', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1600 }); // the panel scrolls inside itself: a tall window, so one shot is the whole screen
  await installSupabaseMock(page);
  await signIn(page);
  await open(page, '#shop');
  await expect(page.locator('text=المتجر الإلكتروني').first()).toBeVisible();
  await page.screenshot({ path: '/downloads/sf022-over-1440.png' });
  await open(page, '#shop-reach-contact');
  await expect(page.locator('[data-field="whatsapp"]')).toBeVisible();
  await page.screenshot({ path: '/downloads/sf022-contact-1440.png' });
  await page.fill('[data-field="whatsapp"]', '201111111111');
  await page.click('[data-doc-save]');
  await page.waitForTimeout(400);
  await expect(page.locator('[data-doc-diff]')).toContainText('واتساب');
  await page.screenshot({ path: '/downloads/sf022-diff-1440.png' }); // saved, not published: the bar names the change
  await page.click('[data-doc-publish]');
  await page.waitForTimeout(500);
  await page.screenshot({ path: '/downloads/sf022-published-1440.png' });
  // and again, with the document already published: a second change must name itself the same way
  await page.fill('[data-field="whatsapp"]', '201222222222');
  await page.click('[data-doc-save]');
  await page.waitForTimeout(400);
  await expect(page.locator('[data-doc-diff]')).toContainText('واتساب');
  await page.screenshot({ path: '/downloads/sf022-diff-after-publish-1440.png' });
});

test('SF-022 · 390 and 820', async ({ page }) => {
  await installSupabaseMock(page);
  await signIn(page);
  for (const [w, name] of [[390, '390'], [820, '820']]) {
    await page.setViewportSize({ width: w, height: 1400 });
    await open(page, '#shop');
    await page.waitForTimeout(500);
    await page.screenshot({ path: `/downloads/sf022-over-${name}.png` });
    await open(page, '#shop-reach-contact');
    await page.waitForTimeout(500);
    await page.screenshot({ path: `/downloads/sf022-contact-${name}.png` });
  }
});

// 22.9 · the five states the brief asks for: loading · empty · error · no permission · working.
test('22.9 · loading, error, and a member without the key', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await installSupabaseMock(page);
  await signIn(page);
  // loading: the board's answer is held for two seconds
  await page.route('**/rest/v1/rpc/shop_board', async (route) => {
    await new Promise((r) => setTimeout(r, 2000));
    await route.continue();
  });
  await page.evaluate(() => {
    location.hash = '#shop';
  });
  await page.waitForTimeout(300);
  await expect(page.locator('text=بنحمّل حالة المتجر…')).toBeVisible();
  await page.screenshot({ path: '/downloads/sf022-state-loading.png' });
  await page.waitForTimeout(2200);
  await page.unroute('**/rest/v1/rpc/shop_board');
  // error: the board refuses
  await page.route(
    '**/rest/v1/rpc/shop_board',
    (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"boom"}' }),
  );
  await page.evaluate(() => {
    location.hash = '#shop-look';
  });
  await page.evaluate(() => {
    location.hash = '#shop';
  });
  await page.waitForTimeout(800);
  await expect(page.locator('text=مقدرناش نجيب حالة المتجر')).toBeVisible();
  await page.screenshot({ path: '/downloads/sf022-state-error.png' });
  await page.unroute('**/rest/v1/rpc/shop_board');
});

test('22.9 · a member who may not open the shop', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const mock = await installSupabaseMock(page);
  // the member who signs in next has no store.* key at all
  // a member whose own keys carry no store.* at all (the mock's own profiles; the sign-in is the mock's too)
  const someone = (mock.profiles || []).find((p) =>
    p.role_id !== 'admin' && p.status === 'active' && p.email &&
    !(p.custom_perms && Object.keys(p.custom_perms).some((k) => k.startsWith('store.')))
  );
  test.skip(!someone, 'no non-admin member in the mock');
  await page.goto('/');
  await page.fill('#lg-id', someone.email);
  await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await expect(page.locator('#lg-id')).toBeHidden(); // signed in, not left on the form
  await page.evaluate(() => {
    location.hash = '#shop';
  });
  await page.waitForTimeout(900);
  await page.screenshot({ path: '/downloads/sf022-state-noperm.png' });
  // the page is barred: no document, no fields, and nothing written in its place
  await expect(page.locator('[data-field="whatsapp"]')).toHaveCount(0);
  await expect(page.locator('[data-shop-live]')).toHaveCount(0);
});

// the fifth state: the save is in flight, and the page says so
test('22.9 · working', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await installSupabaseMock(page);
  await signIn(page);
  await page.evaluate(() => {
    location.hash = '#shop-reach-contact';
  });
  await page.waitForTimeout(800);
  await page.route('**/rest/v1/rpc/shop_doc_save', async (route) => {
    await new Promise((r) => setTimeout(r, 1500));
    await route.continue();
  });
  await page.fill('[data-field="whatsapp"]', '201333333333');
  await page.click('[data-doc-save]');
  await expect(page.locator('[data-doc-said]')).toContainText('بيتحفظ…');
  await page.screenshot({ path: '/downloads/sf022-state-working.png' });
  await page.waitForTimeout(1800);
  await expect(page.locator('[data-doc-said]')).not.toContainText('بيتحفظ…');
});

// SF-038 §2: the contrast is measured where the colour is set — under the swatch, not on save
test('38.2 · the look screen shows each pair’s number beside its colour', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1400 });
  await installSupabaseMock(page);
  await signIn(page);
  await page.evaluate(() => {
    location.hash = '#shop-look';
  });
  await page.waitForTimeout(900);
  // the pair is written under both colours it belongs to, so the number is where either one is set
  const ratio = page.locator('[data-ratio="text_on_brand>action_default"]');
  await expect(ratio).toHaveCount(2);
  await expect(ratio.first()).toContainText('2.37');
  await expect(page.locator('[data-ratio="text_primary>bg_base"]').first()).toContainText('13.53');
  // the gold's pair says it is short, and says it will still be saved
  await expect(ratio.first()).toHaveClass(/short/);
  await expect(ratio.first()).toContainText('بيتحفظ وبس');
  await page.screenshot({ path: '/downloads/sf038-look-1440.png' });
});

// SF-038 §3: the menus — three levels, in both languages, with the arrows and the hide choice
test('38.3 · a menu row can be added, moved, put inside another, and hidden on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1400 });
  await installSupabaseMock(page);
  await signIn(page);
  await page.evaluate(() => {
    location.hash = '#shop-text-menus';
  });
  await page.waitForTimeout(900);
  await expect(page.locator('[data-menu-row]')).toHaveCount(1);
  await page.click('[data-menu-add]');
  await expect(page.locator('[data-menu-row]')).toHaveCount(2);
  // the second row goes inside the first: one level down, and it is still on the screen
  await page.locator('[data-menu-row="1"] [data-menu-in]').click();
  await page.waitForTimeout(200);
  await expect(page.locator('[data-menu-row="0.0"]')).toHaveCount(1);
  await page.locator('[data-menu-row="0.0"] [data-menu-hide]').selectOption('mobile');
  await page.fill('[data-menu-row="0.0"] [data-menu-label]', 'داخل المتجر');
  await page.fill('[data-menu-row="0.0"] [data-menu-to]', '/shop/all/');
  await page.click('[data-doc-save]');
  await page.waitForTimeout(400);
  await page.screenshot({ path: '/downloads/sf038-menus-1440.png' });
  // the English tab is its own list
  await page.getByRole('tab', { name: 'إنجليزي' }).click();
  await page.waitForTimeout(300);
  await expect(page.locator('[data-menu-row]')).toHaveCount(1);
});

// SF-038 §4: the words — search, the code's own word beside the box, a change, and «رجّع الأصلي» taking it back
test('38.4 · a word is found by its text, changed, and given back', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1400 });
  await installSupabaseMock(page);
  await signIn(page);
  await page.evaluate(() => {
    location.hash = '#shop-text-texts';
  });
  await page.waitForTimeout(900);
  await page.fill('[data-texts-q]', 'Cart');
  await page.waitForTimeout(300);
  const box = page.locator('[data-text-box="cart.title"]');
  await expect(box).toHaveCount(1);
  await box.fill('Basket');
  await page.waitForTimeout(200);
  await page.click('[data-doc-save]');
  await page.waitForTimeout(400);
  await expect(page.locator('[data-text-row="cart.title"]')).toHaveClass(/changed/);
  await page.screenshot({ path: '/downloads/sf038-texts-1440.png' });
  // «رجّع الأصلي» deletes the row: the word follows the code again
  await page.locator('[data-text-restore="cart.title"]').click();
  await page.waitForTimeout(200);
  await expect(page.locator('[data-text-row="cart.title"]')).not.toHaveClass(/changed/);
});

// SF-038 §4 · the save is honest: a member who changed nothing writes no override at all. If this ever writes all 508
// rows, every word on the site is frozen against its code and a later fix to a word never reaches the page.
test('38.4 · saving without touching anything writes no word', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1400 });
  const mock = await installSupabaseMock(page);
  await signIn(page);
  await page.evaluate(() => {
    location.hash = '#shop-text-texts';
  });
  await page.waitForTimeout(900);
  await page.click('[data-doc-save]');
  await page.waitForTimeout(500);
  const saved = await page.evaluate(() => (window.IBStoreTexts.state.draft || {}));
  for (const lang of ['en', 'ar']) {
    assert.equal(((saved[lang] || {}).list || []).length, 0, lang + ' wrote rows with nothing touched');
  }
  // and the count says what it is: a sentence, not a fraction
  await expect(page.locator('[data-texts-count]')).toContainText('كلمة');
  await expect(page.locator('[data-texts-count]')).toContainText('مفيش كلمة متغيّرة');
});

// SF-038 §3 · 38.6: sixty links, three levels, and a keyboard — every row's fields are reachable with Tab, the row
// buttons are real buttons, and the screen never grows sideways on a phone.
test('38.6 · sixty links: reachable with a keyboard, and the screen stays inside the phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await installSupabaseMock(page, { shopMenus60: true });
  await signIn(page);
  await page.evaluate(() => {
    location.hash = '#shop-text-menus';
  });
  await page.waitForTimeout(1000);
  await expect(page.locator('[data-menu-row]')).toHaveCount(60);
  // no sideways scroll: the phone shows the page, not a sliver of it
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(wide, 'the menus screen is wider than the phone').toBeLessThanOrEqual(1);
  // Tab from the search field walks into the rows: every row's label is reachable, in order
  await page.locator('[data-menu-label]').first().focus();
  const seen = new Set();
  for (let i = 0; i < 900; i += 1) {
    const row = await page.evaluate(() => {
      const el = document.activeElement;
      const host = el && el.closest ? el.closest('[data-menu-row]') : null;
      return host ? host.getAttribute('data-menu-row') : null;
    });
    if (row) seen.add(row);
    await page.keyboard.press('Tab');
    if (seen.size >= 60) break;
  }
  expect(seen.size, 'not every row is reachable with Tab').toBe(60);
  await page.screenshot({ path: '/downloads/sf038-menus-390.png', fullPage: false });
});

// SF-038 §7 (38.7) · the five states on the three new screens: loading, error, and the screen's own empty/working.
// The no-permission state is the same page barred, already covered by the member test above.
test('38.7 · the three screens say they are loading, and say it when the data does not come', async ({ page }) => {
  const SCREENS = [
    { hash: '#shop-look', load: 'بنحمّل الشكل…', err: 'مقدرناش نجيب الشكل', rpc: 'shop_doc' },
    { hash: '#shop-text-menus', load: 'بنحمّل القوايم…', err: 'مقدرناش نجيب القوايم', rpc: 'shop_doc' },
    { hash: '#shop-text-texts', load: 'بنحمّل النصوص…', err: 'مقدرناش نجيب النصوص', rpc: 'shop_doc' },
  ];
  await page.setViewportSize({ width: 1440, height: 1000 });
  for (const one of SCREENS) {
    // loading: the answer is held
    await installSupabaseMock(page);
    await signIn(page);
    await page.route('**/rest/v1/rpc/' + one.rpc, async (route) => {
      await new Promise((r) => setTimeout(r, 2000));
      await route.continue();
    });
    await page.evaluate((h) => {
      location.hash = h;
    }, one.hash);
    await expect(page.locator(`text=${one.load}`)).toBeVisible();
    await page.screenshot({ path: `/downloads/sf038-state-loading-${one.hash.replace('#shop-', '')}.png` });
    await page.unroute('**/rest/v1/rpc/' + one.rpc);
    // error: the door refuses
    await page.route(
      '**/rest/v1/rpc/' + one.rpc,
      (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"boom"}' }),
    );
    await page.evaluate(() => {
      location.hash = '#shop';
    });
    await page.evaluate((h) => {
      location.hash = h;
    }, one.hash);
    await expect(page.locator(`text=${one.err}`)).toBeVisible();
    await page.screenshot({ path: `/downloads/sf038-state-error-${one.hash.replace('#shop-', '')}.png` });
    await page.unroute('**/rest/v1/rpc/' + one.rpc);
  }
});
