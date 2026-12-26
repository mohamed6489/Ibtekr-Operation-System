import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE } from './supabase-mock.mjs';
import { openStore, variation, TWO_LINES } from './imagine-store.mjs';

// «تخيّل مع ابتكر» inside a page of the store (decisions 25 / 26 / 29 — docs/superpowers/plans/2026-12-23-imagine.md): the generated
// app/imagine-embed.js on a page with the theme's header, boxes, footer, styles and side cart (imagine-store.mjs) — it fills the page from
// the header to the footer, neither side's styles touch the other, it speaks the page's language, and «أضف للعربة» is the store's own cart.
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => { test.skip(LIVE, 'asserts on the mocked Supabase'); pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message)); mock = await installSupabaseMock(page); });
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
const BOHO = '0e0a0000-0000-4000-8000-000000000001', MODERN = '0e0a0000-0000-4000-8000-000000000002';
const TIERS = { sell: { discount: 5, tiers: [{ min: 10000, pct: 5 }, { min: 20000, pct: 8 }, { min: 40000, pct: 12 }], coupon: 'imagine', whatsapp: '201040353675', oos: 'alt', name: { ar: 'تخيّل مع ابتكر', en: 'Imagine' }, disclaimer: { ar: 'تنويه', en: 'Note' } } };
const box = (page) => page.evaluate(() => { const e = document.getElementById('ibtekr-imagine').getBoundingClientRect(), y = window.scrollY, r = (s) => document.querySelector(s).getBoundingClientRect(); return { x: e.x, w: e.width, top: e.top + y, end: e.bottom + y, header: r('header').bottom + y, footer: r('footer').top + y, body: r('body').width, over: document.documentElement.scrollWidth - document.documentElement.clientWidth }; });
const piece = (id) => mock.imagine.products.find((p) => p.id === id);
const toast = (page) => page.locator('#ibtekr-imagine-over #toast');

for (const [w, h, touch] of [[1440, 900, false], [820, 1180, true], [390, 844, true]]) {
  test.describe(w + 'px', () => {
    test.use({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch });
    test(`the page of the store on ${w}px: from the header to the footer, the whole width, no sideways scroll — and its bar over the theme's`, async ({ page }) => {
      await openStore(page, { mobileBar: touch, hash: '#look-' + BOHO });
      await expect(page.getByRole('heading', { name: 'صالة بوهو دافية' })).toBeVisible();
      await expect.poll(async () => { const b = await box(page); return [Math.round(b.top - b.header), Math.round(b.end - b.footer), Math.round(b.x), Math.round(b.w - b.body), b.over]; }).toEqual([0, 0, 0, 0, 0]);
      await expect(page.locator('.hd, .own-end, #cartBtn')).toHaveCount(0); // the store's header, footer and cart are the page's
      if (!touch) return; // the bar with the total stands on the theme's toolbar, not under it
      await expect.poll(() => page.evaluate(() => { const s = document.getElementById('ibtekr-imagine').shadowRoot.querySelector('.sticky-buy').getBoundingClientRect(); return Math.round(document.querySelector('.wd-toolbar').getBoundingClientRect().top - s.bottom); })).toBe(0);
    });
  });
}

test('the theme\'s styles stay out and ours stay in; the store\'s own page keeps its look; pasted twice = one page', async ({ page }) => {
  await openStore(page, { inner: TWO_LINES + '<p class="card" id="theirs">نص من المتجر</p>' + TWO_LINES });
  const h1 = page.getByRole('heading', { level: 1 }); await expect(h1).toHaveCount(1);
  const css = await h1.evaluate((e) => { const s = getComputedStyle(e); return [s.color, s.textTransform, s.fontFamily]; });
  expect(css[0]).not.toBe('rgb(255, 0, 0)'); expect(css[1]).toBe('none'); expect(css[2]).toContain('Cairo');
  expect(await page.locator('#theirs').evaluate((e) => { const s = getComputedStyle(e); return [s.backgroundColor, s.borderTopWidth]; })).toEqual(['rgba(0, 0, 0, 0)', '0px']);
  expect(await page.title()).toBe('صفحة من المتجر');
});

test('an English page of the store = the page in English; the store\'s own # stays its own', async ({ page }) => {
  await openStore(page, { lang: 'en', path: '/imagine/', hash: '#tab-reviews' });
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Imagine with Ibtekr');
  expect(await page.evaluate(() => location.hash)).toBe('#tab-reviews');
  await expect(page.locator('#langBtn')).toHaveCount(0);
});

test('«أضف للعربة»: the whole design in one call to the store\'s cart, the coupon of the value it reaches with it, then the theme\'s side cart — which closes by itself', async ({ page }) => {
  mock.imagine.cfg = TIERS;
  const st = await openStore(page, { hash: '#look-' + BOHO, coupons: ['imagine-20000'] });
  await expect(page.getByRole('heading', { name: 'صالة بوهو دافية' })).toBeVisible();
  await expect.poll(() => st.calls).toEqual(['GET ar /cart']); // the cart's key is asked for before the tap
  await page.locator('#ibtekr-imagine [data-dq="170494"][data-d="1"]').click();
  await page.locator('#ibtekr-imagine [data-addlook]:visible').first().click();
  await expect(page.locator('.cart-widget-side')).toHaveClass(/wd-opened/);
  expect(st.batches).toEqual([[['items', { id: 173671, quantity: 1 }], ['items', { id: 170494, quantity: 2 }], ['items', { id: 132414, quantity: 1 }], ['items', { id: 133025, quantity: 1 }], ['apply-coupon', { code: 'imagine-20000' }]]]);
  await expect(page.locator('.wd-cart-number')).toHaveText('5'); await expect(page.locator('[data-side="173671"]')).toBeVisible();
  await expect(toast(page)).toBeHidden(); // the side cart says it
  expect(mock.imagine.counts.filter((c) => c[0] === 'cart').length).toBe(1);
  await page.mouse.move(900, 300); await expect(page.locator('.cart-widget-side')).not.toHaveClass(/wd-opened/, { timeout: 8000 });
});

test('«ابني أوضتك» over a page of the store (decision 31): above its header, the page still under it, one call to its cart, the header\'s counter — and «روح للسلة» = the store\'s cart', async ({ page }) => {
  const st = await openStore(page, { hash: '#look-' + BOHO }); await expect(page.getByRole('heading', { name: 'صالة بوهو دافية' })).toBeVisible();
  await page.evaluate(() => { location.hash = 'imagine-room'; }); const pop = page.locator('#ibtekr-imagine-over');
  await expect(pop.getByRole('dialog', { name: 'ابني أوضتك' })).toBeVisible(); expect(new URL(page.url()).hash).toBe('#look-' + BOHO); // the page keeps the address it had
  expect(await page.evaluate(() => document.elementFromPoint(720, 20).id)).toBe('ibtekr-imagine-over'); // the header is under it
  expect(await page.evaluate(() => { window.scrollBy(0, 300); return getComputedStyle(document.documentElement).overflow; })).toBe('hidden');
  await pop.locator('[data-sp-room="living"]').click(); await pop.locator('[data-sp-size="6x5"]').click(); await pop.locator('#spNext').click(); await pop.locator('[data-sp-style="boho"]').click(); await pop.locator('#spNext').click(); await pop.locator('#sbmin').waitFor(); await pop.locator('#spNext').click();
  await expect(pop.locator('.v-result .board')).toBeVisible({ timeout: 10000 }); const n = await pop.locator('[data-sp-ck]:checked').count();
  await pop.locator('[data-sp-add]').click(); await expect(pop.locator('.v-added')).toBeVisible();
  expect(st.batches.length).toBe(1); expect(st.batches[0].filter(([p]) => p === 'items').length).toBe(n);
  await expect(page.locator('.wd-cart-number')).toHaveText(String(st.cart.reduce((s, x) => s + x.qty, 0))); await expect(page.locator('.cart-widget-side')).not.toHaveClass(/wd-opened/); // no side cart over the popup
  await page.route('**/cart/', (r) => (r.request().isNavigationRequest() ? r.fulfill({ status: 200, contentType: 'text/html', body: '<h1>السلة</h1>' }) : r.fallback()));
  await pop.locator('#spCart').click(); await expect(page).toHaveURL(/\/cart\/$/);
});

test('the side cart closes though the mouse rests where it comes, and stays while the shopper is in it', async ({ page }) => {
  await openStore(page, { hash: '#look-' + BOHO }); await expect(page.getByRole('heading', { name: 'صالة بوهو دافية' })).toBeVisible(); const side = page.locator('.cart-widget-side');
  const add = page.locator('#ibtekr-imagine [data-addlook]:visible').first(); const go = async () => { await add.focus(); await page.keyboard.press('Enter'); await expect(side).toHaveClass(/wd-opened/); };
  await page.mouse.move(160, 400); await go(); await expect(side).not.toHaveClass(/wd-opened/, { timeout: 8000 }); // it slid in under a mouse nobody moved
  await go(); await page.waitForTimeout(500); await page.mouse.move(150, 420, { steps: 3 }); await page.waitForTimeout(5600); await expect(side).toHaveClass(/wd-opened/);
});

test('the discount follows the cart: a lower one of ours comes off, a coupon the shopper put there is left alone', async ({ page }) => {
  mock.imagine.cfg = TIERS;
  const ours = await openStore(page, { hash: '#look-' + MODERN, coupons: ['imagine-10000', 'imagine-40000'], codes: ['imagine-10000'], cart: [{ id: 5, qty: 1, price: 19000 }] });
  await page.locator('#ibtekr-imagine [data-addlook]:visible').first().click();
  await expect.poll(() => ours.batches.length).toBe(1);
  expect(ours.batches[0].slice(-2)).toEqual([['remove-coupon', { code: 'imagine-10000' }], ['apply-coupon', { code: 'imagine-40000' }]]);
  await page.unrouteAll({ behavior: 'ignoreErrors' }); mock = await installSupabaseMock(page); mock.imagine.cfg = TIERS;
  const theirs = await openStore(page, { hash: '#look-' + MODERN, coupons: ['imagine-20000'], codes: ['ibtekr10'] });
  await page.reload(); await page.locator('#ibtekr-imagine [data-addlook]:visible').first().click();
  await expect.poll(() => theirs.batches.length).toBe(1); expect(theirs.batches[0].every(([p]) => p === 'items')).toBe(true);
});

test('a piece in colours is asked about from what the store has now; the sheet closed = nothing added', async ({ page }) => {
  Object.assign(piece(165226), { type: 'variable', stock_status: 'instock' });
  const st = await openStore(page, { hash: '#look-' + MODERN, options: { 1165226: [variation(71, 'لون: أبيض', 5200), variation(72, 'لون: أسود', 5300, false), variation(73, 'لون: بيج', 5400)] } });
  const add = page.locator('#ibtekr-imagine [data-addlook]:visible').first(), opts = page.locator('#ibtekr-imagine-over [data-shop-opt]');
  await add.click(); await expect(opts).toHaveCount(3); await expect(opts.nth(1)).toBeDisabled(); await expect(opts.first()).toContainText('لون: أبيض');
  await page.keyboard.press('Escape'); await expect(toast(page)).toContainText('ماضفناش حاجة للعربة'); expect(st.batches).toEqual([]);
  await add.click(); await opts.nth(2).click(); await expect(page.locator('.cart-widget-side')).toHaveClass(/wd-opened/);
  expect(st.batches).toEqual([[['items', { id: 173669, quantity: 1 }], ['items', { id: 73, quantity: 1 }]]]);
  expect(st.calls.filter((c) => c.includes('/products')).length).toBe(1); // asked while the design was open, once
});

test('a piece the store refuses is named and the rest goes in; a key that grew old is asked again; a store that does not answer is said', async ({ page }) => {
  piece(165226).stock_status = 'instock';
  const st = await openStore(page, { hash: '#look-' + MODERN, refuse: { 165226: 'عفواً، المنتج ده مش متوفر.' }, slowShow: 3000 }); // the button is the shopper's again when the store has answered, not when the side cart opens
  await expect.poll(() => st.calls.length).toBe(1); st.nonce = 'n2'; // the page was open for a day
  const add = page.locator('#ibtekr-imagine [data-addlook]:visible').first(); await add.click();
  await expect(toast(page)).toContainText('الباقي اتضاف، ودي لأ'); await expect(toast(page)).toContainText('مش متوفر');
  expect(st.batches.length).toBe(2); expect(st.cart.map((x) => x.id)).toEqual([173669]);
  st.down = true; await expect(add).toBeEnabled(); await add.click(); await expect(toast(page)).toContainText('المتجر ماضفش');
});

test('what the Arabic store does not sell is shown as sold out there, with one in its place — and is on sale in English; a dearer Arabic price is the one shown', async ({ page }) => {
  piece(173671)._arOff = true; piece(170494)._arPrice = 5100;
  const st = await openStore(page, { hash: '#look-' + BOHO });
  const row = page.locator('#ibtekr-imagine #row-173671'); await expect(row).toContainText('نفد'); await expect(row.locator('.alt')).toContainText('كنبة كتان');
  await expect(page.locator('#ibtekr-imagine #row-170494')).toContainText('٥٬١٠٠');
  await page.locator('#ibtekr-imagine [data-addlook]:visible').first().click(); await expect.poll(() => st.batches.length).toBe(1);
  expect(st.batches[0].map((x) => x[1].id)).toEqual([170494, 132414, 133025]);
  await row.locator('[data-rep]').click(); await expect(page.locator('#ibtekr-imagine #row-173669')).toContainText('اتبدّل');
  await openStore(page, { lang: 'en', path: '/imagine/', hash: '#look-' + MODERN });
  await page.goto('/imagine/#look-' + BOHO); await page.reload();
  await expect(page.locator('#ibtekr-imagine #row-170494')).toContainText('4,200');
});
