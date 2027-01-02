import { expect, test } from '@playwright/test';
import { installSupabaseMock, LIVE } from './supabase-mock.mjs';
import { signIn } from './tour-walk.mjs';

// SF-024 · «البيع»: الكوبونات والخانات في اللوحة — القايمة بحالتها وشروطها، والفورم، والتحذيرات، وتأكيد الكود.
// Mock only — the rows are the mock's, the drawing is the page's.
test.beforeEach(() => {
  test.skip(LIVE, 'the mocked Supabase only');
});
const open = async (page, hash) => {
  await page.evaluate((h) => {
    location.hash = h;
  }, hash);
  await page.waitForTimeout(800);
};

test('SF-024 · the coupons: two rows, their state and conditions, the form, the warnings and the code confirm', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const mock = await installSupabaseMock(page);
  await signIn(page);
  await open(page, '#shop-sell-coupons');
  await expect(page.locator('[data-cp-row]')).toHaveCount(2);
  await expect(page.locator('[data-cp-code="WELCOME10"]')).toContainText('WELCOME10');
  await expect(page.locator('[data-cp-words="WELCOME10"]')).toContainText('نسبة 10%');
  await expect(page.locator('[data-cp-meta="WELCOME10"]')).toContainText('شغّال');
  await expect(page.locator('[data-cp-meta="WELCOME10"]')).toContainText('3');
  await expect(page.locator('[data-cp-meta="SAVE50"]')).toContainText('مقفول');
  // زرار واحد لكل صف: الشغّال بيتقفل، والمقفول بيتفتح — مش الاتنين
  await expect(page.locator('[data-cp-row="WELCOME10"] [data-cp-close]')).toHaveCount(1);
  await expect(page.locator('[data-cp-row="WELCOME10"] [data-cp-on]')).toHaveCount(0);
  await expect(page.locator('[data-cp-row="SAVE50"] [data-cp-on]')).toHaveCount(1);
  await expect(page.locator('[data-cp-row="SAVE50"] [data-cp-close]')).toHaveCount(0);
  // والصفر جملة كاملة، مش كلمة متعلّقة على فعل
  await expect(page.locator('[data-cp-meta="SAVE50"]')).toContainText('لسه ما اتستعملش');
  await page.screenshot({ path: '/downloads/sf024-coupons-1440.png' });

  // a new coupon: the warnings appear before any save, and the save needs the code typed again
  await page.click('[data-cp-new]');
  await expect(page.locator('[data-cp-form]')).toHaveCount(1);
  await page.fill('[data-cp-f="amount"]', '40');
  await page.waitForTimeout(200);
  await expect(page.locator('[data-cp-warn]')).toContainText('نسبة فوق 30%');
  await page.click('[data-cp-save]');
  await page.waitForTimeout(300);
  expect((mock.sellCalls || []).filter((c) => c.name === 'shop_coupon_save').length).toBe(0);
  await page.screenshot({ path: '/downloads/sf024-coupon-form-1440.png' });

  const code = await page.inputValue('[data-cp-f="code"]');
  await page.fill('[data-cp-confirm]', code);
  await page.click('[data-cp-save]');
  await page.waitForTimeout(500);
  const saves = (mock.sellCalls || []).filter((c) => c.name === 'shop_coupon_save');
  expect(saves.length).toBe(1);
  expect(saves[0].body.p.code).toBe(code);
  expect(saves[0].body.p.amount).toBe(40);
  await expect(page.locator('[data-cp-said]')).toContainText('اتحفظ');
});

test('SF-024 · the fields: the live «هتبان على» count, the fixed kind, and closing instead of deleting', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const mock = await installSupabaseMock(page);
  await signIn(page);
  await open(page, '#shop-sell-fields');
  await expect(page.locator('[data-fd-row]')).toHaveCount(2);
  await expect(page.locator('[data-fd-shown="f-name"]')).toContainText('هتبان على 26 منتج');
  await expect(page.locator('[data-fd-shown="f-size"]')).toContainText('8');
  await page.screenshot({ path: '/downloads/sf024-fields-1440.png' });
  // the kind of an existing field cannot be changed: the select is disabled
  await page.click('[data-fd-open="f-name"]');
  await expect(page.locator('[data-fd-f="kind"]')).toBeDisabled();
  // closing sends the close, and the row stays
  await page.click('[data-fd-cancel]');
  await page.click('[data-fd-close="f-size"]');
  await page.waitForTimeout(500);
  const closes = (mock.sellCalls || []).filter((c) => c.name === 'shop_field_close');
  expect(closes.length).toBe(1);
  expect(closes[0].body.p_id).toBe('f-size');
  await expect(page.locator('[data-fd-row]')).toHaveCount(2);
});

test('SF-024 · 390: the selling screens stay inside the phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await installSupabaseMock(page);
  await signIn(page);
  await open(page, '#shop-sell-coupons');
  await expect(page.locator('[data-cp-row]')).toHaveCount(2);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(wide).toBeLessThanOrEqual(0);
  await page.screenshot({ path: '/downloads/sf024-coupons-390.png', fullPage: true });
});

// SF-024 · العدّ بالعربي: خمس حالات، من نفس الدالة اللي الشاشات بتستخدمها. «3 مرات» مش «3 مرة».
test('SF-024 · the Arabic count has its five cases', async ({ page }) => {
  await installSupabaseMock(page);
  await signIn(page);
  const got = await page.evaluate(() => {
    const R = { zero: 'مفيش', one: 'مرة واحدة', two: 'مرتين', few: 'مرات', many: 'مرة' };
    return [0, 1, 2, 3, 7, 10, 11, 26, 100].map((n) => window.IBKit.say(n, R));
  });
  expect(got).toEqual(['مفيش', 'مرة واحدة', 'مرتين', '3 مرات', '7 مرات', '10 مرات', '11 مرة', '26 مرة', '100 مرة']);
});

// SF-024 · 24.8: آلة التجربة والموقع نفس الرقم — الشاشة مابتحسبش بنفسها، بتنده نفس `IBMoney.quoteOf` بالحقائق
// اللي رجعت من الدالة، فالرقم اللي على الشاشة هو اللي الموقع بيحسبه لنفس السلة.
test('SF-024 · the trial shows the same number the shop engine gives for the same cart', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await installSupabaseMock(page);
  await signIn(page);
  await open(page, '#shop-sell-try');
  await page.fill('[data-try-id]', '943001');
  await page.fill('[data-try-qty]', '2');
  await page.selectOption('[data-try-state]', 'EG-01');
  await page.click('[data-try-run]');
  await expect(page.locator('[data-try-sides]')).toBeVisible();
  const shown = await page.evaluate(() => ({
    goods: document.querySelector('[data-try-live="البضاعة"]')?.textContent,
    total: document.querySelector('[data-try-live="الإجمالي"]')?.textContent,
    draftTotal: document.querySelector('[data-try-draft="الإجمالي"]')?.textContent,
  }));
  // the engine's own answer for the same cart, computed here with the same function the screen uses
  const engine = await page.evaluate(() => {
    const zones = [{
      key: 'cairo',
      name: 'القاهرة',
      states: ['EG-01', 'EG-25'],
      cost: 150,
      plain: 0,
      classes: {},
      sum: false,
    }];
    const facts = {
      lines: [{ found: true, price: 2650, stock: 'in', class: 'plain', varies: false }],
      coupons: {},
      deposit: { usual: 50, custom: 30 },
      free: { open: false, from: 20000 },
      tiers: [],
      usedBy: null,
      shipDoc: { zones },
    };
    // the site's own shipping rule, the same one the screen calls
    facts.ship = (state, kinds) => window.IBShipPrice.quoteOf(state, kinds, zones);
    const q = window.IBMoney.quoteOf(facts, { lines: [{ id: 943001, qty: 2 }], codes: [], state: 'EG-01' });
    return { goods: q.sums.goods, total: q.sums.total };
  });
  expect(shown.goods).toContain(String(engine.goods).replace(/\B(?=(\d{3})+(?!\d))/g, ','));
  expect(shown.total).toContain(String(engine.total).replace(/\B(?=(\d{3})+(?!\d))/g, ','));
  await page.screenshot({ path: '/downloads/sf024-try-1440.png' });
  // والمهم: العمودين مش زي بعض لما فيه مسودة — المسودة بتحمل شحن أغلى، فالمنشور 5,450 والمسودة 5,500
  expect(shown.draftTotal).not.toBe(shown.total);
  expect(shown.draftTotal).toContain('5,500');
  expect(shown.total).toContain('5,450');
});
