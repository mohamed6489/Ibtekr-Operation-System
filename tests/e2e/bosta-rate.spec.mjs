import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// «نجاح الاستلام (بوسطة)» (Safwat 22 Dec — docs/superpowers/plans/2026-12-22-bosta-rate.md; 0284): the customer's delivery success rate on
// Bosta next to «طريقة الدفع» on the order card and under «التقييم» in the customer panel — the number, its word and colour (above 70 high,
// 40–70 average, below 40 low, «جديد على بوسطة»), the arrow when the customer's new order moved it; each order keeps the rate it took;
// a customer never asked is asked once when his panel opens. Mock only: the asks it answered (mock.bostaRateCalls).
const ADMIN = 'admin.dev@ibtekr.local';
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page);
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });

async function signIn(page, hash) {
  await page.goto('/');
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  if (hash) await page.evaluate((x) => { location.hash = x; }, hash);
}
const at = () => new Date().toISOString();
const order = (id) => mock.orders.find((o) => o.id === id);
const rateOn = (page, id) => page.locator(`#orders .card[data-o="${id}"] .band [data-brate-of="${id}"]`);

test('the order card: the rate beside «طريقة الدفع» — number, word, colour and the arrow; «جديد على بوسطة»; an order still waiting shows a dash', async ({ page }) => {
  Object.assign(order(181668), { bosta_rate: 85, bosta_rate_state: 'rated', bosta_rate_trend: 'down', bosta_rate_at: at() });
  Object.assign(order(180686), { bosta_rate: 35.5, bosta_rate_state: 'rated', bosta_rate_trend: null, bosta_rate_at: at() });
  Object.assign(order(180656), { bosta_rate: null, bosta_rate_state: 'new', bosta_rate_trend: null, bosta_rate_at: at() });
  await signIn(page, 'orders');
  await expect(page.locator('#orders #list .card')).toHaveCount(3);
  const high = rateOn(page, 181668);
  await expect(high).toContainText('نجاح الاستلام:');
  // next to the payment method, in the green band
  expect(await high.evaluate((el) => !!el.previousElementSibling && el.previousElementSibling.textContent.includes('طريقة الدفع'))).toBe(true);
  const hb = high.locator('.brate');
  await expect(hb).toHaveText('85% · عالية↓');
  await expect(hb).toHaveClass(/s-ok/);
  await expect(hb.locator('.arr')).toHaveAttribute('aria-label', 'قلّت عن آخر مرة');
  await expect(hb).toHaveAttribute('title', /بوسطة/);
  const low = rateOn(page, 180686).locator('.brate');
  await expect(low).toHaveText('35.5% · ضعيفة'); await expect(low).toHaveClass(/s-err/); await expect(low.locator('.arr')).toHaveCount(0);
  const fresh = rateOn(page, 180656).locator('.brate');
  await expect(fresh).toHaveText('جديد على بوسطة'); await expect(fresh).toHaveClass(/s-proc/);
  // the band keeps the payment method and the rest as they were
  await expect(page.locator('#orders .card[data-o="181668"] .band')).toContainText('الدفع عند الاستلام');
  // a new order whose rate is still on its way: a dash that says so
  Object.assign(order(181668), { bosta_rate: null, bosta_rate_state: null, bosta_rate_trend: null, bosta_rate_at: null });
  await page.evaluate(() => window.IBOrders && window.IBOrders.refetch && window.IBOrders.refetch(['181668']));
  await expect(rateOn(page, 181668).locator('.brate')).toHaveText('—');
  await expect(rateOn(page, 181668).locator('.brate')).toHaveAttribute('title', 'لسه ماتقرتش من بوسطة');
});

test('the tiers are the plugin\'s: above 70 high, 40–70 average, below 40 low (the word says it without the colour)', async ({ page }) => {
  await signIn(page);
  const tiers = await page.evaluate(() => [70.1, 70, 40, 39.9, 0, 100].map((rate) => { const v = window.IBBostaRate.of({ rate, state: 'rated' }); return [v.word, v.tone, v.text]; }));
  expect(tiers).toEqual([['عالية', 'ok', '70.1% · عالية'], ['متوسطة', 'warn', '70% · متوسطة'], ['متوسطة', 'warn', '40% · متوسطة'], ['ضعيفة', 'err', '39.9% · ضعيفة'], ['ضعيفة', 'err', '0% · ضعيفة'], ['عالية', 'ok', '100% · عالية']]);
  const others = await page.evaluate(() => ['new', 'none', 'failed', null].map((state) => window.IBBostaRate.of({ rate: null, state }).text));
  expect(others).toEqual(['جديد على بوسطة', '—', '—', '—']);
  // the HTML escapes what it is handed
  expect(await page.evaluate(() => window.IBBostaRate.html({ rate: 80, state: 'rated', trend: 'up' }))).toContain('aria-label="زادت عن آخر مرة"');
});

test('the customer panel: the rate under «التقييم» — the customer\'s latest and its arrow; a customer with a rate is never asked', async ({ page }) => {
  const [c1] = mock.cs.customers;
  Object.assign(c1, { bosta_rate: 60, bosta_rate_state: 'rated', bosta_rate_trend: 'down', bosta_rate_at: at() });
  await signIn(page, '#cs-inbox');
  await page.waitForFunction(() => window.IBCS && window.IBCS.state() === 'ready');
  const P = page.locator('#pg-cs');
  await P.locator('.cs-list .cv').first().click();
  const hero = P.locator('.cs-panel [data-pn-hero]'); await expect(hero).toBeVisible();
  await expect(hero.locator('[data-pn-kv] > .k')).toHaveText(['تقييم العميل', 'التاجز', 'التقييم', 'نجاح الاستلام']);
  const tag = hero.locator('[data-pn-brate] .brate');
  await expect(tag).toHaveText('60% · متوسطة↓');
  await expect(tag).toHaveClass(/tg-orange/);
  expect(mock.bostaRateCalls || 0).toBe(0, 'a customer with a rate is never asked');
});

test('the customer panel: a customer never asked (no order since this) is asked once — the answer shows and is not asked again', async ({ page }) => {
  mock.bostaRateAnswer = { rate: 92 };
  await signIn(page, '#cs-inbox');
  await page.waitForFunction(() => window.IBCS && window.IBCS.state() === 'ready');
  const P = page.locator('#pg-cs');
  await P.locator('.cs-list .cv').first().click();
  const cell = P.locator('.cs-panel [data-pn-hero] [data-pn-brate]');
  await expect(cell.locator('.brate')).toHaveText('92% · عالية');
  await expect(cell.locator('.brate')).toHaveClass(/tg-success/);
  const first = mock.bostaRateAsked[0];
  expect(mock.bostaRateAsked).toEqual([first]);
  // another conversation (its own customer asked once too) and back: never a second ask for the first one
  await P.locator('.cs-list .cv').nth(1).click();
  await P.locator('.cs-list .cv').first().click();
  await expect(cell.locator('.brate')).toHaveText('92% · عالية');
  expect(mock.bostaRateAsked.filter((x) => x === first)).toEqual([first]);
  expect(new Set(mock.bostaRateAsked).size).toBe(mock.bostaRateAsked.length);
});

test('the customer panel: Bosta not answering leaves a dash and asks again only in a later session', async ({ page }) => {
  mock.bostaRateFail = true;
  await signIn(page, '#cs-inbox');
  await page.waitForFunction(() => window.IBCS && window.IBCS.state() === 'ready');
  const P = page.locator('#pg-cs');
  await P.locator('.cs-list .cv').first().click();
  await expect.poll(() => (mock.bostaRateAsked || []).length).toBe(1);
  const first = mock.bostaRateAsked[0];
  await P.locator('.cs-list .cv').nth(1).click(); await P.locator('.cs-list .cv').first().click();
  await page.waitForTimeout(300);
  expect(mock.bostaRateAsked.filter((x) => x === first)).toEqual([first], 'once a session even when Bosta did not answer');
  const cell = P.locator('.cs-panel [data-pn-hero] [data-pn-brate]');
  await expect(cell).toHaveText('—');
  await expect(cell.locator('[data-brate="failed"]')).toHaveAttribute('title', 'بوسطة ماردّتش على النسبة');
  // a light reload (from the list read before the ask) keeps the dash — never back to «بنسأل بوسطة…», never a second ask
  await page.evaluate(() => window.IBCS.load({ light: true }));
  await page.waitForFunction(() => window.IBCS.state() === 'ready');
  await expect(cell.locator('[data-brate="failed"]')).toHaveCount(1);
  await expect(cell.locator('[data-brate="asking"]')).toHaveCount(0);
  expect(mock.bostaRateAsked.filter((x) => x === first)).toEqual([first]);
});

test('decision 7: Bosta\'s answer fills its own cell (ib:cs-brate) and never asks for a redraw of the page; a light reload keeps it', async ({ page }) => {
  mock.bostaRateAnswer = { rate: 55 };
  let release = null; mock.bostaRateHold = new Promise((r) => { release = r; });
  await signIn(page, '#cs-inbox');
  await page.waitForFunction(() => window.IBCS && window.IBCS.state() === 'ready');
  const P = page.locator('#pg-cs');
  await P.locator('.cs-list .cv').first().click();
  const cell = P.locator('.cs-panel [data-pn-hero] [data-pn-brate]');
  await expect(cell.locator('[data-brate="asking"]')).toHaveText('بنسأل بوسطة…');
  await expect.poll(() => (mock.bostaRateAsked || []).length).toBe(1);
  const asked = mock.bostaRateAsked[0];
  // what the page is told from here (the inbox also redraws on its own — the 10 s check, a read mark — so the test reads what the answer
  // says, not whether a redraw happened): a whole page for this customer (ib:cs) — the old way, which closed a menu just opened — or his cell
  await page.evaluate(() => {
    window.__told = [];
    document.addEventListener('ib:cs', (e) => window.__told.push(['page', (e.detail && e.detail.customer) || null]));
    document.addEventListener('ib:cs-brate', (e) => window.__told.push(['cell', (e.detail && e.detail.id) || null]));
  });
  release();
  await expect(cell.locator('.brate')).toHaveText('55% · متوسطة');
  await expect(cell.locator('.brate')).toHaveClass(/tg-orange/);
  const told = await page.evaluate(() => window.__told);
  expect(told).toContainEqual(['cell', asked]);
  expect(told.filter((t) => t[0] === 'page' && t[1] === asked)).toEqual([]);
  // a light reload (a live signal, the 10 s check) builds the customers again from the list read before the answer: the rate stays
  await page.evaluate(() => window.IBCS.load({ light: true }));
  await page.waitForFunction(() => window.IBCS.state() === 'ready');
  await expect(cell.locator('.brate')).toHaveText('55% · متوسطة');
  await expect(cell.locator('[data-brate="asking"]')).toHaveCount(0);
  expect(mock.bostaRateAsked.length).toBe(1);
});

test('decision 8: Bosta «busy» (too many asks) keeps «بنسأل بوسطة…» and the panel asks again by itself a minute later — the answer then fills the cell', async ({ page }) => {
  mock.bostaRateAnswer = { rate: 31 }; mock.bostaRateBusy = 1;
  await page.addInitScript(() => { window.IB_RATE_RETRY_MS = 400; }); // a minute on the live site
  await signIn(page, '#cs-inbox');
  await page.waitForFunction(() => window.IBCS && window.IBCS.state() === 'ready');
  const P = page.locator('#pg-cs');
  await P.locator('.cs-list .cv').first().click();
  const cell = P.locator('.cs-panel [data-pn-hero] [data-pn-brate]');
  await expect.poll(() => (mock.bostaRateAsked || []).length).toBe(1);
  await expect(cell.locator('[data-brate="asking"]')).toHaveText('بنسأل بوسطة…');
  await expect(cell.locator('.brate')).toHaveText('31% · ضعيفة');
  await expect(cell.locator('.brate')).toHaveClass(/tg-error/);
  expect(mock.bostaRateAsked.length).toBe(2, 'the busy ask, then the one a minute later');
});

test('decision 8: still «busy» after two tries in the visit — a dash that says Bosta did not answer, no more asks', async ({ page }) => {
  mock.bostaRateBusy = 5;
  await page.addInitScript(() => { window.IB_RATE_RETRY_MS = 300; });
  await signIn(page, '#cs-inbox');
  await page.waitForFunction(() => window.IBCS && window.IBCS.state() === 'ready');
  const P = page.locator('#pg-cs');
  await P.locator('.cs-list .cv').first().click();
  const cell = P.locator('.cs-panel [data-pn-hero] [data-pn-brate]');
  await expect(cell.locator('[data-brate="failed"]')).toHaveAttribute('title', 'بوسطة ماردّتش على النسبة');
  await page.waitForTimeout(900);
  expect(mock.bostaRateAsked.length).toBe(3, 'the first ask and two more');
});
