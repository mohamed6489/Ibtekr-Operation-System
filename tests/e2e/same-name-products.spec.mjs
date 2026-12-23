import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// One name on many products in the assistants' chat (Safwat 22 Dec — «ابدأ بالرابع»; docs/superpowers/plans/2026-12-23-same-name-products.md):
// the products step says how many carry the name, shows each one's size, colour, price and maker, narrows by them (or by the words typed
// with the name), keeps its matches while the member picks, and the delete's confirmation names each product by its photo, size and SKU.
// Mock only.
const ADMIN = 'admin.dev@ibtekr.local'; const NAME = 'Handmade Macrame Wall Hanging'; const PIC = 'https://shop.test/wp-content/uploads/';
let mock = null; let pageErrors = [];
// 20 products of one name: three makers, four sizes as the site writes them, three colours (every fifth without an Arabic translation)
const SIZES = [['60*90 cm', '60*90 سم'], ['100 * 200 cm', '100*200 سم'], ['45cm*70cm', '45*70 سم'], ['', '']]; const COLORS = [['Beige', 'بيج'], ['White', 'ابيض'], ['Natural Wood', 'خشب طبيعى']];
function twenty(m) {
  const base = m.products.find((p) => p.id === 9001); const makers = [9001, 9002, 9004].map((id) => m.products.find((p) => p.id === id).vendor_id); // Art Craft · Antikiano · Bian eg
  for (let i = 0; i < 20; i += 1) {
    const id = 9500 + i; const [sz, col] = [SIZES[i % 4], COLORS[i % 3]]; const ar = i % 5 !== 4; const price = 500 + i * 10;
    const one = { ...base, id, sku: 'IBTMA' + (1000 + i), name: NAME, image_url: PIC + id + '.webp', vendor_id: makers[i % 3], status: i === 7 ? 'draft' : 'publish', regular_price: price + 200, sale_price: price, price, total_sales: 0,
      translation_ids: ar ? { en: id, ar: id + 100 } : { en: id }, attrs: { size: sz[0] ? [sz[0]] : [], colors: [col[0]] } };
    m.products.push(one); if (ar) m.products.push({ ...one, id: id + 100, name: 'معلقة حائط مكرمية', lang: 'ar', attrs: { size: sz[1] ? [sz[1]] : [], colors: [col[1]] } });
  }
  m.products.push({ ...base, id: 9700, sku: 'IBTMA1000-60', name: NAME + ' - 60*90 Cm', type: 'variation', translation_ids: {} }); // a variation's row in the mirror: no product
}
const pics = (page) => page.route(PIC + '**', (route) => route.fulfill({ contentType: 'image/gif', body: Buffer.from('R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==', 'base64') }));
test.beforeEach(async ({ page }) => { test.skip(LIVE, 'the mocked Supabase only'); pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message)); mock = await installSupabaseMock(page, { agentRules: true }); twenty(mock); await pics(page); });
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
const pg = (page) => page.locator('#pg-ai');
async function login(page) {
  await page.goto('/'); await expect(page.locator('#login')).toBeVisible();
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW); await page.getByRole('button', { name: 'دخول', exact: true }).click(); await expect(page.locator('#root')).toBeVisible();
}
async function flow(page, text, id) { // the ops assistant's chat, and the steps the message starts
  await login(page); await page.evaluate(() => { location.hash = '#ai'; }); await expect(pg(page)).toBeVisible();
  await pg(page).getByRole('tab', { name: /التشغيل/ }).click(); await expect(pg(page).getByRole('tab', { name: /التشغيل/, selected: true })).toBeVisible();
  await pg(page).locator('#mk-ask').fill(text); await pg(page).locator('[data-mk-ask]').click(); const card = pg(page).locator('[data-cf="' + id + '"]'); await expect(card).toBeVisible(); return card;
}
const look = async (card, q) => { await card.locator('[data-cf-in]').fill(q); await card.locator('[data-cf-in]').press('Enter'); };
const pick = async (page, card, key, name) => { await card.locator('[data-cf-facet="' + key + '"]').click(); await page.getByRole('option', { name }).click(); };
const plain = (s) => s.replace(/[\u2066-\u2069]/g, ''); // the invisible isolates around a size

test('«امسح منتج» on a name 20 products carry: all of them counted, each with its facts, narrowed by maker and size; a pick keeps the list; the confirmation names each by its size and SKU', async ({ page }) => {
  mock.pushEnabled = true; const card = await flow(page, 'امسح منتج', 'trash'); await look(card, NAME);
  const found = card.locator('[data-cf-found]'); await expect(found).toContainText('20 منتج بالاسم ده'); await expect(found).toContainText('اختار المبتكر أو المقاس أو اللون عشان توصل أسرع');
  const cards = card.locator('[data-cf-product]'); await expect(cards).toHaveCount(6); await expect(card.locator('[data-cf-product="9700"]')).toHaveCount(0); await expect(card.locator('[data-cf-more]')).toHaveText('وريني كمان (14)');
  // the name is said once above: a card opens with its size, then the colour and the price, the maker, the SKU
  const one = card.locator('[data-cf-product="9518"]'); expect(plain(await one.innerText()).split('\n').map((x) => x.trim()).filter(Boolean)).toEqual(['45×70 سم', 'بيج · 680 ج.م', 'Art Craft', 'IBTMA1018']);
  expect(plain(await one.getAttribute('aria-label'))).toBe(NAME + ' — 45×70 سم — بيج — 680 ج.م — Art Craft — IBTMA1018');
  await card.locator('[data-cf-more]').click(); await expect(cards).toHaveCount(18); await card.locator('[data-cf-more]').click(); await expect(cards).toHaveCount(20); await expect(card.locator('[data-cf-more]')).toHaveCount(0);
  await expect(card.locator('[data-cf-product="9507"]')).toContainText('مسودة'); // not on the shop: said
  // narrowed: each list's counts follow the other pick; no «ضيفهم كلهم» in a delete
  await pick(page, card, 'maker', /Antikiano/); await expect(found).toContainText('7 من 20 منتج'); await expect(cards).toHaveCount(6);
  await card.locator('[data-cf-facet="size"]').click(); await expect(page.getByRole('option')).toHaveCount(5); await page.getByRole('option', { name: /من غير مقاس/ }).click();
  await expect(found).toContainText('2 من 20'); await expect(card.locator('[data-cf-facet="size"]')).toHaveAttribute('aria-label', 'المقاس: من غير مقاس'); await expect(card.locator('[data-cf-all]')).toHaveCount(0);
  await pick(page, card, 'size', /^الكل/); await expect(found).toContainText('7 من 20');
  // a pick marks it and leaves the list there; a second press takes it off
  await card.locator('[data-cf-product="9501"]').click(); await expect(card.locator('[data-cf-product="9501"]')).toHaveAttribute('aria-pressed', 'true'); await expect(cards).toHaveCount(6); await expect(card.locator('[data-cf-product="9501"]')).toBeFocused();
  await card.locator('[data-cf-product="9510"]').click(); await card.locator('[data-cf-product="9513"]').click(); await expect(card.locator('[data-cf-next]')).toHaveText('التالي (3 منتجات)');
  await card.locator('[data-cf-product="9510"]').click(); await expect(card.locator('[data-cf-next]')).toHaveText('التالي (منتجين)'); await expect(card.locator('[data-cf-pcard]')).toHaveCount(2);
  await card.locator('[data-cf-next]').click(); await expect(card.locator('[data-cf-done="product"]')).toContainText('منتجين: ' + NAME + ' (IBTMA1001، IBTMA1013)'); // both 100×200: their SKUs tell them apart
  await card.locator('[data-cf-open="trash"]').click(); const m = page.locator('.modal[role=dialog]', { hasText: 'مسح منتجين؟' }); await expect(m.locator('[data-pr-who="2"] li')).toHaveCount(2);
  expect(plain(await m.locator('[data-pr-who-id="9501"]').innerText()).replace(/\s*\n\s*/g, ' | ').trim()).toBe(NAME + ' | 100×200 سم · ابيض · IBTMA1001'); await expect(m.locator('[data-pr-who-id="9501"] img')).toHaveCount(1);
  expect((mock.productWrites || []).length).toBe(0); await m.getByRole('button', { name: 'انقل للمهملات' }).click(); await expect.poll(() => (mock.productWrites || []).flatMap((w) => w.ids).sort()).toEqual([9501, 9513]);
});

test('«عدل منتج»: the size and the colour typed with the name, any order and sign; «ضيفهم كلهم» after narrowing; a pasted name several carry opens them', async ({ page }) => {
  const card = await flow(page, 'عدل منتج', 'productEdit'); await look(card, NAME); await expect(card.locator('[data-cf-all]')).toHaveCount(0); // not before it is narrowed
  await look(card, 'macrame 90x60 بيضا'); await expect(card.locator('[data-cf-found]')).toContainText('منتجين باسم «' + NAME + '»'); // 60×90 white: 9504 (no Arabic translation) and 9516
  await expect(card.locator('[data-cf-product]')).toHaveCount(2); await expect(card.locator('[data-cf-facets]')).toHaveCount(0); await expect(card.locator('[data-cf-product="9504"]')).toContainText('ابيض'); // «White» alone on the site is «ابيض» too
  await card.locator('[data-cf-all]').click(); await expect(card.locator('[data-cf-pcard]')).toHaveCount(2); await expect(card.locator('[data-cf-all]')).toHaveCount(0);
  await card.locator('[data-cf-clear]').click(); await expect(card.locator('[data-cf-found]')).toHaveCount(0); await expect(card.locator('[data-cf-in]')).toHaveValue(''); await expect(card.locator('[data-cf-in]')).toBeFocused(); await expect(card.locator('[data-cf-pcard]')).toHaveCount(2);
  // by a picker: Bian eg's — all of one colour, so the colours have nothing left to pick
  await look(card, 'Macrame Wall'); await pick(page, card, 'maker', /Bian eg/); await expect(card.locator('[data-cf-facets]')).toHaveAttribute('data-cf-facets', 'maker size'); await expect(card.locator('[data-cf-found]')).toContainText('6 من 20'); await card.locator('[data-cf-all]', { hasText: 'ضيف الـ 6 كلهم' }).click();
  await expect(card.locator('[data-cf-next]')).toHaveText('التالي (8 منتجات)');
  // a paste of names: the one several products carry is a button to its products, and leaves the note once one is picked
  await card.locator('[data-cf-in]').evaluate((el, t) => { el.focus(); const dt = new DataTransfer(); dt.setData('text/plain', t); el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }, 'Boho mirror\n' + NAME);
  await expect(card.locator('[data-cf-many="1"]')).toContainText('اتضاف منتج واحد · اسم عليه أكتر من منتج'); await card.locator('[data-cf-several-open]').click(); await expect(card.locator('[data-cf-found]')).toContainText('20 منتج بالاسم ده');
  await card.locator('[data-cf-product="9518"]').click(); await expect(card.locator('[data-cf-many]')).toHaveCount(0); await expect(card.locator('[data-cf-product]')).toHaveCount(6); await expect(card.locator('[data-cf-next]')).toHaveText('التالي (10 منتجات)');
  // its edit asks as before — nothing written from the step
  await card.locator('[data-cf-next]').click(); await expect(card.locator('[data-cf-opt="publish"]')).toBeVisible(); expect((mock.productWrites || []).length).toBe(0);
});

test('«أسعار المنافسين»: ten products at most — «ضيفهم كلهم» only when they fit, the rest cannot be pressed at ten; the intro says the prices come here', async ({ page }) => {
  await login(page); await page.evaluate(() => { location.hash = '#ai'; }); await pg(page).getByRole('tab', { name: /التشغيل/ }).click(); await pg(page).locator('#mk-ask').fill('أسعار المنافسين'); await pg(page).locator('[data-mk-ask]').click();
  const card = pg(page).locator('[data-cf="priceScan"]'); await expect(card).toBeVisible(); await expect(pg(page).locator('.mk-msg.ai[data-mk-turn]').last()).toContainText('أسعار المنافسين هنا — وتقدر تنزّلها شيت');
  await look(card, 'معلقة حائط مكرمية art craft'); await expect(card.locator('[data-cf-found]')).toContainText('6 منتجات'); await card.locator('[data-cf-all]').click(); await expect(card.locator('[data-cf-pcard]')).toHaveCount(6);
  await look(card, NAME); await pick(page, card, 'color', /خشب/); await expect(card.locator('[data-cf-all]')).toHaveCount(0); await expect(card.locator('[data-cf-all-over]')).toContainText('لحد 10 منتجات في المرة'); // 6 more, room for 4
  const cards = card.locator('[data-cf-product]'); for (const i of [0, 1, 2, 3]) await cards.nth(i).click();
  await expect(card.locator('[data-cf-max="10"]')).toBeVisible(); await expect(cards.nth(4)).toBeDisabled(); await expect(cards.nth(0)).toBeEnabled(); await cards.nth(0).click(); await expect(cards.nth(4)).toBeEnabled();
});

// a phone and a tablet: the step takes the chat's width, nothing scrolls sideways, the keyboard leaves when the matches come, «التالي» stays in sight, and a pick leaves the chat where it was
for (const [w, h, two] of [[390, 844, false], [820, 1180, true]]) {
  test('the step at ' + w + 'px: its matches ' + (two ? 'two a row' : 'one a row') + ', no sideways scroll, the chat stays where the member picked', async ({ browser, baseURL }) => {
    const ctx = await browser.newContext({ baseURL, locale: 'ar-EG', viewport: { width: w, height: h }, hasTouch: true, isMobile: true }); const page = await ctx.newPage(); page.on('pageerror', (e) => pageErrors.push(e.message)); mock = await installSupabaseMock(page, { agentRules: true }); twenty(mock); await pics(page);
    const card = await flow(page, 'امسح منتج', 'trash'); await card.locator('[data-cf-in]').fill(NAME); await card.locator('[data-cf-search]').click(); await expect(card.locator('[data-cf-found]')).toContainText('20 منتج');
    await expect(card.locator('[data-cf-in]')).not.toBeFocused(); // the keyboard would cover them
    const box = pg(page).locator('.mk-chat'); const at = () => box.evaluate((el) => ({ side: el.scrollWidth - el.clientWidth, top: Math.round(el.scrollTop), w: el.clientWidth }));
    const width = await card.evaluate((el) => el.getBoundingClientRect().width); expect((await at()).side).toBe(0); if (!two) expect(width).toBeGreaterThan((await at()).w * 0.85);
    const tops = await card.locator('[data-cf-product]').evaluateAll((L) => L.map((x) => Math.round(x.getBoundingClientRect().top))); expect(tops[0] === tops[1]).toBe(two);
    // what is picked to narrow by is read whole in its box, at any width
    await card.locator('[data-cf-facet="size"]').click(); await page.getByRole('option', { name: /100×200/ }).click(); await expect(card.locator('[data-cf-found]')).toContainText('5 من 20'); await expect(card.locator('[data-cf-facet="size"]')).toContainText('100×200');
    expect(await card.locator('[data-cf-facet="size"] .val bdi').evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0); await card.locator('[data-cf-facet="size"]').click(); await page.getByRole('option', { name: /^الكل/ }).click(); await expect(card.locator('[data-cf-found]')).toContainText('20 منتج');
    await card.locator('[data-cf-product]').nth(3).scrollIntoViewIfNeeded(); await page.waitForTimeout(150); const was = await at(); await card.locator('[data-cf-product]').nth(3).click(); await expect(card.locator('[data-cf-next]')).toBeEnabled();
    await page.evaluate(() => new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(r)); })); expect(Math.abs((await at()).top - was.top)).toBeLessThanOrEqual(2);
    const [next, chat] = await Promise.all([card.locator('[data-cf-next]').boundingBox(), box.boundingBox()]); expect(next.y + next.height).toBeLessThanOrEqual(chat.y + chat.height + 1); // «التالي» in sight under the long list
    await ctx.close();
  });
}

test('the manager in the header walks the same step: the matches in his panel, a pick leaves it where the member was, the same confirmation', async ({ page }) => {
  await login(page); await page.locator('.ai-btn').first().click(); const P = page.locator('.ai-panel'); await expect(P).toBeVisible(); await P.locator('.ai-input').fill('امسح منتج'); await P.locator('.ai-input').press('Enter');
  const card = P.locator('[data-cf="trash"]'); await expect(card).toBeVisible(); await look(card, NAME); await expect(card.locator('[data-cf-found]')).toContainText('20 منتج بالاسم ده');
  const list = P.locator('.ai-list'); const top = () => list.evaluate((el) => Math.round(el.scrollTop)); await card.locator('[data-cf-product]').nth(2).scrollIntoViewIfNeeded(); await page.waitForTimeout(150); const was = await top();
  await card.locator('[data-cf-product]').nth(2).click(); await expect(card.locator('[data-cf-product]').nth(2)).toHaveAttribute('aria-pressed', 'true'); expect(Math.abs((await top()) - was)).toBeLessThanOrEqual(2); expect(await list.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  await card.locator('[data-cf-next]').click(); await card.locator('[data-cf-open="trash"]').click(); await expect(page.locator('.modal[role=dialog] [data-pr-who="1"] li small')).toContainText('IBTMA10');
});

test('the products page\'s own delete: two of one name in the bulk bar\'s confirmation, each by its photo, size, colour and SKU; a sentence of the page tells them apart too', async ({ page }) => {
  await login(page); await page.evaluate(() => { location.hash = '#products-records'; }); const R = page.locator('#pg-products'); await expect(R.locator('tbody tr').first()).toBeVisible();
  for (const sku of ['IBTMA1001', 'IBTMA1013']) await R.locator('tbody tr', { hasText: sku }).locator('[role=checkbox]').click();
  const bar = page.locator('.bulk-bar'); await bar.getByRole('button', { name: 'مسح', exact: true }).click();
  const m = page.locator('.modal[role=dialog]', { hasText: 'مسح منتجين؟' }); await expect(m.locator('[data-pr-who="2"] li b')).toHaveText([NAME, NAME]); expect((await m.locator('[data-pr-who="2"] li small').allInnerTexts()).map(plain).sort()).toEqual(['100×200 سم · ابيض · IBTMA1001', '100×200 سم · ابيض · IBTMA1013']);
  await m.getByRole('button', { name: 'إلغاء' }).click(); await bar.getByRole('button', { name: /مسودة/ }).click();
  const d = page.locator('.modal[role=dialog]', { hasText: 'لمسودة؟' }); expect(plain(await d.innerText())).toContain('«' + NAME + '» (100×200 سم · ابيض · IBTMA1001)');
});
