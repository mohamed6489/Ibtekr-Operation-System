import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE } from './supabase-mock.mjs';
import { SHOP_FREE, SHOP_OPEN } from './imagine-mock.mjs';
import { ONE_LINE, openProduct, openStore, variation } from './imagine-store.mjs';

// «ابني أوضتك» and «جرّبها في أوضتك» on the store's product pages (decision 34 — docs/superpowers/plans/2026-12-23-imagine.md): the one line
// the store carries (app/imagine-buttons.js) draws them where the team said, on the products it said; the popup is downloaded when somebody
// reaches for a button and opens over the page, with the piece known; and it goes into the store's own cart. No page of ours is under it.
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => { test.skip(LIVE, 'asserts on the mocked Supabase'); pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message)); mock = await installSupabaseMock(page); });
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
const SOFA = 173671, LAMP = 4112001, ar = (id) => id + 1000000;
const ON = { ...SHOP_OPEN, buttons: { on: true, all: 'both' } };
const btns = (page) => page.locator('[data-imagine-buttons] button'), btn = (page, k) => page.locator(`[data-imagine-buttons] [data-imagine="${k}"]`);
const pop = (page) => page.locator('#ibtekr-imagine-over'), asked = () => mock.imagine.calls.map((c) => c.action);
const embed = (page) => { const n = []; page.on('request', (r) => { if (/imagine-embed\.js/.test(r.url())) n.push(1); }); return n; };
const photoOf = async (page, w, h) => ({ name: 'room.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(await page.evaluate(async ([a, b]) => { const c = document.createElement('canvas'); c.width = a; c.height = b; const x = c.getContext('2d'); x.fillStyle = '#c8b99a'; x.fillRect(0, 0, a, b); return c.toDataURL('image/jpeg', 0.8).split(',')[1]; }, [w, h]), 'base64') });
// where the buttons stand: the element right before their box and right after it
const around = (page) => page.evaluate(() => { const b = document.querySelector('[data-imagine-buttons]'), n = (e) => (e ? e.id || e.className.split(' ')[0] || e.tagName : ''); return [n(b.previousElementSibling), n(b.nextElementSibling), n(b.parentElement)]; });

test('both buttons on an Arabic product page, under «إضافة إلى السلة»: the team\'s words, 44px to the finger, and nothing else downloaded', async ({ page }) => {
  mock.imagine.cfg = { ...ON, buttons: { ...ON.buttons, note: { ar: 'صورة في أقل من دقيقة', en: '' } } }; const got = embed(page);
  await openProduct(page, { id: ar(SOFA) });
  await expect(btns(page)).toHaveText(['جرّبها في أوضتك', 'ابني أوضتك حواليها']); await expect(page.locator('[data-imagine-buttons] p')).toHaveText('صورة في أقل من دقيقة');
  expect((await around(page))[0]).toBe('cart'); expect(await page.locator('[data-imagine-buttons]').count()).toBe(1);
  for (const b of await btns(page).all()) { const r = await b.boundingBox(), s = await b.evaluate((e) => { const c = getComputedStyle(e); return [c.color, c.backgroundColor, c.borderRadius]; }); expect(Math.round(r.height)).toBeGreaterThanOrEqual(44); expect(s[2]).toBe('6px'); expect(s[1]).not.toBe('rgb(204, 0, 0)'); } // the theme's red button is not ours
  expect(asked()).toEqual(['buttons']); expect(got).toEqual([]);
  expect(await page.evaluate(() => document.getElementById('ibtekr-imagine-over'))).toBe(null);
});

test('«جرّبها في أوضتك»: the window is there with the press, the piece of the page known; photo · place · picture · the store\'s cart — the page is where it was', async ({ page }) => {
  mock.imagine.cfg = ON; const st = await openProduct(page, { id: ar(SOFA) }); await page.evaluate(() => window.scrollTo(0, 60)); const url = page.url();
  await btn(page, 'piece').click(); await expect(pop(page).getByRole('dialog', { name: 'جرّب القطعة في أوضتك' })).toBeVisible();
  await expect(pop(page).locator('.v-photo')).toBeVisible(); await expect(pop(page).locator('.sp-steps li')).toHaveCount(2); // the piece is known: two steps
  expect(asked().filter((a) => a !== 'track')).toEqual(['buttons', 'config', 'items']); // no shelf, no designs
  expect(await page.evaluate(() => document.elementFromPoint(400, 20).id)).toBe('ibtekr-imagine-over'); // over the store's header
  await pop(page).locator('[data-sp-photo]').first().setInputFiles(await photoOf(page, 1600, 1200)); await expect(pop(page).locator('.v-place #spPiece')).toBeVisible();
  await pop(page).locator('#spNext').click(); await expect(pop(page).locator('#spBa input')).toBeVisible();
  const call = mock.imagine.shopCalls[0]; expect(call.items).toEqual([SOFA]); expect(call.shape).toBe('wide'); expect(call.photo).toMatch(/^data:image\/jpeg/);
  await pop(page).locator('[data-sp-add]').click(); await expect(pop(page).locator('.v-added')).toBeVisible(); expect(st.batches).toEqual([[['items', { id: SOFA, quantity: 1 }]]]);
  await expect(page.locator('.wd-cart-number')).toHaveText('1');
  await page.keyboard.press('Escape'); await expect(pop(page).locator('.sp')).toHaveCount(0);
  expect([page.url(), await page.evaluate(() => [Math.round(scrollY), history.state, document.documentElement.style.overflow])]).toEqual([url, [60, null, '']]);
  await expect(btn(page, 'piece')).toBeFocused();
  // pressed again: at once, where it was, and nothing asked again
  const n = asked().filter((a) => a !== 'track').length; await btn(page, 'piece').click(); await expect(pop(page).locator('#spBa')).toBeVisible(); expect(asked().filter((a) => a !== 'track').length).toBe(n);
  expect(mock.imagine.counts.filter((c) => c[0] === 'try').map((c) => c[1])).toEqual([String(SOFA), String(SOFA)]);
});

test('«ابني أوضتك حواليها»: the room of the piece is chosen already, and the design is built around it', async ({ page }) => {
  mock.imagine.cfg = ON; const st = await openProduct(page, { id: ar(SOFA) }); await btn(page, 'room').click();
  await expect(pop(page).getByRole('dialog', { name: 'ابني أوضتك' })).toBeVisible(); await expect(pop(page).locator('[data-sp-room="living"]')).toHaveAttribute('aria-pressed', 'true');
  await pop(page).locator('#spNext').click(); await pop(page).locator('[data-sp-size="6x5"]').click(); await pop(page).locator('#spNext').click(); await expect(pop(page).locator('[data-sp-style="boho"]')).toHaveAttribute('aria-pressed', 'true');
  await pop(page).locator('#spNext').click(); await pop(page).locator('#sbmin').waitFor(); await pop(page).locator('#spNext').click();
  await expect(pop(page).locator('.v-result .sp-list')).toContainText('كنبة بامبو عسلي', { timeout: 10000 });
  await pop(page).locator('[data-sp-add]').click(); await expect(pop(page).locator('.v-added')).toBeVisible(); expect(st.batches[0].map((x) => (x[1] || {}).id)).toContain(SOFA);
});

test('a product in colours: the one picked on its page goes into the cart with no second question; none picked = asked there', async ({ page }) => {
  const sofa = mock.imagine.products.find((p) => p.id === SOFA); sofa.type = 'variable'; mock.imagine.cfg = ON;
  const st = await openProduct(page, { id: ar(SOFA), options: [variation(71, 'اللون: بيج', 18500), variation(72, 'اللون: بني', 18900)] });
  const make = async () => { await btn(page, 'piece').click(); await pop(page).locator('#spNoPhoto').click(); await pop(page).locator('[data-sp-vroom="living"]').click(); await pop(page).locator('#spNext').click(); await pop(page).locator('#spNext').click(); await expect(pop(page).locator('#spBa')).toBeVisible(); };
  await page.selectOption('#colour', '72'); await make(); await pop(page).locator('[data-sp-add]').click(); await expect(pop(page).locator('.v-added')).toBeVisible();
  expect(st.batches).toEqual([[['items', { id: 72, quantity: 1 }]]]);
  await page.keyboard.press('Escape'); await page.selectOption('#colour', ''); await btn(page, 'piece').click(); await pop(page).locator('[data-sp-add]').click(); await expect(pop(page).locator('[data-shop-opt]')).toHaveCount(2);
  await pop(page).locator('[data-shop-opt]').first().click(); await expect.poll(() => st.batches.length).toBe(2); expect(st.batches[1]).toEqual([['items', { id: 71, quantity: 1 }]]);
});

for (const [place, where] of [['after', ['cart', '', 'elementor-widget-container']], ['before', ['', 'cart', 'elementor-widget-container']], ['price', ['price', '', 'elementor-widget']], ['gallery', ['IMG', '', 'wd-gallery-images']]]) {
  test(`where they stand — ${place}: beside the page's own ${place === 'price' ? 'price' : place === 'gallery' ? 'picture' : 'form'}, never the sticky bar's or a card's; back in place when the theme draws again`, async ({ page }) => {
    mock.imagine.cfg = { ...ON, buttons: { on: true, place, all: 'both' } }; await openProduct(page, { id: ar(SOFA), options: [variation(71, 'اللون: بيج', 18500)] });
    await expect(btns(page)).toHaveCount(2); expect(await around(page)).toEqual(where);
    await page.selectOption('#colour', '71'); await expect(btns(page)).toHaveCount(2); expect(await around(page)).toEqual(where);
    if (place === 'gallery') { const g = await page.locator('.wd-gallery-images').boundingBox(), b = await page.locator('[data-imagine-buttons]').boundingBox(); expect(b.x).toBeGreaterThanOrEqual(g.x); expect(b.y + b.height).toBeLessThanOrEqual(g.y + g.height); }
  });
}

test('a product with no «أضف للسلة» = under its price; one button alone; a product not chosen, a sold-out one, and a page that is not a product\'s = nothing', async ({ page }) => {
  mock.imagine.cfg = { ...ON, buttons: { on: true, cats: { 241: 'piece' }, products: { [LAMP]: 'none' } } };
  await openProduct(page, { id: ar(SOFA), form: false }); await expect(btns(page)).toHaveText(['جرّبها في أوضتك']); expect((await around(page))[0]).toBe('price');
  for (const id of [ar(LAMP), 165226, 555]) { await page.unrouteAll({ behavior: 'ignoreErrors' }); mock = await installSupabaseMock(page); mock.imagine.cfg = { ...ON, buttons: { on: true, all: 'both', products: { [LAMP]: 'none' } } }; await openProduct(page, { id, slug: 'x' + id }); await expect.poll(asked).toEqual(['buttons']); await expect(btns(page)).toHaveCount(0); }
  await page.unrouteAll({ behavior: 'ignoreErrors' }); mock = await installSupabaseMock(page); mock.imagine.cfg = ON; await openStore(page, { path: '/ar/', inner: '<h2>الرئيسية</h2>' + ONE_LINE }); await page.waitForTimeout(300); expect(asked()).toEqual([]);
});

test('an English page: English words, its own number, the English cart', async ({ page }) => {
  mock.imagine.cfg = ON; const st = await openProduct(page, { id: SOFA, lang: 'en', name: 'Honey Bamboo Sofa' }); await expect(btns(page)).toHaveText(['See it in your room', 'Build a room around it']);
  await btn(page, 'piece').click(); await expect(pop(page).getByRole('dialog', { name: 'See it in your room' })).toBeVisible(); await expect(pop(page).locator('.v-photo')).toBeVisible();
  expect(await pop(page).locator('.im-root').getAttribute('dir')).toBe('ltr'); expect(st.calls.every((c) => c.startsWith('en '))).toBe(true);
});

test('no more pictures this week = «جرّبها» comes off every product page, and «ابني أوضتك» stays', async ({ page }) => {
  mock.imagine.cfg = { ...ON, room_week: 0 }; await openProduct(page, { id: ar(SOFA) }); await expect(btns(page)).toHaveText(['ابني أوضتك حواليها']);
});

// decision 37: the free tool's share of the day
test('the free tool\'s day is used up = «جرّبها» comes off the same way and is back by itself; pressed on a page opened before that, the popup says tomorrow', async ({ page }) => {
  mock.imgTools = { linked: ['cloudflare'], low: ['cloudflare'] }; mock.imagine.cfg = { ...ON, ...SHOP_FREE }; await openProduct(page, { id: ar(SOFA) }); await expect(btns(page)).toHaveText(['ابني أوضتك حواليها']);
  mock.imgTools.low = []; await page.reload(); await expect(btns(page)).toHaveText(['جرّبها في أوضتك', 'ابني أوضتك حواليها']);
  mock.imgTools.low = ['cloudflare']; await btn(page, 'piece').click(); await expect(pop(page).locator('.v-photo .empty b')).toHaveText('صور النهارده خلصت'); await expect(pop(page).locator('#spToRoom')).toBeVisible(); expect(mock.imagine.shopCalls || []).toEqual([]);
});

test('a link of the store\'s (a banner, a menu) opens the popup over the page it is on, and the address stays that page\'s; the page off = «تخيّل جاي قريب»', async ({ page }) => {
  mock.imagine.cfg = SHOP_OPEN; await openStore(page, { path: '/ar/', inner: `<h2>الرئيسية</h2><p><a id="b1" href="#imagine-room">ابني أوضتك</a> <a id="b2" href="/ar/#imagine-piece">جرّب قطعة</a></p>` + ONE_LINE });
  await page.locator('#b1').click(); await expect(pop(page).locator('.v-room')).toBeVisible(); await expect(pop(page).locator('[data-sp-room][aria-pressed="true"]')).toHaveCount(0); expect(new URL(page.url()).hash).toBe('');
  await page.goBack(); await expect(pop(page).locator('.sp')).toHaveCount(0); expect(new URL(page.url()).pathname).toBe('/ar/'); // the phone's Back closes it, the page stays
  await page.locator('#b2').click(); await expect(pop(page).locator('.v-pick .ptile').first()).toBeVisible(); await page.keyboard.press('Escape');
  mock.imagine.on = false; await page.goto('about:blank'); await page.goto('/ar/#imagine-room'); await expect(pop(page).getByText('تخيّل جاي قريب')).toBeVisible(); expect(new URL(page.url()).hash).toBe(''); await page.keyboard.press('Escape'); await expect(pop(page).locator('.sp')).toHaveCount(0);
});

test('the popup\'s file does not come = a word, and the button is there to press again; the server does not answer = «جرّب تاني» inside the window', async ({ page }) => {
  mock.imagine.cfg = ON; let down = true; await openProduct(page, { id: ar(SOFA) }); await page.route('**/imagine-embed.js', (r) => (down ? r.abort() : r.continue()));
  await btn(page, 'piece').click(); await expect(page.getByRole('alert')).toContainText('مقدرناش نفتحها'); await expect(btn(page, 'piece')).not.toHaveAttribute('aria-busy');
  down = false; mock.imagine.busy = true; await btn(page, 'piece').click(); await expect(pop(page).locator('#spRetry')).toBeVisible(); mock.imagine.busy = false; await pop(page).locator('#spRetry').click(); await expect(pop(page).locator('.v-photo')).toBeVisible();
});

// found on 29 Dec on a copy of a stage page: WP Rocket's «Minify JS» takes a copy of a script from outside and serves it from the store's own
// /wp-content/cache/min/1/ — the button was there, and the popup's file was asked for next to the copy, where it is not
test('the store\'s own copy of the file (WP Rocket\'s, an old line without «data-no-minify»): the popup\'s file still comes from our address', async ({ page }) => {
  mock.imagine.cfg = ON; const asked = [], file = (f) => ({ contentType: 'application/javascript', body: readFileSync(new URL('../../app/' + f, import.meta.url), 'utf8') });
  await page.route(/imagine-embed\.js/, (r) => { asked.push(r.request().url()); return r.request().url().startsWith('https://operation-system.ibtekr.club/') ? r.fulfill(file('imagine-embed.js')) : r.fulfill({ status: 404, body: '' }); });
  await page.route('**/wp-content/cache/min/1/imagine-buttons.js*', (r) => r.fulfill(file('imagine-buttons.js')));
  await openProduct(page, { id: ar(SOFA), end: '<script src="/wp-content/cache/min/1/imagine-buttons.js?ver=1798532426" data-minify="1" data-cfasync="false" nowprocket defer></' + 'script>' });
  await btn(page, 'piece').click(); await expect(pop(page).locator('.v-photo')).toBeVisible(); await expect(page.getByRole('alert')).toHaveCount(0);
  expect(asked).toEqual(['https://operation-system.ibtekr.club/imagine-embed.js']);
});

test('closed while it was coming = it does not open by itself; the piece sold out meanwhile is said', async ({ page }) => {
  mock.imagine.cfg = ON; await openProduct(page, { id: ar(SOFA) }); await expect(btns(page)).toHaveCount(2); let hold = null; const held = new Promise((ok) => { hold = ok; });
  await page.route('**/functions/v1/imagine', async (r) => { await held; return r.fallback(); }); await btn(page, 'piece').click(); await expect(pop(page).locator('.sp-skel')).toBeVisible(); await page.keyboard.press('Escape'); hold(); await page.waitForTimeout(500); await expect(pop(page).locator('.sp')).toHaveCount(0);
  mock.imagine.products.find((p) => p.id === SOFA).stock_status = 'outofstock'; await page.reload(); mock.imagine.products.find((p) => p.id === SOFA).stock_status = 'instock'; await page.reload(); await expect(btns(page)).toHaveCount(2); mock.imagine.products.find((p) => p.id === SOFA).stock_status = 'outofstock';
  await btn(page, 'piece').click(); await expect(pop(page).getByText('القطعة دي مش متاحة دلوقتي')).toBeVisible();
});

test.describe('390px', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('on a phone: the buttons are as wide as the column, no sideways scroll, and the popup is the whole screen', async ({ page }) => {
    mock.imagine.cfg = { ...ON, buttons: { ...ON.buttons, layout: 'stack' } }; await openProduct(page, { id: ar(SOFA), mobileBar: true }); await expect(btns(page)).toHaveCount(2);
    const f = await page.locator('.elementor-widget-container form.cart').boundingBox(); for (const b of await btns(page).all()) { const r = await b.boundingBox(); expect(Math.round(r.width)).toBe(Math.round(f.width)); expect(Math.round(r.height)).toBeGreaterThanOrEqual(44); }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    await btn(page, 'piece').tap(); const w = await pop(page).locator('.sp').boundingBox(); expect([Math.round(w.x), Math.round(w.width), Math.round(w.height)]).toEqual([0, 390, 844]); await expect(pop(page).locator('.v-photo')).toBeVisible();
    expect(await page.evaluate(() => { const r = document.querySelector('.chat-bubble').getBoundingClientRect(); return document.elementFromPoint(r.x + 27, r.y + 27).id; })).toBe('ibtekr-imagine-over'); // the store's WhatsApp bubble is under it
  });
});
